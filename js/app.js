/* ============================================================
   PLANTÃO CHECK — App v4
   Rotas por hash (#/...), renderização por view, eventos delegados.
   Todo texto vindo do usuário ou do banco passa por esc().
   ============================================================ */
'use strict';

// ── UTILIDADES ────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const isMobile = () => window.matchMedia('(max-width: 960px)').matches;

const S = {
  user: null,
  profile: null,
  custom: [],
  // checklist em execução
  occ: null,
  sections: [],
  check: {},
  triage: {},
  collapsed: {},
  timer: null,
  syncTimer: null,
  pendingTriageId: null,
  currentTemplate: null,
  currentEmail: null,
  lastFocus: [],
};

// Armazenamento local por usuário (conveniências e progresso offline)
const store = {
  key(k) { return `pc:${S.user?.id || 'anon'}:${k}`; },
  get(k, d = null) {
    try { const v = localStorage.getItem(this.key(k)); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
  },
  set(k, v) { try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(this.key(k)); } catch (e) {} },
};

function allOccurrences() { return [...OCCURRENCES, ...S.custom]; }
function findOcc(id) { return allOccurrences().find((o) => o.id === id); }
function countItems(sections) { return sections.reduce((a, s) => a + s.items.length, 0); }

// ── TOAST / SYNC ──────────────────────────────────────────────
function showToast(msg) {
  let t = $('appToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'appToast';
    t.className = 'app-toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('toast-show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('toast-show'), 2800);
}

function setSync(state) {
  const el = $('syncDot');
  if (!el) return;
  el.className = 'sync-dot ' + state;
  const label = { ok: 'Sincronizado com a sua conta', busy: 'Sincronizando…', off: 'Sem conexão — alterações salvas neste aparelho' }[state] || '';
  el.title = label;
  el.setAttribute('aria-label', label);
}

async function copyText(text, btn, label = 'Copiar') {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      btn.classList.add('copied');
      btn.innerHTML = icon('check', 'sm') + 'Copiado';
      setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = icon('copy', 'sm') + esc(label); }, 2200);
    } else showToast('Copiado');
  } catch (e) {
    showToast('Não foi possível copiar. Selecione o texto manualmente.');
  }
}

// ── MODAIS ────────────────────────────────────────────────────
function openModal(id, backdropId) {
  S.lastFocus.push(document.activeElement);
  $(backdropId)?.classList.remove('hidden');
  $(id)?.classList.remove('hidden');
  setTimeout(() => $(id)?.querySelector('input:not([type=hidden]), select, textarea, button.choice')?.focus(), 30);
}
function closeModalEl(id, backdropId) {
  const m = $(id);
  if (!m || m.classList.contains('hidden')) return false;
  m.classList.add('hidden');
  $(backdropId)?.classList.add('hidden');
  const f = S.lastFocus.pop();
  if (f && document.contains(f)) f.focus?.();
  return true;
}

// Trava a rolagem da página enquanto há diálogo aberto
const _modalObserver = new MutationObserver(() => {
  const open = document.querySelector('.modal:not(.hidden), .palette:not(.hidden), .onboarding:not(.hidden)');
  document.body.style.overflow = open ? 'hidden' : '';
});

// Compatibilidade: pcsp-doc.js chama toggleSidebar() ao abrir documentos no celular
function toggleSidebar() { closeSidebar(); }
function openSidebar() {
  $('sidebar').classList.add('open');
  $('sidebarOverlay').classList.add('active');
}
function closeSidebar() {
  $('sidebar')?.classList.remove('open');
  $('sidebarOverlay')?.classList.remove('active');
}

