/* ============================================================
   FONAR — Formulário Nacional de Avaliação de Risco
   Violência doméstica e familiar contra a mulher
   (Resolução Conjunta CNJ/CNMP nº 5/2020 · Lei nº 14.149/2021)
   Estrutura conforme o formulário usado no sistema da PCSP.
   Depende de pcsp-doc.js.
   ============================================================ */

// Opção com campo complementar: { l: rótulo, spec: placeholder, fmt: 'paren' | 'after' }
//  'paren' → "(X) Sim, de outra forma (VERBALMENTE)"
//  'after' → "(X) Sim, de outro relacionamento. Quantos? 2"
const FONAR_BLOCOS = [
  {
    titulo: 'BLOCO I - SOBRE O HISTÓRICO DE VIOLÊNCIA',
    perguntas: [
      { n: '1', multi: true, t: 'O(A) agressor(a) já ameaçou você ou algum familiar com a finalidade de atingi-la?',
        o: ['Sim, utilizando arma de fogo', 'Sim, utilizando faca', { l: 'Sim, de outra forma', spec: 'De que forma? Ex.: verbalmente', fmt: 'paren' }, 'Não'] },
      { n: '2', multi: true, t: 'O(A) agressor(a) já praticou alguma(s) destas agressões físicas contra você?',
        o: ['Queimadura', 'Enforcamento', 'Sufocamento', 'Estrangulamento', 'Tiro', 'Afogamento', 'Facada', 'Paulada', 'Soco', 'Chute', 'Tapa', 'Empurrão', 'Puxão de Cabelo',
          { l: 'Outra. Especificar:', spec: 'Qual?', fmt: 'after' }, 'Nenhuma agressão física'] },
      { n: '3', multi: true, t: 'Você necessitou de atendimento médico e/ou internação após algumas dessas agressões?',
        o: ['Sim, atendimento médico', 'Sim, internação', 'Não'] },
      { n: '4', t: 'O(A) agressor(a) já obrigou você a ter relações sexuais ou praticar atos sexuais contra a sua vontade?',
        o: ['Sim', 'Não', 'Não sei'] },
      { n: '5', t: 'O(A) agressor(a) persegue você, demonstra ciúme excessivo, tenta controlar sua vida e as coisas que você faz? (aonde vai, com quem conversa, o tipo de roupa que usa etc.)',
        o: ['Sim', 'Não', 'Não sei'] },
      { n: '6', multi: true, t: 'O(A) agressor(a) já teve algum destes comportamentos?',
        o: ['Disse algo parecido com a frase: “se não for minha, não será de mais ninguém”',
          'Perturbou, perseguiu ou vigiou você nos locais em que frequenta',
          'Proibiu você de visitar familiares ou amigos',
          'Proibiu você de trabalhar ou estudar',
          'Fez telefonemas, enviou mensagens pelo celular ou e-mails de forma insistente',
          'Impediu você de ter acesso a dinheiro, conta bancária ou outros bens (como documentos pessoais, carro)',
          'Teve outros comportamentos de ciúme excessivo e de controle sobre você',
          'Nenhum dos comportamentos acima listados'] },
      { n: '7.a', t: 'Você já registrou ocorrência policial ou formulou pedido de medida protetiva de urgência envolvendo esse(a) mesmo(a) agressor(a)?',
        o: ['Sim', 'Não'] },
      { n: '7.b', t: 'O(A) agressor(a) já descumpriu medida protetiva anteriormente?',
        o: ['Sim', 'Não', 'Não sei'] },
      { n: '8', t: 'As agressões ou ameaças do(a) agressor(a) contra você se tornaram mais frequentes ou mais graves nos últimos meses?',
        o: ['Sim', 'Não', 'Não sei'] },
    ],
  },
  {
    titulo: 'BLOCO II - SOBRE O(A) AGRESSOR(A)',
    perguntas: [
      { n: '9', multi: true, t: 'O(A) agressor(a) faz uso abusivo de álcool ou de drogas ou medicamentos?',
        o: ['Sim, de álcool', 'Sim, de drogas', 'Sim, de medicamentos', 'Não', 'Não sei'] },
      { n: '10', t: 'O(A) agressor(a) tem alguma doença mental comprovada por avaliação médica?',
        o: ['Sim e faz uso de medicação', 'Sim e não faz uso de medicação', 'Não', 'Não sei'] },
      { n: '11', t: 'O(A) agressor(a) já tentou suicídio ou falou em suicidar-se?',
        o: ['Sim', 'Não', 'Não sei'] },
      { n: '12', t: 'O(A) agressor(a) está com dificuldades financeiras, está desempregado ou tem dificuldade de se manter no emprego?',
        o: ['Sim', 'Não', 'Não sei'] },
      { n: '13', multi: true, t: 'O(A) agressor(a) já usou, ameaçou usar arma de fogo contra você ou tem fácil acesso a uma arma?',
        o: ['Sim, usou', 'Sim, ameaçou usar', 'Tem fácil acesso', 'Não', 'Não sei'] },
      { n: '14', multi: true, t: 'O(A) agressor(a) já ameaçou ou agrediu seus filhos, outros familiares, amigos, colegas de trabalho, pessoas desconhecidas ou animais?',
        o: ['Sim, filhos', 'Sim, outros familiares', 'Sim, amigos', 'Sim, colegas de trabalho', 'Sim, outras pessoas', 'Sim, animais', 'Não', 'Não sei'] },
    ],
  },
  {
    titulo: 'BLOCO III - SOBRE VOCÊ',
    perguntas: [
      { n: '15', t: 'Você se separou recentemente do(a) agressor(a), ou tentou ou manifestou intenção de se separar?',
        o: ['Sim', 'Não'] },
      { n: '16.a', multi: true, t: 'Você tem filhos?',
        o: [{ l: 'Sim, com o agressor. Quantos?', spec: 'Quantos?', fmt: 'after' },
          { l: 'Sim, de outro relacionamento. Quantos?', spec: 'Quantos?', fmt: 'after' }, 'Não'] },
      { n: '16.b', multi: true, t: 'Qual a faixa etária de seus filhos? Se tiver mais de um filho, pode assinalar mais de uma opção:',
        o: ['0 a 11 anos', '12 a 17 anos', 'A partir de 18 anos'] },
      { n: '16.c', t: 'Algum de seus filhos é pessoa com deficiência?', o: ['Sim', 'Não'] },
      { n: '17', t: 'Estão vivendo algum conflito com relação à guarda do(s) filho(s), visitas ou pagamento de pensão pelo agressor?',
        o: ['Sim', 'Não', 'Não sei'] },
      { n: '18', t: 'Seu(s) filho(s) já presenciaram ato(s) de violência do(a) agressor(a) contra você?', o: ['Sim', 'Não'] },
      { n: '19', t: 'Você sofreu algum tipo de violência durante a gravidez ou nos três meses posteriores ao parto?', o: ['Sim', 'Não'] },
      { n: '20', t: 'Você está grávida ou teve bebê nos últimos 18 meses?', o: ['Sim', 'Não'] },
      { n: '21', t: 'Se você está em um novo relacionamento, as ameaças ou as agressões físicas aumentaram em razão disso?', o: ['Sim', 'Não'] },
      { n: '22', t: 'Você possui alguma deficiência ou doença degenerativa que acarretam condição limitante ou de vulnerabilidade física ou mental?',
        o: [{ l: 'Sim. Qual(is)?', spec: 'Qual(is)?', fmt: 'after' }, 'Não'] },
      { n: '23', t: 'Com qual cor/raça você se identifica:', o: ['Branca', 'Preta', 'Parda', 'Amarela/Oriental', 'Indígena'] },
    ],
  },
  {
    titulo: 'BLOCO IV - OUTRAS INFORMAÇÕES IMPORTANTES',
    perguntas: [
      { n: '24', t: 'Você considera que mora em bairro, comunidade, área rural ou local de risco de violência?', o: ['Sim', 'Não', 'Não sei'] },
      { n: '25', t: 'Qual sua situação de moradia?', o: ['Própria', 'Alugada', { l: 'Cedida ou "de favor". Por quem?', spec: 'Por quem?', fmt: 'after' }] },
      { n: '26', t: 'Você se considera dependente financeiramente do(a) agressor(a)?', o: ['Sim', 'Não'] },
      { n: '27', t: 'Você quer e aceita abrigamento temporário?', o: ['Sim', 'Não'] },
    ],
  },
];

