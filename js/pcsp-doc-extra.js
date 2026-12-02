/* ============================================================
   Documentos adicionais: Termo de pedido de MPU e Liberação de
   corpo necropsiado.
   Depende de pcsp-doc.js. Os valores em `campos` já chegam
   escapados pelo motor (PCDoc._gerar).
   ============================================================ */

(function () {
  const ni = (v) => (v ? v : 'Não informado');
  const linha = (txt) => `<p style="margin:0 0 6pt;text-align:justify">${txt}</p>`;
  const assin = (nome, cargo, comLinha) => `
    <div style="margin-top:28pt;page-break-inside:avoid;break-inside:avoid">
      ${comLinha ? '<div style="border-top:1px solid #000;width:55%;margin-bottom:4pt"></div>' : ''}
      <div>${nome || '_______________________________'}</div>
      <div><strong>${cargo}</strong></div>
    </div>`;
  const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso);

  // ── TERMO DE PEDIDO DE CONCESSÃO DE MEDIDAS PROTETIVAS DE URGÊNCIA ──
  const MPU_PERGUNTAS = [
    { id: 'q1', t: 'As partes vivem juntas?', ph: 'Ex: Não', sub: { id: 'q1b', t: 'Se afirmativa a resposta, há quanto tempo?', ph: 'Ex: 3 anos / Não informado' } },
    { id: 'q2', t: 'Há filho, fruto da relação?', ph: 'Ex: Não. A vítima possui 2 filhos de outro relacionamento, de 0 a 11 anos' },
    { id: 'q3', t: 'Esta é a primeira agressão sofrida?', ph: 'Ex: Ao que consta, sim' },
    { id: 'q4', t: 'Já houve comunicação de fatos anteriores à Polícia Civil ou Polícia Militar, ao Ministério Público ou Poder Judiciário?', ph: 'Ex: Não' },
    { id: 'q5', t: 'A vítima já pensou em separar-se do ofensor?', ph: 'Ex: Sim', sub: { id: 'q5b', t: 'Se afirmativa a resposta, por que não o fez?', ph: 'Ex: Não informado' } },
    { id: 'q6', t: 'A vítima trabalha?', ph: 'Ex: Sim, diarista', sub: { id: 'q6b', t: 'Quanto ganha aproximadamente por mês?', ph: 'Ex: R$ 2.000,00' } },
    { id: 'q7', t: 'O ofensor trabalha?', ph: 'Ex: Sim', sub: { id: 'q7b', t: 'Quanto ganha aproximadamente por mês?', ph: 'Ex: R$ 3.000,00' } },
    { id: 'q8', t: 'A vítima tem condições econômicas de suportar a separação do casal ou necessita auxílio imediato?', ph: 'Ex: Aparentemente possui condições, não é dependente financeiramente do ofensor' },
    { id: 'q9', t: 'O ofensor é usuário frequente de bebidas alcoólicas ou drogas?', ph: 'Ex: Sim. A vítima informou uso de álcool e drogas' },
    { id: 'q10', t: 'O ofensor já foi preso criminalmente?', ph: 'Ex: Sim / Não / Não sabe' },
    { id: 'q11', t: 'Após a agressão de que se trata, as partes ainda estão vivendo juntas?', ph: 'Ex: Não' },
    { id: 'q12', t: 'A vítima ou agressor têm condições imediatas de se mudar para outra casa (parente, amigo etc.)?', ph: 'Ex: Não será necessário' },
    { id: 'q13', t: 'A quem pertence a casa onde a vítima e o ofensor vivem?', ph: 'Ex: Imóvel alugado' },
    { id: 'q14', t: 'A vítima apresenta ferimentos visíveis?', ph: 'Ex: Não. Foi atendida, sem lesões constatadas' },
    { id: 'q15', t: 'Há testemunhas do fato?', ph: 'Ex: Sim, uma familiar presenciou parte dos fatos' },
    { id: 'q16', t: 'A vítima deseja ver o agressor processado criminalmente em razão do fato?', ph: 'Ex: Sim' },
    { id: 'q17', t: 'A vítima corre risco de vida ou à integridade física?', ph: 'Ex: Sim. O ofensor a ameaçou de morte' },
    { id: 'q18', t: 'Existe ação de separação entre as partes?', ph: 'Ex: Não / Não se aplica' },
  ];

  const MPU_MEDIDAS = [
    'Afastamento do agressor do lar, domicilio ou local de convivência com a ofendida.',
    'Suspensão da posse ou restrição do porte de armas, com comunicação ao órgão competente, nos termos da Lei 10.826 de 22.12.03.',
    'Proibição de aproximação do agressor da ofendida, de seus familiares e das testemunhas, fixando o limite mínimo de distância entre estes e o agressor.',
    'Proibição de contato com a ofendida, seus familiares e testemunhas, por qualquer meio de comunicação.',
    'Proibição do agressor de frequentar lugares a fim de preservar a integridade física e psicológica da ofendida, dentre os quais o local de trabalho da vítima, sito ao local acima declinado.',
    'Restrição ou suspensão das visitas do agressor.',
    'Determinação de prestação de alimentos provisionais ou provisórios.',
    'Encaminhamento da ofendida e seus dependentes a programa oficial ou comunitário de proteção ou atendimento.',
    'Recondução da ofendida ao respectivo domicilio, após o afastamento do agressor.',
    'Solicita a requerente a guarda do(s) filho(s).',
    'Determinar a separação de corpos.',
    'Restituição de bens indevidamente subtraídos pelo agressor a ofendida.',
    'Proibição temporária para celebração de atos e contratos de compra e venda e locação de propriedade em comum, salvo expressa autorização judicial.',
    'Suspensão das procurações conferidas pela ofendida ao agressor.',
    'Prestação de caução provisoria, mediante deposito judicial, por perdas e danos materiais decorrentes da prática de violência domestica familiar contra a ofendida.',
    'Comparecimento do agressor a programas de recuperação e reeducação.',
    'Acompanhamento psicossocial do agressor, por meio de atendimento individual e/ou em grupo de apoio.',
  ];

  const mpuCampos = [
    { type: 'section', label: 'Atendimento' },
    { id: 'boletim', label: 'Nº do BO', placeholder: 'Ex: AB1234-1/2026' },
    { id: 'local', label: 'Local do atendimento', placeholder: 'Ex: Delegacia Central de Itu', prefill: 'unidadeNome', required: false },
    { id: 'delegado', label: 'Delegado(a) de Polícia', placeholder: 'Nome completo' },
    { type: 'section', label: 'Vítima' },
    { id: 'vitTrat', label: 'Tratamento', type: 'radio', options: ['Senhora', 'Senhor'], default: 'Senhora' },
    { id: 'vitNome', label: 'Nome da vítima', placeholder: 'Nome completo' },
    { id: 'vitEnd', label: 'Endereço da vítima', placeholder: 'Rua, nº, bairro, CEP, cidade - UF', required: false },
    { id: 'vitTel', label: 'Telefone(s) da vítima', placeholder: 'Ex: (11) 90000-0000', required: false },
    { type: 'section', label: 'Autor' },
    { id: 'autTrat', label: 'Tratamento', type: 'radio', options: ['Senhor', 'Senhora'], default: 'Senhor' },
    { id: 'autNome', label: 'Nome do(a) autor(a)', placeholder: 'Nome completo' },
    { id: 'autEnd', label: 'Endereço do(a) autor(a)', placeholder: 'Rua, nº, bairro, CEP, cidade - UF', required: false },
    { type: 'section', label: 'Questionário de atendimento', hint: 'Respostas em branco saem como "Não informado".' },
  ];
  MPU_PERGUNTAS.forEach((p, i) => {
    mpuCampos.push({ id: p.id, label: `${i + 1}. ${p.t}`, placeholder: p.ph, required: false });
    if (p.sub) mpuCampos.push({ id: p.sub.id, label: p.sub.t, placeholder: p.sub.ph, required: false });
  });
  mpuCampos.push(
    { type: 'section', label: 'Medidas protetivas solicitadas' },
    { id: 'medidas', label: 'Marque as medidas requeridas pela vítima', type: 'checks', options: MPU_MEDIDAS },
    { type: 'section', label: 'Assinatura' },
    { id: 'escrivao', label: 'Escrivão(ã) de Polícia', placeholder: 'Nome completo', prefill: 'perfilNome' },
    { id: 'cargoEscrivao', label: 'Cargo', type: 'select', default: 'Escrivão de Polícia', prefill: 'cargo',
      options: [{ value: 'Escrivão de Polícia', label: 'Escrivão de Polícia' }, { value: 'Escrivã de Polícia', label: 'Escrivã de Polícia' }] },
  );

  PCSP_DOCS.termoMPU = {
    id: 'termoMPU',
    icone: 'shield-check',
    titulo: 'Termo de Pedido de Medidas Protetivas',
    tituloDocumento: 'TERMO DE PEDIDO DE CONCESSÃO MED PROT URGÊNCIA',
    subtitulo: 'Lei Maria da Penha — arts. 12, III, e 22 a 24',
    campos: mpuCampos,
    gerar(c, u, ctx) {
      const end = PCDoc.helpers.fmtEndereco({ ...u, tel: '' });
      const local = c.local || u.nome;
      const marcadas = c.medidas || [];
      const medidasEsc = MPU_MEDIDAS.map((m) => PCDoc._escTxt(m));
      const resp = (id) => `<strong>${ni(c[id])}${/[.!?]$/.test(c[id] || '') ? '' : '.'}</strong>`;
      const perguntas = MPU_PERGUNTAS.map((p, i) => {
        let t = `${i + 1}. ${p.t} ${resp(p.id)}`;
        if (p.sub) t += ` ${p.sub.t} ${resp(p.sub.id)}`;
        return `<p style="margin:0 0 6pt 18pt;text-indent:-18pt;text-align:justify">${t}</p>`;
      }).join('');
      return `
        ${linha(`BO Nº: ${c.boletim}`)}
        <p style="text-align:center;margin:0 0 2pt">${PCDoc._escTxt(u.nome)}</p>
        <p style="text-align:center;margin:0 0 12pt">${PCDoc._escTxt(end)}</p>
        ${linha(`Aos ${ctx.dataExtenso}, nas dependências da ${local}, onde se encontrava o(a) Dr(a). ${c.delegado}, Delegado(a) de Polícia, comparecem`)}
        <p style="margin:10pt 0 2pt"><strong>VÍTIMA:</strong></p>
        ${linha(`${c.vitTrat || 'Senhora'} <strong>${c.vitNome}</strong>${c.vitEnd ? `, residente ${c.vitEnd}` : ''}${c.vitTel ? `, telefone(s) ${c.vitTel}` : ''}`)}
        <p style="margin:10pt 0 2pt"><strong>AUTOR:</strong></p>
        ${linha(`${c.autTrat || 'Senhor'} <strong>${c.autNome}</strong>${c.autEnd ? `, residente ${c.autEnd}` : ''}`)}
        <p style="margin:10pt 0 6pt;text-align:justify">Sendo que as declarações da vítima foram colhidas em termo próprio, anexo a estes autos, no qual a vítima manifestou expressamente o interesse em requerer medidas protetivas de urgência.</p>
        ${linha('Nada mais havendo a tratar, determinou a Autoridade que se encerrasse este termo, que segue devidamente assinado por ela, pela solicitante e por mim, escrivão(ã) que digitei.')}
        <p style="margin:12pt 0 8pt">QUESTIONÁRIO DE ATENDIMENTO</p>
        ${perguntas}
        <p style="margin:12pt 0 6pt;text-align:justify">Diante de tais fatos, a declarante solicita as medidas Protetivas de Urgência, conforme segue:</p>
        <p style="margin:0 0 10pt;text-align:justify">${medidasEsc.map((m) => `(${marcadas.includes(m) ? 'X' : '&nbsp;'}) ${m}`).join('<br>')}</p>
        ${linha('Seguem em anexo cópia do Boletim de Ocorrência e demais peças alusivas aos fatos.')}
        <p style="margin:12pt 0 0">${PCDoc._escTxt(u.mun || '')}, ${ctx.dataExtenso}</p>
        ${assin(c.delegado, 'Delegado(a) de Polícia')}
        ${assin(c.vitNome ? c.vitNome.toUpperCase() : '', 'Vítima', true)}
        ${assin(c.escrivao ? c.escrivao.toUpperCase() : '', c.cargoEscrivao || 'Escrivão de Polícia')}`;
    },
  };

  // ── LIBERAÇÃO DE CORPO NECROPSIADO ─────────────────────────
  // Layout idêntico ao modelo: página 1 (termo, com cabeçalho e rodapé da
  // unidade) e página 2 (autorização em tabela, em uma única folha, com o
  // brasão em marca d'água).
  const RELACOES = [
    'RELAÇÃO DE PARENTESCO, MESMO QUE REMOTO',
    'RELAÇÃO DE EMPREGO COM A VÍTIMA',
    'RELAÇÃO DE AMIZADE COM A VÍTIMA',
    'UNIÃO ESTÁVEL COM A VÍTIMA SEM REGISTRO EM CARTÓRIO',
  ];
  const OUTRA = 'OUTRA (especificar)';

  PCSP_DOCS.liberacaoCorpo = {
    id: 'liberacaoCorpo',
    icone: 'file-check',
    titulo: 'Liberação de Corpo Necropsiado',
    subtitulo: 'Termo de declarações + autorização — Portarias DGP-10 e 13/93',
    campos: [
      { type: 'section', label: 'Autoridade' },
      { id: 'delegado', label: 'Delegado(a) de Polícia', placeholder: 'Nome completo' },
      { id: 'escrivao', label: 'Escrivão(ã) de Polícia', placeholder: 'Nome completo', prefill: 'perfilNome' },
      { id: 'cargoEscrivao', label: 'Cargo', type: 'select', default: 'Escrivão de Polícia', prefill: 'cargo',
        options: [{ value: 'Escrivão de Polícia', label: 'Escrivão de Polícia' }, { value: 'Escrivã de Polícia', label: 'Escrivã de Polícia' }] },
      { type: 'section', label: 'Requerente' },
      { id: 'reqSexo', label: 'Sexo do(a) requerente', type: 'radio', options: ['Masculino', 'Feminino'], default: 'Masculino' },
      { id: 'reqNome', label: 'Nome do(a) requerente', placeholder: 'Nome completo' },
      { id: 'reqNac', label: 'Nacionalidade', placeholder: 'Ex: brasileiro(a)', required: false },
      { id: 'reqNat', label: 'Naturalidade', placeholder: 'Ex: Itu/SP', required: false },
      { id: 'reqPai', label: 'Nome do pai', placeholder: '', required: false },
      { id: 'reqMae', label: 'Nome da mãe', placeholder: '', required: false },
      { id: 'reqRG', label: 'RG', placeholder: 'Ex: 12.345.678-9 SSP/SP' },
      { id: 'reqNasc', label: 'Data de nascimento', placeholder: 'dd/mm/aaaa', required: false },
      { id: 'reqProf', label: 'Profissão', placeholder: '', required: false },
      { id: 'reqEnd', label: 'Endereço (digite o CEP para preencher)', type: 'address', required: false },
      { id: 'reqTel', label: 'Telefone', placeholder: 'Ex: (11) 90000-0000', required: false },
      { id: 'reqEmail', label: 'E-mail', placeholder: '', required: false },
      { id: 'vinculo', label: 'Declaração sobre parentesco, emprego ou amizade', placeholder: 'Ex: é filho do falecido' },
      { id: 'relacao', label: 'Demonstrou o requerente', type: 'radio', options: RELACOES.concat([OUTRA]), default: RELACOES[0], inline: false },
      { id: 'relacaoOutra', label: 'Se "outra", especifique', placeholder: 'Ex: RESPONSÁVEL LEGAL PELO SEPULTAMENTO', required: false },
      { type: 'section', label: 'Falecido(a)' },
      { id: 'cadNome', label: 'Nome completo', placeholder: '' },
      { id: 'cadRG', label: 'RG', placeholder: '', required: false },
      { id: 'cadNasc', label: 'Data de nascimento', placeholder: 'dd/mm/aaaa', required: false },
      { id: 'cadObito', label: 'Data do óbito', placeholder: 'dd/mm/aaaa' },
      { id: 'cadSexo', label: 'Sexo', type: 'select', options: [{ value: 'Masculino', label: 'Masculino' }, { value: 'Feminino', label: 'Feminino' }], required: false },
      { id: 'cadNac', label: 'Nacionalidade', placeholder: '', required: false },
      { id: 'cadNat', label: 'Naturalidade', placeholder: '', required: false },
      { id: 'cadPai', label: 'Nome do pai', placeholder: '', required: false },
      { id: 'cadMae', label: 'Nome da mãe', placeholder: '', required: false },
      { type: 'section', label: 'Registro e IML' },
      { id: 'numBO', label: 'Nº do BO', placeholder: 'Ex: AB1234-1/2026' },
      { id: 'natureza', label: 'Natureza do registro da morte', placeholder: 'Ex: Morte suspeita' },
      { id: 'dpObito', label: 'DP da área do óbito', placeholder: '', required: false },
      { id: 'dpRegistro', label: 'DP da área do registro', placeholder: '', prefill: 'unidadeNome', required: false },
      { id: 'imlNome', label: 'Unidade do IML onde se encontra o corpo', default: 'Núcleo de Perícias Médico Legais (NPML) de Sorocaba' },
      { id: 'imlEnd', label: 'Endereço e telefone do IML', default: 'Rua Comendador Abílio Soares, 380, Jardim América, Sorocaba - SP, CEP 18046-690. Telefone de contato: (15) 3222-0775', required: false },
    ],
    documento(c, u) {
      const E = PCDoc._escTxt;
      const fem = c.reqSexo === 'Feminino';
      const g = (m, f) => (fem ? f : m);
      const B = '__________';
      const v = (x) => x || B;
      const d = new Date();
      const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
      const filiacao = (pai, mae) => (pai || mae ? [pai, mae].filter(Boolean).join(' e ') : '');
      const brasao = typeof BRASAO_PCSP !== 'undefined' ? BRASAO_PCSP : '';
      const ARIAL = 'font-family:Arial,Helvetica,sans-serif;color:#000;';

      // ── Página 1: termo de declarações
      const cab = `
        <div style="display:flex;align-items:center;gap:4mm;${ARIAL}font-size:10pt;line-height:1.3">
          ${brasao ? `<img src="${brasao}" alt="" style="width:20mm;height:auto;flex-shrink:0" />` : ''}
          <div>
            <div>Secretaria da Segurança Pública</div>
            <div style="font-weight:bold">POLÍCIA CIVIL DO ESTADO DE SÃO PAULO</div>
            <div>${E(u.dept)}</div>
            ${u.div ? `<div>${E(u.div)}</div>` : ''}
            <div>${E(u.nome)}</div>
          </div>
        </div>
        <div style="border-top:1.5px solid #999;margin:4mm 0 8mm"></div>`;

      const P = (html) => `<p style="margin:0;text-align:justify;text-indent:12mm;line-height:1.75">${html}</p>`;
      const qualif = [
        c.reqNac || B, c.reqNat ? `natural de ${c.reqNat}` : B,
        `${g('filho', 'filha')} de ${filiacao(c.reqPai, c.reqMae) || B}`,
        `${g('portador', 'portadora')} da cédula de identidade nº ${v(c.reqRG)}`,
        `residente à ${v(c.reqEnd)}`, `telefone ${v(c.reqTel)}`, `endereço eletrônico ${v(c.reqEmail)}`,
      ].join(', ');
      const sig = (nome, cargo) => `<div style="margin-top:11mm"><div>${v(nome)}</div><div style="font-weight:bold">${cargo}</div></div>`;
      const termo = `
        <div style="flex:1;border:1px solid #000;padding:2mm 1.5mm;display:flex;flex-direction:column;${ARIAL}font-size:10pt">
          <div style="text-align:center;font-weight:bold;line-height:1.3;margin-bottom:7mm">TERMO DE DECLARAÇÕES PARA FINS DAS PORTARIAS DGP-10 E 13/93<br>(LIBERAÇÃO DE CORPO NECROPSIADO)</div>
          ${P(`Aos ${d.getDate()} dias do mês de ${meses[d.getMonth()]} de ${d.getFullYear()}, na sede da(o) ${E(u.nome)}, onde presente se achava o(a) Dr.(a) ${v(c.delegado)}, Delegado(a) de Polícia, aí comparece ${g('o Sr.', 'a Sra.')} <strong>${v(c.reqNome)}</strong>, ${qualif}, ${g('o qual', 'a qual')} se apresentou para a liberação do cadáver de ${v(c.cadNome)} junto ao <strong>${v(c.imlNome)}</strong>. ${g('Indagado', 'Indagada')} sobre a existência de parentesco com o(a) falecido(a), mesmo que remota, de emprego ou amizade, assim se manifestou: <strong>${v(c.vinculo)}</strong>.`)}
          ${P('Convencida a autoridade policial das declarações ofertadas, a mesma procederá, em documento próprio, a autorização para liberação do corpo, seguindo o mesmo assinado pelo escrivão de seu cargo. Nada mais havendo a tratar, determinou a autoridade policial o encerramento do presente.')}
          <div style="margin-top:12mm;line-height:1.35">
            ${sig(c.delegado, 'Delegado(a) de Polícia')}
            ${sig(c.reqNome, g('Interessado', 'Interessada'))}
            ${sig(c.escrivao, c.cargoEscrivao || 'Escrivão de Polícia')}
          </div>
        </div>`;
      const rod = `
        <div style="border-top:1.5px solid #999;margin-top:6mm;padding-top:2mm;text-align:center;${ARIAL}font-size:8pt;line-height:1.4">
          <div style="font-weight:bold">${E(u.nome)}</div>
          <div>${E(PCDoc.helpers.fmtEndereco(u))}</div>
        </div>`;

      // ── Página 2: autorização (tabela)
      const TD = `border:1px solid #000;padding:1.6mm 2mm;vertical-align:top;${ARIAL}font-size:8pt;line-height:1.3;background:transparent;`;
      const H = 'height:9.5mm;';
      const cel = (rot, val, span) => `<td${span ? ` colspan="${span}"` : ''} style="${TD}${H}"><strong>${rot}</strong>: ${val || ''}</td>`;
      const rel = RELACOES.map((r) => `(${c.relacao === E(r) ? 'X' : '&nbsp;&nbsp;'}) ${r}`);
      if (c.relacao === E(OUTRA)) rel.push(`(X) ${(c.relacaoOutra || B).toUpperCase()}`);
      const dataHoje = d.toLocaleDateString('pt-BR');
      const tabela = `
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;table-layout:fixed;position:relative;z-index:1">
          <colgroup><col style="width:33.33%"><col style="width:33.33%"><col style="width:33.34%"></colgroup>
          <tr><td colspan="3" style="${TD}text-align:center;font-size:10pt;font-weight:bold;padding:2mm">AUTORIZAÇÃO PARA LIBERAÇÃO DE CORPO NECROPSIADO<br>(artigo 3º da Portaria DGP-10/93 c/c Portaria DGP-13/93)</td></tr>
          <tr>${cel('DATA', dataHoje)}${cel('DP ÁREA DO ÓBITO', c.dpObito)}${cel('DP ÁREA DO REGISTRO', c.dpRegistro || E(u.nome))}</tr>
          <tr>${cel('REQUERENTE', c.reqNome, 3)}</tr>
          <tr>${cel('RG', c.reqRG)}${cel('DATA DE NASCIMENTO', c.reqNasc)}${cel('NATURALIDADE', c.reqNat)}</tr>
          <tr>${cel('FILIAÇÃO', filiacao(c.reqPai, c.reqMae), 3)}</tr>
          <tr>${cel('PROFISSÃO', c.reqProf, 3)}</tr>
          <tr>${cel('ENDEREÇO', c.reqEnd, 2)}${cel('TELEFONE', c.reqTel)}</tr>
          <tr>${cel('CADÁVER RECLAMADO (NOME COMPLETO)', c.cadNome, 3)}</tr>
          <tr>${cel('RG', c.cadRG)}${cel('DATA DE NASCIMENTO', c.cadNasc)}${cel('DATA DO ÓBITO', c.cadObito)}</tr>
          <tr>${cel('SEXO', c.cadSexo)}${cel('NACIONALIDADE', c.cadNac)}${cel('NATURALIDADE', c.cadNat)}</tr>
          <tr>${cel('FILIAÇÃO', filiacao(c.cadPai, c.cadMae), 3)}</tr>
          <tr><td colspan="3" style="${TD}font-size:9pt"><strong>UNIDADE DO IML ONDE SE ENCONTRA O CORPO</strong>:<br>${v(c.imlNome)}${c.imlEnd ? ' - ' + c.imlEnd : ''}</td></tr>
          <tr>${cel('Nº DO B.O.', c.numBO)}${cel('NATUREZA DO REGISTRO DA MORTE', c.natureza, 2)}</tr>
          <tr><td colspan="3" style="${TD}font-size:9pt"><strong>DEMONSTROU O REQUERENTE, CONFORME TERMO DE DECLARAÇÕES</strong>:<br>${rel.join('<br>')}</td></tr>
          <tr><td colspan="3" style="${TD}font-size:9pt">
            <div style="text-align:center;font-weight:bold;letter-spacing:.35em;margin-bottom:3mm">AUTORIZAÇÃO</div>
            <div style="text-align:justify">DIANTE DISSO, A AUTORIDADE POLICIAL AUTORIZOU A RETIRADA DO CORPO NECROPSIADO SUPRA DESCRITO, DESDE QUE OBSERVADAS, PELO INSTITUTO MÉDICO LEGAL - IML, TODAS AS FORMALIDADES ESPECIFICADAS NAS PORTARIAS DGP-10, DE 4 DE MAIO DE 1993 e DGP-13, DE 12 DE MAIO DE 1993.</div>
          </td></tr>
          <tr><td colspan="3" style="${TD}text-align:center">
            ASSINATURA DO REQUERENTE:
            <div style="border-bottom:1px solid #000;width:82%;margin:6mm auto 1mm"></div>
            <em>(CIENTE QUE A LIBERAÇÃO DO CORPO SÓ SE EFETIVARÁ QUANDO COMPROVADA A DECLARAÇÃO DO ÓBITO ONDE CONSTE O CARTÓRIO)</em>
          </td></tr>
          <tr><td colspan="3" style="${TD}text-align:center">
            <div style="font-weight:bold;margin-bottom:2.5mm">DESPACHO DA AUTORIDADE POLICIAL</div>
            JUNTE-SE AO PRESENTE O TERMO DECLARAÇÕES DO REQUERENTE, FIRMADO POR 2 (DUAS) TESTEMUNHAS, ELEVANDO-SE TUDO, APÓS, AO ALVEDRIO DO EXMO. SR. DELEGADO DE POLÍCIA TITULAR
          </td></tr>
          <tr><td colspan="3" style="${TD}text-align:center;padding-top:5mm;padding-bottom:2mm">
            ${c.delegado ? c.delegado.toUpperCase() : 'NOME DO DELEGADO'}<br><strong>Delegado(a) de Polícia de Serviço</strong>
          </td></tr>
        </table>`;
      const marca = brasao
        ? `<img src="${brasao}" alt="" style="position:absolute;left:50%;top:47%;transform:translate(-50%,-50%);width:150mm;opacity:.11;z-index:0;pointer-events:none" />`
        : '';

      const PAGE = 'position:relative;width:186mm;min-height:270mm;box-sizing:border-box;display:flex;flex-direction:column;background:#fff;';
      const css = `<style>
        @page { size: A4; margin: 12mm; }
        @media print {
          body { padding: 0 !important; }
          .lib-pg { height: 272mm !important; min-height: 0 !important; overflow: hidden; break-after: page; page-break-after: always; }
          .lib-pg:last-child { break-after: auto; page-break-after: auto; }
          .lib-sep { display: none !important; }
        }
      </style>`;
      const pagina1 = `<section class="lib-pg" style="${PAGE}">${cab}${termo}${rod}</section>`;
      const pagina2 = `<section class="lib-pg" style="${PAGE}padding-top:12mm">${marca}${tabela}</section>`;
      const html = `${css}<div data-page-width style="width:186mm;margin:0 auto">${pagina1}<div class="lib-sep" style="height:6mm;border-top:1px dashed #bbb;margin-top:6mm"></div>${pagina2}</div>`;
      return { html, copyHtml: `${cab}${termo}${rod}<br style="page-break-before:always">${tabela}` };
    },
  };
})();