// ── USUÁRIO / PERFIL ──────────────────────────────────────────
function displayName() {
  const n = S.profile?.nome || S.user?.name;
  if (n) return n;
  return (S.user?.email || '').split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
function firstName() { return displayName().split(' ')[0] || ''; }

function renderUser() {
  const name = displayName();
  const initials = name.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  $('userAvatar').innerHTML = S.user.avatar
    ? `<img src="${esc(S.user.avatar)}" alt="" referrerpolicy="no-referrer" />`
    : esc(initials);
  $('userName').textContent = name;
  $('userSub').textContent = S.profile?.unidade_nome || S.user.email;
  $('unitChipText').textContent = S.profile?.unidade_nome || 'Definir lotação';
}

const CARGOS = [
  'Delegado de Polícia', 'Delegada de Polícia',
  'Escrivão de Polícia', 'Escrivã de Polícia',
  'Investigador de Polícia', 'Investigadora de Polícia',
  'Agente Policial', 'Agente de Telecomunicações Policial',
  'Papiloscopista Policial', 'Auxiliar de Papiloscopista Policial',
  'Outro',
];
function cargoOptions(atual) {
  return `<option value="">Selecione…</option>` +
    CARGOS.map((c) => `<option value="${esc(c)}"${c === atual ? ' selected' : ''}>${esc(c)}</option>`).join('');
}
function perfilCompleto(p) { return !!(p && p.nome && p.cargo && p.departamento && p.unidade_nome); }

function profileUnit() {
  const p = S.profile;
  if (!p || typeof PCSP_UNITS === 'undefined') return null;
  return PCSP_UNITS.find((u) => u.dept_raw === p.departamento && u.nome === p.unidade_nome && (u.div || '') === (p.unidade_div || '')) || null;
}

// ── SELETOR DE UNIDADE (onboarding e ajustes) ─────────────────
function mountUnitPicker(container, initial) {
  const depts = PCDoc.getDeptList();
  const uid = 'up' + Math.random().toString(36).slice(2, 7);
  container.innerHTML = `
    <div class="field">
      <label for="${uid}Dept">Departamento</label>
      <select id="${uid}Dept">
        <option value="">Selecione…</option>
        ${depts.map((d) => `<option value="${esc(d.raw)}">${esc(d.label)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label for="${uid}Unit">Unidade</label>
      <input type="search" id="${uid}Filter" placeholder="Filtrar por nome ou cidade" autocomplete="off" disabled />
      <select id="${uid}Unit" disabled><option value="">Selecione o departamento primeiro</option></select>
    </div>
    <div class="unit-preview hidden" id="${uid}Preview"></div>`;

  const deptSel = $(uid + 'Dept'), unitSel = $(uid + 'Unit'), filter = $(uid + 'Filter'), preview = $(uid + 'Preview');
  let units = [];
  filter.disabled = false;
  filter.placeholder = 'Buscar unidade por nome ou cidade';

  // Sem departamento escolhido, a busca percorre todas as unidades do estado
  function fillUnits(keepKey) {
    const q = norm(filter.value).trim();
    const todos = !deptSel.value;
    // cada palavra digitada precisa iniciar alguma palavra (em qualquer ordem) do nome, cidade ou divisão
    const tokens = q.replace(/[.\-–—]/g, ' ').split(/\s+/).filter(Boolean);
    const casa = (u) => { const h = ' ' + norm(`${u.nome} ${u.mun} ${u.div}`).replace(/[.\-–—/()]/g, ' '); return tokens.every((t) => h.includes(' ' + t)); };
    units = todos
      ? (q.length >= 2 ? PCSP_UNITS.filter(casa).slice(0, 150) : [])
      : PCSP_UNITS.filter((u) => u.dept_raw === deptSel.value && (!tokens.length || casa(u)));
    units.sort((a, b) => (a.div || '').localeCompare(b.div || '', 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'));
    unitSel.disabled = !units.length;
    if (!units.length) {
      unitSel.innerHTML = `<option value="">${todos ? (q.length >= 2 ? 'Nenhuma unidade encontrada' : 'Escolha o departamento ou digite acima') : 'Nenhuma unidade encontrada'}</option>`;
      updatePreview();
      return;
    }
    const groups = {};
    units.forEach((u) => { const g = (todos ? u.dept : u.div) || 'Outras'; (groups[g] = groups[g] || []).push(u); });
    unitSel.innerHTML = `<option value="">Selecione a unidade… (${units.length})</option>` +
      Object.keys(groups).sort((a, b) => a.localeCompare(b, 'pt-BR')).map((g) =>
        `<optgroup label="${esc(g)}">${groups[g].map((u) => {
          const label = u.nome + (u.mun && !u.nome.includes(u.mun) ? ` — ${u.mun}` : '');
          return `<option value="${units.indexOf(u)}">${esc(label)}</option>`;
        }).join('')}</optgroup>`).join('');
    if (keepKey !== undefined && keepKey !== null && keepKey !== '') unitSel.value = String(keepKey);
    updatePreview();
  }
  function selected() { return unitSel.value === '' ? null : units[+unitSel.value] || null; }
  function updatePreview() {
    const u = selected();
    preview.classList.toggle('hidden', !u);
    if (u) preview.innerHTML = `<strong>${esc(u.nome)}</strong>${esc(u.div || '')}<br>${esc(PCDoc.helpers.fmtEndereco(u))}`;
  }
  function selectUnit(u) {
    if (deptSel.value !== u.dept_raw) { deptSel.value = u.dept_raw; filter.value = ''; }
    fillUnits();
    const idx = units.indexOf(u);
    if (idx >= 0) unitSel.value = String(idx);
    updatePreview();
  }
  deptSel.addEventListener('change', () => { filter.value = ''; fillUnits(); });
  filter.addEventListener('input', () => {
    const cur = selected();
    fillUnits();
    if (cur) { const idx = units.indexOf(cur); if (idx >= 0) unitSel.value = String(idx); }
    updatePreview();
  });
  unitSel.addEventListener('change', () => { const u = selected(); if (u && !deptSel.value) selectUnit(u); else updatePreview(); });

  fillUnits();
  if (initial?.departamento) {
    const u = PCSP_UNITS.find((x) => x.dept_raw === initial.departamento && x.nome === initial.unidade_nome && (x.div || '') === (initial.unidade_div || ''));
    if (u) selectUnit(u);
    else { deptSel.value = initial.departamento; fillUnits(); }
  }

  return {
    value() {
      const u = selected();
      return u ? { departamento: u.dept_raw, unidade_nome: u.nome, unidade_div: u.div || null, unidade_mun: u.mun || null } : null;
    },
    focus() { (deptSel.value ? unitSel : deptSel).focus(); },
  };
}

async function saveProfile(data) {
  const saved = await DB_Perfil.salvar(data);
  S.profile = saved;
  store.set('profile', saved);
  renderUser();
  return saved;
}

function showOnboarding() {
  const ob = $('onboarding');
  ob.classList.remove('hidden');
  $('onbNome').value = S.profile?.nome || S.user.name || '';
  $('onbCargo').innerHTML = cargoOptions(S.profile?.cargo);
  const picker = mountUnitPicker($('onbUnitPicker'), S.profile);
  $('onbForm').onsubmit = async (e) => {
    e.preventDefault();
    const unit = picker.value();
    const msg = $('onbMsg');
    const erro = (t, el) => { msg.textContent = t; msg.classList.remove('hidden'); el?.focus(); };
    if (!$('onbNome').value.trim()) return erro('Informe seu nome completo.', $('onbNome'));
    if (!$('onbCargo').value) return erro('Selecione o cargo.', $('onbCargo'));
    if (!unit) return erro('Selecione o departamento e a unidade.', null) || picker.focus();
    msg.classList.add('hidden');
    const btn = $('onbSubmit');
    btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      await saveProfile({ nome: $('onbNome').value.trim(), cargo: $('onbCargo').value, ...unit });
      ob.classList.add('hidden');
      showToast('Cadastro salvo');
      route();
    } catch (err) {
      msg.textContent = 'Não foi possível salvar. Verifique a conexão e tente novamente.';
      msg.classList.remove('hidden');
    } finally {
      btn.disabled = false; btn.textContent = 'Salvar e continuar';
    }
  };
  setTimeout(() => $('onbNome').focus(), 50);
}

// ── MENU LATERAL ──────────────────────────────────────────────
function navItemHtml(it) {
  const a = it.action || {};
  if (a.route) return `<a class="nav-item" href="#${a.route}" data-nav="${a.route}">${icon(it.icon)}<span>${esc(it.title)}</span></a>`;
  if (a.href) return `<a class="nav-item" href="${esc(a.href)}" target="_blank" rel="noopener">${icon(it.icon)}<span>${esc(it.title)}</span></a>`;
  return `<button type="button" class="nav-item" data-open="${it.id}">${icon(it.icon)}<span>${esc(it.title)}</span></button>`;
}

function renderSidebar() {
  const groups = Object.keys(CATEGORIES).map((cat) => `
    <div class="nav-group">
      <div class="nav-group-label">${esc(CATEGORIES[cat].label)}</div>
      ${CATALOG.filter((it) => it.cat === cat).map(navItemHtml).join('')}
    </div>`).join('');
  $('sidebarNav').innerHTML = `
    <div class="nav-group">
      <a class="nav-item" href="#/" data-nav="/">${icon('house')}<span>Início</span></a>
    </div>
    ${groups}
    <div class="nav-group">
      <a class="nav-item" href="#/ajustes" data-nav="/ajustes">${icon('settings')}<span>Ajustes</span></a>
    </div>`;
}

function markActiveNav(path) {
  let target = '/' + (path.split('/')[1] || '');
  if (path.startsWith('/checklist/')) target = '/checklists';
  else if (path.startsWith('/ref/')) target = path;
  // item mais específico que combina com o endereço: /osint/contas marca "Contas", não "OSINT"
  const caminho = path.split('?')[0];
  let melhor = '';
  document.querySelectorAll('[data-nav]').forEach((el) => {
    const n = el.dataset.nav;
    if (n !== '/' && (caminho === n || caminho.startsWith(n + '/')) && n.length > melhor.length) melhor = n;
  });
  const navAlvo = path.startsWith('/checklist/') || path.startsWith('/ref/') || !melhor ? target : melhor;
  document.querySelectorAll('[data-nav]').forEach((el) => {
    if (el.dataset.nav === navAlvo) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  document.querySelectorAll('.tabbar [data-route]').forEach((el) => {
    if (el.dataset.route === target) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}

// ── CATÁLOGO: ações ───────────────────────────────────────────
function openCatalogItem(id) {
  const it = CATALOG.find((c) => c.id === id);
  if (!it) return;
  const a = it.action;
  closeSidebar();
  if (a.route) location.hash = '#' + a.route;
  else if (a.doc) PCDoc.open(a.doc);
  else if (a.template) openTemplate(a.template);
  else if (a.href) window.open(a.href, '_blank', 'noopener');
}

function getFavs() { return store.get('favs', []); }
function toggleFav(id) {
  const favs = getFavs();
  const i = favs.indexOf(id);
  if (i >= 0) favs.splice(i, 1); else favs.push(id);
  store.set('favs', favs);
  showToast(i >= 0 ? 'Removido dos favoritos' : 'Adicionado aos favoritos');
  if ((location.hash || '#/') === '#/' || location.hash === '') renderHome();
}

function tileHtml(it) {
  const fav = getFavs().includes(it.id);
  const cat = CATEGORIES[it.cat];
  return `
    <div class="tile" style="--cat:${cat.color}">
      <button type="button" class="sr-only-cover" data-open="${it.id}" aria-label="${esc(it.title)}"></button>
      <span class="tile-icon">${icon(it.icon)}</span>
      <span class="tile-text">
        <span class="tile-title">${esc(it.title)}</span>
        <span class="tile-sub">${esc(it.sub)}</span>
      </span>
      <button type="button" class="icon-btn fav-btn ${fav ? 'is-on' : ''}" data-fav="${it.id}"
              aria-pressed="${fav}" aria-label="${fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}">${icon('star', 'sm')}</button>
    </div>`;
}

// ── ROTEADOR ──────────────────────────────────────────────────
const ROUTES = [
  [/^\/$/, renderHome],
  [/^\/checklists$/, renderChecklists],
  [/^\/checklist\/([^/]+)$/, renderChecklistRun],
  [/^\/ref\/(\w+)$/, renderRef],
  [/^\/legislacao$/, renderLegislacao],
  [/^\/legislacao\/([^/]+)(?:\/(\d+))?$/, renderLegislacaoCat],
  [/^\/quesitos$/, renderQuesitos],
  [/^\/quesitos\/([^/]+)$/, renderQuesito],
  [/^\/emails$/, renderEmails],
  [/^\/historico$/, renderHistorico],
  [/^\/links$/, renderLinks],
  [/^\/bopm(?:\/(.+))?$/, renderBopmView],
  [/^\/ajustes$/, renderAjustes],
  [/^\/processos$/, renderProcessos],
  [/^\/osint$/, renderOsint],
  [/^\/digital\/evidencia(?:\/(\w+))?$/, renderEvidencia],
  [/^\/digital\/provedor(?:\?.*)?$/, renderProvedor],
  [/^\/digital\/plataformas$/, renderPlataformas],
  [/^\/digital\/metadados$/, renderMetadados],
  [/^\/digital\/coleta$/, renderColeta],
  [/^\/digital\/extrator$/, renderExtrator],
  [/^\/digital\/cripto(?:\?.*)?$/, renderCripto],
  [/^\/digital\/site(?:\?.*)?$/, renderSite],
  [/^\/osint\/contas(?:\?.*)?$/, renderContas],
  [/^\/osint\/usuario(?:\?.*)?$/, renderUsuario],
  [/^\/osint\/telefone(?:\?.*)?$/, renderTelefone],
  [/^\/osint\/(captura|provedor|plataformas|metadados)$/, (k) => location.replace('#/digital/' + (k === 'captura' ? 'evidencia' : k))],
];

function route() {
  const path = decodeURIComponent((location.hash || '#/').slice(1)) || '/';
  leaveChecklist();
  closeSidebar();
  for (const [re, fn] of ROUTES) {
    const m = path.match(re);
    if (m) {
      fn(...m.slice(1));
      markActiveNav(path);
      $('view').scrollTop = 0;
      window.scrollTo(0, 0);
      return;
    }
  }
  location.replace('#/');
}

function setTitle(text, back) {
  $('topbarTitle').innerHTML = (back
    ? `<a class="icon-btn crumb-back" href="#${back}" aria-label="Voltar">${icon('arrow-left')}</a>`
    : '') + `<span>${esc(text)}</span>`;
  document.title = text ? `${text} — PlantãoCheck` : 'PlantãoCheck';
}

function view(html) {
  const v = $('view');
  v.innerHTML = html;
  return v;
}

// ── HOME ──────────────────────────────────────────────────────
function inProgressList() {
  return allOccurrences().map((occ) => {
    const check = store.get('check:' + occ.id);
    if (!check || !Object.values(check).some(Boolean)) return null;
    const triage = store.get('triage:' + occ.id) || {};
    const total = countItems(buildSections(occ, triage));
    const done = Object.values(check).filter(Boolean).length;
    return { occ, done, total, pct: total ? Math.round((done / total) * 100) : 0, ts: store.get('ts:' + occ.id) || 0 };
  }).filter(Boolean).sort((a, b) => b.ts - a.ts);
}

function renderHome() {
  setTitle('Início');
  document.title = 'PlantãoCheck';
  const h = new Date().getHours();
  const greet = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const unit = S.profile?.unidade_nome;
  const prog = inProgressList();
  const favIds = getFavs();
  const favs = CATALOG.filter((c) => favIds.includes(c.id));

  const progHtml = prog.length ? `
    <section class="section">
      <div class="section-head"><h2>Em andamento</h2><p>Salvo neste aparelho e na sua conta</p></div>
      <div class="list">
        ${prog.map(({ occ, done, total, pct }) => `
          <div class="list-item">
            <span class="tile-icon" style="--cat:var(--cat-plantao)">${icon(occIcon(occ))}</span>
            <a class="grow" href="#/checklist/${esc(occ.id)}" style="color:inherit;text-decoration:none">
              <div class="list-title">${esc(occ.name)}</div>
              <div class="list-sub">${done} de ${total} itens · ${pct}%</div>
              <div class="progress ${pct === 100 ? 'done' : ''}" style="margin-top:.45rem;max-width:320px"><span style="width:${pct}%"></span></div>
            </a>
            <div class="list-actions">
              <a class="btn btn-secondary btn-sm" href="#/checklist/${esc(occ.id)}">Continuar</a>
            </div>
          </div>`).join('')}
      </div>
    </section>` : '';

  const favHtml = favs.length ? `
    <section class="section">
      <div class="section-head"><h2>Favoritos</h2></div>
      <div class="tile-grid">${favs.map(tileHtml).join('')}</div>
    </section>` : '';

  const cats = Object.keys(CATEGORIES).map((cat) => `
    <section class="section">
      <div class="section-head"><h2>${esc(CATEGORIES[cat].label)}</h2></div>
      <div class="tile-grid">${CATALOG.filter((c) => c.cat === cat).map(tileHtml).join('')}</div>
    </section>`).join('');

  view(`
    <div class="page">
      <header class="page-head">
        <h1>${greet}${firstName() ? ', ' + esc(firstName()) : ''}</h1>
        ${unit
          ? `<a class="unit-line" href="#/ajustes">${icon('building-2')}<span>${esc(unit)}</span></a>`
          : `<a class="unit-line" href="#/ajustes">${icon('building-2')}<span>Defina sua lotação em Ajustes</span></a>`}
      </header>
      ${progHtml}
      ${favHtml}
      ${favs.length === 0 ? `<p class="field-hint" style="margin-top:1.5rem">Dica: toque na estrela de um atalho para fixá-lo no topo.</p>` : ''}
      ${cats}
    </div>`);
}

// ── LISTA DE CHECKLISTS ───────────────────────────────────────
function renderChecklists() {
  setTitle('Checklists de ocorrência');
  const v = view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Checklists de ocorrência</h1>
        <p>Escolha o tipo de ocorrência. O progresso é salvo automaticamente.</p>
      </header>
      <div style="display:flex;gap:.5rem;align-items:flex-start">
        <div class="search-field" style="flex:1">${icon('search', 'sm')}
          <input type="search" id="occSearch" placeholder="Buscar tipo de ocorrência" autocomplete="off" aria-label="Buscar tipo de ocorrência" />
        </div>
        <button type="button" class="btn btn-secondary" data-action="custom-new" style="min-height:40px">${icon('plus', 'sm')}<span>Novo</span></button>
      </div>
      <div id="occList"></div>
    </div>`);

  const draw = () => {
    const q = norm($('occSearch').value);
    const list = allOccurrences().filter((o) => !q || norm(o.name + ' ' + (o.desc || '')).includes(q));
    $('occList').innerHTML = list.length ? `<div class="list">${list.map((occ) => {
      const check = store.get('check:' + occ.id);
      const done = check ? Object.values(check).filter(Boolean).length : 0;
      return `
        <div class="list-item">
          <span class="tile-icon" style="--cat:var(--cat-plantao)">${icon(occ._custom ? 'clipboard-pen' : occIcon(occ))}</span>
          <button type="button" class="grow" data-action="start-checklist" data-id="${esc(occ.id)}" style="text-align:left">
            <div class="list-title">${esc(occ.name)}</div>
            <div class="list-sub">${esc(occ._custom ? 'Personalizado' : (occ.desc || ''))}${done ? ` · <span class="pill wip">${done} feitos</span>` : ''}</div>
          </button>
          ${occ._custom ? `<button type="button" class="icon-btn" data-action="custom-edit" data-id="${esc(occ.id)}" aria-label="Editar ${esc(occ.name)}">${icon('pencil', 'sm')}</button>` : ''}
          ${icon('chevron-right', 'sm')}
        </div>`;
    }).join('')}</div>` : `<div class="empty">${icon('search')}Nenhuma ocorrência encontrada.</div>`;
  };
  v.querySelector('#occSearch').addEventListener('input', draw);
  draw();
}

// ── TRIAGEM ───────────────────────────────────────────────────
const TRIAGE_Q = {
  condutor: { label: 'Quem está conduzindo a ocorrência?', opts: [['pm', 'Polícia Militar'], ['gcm', 'Guarda Municipal'], ['pc', 'Polícia Civil'], ['parte', 'Parte interessada']] },
  flagrante: { label: 'A ocorrência é um flagrante?', opts: [['sim', 'Sim, é flagrante'], ['nao', 'Não é flagrante']] },
  preso: { label: 'Há autor preso a encaminhar?', opts: [['sim', 'Sim, há preso'], ['nao', 'Não há preso']] },
};

function startChecklist(id) {
  const occ = findOcc(id);
  if (!occ) return;
  const saved = store.get('triage:' + id);
  if (saved || (occ.triagem || 'completa') === 'nenhuma') {
    if (!saved) store.set('triage:' + id, { condutor: 'pm', flagrante: false, preso: false });
    location.hash = '#/checklist/' + id;
    return;
  }
  openTriage(id);
}

function openTriage(id, cancelRoute) {
  const occ = findOcc(id);
  S.pendingTriageId = id;
  S.triageCancelRoute = cancelRoute || null;
  const modo = occ.triagem || 'completa';
  const qs = modo === 'completa' ? ['condutor', 'flagrante', 'preso'] : ['condutor'];
  $('triageOccName').textContent = occ.name;
  $('triageBody').innerHTML = qs.map((q) => `
    <fieldset class="field" style="border:0;padding:0">
      <legend style="font-size:.875rem;font-weight:500;margin-bottom:.5rem">${TRIAGE_Q[q].label}</legend>
      <div class="choice-grid">
        ${TRIAGE_Q[q].opts.map(([v, l]) => `<button type="button" class="choice" data-action="triage-opt" data-group="${q}" data-value="${v}" aria-pressed="false">${esc(l)}</button>`).join('')}
      </div>
    </fieldset>`).join('') + '<div id="triageMsg" class="auth-msg error hidden" role="alert"></div>';
  openModal('triageModal', 'triageBackdrop');
}

function confirmTriage() {
  const id = S.pendingTriageId;
  const occ = findOcc(id);
  const get = (g) => document.querySelector(`#triageBody .choice[data-group="${g}"][aria-pressed="true"]`)?.dataset.value;
  const qs = (occ.triagem || 'completa') === 'completa' ? ['condutor', 'flagrante', 'preso'] : ['condutor'];
  if (qs.some((q) => !get(q))) {
    const m = $('triageMsg');
    m.textContent = 'Responda todas as perguntas para continuar.';
    m.classList.remove('hidden');
    return;
  }
  store.set('triage:' + id, { condutor: get('condutor'), flagrante: get('flagrante') === 'sim', preso: get('preso') === 'sim' });
  S.triageCancelRoute = null;
  closeModalEl('triageModal', 'triageBackdrop');
  const target = '#/checklist/' + id;
  if (location.hash === target) route(); else location.hash = target;
}

function cancelTriage() {
  closeModalEl('triageModal', 'triageBackdrop');
  if (S.triageCancelRoute) { const r = S.triageCancelRoute; S.triageCancelRoute = null; location.hash = '#' + r; }
}

// ── MONTAGEM DAS SEÇÕES ───────────────────────────────────────
function buildSections(occ, triage) {
  let sections = JSON.parse(JSON.stringify(occ.sections));
  if (triage.flagrante) {
    const boSec = sections.find((s) => s.items.some((i) => i.id.endsWith('_bo') || i.label?.toLowerCase().includes('boletim')));
    const boItem = boSec?.items.find((i) => i.label?.toLowerCase().includes('boletim') || i.label?.toLowerCase().includes('abrir bo'));
    if (boItem) boItem.alert = (boItem.alert ? boItem.alert + ' — ' : '') + 'Selecionar "BO para flagrante"';
  }
  if (triage.preso && !sections.find((s) => s.id === 'patua_auto')) sections = injectPatuaSection(sections, triage.flagrante);
  return sections;
}

function injectPatuaSection(sections, isFlagrante) {
  const hasFlagrante = sections.some((s) => s.items.some((i) => i.label?.toLowerCase().includes('auto de prisão em flagrante')));
  if (isFlagrante && !hasFlagrante) {
    sections.push({
      id: 'flagrante_inj', name: 'Peças do flagrante',
      items: [
        { id: 'fi1', label: 'Auto de Prisão em Flagrante', obs: 'Lavrado pelo delegado' },
        { id: 'fi2', label: 'Nota de culpa', obs: 'Lavrada pelo delegado' },
        { id: 'fi3', label: 'Interrogatório do preso + vida pregressa', obs: 'Escrivão preenche a vida pregressa', template: 'vidaPregressa' },
        { id: 'fi4', label: 'Auto de qualificação' },
        { id: 'fi5', label: 'BIC (no IPE)' },
      ],
    });
  }
  sections.push({
    id: 'patua_auto', name: 'Patuá do preso',
    items: [
      { id: 'pa1', label: '3 vias — Ofício de encaminhamento do preso', tip: 'Confirme o destino antes de assinar' },
      { id: 'pa2', label: '1 via — Boletim de Ocorrência' },
      isFlagrante ? { id: 'pa3', label: '1 via — Auto de Prisão em Flagrante' } : null,
      isFlagrante ? { id: 'pa4', label: '1 via — Interrogatório + vida pregressa' } : null,
      isFlagrante ? { id: 'pa5', label: '1 via — Nota de culpa' } : null,
      { id: 'pa6', label: '1 via — Auto de qualificação' },
      { id: 'pa7', label: '1 via — Requisição de IML', obs: 'Juntar laudo quando recebido' },
      { id: 'pa8', label: '1 via — DVC' },
      { id: 'pa9', label: '1 via — LEAD' },
      { id: 'pa10', label: '1 via — Ficha clínica' },
      isFlagrante ? { id: 'pa11', label: '1 via — BIC' } : null,
    ].filter(Boolean),
  });
  sections.push({
    id: 'destino_preso', name: 'Destinação do preso',
    items: [
      { id: 'dp1', label: 'Verificar DVC: o preso possui crime sexual?', alert: 'Se sim → cela separada + encaminhar para CDP específico para crimes sexuais (independente da natureza da ocorrência)' },
      { id: 'dp2', label: 'Confirmar regime e destino correto conforme perfil do preso' },
      { id: 'dp3', label: 'Requisição de IML do preso', obs: 'Objetivo: exame cautelar indireto. Natureza: corpo de delito indireto.' },
      { id: 'dp4', label: 'Enviar e-mail ao IML com ficha clínica e requisição para exame indireto', alert: 'Enviar assim que o preso der entrada com a ficha do PS — não aguardar.' },
      { id: 'dp5', label: 'Ofício de encaminhamento do preso' },
      { id: 'dp6', label: 'Juntar ficha clínica (anexo)' },
    ],
  });
  return sections;
}

// ── EXECUÇÃO DO CHECKLIST ─────────────────────────────────────
const TRIAGE_LABEL = { pm: 'Condutor: PM', gcm: 'Condutor: GCM', pc: 'Condutor: PC', parte: 'Parte interessada' };

function renderChecklistRun(id) {
  const occ = findOcc(id);
  if (!occ) {
    setTitle('Checklist', '/checklists');
    // checklists personalizados podem ainda estar carregando
    view(`<div class="page-narrow"><div class="empty">${icon('loader-circle', 'spin')}Carregando checklist…</div></div>`);
    if (!S.customLoaded) return;
    view(`<div class="page-narrow"><div class="empty">${icon('info')}Checklist não encontrado.<br><a href="#/checklists">Ver todos</a></div></div>`);
    return;
  }
  const triage = store.get('triage:' + id);
  if (!triage) {
    setTitle(occ.name, '/checklists');
    view('<div class="page-narrow"></div>');
    if ((occ.triagem || 'completa') === 'nenhuma') { store.set('triage:' + id, { condutor: 'pm', flagrante: false, preso: false }); return route(); }
    openTriage(id, '/checklists');
    return;
  }

  S.occ = occ;
  S.triage = triage;
  S.sections = buildSections(occ, triage);
  S.check = store.get('check:' + id, {});
  S.collapsed = {};
  const meta = store.get('meta:' + id, { bo: '', kw: '', obs: '' });
  if (!store.get('ts:' + id)) store.set('ts:' + id, Date.now());

  setTitle(occ.name, '/checklists');
  document.body.classList.add('has-actionbar');

  const pills = [
    TRIAGE_LABEL[triage.condutor],
    (occ.triagem || 'completa') === 'completa' ? (triage.flagrante ? 'Flagrante' : 'Sem flagrante') : null,
    (occ.triagem || 'completa') === 'completa' ? (triage.preso ? 'Com preso' : 'Sem preso') : null,
  ].filter(Boolean);

  view(`
    <div class="page-narrow checklist-view">
      ${pdfHeaderHtml(occ, triage, meta)}
      <section class="card cl-head">
        <div class="cl-head-top">
          <div>
            <h1 class="cl-title">${esc(occ.name)}</h1>
            ${occ.desc ? `<p class="cl-desc">${esc(occ.desc)}</p>` : ''}
            <div class="cl-triage">
              ${pills.map((p) => `<span class="pill">${esc(p)}</span>`).join('')}
              ${(occ.triagem || 'completa') !== 'nenhuma' ? `<button type="button" class="btn-link" data-action="retriage" style="font-size:.8125rem">Alterar</button>` : ''}
            </div>
          </div>
          <div class="cl-stats">
            <strong id="clCount"></strong>
            <span class="mono" id="occTimer" aria-label="Tempo decorrido">00:00</span>
          </div>
        </div>
        <div class="progress" id="clProgress" role="progressbar" aria-label="Progresso do checklist"><span></span></div>
        <div class="cl-meta">
          <div class="field"><label for="metaBO">Nº do BO</label><input type="text" id="metaBO" value="${esc(meta.bo)}" placeholder="Opcional" autocomplete="off" /></div>
          <div class="field"><label for="metaKW">Palavras-chave</label><input type="text" id="metaKW" value="${esc(meta.kw)}" placeholder="Ex.: nome do autor, local" autocomplete="off" /></div>
        </div>
      </section>

      <div class="cl-body" id="clBody">${S.sections.map(sectionHtml).join('')}</div>

      <section class="card card-pad cl-obs">
        <div class="field" style="margin:0">
          <label for="obsText">Observações da ocorrência</label>
          <textarea id="obsText" placeholder="Particularidades, decisões do delegado, pendências… (aparece no PDF)">${esc(meta.obs)}</textarea>
        </div>
      </section>

      <div class="pdf-obs-block" id="pdfObsBlock"${meta.obs ? '' : ' style="display:none"'}>
        <div class="pdf-obs-title">Observações</div>
        <div class="pdf-obs-text" id="pdfObs">${esc(meta.obs)}</div>
      </div>
      <div class="pdf-print-footer">PlantãoCheck — ferramenta independente, sem vínculo institucional — <span>${esc(new Date().toLocaleString('pt-BR'))}</span></div>

      <div class="actionbar">
        <button type="button" class="btn btn-ghost" data-action="reset-checklist">${icon('rotate-ccw', 'sm')}Reiniciar</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-secondary" data-action="print-checklist">${icon('printer', 'sm')}PDF</button>
        <button type="button" class="btn btn-primary" data-action="finish-checklist">${icon('check', 'sm')}Finalizar</button>
      </div>
    </div>`);

  ['metaBO', 'metaKW', 'obsText'].forEach((fid) => $(fid).addEventListener('input', onMetaInput));
  updateProgress();
  startTimer();
}

function pdfHeaderHtml(occ, triage, meta) {
  const unit = S.profile?.unidade_nome;
  return `
    <div class="pdf-header">
      <div class="pdf-header-top">
        <div class="pdf-logo-name">PlantãoCheck</div>
        <div class="pdf-logo-sub">${esc(unit || 'Checklist do plantão policial')}</div>
      </div>
      <div class="pdf-occurrence-name">${esc(occ.name.toUpperCase())}</div>
      <div class="pdf-triage-line">${esc([TRIAGE_LABEL[triage.condutor], triage.flagrante ? 'Flagrante: sim' : 'Flagrante: não', triage.preso ? 'Preso: sim' : 'Preso: não'].join('  ·  '))}</div>
      <div class="pdf-bo-line" id="pdfBoLine">${meta.bo ? 'BO nº ' + esc(meta.bo) : ''}</div>
      <div class="pdf-kw-line" id="pdfKwLine">${esc(meta.kw)}</div>
    </div>`;
}

function sectionHtml(section) {
  const total = section.items.length;
  const done = section.items.filter((i) => S.check[i.id]).length;
  const open = !S.collapsed[section.id];
  return `
    <section class="cl-section ${done === total ? 'section-done' : ''}" id="sec_${esc(section.id)}">
      <button type="button" class="cl-section-header" data-action="toggle-section" data-id="${esc(section.id)}" aria-expanded="${open}" aria-controls="items_${esc(section.id)}">
        <span class="section-name">${esc(section.name)}</span>
        <span class="section-badge">${done}/${total}</span>
        <span class="section-toggle">${icon('chevron-down', 'sm')}</span>
      </button>
      <div class="cl-items" id="items_${esc(section.id)}"${open ? '' : ' hidden'}>
        ${section.items.map(itemHtml).join('')}
      </div>
    </section>`;
}

function itemHtml(item) {
  const checked = !!S.check[item.id];
  const notes = [
    item.obs ? `<div class="callout">${icon('info')}<span>${esc(item.obs)}</span></div>` : '',
    item.alert ? `<div class="callout warn">${icon('triangle-alert')}<span>${esc(item.alert)}</span></div>` : '',
    item.tip ? `<div class="callout ok">${icon('circle-check')}<span>${esc(item.tip)}</span></div>` : '',
  ].join('');
  return `
    <div class="cl-item ${checked ? 'checked' : ''}" id="item_${esc(item.id)}" role="checkbox" tabindex="0"
         aria-checked="${checked}" data-action="toggle-item" data-id="${esc(item.id)}">
      <span class="item-checkbox">${icon('check')}</span>
      <div class="item-content">
        <div class="item-label">${esc(item.label)}</div>
        ${notes ? `<div class="item-notes">${notes}</div>` : ''}
        ${item.template && TEMPLATES[item.template] ? `<button type="button" class="btn-template" data-action="item-template" data-template="${esc(item.template)}">${icon('pencil', 'sm')}Gerar texto</button>` : ''}
      </div>
    </div>`;
}

function toggleItem(itemId) {
  S.check[itemId] = !S.check[itemId];
  store.set('check:' + S.occ.id, S.check);
  store.set('ts:' + S.occ.id, store.get('ts:' + S.occ.id) || Date.now());
  const el = $('item_' + itemId);
  el?.classList.toggle('checked', S.check[itemId]);
  el?.setAttribute('aria-checked', String(S.check[itemId]));
  const section = S.sections.find((s) => s.items.some((i) => i.id === itemId));
  if (section) {
    const total = section.items.length;
    const done = section.items.filter((i) => S.check[i.id]).length;
    const sec = $('sec_' + section.id);
    sec.querySelector('.section-badge').textContent = `${done}/${total}`;
    sec.classList.toggle('section-done', done === total);
    if (done === total && S.check[itemId]) {
      // recolhe a seção concluída e leva à próxima pendente
      setTimeout(() => {
        const items = $('items_' + section.id);
        if (!items || !document.contains(sec) || !sec.classList.contains('section-done')) return;
        S.collapsed[section.id] = true;
        sec.querySelector('.cl-section-header').setAttribute('aria-expanded', 'false');
        items.hidden = true;
      }, 350);
    }
  }
  updateProgress();
  scheduleSync();
}

function updateProgress() {
  const all = S.sections.flatMap((s) => s.items);
  const total = all.length;
  const done = all.filter((i) => S.check[i.id]).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const bar = $('clProgress');
  if (!bar) return;
  bar.querySelector('span').style.width = pct + '%';
  bar.classList.toggle('done', pct === 100);
  bar.setAttribute('aria-valuenow', String(pct));
  $('clCount').textContent = `${done} de ${total}`;
  if (pct === 100 && !S._celebrated) { S._celebrated = true; showToast('Todos os itens concluídos. Revise e finalize.'); }
  if (pct < 100) S._celebrated = false;
}

function onMetaInput() {
  if (!S.occ) return;
  const meta = { bo: $('metaBO').value, kw: $('metaKW').value, obs: $('obsText').value };
  store.set('meta:' + S.occ.id, meta);
  $('pdfBoLine').textContent = meta.bo ? 'BO nº ' + meta.bo : '';
  $('pdfKwLine').textContent = meta.kw;
  $('pdfObs').textContent = meta.obs;
  $('pdfObsBlock').style.display = meta.obs.trim() ? '' : 'none';
  scheduleSync();
}

function startTimer() {
  clearInterval(S.timer);
  const tick = () => {
    const el = $('occTimer');
    if (!el || !S.occ) return;
    const start = store.get('ts:' + S.occ.id) || Date.now();
    const sec = Math.max(0, Math.floor((Date.now() - start) / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    el.textContent = h ? `${h}h ${String(m).padStart(2, '0')}min` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };
  tick();
  S.timer = setInterval(tick, 1000);
}

function leaveChecklist() {
  if (S.occ) flushSync();
  clearInterval(S.timer);
  S.occ = null;
  document.body.classList.remove('has-actionbar');
}

// Sincronização com o Supabase (com debounce e nova tentativa quando volta a conexão)
function scheduleSync() {
  if (!S.occ) return;
  const id = S.occ.id;
  store.set('dirty:' + id, true);
  clearTimeout(S.syncTimer);
  S.syncTimer = setTimeout(() => syncOccurrence(id), 1500);
}
function flushSync() {
  if (S.syncTimer && S.occ) { clearTimeout(S.syncTimer); S.syncTimer = null; syncOccurrence(S.occ.id); }
}

async function syncOccurrence(id, status) {
  const occ = findOcc(id);
  if (!occ) return;
  const check = store.get('check:' + id, {});
  const meta = store.get('meta:' + id, { bo: '', kw: '', obs: '' });
  const triage = store.get('triage:' + id, {});
  const total = countItems(buildSections(occ, triage));
  const done = Object.values(check).filter(Boolean).length;
  const payload = {
    tipo_id: id,
    tipo_nome: occ.name,
    num_bo: meta.bo || null,
    palavras_chave: meta.kw || null,
    observacoes: meta.obs || null,
    triage,
    check_state: check,
    status: status || (total && done === total ? 'concluido' : 'andamento'),
  };
  setSync('busy');
  try {
    const rowId = store.get('row:' + id);
    let row = rowId ? await DB_Ocorrencias.atualizar(rowId, payload) : null;
    if (!row) row = await DB_Ocorrencias.criar(payload);
    store.set('row:' + id, row.id);
    store.del('dirty:' + id);
    setSync('ok');
    return true;
  } catch (e) {
    setSync('off');
    return false;
  }
}

function syncDirty() {
  allOccurrences().forEach((o) => { if (store.get('dirty:' + o.id)) syncOccurrence(o.id); });
}

function clearLocalOccurrence(id) {
  ['check', 'meta', 'ts', 'triage', 'row', 'dirty'].forEach((k) => store.del(`${k}:${id}`));
}

async function finishChecklist() {
  const occ = S.occ;
  if (!occ) return;
  const all = S.sections.flatMap((s) => s.items);
  const pending = all.filter((i) => !S.check[i.id]).length;
  const msg = pending
    ? `Ainda há ${pending} ${pending === 1 ? 'item pendente' : 'itens pendentes'}. Finalizar "${occ.name}" mesmo assim?`
    : `Finalizar "${occ.name}"? Ele vai para o histórico.`;
  if (!confirm(msg)) return;
  clearTimeout(S.syncTimer);
  const ok = await syncOccurrence(occ.id, 'concluido');
  if (!ok && !confirm('Sem conexão: o registro não foi enviado ao histórico. Finalizar e descartar o progresso local mesmo assim?')) return;
  clearLocalOccurrence(occ.id);
  S.occ = null;
  showToast('Checklist finalizado');
  location.hash = '#/historico';
}

function resetChecklist() {
  if (!S.occ || !confirm('Desmarcar todos os itens deste checklist?')) return;
  S.check = {};
  store.set('check:' + S.occ.id, {});
  store.set('ts:' + S.occ.id, Date.now());
  $('clBody').innerHTML = S.sections.map(sectionHtml).join('');
  updateProgress();
  scheduleSync();
}

// ── CHECKLISTS PERSONALIZADOS ─────────────────────────────────
async function loadCustomOccurrences() {
  try {
    const rows = await DB_Custom.listar();
    S.custom = (rows || []).map((r) => ({
      id: `custom_${r.id}`, _customDbId: r.id, _custom: true,
      name: r.nome, desc: 'Checklist personalizado', triagem: 'condutor',
      sections: Array.isArray(r.sections) ? r.sections : [],
    }));
    store.set('custom', S.custom);
  } catch (e) {
    S.custom = store.get('custom', []);
  }
  S.customLoaded = true;
}

function openCustomBuilder(editId) {
  const existing = editId ? S.custom.find((o) => o.id === editId) : null;
  $('customBuilderTitle').textContent = existing ? 'Editar checklist' : 'Novo checklist';
  $('customNome').value = existing?.name || '';
  $('customEditId').value = existing?.id || '';
  $('btnDeleteCustom').classList.toggle('hidden', !existing);
  renderCustomSections(existing?.sections?.length ? existing.sections : [{ name: '', items: [{ label: '' }] }]);
  openModal('customBuilderModal', 'customBackdrop');
}

function renderCustomSections(sections) {
  $('customSections').innerHTML = sections.map((s, si) => `
    <div class="custom-section" data-si="${si}">
      <div class="custom-section-header">
        <input type="text" class="custom-sec-name" value="${esc(s.name)}" placeholder="Nome da seção" aria-label="Nome da seção ${si + 1}" />
        <button type="button" class="icon-btn" data-action="custom-del-section" data-si="${si}" aria-label="Remover seção">${icon('trash-2', 'sm')}</button>
      </div>
      <div class="custom-items">
        ${s.items.map((it, ii) => `
          <div class="custom-item-row">
            <input type="text" class="custom-item-input" value="${esc(it.label)}" placeholder="Descrição do item" aria-label="Item ${ii + 1}" />
            <button type="button" class="icon-btn" data-action="custom-del-item" data-si="${si}" data-ii="${ii}" aria-label="Remover item">${icon('x', 'sm')}</button>
          </div>`).join('')}
      </div>
      <button type="button" class="btn-link" data-action="custom-add-item" data-si="${si}">${icon('plus')}Adicionar item</button>
    </div>`).join('');
}

function collectCustomSections() {
  return [...document.querySelectorAll('#customSections .custom-section')].map((secEl, si) => ({
    id: `csec_${si}`,
    name: secEl.querySelector('.custom-sec-name').value.trim(),
    items: [...secEl.querySelectorAll('.custom-item-input')].map((el, ii) => ({ id: `ci_${si}_${ii}`, label: el.value.trim() })),
  }));
}

async function saveCustomChecklist() {
  const nome = $('customNome').value.trim();
  const editId = $('customEditId').value;
  if (!nome) { showToast('Informe o nome do checklist'); $('customNome').focus(); return; }
  const sections = collectCustomSections()
    .map((s) => ({ ...s, name: s.name || 'Seção', items: s.items.filter((i) => i.label) }))
    .filter((s) => s.items.length);
  if (!sections.length) { showToast('Adicione pelo menos um item'); return; }
  const btn = $('btnSalvarCustom');
  btn.disabled = true;
  try {
    if (editId) await DB_Custom.atualizar(editId.replace('custom_', ''), { nome, sections });
    else await DB_Custom.criar({ nome, sections });
    await loadCustomOccurrences();
    closeModalEl('customBuilderModal', 'customBackdrop');
    showToast('Checklist salvo');
    if (location.hash.startsWith('#/checklists')) renderChecklists();
  } catch (e) {
    showToast('Não foi possível salvar. Verifique a conexão.');
  } finally {
    btn.disabled = false;
  }
}

async function deleteCustomChecklist() {
  const editId = $('customEditId').value;
  if (!editId || !confirm('Excluir este checklist personalizado?')) return;
  try {
    await DB_Custom.deletar(editId.replace('custom_', ''));
    clearLocalOccurrence(editId);
    await loadCustomOccurrences();
    closeModalEl('customBuilderModal', 'customBackdrop');
    showToast('Checklist excluído');
    renderChecklists();
  } catch (e) {
    showToast('Não foi possível excluir. Verifique a conexão.');
  }
}

// ── HISTÓRICO ─────────────────────────────────────────────────
async function renderHistorico() {
  setTitle('Histórico');
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Histórico</h1><p>Checklists salvos na sua conta, do mais recente ao mais antigo.</p></header>
      <div id="histList"><div class="empty">${icon('loader-circle', 'spin')}Carregando…</div></div>
    </div>`);
  let rows;
  try {
    rows = await DB_Ocorrencias.listarHistorico(80);
    setSync('ok');
  } catch (e) {
    setSync('off');
    $('histList').innerHTML = `<div class="empty">${icon('info')}Não foi possível carregar o histórico. Verifique a conexão.</div>`;
    return;
  }
  if (!$('histList')) return;
  if (!rows.length) {
    $('histList').innerHTML = `<div class="empty">${icon('history')}Nenhum checklist registrado ainda.</div>`;
    return;
  }
  S.histRows = rows;
  $('histList').innerHTML = `<div class="list">${rows.map((r) => {
    const done = r.status === 'concluido';
    const dt = new Date(r.updated_at || r.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const sub = [r.num_bo ? `BO ${r.num_bo}` : '', r.palavras_chave || '', dt].filter(Boolean).map(esc).join(' · ');
    return `
      <div class="list-item">
        <div class="grow">
          <div class="list-title">${esc(r.tipo_nome)} <span class="pill ${done ? 'ok' : 'wip'}">${done ? 'Concluído' : 'Em andamento'}</span></div>
          <div class="list-sub">${sub}</div>
        </div>
        <div class="list-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="hist-open" data-id="${esc(r.id)}">Abrir</button>
          <button type="button" class="icon-btn" data-action="hist-delete" data-id="${esc(r.id)}" aria-label="Excluir registro">${icon('trash-2', 'sm')}</button>
        </div>
      </div>`;
  }).join('')}</div>`;
}

function reopenFromHistory(rowId) {
  const r = (S.histRows || []).find((x) => x.id === rowId);
  if (!r) return;
  if (!findOcc(r.tipo_id)) { showToast('Tipo de checklist não encontrado'); return; }
  const localRow = store.get('row:' + r.tipo_id);
  const localCheck = store.get('check:' + r.tipo_id);
  if (localCheck && localRow !== r.id && Object.values(localCheck).some(Boolean)
      && !confirm('Há outro checklist deste tipo em andamento neste aparelho. Substituir pelo registro do histórico?')) return;
  store.set('check:' + r.tipo_id, r.check_state || {});
  store.set('triage:' + r.tipo_id, r.triage && r.triage.condutor ? r.triage : { condutor: 'pm', flagrante: false, preso: false });
  store.set('meta:' + r.tipo_id, { bo: r.num_bo || '', kw: r.palavras_chave || '', obs: r.observacoes || '' });
  store.set('row:' + r.tipo_id, r.id);
  store.set('ts:' + r.tipo_id, new Date(r.created_at).getTime());
  location.hash = '#/checklist/' + r.tipo_id;
}

async function deleteHistory(rowId) {
  if (!confirm('Excluir este registro do histórico? Esta ação não pode ser desfeita.')) return;
  try {
    await DB_Ocorrencias.deletar(rowId);
    allOccurrences().forEach((o) => { if (store.get('row:' + o.id) === rowId) store.del('row:' + o.id); });
    showToast('Registro excluído');
    renderHistorico();
  } catch (e) {
    showToast('Não foi possível excluir. Verifique a conexão.');
  }
}

// ── REFERÊNCIAS ───────────────────────────────────────────────
function renderRef(key) {
  const ref = REFERENCIAS[key];
  if (!ref) return location.replace('#/');
  const title = ref.title.replace(/^[^\p{L}\p{N}]+/u, '');
  setTitle(title);
  // Conteúdo estático do próprio app (js/checklists.js)
  view(`
    <div class="page-narrow ref-body">
      <header class="page-head"><h1>${esc(title)}</h1></header>
      <div class="ref-section"><div class="ref-table-wrap">${ref.content}</div></div>
    </div>`);
}

// ── LEGISLAÇÃO ────────────────────────────────────────────────
function renderLegislacao() {
  setTitle('Legislação');
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Legislação</h1><p>Artigos mais usados no plantão, organizados por tema.</p></header>
      <div class="list">${ARTIGOS.map((c) => `
        <a class="list-item" href="#/legislacao/${esc(c.id)}">
          <span class="tile-icon" style="--cat:var(--cat-ferramentas)">${icon('scale')}</span>
          <span class="grow"><div class="list-title">${esc(c.nome)}</div><div class="list-sub">${esc(c.subtitulo || '')} · ${c.itens.length} artigos</div></span>
          ${icon('chevron-right', 'sm')}
        </a>`).join('')}</div>
    </div>`);
}

function renderLegislacaoCat(id, focusIdx) {
  const cat = ARTIGOS.find((a) => a.id === id);
  if (!cat) return location.replace('#/legislacao');
  setTitle(cat.nome, '/legislacao');
  const v = view(`
    <div class="page-narrow">
      <header class="page-head"><h1>${esc(cat.nome)}</h1>${cat.subtitulo ? `<p>${esc(cat.subtitulo)}</p>` : ''}</header>
      <div class="search-field">${icon('search', 'sm')}<input type="search" id="artSearch" placeholder="Filtrar artigos" autocomplete="off" aria-label="Filtrar artigos" /></div>
      <div class="artigos-list" id="artList">
        ${cat.itens.map((it, i) => `
          <article class="artigo-item ${it.destaque ? 'artigo-destaque' : ''}" id="art-${i}" data-text="${esc(norm(it.artigo + ' ' + it.titulo + ' ' + it.texto))}">
            <div class="artigo-header"><span class="artigo-num">${esc(it.artigo)}</span><span class="artigo-titulo">${esc(it.titulo)}</span></div>
            <p class="artigo-texto">${esc(it.texto)}</p>
            <div class="artigo-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="copy-artigo" data-cat="${esc(cat.id)}" data-i="${i}">${icon('copy', 'sm')}Copiar</button></div>
          </article>`).join('')}
      </div>
    </div>`);
  v.querySelector('#artSearch').addEventListener('input', (e) => {
    const q = norm(e.target.value);
    v.querySelectorAll('.artigo-item').forEach((el) => { el.hidden = !!q && !el.dataset.text.includes(q); });
  });
  if (focusIdx) {
    const el = $('art-' + focusIdx);
    if (el) { el.scrollIntoView({ block: 'center' }); el.style.borderColor = 'var(--accent)'; }
  }
}

// ── QUESITOS ──────────────────────────────────────────────────
function renderQuesitos() {
  setTitle('Quesitos periciais');
  const v = view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Quesitos periciais</h1><p>Manual de quesitos da PCSP por tipo de crime.</p></header>
      <div class="search-field">${icon('search', 'sm')}<input type="search" id="qSearch" placeholder="Buscar crime, artigo ou texto do quesito" autocomplete="off" aria-label="Buscar quesitos" /></div>
      <div id="qList"></div>
    </div>`);
  const draw = () => {
    const q = norm($('qSearch').value);
    const list = QUESITOS.filter((c) => !q || norm(c.crime + ' ' + c.artigo + ' ' + c.grupos.map((g) => g.nome + ' ' + g.itens.join(' ')).join(' ')).includes(q));
    $('qList').innerHTML = list.length ? `<div class="list">${list.map((c) => `
      <a class="list-item" href="#/quesitos/${esc(c.id)}">
        <span class="tile-icon" style="--cat:var(--cat-ferramentas)">${icon('microscope')}</span>
        <span class="grow"><div class="list-title">${esc(c.crime)}</div><div class="list-sub">${esc([c.artigo, c.grupos.reduce((a, g) => a + g.itens.length, 0) + ' quesitos'].filter(Boolean).join(' · '))}</div></span>
        ${icon('chevron-right', 'sm')}
      </a>`).join('')}</div>` : `<div class="empty">${icon('search')}Nenhum quesito encontrado.</div>`;
  };
  v.querySelector('#qSearch').addEventListener('input', draw);
  draw();
}

function renderQuesito(id) {
  const cat = QUESITOS.find((q) => q.id === id);
  if (!cat) return location.replace('#/quesitos');
  setTitle(cat.crime, '/quesitos');
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>${esc(cat.crime)}</h1>${cat.artigo ? `<p>${esc(cat.artigo)}</p>` : ''}</header>
      <div class="artigos-list">
        ${cat.grupos.map((g, gi) => `
          <article class="artigo-item">
            <div class="artigo-header" style="justify-content:space-between">
              <span class="artigo-titulo">${esc(g.nome)}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="copy-quesitos" data-id="${esc(cat.id)}" data-g="${gi}">${icon('copy', 'sm')}Copiar</button>
            </div>
            <ol class="quesitos-list">${g.itens.map((it) => `<li class="quesito-item">${esc(it)}</li>`).join('')}</ol>
          </article>`).join('')}
        ${cat.obs ? `<div class="callout warn">${icon('triangle-alert')}<span>${esc(cat.obs)}</span></div>` : ''}
      </div>
    </div>`);
}

// ── E-MAILS ───────────────────────────────────────────────────
function renderEmails() {
  setTitle('Modelos de e-mail');
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Modelos de e-mail</h1><p>Preencha, copie e cole no webmail institucional.</p></header>
      <div class="list">${EMAIL_TEMPLATES.map((t) => `
        <button type="button" class="list-item" data-action="open-email" data-id="${esc(t.id)}">
          <span class="tile-icon" style="--cat:var(--cat-ferramentas)">${icon('mail')}</span>
          <span class="grow"><div class="list-title">${esc(t.title)}</div><div class="list-sub">${t.anexos.length ? t.anexos.length + ' anexo(s) obrigatório(s)' : 'Sem anexos'}</div></span>
          ${icon('chevron-right', 'sm')}
        </button>`).join('')}</div>
    </div>`);
}

function openEmailEditor(id) {
  const t = EMAIL_TEMPLATES.find((x) => x.id === id);
  if (!t) return;
  S.currentEmail = id;
  $('emailEditorTitle').textContent = t.title;
  const today = new Date().toISOString().split('T')[0];
  const unitName = S.profile?.unidade_nome || '';
  $('emailEditorBody').innerHTML = `
    ${t.fields.map((f) => `
      <div class="field">
        <label for="email_${esc(f.id)}">${esc(f.label)}</label>
        ${f.type === 'date'
          ? `<input type="date" id="email_${esc(f.id)}" value="${today}" />`
          : `<input type="text" id="email_${esc(f.id)}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" value="${f.id === 'delpol' ? esc(unitName) : ''}" />`}
      </div>`).join('')}
    <div id="emailOutput" class="hidden">
      <div class="email-output-label">E-mail gerado</div>
      <div class="generated-text-box" id="emailText"></div>
      ${t.anexos.length ? `<div class="email-anexos"><div class="email-anexos-title">Anexar:</div>${t.anexos.map((a) => `<div class="email-anexo-item">• ${esc(a)}</div>`).join('')}</div>` : ''}
      ${t.aviso ? `<div class="email-aviso">${esc(t.aviso)}</div>` : ''}
      <div class="copy-bar"><button type="button" class="btn btn-secondary" data-action="copy-email">${icon('copy', 'sm')}Copiar e-mail</button></div>
    </div>`;
  openModal('emailEditorModal', 'emailEditorBackdrop');
}

function generateEmail() {
  const t = EMAIL_TEMPLATES.find((x) => x.id === S.currentEmail);
  if (!t) return;
  const values = {};
  t.fields.forEach((f) => { values[f.id] = ($('email_' + f.id)?.value || '').trim() || `[${f.label.toUpperCase()}]`; });
  $('emailText').textContent = t.generate(values);
  $('emailOutput').classList.remove('hidden');
  $('emailOutput').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── MODELOS DE TEXTO ──────────────────────────────────────────
const CONDUTOR_TEXTO = { pm: 'policial militar', gcm: 'guarda municipal', pc: 'policial civil' };

function collectTemplateValues() {
  const vals = {};
  $('modalBody').querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.type === 'radio') { if (el.checked) vals['radio:' + el.name] = el.value; return; }
    if (el.type === 'checkbox') { if (el.checked) (vals['check:' + el.className] = vals['check:' + el.className] || []).push(el.value); return; }
    if (el.id) vals[el.id] = el.value;
  });
  return vals;
}

function restoreTemplateValues(vals) {
  $('modalBody').querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.type === 'radio') { el.checked = vals['radio:' + el.name] === el.value; return; }
    if (el.type === 'checkbox') { el.checked = (vals['check:' + el.className] || []).includes(el.value); return; }
    if (el.id && vals[el.id] !== undefined) el.value = vals[el.id];
  });
}

function openTemplate(key, keepValues) {
  const tmpl = TEMPLATES[key];
  if (!tmpl) return;
  const alreadyOpen = !$('templateModal').classList.contains('hidden');
  S.currentTemplate = key;
  closeSidebar();
  $('modalTitle').textContent = tmpl.title;
  $('modalSub').textContent = tmpl.subtitle || 'Campos em branco aparecem entre colchetes no texto';
  const condutor = S.occ ? CONDUTOR_TEXTO[S.triage.condutor] : null;

  const variants = tmpl.variants ? `
    <div class="field">
      <span class="legend">Formato</span>
      <div class="segmented" role="group" aria-label="Formato">
        ${tmpl.variants.map((v) => `<button type="button" data-action="tmpl-variant" data-key="${esc(v.key)}" aria-pressed="${v.key === key}">${esc(v.label)}</button>`).join('')}
      </div>
    </div>` : '';

  $('modalBody').innerHTML = variants + tmpl.fields.map((f) => {
    const fid = esc(f.id);
    const label = `${esc(f.label)}${f.required === false ? ' <span style="color:var(--text-muted);font-weight:400">(opcional)</span>' : ''}`;
    if (f.type === 'radio') {
      return `<fieldset class="field" style="border:0;padding:0"><legend style="font-size:.8125rem;font-weight:500;color:var(--text-secondary);margin-bottom:.35rem">${label}</legend>
        <div class="tmpl-radio-group">${(f.options || []).map((o) => `
          <label class="tmpl-radio-label"><input type="radio" name="tmpl_radio_${fid}" value="${esc(o.value)}" /><span>${esc(o.label)}</span></label>`).join('')}
        </div></fieldset>`;
    }
    if (f.type === 'select') {
      const hasOther = (f.options || []).some((o) => o.value === '__outros__');
      return `<div class="field"><label for="tmpl_${fid}">${label}</label>
        <select id="tmpl_${fid}" ${hasOther ? `data-other="tmpl_${fid}Outros"` : ''}>
          ${(f.options || []).map((o) => `<option value="${esc(o.value)}" ${f.id === 'tipoCondutor' && o.value === condutor ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
        ${hasOther ? `<input type="text" id="tmpl_${fid}Outros" class="hidden" placeholder="Especifique" autocomplete="off" />` : ''}
      </div>`;
    }
    if (f.type === 'multiselect') {
      return `<fieldset class="field" style="border:0;padding:0"><legend style="font-size:.8125rem;font-weight:500;color:var(--text-secondary);margin-bottom:.35rem">${label}</legend>
        <div class="tmpl-checks">${(f.options || []).map((o) => `
          <label class="tmpl-check-label"><input type="checkbox" class="tmpl-multi-${fid}" value="${esc(o.value)}" /><span>${esc(o.label)}</span></label>`).join('')}
        </div></fieldset>`;
    }
    return `<div class="field"><label for="tmpl_${fid}">${label}</label>
      <input type="text" id="tmpl_${fid}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" /></div>`;
  }).join('') + `
    <div id="generatedOutput" class="hidden">
      <div class="email-output-label">Texto gerado</div>
      <div class="generated-text-box" id="generatedText"></div>
      <div class="copy-bar">
        <button type="button" class="btn btn-secondary" data-action="copy-template">${icon('copy', 'sm')}${tmpl.renderAsHtml ? 'Copiar com formatação' : 'Copiar texto'}</button>
        ${key === 'vidaPregressa' ? `<button type="button" class="btn btn-secondary" data-action="share-template">${icon('message-circle', 'sm')}WhatsApp</button>` : ''}
      </div>
    </div>`;
  if (keepValues) restoreTemplateValues(keepValues);
  if (!alreadyOpen) openModal('templateModal', 'modalBackdrop');
}

function generateTemplate() {
  const tmpl = TEMPLATES[S.currentTemplate];
  if (!tmpl) return;
  const values = {};
  tmpl.fields.forEach((f) => {
    if (f.type === 'radio') {
      const c = document.querySelector(`input[name="tmpl_radio_${CSS.escape(f.id)}"]:checked`);
      values[f.id] = c ? c.value : (f.required === false ? '' : '[...]');
      return;
    }
    if (f.type === 'multiselect') {
      values[f.id] = [...document.querySelectorAll(`.tmpl-multi-${CSS.escape(f.id)}:checked`)].map((el) => el.value);
      return;
    }
    const raw = ($('tmpl_' + f.id)?.value || '').trim();
    values[f.id] = raw || (f.required === false ? '' : `[${f.label.toUpperCase()}]`);
    const other = $('tmpl_' + f.id + 'Outros');
    if (other) values[f.id + 'Outros'] = other.value.trim() || '[ESPECIFICAR]';
  });
  if (tmpl.renderAsHtml) {
    // o modelo monta HTML: o que foi digitado entra escapado
    Object.keys(values).forEach((k) => {
      const v = values[k];
      values[k] = Array.isArray(v) ? v.map(esc) : typeof v === 'string' ? esc(v) : v;
    });
  }
  const out = tmpl.generate(values);
  const box = $('generatedText');
  if (tmpl.renderAsHtml) box.innerHTML = out; else box.textContent = out;
  $('generatedOutput').classList.remove('hidden');
  $('generatedOutput').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── LINKS / BOPM ──────────────────────────────────────────────
function renderLinks() {
  setTitle('Links úteis');
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Links úteis</h1><p>Abrem em nova aba. Os marcados como <span class="badge-ext" style="margin:0">rede interna</span> só funcionam na rede da PCSP.</p></header>
      <div class="list">${LINKS.map((l) => `
        <a class="list-item" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">
          <span class="tile-icon" style="--cat:var(--cat-links)">${icon(l.internal ? 'lock' : 'link')}</span>
          <span class="grow"><div class="list-title">${esc(l.name)}${l.internal ? '<span class="badge-ext">rede interna</span>' : ''}</div><div class="list-sub">${esc(l.desc)}</div></span>
          ${icon('external-link', 'sm')}
        </a>`).join('')}</div>
    </div>`);
}

function renderBopmView(q) {
  setTitle('Códigos de ocorrência');
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Códigos de ocorrência</h1><p>Naturezas do R.O./BOPM (PMESP / GCM) para conferir a ocorrência apresentada.</p></header>
      <div class="search-field">${icon('search', 'sm')}<input type="search" id="bopmSearch" placeholder="Buscar por código ou descrição" autocomplete="off" aria-label="Buscar códigos" value="${esc(q || '')}" /></div>
      <div id="bopmList"></div>
    </div>`);
  initBopm();
  if (q) renderBopm(q);
}

// ── OSINT ─────────────────────────────────────────────────────
const OSINT_TAGS = { login: 'exige conta', pago: 'pago', captcha: 'captcha', app: 'aplicativo' };

function renderOsint() {
  setTitle('OSINT — fontes abertas');
  const tipos = Object.entries(OSINT_BUSCAS);
  const total = OSINT_CATEGORIAS.reduce((n, c) => n + c.links.length, 0);
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>OSINT — fontes abertas</h1>
        <p>${total} fontes de pesquisa em ${OSINT_CATEGORIAS.length} categorias, com foco no Brasil. Todas abrem em nova aba, fora do PlantãoCheck.</p>
      </header>
      <div class="callout warn" style="margin-bottom:1rem">${icon('triangle-alert')}<span>Só fontes abertas: nada aqui substitui requisição, ofício ou ordem judicial. Os termos pesquisados vão para sites de terceiros, que podem registrá-los — evite dados sensíveis da vítima e, em investigação sigilosa, não acesse perfis do alvo com conta pessoal. Para usar como prova, preserve a página (captura com data e URL, Wayback Machine) e documente o caminho da pesquisa.</span></div>


      <a class="list-item card" href="#/osint/contas" style="margin-bottom:1rem">
        ${icon('mail-check')}
        <div class="grow"><div class="list-title">Contas vinculadas a e-mail</div>
          <div class="list-sub">Em quais de ~200 sites o e-mail tem cadastro, vazamentos e infostealer, com relatório em PDF</div></div>
        ${icon('chevron-right', 'sm')}
      </a>
      <a class="list-item card" href="#/osint/usuario" style="margin-bottom:1rem">
        ${icon('user-search')}
        <div class="grow"><div class="list-title">Perfis por nome de usuário</div>
          <div class="list-sub">Em quais de ~650 sites o apelido tem perfil (base do Maigret), com relatório em PDF</div></div>
        ${icon('chevron-right', 'sm')}
      </a>
      <a class="list-item card" href="#/osint/telefone" style="margin-bottom:1rem">
        ${icon('smartphone')}
        <div class="grow"><div class="list-title">Telefone e ofício à operadora</div>
          <div class="list-sub">DDD, região e tipo de linha, pesquisas e ofício de dados cadastrais</div></div>
        ${icon('chevron-right', 'sm')}
      </a>

      <section class="card">
        <div class="card-head"><div><h2>Pesquisa rápida</h2><p>Digite um dado e abra a mesma pesquisa em várias fontes de uma vez.</p></div></div>
        <form class="card-body" id="osintForm" novalidate>
          <div class="field"><span class="legend">Tipo de dado</span>
            <div class="segmented osint-tipos" role="group" aria-label="Tipo de dado">
              ${tipos.map(([k, d], i) => `<button type="button" data-action="osint-tipo" data-key="${k}" aria-pressed="${i === 0}">${esc(d.rotulo)}</button>`).join('')}
            </div></div>
          <div class="field"><label for="osintTermo" id="osintRotulo">${esc(tipos[0][1].rotulo)}</label>
            <input type="text" id="osintTermo" autocomplete="off" placeholder="${esc(tipos[0][1].exemplo)}" /></div>
          <div id="osintResultados" class="osint-res"></div>
          <div class="osint-acoes hidden" id="osintAcoes">
            <button type="button" class="btn" data-action="osint-abrir-todos">${icon('external-link', 'sm')}Abrir todos</button>
            <span class="list-sub">O navegador pode pedir permissão para abrir várias abas.</span>
          </div>
        </form>
      </section>

      <div class="search-field" style="margin:1.25rem 0 .75rem">${icon('search', 'sm')}<input type="search" id="osintFiltro" placeholder="Filtrar fontes (ex.: placa, CNPJ, telegram)" autocomplete="off" aria-label="Filtrar fontes" /></div>
      <nav class="osint-indice" aria-label="Categorias">${OSINT_CATEGORIAS.map((c) => `<a href="#/osint" data-action="osint-ir" data-key="${c.id}">${esc(c.nome)}</a>`).join('')}</nav>
      <div id="osintLista">${OSINT_CATEGORIAS.map((c) => `
        <section class="section osint-cat" id="osint-${c.id}">
          <div class="section-head"><h2>${esc(c.nome)}</h2><p>${c.links.length}</p></div>
          <div class="list">${c.links.map((l) => `
            <a class="list-item osint-item" href="${esc(l.u)}" target="_blank" rel="noopener noreferrer" data-busca="${esc(norm(`${l.n} ${l.d} ${c.nome}`))}">
              <span class="tile-icon" style="--cat:var(--cat-ferramentas)">${icon(c.icone)}</span>
              <span class="grow"><div class="list-title">${esc(l.n)}${(l.t || []).map((t) => `<span class="badge-ext">${esc(OSINT_TAGS[t] || t)}</span>`).join('')}</div><div class="list-sub">${esc(l.d)}</div></span>
              ${icon('external-link', 'sm')}
            </a>`).join('')}</div>
        </section>`).join('')}</div>
      <p class="list-sub" id="osintVazio" hidden>Nenhuma fonte encontrada.</p>

      <section class="card" style="margin-top:1.5rem">
        <div class="card-body list-sub">
          A Pesquisa rápida foi inspirada no <a href="https://github.com/osintshifu/querytool" target="_blank" rel="noopener noreferrer">QueryTool</a>, de ORYON, que reúne 178 fontes internacionais. Nenhum código daquele projeto foi copiado. Endereços de sites mudam com frequência; se algum link parar de funcionar, avise o administrador.
        </div>
      </section>
    </div>`);

  let tipo = tipos[0][0];
  const termo = $('osintTermo');
  const desenhar = () => {
    const links = osintLinks(tipo, termo.value);
    $('osintResultados').innerHTML = links.length ? `<div class="list">${links.map((l) => `
      <a class="list-item" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
        <span class="grow"><div class="list-title">${esc(l.nome)}</div></span>${icon('external-link', 'sm')}
      </a>`).join('')}</div>` : '';
    $('osintAcoes').classList.toggle('hidden', !links.length);
  };
  termo.addEventListener('input', desenhar);
  $('osintForm').addEventListener('submit', (e) => e.preventDefault());
  $('osintForm').addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    if (b.dataset.action === 'osint-tipo') {
      tipo = b.dataset.key;
      $('osintForm').querySelectorAll('[data-action="osint-tipo"]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      $('osintRotulo').textContent = OSINT_BUSCAS[tipo].rotulo;
      termo.placeholder = OSINT_BUSCAS[tipo].exemplo;
      desenhar();
      termo.focus();
    } else if (b.dataset.action === 'osint-abrir-todos') {
      osintLinks(tipo, termo.value).forEach((l) => window.open(l.url, '_blank', 'noopener'));
    }
  });
  document.querySelector('.osint-indice').addEventListener('click', (e) => {
    const a = e.target.closest('[data-action="osint-ir"]');
    if (!a) return;
    e.preventDefault();
    document.getElementById('osint-' + a.dataset.key)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('osintFiltro').addEventListener('input', (e) => {
    const toks = norm(e.target.value).trim().split(/\s+/).filter(Boolean);
    let algum = false;
    document.querySelectorAll('.osint-cat').forEach((sec) => {
      let n = 0;
      sec.querySelectorAll('.osint-item').forEach((it) => {
        const ok = toks.every((t) => it.dataset.busca.includes(t));
        it.hidden = !ok; if (ok) n++;
      });
      sec.hidden = !n; if (n) algum = true;
    });
    $('osintVazio').hidden = algum;
  });
}

// ── AJUSTES ───────────────────────────────────────────────────
function renderAjustes() {
  setTitle('Ajustes');
  const pref = getThemePref();
  view(`
    <div class="page-narrow">
      <header class="page-head"><h1>Ajustes</h1></header>

      <section class="card">
        <div class="card-head"><div><h2>Perfil e lotação</h2><p>Vinculados ao seu e-mail. Preenchem o cabeçalho dos documentos, o nome e o cargo do(a) escrivão(ã) e o campo “Delegacia” dos e-mails.</p></div></div>
        <form class="card-body" id="profileForm" novalidate>
          <div class="field">
            <label for="pfNome">Nome</label>
            <input type="text" id="pfNome" value="${esc(S.profile?.nome || S.user.name || '')}" autocomplete="name" />
          </div>
          <div class="field">
            <label for="pfEmail">E-mail</label>
            <input type="text" id="pfEmail" value="${esc(S.user.email)}" readonly aria-describedby="pfEmailHint" />
            <p class="field-hint" id="pfEmailHint">É o seu login. Não pode ser alterado.</p>
          </div>
          <div class="field">
            <label for="pfCargo">Cargo</label>
            <select id="pfCargo">${cargoOptions(S.profile?.cargo)}</select>
          </div>
          <div id="pfUnitPicker"></div>
          <div id="pfMsg" class="auth-msg hidden" role="alert"></div>
          <button type="submit" class="btn btn-primary" id="pfSave">Salvar alterações</button>
        </form>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Senha</h2><p>Use pelo menos 8 caracteres, com letras e números.</p></div></div>
        <form class="card-body" id="senhaForm" novalidate>
          <input type="text" autocomplete="username" value="${esc(S.user.email)}" class="sr-only" tabindex="-1" aria-hidden="true" readonly />
          <div class="form-grid">
            <div class="field"><label for="pfSenha">Nova senha</label><input type="password" id="pfSenha" autocomplete="new-password" /></div>
            <div class="field"><label for="pfSenha2">Confirme a nova senha</label><input type="password" id="pfSenha2" autocomplete="new-password" /></div>
          </div>
          <div id="senhaMsg" class="auth-msg hidden" role="alert"></div>
          <button type="submit" class="btn btn-secondary" id="pfSenhaSave">${icon('key-round', 'sm')}Alterar senha</button>
        </form>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Aparência</h2></div></div>
        <div class="card-body">
          <div class="settings-row">
            <div><h3>Tema</h3><p>“Sistema” acompanha a configuração do aparelho.</p></div>
            <div class="segmented" role="group" aria-label="Tema">
              <button type="button" data-action="theme" data-value="light" aria-pressed="${pref === 'light'}">${icon('sun')}Claro</button>
              <button type="button" data-action="theme" data-value="dark" aria-pressed="${pref === 'dark'}">${icon('moon')}Escuro</button>
              <button type="button" data-action="theme" data-value="system" aria-pressed="${pref === 'system'}">${icon('monitor')}Sistema</button>
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Dados e sessão</h2></div></div>
        <div class="card-body">
          <div class="settings-row">
            <div><h3>Dados deste aparelho</h3><p>Apaga progresso local, favoritos e cache. O histórico na sua conta é mantido.</p></div>
            <button type="button" class="btn btn-secondary" data-action="clear-local">Limpar</button>
          </div>
          <div class="settings-row">
            <div><h3>Sair</h3><p>Encerra a sessão neste aparelho.</p></div>
            <button type="button" class="btn btn-danger" data-action="logout">${icon('log-out', 'sm')}Sair</button>
          </div>
        </div>
      </section>
    </div>`);

  const picker = mountUnitPicker($('pfUnitPicker'), S.profile);
  $('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const unit = picker.value();
    const msg = $('pfMsg');
    const falha = (t) => { msg.className = 'auth-msg error'; msg.textContent = t; };
    if (!$('pfNome').value.trim()) return falha('Informe seu nome completo.');
    if (!$('pfCargo').value) return falha('Selecione o cargo.');
    if (!unit) return falha('Selecione o departamento e a unidade.');
    const btn = $('pfSave');
    btn.disabled = true;
    try {
      await saveProfile({ nome: $('pfNome').value.trim(), cargo: $('pfCargo').value, ...unit });
      msg.className = 'auth-msg success'; msg.textContent = 'Alterações salvas.';
      setSync('ok');
    } catch (err) {
      msg.className = 'auth-msg error'; msg.textContent = 'Não foi possível salvar. Verifique a conexão.';
      setSync('off');
    } finally {
      btn.disabled = false;
    }
  });

  $('senhaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('senhaMsg');
    const a = $('pfSenha').value, b = $('pfSenha2').value;
    const falha = (t) => { msg.className = 'auth-msg error'; msg.textContent = t; };
    if (!Auth.senhaValida(a)) return falha('A senha precisa ter pelo menos 8 caracteres, com letras e números.');
    if (a !== b) return falha('As senhas não conferem.');
    const btn = $('pfSenhaSave');
    btn.disabled = true;
    const { error } = await Auth.definirSenha(a).catch((err) => ({ error: err }));
    btn.disabled = false;
    if (error) {
      const m = String(error.message || '').toLowerCase();
      return falha(m.includes('different') ? 'A nova senha precisa ser diferente da atual.'
        : m.includes('reauth') || m.includes('nonce') ? 'Por segurança, saia e use “Esqueci minha senha” na tela de entrada.'
        : m.includes('weak') || m.includes('pwned') ? 'Senha fraca. Escolha outra.'
        : 'Não foi possível alterar a senha. Verifique a conexão.');
    }
    $('pfSenha').value = ''; $('pfSenha2').value = '';
    msg.className = 'auth-msg success'; msg.textContent = 'Senha alterada.';
  });
}

async function logout() {
  if (!confirm('Sair do PlantãoCheck neste aparelho?')) return;
  await Auth.signOut();
  location.replace('index.html');
}

function clearLocalData() {
  if (!confirm('Apagar os dados salvos neste aparelho? Checklists não sincronizados serão perdidos.')) return;
  const prefix = `pc:${S.user.id}:`;
  Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => localStorage.removeItem(k));
  if ('caches' in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k)));
  showToast('Dados locais apagados');
  store.set('profile', S.profile);
}

// ── DOCUMENTOS: unidade padrão do perfil ──────────────────────
function applyDocDefaults() {
  const p = S.profile;
  const pre = { perfilNome: p?.nome || S.user?.name || '', unidadeNome: p?.unidade_nome || '' };
  document.querySelectorAll('#pcdocModalBody [data-prefill]').forEach((el) => {
    if (el.tagName === 'SELECT') {
      // cargo do perfil, quando for uma das opções do campo (ex.: Escrivão/Escrivã)
      if (el.dataset.prefill === 'cargo' && p?.cargo && [...el.options].some((o) => o.value === p.cargo)) el.value = p.cargo;
      return;
    }
    if (!el.value && pre[el.dataset.prefill]) el.value = pre[el.dataset.prefill];
  });
  const dept = $('pcdocDept');
  if (!p || !dept || dept.value) return;
  dept.value = p.departamento;
  if (dept.value !== p.departamento) return;
  PCDoc._onDeptChange();
  const list = PCDoc._unitListRef || [];
  const idx = list.findIndex((u) => u.nome === p.unidade_nome && (u.div || '') === (p.unidade_div || ''));
  if (idx >= 0) $('pcdocUnit').value = String(idx);
}

function patchPCDoc() {
  const open = PCDoc.open;
  PCDoc.open = function (id) { closeSidebar(); open.call(PCDoc, id); applyDocDefaults(); };
  const fonar2 = PCDoc._fonarRenderStep2;
  if (fonar2) PCDoc._fonarRenderStep2 = function () { fonar2.apply(PCDoc, arguments); applyDocDefaults(); };
}

// ── PROCESSOS MONITORADOS (DataJud + DJEN + Telegram) ─────────
const cnj = {
  digitos: (v) => String(v || '').replace(/\D/g, '').slice(0, 20),
  mascara(v) {
    const d = cnj.digitos(v);
    const partes = [[0, 7, ''], [7, 9, '-'], [9, 13, '.'], [13, 14, '.'], [14, 16, '.'], [16, 20, '.']];
    return partes.map(([a, b, sep]) => (d.length > a ? sep + d.slice(a, b) : '')).join('');
  },
  valido(v) {
    const d = cnj.digitos(v);
    if (d.length !== 20) return false;
    return BigInt(d.slice(0, 7) + d.slice(9) + d.slice(7, 9)) % 97n === 1n;
  },
};

function tempoRelativo(iso) {
  if (!iso) return 'nunca';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'agora há pouco';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return new Date(iso).toLocaleDateString('pt-BR');
}
const dataCurta = (iso) => { const d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleDateString('pt-BR'); };

S.proc = { lista: [], alertas: [], telegram: null, poll: null, verificando: {}, pollVerif: null };

async function renderProcessos() {
  setTitle('Processos monitorados');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Processos monitorados</h1>
        <p>Cadastre números de processos e receba no Telegram as novas movimentações (DataJud/CNJ) e intimações (Diário de Justiça Eletrônico Nacional), cada uma com um resumo automático em linguagem simples.</p>
      </header>
      <div class="callout warn" style="margin-bottom:1rem">${icon('triangle-alert')}<span>As bases do CNJ podem atrasar dias em relação ao sistema do tribunal. Use os alertas como aviso, nunca como única fonte: confirme no sistema do tribunal e, para mandados, no BNMP. O resumo automático é gerado por regras e pode não captar tudo: leia sempre a íntegra.</span></div>
      <section class="card" id="tgCard"><div class="card-body"><div class="empty">${icon('loader-circle', 'spin')}Carregando…</div></div></section>
      <section class="card">
        <div class="card-head"><div><h2>Cadastrar processo</h2><p>Número no padrão CNJ (20 dígitos). Até 30 processos.</p></div></div>
        <form class="card-body" id="procForm" novalidate>
          <div class="form-grid">
            <div class="field"><label for="procNumero">Número do processo</label>
              <input type="text" id="procNumero" inputmode="numeric" autocomplete="off" placeholder="0000000-00.0000.0.00.0000" maxlength="25" /></div>
            <div class="field"><label for="procApelido">Apelido <span class="opt-tag">(opcional)</span></label>
              <input type="text" id="procApelido" maxlength="80" autocomplete="off" placeholder="Ex.: Tráfico — Rua X" /></div>
          </div>
          <div id="procMsg" class="auth-msg hidden" role="alert"></div>
          <button type="submit" class="btn btn-primary" id="procAdd">${icon('plus', 'sm')}Cadastrar e monitorar</button>
        </form>
      </section>
      <section class="section">
        <div class="section-head"><h2 id="procTitulo">Seus processos</h2><p>Verificação automática a cada poucas horas</p></div>
        <div id="procLista"><div class="empty">${icon('loader-circle', 'spin')}Carregando…</div></div>
      </section>
      <section class="section">
        <div class="section-head"><h2>Últimos alertas</h2></div>
        <div id="procAlertas"></div>
      </section>
    </div>`);

  const num = $('procNumero');
  num.addEventListener('input', () => { num.value = cnj.mascara(num.value); });
  $('procForm').addEventListener('submit', adicionarProcesso);
  await carregarProcessos();
}

