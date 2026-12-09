/* ============================================================
   PLANTÃO CHECK — Registro de evidência digital
   Três situações diferentes, cada uma com seu termo:
   1. internet  — o policial acessa e captura conteúdo público
   2. entregues — vítima/testemunha entrega arquivos (prints, áudios)
   3. celular   — conteúdo exibido no aparelho de alguém, com autorização
   + conferência de integridade (um arquivo ou lote com lista de hashes).
   Cada item (publicação, conversa, conjunto de arquivos) guarda os
   próprios arquivos e hashes. Nada é enviado: o hash é feito no aparelho.
   ============================================================ */

const EV_MODOS = {
  internet: {
    icone: 'globe', titulo: 'Conteúdo na internet',
    sub: 'Perfis, publicações, anúncios e sites que você acessa e captura',
    doc: 'Termo de captura de conteúdo em fonte aberta',
    item: 'Conteúdo', novoItem: 'Adicionar outro conteúdo',
    dicas: [
      'Capture a página inteira com o endereço (URL) e a data e hora visíveis na tela.',
      'Registre o perfil (nome de usuário e link), não só a publicação.',
      'Arquive cada página no Wayback Machine: é uma cópia datada feita por terceiro independente.',
      'Não use conta pessoal para acessar perfis de investigados.',
    ],
  },
  entregues: {
    icone: 'upload', titulo: 'Arquivos entregues',
    sub: 'Prints, áudios, vídeos ou documentos trazidos pela vítima ou testemunha',
    doc: 'Termo de recebimento de arquivos digitais',
    item: 'Conjunto de arquivos', novoItem: 'Adicionar outro conjunto',
    dicas: [
      'Calcule o hash no momento do recebimento, antes de qualquer cópia ou edição.',
      'Prefira o arquivo original (no WhatsApp, reenviado como “documento”) a um print do print.',
      'Registre de onde vieram os arquivos e quem os produziu.',
      'Se a conversa ainda está no celular, use também o registro “Conteúdo em celular”.',
    ],
  },
  celular: {
    icone: 'smartphone', titulo: 'Conteúdo em celular',
    sub: 'Conversas e telas exibidas no aparelho da vítima ou de quem autorizou',
    doc: 'Termo de registro de conteúdo exibido em aparelho celular',
    item: 'Conversa ou tela', novoItem: 'Adicionar outra conversa ou tela',
    dicas: [
      'Exige autorização do possuidor (termo de autorização de acesso) ou ordem judicial.',
      'Mostre na captura o nome e o número do contato, não só as mensagens.',
      'Role a conversa em ordem e capture sem pular trechos; anote o período registrado.',
      'Se houver suspeita de que o aparelho guarda prova relevante, considere a perícia em vez de prints.',
    ],
  },
};

const EV_PLATAFORMAS = ['Instagram', 'Facebook', 'WhatsApp', 'TikTok', 'Kwai', 'X (Twitter)', 'Telegram', 'YouTube', 'Mercado Livre', 'OLX', 'Site', 'Outra'];
const EV_APPS = ['WhatsApp', 'WhatsApp Business', 'Instagram Direct', 'Telegram', 'Facebook Messenger', 'SMS / Mensagens', 'Signal', 'E-mail', 'Galeria de fotos', 'Registro de chamadas', 'Aplicativo de banco', 'Outro'];

// Estado mantido enquanto o app estiver aberto (mudar de tela não apaga).
const EV = {
  modo: null,
  dados: { proc: '', fato: '', quando: '', nome: '', cargo: '' },
  modos: {
    internet: { campos: { metodo: 'Captura de tela (print) em computador', equip: '', acesso: 'Sem login (conteúdo público)' }, itens: [] },
    entregues: { campos: { entNome: '', entDoc: '', entQual: 'Vítima', entMeio: 'Pendrive ou cartão de memória', entOrigem: '', entDeclara: true }, itens: [] },
    celular: { campos: { posNome: '', posDoc: '', posQual: 'Vítima', aparelho: '', linha: '', autorizacao: 'Termo de autorização assinado pelo possuidor', autOutra: '', forma: 'Capturas de tela feitas pelo policial no próprio aparelho e transferidas', aparelhoDevolvido: true }, itens: [] },
  },
};

function evItemVazio(modo) {
  return modo === 'internet' ? { url: '', plataforma: 'Instagram', perfil: '', descricao: '', publicado: '', arquivos: [], wayback: null }
    : modo === 'entregues' ? { descricao: '', origem: '', arquivos: [] }
      : { app: 'WhatsApp', contato: '', periodo: '', descricao: '', arquivos: [] };
}

