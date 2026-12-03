// Resumo em linguagem simples gerado pela API do Claude (Anthropic).
// Modelo padrão: Claude Opus 5.5. Para reduzir custo, defina o secret
// RESUMO_MODEL (ex.: claude-haiku-5-5). Sem ANTHROPIC_API_KEY, os alertas
// saem sem resumo.
import Anthropic from "npm:@anthropic-ai/sdk@^1.16.0";

const MODELO = Deno.env.get("RESUMO_MODEL") || "claude-opus-5-5";
// Repasse automático para outro modelo caso o pedido seja recusado
// (disponível em Opus 5.5, Sonnet 5.5 e Fable; não no Haiku)
const COM_FALLBACK = /claude-(opus-5|sonnet-5-5|fable)/.test(MODELO);

const SISTEMA = `Você recebe dados públicos de um processo judicial brasileiro (metadados e movimentações do DataJud/CNJ, ou uma comunicação publicada no Diário de Justiça Eletrônico Nacional) e escreve um resumo para um policial civil que acompanha o processo.

Regras:
- Português do Brasil, linguagem simples, sem juridiquês. Se um termo técnico for indispensável, explique-o em poucas palavras.
- De 2 a 4 frases, no máximo 600 caracteres, em texto corrido. Sem markdown, listas, títulos ou emojis.
- Diga o que aconteceu e, quando os dados indicarem, o que isso significa na prática: prazo, audiência marcada, mandado expedido ou revogado, decisão, arquivamento.
- Use apenas as informações recebidas. Não invente nomes, datas, prazos ou consequências. Se os dados forem insuficientes para entender o ato, diga isso.
- Não reproduza nomes de pessoas, CPF, RG ou endereços.`;

let cliente: Anthropic | null = null;

export async function resumir(dados: string): Promise<string | null> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return null;
  cliente ??= new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2 });

  const pedido = {
    model: MODELO,
    max_tokens: 4000,
    output_config: { effort: "low" as const },
    system: SISTEMA,
    messages: [{ role: "user" as const, content: dados }],
  };

  try {
    const resposta = COM_FALLBACK
      ? await cliente.beta.messages.create({ ...pedido, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
      : await cliente.messages.create(pedido);
    if (resposta.stop_reason === "refusal") return null;
    const texto = resposta.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("\n")
      .trim();
    return texto || null;
  } catch (erro) {
    if (erro instanceof Anthropic.RateLimitError) console.error("Claude: limite de uso atingido");
    else if (erro instanceof Anthropic.AuthenticationError) console.error("Claude: ANTHROPIC_API_KEY inválida");
    else if (erro instanceof Anthropic.APIError) console.error(`Claude: erro ${erro.status}`, erro.message);
    else console.error("Claude:", erro);
    return null;
  }
}
