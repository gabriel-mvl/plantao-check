// Copia para o bot (Supabase Edge Functions) os arquivos do app que o bot também usa,
// acrescentando os "export". Rode depois de alterar js/osint.js ou js/midia-nucleo.js:
//   node scripts/sincronizar-bot.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const destino = 'supabase/functions/_shared/gerado';
mkdirSync(destino, { recursive: true });
for (const arquivo of ['osint.js', 'midia-nucleo.js']) {
  const src = readFileSync('js/' + arquivo, 'utf8');
  const nomes = [...src.matchAll(/^(?:async\s+)?(?:function|const|let)\s+(\w+)/gm)].map((m) => m[1]);
  const saida = `// ARQUIVO GERADO por scripts/sincronizar-bot.mjs a partir de js/${arquivo}. Não edite aqui.\n`
    + `// deno-lint-ignore-file\n${src}\nexport { ${nomes.join(', ')} };\n`;
  writeFileSync(`${destino}/${arquivo}`, saida);
  console.log(`${destino}/${arquivo}: ${nomes.join(', ')}`);
}