const FONAR_PROFISSIONAL = [
  'Vítima respondeu a este formulário sem ajuda profissional',
  'Vítima respondeu a este formulário com auxílio profissional',
  'Vítima não teve condições de responder a este formulário',
  'Vítima recusou-se a preencher o formulário',
  'Terceiro comunicante respondeu a este formulário',
];

const FONAR_PARTE2 = [
  'Durante o atendimento, a vítima demonstra percepção de risco sobre sua situação? A percepção é de existência ou inexistência do risco? (por exemplo, ela diz que o agressor pode matá-la, ou ela justifica o comportamento do agressor ou naturaliza o comportamento violento?). Anote a percepção e explique.',
  'Existem outras informações relevantes com relação ao contexto ou situação da vítima e que possam indicar risco de novas agressões? (Por exemplo, a vítima tem novo(a) companheiro(a) ou tomou decisões que anunciam um rompimento definitivo com o agressor (pretende mudar de casa, bairro, cidade). Anote e explique.',
  'Como a vítima se apresenta física e emocionalmente? (Tem sinais de esgotamento emocional, está tomando medicação controlada, necessita de acompanhamento psicológico e/ou psiquiátrico?) Descreva.',
  'Existe o risco de a vítima tentar suicídio ou existem informações de que tenha tentado se matar?',
  'A vítima ainda reside com o(a) agressor(a) ou ele tem acesso fácil à sua residência? Explique a situação.',
  'Descreva, de forma sucinta, outras circunstâncias que chamaram sua atenção e que poderão representar risco de novas agressões, a serem observadas no fluxo de atendimento.',
  'Quais são os encaminhamentos sugeridos para a vítima?',
];

