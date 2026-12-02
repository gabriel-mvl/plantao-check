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
        <img src="${typeof BRASAO_PCSP !== 'undefined' ? BRASAO_PCSP : new URL('icons/brasao-pcsp.png', document.baseURI).href}"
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
  function _docHtml(u, titulo, corpoHtml, opts) {
    const tituloHtml = String(titulo || '').split('\n').map(_esc).join('<br>');
    PCDoc._lastCopyHtml =
      (titulo ? `<p style="text-align:center;margin:0 0 12pt"><strong>${tituloHtml}</strong></p>` : '') + corpoHtml;
    if (opts && opts.semCabecalho) {
      return `<div style="font-family:Arial,Helvetica,sans-serif;color:#000;font-size:11pt">${corpoHtml}</div>`;
    }
    return `
      <div style="font-family:'Times New Roman',Georgia,serif;color:#000;
                  font-size:12pt;line-height:1.85;max-width:680px;
                  margin:0 auto;padding:.75rem .75rem">
        ${_headerHtml(u)}
        <div style="font-family:Arial,Helvetica,sans-serif;text-align:center;
                    font-weight:bold;font-size:13pt;margin-bottom:1.4rem;
                    text-transform:uppercase;letter-spacing:.04em;color:#000">
          ${tituloHtml}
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
            <label for="pcdoc_${c.id}">${_esc(c.label)}</label>
            <textarea id="pcdoc_${c.id}" rows="${c.rows || 4}" placeholder="${_esc(c.placeholder || '')}">${_esc(c.default || '')}</textarea>
          </div>`;
      }
      const opc = c.required === false ? ' <span class="opt-tag">(opcional)</span>' : '';
      if (c.type === 'section') {
        return `<div class="doc-section-title">${_esc(c.label)}</div>${c.hint ? `<p class="field-hint" style="margin:-.35rem 0 .85rem">${_esc(c.hint)}</p>` : ''}`;
      }
      if (c.type === 'checks' || c.type === 'radio') {
        const kind = c.type === 'checks' ? 'checkbox' : 'radio';
        const items = (c.options || []).map(o => {
          const val = typeof o === 'string' ? o : o.value;
          const lab = typeof o === 'string' ? o : (o.label || o.value);
          const on = (c.type === 'radio' && c.default === val) || (typeof o === 'object' && o.checked);
          return `<label class="tmpl-check-label"><input type="${kind}" name="pcdoc_${c.id}" value="${_esc(val)}"${on ? ' checked' : ''} /><span>${_esc(lab)}</span></label>`;
        }).join('');
        return `
          <fieldset class="modal-form-group" style="border:0;padding:0;min-width:0">
            <legend class="legend">${_esc(c.label)}</legend>
            <div class="${c.type === 'radio' && c.inline !== false ? 'tmpl-radio-group' : 'tmpl-checks'}">${items}</div>
          </fieldset>`;
      }
      if (c.type === 'select') {
        const opts = (c.options || []).map(o =>
          `<option value="${_esc(o.value)}"${c.default === o.value ? ' selected' : ''}>${_esc(o.label)}</option>`
        ).join('');
        return `
          <div class="modal-form-group">
            <label for="pcdoc_${c.id}">${_esc(c.label)}${opc}</label>
            <select id="pcdoc_${c.id}"${c.prefill ? ` data-prefill="${_esc(c.prefill)}"` : ''}>
              ${c.default ? '' : '<option value="">Selecione...</option>'}
              ${opts}
            </select>
          </div>`;
      }
      return `
        <div class="modal-form-group">
          <label for="pcdoc_${c.id}">${_esc(c.label)}${opc}</label>
          <input type="text" id="pcdoc_${c.id}" placeholder="${_esc(c.placeholder || '')}" autocomplete="off"
                 value="${_esc(c.default || '')}"${c.prefill ? ` data-prefill="${_esc(c.prefill)}"` : ''} />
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
        ${doc.aviso ? `<div class="email-aviso" style="margin-top:.6rem">${_esc(doc.aviso)}</div>` : ''}
        ${_outputButtons()}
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
      if (campo.type === 'section') return;
      if (campo.type === 'checks') {
        campos[campo.id] = Array.from(document.querySelectorAll(`input[name="pcdoc_${campo.id}"]:checked`)).map(e => e.value);
        return;
      }
      if (campo.type === 'radio') {
        const r = document.querySelector(`input[name="pcdoc_${campo.id}"]:checked`);
        campos[campo.id] = r ? r.value : '';
        return;
      }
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
      if (['toggle', 'section', 'checks', 'radio'].includes(campo.type)) return; // opcionais por natureza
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
      const v = campos[k];
      camposSeguros[k] = typeof v === 'string' ? _esc(v).replace(/"/g, '&quot;')
        : Array.isArray(v) ? v.map(x => _esc(x).replace(/"/g, '&quot;')) : v;
    });

    // Generate body HTML
    const ctx = { dataExtenso: _dataExtenso(), unidade: u };
    let fullHtml;
    if (doc.documento) {
      // Documento com layout de página próprio (ex.: liberação de corpo)
      const r = doc.documento(camposSeguros, u, ctx);
      fullHtml = r.html;
      PCDoc._lastCopyHtml = r.copyHtml || r.html;
    } else {
      const corpoHtml = doc.gerar(camposSeguros, u, ctx);
      fullHtml = _docHtml(u, doc.tituloDocumento || doc.titulo, corpoHtml, { semCabecalho: doc.semCabecalho });
    }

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
      PCDoc._fitPreview(preview);
    }

    const output = document.getElementById('pcdocOutput');
    if (output) {
      output.classList.remove('hidden');
      output.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const btn = document.getElementById('pcdocBtnCopy');
    if (btn) { btn.textContent = 'Copiar com formatação'; btn.className = 'btn-copy pcdoc-btn-copy'; }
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
  // Copia o documento pronto com formatação (negrito, parágrafos) e, como
  // alternativa, em texto simples — para colar no Word, SPJ, e-mail etc.
  async function _copy() {
    const html = PCDoc._lastCopyHtml || PCDoc._lastHtml;
    if (!html) return;
    const ok = await PCDoc.copyRich(html);
    document.querySelectorAll('.pcdoc-btn-copy').forEach(btn => {
      btn.textContent = ok ? 'Copiado' : 'Não foi possível copiar';
      btn.classList.toggle('copied', ok);
      setTimeout(() => { btn.textContent = 'Copiar com formatação'; btn.classList.remove('copied'); }, 2500);
    });
  }

  function _outputButtons() {
    return `
      <div class="copy-bar" style="margin-top:.6rem">
        <button type="button" class="btn-copy pcdoc-btn-copy" id="pcdocBtnCopy" onclick="PCDoc._copy()">Copiar com formatação</button>
        <button type="button" class="btn-primary" onclick="PCDoc._print()">Imprimir / PDF</button>
      </div>`;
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
        set('cidade',     data.localidade ? `${data.localidade}/${data.uf || 'SP'}` : '');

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
        ${_outputButtons()}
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
    _outputButtons,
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

// Copia HTML com formatação (text/html) e texto simples (text/plain).
// Usado pelos documentos e pelos modelos de texto.
PCDoc.copyRich = async function(html) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:700px;font-family:"Times New Roman",serif;font-size:12pt;color:#000;background:#fff';
  holder.innerHTML = html;
  document.body.appendChild(holder);
  const text = holder.innerText;
  const wrapped = '<div style="font-family:\'Times New Roman\',serif;font-size:12pt;color:#000">' + html + '</div>';
  let ok = false;
  try {
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([wrapped], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      ok = true;
    }
  } catch (e) { ok = false; }
  if (!ok) {
    try {
      holder.contentEditable = 'true';
      const range = document.createRange();
      range.selectNodeContents(holder);
      const sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(range);
      ok = document.execCommand('copy');
      sel.removeAllRanges();
    } catch (e) { ok = false; }
  }
  holder.remove();
  return ok;
};

// Reduz a pré-visualização de documentos com largura fixa de página para caber no modal
PCDoc._fitPreview = function(preview) {
  const page = preview.querySelector('[data-page-width]');
  preview.style.overflowX = '';
  if (!page) return;
  const w = page.getBoundingClientRect().width / (parseFloat(page.style.zoom) || 1);
  const avail = preview.clientWidth - 24;
  if (w > avail) page.style.zoom = String(avail / w);
};

// Escapa texto digitado antes de inseri-lo no HTML dos documentos
PCDoc._escTxt = function(v) {
  return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
};

// ── REGISTRO DE DOCUMENTOS ────────────────────────────────────

// ── 1. AUTORIZAÇÃO PARA COLETA DE SANGUE ──────────────────────
PCSP_DOCS.autorizacaoSangue = {
  id: 'autorizacaoSangue',
  icone: 'droplet',
  titulo: 'Autorização para Coleta de Sangue',
  subtitulo: 'Resolução CONTRAN nº 432/2013',
  aviso: 'Imprima em duas vias: uma para o examinado e outra para o procedimento.',
  campos: [
    { id: 'nome', label: 'Nome completo do(a) examinado(a)', placeholder: 'Ex: FULANO DE TAL' },
    { id: 'rg',   label: 'RG (com órgão emissor)',           placeholder: 'Ex: 12.345.678-9 SSP/SP' },
    { id: 'cpf',  label: 'CPF',                              placeholder: 'Ex: 000.000.000-00', required: false },
  ],
  gerar(campos, u, ctx) {
    const doc = `RG ${campos.rg}` + (campos.cpf ? `, CPF ${campos.cpf}` : '');
    return `
      <p style="text-align:justify;margin-bottom:1.2rem">
        Eu, <strong>${campos.nome}</strong>, portador(a) do ${doc}, <strong>AUTORIZO</strong>, nos termos da
        Resolução Contran nº 432/2013, a coleta de amostra de sangue para fins de dosagem
        alcoólica e/ou identificação de substâncias psicoativas.
      </p>
      <p style="text-align:justify;margin-bottom:2rem">
        Declaro que fui informado(a) de que a alteração da capacidade psicomotora pode ser comprovada
        por exame clínico, perícia, vídeo, prova testemunhal ou outros meios de prova em direito
        admitidos, observado o disposto no art. 306, § 2º, do Código de Trânsito Brasileiro e na
        Resolução Contran nº 432/2013; que os resultados poderão ser utilizados como prova em processo
        administrativo e judicial; que a coleta será realizada por profissional habilitado em unidade
        de saúde; e que a amostra coletada será lacrada e enviada ao Instituto Médico Legal (IML)
        para análise.
      </p>
      <p style="text-align:center;margin-bottom:3rem">${u.mun}, ${ctx.dataExtenso}</p>
      <div style="text-align:center;margin-top:3rem">
        <div style="border-top:1px solid #000;width:55%;margin:0 auto .4rem"></div>
        <div>${campos.nome}</div>
        <div><strong>Assinatura do(a) examinado(a)</strong></div>
      </div>`;
  },
};

// ── 2. AUTORIZAÇÃO PARA EXTRAÇÃO DE DADOS DE CELULAR ──────────
PCSP_DOCS.autorizacaoCelular = {
  id: 'autorizacaoCelular',
  icone: '📱',
  titulo: 'Autorização para Extração de Dados de Telefone Celular',
  subtitulo: 'Manifestação livre e voluntária — art. 5º X e XII CF/88',
  aviso: 'Imprima em duas vias: uma para o(a) declarante e outra para o procedimento.',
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
  aviso: 'Imprima em duas vias: uma para o(a) declarante e outra para o procedimento.',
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

// FONAR: ver js/pcsp-doc-fonar.js
