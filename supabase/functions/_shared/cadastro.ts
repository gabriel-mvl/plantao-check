// Utilidades comuns ao app e ao bot: validação do número CNJ e tarefas em segundo plano.
import { aliasDatajud, numeroValido, somenteDigitos } from "./cnj.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

/** Roda a tarefa em segundo plano (a consulta ao CNJ pode passar de 1 minuto). */
export function emSegundoPlano(tarefa: Promise<unknown>): boolean {
  const t = tarefa.catch((e) => console.error("segundo plano:", e));
  if (typeof EdgeRuntime !== "undefined") { EdgeRuntime.waitUntil(t); return true; }
  return false;
}

export function validarNumero(valor: unknown): { numero: string; alias: string } | { erro: string } {
  const numero = somenteDigitos(valor);
  if (numero.length !== 20) return { erro: "O número do processo deve ter 20 dígitos (padrão CNJ)." };
  if (!numeroValido(numero)) return { erro: "Número de processo inválido: confira os dígitos." };
  const alias = aliasDatajud(numero);
  if (!alias) return { erro: "Este tribunal não está disponível na API pública do DataJud." };
  return { numero, alias };
}