function renderEvidencia(modo) {
  setTitle('Registro de evidência digital');
  const ass = OF.assinatura();
  if (!EV.dados.nome) EV.dados.nome = ass.nome;
  if (!EV.dados.cargo) EV.dados.cargo = ass.cargo;
  if (!EV.dados.quando) EV.dados.quando = OF.agoraLocal();
  if (modo && (EV_MODOS[modo] || modo === 'conferir')) EV.modo = modo;
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Registro de evidência digital</h1>
        <p>Escolha a situação. Cada uma gera o termo adequado, com o código de integridade (hash SHA-256) de cada arquivo, para a cadeia de custódia (arts. 158-A a 158-F do CPP).</p>
      </header>
      <div class="ev-modos" role="tablist" aria-label="Situação">
        ${Object.entries(EV_MODOS).map(([k, m]) => `
          <button type="button" class="ev-modo" role="tab" data-ev-modo="${k}" aria-selected="${EV.modo === k}">
            <span class="tile-icon" style="--cat:var(--cat-digital)">${icon(m.icone)}</span>
            <span><span class="tile-title">${esc(m.titulo)}</span><span class="tile-sub">${esc(m.sub)}</span></span>
          </button>`).join('')}
        <button type="button" class="ev-modo" role="tab" data-ev-modo="conferir" aria-selected="${EV.modo === 'conferir'}">
          <span class="tile-icon" style="--cat:var(--cat-digital)">${icon('shield-check')}</span>
          <span><span class="tile-title">Conferir integridade</span><span class="tile-sub">Verificar se arquivos são os mesmos registrados no termo</span></span>
        </button>
      </div>
      <div id="evArea"></div>
    </div>`);
  document.querySelector('.ev-modos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ev-modo]'); if (!b) return;
    location.hash = '#/digital/evidencia/' + b.dataset.evModo;
  });
  const area = $('evArea');
  area.addEventListener('input', evBind);
  area.addEventListener('change', evBind);
  area.addEventListener('click', evClique);
  evDesenhar();
}

function evDesenhar() {
  const area = $('evArea'); if (!area) return;
  if (!EV.modo) { area.innerHTML = `<div class="callout" style="margin-top:1rem">${icon('info')}<span>Os arquivos <strong>não saem do seu aparelho</strong>: o hash é calculado no navegador. Guarde os originais sem editar, renomear ou recomprimir: qualquer alteração muda o hash.</span></div>`; return; }
  if (EV.modo === 'conferir') { evConferir(area); return; }
  const m = EV_MODOS[EV.modo], st = EV.modos[EV.modo];
  if (!st.itens.length) st.itens.push(evItemVazio(EV.modo));
  const d = EV.dados, c = st.campos;
  const sel = (k, ops, alvo = c) => ops.map((o) => `<option${alvo[k] === o ? ' selected' : ''}>${esc(o)}</option>`).join('');

  const blocoModo = EV.modo === 'internet' ? `
      <div class="form-grid">
        <div class="field"><label for="ev_metodo">Forma de captura</label>
          <select id="ev_metodo" data-ev="c.metodo">${sel('metodo', ['Captura de tela (print) em computador', 'Captura de tela (print) em celular', 'Gravação de tela em vídeo', 'Download do arquivo original', 'Página salva em PDF pelo navegador'])}</select></div>
        <div class="field"><label for="ev_acesso">Acesso utilizado</label>
          <select id="ev_acesso" data-ev="c.acesso">${sel('acesso', ['Sem login (conteúdo público)', 'Conta institucional', 'Outra conta (descrever no equipamento)'])}</select></div>
      </div>
      <div class="field"><label for="ev_equip">Equipamento e navegador <span class="opt-tag">(opcional)</span></label>
        <input type="text" id="ev_equip" data-ev="c.equip" value="${esc(c.equip)}" placeholder="Ex.: computador da unidade, Google Chrome" /></div>`
    : EV.modo === 'entregues' ? `
      <div class="form-grid">
        <div class="field"><label for="ev_entNome">Entregue por</label><input type="text" id="ev_entNome" data-ev="c.entNome" value="${esc(c.entNome)}" placeholder="Nome completo" /></div>
        <div class="field"><label for="ev_entDoc">Documento</label><input type="text" id="ev_entDoc" data-ev="c.entDoc" value="${esc(c.entDoc)}" placeholder="RG ou CPF" /></div>
        <div class="field"><label for="ev_entQual">Qualidade</label><select id="ev_entQual" data-ev="c.entQual">${sel('entQual', ['Vítima', 'Testemunha', 'Declarante', 'Representante legal da vítima', 'Advogado(a)', 'Outra'])}</select></div>
        <div class="field"><label for="ev_entMeio">Meio de entrega</label><select id="ev_entMeio" data-ev="c.entMeio">${sel('entMeio', ['Pendrive ou cartão de memória', 'Transferência do celular do entregante', 'E-mail institucional', 'WhatsApp institucional', 'CD/DVD', 'Outro'])}</select></div>
      </div>
      <label class="check-line"><input type="checkbox" data-ev="c.entDeclara" ${c.entDeclara ? 'checked' : ''} /> <span>O entregante declara que os arquivos são cópia fiel do que recebeu ou visualizou e que não os editou.</span></label>`
      : `
      <div class="form-grid">
        <div class="field"><label for="ev_posNome">Possuidor do aparelho</label><input type="text" id="ev_posNome" data-ev="c.posNome" value="${esc(c.posNome)}" placeholder="Nome completo" /></div>
        <div class="field"><label for="ev_posDoc">Documento</label><input type="text" id="ev_posDoc" data-ev="c.posDoc" value="${esc(c.posDoc)}" placeholder="RG ou CPF" /></div>
        <div class="field"><label for="ev_posQual">Qualidade</label><select id="ev_posQual" data-ev="c.posQual">${sel('posQual', ['Vítima', 'Testemunha', 'Declarante', 'Investigado(a)', 'Outra'])}</select></div>
        <div class="field"><label for="ev_aparelho">Aparelho</label><input type="text" id="ev_aparelho" data-ev="c.aparelho" value="${esc(c.aparelho)}" placeholder="Ex.: Samsung Galaxy A54, cor preta" /></div>
        <div class="field"><label for="ev_linha">Número da linha <span class="opt-tag">(opcional)</span></label><input type="text" id="ev_linha" data-ev="c.linha" value="${esc(c.linha)}" placeholder="(11) 91234-5678" /></div>
        <div class="field"><label for="ev_autorizacao">Base do acesso</label><select id="ev_autorizacao" data-ev="c.autorizacao">${sel('autorizacao', ['Termo de autorização assinado pelo possuidor', 'Autorização do possuidor registrada neste termo', 'Ordem judicial'])}</select></div>
      </div>
      <div class="field"><label for="ev_autOutra">Nº da ordem judicial ou observação <span class="opt-tag">(opcional)</span></label><input type="text" id="ev_autOutra" data-ev="c.autOutra" value="${esc(c.autOutra)}" /></div>
      <div class="field"><label for="ev_forma">Forma de registro</label><select id="ev_forma" data-ev="c.forma">${sel('forma', ['Capturas de tela feitas pelo policial no próprio aparelho e transferidas', 'Fotografias da tela feitas com câmera da unidade', 'Gravação de tela feita no próprio aparelho e transferida', 'Exportação da conversa pelo próprio aplicativo'])}</select></div>
      <label class="check-line"><input type="checkbox" data-ev="c.aparelhoDevolvido" ${c.aparelhoDevolvido ? 'checked' : ''} /> <span>O aparelho foi manuseado na presença do possuidor e devolvido a ele ao final.</span></label>
      <p class="list-sub" style="margin-top:.5rem">Precisa do termo de autorização? <button type="button" class="btn-link" data-open="doc-celular">Abrir “Extração de celular”</button>.</p>`;

  area.innerHTML = `
    <div class="callout" style="margin:1rem 0">${icon('info')}<span><strong>Boas práticas:</strong> ${m.dicas.map(esc).join(' ')}</span></div>
    <section class="card">
      <div class="card-head"><div><h2>${EV.modo === 'internet' ? 'Como foi feita a captura' : EV.modo === 'entregues' ? 'Quem entregou' : 'Aparelho e autorização'}</h2></div></div>
      <div class="card-body">${blocoModo}</div>
    </section>
    <div id="evItens">${st.itens.map((it, i) => evItemHtml(it, i)).join('')}</div>
    <button type="button" class="btn btn-secondary" id="evNovoItem" style="margin-bottom:1rem">${icon('plus', 'sm')}${esc(m.novoItem)}</button>
    <section class="card">
      <div class="card-head"><div><h2>Registro</h2></div></div>
      <div class="card-body">
        <div class="form-grid">
          <div class="field"><label for="ev_proc">Procedimento <span class="opt-tag">(opcional)</span></label><input type="text" id="ev_proc" data-ev="d.proc" value="${esc(d.proc)}" placeholder="Ex.: BO nº AB1234/2026" /></div>
          <div class="field"><label for="ev_quando">Data e hora do registro</label><input type="datetime-local" id="ev_quando" data-ev="d.quando" value="${esc(d.quando)}" /></div>
          <div class="field"><label for="ev_nome">Responsável</label><input type="text" id="ev_nome" data-ev="d.nome" value="${esc(d.nome)}" /></div>
          <div class="field"><label for="ev_cargo">Cargo</label><input type="text" id="ev_cargo" data-ev="d.cargo" value="${esc(d.cargo)}" /></div>
        </div>
        <div class="field"><label for="ev_fato">Fato investigado <span class="opt-tag">(opcional)</span></label><input type="text" id="ev_fato" data-ev="d.fato" value="${esc(d.fato)}" placeholder="Ex.: ameaça (art. 147 do CP)" /></div>
        <div class="copy-bar">
          <button type="button" class="btn btn-primary" data-ev-acao="imprimir">${icon('printer', 'sm')}Gerar termo (imprimir / PDF)</button>
          <button type="button" class="btn btn-secondary" data-ev-acao="copiar">${icon('copy', 'sm')}Copiar com formatação</button>
          <button type="button" class="btn btn-ghost" data-ev-acao="hashes">${icon('file-text', 'sm')}Baixar lista de hashes (.txt)</button>
          <button type="button" class="btn btn-ghost" data-ev-acao="limpar">${icon('rotate-ccw', 'sm')}Novo registro</button>
        </div>
        <p class="list-sub" style="margin-top:.5rem">Grave a lista de hashes junto com os arquivos (pendrive, mídia ou sistema): ela permite conferir depois, em “Conferir integridade”.</p>
      </div>
    </section>`;

  area.querySelectorAll('.of-drop').forEach((drop) => ligarDrop(drop, (files) => evAdicionarArquivos(Number(drop.dataset.item), files)));
  $('evNovoItem').addEventListener('click', () => { st.itens.push(evItemVazio(EV.modo)); evDesenharItens(); });
}

function evItemHtml(it, i) {
  const m = EV_MODOS[EV.modo];
  const opt = (lista, v) => lista.map((o) => `<option${v === o ? ' selected' : ''}>${esc(o)}</option>`).join('');
  const campos = EV.modo === 'internet' ? `
      <div class="field"><label>Endereço (URL)</label><input type="url" data-ev="i.${i}.url" value="${esc(it.url)}" placeholder="https://www.instagram.com/p/..." spellcheck="false" /></div>
      <div class="form-grid">
        <div class="field"><label>Plataforma</label><select data-ev="i.${i}.plataforma">${opt(EV_PLATAFORMAS, it.plataforma)}</select></div>
        <div class="field"><label>Perfil / identificação</label><input type="text" data-ev="i.${i}.perfil" value="${esc(it.perfil)}" placeholder="@usuario, nome exibido, ID" /></div>
      </div>
      <div class="field"><label>O que foi capturado</label><textarea rows="2" data-ev="i.${i}.descricao" placeholder="Ex.: publicação com ameaça à vítima e 3 comentários">${esc(it.descricao)}</textarea></div>
      <div class="field"><label>Data da publicação <span class="opt-tag">(se visível)</span></label><input type="text" data-ev="i.${i}.publicado" value="${esc(it.publicado)}" placeholder="Ex.: 05/12/2026 às 14h" /></div>`
    : EV.modo === 'entregues' ? `
      <div class="field"><label>Conteúdo dos arquivos</label><textarea rows="2" data-ev="i.${i}.descricao" placeholder="Ex.: 12 capturas da conversa no WhatsApp com o contato “Fulano” (+55 11 9...)">${esc(it.descricao)}</textarea></div>
      <div class="field"><label>Origem declarada</label><input type="text" data-ev="i.${i}.origem" value="${esc(it.origem)}" placeholder="Ex.: prints feitos pela própria vítima no celular dela em 06/12/2026" /></div>`
      : `
      <div class="form-grid">
        <div class="field"><label>Aplicativo</label><select data-ev="i.${i}.app">${opt(EV_APPS, it.app)}</select></div>
        <div class="field"><label>Contato / conversa</label><input type="text" data-ev="i.${i}.contato" value="${esc(it.contato)}" placeholder="Nome exibido e número ou usuário" /></div>
      </div>
      <div class="field"><label>Período das mensagens registradas</label><input type="text" data-ev="i.${i}.periodo" value="${esc(it.periodo)}" placeholder="Ex.: de 01/12/2026 a 06/12/2026" /></div>
      <div class="field"><label>Descrição</label><textarea rows="2" data-ev="i.${i}.descricao" placeholder="Ex.: mensagens de ameaça e áudio de 0:42">${esc(it.descricao)}</textarea></div>`;
  const wb = EV.modo === 'internet' ? `
      <div class="copy-bar" style="margin-top:.25rem">
        <button type="button" class="btn btn-ghost btn-sm" data-ev-wb="salvar" data-item="${i}">${icon('external-link', 'sm')}Arquivar no Wayback</button>
        <button type="button" class="btn btn-ghost btn-sm" data-ev-wb="buscar" data-item="${i}">${icon('refresh-cw', 'sm')}Buscar cópia arquivada</button>
      </div>
      <div class="list-sub" id="evWb${i}">${evWaybackTexto(it)}</div>` : '';
  return `
    <section class="card ev-item">
      <div class="card-head"><div><h2>${esc(m.item)} ${i + 1}</h2></div>
        ${EV.modos[EV.modo].itens.length > 1 ? `<button type="button" class="icon-btn" data-ev-rem="${i}" aria-label="Remover ${esc(m.item)} ${i + 1}">${icon('trash-2', 'sm')}</button>` : ''}</div>
      <div class="card-body">
        ${campos}
        ${wb}
        <label class="of-drop" data-item="${i}">${icon('upload')}<span><strong>Adicionar arquivos</strong> ou arrastar para cá</span>
          <input type="file" multiple data-ev-arq="${i}" /></label>
        <div id="evArq${i}">${evArquivosHtml(it, i)}</div>
      </div>
    </section>`;
}

function evArquivosHtml(it, i) {
  if (!it.arquivos.length) return '';
  return `<div class="list" style="margin-top:.6rem">${it.arquivos.map((a, j) => `
    <div class="list-item">
      <span class="grow">
        <div class="list-title" style="word-break:break-all">${i + 1}.${j + 1} — ${esc(a.nome)}</div>
        <div class="list-sub">${OF.bytes(a.tamanho)} · ${esc(a.tipo)}${a.modificado ? ` · modificado em ${esc(OF.dataHora(a.modificado))}` : ''}</div>
        <div class="list-sub">SHA-256: ${a.hash ? `<span class="mono of-hash">${esc(a.hash)}</span>` : `${icon('loader-circle', 'spin')} calculando…`}</div>
      </span>
      <button type="button" class="icon-btn" data-ev-rema="${i}.${j}" aria-label="Remover ${esc(a.nome)}">${icon('x', 'sm')}</button>
    </div>`).join('')}</div>`;
}

function evWaybackTexto(it) {
  if (!it.wayback) return '';
  if (it.wayback === 'nenhuma') return 'Nenhuma cópia encontrada ainda. Se acabou de arquivar, aguarde alguns minutos e busque de novo.';
  const antigo = Date.now() - it.wayback.quando.getTime() > 86400000;
  return `Cópia arquivada em ${esc(OF.dataHora(it.wayback.quando))}${antigo ? ' — <strong>anterior a hoje</strong>; arquive de novo para registrar a versão atual' : ''} · <a href="${esc(it.wayback.url)}" target="_blank" rel="noopener noreferrer">abrir</a>`;
}

function evDesenharItens() {
  const el = $('evItens'); if (!el) return;
  el.innerHTML = EV.modos[EV.modo].itens.map((it, i) => evItemHtml(it, i)).join('');
  el.querySelectorAll('.of-drop').forEach((drop) => ligarDrop(drop, (files) => evAdicionarArquivos(Number(drop.dataset.item), files)));
}

function evBind(e) {
  if (!EV_MODOS[EV.modo]) return;
  const k = e.target.dataset?.ev;
  if (k) {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const [alvo, a, b] = k.split('.');
    if (alvo === 'd') EV.dados[a] = v;
    else if (alvo === 'c') EV.modos[EV.modo].campos[a] = v;
    else if (alvo === 'i') EV.modos[EV.modo].itens[Number(a)][b] = v;
    return;
  }
  if (e.type === 'change' && e.target.dataset?.evArq !== undefined) {
    evAdicionarArquivos(Number(e.target.dataset.evArq), [...e.target.files]);
    e.target.value = '';
  }
}

async function evAdicionarArquivos(i, files) {
  const it = EV.modos[EV.modo].itens[i]; if (!it) return;
  for (const f of files) {
    if (f.size > 800 * 1048576) { showToast(`${f.name}: acima de 800 MB; calcule o hash em um computador.`); continue; }
    const a = { nome: f.name, tamanho: f.size, tipo: f.type || 'desconhecido', modificado: f.lastModified ? new Date(f.lastModified) : null, hash: null };
    it.arquivos.push(a);
    const el = $('evArq' + i); if (el) el.innerHTML = evArquivosHtml(it, i);
    try { a.hash = await OF.sha256(f); } catch (err) { a.hash = 'erro ao calcular'; }
    const el2 = $('evArq' + i); if (el2) el2.innerHTML = evArquivosHtml(it, i);
  }
}

async function evClique(e) {
  if (!EV_MODOS[EV.modo]) return;
  const st = EV.modos[EV.modo];
  const rem = e.target.closest('[data-ev-rem]');
  if (rem) { st.itens.splice(Number(rem.dataset.evRem), 1); evDesenharItens(); return; }
  const rema = e.target.closest('[data-ev-rema]');
  if (rema) { const [i, j] = rema.dataset.evRema.split('.').map(Number); st.itens[i].arquivos.splice(j, 1); $('evArq' + i).innerHTML = evArquivosHtml(st.itens[i], i); return; }
  const wb = e.target.closest('[data-ev-wb]');
  if (wb) {
    const i = Number(wb.dataset.item), it = st.itens[i];
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(it.url || '')) { showToast('Informe o endereço (URL) do conteúdo.'); return; }
    if (wb.dataset.evWb === 'salvar') { window.open('https://web.archive.org/save/' + it.url, '_blank', 'noopener'); return; }
    $('evWb' + i).innerHTML = `${icon('loader-circle', 'spin')} Consultando o Internet Archive…`;
    try {
      const j = await obterJson('https://archive.org/wayback/available?url=' + encodeURIComponent(it.url));
      const s = j?.archived_snapshots?.closest;
      it.wayback = s?.available ? { url: s.url.replace(/^http:/, 'https:'), quando: waybackData(s.timestamp) } : 'nenhuma';
    } catch (err) { it.wayback = null; showToast('Falha ao consultar o Internet Archive.'); }
    $('evWb' + i).innerHTML = evWaybackTexto(it);
    return;
  }
  const ac = e.target.closest('[data-ev-acao]');
  if (!ac) return;
  const acao = ac.dataset.evAcao;
  if (acao === 'limpar') {
    if (!confirm('Começar um novo registro? Os dados desta situação serão apagados.')) return;
    st.itens = []; EV.dados.proc = ''; EV.dados.fato = ''; EV.dados.quando = OF.agoraLocal();
    Object.keys(st.campos).forEach((k) => { if (typeof st.campos[k] === 'string' && /Nome|Doc|Origem|aparelho|linha|autOutra|equip/.test(k)) st.campos[k] = ''; });
    evDesenhar(); return;
  }
  if (acao === 'hashes') {
    const arqs = st.itens.flatMap((it) => it.arquivos);
    if (!arqs.length) { showToast('Nenhum arquivo adicionado.'); return; }
    if (arqs.some((a) => !a.hash)) { showToast('Aguarde o cálculo dos hashes.'); return; }
    baixarTexto(`hashes-${(EV.dados.proc || 'registro').replace(/[^\w-]+/g, '_')}.txt`, evManifesto());
    return;
  }
  const t = evTermo(); if (!t) return;
  if (acao === 'imprimir') OF.imprimir(t.titulo, t.html);
  else OF.copiarHtml(t.titulo, t.html, ac);
}

function evManifesto() {
  const d = EV.dados;
  const linhas = [
    `# Lista de hashes SHA-256 — ${EV_MODOS[EV.modo].doc}`,
    `# Procedimento: ${d.proc || '-'}`,
    `# Registro: ${d.quando ? OF.dataHora(new Date(d.quando)) : '-'} — ${d.nome || '-'}${d.cargo ? ', ' + d.cargo : ''}`,
    '# Formato: <hash>  <arquivo> (compatível com sha256sum -c)',
  ];
  EV.modos[EV.modo].itens.forEach((it) => it.arquivos.forEach((a) => linhas.push(`${a.hash}  ${a.nome}`)));
  return linhas.join('\n') + '\n';
}