async function carregarProcessos() {
  try {
    const [lista, alertas, telegram] = await Promise.all([DB_Processos.listar(), DB_Processos.alertas(), DB_Processos.telegram()]);
    S.proc.lista = lista || []; S.proc.alertas = alertas || []; S.proc.telegram = telegram;
    setSync('ok');
  } catch (e) {
    setSync('off');
    if ($('procLista')) $('procLista').innerHTML = `<div class="empty">${icon('info')}Não foi possível carregar. Verifique a conexão.</div>`;
    return;
  }
  desenharTelegram(); desenharProcessos(); desenharAlertas();
}

function desenharTelegram(linkPendente) {
  const el = $('tgCard'); if (!el) return;
  const t = S.proc.telegram;
  const ligado = !!t?.chat_id;
  el.innerHTML = `
    <div class="card-head"><div><h2>Telegram</h2><p>${ligado ? `Conectado${t.username ? ` como @${esc(t.username)}` : ''}${t.vinculado_em ? ` em ${dataCurta(t.vinculado_em)}` : ''}.` : 'Conecte para receber os alertas no celular. Sem Telegram, os alertas aparecem só aqui.'}</p></div>
      <span class="pill ${ligado ? 'ok' : ''}">${ligado ? 'Conectado' : 'Não conectado'}</span></div>
    <div class="card-body">
      ${linkPendente ? `
        <div class="callout" style="margin-bottom:.75rem">${icon('send')}<span>Abra o Telegram pelo botão abaixo e toque em <strong>Iniciar</strong>. Esta tela atualiza sozinha quando a conexão for concluída. O link vale por 15 minutos.</span></div>
        <a class="btn btn-primary" href="${esc(linkPendente)}" target="_blank" rel="noopener">${icon('send', 'sm')}Abrir o Telegram</a>` :
      ligado ? `
        <div style="display:flex;gap:.5rem;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary" data-action="tg-testar">${icon('send', 'sm')}Enviar mensagem de teste</button>
          <button type="button" class="btn btn-ghost" data-action="tg-desconectar">${icon('bell-off', 'sm')}Desconectar</button>
        </div>` : `
        <button type="button" class="btn btn-primary" data-action="tg-conectar">${icon('send', 'sm')}Conectar Telegram</button>`}
    </div>`;
}