const FONAR_IDENT = [
  { id: 'boletim', label: 'Nº do BO', ph: 'Ex: AB1234-1/2026' },
  { id: 'nomeVitima', label: 'Nome da vítima', ph: 'Nome completo' },
  { id: 'idadeVitima', label: 'Idade da vítima', ph: 'Ex: 29' },
  { id: 'escVitima', label: 'Escolaridade da vítima', ph: 'Ex: Ensino médio completo' },
  { id: 'nacVitima', label: 'Nacionalidade da vítima', ph: 'Ex: Brasileira' },
  { id: 'nomeAgressor', label: 'Nome do(a) agressor(a)', ph: 'Nome completo' },
  { id: 'idadeAgressor', label: 'Idade do(a) agressor(a)', ph: 'Ex: 33' },
  { id: 'escAgressor', label: 'Escolaridade do(a) agressor(a)', ph: '' },
  { id: 'nacAgressor', label: 'Nacionalidade do(a) agressor(a)', ph: 'Ex: Brasileira' },
  { id: 'vinculo', label: 'Vínculo entre a vítima e o(a) agressor(a)', ph: 'Ex: Namorados, ex-cônjuges' },
];

PCSP_DOCS.fonar = {
  id: 'fonar',
  icone: 'shield-alert',
  titulo: 'FONAR — Formulário Nacional de Avaliação de Risco',
  tituloDocumento: 'FORM. NACIONAL DE RISCO VIOL. DOMÉSTICA-SSP 97/20',
  subtitulo: 'Violência doméstica e familiar contra a mulher',
};

PCDoc._fonarModo = null;
PCDoc._fonarStep = 1;

PCDoc._fonarSetFooter = function (show) {
  const btn = document.querySelector('#pcdocModal .modal-footer .btn-primary');
  if (btn) btn.style.display = show ? '' : 'none';
};

PCDoc._fonarQid = function (n) { return 'q' + String(n).replace('.', ''); };
PCDoc._fonarOpt = function (o) { return typeof o === 'string' ? { l: o } : o; };

// ── PASSO 1: modo ─────────────────────────────────────────────
PCDoc._fonarRenderStep1 = function () {
  PCDoc._fonarSetFooter(false);
  const el = document.getElementById('pcdocModalBody');
  const sub = document.getElementById('pcdocModalSub');
  if (sub) sub.textContent = 'Como deseja preencher?';
  const ic = (n) => (typeof icon === 'function' ? icon(n) : '');
  el.innerHTML = `
    <div class="choice-list">
      <button type="button" class="choice choice-lg" onclick="PCDoc._fonarIniciar('profissional')">
        <span class="tile-icon" style="--cat:var(--cat-docs)">${ic('clipboard-pen')}</span>
        <span><strong>Preencher no sistema</strong><br><span class="choice-sub">Marque as respostas da vítima e gere o formulário pronto para imprimir ou colar.</span></span>
      </button>
      <button type="button" class="choice choice-lg" onclick="PCDoc._fonarIniciar('vitima')">
        <span class="tile-icon" style="--cat:var(--cat-docs)">${ic('printer')}</span>
        <span><strong>Imprimir em branco</strong><br><span class="choice-sub">Formulário com as alternativas vazias para a vítima preencher à mão.</span></span>
      </button>
    </div>`;
};

