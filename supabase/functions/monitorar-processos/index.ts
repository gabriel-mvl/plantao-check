// Verificação automática, chamada pelo agendamento (pg_cron) a cada 10 minutos.
// Cada chamada pega um pequeno lote dos processos verificados há mais tempo.
// Configuração (secrets): CRON_SECRET (obrigatório), MONITOR_LOTE (padrão 3),
// MONITOR_INTERVALO_H (padrão 4 horas entre verificações de um mesmo processo).
import { admin, type Processo, verificarProcesso } from "../_shared/monitor.ts";
import { json } from "../_shared/http.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve(async (req) => {
  const segredo = Deno.env.get("CRON_SECRET");
  if (!segredo || req.headers.get("x-cron-secret") !== segredo) return json({ erro: "forbidden" }, 403);

  const db = admin();
  const lote = Math.min(Number(Deno.env.get("MONITOR_LOTE")) || 3, 10);
  const horas = Number(Deno.env.get("MONITOR_INTERVALO_H")) || 4;
  const limite = new Date(Date.now() - horas * 3_600_000).toISOString();

  const { data: fila, error } = await db.from("processos_monitorados").select("*")
    .eq("ativo", true)
    .or(`ultima_verificacao.is.null,ultima_verificacao.lt.${limite}`)
    .order("ultima_verificacao", { ascending: true, nullsFirst: true })
    .limit(lote);
  if (error) return json({ erro: error.message }, 500);
  if (!fila?.length) return json({ processados: 0 });

  // reserva o lote para que a próxima execução não pegue os mesmos processos
  await db.from("processos_monitorados").update({ ultima_verificacao: new Date().toISOString() })
    .in("id", fila.map((p) => p.id));

  const trabalho = Promise.allSettled(fila.map((p) => verificarProcesso(db, p as Processo)))
    .then((r) => console.log(`monitoramento: ${r.length} processo(s) verificados`));

  // responde logo e continua em segundo plano (o agendador não precisa esperar)
  if (typeof EdgeRuntime !== "undefined") {
    EdgeRuntime.waitUntil(trabalho);
    return json({ processando: fila.length }, 202);
  }
  await trabalho;
  return json({ processados: fila.length });
});