function desenharProcessos() {
  const el = $('procLista'); if (!el) return;
  const lista = S.proc.lista;
  $('procTitulo').textContent = `Seus processos (${lista.length}/30)`;
  if (!lista.length) { el.innerHTML = `<div class="empty">${icon('bell')}Nenhum processo cadastrado ainda.</div>`; return; }
  el.innerHTML = `<div class="list">${lista.map((p) => {
    const r = p.resumo_atual || {};
    const ult = (r.ultimosMovimentos || [])[0];
    const numero = cnj.mascara(p.numero);
    return `
      <div class="list-item proc-item">
        <span class="tile-icon" style="--cat:var(--cat-ferramentas)">${icon(p.ativo ? 'bell' : 'bell-off')}</span>
        <div class="grow">
          <div class="list-title">${esc(p.apelido || numero)} ${p.ativo ? '' : '<span class="pill">Pausado</span>'}</div>
          <div class="list-sub"><span class="mono">${esc(numero)}</span> · ${esc((r.tribunal || p.tribunal).toUpperCase())}${r.classe ? ` · ${esc(r.classe)}` : ''}</div>
          ${r.orgao ? `<div class="list-sub">${esc(r.orgao)}</div>` : ''}
          ${ult ? `<div class="proc-ult">Última movimentação: <strong>${dataCurta(ult.data)}</strong> — ${esc(ult.nome)}</div>` : ''}
          <div class="list-sub">${S.proc.verificando[p.id] ? `${icon('loader-circle', 'spin')} Consultando DataJud e DJEN… pode levar até 2 minutos` : p.ultima_verificacao ? `Verificado ${esc(tempoRelativo(p.ultima_verificacao))}` : 'Aguardando a primeira verificação'}</div>
          ${p.ultimo_erro && !S.proc.verificando[p.id] ? `<div class="callout warn proc-erro">${icon('info')}<span>${esc(p.ultimo_erro)}</span></div>` : ''}
          <div class="proc-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="proc-verificar" data-id="${esc(p.id)}"${S.proc.verificando[p.id] ? ' disabled' : ''}>${S.proc.verificando[p.id] ? `${icon('loader-circle', 'spin')}Verificando…` : `${icon('refresh-cw', 'sm')}Verificar agora`}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="proc-pausar" data-id="${esc(p.id)}">${icon(p.ativo ? 'pause' : 'play', 'sm')}${p.ativo ? 'Pausar' : 'Retomar'}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="proc-remover" data-id="${esc(p.id)}">${icon('trash-2', 'sm')}Remover</button>
          </div>
        </div>
      </div>`;
  }).join('')}</div>`;
}

