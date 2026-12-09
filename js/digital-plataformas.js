/* ============================================================
   PLANTÃO CHECK — Requisições às plataformas
   Canais oficiais para autoridades e modelos de preservação,
   cadastro e pedido emergencial.
   ============================================================ */

/* ============================================================
   3. REQUISIÇÕES ÀS PLATAFORMAS
   ============================================================ */
const PLATAFORMAS = [
  { n: 'Meta — Facebook, Instagram, Messenger, Threads', portal: 'https://www.facebook.com/records/', guia: 'https://www.meta.com/safety/communities/law/guidelines/',
    obs: 'Portal exige e-mail institucional. Aceita preservação e pedido emergencial (risco de morte ou lesão grave). Conteúdo exige ordem judicial.' },
  { n: 'WhatsApp', portal: 'https://www.whatsapp.com/records/', guia: 'https://faq.whatsapp.com/444002211197967/',
    obs: 'Não armazena o conteúdo das mensagens. Fornece cadastro básico e registros de conexão. A preservação só alcança o que ainda não foi apagado: peça cedo.' },
  { n: 'Google — Gmail, YouTube, Android, Drive', portal: 'https://lers.google.com/', guia: 'https://policies.google.com/terms/information-requests',
    obs: 'Cadastro no LERS com e-mail institucional. Aceita preservação e pedido emergencial.' },
  { n: 'Apple — iCloud, Apple ID', portal: null, guia: 'https://www.apple.com/legal/privacy/law-enforcement-guidelines-outside-us.pdf',
    obs: 'Guia para autoridades fora dos EUA, com canais e tipos de dado disponíveis. iMessage e FaceTime têm criptografia de ponta a ponta.' },
  { n: 'Microsoft — Outlook/Hotmail, Skype, Xbox, OneDrive', portal: 'https://leportal.microsoft.com/', guia: null,
    obs: 'Portal para autoridades. Aceita preservação e emergência.' },
  { n: 'TikTok', portal: null, guia: 'https://www.tiktok.com/safety/en/tools-and-guides/tiktok-law-enforcement-guidelines',
    obs: 'O guia indica o canal de envio, inclusive para emergências.' },
  { n: 'X (Twitter)', portal: null, guia: 'https://help.x.com/en/rules-and-policies/x-law-enforcement-support',
    obs: 'O guia indica o formulário para autoridades, preservação e emergência.' },
  { n: 'Telegram', portal: null, guia: 'https://telegram.org/privacy#8-3-law-enforcement-authorities',
    obs: 'Sem portal público. Com ordem judicial válida contra suspeito de crime, pode informar IP e telefone. Canais e grupos públicos podem ser preservados por captura (veja o Registro de evidência digital).' },
  { n: 'Discord', portal: null, guia: 'https://discord.com/safety/360044157931-working-with-law-enforcement',
    obs: 'O guia indica o canal de envio, preservação e emergência.' },
  { n: 'Snapchat', portal: 'https://less.snapchat.com/', guia: null, obs: 'Portal para autoridades (LESS). Conteúdo some rápido: preserve imediatamente.' },
  { n: 'Uber', portal: 'https://lert.uber.com/', guia: null, obs: 'Viagens, pagamento, motorista e passageiro. Aceita emergência.' },
  { n: 'Amazon', portal: 'https://ler.amazon.com/', guia: null, obs: 'Portal para acompanhar pedidos de autoridades.' },
  { n: 'Tinder, Hinge, OkCupid (Match Group)', portal: 'https://www.lert.matchgroup.com/', guia: null, obs: 'Portal único para os aplicativos do grupo. Útil em golpes do falso namoro.' },
  { n: 'Binance', portal: null, guia: 'https://www.binance.com/en/support/law-enforcement', obs: 'Dados de cliente e bloqueio de valores em cripto. Indique a carteira e o hash da transação.' },
];

const REGRAS_ACESSO = [
  ['Dados cadastrais (nome, filiação, endereço)', 'Requisição da autoridade policial', 'Art. 10, § 3º, Lei 12.965/2014; art. 2º, § 2º, Lei 12.830/2013; art. 11, Decreto 8.771/2016. Em organização criminosa: art. 15, Lei 12.850/2013; lavagem: art. 17-B, Lei 9.613/1998; crimes do art. 13-A do CPP (sequestro, tráfico de pessoas e outros).'],
  ['Registros de conexão (IP, data e hora)', 'Ordem judicial', 'Arts. 10, § 1º, e 22, Lei 12.965/2014. O provedor guarda por 1 ano (art. 13).'],
  ['Registros de acesso a aplicações', 'Ordem judicial', 'Arts. 15 e 22, Lei 12.965/2014. A aplicação guarda por 6 meses (art. 15).'],
  ['Preservação dos registros (sem entregar)', 'Requisição da autoridade policial', 'Arts. 13, § 2º, e 15, § 2º, Lei 12.965/2014. Pedir a ordem judicial em até 60 dias (art. 13, § 3º).'],
  ['Conteúdo de mensagens e arquivos', 'Ordem judicial', 'Art. 7º, III, e art. 10, § 2º, Lei 12.965/2014.'],
  ['Localização em tempo real (ERB) — tráfico de pessoas', 'Ordem judicial; sem resposta em 12 h, requisição direta', 'Art. 13-B do CPP, comunicando-se o juiz.'],
  ['Interceptação de comunicações', 'Ordem judicial', 'Lei 9.296/1996.'],
  ['Movimentação bancária e extratos', 'Ordem judicial', 'LC 105/2001 (sigilo bancário); bloqueios e informações via SISBAJUD.'],
];

