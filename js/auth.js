/* ============================================================
   PLANTÃO CHECK — Tela de acesso
   - Entrar: e-mail institucional + senha.
   - Primeiro acesso / Esqueci minha senha: código enviado por
     e-mail (gerado e conferido pelo servidor) → criar nova senha.
   - Um novo código só pode ser pedido a cada 3 minutos.
   ============================================================ */

const DEFAULT_SUFFIX = '@policiacivil.sp.gov.br';
const ESPERA_CODIGO_S = 180;
const PENDENTE_KEY = 'pc_codigo_pendente'; // { email, modo, at }

const $ = (id) => document.getElementById(id);
const PANELS = ['loginPanel', 'codePanel', 'verifyPanel', 'passwordPanel'];
let modo = 'primeiro'; // 'primeiro' | 'reset'

function normalizeEmail(raw) {
  let v = String(raw || '').trim().toLowerCase();
  if (v && !v.includes('@')) v += DEFAULT_SUFFIX;
  return v;
}

function showMsg(id, text, type = 'error') {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `auth-msg ${type}`;
}
function hideMsg(id) { $(id)?.classList.add('hidden'); }

function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.textContent; btn.textContent = label; btn.disabled = true; }
  else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
}

function show(panelId) {
  PANELS.forEach((id) => $(id)?.classList.toggle('hidden', id !== panelId));
  PANELS.forEach((id) => hideMsg(id.replace('Panel', 'Msg')));
  const focus = { loginPanel: 'loginEmail', codePanel: 'codeEmail', verifyPanel: 'otpCode', passwordPanel: 'novaSenha' }[panelId];
  setTimeout(() => {
    const el = $(focus);
    if (!el) return;
    if (panelId === 'loginPanel' && $('loginEmail').value) $('loginSenha').focus(); else el.focus();
  }, 30);
}

function friendlyError(err) {
  const m = String(err?.message || err || '').toLowerCase();
  if (m.includes('invalid login credentials'))
    return 'E-mail ou senha incorretos. Se é seu primeiro acesso, use “Primeiro acesso” para receber um código.';
  if (m.includes('signups not allowed') || m.includes('user not found'))
    return 'Não encontramos cadastro com este e-mail. Use “Primeiro acesso”.';
  if (m.includes('rate') || m.includes('seconds') || m.includes('security purposes') || m.includes('too many'))
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  if (m.includes('expired') || m.includes('otp') || m.includes('token'))
    return 'Código inválido ou expirado. Confira o e-mail mais recente ou peça um novo código.';
  if (m.includes('should be different') || m.includes('same_password'))
    return 'A nova senha precisa ser diferente da anterior.';
  if (m.includes('weak') || m.includes('pwned') || m.includes('password should'))
    return 'Senha fraca. Use pelo menos 8 caracteres, com letras e números, e evite senhas comuns.';
  if (m.includes('reauthentication') || m.includes('nonce'))
    return 'Por segurança, saia e use “Esqueci minha senha” para trocar a senha.';
  if (m.includes('database error') || m.includes('institucion') || m.includes('gov.br'))
    return 'Acesso restrito a e-mails institucionais (.gov.br).';
  if (m.includes('fetch') || m.includes('network') || m.includes('failed to'))
    return 'Sem conexão com o servidor. Verifique sua internet.';
  return 'Não foi possível concluir. Tente novamente.';
}