function desenharAlertas() {
  const el = $('procAlertas'); if (!el) return;
  const alertas = S.proc.alertas;
  if (!alertas.length) { el.innerHTML = `<div class="empty">${icon('bell')}Nenhum alerta ainda. Novidades aparecem aqui e no Telegram.</div>`; return; }
  const nomeProc = (id) => { const p = S.proc.lista.find((x) => x.id === id); return p ? (p.apelido || cnj.mascara(p.numero)) : 'Processo removido'; };
  el.innerHTML = `<div class="list">${alertas.map((a) => `
    <article class="list-item alerta-item">
      <span class="tile-icon" style="--cat:${a.tipo === 'intimacao' ? 'var(--cat-docs)' : 'var(--cat-plantao)'}">${icon(a.tipo === 'intimacao' ? 'mail' : 'history')}</span>
      <div class="grow">
        <div class="list-title">${esc(a.titulo)}</div>
        <div class="list-sub">${esc(nomeProc(a.processo_id))} · ${esc(tempoRelativo(a.created_at))}${a.enviado_telegram ? ' · enviado ao Telegram' : ''}</div>
        ${a.detalhes ? `<div class="alerta-detalhes">${esc(a.detalhes)}</div>` : ''}
        ${a.resumo ? `<div class="alerta-resumo"><strong>Em resumo:</strong> ${esc(a.resumo)}</div>` : ''}
        ${a.link ? `<a class="btn-link" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">${icon('external-link')}Abrir a comunicação</a>` : ''}
      </div>
    </article>`).join('')}</div>`;
}

