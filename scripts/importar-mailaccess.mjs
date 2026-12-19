#!/usr/bin/env node
/* Importa as verificações de cadastro por e-mail do MailAccess (MIT,
   https://github.com/KatrielMoses/MailAccess) para o servidor do PlantãoCheck.

   Uso:
     pip download --no-deps --no-binary :all: mailaccess   (ou clone o repositório)
     node scripts/importar-mailaccess.mjs caminho/para/mailaccess/data [versão]

   Ficam só as verificações declarativas que não avisam o titular: sem
   "handler" (lógica própria em Python), sem "intrusive" (dispara e-mail) e
   sem fluxo de recuperação de senha. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [origem, versao = 'desconhecida'] = process.argv.slice(2);
if (!origem || !existsSync(join(origem, 'mailaccess_sites.json'))) { console.error('Informe a pasta data/ do MailAccess'); process.exit(1); }

const { sites } = JSON.parse(readFileSync(join(origem, 'mailaccess_sites.json'), 'utf8'));
const descartaveis = JSON.parse(readFileSync(join(origem, 'disposable_domains.json'), 'utf8'));
const CAMPOS = ['domain', 'category', 'flow', 'uri_check', 'requestMethod', 'body_type', 'requestPayload', 'headers',
  'e_code', 'e_string', 'm_code', 'm_string', 'checkType', 'presenseStrs', 'absenceStrs', 'messageStrict',
  'jsonFound', 'jsonMissing', 'foundStatus', 'missingStatus', 'pre_check', 'rate_limited_strings',
  'extract_fields', 'follow_redirects', 'high_value'];

const lista = Object.values(sites)
  .filter((s) => s.check_type === 'email-existence' && !s.disabled && !s.handler && !s.intrusive
    && s.flow !== 'password-recovery' && s.uri_check
    && (('e_code' in s && 'm_code' in s) || s.checkType))
  .map((s) => {
    const o = { id: s.id };
    for (const c of CAMPOS) if (s[c] !== undefined) o[c] = s[c];
    return o;
  })
  .sort((a, b) => a.id.localeCompare(b.id));

const pasta = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase/functions/_shared/gerado');
const destino = join(pasta, 'contas-sites.json');
mkdirSync(pasta, { recursive: true });
const dominios = (Array.isArray(descartaveis) ? descartaveis : descartaveis.domains || Object.keys(descartaveis)).map((d) => String(d).toLowerCase()).sort();
writeFileSync(join(pasta, 'dominios-descartaveis.json'), JSON.stringify(dominios));
writeFileSync(destino, JSON.stringify({
  _meta: {
    origem: 'MailAccess (data/mailaccess_sites.json)', versao, licenca: 'MIT License, Copyright (c) 2026 Katriel Moses',
    projeto: 'https://github.com/KatrielMoses/MailAccess', gerado_por: 'scripts/importar-mailaccess.mjs', total: lista.length,
  },
  sites: lista,
}));
console.log(`${lista.length} verificações e ${dominios.length} domínios descartáveis → ${pasta}`);
