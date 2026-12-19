#!/usr/bin/env node
/* Importa as definições de sites do Maigret (MIT, https://github.com/soxoj/maigret)
   para a busca de nome de usuário do PlantãoCheck.

   Uso:
     pip download --no-deps maigret          (baixa o .whl; é um zip)
     python3 -m zipfile -e maigret-X.Y.Z-py3-none-any.whl maigret-whl
     node scripts/importar-maigret.mjs maigret-whl/maigret/resources/data.json X.Y.Z

   Ficam os sites ativos mais relevantes (ranqueados por audiência e os de
   interesse no Brasil), sem os que exigem token, buscam por ID numérico ou
   ficam atrás de proteção anti-robô. Os motores (XenForo, Discourse…) são
   expandidos em cada site. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [origem, versao = 'desconhecida', limite = '650'] = process.argv.slice(2);
if (!origem) { console.error('Informe o caminho de data.json do Maigret'); process.exit(1); }
const { sites, engines } = JSON.parse(readFileSync(origem, 'utf8'));

const BR = new Set(['br', 'pt']);
const lista = [];
for (const [nome, s0] of Object.entries(sites)) {
  const eng = s0.engine ? engines[s0.engine]?.site || {} : {};
  const s = { ...eng, ...s0, tags: [...new Set([...(eng.tags || []), ...(s0.tags || [])])] };
  if (s.disabled || s.type || s.activation || s.similarSearch || s.protection?.length || s.source) continue;
  const brasil = s.tags.some((t) => BR.has(t));
  if (!s.alexaRank && !brasil) continue;
  const sub = s.urlSubpath || '';
  const montar = (u) => u && String(u).replaceAll('{urlMain}', (s.urlMain || '').replace(/\/$/, '')).replaceAll('{urlSubpath}', sub);
  const url = montar(s.url);
  if (!url || !url.includes('{username}')) continue;
  const o = { n: nome, u: url, r: s.alexaRank || 999999, t: s.tags.slice(0, 4) };
  if (s.urlProbe) o.p = montar(s.urlProbe);
  o.c = s.checkType || 'status_code';
  for (const [k, d] of [['presenseStrs', 'ps'], ['absenceStrs', 'as'], ['errors', 'e'], ['headers', 'h'], ['regexCheck', 'rx'], ['requestMethod', 'm'], ['requestPayload', 'b'], ['errorUrl', 'eu']]) {
    if (s[k] !== undefined && !(Array.isArray(s[k]) && !s[k].length)) o[d] = s[k];
  }
  if (s.requestHeadOnly) o.head = 1;
  if (s.ignore403) o.i403 = 1;
  if (brasil) o.br = 1;
  lista.push(o);
}
lista.sort((a, b) => (b.br || 0) - (a.br || 0) || a.r - b.r);
const sel = lista.slice(0, Number(limite)).sort((a, b) => a.r - b.r);

const pasta = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase/functions/_shared/gerado');
mkdirSync(pasta, { recursive: true });
writeFileSync(join(pasta, 'usuario-sites.json'), JSON.stringify({
  _meta: { origem: 'Maigret (maigret/resources/data.json)', versao, licenca: 'MIT License, Copyright (c) 2020-2026 Soxoj', projeto: 'https://github.com/soxoj/maigret', gerado_por: 'scripts/importar-maigret.mjs', total: sel.length },
  sites: sel,
}));
console.log(`${sel.length} sites (de ${lista.length} elegíveis; ${sel.filter((s) => s.br).length} de interesse no Brasil) → ${pasta}/usuario-sites.json`);
