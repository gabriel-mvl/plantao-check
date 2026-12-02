/* ============================================================
   Modelos adicionais: Vida pregressa (peça separada) e
   Auto de constatação preliminar (quesitos aos peritos).
   Depende de templates.js.
   ============================================================ */

(function () {
  const SIM_NAO = [{ value: 'sim', label: 'sim' }, { value: 'nao', label: 'não' }];
  const SIM_NAO_P = SIM_NAO.concat([{ value: 'prejudicado', label: 'prejudicado' }]);

  // Resposta no padrão da peça: "Sim." / "Não informado." (primeira letra maiúscula, ponto final)
  function A(v) {
    let s = String(v || '').trim();
    const map = { sim: 'Sim', nao: 'Não', prejudicado: 'Prejudicado' };
    if (!s) return 'Não informado.';
    s = map[s] || s;
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return /[.!?]$/.test(s) ? s : s + '.';
  }
  const B = (v) => '<strong>' + A(v) + '</strong>';

  // ── VIDA PREGRESSA — PEÇA SEPARADA ─────────────────────────
  TEMPLATES.vidaPregressaSeparada = {
    title: 'Vida Pregressa — peça separada',
    subtitle: 'Campos em branco saem como “Não informado”',
    renderAsHtml: true,
    fields: [
      { id: 'genero', label: 'Gênero do(a) conduzido(a)', type: 'select', options: [{ value: 'M', label: 'Masculino' }, { value: 'F', label: 'Feminino' }] },
      { id: 'nome', label: 'Nome', placeholder: 'Nome completo', required: false },
      { id: 'teveTutores', label: 'Teve tutores?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'viveuCompanhia', label: 'Viveu em sua companhia?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'instrucao', label: 'Qual o seu grau de instrução?', placeholder: 'Ex: ensino fundamental completo', required: false },
      { id: 'toxicos', label: 'Dá-se ao uso de bebidas alcoólicas ou outros tóxicos?', placeholder: 'Ex: sim, faz uso de bebidas alcoólicas e maconha', required: false },
      { id: 'internado', label: 'Já esteve internado em casa de tratamento de moléstias mentais ou congêneres?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'internacaoQuandoQual', label: 'Onde e quanto tempo?', placeholder: 'Ex: prejudicado', required: false },
      { id: 'estadoCivil', label: 'Qual o seu estado civil?', type: 'select', options: [
        { value: 'solteiro', label: 'solteiro(a)' }, { value: 'casado', label: 'casado(a)' },
        { value: 'unido estavelmente', label: 'unido(a) estavelmente' }, { value: 'separado de fato', label: 'separado(a) de fato' },
        { value: 'separado judicialmente', label: 'separado(a) judicialmente' }, { value: 'divorciado', label: 'divorciado(a)' },
        { value: 'viuvo', label: 'viúvo(a)' }, { value: 'nao declarado', label: 'não declarado' }] },
      { id: 'vidaConjugal', label: 'É harmônica ou não a vida conjugal?', type: 'radio', options: SIM_NAO_P, required: false },
      { id: 'temFilhos', label: 'Tem filhos?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'filhosQtd', label: 'Quantos?', placeholder: 'Ex: 02', required: false },
      { id: 'filhosIdade', label: 'Qual a idade?', placeholder: 'Ex: 03 e 06 anos', required: false },
      { id: 'filhosEstudam', label: 'Estudam?', placeholder: 'Ex: sim / não / não informado', required: false },
      { id: 'filhosTrabalham', label: 'Trabalham?', placeholder: 'Ex: não', required: false },
      { id: 'filhosDeficiencia', label: 'Possui algum dependente com deficiência?', type: 'radio', options: SIM_NAO_P, required: false },
      { id: 'responsavelFilhos', label: 'Nome do responsável pelos cuidados dos filhos', placeholder: 'Nome completo', required: false },
      { id: 'telResponsavel', label: 'Telefone de contato do responsável pelos filhos', placeholder: 'Ex: (11) 90000-0000', required: false },
      { id: 'endereco', label: 'Onde reside?', placeholder: 'Rua, nº, bairro, CEP, cidade/UF', required: false },
      { id: 'casa', label: 'A casa é própria ou alugada?', type: 'select', options: [
        { value: '', label: 'não informado' }, { value: 'própria', label: 'própria' }, { value: 'alugada', label: 'alugada' },
        { value: 'cedida', label: 'cedida' }, { value: 'prejudicado', label: 'prejudicado' }], required: false },
      { id: 'habitacaoColetiva', label: 'Trata-se de habitação coletiva?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'ondeTrabalha', label: 'Onde trabalha?', placeholder: 'Ex: nome da empresa', required: false },
      { id: 'ocupacao', label: 'Qual a ocupação que lhe compete?', placeholder: 'Ex: pintor', required: false },
      { id: 'bensImoveis', label: 'Possui bens imóveis?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'bensImoveisQtd', label: 'Quantos e qual o valor?', placeholder: 'Ex: prejudicado', required: false },
      { id: 'depositos', label: 'Possui depósito em bancos, caixas econômicas, apólices?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'salario', label: 'Se trabalha, quanto ganha?', placeholder: 'Ex: aproximadamente R$ 3.500,00 mensais', required: false },
      { id: 'desocupadoPorque', label: 'Se está desempregado(a), por quê?', placeholder: 'Ex: prejudicado', required: false },
      { id: 'desocupadoTempo', label: 'Quanto tempo (desempregado)?', placeholder: 'Ex: prejudicado', required: false },
      { id: 'recebeAjuda', label: 'Recebe ajuda de parentes, particulares ou de instituição beneficente?', type: 'radio', options: SIM_NAO, required: false },
      { id: 'socorreAlguem', label: 'Socorre alguém?', placeholder: 'Ex: não', required: false },
      { id: 'alcoolizado', label: 'Praticou o delito quando estava alcoolizado ou sob forte emoção?', placeholder: 'Ex: aparentemente sob efeito de bebida alcoólica', required: false },
    ],
    generate: function (f) {
      const masc = (f.genero || 'M') === 'M';
      const EC = {
        solteiro: ['solteiro', 'solteira'], casado: ['casado', 'casada'],
        'unido estavelmente': ['unido estavelmente', 'unida estavelmente'],
        'separado de fato': ['separado de fato', 'separada de fato'],
        'separado judicialmente': ['separado judicialmente', 'separada judicialmente'],
        divorciado: ['divorciado', 'divorciada'], viuvo: ['viúvo', 'viúva'], 'nao declarado': ['não declarado', 'não declarado'],
      };
      const estadoCivil = EC[f.estadoCivil] ? EC[f.estadoCivil][masc ? 0 : 1] : (f.estadoCivil || '');
      const L = (rot, val) => rot + ': ' + val + '<br>';
      return '<p style="text-align:center;margin:0 0 12pt"><strong>INFORMAÇÕES SOBRE A VIDA PREGRESSA</strong></p>' +
        '<p style="margin:0 0 10pt">Nome: ' + (f.nome ? f.nome.toUpperCase() : '________________________') + '</p>' +
        '<p style="margin:0;line-height:1.6">' +
        L('Teve tutores, Viveu em sua companhia', '<strong>' + A(f.teveTutores).replace(/\.$/, '') + '; ' + A(f.viveuCompanhia) + '</strong>') +
        L('Qual o seu grau de instrução', B(f.instrucao)) +
        L('Dá-se ' + (masc ? 'o indiciado' : 'a indiciada') + ' ao uso de bebidas alcoólicas ou outros tóxicos', B(f.toxicos)) +
        L('Já esteve ' + (masc ? 'internado' : 'internada') + ' em casa de tratamento de moléstias mentais ou congêneres', B(f.internado)) +
        L('Onde e quanto tempo', B(f.internacaoQuandoQual)) +
        L('Qual o seu estado civil', B(estadoCivil)) +
        L('É harmônica ou não a vida conjugal', B(f.vidaConjugal)) +
        'Tem filhos: ' + B(f.temFilhos) + ' Quantos: ' + B(f.filhosQtd) + ' Qual a idade: ' + B(f.filhosIdade) +
        ' Estudam: ' + B(f.filhosEstudam) + ' Trabalham: ' + B(f.filhosTrabalham) + '<br>' +
        L('Possui algum dependente com deficiência', B(f.filhosDeficiencia)) +
        L('Nome do responsável pelos cuidados dos filhos', B(f.responsavelFilhos ? f.responsavelFilhos.toUpperCase() : '')) +
        L('Telefone de contato do responsável pelos filhos', B(f.telResponsavel)) +
        L('Onde reside', B(f.endereco)) +
        'A casa é própria ou alugada: ' + B(f.casa) + ' Trata-se de habitação coletiva: ' + B(f.habitacaoColetiva) + '<br>' +
        L('Onde trabalha', B(f.ondeTrabalha)) +
        L('Qual a ocupação que lhe compete', B(f.ocupacao)) +
        L('Possui bens imóveis', B(f.bensImoveis)) +
        L('Quantos e qual o valor', B(f.bensImoveisQtd)) +
        L('Possui depósito em bancos, caixas econômicas, apólices', B(f.depositos)) +
        L('Se trabalha, quanto ganha', B(f.salario)) +
        'Se está ' + (masc ? 'desempregado' : 'desempregada') + ', por quê: ' + B(f.desocupadoPorque) + ' Quanto tempo: ' + B(f.desocupadoTempo) + '<br>' +
        L('Recebe ajuda de parentes, particulares ou de instituição beneficente', B(f.recebeAjuda)) +
        L('Socorre alguém', B(f.socorreAlguem)) +
        'Praticou o delito quando estava ' + (masc ? 'alcoolizado' : 'alcoolizada') + ' ou sob forte emoção: ' + B(f.alcoolizado) +
        '</p>';
    },
  };

  // Escolha do formato ao abrir "Vida pregressa"
  const VARIANTES_VP = [
    { key: 'vidaPregressa', label: 'Peça conjunta' },
    { key: 'vidaPregressaSeparada', label: 'Peça separada' },
  ];
  TEMPLATES.vidaPregressa.variants = VARIANTES_VP;
  TEMPLATES.vidaPregressaSeparada.variants = VARIANTES_VP;
  TEMPLATES.vidaPregressa.title = 'Vida Pregressa — peça conjunta (art. 6º, IX, CPP)';

  // ── AUTO DE CONSTATAÇÃO PRELIMINAR — QUESITOS ──────────────
  // gênero/número: f, m, fp (feminino plural), mp (masculino plural)
  const DROGAS = [
    ['cocaina', 'cocaína', 'f'],
    ['crack', 'crack', 'm'],
    ['maconha', 'maconha', 'f'],
    ['skunk', 'skunk', 'm'],
    ['haxixe', 'haxixe', 'm'],
    ['pasta_base', 'pasta base de cocaína', 'f'],
    ['maconha_sintetica', 'maconha sintética (K2/K4/K9)', 'f'],
    ['ecstasy', 'ecstasy (MDMA)', 'm'],
    ['lsd', 'LSD', 'm'],
    ['lanca', 'lança-perfume', 'm'],
    ['lolo', 'loló', 'm'],
    ['metanfetamina', 'metanfetamina', 'f'],
    ['heroina', 'heroína', 'f'],
    ['cetamina', 'cetamina', 'f'],
    ['ghb', 'GHB', 'm'],
    ['cogumelos', 'cogumelos alucinógenos', 'mp'],
    ['anabolizantes', 'anabolizantes', 'mp'],
  ];

  TEMPLATES.autoConstatacao = {
    title: 'Auto de Constatação Preliminar — quesitos',
    subtitle: 'Selecione as substâncias; o texto concorda em número e gênero',
    fields: [
      { id: 'drogas', label: 'Substância(s) examinada(s)', type: 'multiselect', options: DROGAS.map((d) => ({ value: d[0], label: d[1] })) },
      { id: 'outraNome', label: 'Outra substância (se não estiver na lista)', placeholder: 'Ex: clonazepam', required: false },
      { id: 'outraGenero', label: 'Como se escreve "a/o" para a outra substância?', type: 'select', options: [
        { value: 'f', label: 'à ... (feminino singular — ex.: à cetamina)' },
        { value: 'm', label: 'ao ... (masculino singular — ex.: ao crack)' },
        { value: 'fp', label: 'às ... (feminino plural — ex.: às anfetaminas)' },
        { value: 'mp', label: 'aos ... (masculino plural — ex.: aos cogumelos)' }], required: false },
    ],
    generate: function (f) {
      const sel = Array.isArray(f.drogas) ? f.drogas : [];
      const lista = DROGAS.filter((d) => sel.includes(d[0])).map((d) => [d[1], d[2]]);
      if (f.outraNome) lista.push([f.outraNome.trim(), f.outraGenero || 'f']);
      if (!lista.length) lista.push(['[SUBSTÂNCIA]', 'f']);

      const pl = lista.length > 1;
      const art = { f: 'à', m: 'ao', fp: 'às', mp: 'aos' };
      const juntar = (arr) => (arr.length < 2 ? arr[0] : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1]);
      const comArtigo = juntar(lista.map(([n, g]) => art[g] + ' ' + n));
      const semArtigo = juntar(lista.map(([n]) => n));

      if (!pl) {
        return 'a) A substância submetida ao exame assemelha-se, pelas suas características, ' + comArtigo + '?\n' +
          'Resposta: SIM, assemelha-se profundamente ' + comArtigo + ', dado o seu aspecto, odor próprio, inconfundível, resultando como positivo para ' + semArtigo + ', o que a torna imprópria para o consumo.\n\n' +
          'b) Tal substância, diante da opinião farmacológica, pode gerar dependência física ou psíquica?\n' +
          'Resposta: SIM, dependência física ou psíquica.\n\n' +
          'c) Qual o seu peso ou quantidade?\n' +
          'Resposta: Peso e quantidade conforme informado acima.';
      }
      return 'a) As substâncias submetidas ao exame assemelham-se, pelas suas características, ' + comArtigo + '?\n' +
        'Resposta: SIM, assemelham-se profundamente ' + comArtigo + ', respectivamente, dados os seus aspectos, odores próprios, inconfundíveis, resultando como positivas para ' + semArtigo + ', o que as torna impróprias para o consumo.\n\n' +
        'b) Tais substâncias, diante da opinião farmacológica, podem gerar dependência física ou psíquica?\n' +
        'Resposta: SIM, dependência física ou psíquica.\n\n' +
        'c) Quais os seus pesos ou quantidades?\n' +
        'Resposta: Pesos e quantidades conforme informado acima.';
    },
  };
})();
