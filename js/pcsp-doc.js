/* ============================================================
   PLANTÃO CHECK — Motor de Documentos PCSP
   pcsp-doc.js

   Este módulo é a base reutilizável para todos os documentos
   gerados na plataforma. Para criar um novo documento:

   1. Defina um objeto PCSP_DOCS.meuDocumento (veja exemplo abaixo)
   2. Chame PCDoc.open('meuDocumento') para abrir o modal
   3. O motor cuida do cabeçalho, rodapé, seleção de unidade,
      formatação de data, impressão e cópia

   Exemplo de definição de documento:
   ─────────────────────────────────────────────────────────────
   PCSP_DOCS.minhaAutorizacao = {
     id: 'minhaAutorizacao',
     titulo: 'Minha Autorização',
     icone: '📄',
     campos: [
       { id: 'nome', label: 'Nome completo', placeholder: 'Ex: FULANO DE TAL' },
       { id: 'rg',   label: 'RG',            placeholder: 'Ex: 12.345.678-9' },
     ],
     gerar: (campos, unidade) => `
       <p>Eu, <strong>${campos.nome}</strong>, RG <strong>${campos.rg}</strong>...</p>
     `,
   };
   ─────────────────────────────────────────────────────────────

   A função gerar() recebe:
   - campos: objeto { id: valor } com os campos preenchidos
   - unidade: objeto com dept, div, nome, end, bairro, mun, cep, tel
   ============================================================ */

// ── CATÁLOGO DE DOCUMENTOS ────────────────────────────────────
// Cada documento registrado aqui fica disponível via PCDoc.open()
const PCSP_DOCS = {};