PCDoc._fonarIniciar = function (modo) {
  PCDoc._fonarModo = modo;
  PCDoc._fonarStep = 2;
  PCDoc._fonarRenderStep2();
};
// compatibilidade com chamadas antigas
PCDoc._fonarSelecionaModo = function (m) { PCDoc._fonarModo = m; };
PCDoc._fonarAvancarStep1 = function () { PCDoc._fonarIniciar(PCDoc._fonarModo || 'profissional'); };

// ── PASSO 2: formulário ───────────────────────────────────────
PCDoc._fonarRenderStep2 = function () {
  PCDoc._fonarSetFooter(true);
  const el = document.getElementById('pcdocModalBody');
  const sub = document.getElementById('pcdocModalSub');
  const E = PCDoc._escTxt;
  const prof = PCDoc._fonarModo === 'profissional';
  if (sub) sub.textContent = prof ? 'Marque as respostas da vítima' : 'Identificação das partes (opcional)';

  const deptOpts = PCDoc.getDeptList().map((d) => `<option value="${E(d.raw)}">${E(d.label)}</option>`).join('');
  const unitBlock = `
    <div class="form-grid">
      <div class="modal-form-group"><label for="pcdocDept">Departamento</label>
        <select id="pcdocDept" onchange="PCDoc._onDeptChange()"><option value="">Selecione…</option>${deptOpts}</select></div>
      <div class="modal-form-group"><label for="pcdocUnit">Unidade (órgão de registro)</label>
        <select id="pcdocUnit" disabled><option value="">Selecione o departamento primeiro</option></select></div>
    </div>`;

  const ident = `<div class="form-grid">${FONAR_IDENT.map((f) => `
    <div class="modal-form-group"><label for="fonar_${f.id}">${E(f.label)}</label>
      <input type="text" id="fonar_${f.id}" placeholder="${E(f.ph)}" autocomplete="off" /></div>`).join('')}</div>`;

  let perguntas = '';
  if (prof) {
    perguntas = FONAR_BLOCOS.map((b) => `
      <div class="doc-section-title">${E(b.titulo)}</div>
      ${b.perguntas.map((p) => {
        const qid = PCDoc._fonarQid(p.n);
        const kind = p.multi ? 'checkbox' : 'radio';
        return `
          <fieldset class="fonar-q">
            <legend><span class="fonar-n">${E(p.n)}</span> ${E(p.t)}${p.multi ? ' <span class="opt-tag">(uma ou mais)</span>' : ''}</legend>
            <div class="tmpl-checks">
              ${p.o.map((o, i) => {
                const op = PCDoc._fonarOpt(o);
                // O campo de texto fica FORA do <label>: no Safari/iOS, campo dentro
                // do rótulo de uma caixa de marcar não recebe o foco.
                return `<div class="fonar-opt">
                  <label class="tmpl-check-label">
                    <input type="${kind}" name="fonar_${qid}" value="${i}" />
                    <span>${E(op.l)}</span>
                  </label>
                  ${op.spec ? `<input type="text" class="fonar-spec" id="fonar_${qid}_spec${i}" placeholder="${E(op.spec)}" autocomplete="off"
                    aria-label="${E(op.spec)}" oninput="if(this.value)this.previousElementSibling.querySelector('input').checked=true" />` : ''}
                </div>`;
              }).join('')}
            </div>
          </fieldset>`;
      }).join('')}`).join('') + `
      <div class="doc-section-title">PARA PREENCHIMENTO PELO PROFISSIONAL</div>
      <fieldset class="fonar-q"><legend>Como o formulário foi respondido?</legend>
        <div class="tmpl-checks">${FONAR_PROFISSIONAL.map((t, i) => `
          <label class="tmpl-check-label"><input type="radio" name="fonar_qp" value="${i}" /><span>${E(t)}</span></label>`).join('')}</div>
      </fieldset>
      <div class="doc-section-title">PARTE II — PREENCHIMENTO EXCLUSIVO POR PROFISSIONAL CAPACITADO</div>
      <p class="field-hint" style="margin:-.35rem 0 .85rem">Campos em branco saem com linhas para preenchimento à mão.</p>
      ${FONAR_PARTE2.map((t, i) => `
        <div class="modal-form-group"><label for="fonar_p${i}">${E(t)}</label>
          <textarea id="fonar_p${i}" rows="3"></textarea></div>`).join('')}
      <fieldset class="fonar-q"><legend>A vítima concordou com os encaminhamentos?</legend>
        <div class="tmpl-radio-group">
          <label class="tmpl-check-label"><input type="radio" name="fonar_concordou" value="Sim" /><span>Sim</span></label>
          <label class="tmpl-check-label"><input type="radio" name="fonar_concordou" value="Não" /><span>Não</span></label>
        </div>
        <input type="text" id="fonar_porque" placeholder="Se não, por quê?" autocomplete="off" style="margin-top:.5rem" />
      </fieldset>`;
  }

  el.innerHTML = `
    <button type="button" class="btn-link" style="margin-bottom:1rem" onclick="PCDoc._fonarRenderStep1()">${typeof icon === 'function' ? icon('arrow-left') : ''}Trocar modo de preenchimento</button>
    <div class="doc-section-title">IDENTIFICAÇÃO DAS PARTES</div>
    ${unitBlock}
    ${ident}
    ${perguntas}
    <div id="pcdocOutput" class="hidden">
      ${prof ? `<div class="callout fonar-mpu" style="margin:.5rem 0 1rem">${typeof icon === 'function' ? icon('shield-check') : ''}
        <span><strong>Termo de pedido de MPU</strong><br>Várias perguntas do termo já foram respondidas neste FONAR. Gere o termo com essas respostas e complete o que faltar.
        <br><button type="button" class="btn btn-primary btn-sm" style="margin-top:.6rem" onclick="PCDoc.abrirMPUdoFONAR()">Gerar termo de pedido de MPU</button></span>
      </div>` : ''}
      <div class="email-output-label">Documento gerado</div>
      <div id="pcdocPreview" style="padding:.9rem;font-size:.8rem;line-height:1.6"></div>
      ${PCDoc._outputButtons()}

    </div>`;
};

