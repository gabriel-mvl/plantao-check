// Função chamada pelo app (usuário logado):
//   consultar, adicionar, verificar, telegram_vincular, telegram_testar, telegram_desvincular
import { aliasDatajud, formatarNumero, numeroValido, somenteDigitos } from "../_shared/cnj.ts";
import { consultarDatajud } from "../_shared/datajud.ts";
import { admin, EMAIL_PERMITIDO, type Processo, verificarProcesso } from "../_shared/monitor.ts";
import { enviarTelegram } from "../_shared/telegram.ts";
import { CORS, json } from "../_shared/http.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

/** Roda a verificação em segundo plano: a consulta ao CNJ pode passar de 1 minuto. */
function emSegundoPlano(tarefa: Promise<unknown>): boolean {
  const t = tarefa.catch((e) => console.error("verificação:", e));
  if (typeof EdgeRuntime !== "undefined") { EdgeRuntime.waitUntil(t); return true; }
  return false;
}

function codigoAleatorio(): string {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => alfabeto[b % alfabeto.length]).join("");
}

function validarNumero(valor: unknown): { numero: string; alias: string } | { erro: string } {
  const numero = somenteDigitos(valor);
  if (numero.length !== 20) return { erro: "O número do processo deve ter 20 dígitos (padrão CNJ)." };
  if (!numeroValido(numero)) return { erro: "Número de processo inválido: confira os dígitos." };
  const alias = aliasDatajud(numero);
  if (!alias) return { erro: "Este tribunal não está disponível na API pública do DataJud." };
  return { numero, alias };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  try {
    const db = admin();
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth, error: authErr } = await db.auth.getUser(token);
    const user = auth?.user;
    if (authErr || !user) return json({ erro: "Sessão inválida. Entre novamente." }, 401);
    if (!EMAIL_PERMITIDO.test(user.email ?? "")) return json({ erro: "Acesso restrito a e-mails institucionais." }, 403);

    const corpo = await req.json().catch(() => ({}));

    switch (corpo.acao) {
      case "consultar": {
        const v = validarNumero(corpo.numero);
        if ("erro" in v) return json(v, 400);
        const dados = await consultarDatajud(v.numero, v.alias);
        return json({ numero: formatarNumero(v.numero), tribunal: v.alias, dados });
      }

      case "adicionar": {
        const v = validarNumero(corpo.numero);
        if ("erro" in v) return json(v, 400);
        const apelido = String(corpo.apelido ?? "").trim().slice(0, 80) || null;
        const { data: proc, error } = await db.from("processos_monitorados").insert({
          user_id: user.id, user_email: (user.email ?? "").toLowerCase(),
          numero: v.numero, apelido, tribunal: v.alias,
        }).select("*").single();
        if (error) {
          if (error.code === "23505") return json({ erro: "Este processo já está na sua lista.", duplicado: true }, 409);
          if (/Limite de 30/.test(error.message)) return json({ erro: "Limite de 30 processos monitorados atingido." }, 400);
          throw error;
        }
        const tarefa = verificarProcesso(db, proc as Processo, { boasVindas: true });
        if (emSegundoPlano(tarefa)) return json({ processo: proc, verificando: true }, 202);
        return json({ processo: proc, resultado: await tarefa });
      }

      case "verificar": {
        const { data: proc } = await db.from("processos_monitorados").select("*")
          .eq("id", corpo.id).eq("user_id", user.id).maybeSingle();
        if (!proc) return json({ erro: "Processo não encontrado." }, 404);
        const tarefa = verificarProcesso(db, proc as Processo, { boasVindas: !proc.baseline_em });
        if (emSegundoPlano(tarefa)) return json({ processo: proc, verificando: true }, 202);
        return json({ processo: proc, resultado: await tarefa });
      }

      case "telegram_vincular": {
        const bot = Deno.env.get("TELEGRAM_BOT_USERNAME");
        if (!bot || !Deno.env.get("TELEGRAM_BOT_TOKEN")) return json({ erro: "O bot do Telegram ainda não foi configurado no servidor." }, 503);
        const codigo = codigoAleatorio();
        const { error } = await db.from("telegram_vinculos").upsert({
          user_id: user.id, codigo, codigo_expira: new Date(Date.now() + 15 * 60_000).toISOString(),
        }, { onConflict: "user_id" });
        if (error) throw error;
        return json({ link: `https://t.me/${bot.replace(/^@/, "")}?start=${codigo}`, expiraEmMin: 15 });
      }

      case "telegram_testar": {
        const { data } = await db.from("telegram_vinculos").select("chat_id").eq("user_id", user.id).maybeSingle();
        if (!data?.chat_id) return json({ erro: "Telegram não conectado." }, 400);
        const ok = await enviarTelegram(data.chat_id,
          "<b>Teste do PlantãoCheck</b>\nTudo certo: os alertas dos seus processos chegarão aqui.");
        return ok ? json({ ok: true }) : json({ erro: "Não foi possível enviar. Você bloqueou o bot?" }, 502);
      }

      case "telegram_desvincular": {
        await db.from("telegram_vinculos").delete().eq("user_id", user.id);
        return json({ ok: true });
      }

      default:
        return json({ erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ erro: "Erro interno ao processar o pedido." }, 500);
  }
});