// ── ESTADO INTERNO ────────────────────────────────────────────
const PCDoc = (() => {

  let _currentDoc  = null;
  let _unitsFull   = null;   // lazy-loaded from PCSP_UNITS
  let _deptList    = [];
  let _unitList    = [];

  // ── HELPERS ────────────────────────────────────────────────

  function _dataExtenso() {
    const meses = ['janeiro','fevereiro','março','abril','maio','junho',
                   'julho','agosto','setembro','outubro','novembro','dezembro'];
    const d = new Date();
    return `${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()}`;
  }

  function _fmtEndereco(u) {
    const parts = [u.end, u.bairro, `${u.mun}/SP`];
    let linha = parts.filter(Boolean).join(', ');
    if (u.cep)  linha += `, CEP ${u.cep}`;
    if (u.tel)  linha += ` — Tel. ${u.tel}`;
    return linha;
  }

  function _loadUnits() {
    if (_unitsFull) return;
    _unitsFull = (typeof PCSP_UNITS !== 'undefined') ? PCSP_UNITS : [];
    const seen = new Set();
    _deptList = [];
    _unitsFull.forEach(u => {
      if (!seen.has(u.dept_raw)) {
        seen.add(u.dept_raw);
        _deptList.push({ raw: u.dept_raw, label: u.dept });
      }
    });
    _deptList.sort((a, b) => a.raw.localeCompare(b.raw, 'pt-BR'));
    PCDoc._deptListRef = _deptList;
  }

  // ── CABEÇALHO HTML (reutilizável em qualquer documento) ────
  function _headerHtml(u) {
    return `
      <div style="display:flex;align-items:center;gap:1.1rem;
                  padding-bottom:.85rem;border-bottom:2px solid #000;
                  margin-bottom:1.4rem;font-family:Arial,Helvetica,sans-serif">
        <img src="https://upload.wikimedia.org/wikipedia/commons/a/ad/Bras%C3%A3o_Nacional_PCSP.png"
             style="width:108px;height:108px;object-fit:contain;flex-shrink:0"
             alt="Brasão PCSP" />
        <div style="font-size:13px;line-height:1.7;color:#000">
          <div style="font-weight:normal">Secretaria da Segurança Pública</div>
          <div style="font-weight:bold;text-transform:uppercase">Polícia Civil do Estado de São Paulo</div>
          <div style="font-weight:normal">${_esc(u.dept)}</div>
          ${u.div ? `<div style="font-weight:normal">${_esc(u.div)}</div>` : ''}
          <div style="font-weight:normal">${_esc(u.nome)}</div>
        </div>
      </div>`;
  }

  // ── RODAPÉ HTML ────────────────────────────────────────────
  function _footerHtml(u) {
    return `
      <div style="margin-top:2.5rem;padding-top:.7rem;
                  border-top:1px solid #888;font-size:10px;
                  text-align:center;font-family:Arial,Helvetica,sans-serif;color:#000;
                  page-break-inside:avoid;break-inside:avoid">
        <div style="font-weight:bold">${_esc(u.nome)}</div>
        <div>${_esc(_fmtEndereco(u))}</div>
      </div>`;
  }

  // ── DOCUMENTO COMPLETO HTML (para impressão) ───────────────
  function _docHtml(u, titulo, corpoHtml) {
    return `
      <div style="font-family:'Times New Roman',Georgia,serif;color:#000;
                  font-size:12pt;line-height:1.85;max-width:680px;
                  margin:0 auto;padding:.75rem .75rem">
        ${_headerHtml(u)}
        <div style="font-family:Arial,Helvetica,sans-serif;text-align:center;
                    font-weight:bold;font-size:13pt;margin-bottom:1.4rem;
                    text-transform:uppercase;letter-spacing:.04em;color:#000">
          ${_esc(titulo)}
        </div>
        ${corpoHtml}
        ${_footerHtml(u)}
      </div>`;
  }

  function _esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  // ── MODAL: renderiza seleção + campos ─────────────────────
  function _renderModal(doc) {
    // Ensure footer button is visible for standard docs
    var footer = document.querySelector('#pcdocModal .modal-footer');
    if (footer) { var btn = footer.querySelector('button.btn-primary'); if (btn) btn.style.display = ''; }
    _loadUnits();
    const el = document.getElementById('pcdocModalBody');
    if (!el) return;

    const deptOpts = _deptList.map(d =>
      `<option value="${_esc(d.raw)}">${_esc(d.label)}</option>`
    ).join('');

    const camposHtml = (doc.campos || []).map(c => {
      if (c.type === 'date') {
        return `
          <div class="modal-form-group">
            <label>${_esc(c.label)}</label>
            <input type="date" id="pcdoc_${c.id}" />
          </div>`;
      }
      if (c.type === 'toggle') {
        const subHtml = (c.subfields || []).map(sf => {
          if (sf.type === 'select') {
            const opts = (sf.options || []).map(o =>
              `<option value="${_esc(o.value)}">${_esc(o.label)}</option>`
            ).join('');
            return `
              <div class="modal-form-group" style="margin-top:.5rem">
                <label>${_esc(sf.label)}</label>
                <select id="pcdoc_${sf.id}"><option value="">Selecione...</option>${opts}</select>
              </div>`;
          }
          return `
            <div class="modal-form-group" style="margin-top:.5rem">
              <label>${_esc(sf.label)}</label>
              <input type="text" id="pcdoc_${sf.id}" placeholder="${_esc(sf.placeholder || '')}" autocomplete="off" />
            </div>`;
        }).join('');
        return `
          <div class="modal-form-group">
            <label class="pcdoc-toggle-label">
              <input type="checkbox" id="pcdoc_${c.id}"
                     onchange="document.getElementById('pcdoc_sub_${c.id}').style.display=this.checked?'block':'none'" />
              <span>${_esc(c.label)}</span>
            </label>
            <div id="pcdoc_sub_${c.id}" style="display:none;margin-top:.4rem;
                 padding:.75rem;background:var(--bg-surface);border:1px solid var(--border);
                 border-radius:var(--radius)">
              ${subHtml}
            </div>
          </div>`;
      }
      if (c.type === 'address') {
        return `
          <div class="modal-form-group pcdoc-address-group">
            <label>${_esc(c.label)}</label>
            <div class="pcdoc-cep-row">
              <input type="text" id="pcdoc_cep_${c.id}"
                     placeholder="CEP (somente n\u00fameros)" maxlength="9"
                     oninput="PCDoc._onCepInput(this,'${c.id}')"
                     autocomplete="off" style="width:140px;flex-shrink:0" />
              <span class="pcdoc-cep-status" id="pcdoc_cep_status_${c.id}"></span>
            </div>
            <div class="pcdoc-addr-fields">
              <input type="text" id="pcdoc_logradouro_${c.id}" placeholder="Logradouro" autocomplete="off" />
              <div class="pcdoc-addr-row2">
                <input type="text" id="pcdoc_numero_${c.id}" placeholder="N\u00famero" autocomplete="off" style="width:90px;flex-shrink:0" />
                <input type="text" id="pcdoc_complemento_${c.id}" placeholder="Complemento (opcional)" autocomplete="off" />
              </div>
              <div class="pcdoc-addr-row2">
                <input type="text" id="pcdoc_bairro_${c.id}" placeholder="Bairro" autocomplete="off" />
                <input type="text" id="pcdoc_cidade_${c.id}" placeholder="Cidade/UF" autocomplete="off" style="width:130px;flex-shrink:0" />
              </div>
              <input type="hidden" id="pcdoc_${c.id}" />
            </div>
          </div>`;
      }
      if (c.type === 'toggle') {
        // Checkbox that shows/hides a group of sub-fields
        const subHtml = (c.subfields || []).map(sf => {
          if (sf.type === 'select') {
            const opts = (sf.options || []).map(o =>
              `<option value="${_esc(o.value)}">${_esc(o.label)}</option>`
            ).join('');
            return `
              <div class="modal-form-group" style="margin-top:.5rem">
                <label>${_esc(sf.label)}</label>
                <select id="pcdoc_${sf.id}"><option value="">Selecione...</option>${opts}</select>
              </div>`;
          }
          return `
            <div class="modal-form-group" style="margin-top:.5rem">
              <label>${_esc(sf.label)}</label>
              <input type="text" id="pcdoc_${sf.id}" placeholder="${_esc(sf.placeholder || '')}" autocomplete="off" />
            </div>`;
        }).join('');
        return `
          <div class="modal-form-group">
            <label class="pcdoc-toggle-label">
              <input type="checkbox" id="pcdoc_${c.id}"
                     onchange="document.getElementById('pcdoc_sub_${c.id}').style.display=this.checked?'block':'none'" />
              <span>${_esc(c.label)}</span>
            </label>
            <div id="pcdoc_sub_${c.id}" style="display:none;margin-top:.4rem;
                 padding:.75rem;background:var(--bg-surface);border:1px solid var(--border);
                 border-radius:var(--radius)">
              ${subHtml}
            </div>
          </div>`;
      }
      if (c.type === 'textarea') {
        return `
          <div class="modal-form-group">
            <label>${_esc(c.label)}</label>
            <textarea id="pcdoc_${c.id}" rows="4" placeholder="${_esc(c.placeholder || '')}"></textarea>
          </div>`;
      }
      if (c.type === 'select') {
        const opts = (c.options || []).map(o =>
          `<option value="${_esc(o.value)}">${_esc(o.label)}</option>`
        ).join('');
        return `
          <div class="modal-form-group">
            <label>${_esc(c.label)}</label>
            <select id="pcdoc_${c.id}">
              <option value="">Selecione...</option>
              ${opts}
            </select>
          </div>`;
      }
      return `
        <div class="modal-form-group">
          <label>${_esc(c.label)}</label>
          <input type="text" id="pcdoc_${c.id}" placeholder="${_esc(c.placeholder || '')}" autocomplete="off" />
        </div>`;
    }).join('');

    el.innerHTML = `
      <div class="modal-form-group">
        <label>Departamento</label>
        <select id="pcdocDept" onchange="PCDoc._onDeptChange()">
          <option value="">Selecione o departamento...</option>
          ${deptOpts}
        </select>
      </div>
      <div class="modal-form-group">
        <label>Unidade</label>
        <select id="pcdocUnit" disabled>
          <option value="">Selecione o departamento primeiro</option>
        </select>
      </div>
      ${camposHtml}
      <div id="pcdocOutput" class="hidden">
        <div class="email-output-label" style="margin-top:.75rem">Documento gerado:</div>
        <div id="pcdocPreview"
             style="background:var(--bg-input);border:1px solid var(--border);
                    border-radius:var(--radius);padding:.9rem;font-size:.8rem;
                    line-height:1.7"></div>
        <div class="email-aviso" style="margin-top:.6rem">
          Imprima em duas vias: uma para o interessado e outra para o procedimento.
        </div>
        <div class="copy-bar" style="margin-top:.6rem">
          <button type="button" class="btn-copy" id="pcdocBtnCopy" onclick="PCDoc._copy()">Copiar texto</button>
          <button type="button" class="btn-primary" onclick="PCDoc._print()">Imprimir / PDF</button>
        </div>
      </div>`;

    // Pre-fill date fields
    const today = new Date().toISOString().split('T')[0];
    el.querySelectorAll('input[type="date"]').forEach(i => { if (!i.value) i.value = today; });
  }

  // ── SELECT: ao mudar departamento ─────────────────────────
  function _onDeptChange() {
    const deptRaw = document.getElementById('pcdocDept')?.value;
    const unitSel = document.getElementById('pcdocUnit');
    if (!unitSel) return;
    document.getElementById('pcdocOutput')?.classList.add('hidden');

    if (!deptRaw) {
      unitSel.innerHTML = '<option value="">Selecione o departamento primeiro</option>';
      unitSel.disabled = true;
      return;
    }

    _unitList = _unitsFull.filter(u => u.dept_raw === deptRaw);
    PCDoc._unitListRef = _unitList;
    PCDoc._deptListRef = _deptList;
    PCDoc._deptListRef = _deptList;
    _unitList.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    unitSel.innerHTML = '<option value="">Selecione a unidade...</option>' +
      _unitList.map((u, i) =>
        `<option value="${i}">${_esc(u.nome)}${u.mun && u.mun !== u.nome ? ` — ${u.mun}` : ''}</option>`
      ).join('');
    unitSel.disabled = false;
  }

  // ── GERAR documento ───────────────────────────────────────
  function _gerar() {
    const doc = _currentDoc;
    if (!doc) return;

    const unitIdx = document.getElementById('pcdocUnit')?.value;
    if (unitIdx === '' || unitIdx === undefined || unitIdx === null) {
      if (typeof showToast === 'function') showToast('Selecione uma unidade');
      return;
    }

    const u = _unitList[parseInt(unitIdx)];
    if (!u) return;

    // ── Collect field values ──────────────────────────────
    const campos = {};
    (doc.campos || []).forEach(campo => {
      if (campo.type === 'toggle') {
        const checked = document.getElementById('pcdoc_' + campo.id)?.checked || false;
        campos[campo.id] = checked;
        (campo.subfields || []).forEach(sf => {
          campos[sf.id] = checked
            ? (document.getElementById('pcdoc_' + sf.id)?.value?.trim() || '')
            : '';
        });
        return;
      }
      if (campo.type === 'address') {
        const log  = document.getElementById('pcdoc_logradouro_' + campo.id)?.value?.trim() || '';
        const num  = document.getElementById('pcdoc_numero_'    + campo.id)?.value?.trim() || '';
        const comp = document.getElementById('pcdoc_complemento_'+ campo.id)?.value?.trim() || '';
        const bai  = document.getElementById('pcdoc_bairro_'    + campo.id)?.value?.trim() || '';
        const cid  = document.getElementById('pcdoc_cidade_'    + campo.id)?.value?.trim() || '';
        const cep  = document.getElementById('pcdoc_cep_'       + campo.id)?.value?.trim() || '';
        const street = [log, num, comp].filter(Boolean).join(', ');
        const city   = [bai, cid].filter(Boolean).join(', ');
        const cepStr = cep ? ', CEP ' + cep.replace(/\D/g,'').replace(/(\d{5})(\d{3})/,'$1-$2') : '';
        campos[campo.id] = [street, city].filter(Boolean).join(', ') + cepStr;
        return;
      }
      campos[campo.id] = document.getElementById('pcdoc_' + campo.id)?.value?.trim() || '';
    });

    // ── Validate required fields ──────────────────────────
    const missingLabels = [];
    (doc.campos || []).forEach(campo => {
      if (campo.required === false) return;
      if (campo.type === 'toggle') return; // optional by nature
      if (campo.type === 'address') {
        const log = document.getElementById('pcdoc_logradouro_' + campo.id)?.value?.trim() || '';
        const num = document.getElementById('pcdoc_numero_'     + campo.id)?.value?.trim() || '';
        if (!log || !num) missingLabels.push(campo.label);
        return;
      }
      if (!campos[campo.id]) missingLabels.push(campo.label);
    });
    if (missingLabels.length) {
      if (typeof showToast === 'function') showToast('Preencha: ' + missingLabels.join(', '));
      return;
    }

    // Texto digitado pelo usuário é escapado antes de entrar no HTML do documento
    const camposSeguros = {};
    Object.keys(campos).forEach(k => {
      camposSeguros[k] = typeof campos[k] === 'string' ? _esc(campos[k]).replace(/"/g, '&quot;') : campos[k];
    });

    // Generate body HTML
    const corpoHtml = doc.gerar(camposSeguros, u, { dataExtenso: _dataExtenso(), unidade: u });

    // Full doc HTML for print
    const fullHtml = _docHtml(u, doc.titulo, corpoHtml);

    // Store for print/copy
    PCDoc._lastHtml   = fullHtml;
    PCDoc._lastUnit   = u;
    PCDoc._lastCampos = campos;
    PCDoc._lastDoc    = doc;

    // Show preview — force white background regardless of theme
    const preview = document.getElementById('pcdocPreview');
    if (preview) {
      preview.innerHTML = fullHtml;
      preview.style.background = '#fff';
      preview.style.borderRadius = '6px';
      preview.style.padding = '.75rem';
    }

    const output = document.getElementById('pcdocOutput');
    if (output) {
      output.classList.remove('hidden');
      output.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const btn = document.getElementById('pcdocBtnCopy');
    if (btn) { btn.textContent = 'Copiar texto'; btn.className = 'btn-copy'; }
  }

  // ── IMPRIMIR ──────────────────────────────────────────────
  function _print() {
    if (!PCDoc._lastHtml) return;
    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head>
      <meta charset="UTF-8"/>
      <title>${PCDoc._lastDoc?.titulo || 'Documento'}</title>
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{font-family:'Times New Roman',Georgia,serif;font-size:12pt;
             color:#000;background:#fff;padding:0;margin:0}
        strong{font-weight:bold}
        @page{margin:1.2cm 1.5cm;size:A4}
        @media print{body{margin:0}}
      </style>
    </head><body>${PCDoc._lastHtml}</body>
    <script>window.onload=()=>{window.print();window.onafterprint=()=>window.close();}<\/script>
    </html>`);
    win.document.close();
  }

  // ── COPIAR texto plano ────────────────────────────────────
  function _copy() {
    if (!PCDoc._lastHtml) return;
    // Strip HTML tags for plain text copy
    const tmp = document.createElement('div');
    tmp.innerHTML = PCDoc._lastHtml;
    const text = tmp.innerText || tmp.textContent || '';
    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById('pcdocBtnCopy');
      if (btn) {
        btn.textContent = 'Copiado';
        btn.className = 'btn-copy copied';
        setTimeout(() => { btn.textContent = 'Copiar texto'; btn.className = 'btn-copy'; }, 2500);
      }
    });
  }

  // ── CEP LOOKUP (ViaCEP) ──────────────────────────────────
  function _onCepInput(input, fieldId) {
    // Format as 00000-000 while typing
    let v = input.value.replace(/\D/g, '').slice(0, 8);
    if (v.length > 5) v = v.slice(0,5) + '-' + v.slice(5);
    input.value = v;

    const digits = v.replace(/\D/g,'');
    if (digits.length < 8) return;

    const status = document.getElementById(`pcdoc_cep_status_${fieldId}`);
    if (status) { status.textContent = '⏳'; status.className = 'pcdoc-cep-status loading'; }

    fetch(`https://viacep.com.br/ws/${digits}/json/`)
      .then(r => r.json())
      .then(data => {
        if (data.erro) {
          if (status) { status.textContent = 'CEP não encontrado'; status.className = 'pcdoc-cep-status error'; }
          return;
        }
        // Fill sub-fields — user can still edit
        const set = (id, val) => {
          const el = document.getElementById(`pcdoc_${id}_${fieldId}`);
          if (el && val) el.value = val;
        };
        set('logradouro', data.logradouro);
        set('bairro',     data.bairro);
        set('cidade',     data.localidade ? `${data.localidade}/SP` : '');

        if (status) { status.textContent = '✓'; status.className = 'pcdoc-cep-status ok'; }

        // Auto-focus número after fill
        document.getElementById(`pcdoc_numero_${fieldId}`)?.focus();
      })
      .catch(() => {
        if (status) { status.textContent = 'Erro ao buscar CEP'; status.className = 'pcdoc-cep-status error'; }
      });
  }


  // ── MODAL CUSTOMIZADO (alteração de plantão) ─────────────
  function _renderModalCustom(doc) {
    if (doc.id === 'fonar') {
      PCDoc._fonarStep = 1;
      PCDoc._fonarModo = null;
      PCDoc._fonarRenderStep1();
      return;
    }
    _loadUnits();
    const el = document.getElementById('pcdocModalBody');
    if (!el) return;
    PCDoc._trocas = [];

    const deptOpts = _deptList.map(d =>
      `<option value="${_esc(d.raw)}">${_esc(d.label)}</option>`
    ).join('');

    el.innerHTML = `
      <div class="modal-form-group">
        <label>Departamento</label>
        <select id="pcdocDept" onchange="PCDoc._onDeptChange()">
          <option value="">Selecione o departamento...</option>
          ${deptOpts}
        </select>
      </div>
      <div class="modal-form-group">
        <label>Unidade policial</label>
        <select id="pcdocUnit" disabled>
          <option value="">Selecione o departamento primeiro</option>
        </select>
      </div>
      <div class="modal-form-group">
        <label>Delegado(a) titular</label>
        <input type="text" id="alteracaoDelegado" placeholder="Nome completo do delegado titular" autocomplete="off" />
      </div>

      <div style="border-top:1px solid var(--border);margin:1rem 0 .75rem;padding-top:.75rem">
        <div style="font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--text-muted);font-family:var(--font-display);margin-bottom:.75rem">Adicionar troca</div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:.5rem">
          <div class="modal-form-group" style="margin:0">
            <label>Data</label>
            <input type="date" id="alteracaoData" />
          </div>
          <div class="modal-form-group" style="margin:0">
            <label>Turno</label>
            <select id="alteracaoTurno">
              <option value="diurno">Diurno</option>
              <option value="noturno">Noturno</option>
            </select>
          </div>
        </div>

        <div class="modal-form-group" style="margin-bottom:.75rem;display:flex;gap:1.5rem">
          <label class="pcdoc-toggle-label" style="font-size:.78rem;font-weight:600;color:var(--text-secondary)">
            <input type="checkbox" id="alteracaoFeriado" />
            <span>Feriado</span>
          </label>
          <label class="pcdoc-toggle-label" style="font-size:.78rem;font-weight:600;color:var(--text-secondary)">
            <input type="checkbox" id="alteracaoSobreaviso" />
            <span><em>Sobreaviso</em></span>
          </label>
        </div>

        <div style="font-size:.72rem;color:var(--text-muted);margin-bottom:.3rem;font-family:var(--font-display);font-weight:600;text-transform:uppercase;letter-spacing:.06em">Quem entra</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:.65rem">
          <div class="modal-form-group" style="margin:0">
            <label>Carreira</label>
            <select id="alteracaoCarreiraEntra">
              <option value="">Selecione...</option>
              <option value="Agente Policial">Agente Policial</option>
              <option value="Delegado de Polícia">Delegado de Polícia</option>
              <option value="Escrivão de Polícia">Escrivão de Polícia</option>
              <option value="Investigador de Polícia">Investigador de Polícia</option>
            </select>
          </div>
          <div class="modal-form-group" style="margin:0">
            <label>Nome</label>
            <input type="text" id="alteracaoNomeEntra" placeholder="Nome completo" autocomplete="off" />
          </div>
        </div>

        <div style="font-size:.72rem;color:var(--text-muted);margin-bottom:.3rem;font-family:var(--font-display);font-weight:600;text-transform:uppercase;letter-spacing:.06em">Quem sai</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:.75rem">
          <div class="modal-form-group" style="margin:0">
            <label>Carreira</label>
            <select id="alteracaoCarreiraSai">
              <option value="">Selecione...</option>
              <option value="Agente Policial">Agente Policial</option>
              <option value="Delegado de Polícia">Delegado de Polícia</option>
              <option value="Escrivão de Polícia">Escrivão de Polícia</option>
              <option value="Investigador de Polícia">Investigador de Polícia</option>
            </select>
          </div>
          <div class="modal-form-group" style="margin:0">
            <label>Nome</label>
            <input type="text" id="alteracaoNomeSai" placeholder="Nome completo" autocomplete="off" />
          </div>
        </div>

        <button class="btn-secondary" onclick="PCDoc._addTroca()" style="width:100%">+ Adicionar troca</button>
      </div>

      <div id="alteracaoTrocasList" style="margin-top:.5rem"></div>

      <div id="pcdocOutput" class="hidden">
        <div class="email-output-label" style="margin-top:.75rem">Documento gerado:</div>
        <div id="pcdocPreview"
             style="background:var(--bg-input);border:1px solid var(--border);
                    border-radius:var(--radius);padding:.9rem;font-size:.8rem;
                    line-height:1.7"></div>
        <div style="display:flex;gap:.5rem;margin-top:.6rem">
          <button class="btn-primary" onclick="PCDoc._print()" style="flex:1;margin:0">Imprimir / PDF</button>
        </div>
      </div>`;

    PCDoc._renderTrocas();
  }

  // ── API PÚBLICA ───────────────────────────────────────────
  return {
    // Abre o modal para um documento registrado
    open(docId) {
      const doc = PCSP_DOCS[docId];
      if (!doc) { console.error(`[PCDoc] Documento '${docId}' não registrado`); return; }
      _currentDoc = doc;
      document.getElementById('pcdocModalTitle')?.replaceChildren();
      const title = document.getElementById('pcdocModalTitle');
      if (title) title.textContent = doc.titulo;
      const sub = document.getElementById('pcdocModalSub');
      if (sub) sub.textContent = doc.subtitulo || '';
      if (doc.id === 'fonar' || doc.customModal) { _renderModalCustom(doc); } else { _renderModal(doc); }
      document.getElementById('pcdocBackdrop')?.classList.remove('hidden');
      document.getElementById('pcdocModal')?.classList.remove('hidden');
      if (typeof toggleSidebar === 'function' && window.innerWidth <= 768) toggleSidebar();
    },

    close() {
      document.getElementById('pcdocBackdrop')?.classList.add('hidden');
      document.getElementById('pcdocModal')?.classList.add('hidden');
      // Always restore footer button visibility when closing
      var footer = document.querySelector('#pcdocModal .modal-footer');
      if (footer) { var btn = footer.querySelector('button.btn-primary'); if (btn) btn.style.display = ''; }
      _currentDoc = null;
    },

    gerar: function() {
      if (_currentDoc && _currentDoc.id === 'fonar') {
        PCDoc._gerarFonarFinal();
      } else if (_currentDoc && _currentDoc.customModal) {
        PCDoc._gerarAlteracao();
      } else {
        _gerar();
      }
    },

    // Helpers expostos para uso nos templates de documentos
    helpers: { dataExtenso: _dataExtenso, fmtEndereco: _fmtEndereco },

    // Internos (expostos para uso via onclick inline)
    _onDeptChange,
    _onCepInput: _onCepInput,
    _copy,
    _print,
    _docHtml,
    _loadUnits,
    getDeptList: function() { _loadUnits(); return _deptList; },
    _lastHtml: null,
    _lastUnit: null,
    _lastCampos: null,
    _lastDoc: null,
  };

})();

// Escapa texto digitado antes de inseri-lo no HTML dos documentos
PCDoc._escTxt = function(v) {
  return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
};

// ── REGISTRO DE DOCUMENTOS ────────────────────────────────────

// ── 1. AUTORIZAÇÃO PARA COLETA DE SANGUE ──────────────────────
PCSP_DOCS.autorizacaoSangue = {
  id: 'autorizacaoSangue',
  icone: '🩸',
  titulo: 'Autorização para Coleta de Sangue',
  subtitulo: 'Resolução CONTRAN nº 432/2013',
  campos: [
    { id: 'nome',   label: 'Nome completo do examinado', placeholder: 'Ex: FULANO DE TAL' },
    { id: 'rg',     label: 'RG',                         placeholder: 'Ex: 12.345.678-9' },
  ],
  gerar(campos, u, ctx) {
    const meses = ['janeiro','fevereiro','março','abril','maio','junho',
                   'julho','agosto','setembro','outubro','novembro','dezembro'];
    const hoje  = new Date();
    const data  = `${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}`;

    return `
      <p style="text-align:justify;margin-bottom:1.2rem">
        Eu, <strong>${campos.nome}</strong>, RG <strong>${campos.rg}</strong>, AUTORIZO, nos termos da
        Resolução Contran nº 432/2013, a coleta de amostra de sangue para fins de dosagem
        alcoólica e/ou identificação de substâncias psicoativas.
      </p>
      <p style="text-align:justify;margin-bottom:2rem">
        Declaro que fui informado(a) de que a recusa em submeter-se ao exame acarreta a
        penalidade prevista no art. 306, § 2º do CTB; que os resultados poderão ser utilizados
        como prova em processo administrativo e judicial; que a coleta será realizada por
        profissional habilitado em unidade de saúde; e que a amostra coletada será enviada ao Instituto
        Médico Legal (IML) para análise.
      </p>
      <p style="text-align:center;margin-bottom:3rem">
        ${u.mun}, ${data}
      </p>
      <div style="text-align:center;margin-top:3rem">
        <div style="border-top:1px solid #000;width:55%;margin:0 auto .4rem"></div>
        <div>Assinatura do examinado(a)</div>
        <div><strong>${campos.nome} — RG ${campos.rg}</strong></div>
      </div>`;
  },
};

// ── 2. AUTORIZAÇÃO PARA EXTRAÇÃO DE DADOS DE CELULAR ──────────
PCSP_DOCS.autorizacaoCelular = {
  id: 'autorizacaoCelular',
  icone: '📱',
  titulo: 'Autorização para Extração de Dados de Telefone Celular',
  subtitulo: 'Manifestação livre e voluntária — art. 5º X e XII CF/88',
  campos: [
    { id: 'nome',      label: 'Nome completo do declarante',    placeholder: 'Ex: FULANO DE TAL' },
    { id: 'rg',        label: 'RG',                             placeholder: 'Ex: 12.345.678-9' },
    { id: 'endereco',  label: 'Endereço completo',             type: 'address' },
    { id: 'qualidade', label: 'Qualidade do declarante', type: 'select', options: [
      { value: 'indiciado(a)',  label: 'Indiciado(a)'  },
      { value: 'investigado(a)', label: 'Investigado(a)' },
      { value: 'parte',         label: 'Parte'          },
    ]},
    { id: 'numBO',     label: 'Número do BO',                   placeholder: 'Ex: AV0100-1/2026' },
    { id: 'marca',     label: 'Marca e modelo do aparelho',     placeholder: 'Ex: Samsung Galaxy A54' },
    { id: 'imei',      label: 'IMEI',                           placeholder: 'Ex: 000000000000000' },
  ],
  gerar(campos, u, ctx) {
    const meses = ['janeiro','fevereiro','março','abril','maio','junho',
                   'julho','agosto','setembro','outubro','novembro','dezembro'];
    const hoje  = new Date();
    const data  = `${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}`;

    return `
      <p style="text-align:justify;margin-bottom:1rem">
        Eu, <strong>${campos.nome}</strong>, RG <strong>${campos.rg}</strong>,
        residente e domiciliado(a) à <strong>${campos.endereco}</strong>, na condição de
        na condição de <strong>${campos.qualidade}</strong> nos autos do BO nº <strong>${campos.numBO}</strong>,
        DECLARO, de forma livre, expressa, voluntária e consciente, que:
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        Estou ciente de meus direitos e garantias constitucionais, especialmente os previstos
        no art. 5º, incisos X e XII, da Constituição Federal de 1988, inclusive quanto à
        inviolabilidade da intimidade, da vida privada e do sigilo de dados.
      </p>

      <p style="text-align:justify;margin-bottom:.6rem">
        <strong>AUTORIZO</strong>, de maneira plena e irrestrita, a extração, espelhamento,
        cópia, análise e preservação de todos os dados constantes no aparelho telefônico de
        minha propriedade/posse, <strong>${campos.marca}</strong>, IMEI nº
        <strong>${campos.imei}</strong>, incluindo:
      </p>

      <div style="margin:0 0 1rem 1.5rem">
        <p style="margin-bottom:.3rem">a) dados armazenados localmente no dispositivo;</p>
        <p style="margin-bottom:.3rem">b) registros de chamadas efetuadas, recebidas e não atendidas;</p>
        <p style="margin-bottom:.3rem">c) mensagens SMS e MMS;</p>
        <p style="margin-bottom:.3rem">d) conteúdos de aplicativos de mensagens e redes sociais (WhatsApp, Telegram, Instagram, Facebook e outros eventualmente instalados);</p>
        <p style="margin-bottom:.3rem">e) arquivos de mídia (fotos, vídeos, áudios);</p>
        <p style="margin-bottom:.3rem">f) contatos, agenda, anotações e documentos;</p>
        <p style="margin-bottom:.3rem">g) histórico de navegação na internet;</p>
        <p style="margin-bottom:.3rem">h) metadados associados a todos os conteúdos existentes no dispositivo.</p>
      </div>

      <p style="text-align:justify;margin-bottom:1rem">
        <strong>AUTORIZO</strong> igualmente o acesso e a extração de dados vinculados às
        contas associadas ao referido aparelho, inclusive aqueles armazenados em serviços
        de armazenamento em nuvem (<em>cloud</em>), tais como Google Drive, iCloud, OneDrive
        ou similares, bem como backups automáticos vinculados ao dispositivo.
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        Estou ciente de que a presente autorização implica renúncia ao sigilo dos dados
        contidos no aparelho e nas contas a ele vinculadas, <strong>exclusivamente para
        fins de investigação criminal</strong>.
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        Declaro que a presente autorização é concedida sem qualquer coação, ameaça ou
        promessa de vantagem, sendo manifestação livre da minha vontade. Por ser a
        expressão da verdade, firmo o presente.
      </p>

      <p style="text-align:center;margin:2rem 0">
        ${u.mun}, ${data}
      </p>

      <div style="text-align:center;margin-top:3rem">
        <div style="border-top:1px solid #000;width:55%;margin:0 auto .4rem"></div>
        <div>Assinatura do(a) declarante</div>
        <div><strong>${campos.nome} — RG ${campos.rg}</strong></div>
      </div>`;
  },
};

// ── 3. AUTORIZAÇÃO DE ENTRADA EM RESIDÊNCIA ───────────────────
PCSP_DOCS.autorizacaoEntrada = {
  id: 'autorizacaoEntrada',
  icone: '🏠',
  titulo: 'Autorização de Entrada em Residência',
  subtitulo: 'Consentimento voluntário — art. 5º XI CF/88 + HC 598.051/STJ',
  campos: [
    { id: 'nome',       label: 'Nome completo do declarante',       placeholder: 'Ex: FULANO DE TAL' },
    { id: 'rg',         label: 'RG',                                placeholder: 'Ex: 12.345.678-9' },
    { id: 'qualidade',  label: 'Qualidade (morador / responsável)',  placeholder: 'Ex: morador(a) / proprietário(a)' },
    { id: 'endereco',   label: 'Endereço do imóvel',                type: 'address' },
    { id: 'numBO',      label: 'Número do BO (se houver)',           placeholder: 'Ex: AV0100-1/2026', required: false },
    { id: 'inclui_policial', label: 'Incluir qualificação do policial responsável', type: 'toggle',
      subfields: [
        { id: 'pol_nome',    label: 'Nome do policial',  placeholder: 'Ex: João da Silva' },
        { id: 'pol_carreira', label: 'Carreira', type: 'select', options: [
          { value: 'Agente de Telecomunicações Policial', label: 'Agente de Telecomunicações Policial' },
          { value: 'Agente Policial',                     label: 'Agente Policial' },
          { value: 'Delegado de Polícia',                 label: 'Delegado de Polícia' },
          { value: 'Escrivão de Polícia',                 label: 'Escrivão de Polícia' },
          { value: 'Investigador de Polícia',             label: 'Investigador de Polícia' },
        ]},
      ],
    },
  ],
  gerar(campos, u, ctx) {
    const meses = ['janeiro','fevereiro','março','abril','maio','junho',
                   'julho','agosto','setembro','outubro','novembro','dezembro'];
    const hoje  = new Date();
    const data  = `${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}`;
    const boRef = campos.numBO
      ? `, relacionado ao boletim de ocorrência nº <strong>${campos.numBO}</strong>,`
      : '';

    return `
      <p style="text-align:justify;margin-bottom:1rem">
        Eu, <strong>${campos.nome}</strong>, RG <strong>${campos.rg}</strong>,
        na qualidade de <strong>${campos.qualidade}</strong> do imóvel situado à
        <strong>${campos.endereco}</strong>${boRef}
        DECLARO, de forma livre, expressa, voluntária e consciente, que:
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        Estou ciente do direito fundamental à inviolabilidade domiciliar, garantido pelo
        art. 5º, inciso XI, da Constituição Federal de 1988.</em>
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        <strong>AUTORIZO</strong>, livremente e sem qualquer coação, ameaça ou
        promessa de vantagem, o ingresso de agentes da Polícia Civil do Estado de
        São Paulo no referido imóvel, bem como a realização de diligências de
        busca e apreensão necessárias à investigação policial em curso, nos termos
        dos arts. 240 a 250 do Código de Processo Penal.
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        A presente declaração é firmada em conformidade com as diretrizes estabelecidas
        pelo Superior Tribunal de Justiça no HC 598.051/SP (Sexta Turma, j. 02/03/2021),
        que exige o registro documental do consentimento do morador para fins de
        validade probatória do ingresso policial em domicílio sem mandado judicial.
      </p>

      <p style="text-align:justify;margin-bottom:1rem">
        Por ser a expressão da verdade, firmo o presente.
      </p>

      <p style="text-align:center;margin:2rem 0">
        ${u.mun}, ${data}
      </p>

      <div style="text-align:center;margin-top:3rem">
        <div style="border-top:1px solid #000;width:55%;margin:0 auto .4rem"></div>
        <div>Assinatura do(a) declarante</div>
        <div><strong>${campos.nome} — RG ${campos.rg}</strong></div>
      </div>

      ${campos.inclui_policial && campos.pol_nome ? '<div style="text-align:center;margin-top:2.5rem"><div style="border-top:1px solid #000;width:55%;margin:0 auto .4rem"></div><div>' + String(campos.pol_nome).toUpperCase() + '</div><div><strong>' + String(campos.pol_carreira || '') + '</strong></div></div>' : ''}`;
  },
};

// ── AUTORIZAÇÃO PARA ALTERAÇÃO DE PLANTÃO ─────────────────────
PCSP_DOCS.alteracaoPlantao = {
  id: 'alteracaoPlantao',
  icone: '🔄',
  titulo: 'Troca de Plantão',
  subtitulo: 'Autorização para alteração de escala',
  customModal: true,
};

PCDoc._trocas = [];

PCDoc._diaSemana = function(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T12:00:00');
  return ['domingo','segunda','terça','quarta','quinta','sexta','sábado'][d.getDay()];
};

PCDoc._ehFimSemana = function(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr + 'T12:00:00');
  return d.getDay() === 0 || d.getDay() === 6;
};

PCDoc._horarios = function(dateStr, turno, feriado) {
  const fds = PCDoc._ehFimSemana(dateStr) || feriado;
  if (turno === 'diurno')  return fds ? 'das 08h00 às 20h00' : 'das 08h00 às 18h00';
  if (turno === 'noturno') return fds ? 'das 20h00 às 08h00' : 'das 18h00 às 08h00';
  return '';
};

PCDoc._renderTrocas = function() {
  const cont = document.getElementById('alteracaoTrocasList');
  if (!cont) return;
  if (PCDoc._trocas.length === 0) {
    cont.innerHTML = '<p style="color:var(--text-muted);font-size:.82rem;padding:.5rem 0">Nenhuma troca adicionada ainda.</p>';
    return;
  }
  cont.innerHTML = PCDoc._trocas.map(function(t, i) {
    const dia = PCDoc._diaSemana(t.data);
    const hor = PCDoc._horarios(t.data, t.turno, t.feriado);
    const dataFmt = t.data ? t.data.split('-').reverse().join('/') : '—';
    return '<div style="display:flex;align-items:center;justify-content:space-between;padding:.5rem .75rem;background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius);margin-bottom:.4rem;gap:.5rem">' +
      '<span style="font-size:.8rem;flex:1"><strong>' + dataFmt + '</strong> (' + dia + ' – ' + t.turno + ') ' + hor +
      ' — <em>' + t.nomeEntra + '</em> no lugar de <em>' + t.nomeSai + '</em>' +
      (t.feriado ? ' 🎉' : '') + '</span>' +
      '<button onclick="PCDoc._removeTroca(' + i + ')" style="background:none;border:none;cursor:pointer;color:var(--text-muted);font-size:1rem;flex-shrink:0" title="Remover">🗑</button>' +
      '</div>';
  }).join('');
};

PCDoc._removeTroca = function(i) {
  PCDoc._trocas.splice(i, 1);
  PCDoc._renderTrocas();
};

PCDoc._addTroca = function() {
  const data       = document.getElementById('alteracaoData')?.value;
  const turno      = document.getElementById('alteracaoTurno')?.value;
  const carreiraE  = document.getElementById('alteracaoCarreiraEntra')?.value?.trim();
  const nomeERaw   = PCDoc._escTxt(document.getElementById('alteracaoNomeEntra')?.value?.trim());
  const carreiraS  = document.getElementById('alteracaoCarreiraSai')?.value?.trim();
  const nomeSRaw   = PCDoc._escTxt(document.getElementById('alteracaoNomeSai')?.value?.trim());
  const ferial      = document.getElementById('alteracaoFeriado')?.checked || false;
  const sobreaviso  = document.getElementById('alteracaoSobreaviso')?.checked || false;

  const nomeE = carreiraE ? carreiraE + ' ' + nomeERaw : nomeERaw;
  const nomeS = carreiraS ? carreiraS + ' ' + nomeSRaw : nomeSRaw;

  if (!data || !turno || !nomeERaw || !nomeSRaw) {
    if (typeof showToast === 'function') showToast('Preencha data, turno e os dois nomes.');
    return;
  }
  PCDoc._trocas.push({ data, turno,
    nomeEntra: nomeE, nomeSai: nomeS,
    carreiraEntra: carreiraE, carreiraEntraNome: nomeERaw,
    carreiraSai: carreiraS, carreiraSaiNome: nomeSRaw,
    feriado: ferial, sobreaviso: sobreaviso });
  document.getElementById('alteracaoData').value = '';
  document.getElementById('alteracaoNomeEntra').value = '';
  document.getElementById('alteracaoNomeSai').value = '';
  if (document.getElementById('alteracaoCarreiraEntra')) document.getElementById('alteracaoCarreiraEntra').value = '';
  if (document.getElementById('alteracaoCarreiraSai'))  document.getElementById('alteracaoCarreiraSai').value = '';
  document.getElementById('alteracaoFeriado').checked = false;
  if (document.getElementById('alteracaoSobreaviso')) document.getElementById('alteracaoSobreaviso').checked = false;
  PCDoc._renderTrocas();
  document.getElementById('alteracaoData').focus();
};

PCDoc._gerarAlteracao = function() {
  if (PCDoc._trocas.length === 0) {
    if (typeof showToast === 'function') showToast('Adicione ao menos uma troca.');
    return;
  }
  const unitIdx = document.getElementById('pcdocUnit')?.value;
  if (unitIdx === '' || unitIdx === undefined || unitIdx === null) {
    if (typeof showToast === 'function') showToast('Selecione a unidade policial.');
    return;
  }
  const u = (PCDoc._unitListRef || [])[parseInt(unitIdx)];
  if (!u) { if (typeof showToast === 'function') showToast('Selecione a unidade policial.'); return; }

  const cidade   = u.mun || u.nome;
  const delegado = PCDoc._escTxt(document.getElementById('alteracaoDelegado')?.value?.trim() || '');

  const linhasTrocas = PCDoc._trocas.map(function(t) {
    const dia      = PCDoc._diaSemana(t.data);
    const fmt      = t.data.split('-').reverse().join('/');
    const fdsOuFer = PCDoc._ehFimSemana(t.data) || t.feriado;
    const iniFim   = t.turno === 'noturno'
      ? (fdsOuFer ? 'das 20:00 às 08:00 hs' : 'das 18:00 às 08:00 hs')
      : (fdsOuFer ? 'das 08:00 às 20:00 hs' : 'das 08:00 às 18:00 hs');
    const sobreavisoTxt = t.sobreaviso ? ' – <em>sobreaviso</em>' : '';
    return '<p style="margin-bottom:.9rem">' +
      'Dia ' + fmt + ' (' + dia + ' – ' + t.turno + ') – ' + iniFim + sobreavisoTxt + '<br>' +
      '<strong>' + t.nomeEntra + '</strong> no lugar ' + (t.nomeSai.match(/^Delegad/i) ? 'da ' : 'do ') + '<strong>' + t.nomeSai + '</strong>.' +
      '</p>';
  }).join('');

  // Build unique persons preserving carreira + nome separately
  const pessoasVistas = [];
  const pessoasKeys   = [];
  PCDoc._trocas.forEach(function(t) {
    if (!pessoasKeys.includes(t.nomeEntra)) {
      pessoasKeys.push(t.nomeEntra);
      pessoasVistas.push({ nome: t.carreiraEntraNome || t.nomeEntra, carreira: t.carreiraEntra || '' });
    }
    if (!pessoasKeys.includes(t.nomeSai)) {
      pessoasKeys.push(t.nomeSai);
      pessoasVistas.push({ nome: t.carreiraSaiNome  || t.nomeSai,   carreira: t.carreiraSai   || '' });
    }
  });

  // Each signature: line + NOME EM CAIXA ALTA sem negrito + Carreira em negrito
  const assinaturas = pessoasVistas.map(function(p) {
    return '<div style="margin-top:4rem">' +
      '<div style="border-top:1px solid #000;width:40%;margin-bottom:.5rem"></div>' +
      '<div style="text-transform:uppercase;letter-spacing:.02em">' + p.nome + '</div>' +
      (p.carreira ? '<div><strong>' + p.carreira + '</strong></div>' : '') +
      '</div>';
  }).join('');

  // Delegado block — centered, Nada a opor immediately before on same flow
  const delNome     = delegado || '_______________________________';
  const delCarreira = 'Delegado(a) de Polícia Titular — ' + u.nome;
  const delBlock =
    '<div style="margin-top:4rem;text-align:center">' +
    '<p style="margin-bottom:1.5rem;text-align:center">Nada a opor</p>' +
    '<div style="border-top:1px solid #000;width:40%;margin:0 auto .5rem"></div>' +
    '<div style="text-transform:uppercase;letter-spacing:.02em">' + delNome + '</div>' +
    '<div><strong>' + delCarreira + '</strong></div>' +
    '</div>';

  const corpo =
    '<p style="margin-bottom:1.1rem">Solicitamos autorização para alteração na escala de plantão de <strong>' + cidade + '</strong>, ficando da seguinte forma:</p>' +
    linhasTrocas +
    assinaturas +
    delBlock;

  const html = PCDoc._docHtml(u, 'AUTORIZAÇÃO PARA ALTERAÇÃO DE PLANTÃO', corpo);
  PCDoc._lastHtml = html;
  PCDoc._lastDoc  = PCSP_DOCS.alteracaoPlantao;

  const prev = document.getElementById('pcdocPreview');
  const out  = document.getElementById('pcdocOutput');
  if (prev) prev.innerHTML = html;
  if (out)  out.classList.remove('hidden');
  setTimeout(function() { if (out) out.scrollIntoView({ behavior:'smooth' }); }, 100);
};


// ══════════════════════════════════════════════════════════════
// FONAR — Formulário Nacional de Avaliação de Risco
// Resolução Conjunta CNJ/CNMP nº 5/2020 / Lei nº 14.149/2021
// ══════════════════════════════════════════════════════════════
PCSP_DOCS.fonar = {
  id: 'fonar',
  icone: '🚺',
  titulo: 'FONAR \u2014 Formul\u00e1rio Nacional de Avalia\u00e7\u00e3o de Risco',
  subtitulo: 'Viol\u00eancia Dom\u00e9stica e Familiar contra a Mulher',
  campos: [
    { id: 'boletim',       label: 'N\u00famero do BO',                              placeholder: 'Ex: 000001/2026',   required: false },
    { id: 'nomeVitima',    label: 'Nome da v\u00edtima',                             placeholder: 'Nome completo',      required: false },
    { id: 'idadeVitima',   label: 'Idade da v\u00edtima',                            placeholder: '',                   required: false },
    { id: 'escVitima',     label: 'Escolaridade da v\u00edtima',                     placeholder: '',                   required: false },
    { id: 'nacVitima',     label: 'Nacionalidade da v\u00edtima',                    placeholder: '',                   required: false },
    { id: 'nomeAgressor',  label: 'Nome do(a) agressor(a)',                           placeholder: 'Nome completo',      required: false },
    { id: 'idadeAgressor', label: 'Idade do(a) agressor(a)',                          placeholder: '',                   required: false },
    { id: 'escAgressor',   label: 'Escolaridade do(a) agressor(a)',                   placeholder: '',                   required: false },
    { id: 'nacAgressor',   label: 'Nacionalidade do(a) agressor(a)',                  placeholder: '',                   required: false },
    { id: 'vinculo',       label: 'V\u00ednculo entre v\u00edtima e agressor(a)',     placeholder: 'Ex: c\u00f4njuge',   required: false },
  ],
  gerar: function(campos, u) {
    var v = campos;
    var S = 'font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;';
    var J = S + 'text-align:justify;';

    function linhaFull(label, key) {
      return '<div style="' + J + 'display:flex;align-items:baseline;gap:4px;margin-bottom:3px;width:100%">' +
        '<span style="white-space:nowrap"><strong>' + label + ':</strong></span>' +
        (v[key]
          ? '<span>&nbsp;' + v[key] + '</span>'
          : '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>') +
        '</div>';
    }
    function linhaDouble(l1, k1, l2, k2) {
      return '<div style="display:flex;gap:1rem;margin-bottom:3px;width:100%">' +
        '<div style="' + J + 'display:flex;align-items:baseline;gap:4px;flex:3">' +
          '<span style="white-space:nowrap"><strong>' + l1 + ':</strong></span>' +
          (v[k1]
            ? '<span>&nbsp;' + v[k1] + '</span>'
            : '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>') +
        '</div>' +
        '<div style="' + J + 'display:flex;align-items:baseline;gap:4px;flex:1">' +
          '<span style="white-space:nowrap"><strong>' + l2 + ':</strong></span>' +
          (v[k2]
            ? '<span>&nbsp;' + v[k2] + '</span>'
            : '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>') +
        '</div>' +
      '</div>';
    }

    // Seção com caixa de texto e bordas
    function secao(titulo) {
      return '<div style="border:1.5px solid #000;padding:3px 8px;margin:10px 0 4px;font-weight:bold;' + S + 'text-align:center;font-size:11pt">' +
        titulo + '</div>';
    }

    function cb(label) {
      return '<div style="display:flex;align-items:center;gap:4px;margin-bottom:0;' + S + '">' +
        '<span style="display:inline-block;width:11px;height:11px;border:1.5px solid #000;flex-shrink:0"></span>' +
        '<span>' + label + '</span>' +
        '</div>';
    }

    function pergunta(num, texto, opcoes) {
      return '<div style="margin-bottom:6px;page-break-inside:avoid;break-inside:avoid">' +
        '<div style="' + J + S + 'margin-bottom:2px"><strong>' + num + '.</strong> ' + texto + '</div>' +
        '<div style="padding-left:10px">' + opcoes + '</div>' +
        '</div>';
    }

    var dataImpressao = new Date().toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit', year:'numeric'});

    var corpo =
      // Identificação — caixa de borda
      secao('Identifica\u00e7\u00e3o das Partes') +
      linhaFull('N\u00famero do BO', 'boletim') +
      linhaDouble('Nome da v\u00edtima', 'nomeVitima', 'Idade', 'idadeVitima') +
      linhaFull('Escolaridade', 'escVitima') +
      linhaFull('Nacionalidade', 'nacVitima') +
      linhaDouble('Nome do(a) agressor(a)', 'nomeAgressor', 'Idade', 'idadeAgressor') +
      linhaFull('Escolaridade', 'escAgressor') +
      linhaFull('Nacionalidade', 'nacAgressor') +
      linhaFull('V\u00ednculo entre a v\u00edtima e o(a) agressor(a)', 'vinculo') +
      '<div style="' + J + S + 'margin-bottom:8px">Data: ' + dataImpressao + '</div>' +

      // BLOCO I
      secao('Bloco I \u2014 Sobre o hist\u00f3rico de viol\u00eancia') +

      pergunta(1,
        'O(A) agressor(a) j\u00e1 amea\u00e7ou voc\u00ea ou algum familiar com a finalidade de atingi-la?',
        cb('Sim, utilizando arma de fogo') +
        cb('Sim, utilizando faca') +
        cb('Sim, de outra forma') +
        cb('N\u00e3o')) +

      pergunta(2,
        'O(A) agressor(a) j\u00e1 praticou alguma(s) destas agress\u00f5es f\u00edsicas contra voc\u00ea?',
        cb('Queimadura') +
        cb('Enforcamento') +
        cb('Sufocamento') +
        cb('Tiro') +
        cb('Afogamento') +
        cb('Facada') +
        cb('Paulada') +
        cb('Nenhuma das agress\u00f5es acima')) +

      pergunta(3,
        'O(A) agressor(a) j\u00e1 praticou alguma(s) destas outras agress\u00f5es f\u00edsicas contra voc\u00ea?',
        cb('Socos') +
        cb('Chutes') +
        cb('Tapas') +
        cb('Empur\u00f5es') +
        cb('Pux\u00f5es de Cabelo') +
        cb('Nenhuma das agress\u00f5es acima')) +

      pergunta(4,
        'O(A) agressor(a) j\u00e1 obrigou voc\u00ea a fazer sexo ou a praticar atos sexuais contra sua vontade?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(5,
        'O(A) agressor(a) j\u00e1 teve algum destes comportamentos?',
        cb('disse algo parecido com a frase: \u201cse n\u00e3o for minha, n\u00e3o ser\u00e1 de mais ningu\u00e9m\u201d') +
        cb('perturbou, perseguiu ou vigiou voc\u00ea nos locais em que frequenta') +
        cb('proibiu voc\u00ea de visitar familiares ou amigos') +
        cb('proibiu voc\u00ea de trabalhar ou estudar') +
        cb('fez telefonemas, enviou mensagens pelo celular ou e-mails de forma insistente') +
        cb('impediu voc\u00ea de ter acesso a dinheiro, conta banc\u00e1ria ou outros bens (como documentos pessoais, carro)') +
        cb('teve outros comportamentos de ci\u00fames excessivo e de controle sobre voc\u00ea') +
        cb('nenhum dos comportamentos acima listados')) +

      pergunta(6,
        'Voc\u00ea j\u00e1 registrou ocorr\u00eancia policial ou formulou pedido de medida protetiva de urg\u00eancia envolvendo essa mesma pessoa?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(7,
        'As amea\u00e7as ou agress\u00f5es f\u00edsicas do(a) agressor(a) contra voc\u00ea se tornaram mais frequentes ou mais graves nos \u00faltimos meses?',
        cb('Sim') +
        cb('N\u00e3o')) +

      // BLOCO II
      secao('Bloco II \u2014 Sobre o(a) agressor(a)') +

      pergunta(8,
        'O(A) agressor(a) faz uso abusivo de \u00e1lcool ou de drogas?',
        cb('Sim, de \u00e1lcool') +
        cb('Sim, de drogas') +
        cb('N\u00e3o') +
        cb('N\u00e3o sei')) +

      pergunta(9,
        'O(A) agressor(a) tem alguma doen\u00e7a mental comprovada por avalia\u00e7\u00e3o m\u00e9dica?',
        cb('Sim e faz uso de medica\u00e7\u00e3o') +
        cb('Sim e n\u00e3o faz uso de medica\u00e7\u00e3o') +
        cb('N\u00e3o') +
        cb('N\u00e3o sei')) +

      pergunta(10,
        'O(A) agressor(a) j\u00e1 descumpriu medida protetiva anteriormente?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(11,
        'O(A) agressor(a) j\u00e1 tentou suic\u00eddio ou falou em suicidar-se?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(12,
        'O(A) agressor(a) est\u00e1 desempregado ou tem dificuldades financeiras?',
        cb('Sim') +
        cb('N\u00e3o') +
        cb('N\u00e3o sei')) +

      pergunta(13,
        'O(A) agressor(a) tem acesso a armas de fogo?',
        cb('Sim') +
        cb('N\u00e3o') +
        cb('N\u00e3o sei')) +

      pergunta(14,
        'O(A) agressor(a) j\u00e1 amea\u00e7ou ou agrediu seus filhos, outros familiares, amigos, colegas de trabalho, pessoas desconhecidas ou animais de estima\u00e7\u00e3o?',
        cb('Sim. Especifique:') +
        '<div style="padding-left:20px">' +
          cb('filhos') + cb('outros familiares') + cb('outras pessoas') + cb('animais') +
        '</div>' +
        cb('N\u00e3o') +
        cb('N\u00e3o sei')) +

      // BLOCO III
      secao('Bloco III \u2014 Sobre voc\u00ea') +

      pergunta(15,
        'Voc\u00ea se separou recentemente do(a) agressor(a) ou tentou se separar?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(16,
        'Voc\u00ea tem filhos?',
        cb('Sim, com o agressor. Quantos? ______') +
        cb('Sim, de outro relacionamento. Quantos? ______') +
        cb('N\u00e3o')) +

      pergunta(17,
        'Se sim, assinale a faixa et\u00e1ria de seus filhos. Se tiver mais de um filho, pode assinalar mais de uma op\u00e7\u00e3o:',
        cb('0 a 11 anos') +
        cb('12 a 17 anos') +
        cb('A partir de 18 anos')) +

      pergunta(18,
        'Algum de seus filhos \u00e9 pessoa portadora de defici\u00eancia?',
        cb('Sim, Quantos? ______') +
        cb('N\u00e3o')) +

      pergunta(19,
        'Voc\u00ea est\u00e1 vivendo algum conflito com o(a) agressor(a) em rela\u00e7\u00e3o \u00e0 guarda do(s) filho(s), visitas ou pagamento de pens\u00e3o?',
        cb('Sim') +
        cb('N\u00e3o') +
        cb('N\u00e3o tenho filhos com o(a) agressor(a)')) +

      pergunta(20,
        'Seu(s) filho(s) j\u00e1 presenciaram ato(s) de viol\u00eancia do(a) agressor(a) contra voc\u00ea?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(21,
        'Voc\u00ea sofreu algum tipo de viol\u00eancia durante a gravidez ou nos tr\u00eas meses posteriores ao parto?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(22,
        'Se voc\u00ea est\u00e1 em um novo relacionamento, percebeu que as amea\u00e7as ou as agress\u00f5es f\u00edsicas aumentaram em raz\u00e3o disso?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(23,
        'Voc\u00ea possui alguma defici\u00eancia ou \u00e9 portadora de doen\u00e7as degenerativas que acarretam condi\u00e7\u00e3o limitante ou de vulnerabilidade f\u00edsica ou mental?',
        cb('Sim. Qual(is)? _________________________________________') +
        cb('N\u00e3o')) +

      pergunta(24,
        'Com qual cor/ra\u00e7a voc\u00ea se identifica:',
        cb('branca') +
        cb('preta') +
        cb('parda') +
        cb('amarela/oriental') +
        cb('ind\u00edgena')) +

      // BLOCO IV
      secao('Bloco IV \u2014 Outras Informa\u00e7\u00f5es Importantes') +

      pergunta(25,
        'Voc\u00ea considera que mora em bairro, comunidade, \u00e1rea rural ou local de risco de viol\u00eancia?',
        cb('Sim') +
        cb('N\u00e3o') +
        cb('N\u00e3o sei')) +

      pergunta(26,
        'Voc\u00ea se considera dependente financeiramente do(a) agressor(a)?',
        cb('Sim') +
        cb('N\u00e3o')) +

      pergunta(27,
        'Voc\u00ea quer e aceita abrigamento tempor\u00e1rio?',
        cb('Sim') +
        cb('N\u00e3o')) +

      // Declaração
      '<div style="margin-top:10px;' + J + S + '">' +
        'Declaro, para os fins de direito, que as informa\u00e7\u00f5es supra s\u00e3o ver\u00eddicas e foram prestadas por mim.' +
      '</div>' +
      '<div style="' + S + 'display:flex;align-items:baseline;gap:4px;margin:10px 0 16px">' +
        '<span style="white-space:nowrap">Assinatura da v\u00edtima:</span>' +
        '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>' +
      '</div>' +

      // Profissional
      secao('Para Preenchimento pelo Profissional') +
      cb('V\u00edtima respondeu a este formul\u00e1rio sem ajuda profissional') +
      cb('V\u00edtima respondeu a este formul\u00e1rio com aux\u00edlio profissional') +
      cb('V\u00edtima n\u00e3o teve condi\u00e7\u00f5es de responder a este formul\u00e1rio') +
      cb('V\u00edtima recusou-se a preencher o formul\u00e1rio') +
      cb('Terceiro comunicante respondeu a este formul\u00e1rio') +

      // Parte II
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-top:16px">' +
      '<div style="border:1.5px solid #000;padding:3px 8px;margin:0 0 6px;font-weight:bold;font-family:Arial,Helvetica,sans-serif;font-size:11pt;text-align:center">PARTE II &mdash; PREENCHIMENTO EXCLUSIVO POR PROFISSIONAL CAPACITADO</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>1.</strong> Durante o atendimento, a vítima demonstra percepção de risco sobre sua situação? A percepção é de existência ou inexistência do risco? (por exemplo, ela diz que o agressor pode matá-la, ou ela justifica o comportamento do agressor ou naturaliza o comportamento violento?). Anote a percepção e explique.</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>2.</strong> Existem outras informações relevantes com relação ao contexto ou situação da vítima e que possam indicar risco de novas agressões? (Por exemplo, a vítima tem novo(a) companheiro(a) ou tomou decisões que anunciam um rompimento definitivo com o agressor (pretende mudar de casa, bairro, cidade). Anote e explique.</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>3.</strong> Como a vítima se apresenta física e emocionalmente? (Tem sinais de esgotamento emocional, está tomando medicação controlada, necessita de acompanhamento psicológico e/ou psiquiátrico?) Descreva.</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>4.</strong> Existe o risco de a vítima tentar suicídio ou existem informações de que tenha tentado se matar?</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>5.</strong> A vítima ainda reside com o(a) agressor(a) ou ele tem acesso fácil à sua residência? Explique a situação.</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>6.</strong> Descreva, de forma sucinta, outras circunstâncias que chamaram sua atenção e que poderão representar risco de novas agressões, a serem observadas no fluxo de atendimento.</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>7.</strong> Quais são os encaminhamentos sugeridos para a vítima?</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:10px">' +
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;text-align:justify;margin-bottom:5px"><strong>8.</strong> A vítima concordou com os encaminhamentos? Sim <span style=\'display:inline-block;width:11px;height:11px;border:1.5px solid #000;vertical-align:middle;margin:0 8px 0 4px\'></span> Não <span style=\'display:inline-block;width:11px;height:11px;border:1.5px solid #000;vertical-align:middle;margin:0 4px\'></span> Por quê?</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px">&nbsp;</div>' +
      '<div style="border-bottom:1px solid #000;width:100%;margin-bottom:2px">&nbsp;</div>' +
      '</div>' +
      // Rodapé institucional
      '<div style="page-break-inside:avoid;break-inside:avoid;margin-top:8px">' +
        '<div style="margin-top:12px;border:1px solid #000;padding:7px 10px;' + J + S + 'font-size:10pt">' +
          'O Formul\u00e1rio Nacional de Avalia\u00e7\u00e3o de Risco foi institu\u00eddo pela Resolu\u00e7\u00e3o Conjunta CNJ/CNMP n\u00ba 5/2020 e \u00e9 um instrumento destinado a identificar fatores de risco de a mulher vir a sofrer qualquer forma de viol\u00eancia no \u00e2mbito das rela\u00e7\u00f5es dom\u00e9sticas e familiares.' +
        '</div>' +
      '</div>';

    return corpo;
  },
};
// ── FONAR MODAL LOGIC ─────────────────────────────────────────
PCDoc._fonarModo = null;
PCDoc._fonarStep = 1;

PCDoc._fonarSetFooter = function(show) {
  var footer = document.querySelector('#pcdocModal .modal-footer');
  if (!footer) return;
  var btn = footer.querySelector('button.btn-primary');
  if (btn) btn.style.display = show ? '' : 'none';
};

PCDoc._fonarRenderStep1 = function() {
  PCDoc._fonarSetFooter(false);
  var el = document.getElementById('pcdocModalBody');
  if (!el) return;
  var sub = document.getElementById('pcdocModalSub');
  if (sub) sub.textContent = 'Como deseja prosseguir?';

  var opt = function(modo, iconHtml, title, desc) {
    return '<div id="fonar_opt_' + modo + '" style="display:flex;align-items:flex-start;gap:.75rem;' +
      'padding:.9rem 1rem;background:var(--bg-surface);border:2px solid var(--border);' +
      'border-radius:var(--radius);cursor:pointer;transition:border-color .15s,background .15s" ' +
      'onclick="PCDoc._fonarSelecionaModo(\'' + modo + '\')">' +
      '<div style="width:38px;height:38px;border-radius:8px;background:var(--accent-dim);display:flex;' +
        'align-items:center;justify-content:center;flex-shrink:0;color:var(--text-accent)">' + iconHtml + '</div>' +
      '<div style="flex:1"><div style="font-weight:700;font-family:var(--font-display);font-size:.87rem;' +
        'margin-bottom:.2rem;color:var(--text-primary)">' + title + '</div>' +
        '<div style="font-size:.76rem;color:var(--text-secondary);line-height:1.45">' + desc + '</div>' +
      '</div></div>';
  };

  el.innerHTML =
    '<div style="display:flex;flex-direction:column;gap:.75rem;margin-top:.25rem">' +
    opt('vitima',(typeof icon==='function'?icon('printer'):''),'Imprimir para a vítima preencher',
      'Gera o formulário em branco com caixas e linhas para preenchimento manuscrito') +
    opt('profissional',(typeof icon==='function'?icon('clipboard-pen'):''),'Preenchimento pelo profissional',
      'Registra as respostas no sistema e gera o formulário com as alternativas marcadas') +
    '</div>' +
    '<div style="margin-top:1rem;text-align:right">' +
    '<button class="btn-primary" style="width:auto;margin:0" onclick="PCDoc._fonarAvancarStep1()">Avançar →</button>' +
    '</div>';
};

PCDoc._fonarSelecionaModo = function(modo) {
  PCDoc._fonarModo = modo;
  ['vitima','profissional'].forEach(function(m) {
    var el = document.getElementById('fonar_opt_' + m);
    if (!el) return;
    el.style.borderColor = m === modo ? 'var(--accent)' : 'var(--border)';
    el.style.background  = m === modo ? 'var(--accent-glow)' : 'var(--bg-surface)';
  });
};

PCDoc._fonarAvancarStep1 = function() {
  if (!PCDoc._fonarModo) {
    if (typeof showToast === 'function') showToast('Selecione uma opção para continuar.');
    return;
  }
  PCDoc._fonarStep = 2;
  PCDoc._fonarRenderStep2();
};

PCDoc._fonarRenderStep2 = function() {
  PCDoc._fonarSetFooter(false);
  var doc = PCSP_DOCS.fonar;
  var el  = document.getElementById('pcdocModalBody');
  if (!el) return;
  var sub = document.getElementById('pcdocModalSub');

  var deptOpts = PCDoc.getDeptList().map(function(d) {
    return '<option value="' + d.raw + '">' + d.label + '</option>';
  }).join('');

  var camposHtml = (doc.campos || []).map(function(f) {
    return '<div class="modal-form-group" style="margin-bottom:.5rem"><label>' + f.label + '</label>' +
      '<input type="text" id="pcdoc_' + f.id + '" placeholder="' + (f.placeholder||'') + '" autocomplete="off" /></div>';
  }).join('');

  var unitBlock =
    '<div class="modal-form-group"><label>Departamento</label>' +
    '<select id="pcdocDept" onchange="PCDoc._onDeptChange()">' +
    '<option value="">Selecione o departamento...</option>' + deptOpts + '</select></div>' +
    '<div class="modal-form-group"><label>Unidade policial</label>' +
    '<select id="pcdocUnit" disabled><option value="">Selecione o departamento primeiro</option></select></div>';

  var outputBlock =
    '<div id="fonarOutput" class="hidden">' +
      '<div class="email-output-label" style="margin-top:.75rem">Documento gerado:</div>' +
      '<div id="fonarPreview" style="background:var(--bg-input);border:1px solid var(--border);' +
        'border-radius:var(--radius);padding:.9rem;font-size:.8rem;line-height:1.7"></div>' +
      '<div style="display:flex;gap:.5rem;margin-top:.6rem">' +
        '<button class="btn-primary" onclick="PCDoc._print()" style="flex:1;margin:0">Imprimir / PDF</button>' +
      '</div></div>';

  var btnRow =
    '<div style="margin-top:1rem;display:flex;gap:.5rem;justify-content:flex-end">' +
    '<button class="btn-secondary" style="width:auto;margin:0" onclick="PCDoc._fonarVoltarStep1()">&#8592; Voltar</button>' +
    '<button class="btn-primary" style="width:auto;margin:0" onclick="PCDoc._gerarFonarFinal()">Gerar documento</button>' +
    '</div>';

  if (PCDoc._fonarModo === 'vitima') {
    if (sub) sub.textContent = 'Identificação das partes';
    el.innerHTML = unitBlock + camposHtml + outputBlock + btnRow;
    return;
  }

  if (sub) sub.textContent = 'Preencha os dados e as respostas';
  var S = 'font-family:var(--font-body);font-size:.84rem;';

  function pCb(num, qid, texto, opcoes) {
    return '<div style="margin-bottom:.9rem;padding-bottom:.6rem;border-bottom:1px solid var(--border)">' +
      '<div style="font-weight:600;' + S + 'margin-bottom:.35rem">' + num + '. ' + texto + '</div>' +
      '<div style="padding-left:.5rem">' + opcoes.map(function(op, i) {
        return '<label style="display:flex;align-items:center;gap:.4rem;cursor:pointer;margin-bottom:2px;' + S + '">' +
          '<input type="checkbox" id="fcb_' + qid + '_' + i + '" value="' + op + '" style="width:13px;height:13px;accent-color:var(--accent)" />' +
          '<span>' + op + '</span></label>';
      }).join('') + '</div></div>';
  }

  function pTxt(num, qid, texto) {
    return '<div style="margin-bottom:.9rem;padding-bottom:.6rem;border-bottom:1px solid var(--border)">' +
      '<div style="font-weight:600;' + S + 'margin-bottom:.35rem">' + num + '. ' + texto + '</div>' +
      '<textarea id="ftxt_' + qid + '" rows="2" style="width:100%;padding:.4rem .5rem;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius);color:var(--text-primary);font-size:.82rem;resize:vertical"></textarea></div>';
  }

  function bl(txt) {
    return '<div style="font-weight:700;font-family:var(--font-display);font-size:.75rem;text-transform:uppercase;' +
      'letter-spacing:.07em;color:var(--text-muted);margin:.8rem 0 .5rem;padding-top:.5rem;' +
      'border-top:2px solid var(--accent-dim)">' + txt + '</div>';
  }

  el.innerHTML =
    '<div>' +
    bl('Unidade policial') + unitBlock +
    bl('Identificação das Partes') + camposHtml +
    bl('Bloco I — Histórico de violência') +
    pCb(1,'q1','O(A) agressor(a) já ameaçou você ou algum familiar?',['Sim, utilizando arma de fogo','Sim, utilizando faca','Sim, de outra forma','Não']) +
    pCb(2,'q2','Agressões físicas graves:',['Queimadura','Enforcamento','Sufocamento','Tiro','Afogamento','Facada','Paulada','Nenhuma das agressões acima']) +
    pCb(3,'q3','Outras agressões físicas:',['Socos','Chutes','Tapas','Empurões','Puxões de Cabelo','Nenhuma das agressões acima']) +
    pCb(4,'q4','Já obrigou a fazer sexo ou atos sexuais contra a vontade?',['Sim','Não']) +
    pCb(5,'q5','Comportamentos do(a) agressor(a):',
      ['“Se não for minha, não será de mais ninguém”','Perturbou, perseguiu ou vigiou você',
       'Proibiu de visitar familiares ou amigos','Proibiu de trabalhar ou estudar',
       'Telefonemas ou mensagens insistentes','Impediu acesso a dinheiro ou bens',
       'Ciúmes excessivo e controle','Nenhum dos comportamentos acima']) +
    pCb(6,'q6','Já registrou ocorrência ou pedido de medida protetiva?',['Sim','Não']) +
    pCb(7,'q7','As ameaças ou agressões se tornaram mais frequentes ou graves?',['Sim','Não']) +
    bl('Bloco II — Sobre o(a) agressor(a)') +
    pCb(8,'q8','Uso abusivo de álcool ou drogas?',['Sim, de álcool','Sim, de drogas','Não','Não sei']) +
    pCb(9,'q9','Doença mental comprovada?',['Sim e faz uso de medicação','Sim e não faz uso de medicação','Não','Não sei']) +
    pCb(10,'q10','Já descumpriu medida protetiva?',['Sim','Não']) +
    pCb(11,'q11','Já tentou suicídio ou falou em se matar?',['Sim','Não']) +
    pCb(12,'q12','Desempregado ou com dificuldades financeiras?',['Sim','Não','Não sei']) +
    pCb(13,'q13','Tem acesso a armas de fogo?',['Sim','Não','Não sei']) +
    pCb(14,'q14','Já ameacou ou agrediu filhos, familiares, outras pessoas ou animais?',
      ['Sim — filhos','Sim — outros familiares','Sim — outras pessoas','Sim — animais','Não','Não sei']) +
    bl('Bloco III — Sobre você') +
    pCb(15,'q15','Se separou recentemente ou tentou se separar?',['Sim','Não']) +
    pCb(16,'q16','Tem filhos?',['Sim, com o agressor','Sim, de outro relacionamento','Não']) +
    pCb(17,'q17','Faixa etária dos filhos:',['0 a 11 anos','12 a 17 anos','A partir de 18 anos']) +
    pCb(18,'q18','Algum filho é pessoa com deficiência?',['Sim','Não']) +
    pCb(19,'q19','Conflito sobre guarda, visitas ou pensão?',['Sim','Não','Não tenho filhos com o(a) agressor(a)']) +
    pCb(20,'q20','Filhos presenciaram atos de violência?',['Sim','Não']) +
    pCb(21,'q21','Sofreu violência durante a gravidez ou 3 meses após o parto?',['Sim','Não']) +
    pCb(22,'q22','Novo relacionamento aumentou ameaças ou agressões?',['Sim','Não']) +
    pCb(23,'q23','Possui deficiência ou doença degenerativa limitante?',['Sim','Não']) +
    pCb(24,'q24','Cor/raça:',['Branca','Preta','Parda','Amarela/Oriental','Indígena']) +
    bl('Bloco IV — Outras informações') +
    pCb(25,'q25','Mora em área de risco?',['Sim','Não','Não sei']) +
    pCb(26,'q26','Dependente financeiramente do(a) agressor(a)?',['Sim','Não']) +
    pCb(27,'q27','Aceita abrigamento temporário?',['Sim','Não']) +
    bl('Preenchimento pelo profissional') +
    pCb('P','qp0','Como o formulário foi respondido?',
      ['Vítima respondeu sem ajuda profissional','Vítima respondeu com auxílio profissional',
       'Vítima não teve condições de responder','Vítima recusou-se a preencher','Terceiro comunicante respondeu']) +
    bl('Parte II — Avaliação do profissional') +
    pTxt(1,'p1','A vítima demonstra percepção de risco? Qual? Anote e explique.') +
    pTxt(2,'p2','Outras informações que indicam risco de novas agressões? Anote e explique.') +
    pTxt(3,'p3','Como a vítima se apresenta física e emocionalmente? Descreva.') +
    pTxt(4,'p4','Existe risco de a vítima tentar suicídio?') +
    pTxt(5,'p5','A vítima ainda reside com o(a) agressor(a) ou ele tem acesso fácil à sua residência? Explique.') +
    pTxt(6,'p6','Outras circunstâncias relevantes que chamaram sua atenção:') +
    pTxt(7,'p7','Quais são os encaminhamentos sugeridos?') +
    '<div style="margin-bottom:.9rem"><div style="font-weight:600;' + S + 'margin-bottom:.35rem">8. A vítima concordou com os encaminhamentos?</div>' +
    '<div style="display:flex;gap:1.5rem;margin-bottom:.4rem">' +
      '<label style="display:flex;align-items:center;gap:.4rem;cursor:pointer"><input type="radio" name="frad_concordou" value="Sim" style="accent-color:var(--accent)" /> Sim</label>' +
      '<label style="display:flex;align-items:center;gap:.4rem;cursor:pointer"><input type="radio" name="frad_concordou" value="Não" style="accent-color:var(--accent)" /> Não</label>' +
    '</div>' +
    '<textarea id="ftxt_p8" rows="2" placeholder="Por quê?" style="width:100%;padding:.4rem .5rem;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius);color:var(--text-primary);font-size:.82rem;resize:vertical"></textarea></div>' +
    '</div>' + outputBlock + btnRow;
};

PCDoc._fonarVoltarStep1 = function() {
  PCDoc._fonarStep = 1;
  PCDoc._fonarRenderStep1();
};

PCDoc._gerarFonarFinal = function() {
  var unitSel = document.getElementById('pcdocUnit');
  var unitIdx = unitSel ? unitSel.value : '';
  if (!unitIdx) { if (typeof showToast === 'function') showToast('Selecione a unidade policial.'); return; }
  var u = (PCDoc._unitListRef || [])[parseInt(unitIdx, 10)];
  if (!u) { if (typeof showToast === 'function') showToast('Unidade não encontrada. Selecione novamente.'); return; }

  var campos = {};
  (PCSP_DOCS.fonar.campos || []).forEach(function(f) {
    var el = document.getElementById('pcdoc_' + f.id);
    campos[f.id] = el ? PCDoc._escTxt(el.value.trim()) : '';
  });

  var corpo = PCDoc._fonarModo === 'vitima'
    ? PCSP_DOCS.fonar.gerar(campos)
    : PCDoc._gerarFonarProfissional(campos, PCDoc._fonarColetarRespostas());

  var html = PCDoc._docHtml(u,
    'FORMULÁRIO NACIONAL DE AVALIAÇÃO DE RISCO\nVIOLÊNCIA DOMÉSTICA E FAMILIAR CONTRA A MULHER', corpo);
  PCDoc._lastHtml = html;
  PCDoc._lastDoc  = PCSP_DOCS.fonar;

  var prev = document.getElementById('fonarPreview');
  var out  = document.getElementById('fonarOutput');
  if (prev) prev.innerHTML = html;
  if (out)  out.classList.remove('hidden');
  setTimeout(function() { if (out) out.scrollIntoView({ behavior:'smooth' }); }, 100);
};

PCDoc._fonarColetarRespostas = function() {
  var r = {};
  ['q1','q2','q3','q4','q5','q6','q7','q8','q9','q10','q11','q12','q13','q14',
   'q15','q16','q17','q18','q19','q20','q21','q22','q23','q24','q25','q26','q27','qp0'].forEach(function(qid) {
    var checked = [];
    document.querySelectorAll('[id^="fcb_' + qid + '_"]:checked').forEach(function(el) { checked.push(el.value); });
    r[qid] = checked;
  });
  ['p1','p2','p3','p4','p5','p6','p7','p8'].forEach(function(pid) {
    var el = document.getElementById('ftxt_' + pid);
    r[pid] = el ? PCDoc._escTxt(el.value.trim()) : '';
  });
  var rad = document.querySelector('input[name="frad_concordou"]:checked');
  r['concordou'] = rad ? rad.value : '';
  return r;
};

PCDoc._gerarFonarProfissional = function(campos, r) {
  var S  = 'font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000;';
  var J  = S + 'text-align:justify;';
  var v  = campos;

  function linhaFull(label, key) {
    return '<div style="' + J + 'display:flex;align-items:baseline;gap:4px;margin-bottom:3px;width:100%">' +
      '<span style="white-space:nowrap"><strong>' + label + ':</strong></span>' +
      (v[key] ? '<span>&nbsp;' + v[key] + '</span>' :
        '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>') + '</div>';
  }
  function linhaDouble(l1, k1, l2, k2) {
    return '<div style="display:flex;gap:1rem;margin-bottom:3px;width:100%">' +
      '<div style="' + J + 'display:flex;align-items:baseline;gap:4px;flex:3"><span style="white-space:nowrap"><strong>' + l1 + ':</strong></span>' +
        (v[k1] ? '<span>&nbsp;' + v[k1] + '</span>' : '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>') + '</div>' +
      '<div style="' + J + 'display:flex;align-items:baseline;gap:4px;flex:1"><span style="white-space:nowrap"><strong>' + l2 + ':</strong></span>' +
        (v[k2] ? '<span>&nbsp;' + v[k2] + '</span>' : '<div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div>') + '</div>' +
    '</div>';
  }
  function secao(titulo) {
    return '<div style="border:1.5px solid #000;padding:3px 8px;margin:10px 0 4px;font-weight:bold;' + S + 'text-align:center">' + titulo + '</div>';
  }
  function cb(label, marcado) {
    return '<div style="display:flex;align-items:center;gap:5px;margin-bottom:0;' + S + '">' +
      '<span style="display:inline-block;width:11px;height:11px;border:1.5px solid #000;flex-shrink:0;text-align:center;line-height:11px;font-size:9px;font-weight:bold">' + (marcado ? 'X' : '') + '</span>' +
      '<span>' + label + '</span></div>';
  }
  function pergCb(num, qid, texto, opcoes) {
    var resps = r[qid] || [];
    return '<div style="margin-bottom:6px;page-break-inside:avoid;break-inside:avoid">' +
      '<div style="' + J + S + 'margin-bottom:2px"><strong>' + num + '.</strong> ' + texto + '</div>' +
      '<div style="padding-left:10px">' + opcoes.map(function(op) { return cb(op, resps.indexOf(op) >= 0); }).join('') + '</div></div>';
  }
  function pergTexto(num, texto, resp) {
    return '<div style="margin-bottom:8px;page-break-inside:avoid;break-inside:avoid">' +
      '<div style="' + J + S + 'margin-bottom:4px"><strong>' + num + '.</strong> ' + texto + '</div>' +
      (resp ? '<div style="' + S + 'font-style:italic;padding:4px 8px;background:#f5f5f5;border-left:3px solid #555">' + resp + '</div>'
            : '<div style="' + S + 'color:#999;font-style:italic">Não informado.</div>') + '</div>';
  }

  var data = new Date().toLocaleDateString('pt-BR', {day:'2-digit',month:'2-digit',year:'numeric'});
  var qp0opts = ['Vítima respondeu sem ajuda profissional','Vítima respondeu com auxílio profissional',
    'Vítima não teve condições de responder','Vítima recusou-se a preencher','Terceiro comunicante respondeu'];

  return (
    secao('Identificação das Partes') +
    linhaFull('Número do BO','boletim') +
    linhaDouble('Nome da vítima','nomeVitima','Idade','idadeVitima') +
    linhaFull('Escolaridade','escVitima') + linhaFull('Nacionalidade','nacVitima') +
    linhaDouble('Nome do(a) agressor(a)','nomeAgressor','Idade','idadeAgressor') +
    linhaFull('Escolaridade','escAgressor') + linhaFull('Nacionalidade','nacAgressor') +
    linhaFull('Vínculo entre a vítima e o(a) agressor(a)','vinculo') +
    '<div style="' + J + S + 'margin-bottom:8px">Data: ' + data + '</div>' +

    secao('Bloco I — Sobre o histórico de violência') +
    pergCb(1,'q1','O(A) agressor(a) já ameaçou você ou algum familiar com a finalidade de atingi-la?',
      ['Sim, utilizando arma de fogo','Sim, utilizando faca','Sim, de outra forma','Não']) +
    pergCb(2,'q2','O(A) agressor(a) já praticou alguma(s) destas agressões físicas contra você?',
      ['Queimadura','Enforcamento','Sufocamento','Tiro','Afogamento','Facada','Paulada','Nenhuma das agressões acima']) +
    pergCb(3,'q3','O(A) agressor(a) já praticou alguma(s) destas outras agressões físicas contra você?',
      ['Socos','Chutes','Tapas','Empurões','Puxões de Cabelo','Nenhuma das agressões acima']) +
    pergCb(4,'q4','O(A) agressor(a) já obrigou você a fazer sexo ou a praticar atos sexuais contra sua vontade?',['Sim','Não']) +
    pergCb(5,'q5','O(A) agressor(a) já teve algum destes comportamentos?',
      ['“Se não for minha, não será de mais ninguém”','Perturbou, perseguiu ou vigiou você',
       'Proibiu de visitar familiares ou amigos','Proibiu de trabalhar ou estudar',
       'Telefonemas ou mensagens insistentes','Impediu acesso a dinheiro ou bens',
       'Ciúmes excessivo e controle','Nenhum dos comportamentos acima']) +
    pergCb(6,'q6','Você já registrou ocorrência policial ou formulou pedido de medida protetiva?',['Sim','Não']) +
    pergCb(7,'q7','As ameaças ou agressões se tornaram mais frequentes ou graves?',['Sim','Não']) +

    secao('Bloco II — Sobre o(a) agressor(a)') +
    pergCb(8,'q8','O(A) agressor(a) faz uso abusivo de álcool ou de drogas?',['Sim, de álcool','Sim, de drogas','Não','Não sei']) +
    pergCb(9,'q9','O(A) agressor(a) tem alguma doença mental comprovada por avaliação médica?',['Sim e faz uso de medicação','Sim e não faz uso de medicação','Não','Não sei']) +
    pergCb(10,'q10','O(A) agressor(a) já descumpriu medida protetiva anteriormente?',['Sim','Não']) +
    pergCb(11,'q11','O(A) agressor(a) já tentou suicídio ou falou em suicidar-se?',['Sim','Não']) +
    pergCb(12,'q12','O(A) agressor(a) está desempregado ou tem dificuldades financeiras?',['Sim','Não','Não sei']) +
    pergCb(13,'q13','O(A) agressor(a) tem acesso a armas de fogo?',['Sim','Não','Não sei']) +
    pergCb(14,'q14','O(A) agressor(a) já ameaçou ou agrediu filhos, familiares, amigos, colegas, desconhecidos ou animais?',
      ['Sim — filhos','Sim — outros familiares','Sim — outras pessoas','Sim — animais','Não','Não sei']) +

    secao('Bloco III — Sobre você') +
    pergCb(15,'q15','Você se separou recentemente do(a) agressor(a) ou tentou se separar?',['Sim','Não']) +
    pergCb(16,'q16','Você tem filhos?',['Sim, com o agressor','Sim, de outro relacionamento','Não']) +
    pergCb(17,'q17','Faixa etária dos filhos:',['0 a 11 anos','12 a 17 anos','A partir de 18 anos']) +
    pergCb(18,'q18','Algum filho é pessoa portadora de deficiência?',['Sim','Não']) +
    pergCb(19,'q19','Conflito sobre guarda, visitas ou pensão?',['Sim','Não','Não tenho filhos com o(a) agressor(a)']) +
    pergCb(20,'q20','Filhos já presenciaram atos de violência contra você?',['Sim','Não']) +
    pergCb(21,'q21','Sofreu violência durante a gravidez ou nos 3 meses posteriores ao parto?',['Sim','Não']) +
    pergCb(22,'q22','Novo relacionamento aumentou ameaças ou agressões?',['Sim','Não']) +
    pergCb(23,'q23','Possui deficiência ou doença degenerativa limitante?',['Sim','Não']) +
    pergCb(24,'q24','Cor/raça:',['Branca','Preta','Parda','Amarela/Oriental','Indígena']) +

    secao('Bloco IV — Outras Informações Importantes') +
    pergCb(25,'q25','Mora em bairro, comunidade, área rural ou local de risco de violência?',['Sim','Não','Não sei']) +
    pergCb(26,'q26','Dependente financeiramente do(a) agressor(a)?',['Sim','Não']) +
    pergCb(27,'q27','Aceita abrigamento temporário?',['Sim','Não']) +

    '<div style="margin-top:10px;' + J + S + '">Declaro, para os fins de direito, que as informações supra são verídicas e foram prestadas por mim.</div>' +
    '<div style="' + S + 'display:flex;align-items:baseline;gap:4px;margin:8px 0 10px"><span style="white-space:nowrap">Assinatura da vítima:</span><div style="border-bottom:1px solid #000;flex:1;margin-left:4px">&nbsp;</div></div>' +

    secao('Para Preenchimento pelo Profissional') +
    qp0opts.map(function(op) { return cb(op, (r['qp0']||[]).indexOf(op) >= 0); }).join('') +

    secao('PARTE II — PREENCHIMENTO EXCLUSIVO POR PROFISSIONAL CAPACITADO') +
    pergTexto(1,'Durante o atendimento, a vítima demonstra percepção de risco sobre sua situação? A percepção é de existência ou inexistência do risco? Anote a percepção e explique.', r['p1']) +
    pergTexto(2,'Existem outras informações relevantes com relação ao contexto ou situação da vítima e que possam indicar risco de novas agressões? Anote e explique.', r['p2']) +
    pergTexto(3,'Como a vítima se apresenta física e emocionalmente? Descreva.', r['p3']) +
    pergTexto(4,'Existe o risco de a vítima tentar suicídio ou existem informações de que tenha tentado se matar?', r['p4']) +
    pergTexto(5,'A vítima ainda reside com o(a) agressor(a) ou ele tem acesso fácil à sua residência? Explique a situação.', r['p5']) +
    pergTexto(6,'Descreva, de forma sucinta, outras circunstâncias que chamaram sua atenção e que poderão representar risco de novas agressões, a serem observadas no fluxo de atendimento.', r['p6']) +
    pergTexto(7,'Quais são os encaminhamentos sugeridos para a vítima?', r['p7']) +
    '<div style="margin-bottom:8px;page-break-inside:avoid;break-inside:avoid">' +
      '<div style="' + J + S + 'margin-bottom:4px"><strong>8.</strong> A vítima concordou com os encaminhamentos? ' +
        '<span style="display:inline-flex;align-items:center;gap:3px;margin-right:12px">Sim ' + cb('', r['concordou']==='Sim') + '</span>' +
        '<span style="display:inline-flex;align-items:center;gap:3px">Não ' + cb('', r['concordou']==='Não') + '</span>' +
        ' Por quê?' +
      '</div>' +
      (r['p8'] ? '<div style="' + S + 'font-style:italic;padding:4px 8px;background:#f5f5f5;border-left:3px solid #555">' + r['p8'] + '</div>' : '') +
    '</div>' +

    '<div style="page-break-inside:avoid;break-inside:avoid;margin-top:8px">' +
    '<div style="margin-top:12px;border:1px solid #000;padding:7px 10px;' + J + S + 'font-size:10pt">O Formulário Nacional de Avaliação de Risco foi instituído pela Resolução Conjunta CNJ/CNMP nº 5/2020 e é um instrumento destinado a identificar fatores de risco de a mulher vir a sofrer qualquer forma de violência no âmbito das relações domésticas e familiares.</div></div>'
  );
};
