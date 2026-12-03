/* ============================================================
   PLANTÃO CHECK — Camada de dados (Supabase)
   Autenticação: Supabase Auth com e-mail institucional (.gov.br).
   - Primeiro acesso e redefinição: código enviado por e-mail.
   - Demais acessos: e-mail + senha criada pelo usuário.
   Autorização: Row Level Security no banco
   (ver supabase/migrations/). A chave abaixo é pública por
   definição; quem protege os dados são as políticas RLS.
   ============================================================ */

const SUPABASE_URL = 'https://chnrhbuwlmwcfkpukery.supabase.co';
const SUPABASE_KEY = 'sb_publishable_duHKmS0Yp_T3htsWzzQ9aQ_dqiR9scj';

// Mesma regra aplicada no servidor (public.email_permitido)
const EMAIL_PERMITIDO = /^[^@\s]+@([a-z0-9-]+\.)*gov\.br$/i;

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'pc-auth',
  },
});

// ── AUTH ──────────────────────────────────────────────────────
const Auth = {
  emailPermitido(email) {
    return EMAIL_PERMITIDO.test(String(email || '').trim());
  },

  // Regras da senha (também exibidas na tela)
  senhaValida(pw) {
    return typeof pw === 'string' && pw.length >= 8 && /[A-Za-zÀ-ÿ]/.test(pw) && /\d/.test(pw);
  },

  async session() {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  // Usuário atual normalizado ou null
  async user() {
    const s = await this.session();
    if (!s) return null;
    const u = s.user;
    const meta = u.user_metadata || {};
    return {
      id: u.id,
      email: (u.email || '').toLowerCase(),
      name: meta.full_name || meta.name || '',
      avatar: '',
      senhaDefinida: meta.senha_definida === true,
    };
  },

  acessoPermitido(user) {
    return !!user && this.emailPermitido(user.email);
  },

  // Código por e-mail. criarConta=false na redefinição de senha (só contas existentes).
  async sendCode(email, criarConta) {
    return sb.auth.signInWithOtp({ email, options: { shouldCreateUser: !!criarConta } });
  },

  async verifyCode(email, token) {
    return sb.auth.verifyOtp({ email, token, type: 'email' });
  },

  async loginSenha(email, password) {
    return sb.auth.signInWithPassword({ email, password });
  },

  // Cria ou troca a senha do usuário logado e marca que ela foi definida
  async definirSenha(password) {
    return sb.auth.updateUser({ password, data: { senha_definida: true } });
  },

  async signOut() {
    try { await sb.auth.signOut(); } catch (e) { /* offline: limpa sessão local */ }
    try { localStorage.removeItem('pc-auth'); } catch (e) {}
  },
};

// ── HELPER: lança em caso de erro e devolve data ──────────────
function _q(result) {
  if (result.error) throw new Error(result.error.message || 'Erro no banco de dados');
  return result.data;
}

// ── PERFIL / LOTAÇÃO ──────────────────────────────────────────
const DB_Perfil = {
  async obter() {
    return _q(await sb.from('perfis').select('*').maybeSingle());
  },
  async salvar(dados) {
    return _q(await sb.from('perfis')
      .upsert({ ...dados, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .select()
      .single());
  },
};

// ── OCORRÊNCIAS (histórico de checklists) ─────────────────────
// O dono (user_email) é preenchido pelo servidor a partir do token.
const DB_Ocorrencias = {
  async criar(dados) {
    return _q(await sb.from('ocorrencias').insert(dados).select().single());
  },
  async atualizar(id, dados) {
    return _q(await sb.from('ocorrencias')
      .update({ ...dados, updated_at: new Date().toISOString() })
      .eq('id', id).select().maybeSingle());
  },
  async listarHistorico(limit = 50) {
    return _q(await sb.from('ocorrencias').select('*')
      .order('updated_at', { ascending: false }).limit(limit));
  },
  async deletar(id) {
    return _q(await sb.from('ocorrencias').delete().eq('id', id));
  },
};

// ── CHECKLISTS PERSONALIZADOS ─────────────────────────────────
const DB_Custom = {
  async listar() {
    return _q(await sb.from('checklists_custom').select('*').order('created_at', { ascending: false }));
  },
  async criar(dados) {
    return _q(await sb.from('checklists_custom').insert(dados).select().single());
  },
  async atualizar(id, dados) {
    return _q(await sb.from('checklists_custom').update(dados).eq('id', id).select().maybeSingle());
  },
  async deletar(id) {
    return _q(await sb.from('checklists_custom').delete().eq('id', id));
  },
};

// ── PROCESSOS MONITORADOS (DataJud + DJEN + Telegram) ─────────
// Leitura direta pelo banco (RLS); cadastro, verificação e Telegram
// passam pela função "processos", executada em São Paulo (sa-east-1).
const DB_Processos = {
  async listar() {
    return _q(await sb.from('processos_monitorados').select('*').order('created_at', { ascending: true }));
  },
  async alertas(limit = 60) {
    return _q(await sb.from('alertas_processo').select('*').order('created_at', { ascending: false }).limit(limit));
  },
  async atualizar(id, dados) {
    return _q(await sb.from('processos_monitorados').update(dados).eq('id', id).select().maybeSingle());
  },
  async remover(id) {
    return _q(await sb.from('processos_monitorados').delete().eq('id', id));
  },
  async telegram() {
    const rows = _q(await sb.from('telegram_vinculos').select('chat_id, username, vinculado_em').limit(1));
    return rows?.[0] || null;
  },
  // Chama a função do servidor; devolve o JSON ou lança Error com a mensagem para o usuário
  async acao(acao, dados = {}) {
    const { data, error } = await sb.functions.invoke('processos', { body: { acao, ...dados }, region: 'sa-east-1' });
    if (error) {
      let msg = 'Não foi possível falar com o servidor. Verifique a conexão.';
      try { const j = await error.context.json(); if (j?.erro) msg = j.erro; } catch (e) {}
      throw new Error(msg);
    }
    return data;
  },
};