// ── ESPERA ENTRE CÓDIGOS (vale para qualquer e-mail, inclusive após recarregar) ──
function pendente() {
  try { return JSON.parse(localStorage.getItem(PENDENTE_KEY) || 'null'); } catch (e) { return null; }
}
function segundosRestantes() {
  const p = pendente();
  return p ? Math.max(0, Math.ceil((p.at + ESPERA_CODIGO_S * 1000 - Date.now()) / 1000)) : 0;
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

let _timer = null;
function iniciarContagem() {
  clearInterval(_timer);
  const tick = () => {
    const s = segundosRestantes();
    $('resendTimer').textContent = fmt(s);
    $('resendCountdown').classList.toggle('hidden', s <= 0);
    $('btnResend').classList.toggle('hidden', s > 0);
    if (s <= 0) clearInterval(_timer);
  };
  tick();
  _timer = setInterval(tick, 1000);
}

// ── ENTRAR COM SENHA ──────────────────────────────────────────
async function entrar(e) {
  e?.preventDefault();
  hideMsg('loginMsg');
  const email = normalizeEmail($('loginEmail').value);
  const senha = $('loginSenha').value;
  if (!Auth.emailPermitido(email)) return showMsg('loginMsg', 'Informe um e-mail institucional válido (.gov.br).');
  if (!senha) return showMsg('loginMsg', 'Informe sua senha.');
  const btn = $('btnLogin');
  setBusy(btn, true, 'Entrando…');
  const { error } = await Auth.loginSenha(email, senha).catch((err) => ({ error: err }));
  if (error) { setBusy(btn, false); return showMsg('loginMsg', friendlyError(error)); }
  window.location.replace('app.html');
}

// ── PEDIR CÓDIGO ──────────────────────────────────────────────
function abrirCodigo(novoModo) {
  modo = novoModo;
  const reset = modo === 'reset';
  $('codeTitle').textContent = reset ? 'Redefinir senha' : 'Primeiro acesso';
  $('codeLead').textContent = reset
    ? 'Vamos enviar um código de verificação para o seu e-mail institucional. Em seguida você cria uma nova senha.'
    : 'Vamos enviar um código de verificação para o seu e-mail institucional. Depois você cria a sua senha.';
  $('codeEmail').value = $('loginEmail').value;
  const p = pendente();
  if (p && segundosRestantes() > 0) {
    // ainda dentro da espera: volta ao código já enviado
    modo = p.modo;
    $('verifyEmailDisplay').textContent = p.email;
    show('verifyPanel');
    iniciarContagem();
    showMsg('verifyMsg', `Já enviamos um código para ${p.email}. Um novo poderá ser pedido em ${fmt(segundosRestantes())}.`, 'info');
    return;
  }
  show('codePanel');
}

async function enviarCodigo(email) {
  const restante = segundosRestantes();
  if (restante > 0) return { error: { message: `__espera__${restante}` } };
  const r = await Auth.sendCode(email, modo === 'primeiro').catch((err) => ({ error: err }));
  if (!r.error) localStorage.setItem(PENDENTE_KEY, JSON.stringify({ email, modo, at: Date.now() }));
  return r;
}

async function pedirCodigo(e) {
  e?.preventDefault();
  hideMsg('codeMsg');
  const email = normalizeEmail($('codeEmail').value);
  if (!Auth.emailPermitido(email)) return showMsg('codeMsg', 'Informe um e-mail institucional válido (.gov.br).');
  const btn = $('btnSendCode');
  setBusy(btn, true, 'Enviando…');
  const { error } = await enviarCodigo(email);
  setBusy(btn, false);
  if (error) {
    const m = String(error.message || '');
    if (m.startsWith('__espera__')) return showMsg('codeMsg', `Aguarde ${fmt(+m.slice(10))} para pedir um novo código.`);
    return showMsg('codeMsg', friendlyError(error));
  }
  $('verifyEmailDisplay').textContent = email;
  $('otpCode').value = '';
  show('verifyPanel');
  iniciarContagem();
}

async function reenviar() {
  const email = $('verifyEmailDisplay').textContent;
  if (!email) return show('codePanel');
  const btn = $('btnResend');
  btn.disabled = true;
  const { error } = await enviarCodigo(email);
  btn.disabled = false;
  if (error) {
    const m = String(error.message || '');
    return showMsg('verifyMsg', m.startsWith('__espera__') ? `Aguarde ${fmt(+m.slice(10))}.` : friendlyError(error));
  }
  showMsg('verifyMsg', 'Novo código enviado. Use sempre o código do e-mail mais recente.', 'success');
  iniciarContagem();
}

// ── CONFERIR CÓDIGO ───────────────────────────────────────────
async function conferirCodigo(e) {
  e?.preventDefault();
  hideMsg('verifyMsg');
  const token = $('otpCode').value.replace(/\D/g, '');
  if (token.length < 6) return showMsg('verifyMsg', 'Digite o código completo recebido por e-mail.');
  const email = $('verifyEmailDisplay').textContent;
  const btn = $('btnVerify');
  setBusy(btn, true, 'Verificando…');
  const { error } = await Auth.verifyCode(email, token).catch((err) => ({ error: err }));
  setBusy(btn, false);
  if (error) return showMsg('verifyMsg', friendlyError(error));
  localStorage.removeItem(PENDENTE_KEY);
  const user = await Auth.user();
  if (modo === 'reset' || !user?.senhaDefinida) return abrirSenha(user);
  window.location.replace('app.html');
}

// ── CRIAR / REDEFINIR SENHA ───────────────────────────────────
function abrirSenha(user) {
  const reset = modo === 'reset' || user?.senhaDefinida;
  $('pwTitle').textContent = reset ? 'Defina uma nova senha' : 'Crie sua senha';
  $('pwLead').textContent = reset
    ? 'Escolha a nova senha para os próximos acessos.'
    : 'Nos próximos acessos você vai entrar com o e-mail e esta senha.';
  $('pwUser').value = user?.email || '';
  $('novaSenha').value = '';
  $('confirmaSenha').value = '';
  show('passwordPanel');
  hideMsg('pwMsg');
}

async function salvarSenha(e) {
  e?.preventDefault();
  hideMsg('pwMsg');
  const a = $('novaSenha').value, b = $('confirmaSenha').value;
  if (!Auth.senhaValida(a)) return showMsg('pwMsg', 'A senha precisa ter pelo menos 8 caracteres, com letras e números.');
  if (a !== b) return showMsg('pwMsg', 'As senhas não conferem.');
  const btn = $('btnSavePw');
  setBusy(btn, true, 'Salvando…');
  const { error } = await Auth.definirSenha(a).catch((err) => ({ error: err }));
  if (error) { setBusy(btn, false); return showMsg('pwMsg', friendlyError(error)); }
  window.location.replace('app.html');
}

// ── SESSÃO EXISTENTE ──────────────────────────────────────────
async function verificarSessao() {
  $('authLoading').classList.remove('hidden');
  try {
    const user = await Auth.user();
    if (user) {
      if (!Auth.acessoPermitido(user)) {
        await Auth.signOut();
        showMsg('loginMsg', 'Acesso restrito a e-mails institucionais (.gov.br).');
      } else if (!user.senhaDefinida) {
        // validou o código mas ainda não criou a senha
        $('authLoading').classList.add('hidden');
        modo = 'primeiro';
        abrirSenha(user);
        return;
      } else {
        window.location.replace('app.html');
        return;
      }
    }
  } catch (err) { /* sem sessão */ }
  $('authLoading').classList.add('hidden');
  const p = pendente();
  if (p && segundosRestantes() > 0) {
    modo = p.modo;
    $('verifyEmailDisplay').textContent = p.email;
    show('verifyPanel');
    iniciarContagem();
  }
}

// ── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  hydrateIcons();
  $('loginForm').addEventListener('submit', entrar);
  $('codeForm').addEventListener('submit', pedirCodigo);
  $('verifyForm').addEventListener('submit', conferirCodigo);
  $('passwordForm').addEventListener('submit', salvarSenha);
  $('btnResend').addEventListener('click', reenviar);

  document.addEventListener('click', (ev) => {
    const go = ev.target.closest('[data-goto]');
    if (go) {
      const d = go.dataset.goto;
      if (d === 'login') { clearInterval(_timer); show('loginPanel'); } else abrirCodigo(d);
      return;
    }
    const tg = ev.target.closest('.pw-toggle');
    if (tg) {
      const input = $(tg.dataset.target);
      const mostrar = input.type === 'password';
      input.type = mostrar ? 'text' : 'password';
      tg.innerHTML = icon(mostrar ? 'eye-off' : 'eye');
      tg.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    }
  });

  $('otpCode').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); });
  document.querySelectorAll('#loginEmail, #codeEmail').forEach((inp) => inp.addEventListener('input', (e) => {
    const v = e.target.value.trim();
    const hint = e.target.parentElement.querySelector('.email-hint');
    if (hint) hint.textContent = v && !v.includes('@') ? `Será usado: ${normalizeEmail(v)}` : 'Digitando só o usuário, completamos com @policiacivil.sp.gov.br.';
  }));

  verificarSessao();
  setupInstallBanner();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
});

// ── PWA ───────────────────────────────────────────────────────
function setupInstallBanner() {
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (window.matchMedia('(max-width: 768px)').matches) $('installBanner').classList.remove('hidden');
  });
  $('btnInstall').addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    $('installBanner').classList.add('hidden');
  });
  $('btnInstallClose').addEventListener('click', () => $('installBanner').classList.add('hidden'));
}