/** Acompanha uma verificação que roda em segundo plano no servidor. */
function acompanharVerificacao(id, antes) {
  S.proc.verificando[id] = { antes: antes ?? null, ate: Date.now() + 170_000 };
  desenharProcessos();
  if (S.proc.pollVerif) return;
  S.proc.pollVerif = setInterval(async () => {
    if (!$('procLista') || !Object.keys(S.proc.verificando).length) {
      clearInterval(S.proc.pollVerif); S.proc.pollVerif = null; S.proc.verificando = {}; return;
    }
    let lista;
    try { lista = await DB_Processos.listar(); } catch (e) { return; }
    let terminou = false;
    for (const [pid, v] of Object.entries(S.proc.verificando)) {
      const p = (lista || []).find((x) => x.id === pid);
      if (!p) { delete S.proc.verificando[pid]; continue; }
      if (p.ultima_verificacao && p.ultima_verificacao !== v.antes) {
        delete S.proc.verificando[pid]; terminou = true;
        showToast(p.ultimo_erro ? 'Verificação concluída com avisos' : 'Verificação concluída');
      } else if (Date.now() > v.ate) {
        delete S.proc.verificando[pid]; terminou = true;
        showToast('O CNJ ainda não respondeu. A verificação automática tentará de novo.');
      }
    }
    S.proc.lista = lista || [];
    if (terminou) await carregarProcessos(); else desenharProcessos();
  }, 5000);
}

