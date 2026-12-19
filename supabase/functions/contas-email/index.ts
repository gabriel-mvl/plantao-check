// Consultas OSINT do servidor: contas vinculadas a um e-mail (motor portado do
// MailAccess), perfis por nome de usuário (sites do Maigret) ou análise de site.
// Corpo: {email}, {tipo:"usuario", valor} ou {tipo:"site", valor}.
// Chamada pelo app com a sessão do usuário. Responde em NDJSON: um evento por
// linha (inicio, site, achado, dominio) e, no fim, {"tipo":"fim","resultado":…}.
import { EMAIL_RE, verificarContas } from "../_shared/contas.ts";
import { normalizarUsuario, USUARIO_RE, verificarUsuario } from "../_shared/usuario.ts";
import { analisarSite, DOMINIO_RE, normalizarDominio } from "../_shared/site.ts";
import { admin, EMAIL_PERMITIDO } from "../_shared/monitor.ts";
import { CORS, json } from "../_shared/http.ts";

// Limite simples por usuário (por instância da função): evita uso em massa.
const LIMITE = 8, JANELA_MS = 10 * 60 * 1000;
const usos = new Map<string, number[]>();
function dentroDoLimite(id: string, limite = LIMITE): boolean {
  const agora = Date.now();
  const lista = (usos.get(id) ?? []).filter((t) => agora - t < JANELA_MS);
  if (lista.length >= limite) { usos.set(id, lista); return false; }
  lista.push(agora); usos.set(id, lista);
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth, error: authErr } = await admin().auth.getUser(token);
  const user = auth?.user;
  if (authErr || !user) return json({ erro: "Sessão inválida. Entre novamente." }, 401);
  if (!EMAIL_PERMITIDO.test(user.email ?? "")) return json({ erro: "Acesso restrito a e-mails institucionais." }, 403);

  const corpo = await req.json().catch(() => ({}));
  const porUsuario = corpo.tipo === "usuario", porSite = corpo.tipo === "site";
  const email = String(corpo.email ?? "").trim();
  const usuario = normalizarUsuario(String(corpo.valor ?? ""));
  const dominio = normalizarDominio(String(corpo.valor ?? ""));
  if (porSite ? !DOMINIO_RE.test(dominio) : porUsuario ? !USUARIO_RE.test(usuario) : !EMAIL_RE.test(email)) {
    return json({ erro: porSite ? "Informe um domínio ou endereço de site válido." : porUsuario ? "Informe um nome de usuário válido (letras, números, ponto, hífen ou sublinhado)." : "Informe um e-mail válido." }, 400);
  }
  // a análise de site é leve: tem limite próprio, mais folgado
  if (!dentroDoLimite(porSite ? "site:" + user.id : user.id, porSite ? 20 : LIMITE)) return json({ erro: `Limite de ${porSite ? 20 : LIMITE} consultas a cada 10 minutos. Aguarde um pouco.` }, 429);

  const enc = new TextEncoder();
  const fluxo = new ReadableStream({
    async start(ctl) {
      const enviar = (o: unknown) => { try { ctl.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch { /* cliente saiu */ } };
      try {
        const resultado = porSite ? await analisarSite(dominio, enviar) : porUsuario ? await verificarUsuario(usuario, enviar) : await verificarContas(email, enviar);
        enviar({ tipo: "fim", resultado });
      } catch (e) {
        enviar({ tipo: "erro", erro: e instanceof Error ? e.message : "Falha na consulta." });
      }
      try { ctl.close(); } catch { /* já fechado */ }
    },
  });
  return new Response(fluxo, { headers: { ...CORS, "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
});
