# Avisos de terceiros

O PlantãoCheck inclui ou usa os componentes abaixo, cada um com sua própria licença. Os avisos de copyright e as licenças devem ser mantidos em cópias e versões derivadas.

## Incluídos no repositório

| Componente | Onde | Licença | Autor |
|---|---|---|---|
| [Lucide](https://lucide.dev) (ícones, a partir de lucide-static 0.460.0) | `js/icons.js` | ISC | Lucide Contributors (e Cole Bemis, Feather) |
| [IBM Plex Sans e IBM Plex Mono](https://github.com/IBM/plex) | `fonts/` | SIL Open Font License 1.1 (`fonts/OFL.txt`) | IBM Corp. |
| [supabase-js](https://github.com/supabase/supabase-js) | `vendor/supabase.js`, `vendor/591.supabase.js` | MIT | Supabase |
| [exifr](https://github.com/MikeKovarik/exifr) 7.1.3 | `vendor/exifr-7.1.3.umd.js` | MIT | Mike Kovařík |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 | `vendor/qrcode-generator-1.4.4.js` | MIT | Kazuhiko Arase |
| Definições de sites do [MailAccess](https://github.com/KatrielMoses/MailAccess) | `supabase/functions/_shared/gerado/contas-sites.json` e motor em `_shared/contas.ts` | MIT | Katriel Moses |
| Base de sites e regras de detecção do [Maigret](https://github.com/soxoj/maigret) | `supabase/functions/_shared/gerado/usuario-sites.json` e motor em `_shared/usuario.ts` | MIT | Soxoj (Copyright (c) 2020-2026) |
| Padrões de extração adaptados do [OSINT Brazuca Regex](https://github.com/osintbrazuca/osint-brazuca-regex) | `js/digital-extrator.js` | MIT | OSINT Brazuca (Copyright (c) 2021) |
| Verificações inspiradas no [web-check](https://github.com/Lissy93/web-check) (reescritas, sem código copiado) | `supabase/functions/_shared/site.ts` e `js/digital-site.js` | MIT | Alicia Sykes |

## Usados pelas funções do servidor (baixados na implantação)

| Componente | Licença | Autor |
|---|---|---|
| [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 | MIT | Andrew Dillon |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 | MIT | Kazuhiko Arase |
| [exifr](https://github.com/MikeKovarik/exifr) 7.1.3 | MIT | Mike Kovařík |
| [supabase-js](https://github.com/supabase/supabase-js) 2.x | MIT | Supabase |

## Serviços consultados (não incluídos)

O app e as funções consultam serviços públicos de terceiros — por exemplo, BrasilAPI, RDAP (registro.br e rdap.org), ipinfo.io, Google Public DNS, XposedOrNot, Hudson Rock, Gravatar, GitHub, DataJud (CNJ), DJEN, crt.sh, Internet Archive (Wayback Machine), Blockstream, TronGrid e Ethplorer — sujeitos aos termos de uso de cada um.

## Apenas indicados por link

As extensões de coleta do *Manual de Investigação Digital* (Guilherme Caselli, https://github.com/manualdeinvestigacaodigital) são só indicadas na tela *Coleta em redes sociais*. O código delas não é copiado nem distribuído pelo PlantãoCheck e segue as condições definidas pelo autor.

---

### Texto da licença MIT (para os componentes MIT acima)

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Texto da licença ISC (Lucide)

```
Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```