async function adicionarProcesso(e) {
  e.preventDefault();
  const msg = $('procMsg');
  const aviso = (t, tipo = 'error') => { msg.className = `auth-msg ${tipo}`; msg.textContent = t; };
  const numero = cnj.digitos($('procNumero').value);
  if (numero.length !== 20) return aviso('Digite os 20 dígitos do número do processo.');
  if (!cnj.valido(numero)) return aviso('Número inválido: confira os dígitos (o dígito verificador não confere).');
  if (S.proc.lista.some((p) => p.numero === numero)) return aviso('Este processo já está na sua lista.');
  const btn = $('procAdd');
  btn.disabled = true; btn.innerHTML = `${icon('loader-circle', 'spin')}Cadastrando…`;
  try {
    const r = await DB_Processos.acao('adicionar', { numero, apelido: $('procApelido').value.trim() });
    $('procNumero').value = ''; $('procApelido').value = '';
    aviso('Processo cadastrado. A consulta ao CNJ roda em segundo plano e pode levar até 2 minutos; a situação atual chega no Telegram.', 'success');
    await carregarProcessos();
    if (r?.verificando && r.processo?.id) acompanharVerificacao(r.processo.id, null);
  } catch (err) {
    if (/já está na sua lista/.test(err.message)) {
      $('procNumero').value = ''; $('procApelido').value = '';
      aviso('Este processo já estava cadastrado. A lista foi atualizada.', 'info');
      await carregarProcessos();
    } else {
      aviso(err.message);
    }
  } finally {
    btn.disabled = false; btn.innerHTML = `${icon('plus', 'sm')}Cadastrar e monitorar`;
  }
}

async function verificarAgora(el) {
  const id = el.dataset.id;
  const antes = S.proc.lista.find((p) => p.id === id)?.ultima_verificacao;
  el.disabled = true; el.innerHTML = `${icon('loader-circle', 'spin')}Verificando…`;
  try {
    const r = await DB_Processos.acao('verificar', { id });
    if (r?.verificando) { acompanharVerificacao(id, antes); return; }
    const n = (r?.resultado?.novosMovimentos || 0) + (r?.resultado?.novasComunicacoes || 0);
    showToast(n ? `${n} novidade(s) encontrada(s)` : 'Nenhuma novidade');
    await carregarProcessos();
  } catch (err) {
    showToast(err.message);
    desenharProcessos();
  }
}

async function conectarTelegram(el) {
  el.disabled = true;
  try {
    const r = await DB_Processos.acao('telegram_vincular');
    desenharTelegram(r.link);
    clearInterval(S.proc.poll);
    const fim = Date.now() + 15 * 60_000;
    S.proc.poll = setInterval(async () => {
      if (!$('tgCard') || Date.now() > fim) { clearInterval(S.proc.poll); return; }
      const t = await DB_Processos.telegram().catch(() => null);
      if (t?.chat_id) { clearInterval(S.proc.poll); S.proc.telegram = t; desenharTelegram(); showToast('Telegram conectado'); }
    }, 3000);
  } catch (err) {
    showToast(err.message);
    el.disabled = false;
  }
}

// ── BUSCA GLOBAL (Ctrl+K) ─────────────────────────────────────
let PALETTE_INDEX = null;
function buildPaletteIndex() {
  const idx = [];
  CATALOG.forEach((it) => idx.push({ group: 'Atalhos', icon: it.icon, cat: it.cat, title: it.title, sub: it.sub, run: () => openCatalogItem(it.id) }));
  allOccurrences().forEach((o) => idx.push({ group: 'Checklists', icon: occIcon(o), cat: 'plantao', title: o.name, sub: o.desc || 'Checklist', run: () => startChecklist(o.id) }));
  EMAIL_TEMPLATES.forEach((t) => idx.push({ group: 'E-mails', icon: 'mail', cat: 'ferramentas', title: t.title, sub: 'Modelo de e-mail', run: () => openEmailEditor(t.id) }));
  QUESITOS.forEach((q) => idx.push({ group: 'Quesitos', icon: 'microscope', cat: 'ferramentas', title: q.crime, sub: q.artigo || 'Quesitos periciais', extra: q.grupos.map((g) => g.itens.join(' ')).join(' '), run: () => { location.hash = '#/quesitos/' + q.id; } }));
  ARTIGOS.forEach((c) => c.itens.forEach((it, i) => idx.push({ group: 'Legislação', icon: 'scale', cat: 'ferramentas', title: `${it.artigo} — ${it.titulo}`, sub: c.nome, extra: it.texto, run: () => { location.hash = `#/legislacao/${c.id}/${i}`; } })));
  BOPM_CODIGOS.forEach((g) => g.codigos.forEach((c) => idx.push({ group: 'Códigos de ocorrência', icon: 'list-ordered', cat: 'ferramentas', title: `${c.codigo} — ${c.descricao}`, sub: g.grupo, run: () => { location.hash = '#/bopm/' + c.codigo; } })));
  OSINT_CATEGORIAS.forEach((c) => c.links.forEach((l) => idx.push({ group: 'OSINT', icon: 'external-link', cat: 'ferramentas', title: l.n, sub: `${c.nome} — ${l.d}`, run: () => window.open(l.u, '_blank', 'noopener') })));
  LINKS.forEach((l) => idx.push({ group: 'Links', icon: l.internal ? 'lock' : 'external-link', cat: 'links', title: l.name, sub: l.desc, run: () => window.open(l.href, '_blank', 'noopener') }));
  idx.forEach((e) => { e._t = norm(e.title); e._h = norm(`${e.title} ${e.sub} ${e.extra || ''}`); });
  return idx;
}