function evTermo() {
  const st = EV.modos[EV.modo], c = st.campos, d = EV.dados, m = EV_MODOS[EV.modo];
  const itens = st.itens.filter((it) => it.arquivos.length || it.url || it.descricao || it.contato);
  if (!itens.length) { showToast('Preencha ao menos um item com descrição ou arquivos.'); return null; }
  if (itens.some((it) => it.arquivos.some((a) => !a.hash))) { showToast('Aguarde o cálculo dos hashes.'); return null; }
  if (EV.modo === 'internet' && itens.some((it) => !it.url)) { showToast('Informe o endereço (URL) de cada conteúdo.'); return null; }
  if (EV.modo === 'entregues' && !c.entNome.trim()) { showToast('Informe quem entregou os arquivos.'); return null; }
  if (EV.modo === 'celular' && !c.posNome.trim()) { showToast('Informe o possuidor do aparelho.'); return null; }

  const e = esc, u = profileUnit();
  const quando = d.quando ? new Date(d.quando) : new Date();
  const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nome = d.nome.trim() || '[nome]', cargo = d.cargo.trim() || '[cargo]';
  const P = (t) => `<p style="text-align:justify;margin:0 0 9pt">${t}</p>`;
  const td = 'border:1px solid #000;padding:3px 5px;vertical-align:top;font-size:9.5pt';
  const tabela = (it, i) => it.arquivos.length ? `<table style="width:100%;border-collapse:collapse;margin:2pt 0 10pt"><thead><tr>
      <th style="${td}">Nº</th><th style="${td}">Arquivo</th><th style="${td}">Tamanho</th><th style="${td}">SHA-256</th></tr></thead><tbody>
      ${it.arquivos.map((a, j) => `<tr><td style="${td};white-space:nowrap">${i + 1}.${j + 1}</td><td style="${td};word-break:break-all">${e(a.nome)}</td><td style="${td};white-space:nowrap">${e(OF.bytes(a.tamanho))}</td><td style="${td};font-family:monospace;font-size:8pt;word-break:break-all">${e(a.hash)}</td></tr>`).join('')}
      </tbody></table>` : P('<em>Sem arquivo anexado a este item.</em>');
  const local = u ? `na ${e(u.nome)}, ` : '';
  const ref = `${d.proc ? `, relacionado ao ${e(d.proc)}` : ''}${d.fato ? ` (${e(d.fato)})` : ''}`;
  let html = '';
  const assinaturas = [`<strong>${e(nome)}</strong><br>${e(cargo)}`];

  if (EV.modo === 'internet') {
    html += P(`Aos ${e(OF.extenso(quando))}, às ${e(hora)}, ${local}eu, <strong>${e(nome)}</strong>, ${e(cargo)}, acessei e registrei o conteúdo digital abaixo descrito, disponível em fonte aberta na internet${ref}.`);
    html += P(`<strong>Forma de captura:</strong> ${e(c.metodo)}. <strong>Acesso:</strong> ${e(c.acesso)}${c.equip ? `. <strong>Equipamento:</strong> ${e(c.equip)}` : ''}.`);
    itens.forEach((it, i) => {
      html += P(`<strong>Item ${i + 1} — ${e(it.plataforma)}${it.perfil ? `, ${e(it.perfil)}` : ''}.</strong> Endereço: <span style="word-break:break-all">${e(it.url)}</span>.${it.publicado ? ` Publicação de ${e(it.publicado)}.` : ''}${it.descricao ? ` ${e(it.descricao)}` : ''}`);
      if (it.wayback && it.wayback !== 'nenhuma') html += P(`Cópia independente arquivada no Internet Archive (Wayback Machine) em ${e(OF.dataHora(it.wayback.quando))}: <span style="word-break:break-all">${e(it.wayback.url)}</span>.`);
      html += tabela(it, i);
    });
  } else if (EV.modo === 'entregues') {
    html += P(`Aos ${e(OF.extenso(quando))}, às ${e(hora)}, ${local}compareceu <strong>${e(c.entNome)}</strong>${c.entDoc ? `, ${e(c.entDoc)}` : ''}, na qualidade de ${e(c.entQual.toLowerCase())}, e entregou a mim, <strong>${e(nome)}</strong>, ${e(cargo)}, os arquivos digitais abaixo relacionados${ref}, por meio de: ${e(c.entMeio.toLowerCase())}.`);
    if (c.entDeclara) html += P('O entregante declarou que os arquivos são cópia fiel do conteúdo que recebeu ou visualizou e que não os editou.');
    itens.forEach((it, i) => {
      html += P(`<strong>Conjunto ${i + 1}.</strong> ${it.descricao ? e(it.descricao) : ''}${it.origem ? ` Origem declarada: ${e(it.origem)}.` : ''}`);
      html += tabela(it, i);
    });
    assinaturas.push(`<strong>${e(c.entNome)}</strong><br>${e(c.entQual)}`);
  } else {
    const base = c.autorizacao === 'Ordem judicial' ? `em cumprimento a ordem judicial${c.autOutra ? ` (${e(c.autOutra)})` : ''}`
      : c.autorizacao.startsWith('Termo') ? `mediante autorização expressa do possuidor, formalizada em termo próprio${c.autOutra ? ` (${e(c.autOutra)})` : ''}`
        : `mediante autorização expressa do possuidor, que a confirma ao assinar este termo${c.autOutra ? ` (${e(c.autOutra)})` : ''}`;
    html += P(`Aos ${e(OF.extenso(quando))}, às ${e(hora)}, ${local}eu, <strong>${e(nome)}</strong>, ${e(cargo)}, ${base}, procedi ao registro do conteúdo exibido no aparelho celular ${c.aparelho ? `<strong>${e(c.aparelho)}</strong>` : '[aparelho]'}${c.linha ? `, linha ${e(c.linha)}` : ''}, de posse de <strong>${e(c.posNome)}</strong>${c.posDoc ? `, ${e(c.posDoc)}` : ''}, ${e(c.posQual.toLowerCase())}${ref}.`);
    html += P(`<strong>Forma de registro:</strong> ${e(c.forma)}.${c.aparelhoDevolvido ? ' O aparelho foi manuseado na presença do possuidor e a ele devolvido ao final.' : ''}`);
    itens.forEach((it, i) => {
      html += P(`<strong>Item ${i + 1} — ${e(it.app)}${it.contato ? `, conversa com ${e(it.contato)}` : ''}.</strong>${it.periodo ? ` Período: ${e(it.periodo)}.` : ''}${it.descricao ? ` ${e(it.descricao)}` : ''}`);
      html += tabela(it, i);
    });
    assinaturas.push(`<strong>${e(c.posNome)}</strong><br>Possuidor(a) do aparelho`);
  }
  html += P('Para cada arquivo foi calculado o código hash pelo algoritmo SHA-256, que funciona como impressão digital do arquivo: qualquer alteração, por mínima que seja, produz código diferente, permitindo verificar posteriormente sua integridade. Os arquivos foram preservados em sua forma original e ficam à disposição da Autoridade Policial para juntada aos autos e eventual perícia, observados os arts. 158-A a 158-F do Código de Processo Penal. Nada mais havendo, lavrou-se o presente termo.');
  html += `<table style="width:100%;margin-top:30pt;page-break-inside:avoid"><tr>${assinaturas.map((a) => `<td style="text-align:center;vertical-align:top;padding:0 8pt;font-size:11pt">________________________________<br>${a}</td>`).join('')}</tr></table>`;
  return { titulo: m.doc, html };
}