function renderPlataformas() {
  setTitle('Requisições às plataformas');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Requisições às plataformas</h1>
        <p>Canais oficiais para autoridades, o que exige ordem judicial e o pedido de preservação para não perder dados enquanto a ordem é obtida.</p>
      </header>
      <div class="callout warn" style="margin-bottom:1rem">${icon('triangle-alert')}<span><strong>Preserve no primeiro dia.</strong> Plataformas apagam dados quando o usuário exclui a conta ou o conteúdo. O pedido de preservação não entrega nada, apenas congela os dados até chegar a ordem judicial.</span></div>

      <section class="section">
        <div class="section-head"><h2>Canais oficiais</h2><p>Endereços conferidos em dez/2026; podem mudar</p></div>
        <div class="list">${PLATAFORMAS.map((p) => `
          <div class="list-item of-plat">
            <span class="grow">
              <div class="list-title">${esc(p.n)}</div>
              <div class="list-sub">${esc(p.obs)}</div>
              <div class="copy-bar" style="margin-top:.4rem">
                ${p.portal ? `<a class="btn btn-secondary btn-sm" href="${esc(p.portal)}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'sm')}Portal para autoridades</a>` : ''}
                ${p.guia ? `<a class="btn btn-ghost btn-sm" href="${esc(p.guia)}" target="_blank" rel="noopener noreferrer">${icon('book-open', 'sm')}Guia oficial</a>` : ''}
              </div>
            </span>
          </div>`).join('')}</div>
        <p class="list-sub" style="margin-top:.5rem">Operadoras de telefonia, bancos, fintechs e marketplaces brasileiros (Mercado Livre, iFood, 99 e outros) não divulgam portal público: envie ofício ao setor jurídico ou de atendimento a autoridades da empresa.</p>
      </section>

      <section class="section">
        <div class="section-head"><h2>O que pedir e com qual instrumento</h2></div>
        <div class="list">${REGRAS_ACESSO.map(([o, i, b]) => `
          <div class="list-item"><span class="grow">
            <div class="list-title">${esc(o)}</div>
            <div class="list-sub"><span class="pill ${/^Requisição/.test(i) ? 'ok' : ''}">${esc(i)}</span> ${esc(b)}</div>
          </span></div>`).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Gerar pedido</h2><p>Preservação, dados cadastrais ou emergência.</p></div></div>
        <div class="card-body">
          <div class="field"><span class="legend">Tipo</span>
            <div class="segmented" role="group" aria-label="Tipo de pedido" id="plTipo">
              <button type="button" data-tipo="preservacao" aria-pressed="true">Preservação</button>
              <button type="button" data-tipo="cadastro" aria-pressed="false">Dados cadastrais</button>
              <button type="button" data-tipo="emergencia" aria-pressed="false">Emergência</button>
            </div></div>
          <div class="form-grid">
            <div class="field"><label for="plEmpresa">Plataforma / empresa</label>
              <input type="text" id="plEmpresa" list="plEmpresas" placeholder="Ex.: Meta Platforms" />
              <datalist id="plEmpresas">${PLATAFORMAS.map((p) => `<option value="${esc(p.n.split(' — ')[0])}">`).join('')}</datalist></div>
            <div class="field"><label for="plProc">Procedimento</label><input type="text" id="plProc" placeholder="Ex.: IP nº 123/2026" /></div>
          </div>
          <div class="field"><label for="plContas">Identificação das contas <span class="opt-tag">(uma por linha: link do perfil, usuário, telefone com +55, e-mail, ID)</span></label>
            <textarea id="plContas" rows="3" spellcheck="false" placeholder="https://www.instagram.com/usuario/&#10;+55 11 91234-5678"></textarea></div>
          <div class="form-grid">
            <div class="field"><label for="plDe">Período de interesse — início</label><input type="date" id="plDe" /></div>
            <div class="field"><label for="plAte">Fim</label><input type="date" id="plAte" /></div>
          </div>
          <div class="field"><label for="plFato">Fato investigado (resumo)</label>
            <textarea id="plFato" rows="2" placeholder="Ex.: estelionato mediante perfil falso de venda de veículos"></textarea></div>
          <div class="field hidden" id="plRiscoCampo"><label for="plRisco">Risco iminente (emergência)</label>
            <textarea id="plRisco" rows="2" placeholder="Ex.: vítima desaparecida desde 08/12, com mensagens de despedida enviadas pela conta"></textarea></div>
          <button type="button" class="btn btn-primary" id="plGerar">${icon('file-text', 'sm')}Gerar texto</button>
        </div>
      </section>
      <div id="plSaida"></div>
    </div>`);
  let tipo = 'preservacao';
  $('plTipo').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tipo]'); if (!b) return;
    tipo = b.dataset.tipo;
    $('plTipo').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    $('plRiscoCampo').classList.toggle('hidden', tipo !== 'emergencia');
  });
  $('plGerar').addEventListener('click', () => {
    $('plSaida').innerHTML = OF.blocoTexto('plTexto', { preservacao: 'Pedido de preservação', cadastro: 'Requisição de dados cadastrais', emergencia: 'Pedido emergencial' }[tipo], plTexto(tipo),
      'Envie pelo portal ou canal oficial da plataforma. Revise os campos entre colchetes.');
    $('plSaida').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function plTexto(tipo) {
  const u = profileUnit();
  const cidade = u?.mun || '[cidade]';
  const emp = $('plEmpresa').value.trim() || '[plataforma]';
  const proc = $('plProc').value.trim() || '[procedimento nº ___]';
  const contas = $('plContas').value.split('\n').map((s) => s.trim()).filter(Boolean);
  const fato = $('plFato').value.trim() || '[descrever o fato]';
  const fmt = (d) => d ? d.split('-').reverse().join('/') : '';
  const periodo = $('plDe').value || $('plAte').value ? `de ${fmt($('plDe').value) || '[início]'} ${$('plAte').value ? `a ${fmt($('plAte').value)}` : 'até a presente data'}` : '[período]';
  const lista = contas.length ? contas.map((c) => `• ${c}`).join('\n') : '• [identificação da conta]';
  const cab = `OFÍCIO Nº ____/${new Date().getFullYear()}
${u?.nome || '[unidade]'} — Polícia Civil do Estado de São Paulo, Brasil

${cidade}, ${OF.extenso()}.

A(o) ${emp}
`;
  const rodape = `
Solicito que o(s) usuário(s) não seja(m) notificado(s) deste pedido, para não comprometer a investigação.

Contato: ${u?.nome || '[unidade]'}${u?.tel ? ` — tel. ${u.tel}` : ''} — [e-mail institucional]

[Nome]
Delegado(a) de Polícia`;

  if (tipo === 'preservacao') return `${cab}Assunto: Pedido de preservação de registros e dados — ${proc}

No interesse do ${proc}, que apura ${fato}, com fundamento no art. 13, § 2º, e no art. 15, § 2º, da Lei nº 12.965/2014 (Marco Civil da Internet), REQUEIRO a PRESERVAÇÃO, inclusive por prazo superior ao legal, dos dados cadastrais, registros de acesso (IP, data, hora, fuso e porta lógica) e conteúdo armazenado relativos às contas abaixo, no período ${periodo}:

${lista}

A ordem judicial de acesso será requerida no prazo de 60 (sessenta) dias, nos termos do art. 13, § 3º, da mesma lei. Nenhum dado precisa ser entregue neste momento.
${rodape}`;

  if (tipo === 'cadastro') return `${cab}Assunto: Requisição de dados cadastrais — ${proc}

No interesse do ${proc}, que apura ${fato}, com fundamento no art. 2º, § 2º, da Lei nº 12.830/2013, no art. 10, § 3º, da Lei nº 12.965/2014 e no art. 11 do Decreto nº 8.771/2016, REQUISITO, no prazo de 5 (cinco) dias, os dados cadastrais (qualificação pessoal, filiação, endereço, e-mails e telefones vinculados, data de criação da conta) das contas abaixo:

${lista}

Requisito, ainda, a preservação dos registros de acesso dessas contas no período ${periodo} (art. 15, § 2º, da Lei nº 12.965/2014), até a apresentação da ordem judicial correspondente.
${rodape}`;

  const risco = $('plRisco').value.trim() || '[descrever o risco concreto e atual]';
  return `${cab}Assunto: PEDIDO EMERGENCIAL — risco à vida ou à integridade física — ${proc}

Esta unidade policial investiga ${fato} (${proc}) e há RISCO IMINENTE DE MORTE OU LESÃO GRAVE: ${risco}

Solicito, em caráter emergencial, as informações disponíveis que permitam localizar a vítima ou o autor e evitar o dano, em especial: dados cadastrais, endereços IP e horários dos acessos mais recentes, telefones e e-mails vinculados e, se houver, dados de localização das contas abaixo:

${lista}

Solicito também a preservação de todos os dados das contas (art. 13, § 2º, e art. 15, § 2º, da Lei nº 12.965/2014). As providências judiciais cabíveis serão adotadas em seguida.
${rodape}`;
}