function searchPalette(q) {
  const nq = norm(q).trim();
  if (!nq) return CATALOG.map((it) => PALETTE_INDEX.find((e) => e.group === 'Atalhos' && e.title === it.title));
  const tokens = nq.split(/\s+/);
  const scored = [];
  for (const e of PALETTE_INDEX) {
    if (!tokens.every((t) => e._h.includes(t))) continue;
    let s = 0;
    if (e._t.startsWith(nq)) s += 100;
    if (e._t.includes(nq)) s += 50;
    tokens.forEach((t) => { if (e._t.includes(t)) s += 10; });
    if (e.group === 'Atalhos' || e.group === 'Checklists') s += 8;
    scored.push([s, e]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const perGroup = {};
  return scored.map((x) => x[1]).filter((e) => (perGroup[e.group] = (perGroup[e.group] || 0) + 1) <= 8).slice(0, 40);
}

let _palResults = [], _palSel = 0;
function openPalette() {
  if (!PALETTE_INDEX) PALETTE_INDEX = buildPaletteIndex();
  closeSidebar();
  S.lastFocus.push(document.activeElement);
  $('paletteBackdrop').classList.remove('hidden');
  $('palette').classList.remove('hidden');
  const input = $('paletteInput');
  input.value = '';
  drawPalette();
  setTimeout(() => input.focus(), 20);
}
function closePalette() { return closeModalEl('palette', 'paletteBackdrop'); }

function drawPalette() {
  _palResults = searchPalette($('paletteInput').value);
  _palSel = 0;
  const box = $('paletteResults');
  if (!_palResults.length) { box.innerHTML = `<div class="empty">Nada encontrado.</div>`; return; }
  let lastGroup = '';
  box.innerHTML = _palResults.map((e, i) => {
    const head = e.group !== lastGroup ? `<div class="palette-group">${esc(e.group)}</div>` : '';
    lastGroup = e.group;
    return `${head}<button type="button" class="palette-item" role="option" id="pal_${i}" data-pal="${i}" aria-selected="${i === 0}">
      <span class="tile-icon" style="--cat:${(CATEGORIES[e.cat] || { color: 'var(--cat-links)' }).color}">${icon(e.icon)}</span>
      <span class="grow"><div class="list-title">${esc(e.title)}</div><div class="list-sub">${esc(e.sub)}</div></span>
    </button>`;
  }).join('');
}
function movePalette(d) {
  if (!_palResults.length) return;
  $('pal_' + _palSel)?.setAttribute('aria-selected', 'false');
  _palSel = (_palSel + d + _palResults.length) % _palResults.length;
  const el = $('pal_' + _palSel);
  el?.setAttribute('aria-selected', 'true');
  el?.scrollIntoView({ block: 'nearest' });
}
function runPalette(i) {
  const e = _palResults[i];
  if (!e) return;
  closePalette();
  e.run();
}

// ── EVENTOS ───────────────────────────────────────────────────
const ACTIONS = {
  'open-sidebar': openSidebar,
  'close-sidebar': closeSidebar,
  'open-palette': openPalette,
  'close-palette': closePalette,
  'start-checklist': (el) => startChecklist(el.dataset.id),
  'close-triage': cancelTriage,
  'confirm-triage': confirmTriage,
  'triage-opt': (el) => {
    document.querySelectorAll(`#triageBody .choice[data-group="${el.dataset.group}"]`).forEach((b) => b.setAttribute('aria-pressed', 'false'));
    el.setAttribute('aria-pressed', 'true');
  },
  'retriage': () => S.occ && openTriage(S.occ.id),
  'toggle-item': (el, ev) => { if (!ev.target.closest('.btn-template')) toggleItem(el.dataset.id); },
  'toggle-section': (el) => {
    const id = el.dataset.id;
    S.collapsed[id] = !S.collapsed[id];
    el.setAttribute('aria-expanded', String(!S.collapsed[id]));
    $('items_' + id).hidden = !!S.collapsed[id];
  },
  'item-template': (el) => openTemplate(el.dataset.template),
  'reset-checklist': resetChecklist,
  'finish-checklist': finishChecklist,
  'print-checklist': () => window.print(),
  'close-template': () => { closeModalEl('templateModal', 'modalBackdrop'); S.currentTemplate = null; },
  'generate-template': generateTemplate,
  'copy-template': async (el) => {
    const b = $('generatedText');
    if (TEMPLATES[S.currentTemplate]?.renderAsHtml) {
      const ok = await PCDoc.copyRich(b.innerHTML);
      showToast(ok ? 'Copiado com formatação' : 'Não foi possível copiar');
    } else copyText(b.innerText || b.textContent, el, 'Copiar texto');
  },
  'tmpl-variant': (el) => { if (el.dataset.key !== S.currentTemplate) openTemplate(el.dataset.key, collectTemplateValues()); },
  'share-template': () => { const b = $('generatedText'); window.open('https://wa.me/?text=' + encodeURIComponent(b.innerText || b.textContent), '_blank', 'noopener'); },
  'open-email': (el) => openEmailEditor(el.dataset.id),
  'close-email': () => closeModalEl('emailEditorModal', 'emailEditorBackdrop'),
  'generate-email': generateEmail,
  'copy-email': (el) => copyText($('emailText').textContent, el, 'Copiar e-mail'),
  'copy-artigo': (el) => {
    const it = ARTIGOS.find((c) => c.id === el.dataset.cat)?.itens[+el.dataset.i];
    if (it) copyText(`${it.artigo} — ${it.titulo}\n${it.texto}`, el);
  },
  'copy-quesitos': (el) => {
    const g = QUESITOS.find((q) => q.id === el.dataset.id)?.grupos[+el.dataset.g];
    if (g) copyText(`${g.nome}\n` + g.itens.map((t, i) => `${i + 1}. ${t}`).join('\n'), el);
  },
  'hist-open': (el) => reopenFromHistory(el.dataset.id),
  'hist-delete': (el) => deleteHistory(el.dataset.id),
  'custom-new': () => openCustomBuilder(),
  'custom-edit': (el) => openCustomBuilder(el.dataset.id),
  'close-custom': () => closeModalEl('customBuilderModal', 'customBackdrop'),
  'custom-save': saveCustomChecklist,
  'custom-delete': deleteCustomChecklist,
  'custom-add-section': () => { const s = collectCustomSections(); s.push({ name: '', items: [{ label: '' }] }); renderCustomSections(s); },
  'custom-del-section': (el) => { const s = collectCustomSections(); s.splice(+el.dataset.si, 1); renderCustomSections(s); },
  'custom-add-item': (el) => {
    const s = collectCustomSections(); s[+el.dataset.si].items.push({ label: '' }); renderCustomSections(s);
    const inputs = document.querySelectorAll(`#customSections .custom-section[data-si="${el.dataset.si}"] .custom-item-input`);
    inputs[inputs.length - 1]?.focus();
  },
  'custom-del-item': (el) => { const s = collectCustomSections(); s[+el.dataset.si].items.splice(+el.dataset.ii, 1); renderCustomSections(s); },
  'theme': (el) => {
    setThemePref(el.dataset.value);
    el.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
  },
  'clear-local': clearLocalData,
  'proc-verificar': (el) => verificarAgora(el),
  'proc-pausar': async (el) => {
    const p = S.proc.lista.find((x) => x.id === el.dataset.id); if (!p) return;
    try { await DB_Processos.atualizar(p.id, { ativo: !p.ativo }); await carregarProcessos(); showToast(p.ativo ? 'Monitoramento pausado' : 'Monitoramento retomado'); }
    catch (e) { showToast('Não foi possível alterar. Verifique a conexão.'); }
  },
  'proc-remover': async (el) => {
    const p = S.proc.lista.find((x) => x.id === el.dataset.id); if (!p) return;
    if (!confirm(`Parar de monitorar ${p.apelido || cnj.mascara(p.numero)}? Os alertas dele também serão apagados.`)) return;
    try { await DB_Processos.remover(p.id); await carregarProcessos(); showToast('Processo removido'); }
    catch (e) { showToast('Não foi possível remover. Verifique a conexão.'); }
  },
  'tg-conectar': (el) => conectarTelegram(el),
  'tg-testar': async (el) => {
    el.disabled = true;
    try { await DB_Processos.acao('telegram_testar'); showToast('Mensagem de teste enviada'); }
    catch (e) { showToast(e.message); }
    el.disabled = false;
  },
  'tg-desconectar': async () => {
    if (!confirm('Parar de receber os alertas no Telegram?')) return;
    try { await DB_Processos.acao('telegram_desvincular'); S.proc.telegram = null; desenharTelegram(); showToast('Telegram desconectado'); }
    catch (e) { showToast(e.message); }
  },
  'logout': logout,
};

function bindEvents() {
  document.addEventListener('click', (ev) => {
    const fav = ev.target.closest('[data-fav]');
    if (fav) { ev.preventDefault(); toggleFav(fav.dataset.fav); return; }
    const open = ev.target.closest('[data-open]');
    if (open) { ev.preventDefault(); openCatalogItem(open.dataset.open); return; }
    const pal = ev.target.closest('[data-pal]');
    if (pal) { runPalette(+pal.dataset.pal); return; }
    const r = ev.target.closest('[data-route]');
    if (r) { location.hash = '#' + r.dataset.route; return; }
    const a = ev.target.closest('[data-action]');
    if (a && ACTIONS[a.dataset.action]) { ACTIONS[a.dataset.action](a, ev); return; }
    const navLink = ev.target.closest('.sidebar a');
    if (navLink) closeSidebar();
  });

  document.addEventListener('change', (ev) => {
    const sel = ev.target.closest('select[data-other]');
    if (sel) $(sel.dataset.other)?.classList.toggle('hidden', sel.value !== '__outros__');
  });

  document.addEventListener('keydown', (ev) => {
    // atalhos de busca
    if ((ev.key === 'k' || ev.key === 'K') && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); openPalette(); return; }
    if (ev.key === '/' && !ev.target.closest('input, textarea, select, [contenteditable]') && $('palette').classList.contains('hidden')) {
      ev.preventDefault(); openPalette(); return;
    }
    // paleta
    if (!$('palette').classList.contains('hidden')) {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); movePalette(1); return; }
      if (ev.key === 'ArrowUp') { ev.preventDefault(); movePalette(-1); return; }
      if (ev.key === 'Enter' && ev.target.id === 'paletteInput') { ev.preventDefault(); runPalette(_palSel); return; }
    }
    // itens do checklist: espaço / enter
    if ((ev.key === ' ' || ev.key === 'Enter') && ev.target.matches?.('.cl-item[role="checkbox"]')) {
      ev.preventDefault(); toggleItem(ev.target.dataset.id); return;
    }
    // Enter no editor de e-mail gera o texto
    if (ev.key === 'Enter' && ev.target.matches?.('#emailEditorBody input')) { ev.preventDefault(); generateEmail(); return; }
    if (ev.key === 'Escape') {
      if (closePalette()) return;
      if (!$('pcdocModal').classList.contains('hidden')) { PCDoc.close(); return; }
      if (closeModalEl('templateModal', 'modalBackdrop')) return;
      if (closeModalEl('emailEditorModal', 'emailEditorBackdrop')) return;
      if (closeModalEl('customBuilderModal', 'customBackdrop')) return;
      if (!$('triageModal').classList.contains('hidden')) { cancelTriage(); return; }
      closeSidebar();
    }
  });

  $('paletteInput').addEventListener('input', drawPalette);
  window.addEventListener('hashchange', route);
  window.addEventListener('online', () => { setSync('busy'); syncDirty(); setTimeout(() => setSync('ok'), 1500); });
  window.addEventListener('offline', () => setSync('off'));
  window.addEventListener('pagehide', () => flushSync());
  document.querySelectorAll('.modal, .palette, .onboarding').forEach((m) => _modalObserver.observe(m, { attributes: true, attributeFilter: ['class'] }));
}

// ── MIGRAÇÃO DE DADOS LOCAIS ANTIGOS ──────────────────────────
function migrateLegacyStorage() {
  try {
    ['pc_session', 'pc_pending'].forEach((k) => localStorage.removeItem(k));
    if (store.get('migrated')) return;
    OCCURRENCES.forEach((o) => {
      const old = localStorage.getItem('pc_check_' + o.id);
      if (old && !store.get('check:' + o.id) && localStorage.getItem('pc_status_' + o.id) !== 'concluido') {
        store.set('check:' + o.id, JSON.parse(old));
        const ts = parseInt(localStorage.getItem('pc_ts_' + o.id) || '0', 10);
        if (ts) store.set('ts:' + o.id, ts);
      }
      ['pc_check_', 'pc_ts_', 'pc_status_'].forEach((p) => localStorage.removeItem(p + o.id));
    });
    store.set('migrated', true);
  } catch (e) {}
}

function hideSplash() {
  const el = $('appSplash');
  if (!el) return;
  el.classList.add('splash-fade');
  setTimeout(() => el.remove(), 300);
}

// ── INICIALIZAÇÃO ─────────────────────────────────────────────
async function boot() {
  hydrateIcons();
  let user = null;
  try { user = await Auth.user(); } catch (e) { user = null; }
  if (!user) { location.replace('index.html'); return; }
  if (!Auth.acessoPermitido(user)) { await Auth.signOut(); location.replace('index.html'); return; }
  // validou o código mas ainda não criou a senha: volta para a tela de criação
  if (!user.senhaDefinida) { location.replace('index.html'); return; }
  S.user = user;

  migrateLegacyStorage();
  S.profile = store.get('profile');
  setSync(navigator.onLine ? 'busy' : 'off');

  bindEvents();
  patchPCDoc();
  renderSidebar();
  renderUser();

  const [profileRes] = await Promise.allSettled([DB_Perfil.obter(), loadCustomOccurrences()]);
  if (profileRes.status === 'fulfilled') {
    S.profile = profileRes.value;
    if (S.profile) store.set('profile', S.profile); else store.del('profile');
    setSync('ok');
  } else {
    setSync('off');
  }
  renderUser();
  route();
  hideSplash();
  syncDirty();

  if (!perfilCompleto(S.profile) && profileRes.status === 'fulfilled') showOnboarding();

  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') location.replace('index.html');
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

document.addEventListener('DOMContentLoaded', boot);