/* ── Conferir integridade ───────────────────────────────────── */
function evConferir(area) {
  area.innerHTML = `
    <section class="card" style="margin-top:1rem">
      <div class="card-head"><div><h2>Conferir integridade</h2><p>Cole os hashes do termo ou carregue a lista (.txt) e escolha os arquivos. O app diz quais conferem.</p></div></div>
      <div class="card-body">
        <div class="field"><label for="cfLista">Hashes registrados <span class="opt-tag">(um por linha; pode colar a lista inteira)</span></label>
          <textarea id="cfLista" rows="4" class="mono" spellcheck="false" placeholder="e523e54d8c29...  foto.jpg"></textarea></div>
        <div class="copy-bar" style="margin-top:0">
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">${icon('file-text', 'sm')}Carregar lista .txt<input type="file" id="cfTxt" accept=".txt,.sha256,text/plain" hidden /></label>
        </div>
        <label class="of-drop" style="margin-top:.75rem">${icon('upload')}<span><strong>Escolher arquivos a conferir</strong> ou arrastar para cá</span>
          <input type="file" id="cfArquivos" multiple /></label>
        <div id="cfRes"></div>
      </div>
    </section>`;
  $('cfTxt').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) $('cfLista').value = await f.text(); });
  const conferir = async (files) => {
    const ref = new Map();
    $('cfLista').value.split('\n').forEach((l) => {
      const m = l.trim().match(/^([a-f0-9]{64})\b\s*\*?(.*)$/i);
      if (m) ref.set(m[1].toLowerCase(), m[2].trim());
    });
    const out = $('cfRes');
    out.innerHTML = `<p class="list-sub">${icon('loader-circle', 'spin')} Calculando…</p>`;
    const res = [];
    for (const f of files) {
      const h = await OF.sha256(f);
      res.push({ nome: f.name, h, ok: ref.has(h), nomeReg: ref.get(h) });
    }
    out.innerHTML = `<div class="list" style="margin-top:.75rem">${res.map((r) => `
      <div class="list-item"><span class="tile-icon" style="--cat:${r.ok ? 'var(--success)' : 'var(--warning)'}">${icon(r.ok ? 'circle-check' : 'triangle-alert')}</span>
        <span class="grow"><div class="list-title" style="word-break:break-all">${esc(r.nome)} — ${r.ok ? 'confere' : ref.size ? 'não confere' : 'hash calculado'}</div>
          <div class="list-sub">${r.ok && r.nomeReg && r.nomeReg !== r.nome ? `Registrado como “${esc(r.nomeReg)}”. ` : ''}<span class="mono of-hash">${r.h}</span></div></span></div>`).join('')}</div>
      ${ref.size ? `<p class="list-sub" style="margin-top:.5rem">${res.filter((r) => r.ok).length} de ${res.length} arquivo(s) conferem. Arquivo que não confere foi alterado ou não é o mesmo registrado.</p>` : ''}`;
  };
  $('cfArquivos').addEventListener('change', (e) => { if (e.target.files.length) conferir([...e.target.files]); e.target.value = ''; });
  ligarDrop(area.querySelector('.of-drop'), conferir);
}

function waybackData(ts) {
  const m = String(ts).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
  return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(NaN);
}