// ── GERAÇÃO ───────────────────────────────────────────────────
PCDoc._gerarFonarFinal = function () {
  const unitIdx = document.getElementById('pcdocUnit')?.value;
  const u = unitIdx === '' || unitIdx == null ? null : (PCDoc._unitListRef || [])[parseInt(unitIdx, 10)];
  if (!u) { if (typeof showToast === 'function') showToast('Selecione a unidade (órgão de registro).'); return; }

  const E = PCDoc._escTxt;
  const val = (id) => E((document.getElementById(id)?.value || '').trim());
  const prof = PCDoc._fonarModo === 'profissional';
  const v = {};
  FONAR_IDENT.forEach((f) => { v[f.id] = val('fonar_' + f.id); });
  const idade = (x) => (x && /^\d+$/.test(x) ? x + ' anos' : x);

  const P = (html, extra) => `<p style="margin:0 0 ${extra || '6pt'};text-align:justify">${html}</p>`;
  const linha = (label, value) => P(`${label}: ${value || '_______________________________'}`);
  const blank = '<br>______________________________________________________________________________'.repeat(3);

  let h = '';
  h += P('<strong>PARTE I</strong>', '10pt').replace('text-align:justify', 'text-align:center');
  h += P('<strong>IDENTIFICAÇÃO DAS PARTES</strong>', '8pt');
  h += linha('Órgão de Registro', E(u.nome));
  h += P(`Nome da vítima: ${v.nomeVitima || '______________________________'} &nbsp; Idade: ${idade(v.idadeVitima) || '______'}`);
  h += linha('Escolaridade', v.escVitima);
  h += linha('Nacionalidade', v.nacVitima);
  h += P(`Nome do(a) agressor(a): ${v.nomeAgressor || '______________________________'} &nbsp; Idade: ${idade(v.idadeAgressor) || '______'}`);
  h += linha('Escolaridade', v.escAgressor);
  h += linha('Nacionalidade', v.nacAgressor);
  h += linha('Vínculo entre a vítima e o(a) agressor(a)', v.vinculo);
  h += P(`Data: ${new Date().toLocaleDateString('pt-BR')}`, '14pt');

  FONAR_BLOCOS.forEach((b) => {
    h += P(`<strong>${E(b.titulo)}</strong>`, '8pt');
    b.perguntas.forEach((p) => {
      const qid = PCDoc._fonarQid(p.n);
      const marcados = prof
        ? Array.from(document.querySelectorAll(`input[name="fonar_${qid}"]:checked`)).map((e) => +e.value)
        : [];
      h += P(`<strong>${E(p.n)}${p.n.includes('.') ? '' : '.'} ${E(p.t)}</strong>`, '4pt');
      h += P(p.o.map((o, i) => {
        const op = PCDoc._fonarOpt(o);
        const on = marcados.includes(i);
        let txt = E(op.l);
        if (op.spec) {
          const spec = prof ? val(`fonar_${qid}_spec${i}`) : '';
          if (op.fmt === 'paren') txt += spec ? ` (${spec.toUpperCase()})` : (on ? '' : '');
          else txt += ' ' + (spec || '_____');
        }
        return `(${on ? 'X' : '&nbsp;'}) ${txt}`;
      }).join('<br>'), '12pt');
    });
  });

  const nomeV = v.nomeVitima ? v.nomeVitima.toUpperCase() : '';
  h += P(`<strong>Declaro, para os fins de direito, que as informações supra são verídicas e foram prestadas por mim${nomeV ? ', ' + nomeV : ''}.</strong>`, '10pt');
  h += P('<strong>Assinatura da Vítima/terceiro comunicante:</strong> ______________________________________________', '16pt');

  const qp = prof ? document.querySelector('input[name="fonar_qp"]:checked')?.value : null;
  h += P('<strong>PARA PREENCHIMENTO PELO PROFISSIONAL:</strong>', '4pt');
  h += P(FONAR_PROFISSIONAL.map((t, i) => `(${String(i) === qp ? 'X' : '&nbsp;'}) ${E(t)}`).join('<br>'), '16pt');

  h += `<p style="margin:0 0 4pt;text-align:center"><strong>PARTE II</strong></p>`;
  h += `<p style="margin:0 0 12pt;text-align:center"><strong>(PREENCHIMENTO EXCLUSIVO POR PROFISSIONAL CAPACITADO)</strong></p>`;
  FONAR_PARTE2.forEach((t, i) => {
    const resp = prof ? val('fonar_p' + i).replace(/\n/g, '<br>') : '';
    h += P(`<strong>${E(t)}</strong>${resp ? '<br>' + resp : blank}`, '12pt');
  });
  const conc = prof ? document.querySelector('input[name="fonar_concordou"]:checked')?.value : '';
  const porque = prof ? val('fonar_porque') : '';
  h += P(`<strong>A vítima concordou com os encaminhamentos?</strong><br>Sim (${conc === 'Sim' ? 'X' : '&nbsp;'})<br>Não (${conc === 'Não' ? 'X' : '&nbsp;'}). Por que? ${porque || (conc === 'Não' ? '' : '')}${!porque ? blank : ''}`);

  const bo = v.boletim ? `<p style="margin:0 0 10pt">BO Nº: ${v.boletim}</p>` : '';
  const html = PCDoc._docHtml(u, PCSP_DOCS.fonar.tituloDocumento, bo + h);
  PCDoc._lastHtml = html;
  PCDoc._lastDoc = PCSP_DOCS.fonar;
  PCDoc._fonarParaMPU = prof ? PCDoc._fonarMapearMPU(u) : null;

  const prev = document.getElementById('pcdocPreview');
  const out = document.getElementById('pcdocOutput');
  if (prev) prev.innerHTML = html;
  if (out) { out.classList.remove('hidden'); setTimeout(() => out.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
};


// ══════════════════════════════════════════════════════════════
// FONAR → TERMO DE PEDIDO DE MPU
// Perguntas equivalentes:
//   MPU 2  (filho fruto da relação)          ← FONAR 16.a + 16.b
//   MPU 4  (comunicação de fatos anteriores) ← FONAR 7.a + 7.b
//   MPU 5  (pensou em separar-se)            ← FONAR 15
//   MPU 8  (condições econômicas)            ← FONAR 26
//   MPU 9  (álcool ou drogas)                ← FONAR 9
//   MPU 11 (ainda vivem juntos)              ← FONAR Parte II (reside com o agressor)
//   MPU 13 (a quem pertence a casa)          ← FONAR 25
//   MPU 17 (risco de vida/integridade)       ← FONAR 1 + 13
// Também: nº do BO, nomes da vítima e do autor e a unidade.
// ══════════════════════════════════════════════════════════════
PCDoc._fonarPergunta = function (n) {
  for (const b of FONAR_BLOCOS) for (const p of b.perguntas) if (p.n === n) return p;
  return null;
};

PCDoc._fonarMapearMPU = function (u) {
  const raw = (id) => (document.getElementById(id)?.value || '').trim();
  const marc = (n) => Array.from(document.querySelectorAll(`input[name="fonar_${PCDoc._fonarQid(n)}"]:checked`)).map((e) => +e.value);
  const spec = (n, i) => raw(`fonar_${PCDoc._fonarQid(n)}_spec${i}`);
  const juntar = (arr) => (arr.length < 2 ? arr[0] || '' : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1]);
  const c = {};

  c.boletim = raw('fonar_boletim');
  c.vitNome = raw('fonar_nomeVitima');
  c.autNome = raw('fonar_nomeAgressor');

  // 2. Há filho, fruto da relação?  ← 16.a + 16.b
  const f = marc('16.a');
  const faixas = marc('16.b').map((i) => PCDoc._fonarPergunta('16.b').o[i]);
  const faixaTxt = faixas.length ? `, na faixa etária de ${juntar(faixas)}` : '';
  const qtd = (i, sing, plur) => { const q = spec('16.a', i); return q ? `${q} ${/^0*1$/.test(q) ? sing : plur}` : plur; };
  if (f.includes(0) && f.includes(1)) c.q2 = `Sim. A vítima possui ${qtd(0, 'filho', 'filhos')} com o ofensor e ${qtd(1, 'filho', 'filhos')} de outro relacionamento${faixaTxt}`;
  else if (f.includes(0)) c.q2 = `Sim. A vítima possui ${qtd(0, 'filho', 'filhos')} com o ofensor${faixaTxt}`;
  else if (f.includes(1)) c.q2 = `Não. A vítima possui ${qtd(1, 'filho', 'filhos')} de outro relacionamento${faixaTxt}`;
  else if (f.includes(2)) c.q2 = 'Não. A vítima não possui filhos';

  // 4. Comunicação de fatos anteriores?  ← 7.a (+ 7.b)
  const r7a = marc('7.a'), r7b = marc('7.b');
  if (r7a.includes(0)) c.q4 = 'Sim. A vítima informou já ter registrado ocorrência ou pedido medida protetiva contra o ofensor' + (r7b.includes(0) ? ', que já descumpriu medida protetiva anteriormente' : '');
  else if (r7a.includes(1)) c.q4 = 'Não';

  // 5. Já pensou em separar-se?  ← 15
  const r15 = marc('15');
  if (r15.includes(0)) c.q5 = 'Sim. A vítima se separou recentemente do ofensor, ou tentou ou manifestou intenção de se separar';
  else if (r15.includes(1)) c.q5 = 'Não';

  // 8. Condições econômicas?  ← 26
  const r26 = marc('26');
  if (r26.includes(0)) c.q8 = 'Não. A vítima se declarou dependente financeiramente do ofensor';
  else if (r26.includes(1)) c.q8 = 'Aparentemente possui condições econômicas de suportar a separação, uma vez que declarou não ser dependente financeiramente do ofensor';

  // 9. Álcool ou drogas?  ← 9
  const r9 = marc('9');
  const usos = [[0, 'álcool'], [1, 'drogas'], [2, 'medicamentos']].filter(([i]) => r9.includes(i)).map(([, t]) => t);
  if (usos.length) c.q9 = `Sim. A vítima informou uso abusivo de ${juntar(usos)}`;
  else if (r9.includes(3)) c.q9 = 'Não';
  else if (r9.includes(4)) c.q9 = 'A vítima não soube informar';

  // 11. As partes ainda estão vivendo juntas?  ← Parte II (reside com o agressor)
  const p5 = raw('fonar_p4');
  if (p5) c.q11 = p5;

  // 13. A quem pertence a casa?  ← 25
  const r25 = marc('25');
  if (r25.includes(0)) c.q13 = 'Imóvel próprio';
  else if (r25.includes(1)) c.q13 = 'Imóvel alugado';
  else if (r25.includes(2)) c.q13 = 'Imóvel cedido' + (spec('25', 2) ? ` por ${spec('25', 2)}` : '');

  // 17. Risco de vida ou à integridade física?  ← 1 (+ 13)
  const r1 = marc('1'), r13 = marc('13');
  const meios = [];
  if (r1.includes(0)) meios.push('utilizando arma de fogo');
  if (r1.includes(1)) meios.push('utilizando faca');
  if (r1.includes(2)) meios.push('de outra forma' + (spec('1', 2) ? ` (${spec('1', 2).toLowerCase()})` : ''));
  const arma = [];
  if (r13.includes(0)) arma.push('já usou arma de fogo contra a vítima');
  if (r13.includes(1)) arma.push('já ameaçou usar arma de fogo');
  if (r13.includes(2)) arma.push('tem fácil acesso a arma de fogo');
  if (meios.length || arma.length) {
    const partes = [];
    if (meios.length) partes.push(`o ofensor já ameaçou a vítima ou familiar ${juntar(meios)}`);
    if (arma.length) partes.push(`${meios.length ? 'e ' : 'o ofensor '}${juntar(arma)}`);
    c.q17 = 'Sim. Segundo a vítima, ' + partes.join(' ');
  }

  Object.keys(c).forEach((k) => { if (!c[k]) delete c[k]; });
  return { campos: c, unidade: u ? { dept_raw: u.dept_raw, nome: u.nome, div: u.div || '' } : null };
};

PCDoc.abrirMPUdoFONAR = function () {
  const dados = PCDoc._fonarParaMPU;
  if (!dados) { if (typeof showToast === 'function') showToast('Gere o FONAR antes.'); return; }
  PCDoc.close();
  PCDoc.open('termoMPU');

  // mesma unidade escolhida no FONAR
  const un = dados.unidade, dept = document.getElementById('pcdocDept');
  if (un && dept) {
    dept.value = un.dept_raw;
    PCDoc._onDeptChange();
    const idx = (PCDoc._unitListRef || []).findIndex((x) => x.nome === un.nome && (x.div || '') === un.div);
    if (idx >= 0) document.getElementById('pcdocUnit').value = String(idx);
  }

  let n = 0;
  Object.entries(dados.campos).forEach(([id, v]) => {
    const el = document.getElementById('pcdoc_' + id);
    if (el) { el.value = v; el.classList.add('campo-fonar'); n++; }
  });

  const body = document.getElementById('pcdocModalBody');
  const aviso = document.createElement('div');
  aviso.className = 'callout fonar-banner';
  aviso.innerHTML = (typeof icon === 'function' ? icon('info') : '') +
    `<span><strong>${n} ${n === 1 ? 'campo preenchido' : 'campos preenchidos'} a partir do FONAR.</strong> Confira as respostas. ` +
    `<span class="pendentes-txt"></span></span>`;
  body.insertBefore(aviso, body.firstChild);
  PCDoc._marcarPendentes(aviso.querySelector('.pendentes-txt'));
  body.scrollTop = 0;
};

// Destaca em vermelho claro os campos ainda vazios (some ao preencher)
PCDoc._marcarPendentes = function (contador) {
  const body = document.getElementById('pcdocModalBody');
  const campos = Array.from(body.querySelectorAll('input[type="text"], textarea, select'))
    .filter((el) => !el.closest('.hidden') && el.id !== 'pcdocDept');
  const grupo = body.querySelector('input[name="pcdoc_medidas"]')?.closest('fieldset');
  const atualizar = () => {
    let falta = 0;
    campos.forEach((el) => {
      const vazio = !String(el.value || '').trim();
      el.classList.toggle('campo-pendente', vazio);
      if (vazio) falta++;
    });
    if (grupo) {
      const nenhuma = !grupo.querySelector('input:checked');
      grupo.classList.toggle('grupo-pendente', nenhuma);
      if (nenhuma) falta++;
    }
    if (contador) {
      contador.textContent = falta
        ? `Faltam ${falta} ${falta === 1 ? 'item' : 'itens'}, destacados em vermelho.`
        : 'Todos os campos foram preenchidos.';
    }
  };
  campos.forEach((el) => { el.addEventListener('input', atualizar); el.addEventListener('change', atualizar); });
  if (grupo) grupo.addEventListener('change', atualizar);
  atualizar();
};
