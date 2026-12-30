/**
 * Eletiva WEB · distribuição · passo 1 — backend (par com EletivaWEB.html)
 *
 * Correções deste passo:
 *  - Nenhuma senha, hash ou lista de admins/estudantes vai ao navegador
 *    antes do login. Senha de admin guardada só como hash SHA-256 com sal
 *    por usuário; login conferido no servidor; sessão por token no cache.
 *  - Estudante entra com RA + e-mail institucional cadastrado, conferidos
 *    no servidor, e recebe só os dados dele e as eletivas da turma dele.
 *  - Inscrição registra prioridades e NÃO consome vaga. A alocação é fase
 *    separada, em rodadas por prioridade, com lista de espera e remanejamento.
 *  - Escrita granular, linha a linha. Excluir vira inativar, preservando
 *    o histórico — nunca inscrição órfã silenciosa.
 *  - Confirmação por e-mail institucional via MailApp, com status gravado;
 *    falha de e-mail nunca bloqueia a inscrição nem o comprovante.
 *
 * A planilha é a do próprio módulo: este script fica vinculado a ela
 * (Extensões > Apps Script a partir da planilha). Nenhum ID embutido.
 */

var VERSAO = 'Eletiva WEB · distribuição · passo 1';
var SESSAO_SEGUNDOS = 6 * 60 * 60; // validade do token de admin

var ABAS = {
  Config: ['chave', 'valor'],
  Estudantes: ['ra', 'nome', 'turma', 'email', 'ativo', 'criadoEm', 'atualizadoEm'],
  Eletivas: ['id', 'titulo', 'categoria', 'professor', 'horarioDia', 'horarioInicio',
    'horarioFim', 'vagas', 'turmasPermitidas', 'descricao', 'objetivos', 'metodologia',
    'habilidades', 'cronogramaJson', 'videoUrl', 'imagemUrl', 'cor', 'ativo',
    'criadoEm', 'atualizadoEm'],
  Inscricoes: ['protocolo', 'ra', 'nome', 'turma', 'email', 'prioridadesJson', 'dataHora',
    'status', 'alocadoEletivaId', 'alocadoPrioridade', 'esperaPosicao', 'emailStatus',
    'emailDetalhe', 'remanejadoEm', 'remanejadoPor', 'observacao'],
  Admins: ['id', 'nome', 'usuario', 'sal', 'hash', 'ativo', 'master', 'criadoEm']
};

// Colunas que devem ficar como texto na planilha (data/hora e identificadores),
// para o Sheets não converter em data e quebrar a ponte com o navegador.
var COLUNAS_TEXTO = {
  ra: true, protocolo: true, dataHora: true, criadoEm: true, atualizadoEm: true,
  remanejadoEm: true, horarioInicio: true, horarioFim: true
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('EletivaWEB')
    .setTitle('Eletiva WEB — Inscrição em Eletivas')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ============================== base / abas ============================== */

function planilha_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/** Cria a aba se faltar e completa colunas que faltarem, sem apagar dados. */
function garantirAba_(nome) {
  var ss = planilha_();
  var aba = ss.getSheetByName(nome);
  if (!aba) aba = ss.insertSheet(nome);
  var colunas = ABAS[nome];
  var ultimaCol = Math.max(aba.getLastColumn(), 1);
  var cabecalho = aba.getRange(1, 1, 1, ultimaCol).getValues()[0]
    .map(function (v) { return String(v || '').trim(); });
  if (cabecalho.join('') === '') {
    aba.getRange(1, 1, 1, colunas.length).setValues([colunas]);
    return aba;
  }
  var faltam = colunas.filter(function (c) { return cabecalho.indexOf(c) === -1; });
  if (faltam.length) {
    aba.getRange(1, cabecalho.length + 1, 1, faltam.length).setValues([faltam]);
  }
  return aba;
}

function garantirAbas_() {
  Object.keys(ABAS).forEach(function (nome) { garantirAba_(nome); });
}

/** Converte qualquer valor de célula em texto seguro para a ponte. */
function txt_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return formatarDataHora_(v);
  return String(v).trim();
}

function formatarDataHora_(d) {
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

function agora_() {
  // Milissegundos incluídos: a ordem de inscrição desempata a alocação,
  // e duas inscrições no mesmo segundo não podem empatar.
  var d = new Date();
  var ms = String(d.getMilliseconds());
  while (ms.length < 3) ms = '0' + ms;
  return formatarDataHora_(d) + '.' + ms;
}

function ehAtivo_(v) {
  var s = txt_(v).toLowerCase();
  return s !== 'nao' && s !== 'não' && s !== 'false' && s !== '0' && s !== 'inativo';
}

/** Lê uma aba como lista de objetos (valores já em texto), com _linha. */
function lerTabela_(nome) {
  var aba = garantirAba_(nome);
  var valores = aba.getDataRange().getValues();
  if (!valores.length) return { aba: aba, cabecalho: ABAS[nome].slice(), linhas: [] };
  var cabecalho = valores[0].map(function (v) { return txt_(v); });
  var linhas = [];
  for (var i = 1; i < valores.length; i++) {
    var obj = { _linha: i + 1 };
    var vazia = true;
    for (var j = 0; j < cabecalho.length; j++) {
      if (!cabecalho[j]) continue;
      obj[cabecalho[j]] = txt_(valores[i][j]);
      if (obj[cabecalho[j]] !== '') vazia = false;
    }
    if (!vazia) linhas.push(obj);
  }
  return { aba: aba, cabecalho: cabecalho, linhas: linhas };
}

/** Escreve UMA linha (granular). Nunca regrava a tabela inteira. */
function escreverLinha_(tabela, numeroLinha, obj) {
  var valores = tabela.cabecalho.map(function (col) {
    if (!col) return '';
    var v = obj[col];
    if (v === null || v === undefined) return '';
    if (col === 'vagas' || col === 'alocadoPrioridade' || col === 'esperaPosicao') {
      var n = Number(v);
      return isNaN(n) ? '' : n;
    }
    return String(v);
  });
  var faixa = tabela.aba.getRange(numeroLinha, 1, 1, tabela.cabecalho.length);
  faixa.setValues([valores]);
  tabela.cabecalho.forEach(function (col, idx) {
    if (COLUNAS_TEXTO[col]) {
      tabela.aba.getRange(numeroLinha, idx + 1).setNumberFormat('@');
    }
  });
}

function acrescentarLinha_(tabela, obj) {
  var numeroLinha = tabela.aba.getLastRow() + 1;
  if (numeroLinha < 2) numeroLinha = 2;
  escreverLinha_(tabela, numeroLinha, obj);
  return numeroLinha;
}

function comTrava_(fn) {
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try { return fn(); } finally { trava.releaseLock(); }
}

/* ============================== configuração ============================== */

function lerConfig_() {
  var t = lerTabela_('Config');
  var cfg = {};
  t.linhas.forEach(function (l) { if (l.chave) cfg[l.chave] = l.valor || ''; });
  return {
    escolaNome: cfg.escolaNome || 'Portal de Eletivas',
    escolaLogo: cfg.escolaLogo || '',
    maxEscolhas: [2, 3].indexOf(Number(cfg.maxEscolhas)) >= 0 ? Number(cfg.maxEscolhas) : 3,
    inscricoesAbertas: cfg.inscricoesAbertas !== 'nao'
  };
}

function gravarConfig_(chave, valor) {
  var t = lerTabela_('Config');
  for (var i = 0; i < t.linhas.length; i++) {
    if (t.linhas[i].chave === chave) {
      escreverLinha_(t, t.linhas[i]._linha, { chave: chave, valor: valor });
      return;
    }
  }
  acrescentarLinha_(t, { chave: chave, valor: valor });
}

/* ============================== senha / sessão ============================== */

function hashSenha_(sal, senha) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, sal + ':' + senha, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    var v = (b + 256) % 256;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function novoSal_() { return Utilities.getUuid() + Utilities.getUuid(); }
function novoToken_() { return Utilities.getUuid() + Utilities.getUuid(); }

function criarSessao_(admin) {
  var token = novoToken_();
  CacheService.getScriptCache().put('sessao:' + token, JSON.stringify({
    id: admin.id, nome: admin.nome, usuario: admin.usuario,
    master: txt_(admin.master).toLowerCase() === 'sim'
  }), SESSAO_SEGUNDOS);
  return token;
}

/** Toda função administrativa passa por aqui. Sem token válido, recusa. */
function exigirAdmin_(token) {
  if (!token) throw new Error('Sessão expirada. Entre novamente.');
  var bruto = CacheService.getScriptCache().get('sessao:' + token);
  if (!bruto) throw new Error('Sessão expirada. Entre novamente.');
  return JSON.parse(bruto);
}

function adminsAtivos_() {
  return lerTabela_('Admins').linhas.filter(function (a) { return ehAtivo_(a.ativo); });
}

/* ============================== estado inicial / master ============================== */

/**
 * O que o navegador pode saber ANTES do login: só se falta criar o master
 * e a identidade visual da escola. Nenhuma lista, nenhum hash.
 */
function apiEstadoInicial() {
  garantirAbas_();
  var cfg = lerConfig_();
  return {
    versao: VERSAO,
    precisaMaster: adminsAtivos_().length === 0,
    escolaNome: cfg.escolaNome,
    escolaLogo: cfg.escolaLogo,
    maxEscolhas: cfg.maxEscolhas,
    inscricoesAbertas: cfg.inscricoesAbertas
  };
}

/** Primeiro acesso: cria o administrador master. Sem senha padrão no código. */
function apiCriarMaster(nome, usuario, senha) {
  nome = txt_(nome); usuario = txt_(usuario).toLowerCase(); senha = String(senha || '');
  if (!nome || !usuario) throw new Error('Informe nome e usuário do administrador.');
  if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  return comTrava_(function () {
    garantirAbas_();
    if (adminsAtivos_().length > 0) {
      throw new Error('Já existe administrador cadastrado. Use o login da coordenação.');
    }
    var sal = novoSal_();
    var admin = {
      id: 'adm-' + Utilities.getUuid().slice(0, 8), nome: nome, usuario: usuario,
      sal: sal, hash: hashSenha_(sal, senha), ativo: 'sim', master: 'sim',
      criadoEm: agora_()
    };
    acrescentarLinha_(lerTabela_('Admins'), admin);
    return { token: criarSessao_(admin), nome: admin.nome, master: true };
  });
}

function apiLoginAdmin(usuario, senha) {
  usuario = txt_(usuario).toLowerCase(); senha = String(senha || '');
  garantirAbas_();
  var admin = null;
  adminsAtivos_().forEach(function (a) {
    if (txt_(a.usuario).toLowerCase() === usuario) admin = a;
  });
  if (!admin || hashSenha_(admin.sal, senha) !== admin.hash) {
    throw new Error('Usuário ou senha incorretos.');
  }
  return {
    token: criarSessao_(admin), nome: admin.nome,
    master: txt_(admin.master).toLowerCase() === 'sim'
  };
}

function apiSairAdmin(token) {
  if (token) CacheService.getScriptCache().remove('sessao:' + token);
  return { ok: true };
}

/* ============================== estudante ============================== */

function buscarEstudante_(ra) {
  ra = txt_(ra);
  var achado = null;
  lerTabela_('Estudantes').linhas.forEach(function (e) {
    if (txt_(e.ra) === ra && ehAtivo_(e.ativo)) achado = e;
  });
  return achado;
}

/**
 * Confere RA + e-mail institucional no servidor.
 * Se o cadastro não tem e-mail, o estudante entra só com o RA (e pode
 * informar um e-mail para receber a confirmação) — ninguém fica de fora
 * por falta de e-mail; o comprovante na tela vale do mesmo jeito.
 */
function conferirEstudante_(ra, emailInformado) {
  var est = buscarEstudante_(ra);
  if (!est) throw new Error('RA não encontrado no cadastro da escola. Procure a coordenação.');
  var cadastrado = txt_(est.email).toLowerCase();
  var informado = txt_(emailInformado).toLowerCase();
  if (cadastrado && informado !== cadastrado) {
    throw new Error('O e-mail informado não confere com o e-mail institucional cadastrado para este RA.');
  }
  return { estudante: est, emailParaEnvio: cadastrado || informado };
}

function turmasDaEletiva_(el) {
  var bruto = txt_(el.turmasPermitidas);
  if (!bruto || bruto.toUpperCase() === 'TODAS') return null; // null = todas
  try {
    var lista = JSON.parse(bruto);
    if (Array.isArray(lista)) return lista.map(function (t) { return txt_(t); });
  } catch (e) { /* formato antigo separado por vírgula */ }
  return bruto.split(',').map(function (t) { return txt_(t); }).filter(Boolean);
}

function eletivaPermitida_(el, turma) {
  var turmas = turmasDaEletiva_(el);
  if (!turmas) return true;
  return turmas.some(function (t) {
    return t.toLowerCase() === txt_(turma).toLowerCase();
  });
}

function eletivaPublica_(el) {
  var cronograma = [];
  try { cronograma = JSON.parse(el.cronogramaJson || '[]'); } catch (e) { cronograma = []; }
  return {
    id: el.id, titulo: el.titulo, categoria: el.categoria, professor: el.professor,
    horarioDia: el.horarioDia, horarioInicio: el.horarioInicio, horarioFim: el.horarioFim,
    vagas: Number(el.vagas) || 0,
    turmasPermitidas: turmasDaEletiva_(el),
    descricao: el.descricao, objetivos: el.objetivos, metodologia: el.metodologia,
    habilidades: el.habilidades, cronograma: cronograma,
    videoUrl: el.videoUrl, imagemUrl: el.imagemUrl, cor: el.cor
  };
}

function inscricaoDoEstudante_(ra) {
  ra = txt_(ra);
  var achada = null;
  lerTabela_('Inscricoes').linhas.forEach(function (i) {
    if (txt_(i.ra) === ra) achada = i;
  });
  return achada;
}

function comprovante_(insc, eletivasPorId) {
  var prioridades = [];
  try { prioridades = JSON.parse(insc.prioridadesJson || '[]'); } catch (e) { prioridades = []; }
  return {
    protocolo: insc.protocolo, ra: insc.ra, nome: insc.nome, turma: insc.turma,
    dataHora: insc.dataHora, status: insc.status || 'inscrito',
    alocadoEletivaId: insc.alocadoEletivaId || '',
    alocadoTitulo: insc.alocadoEletivaId && eletivasPorId[insc.alocadoEletivaId]
      ? eletivasPorId[insc.alocadoEletivaId].titulo : '',
    alocadoPrioridade: Number(insc.alocadoPrioridade) || 0,
    esperaPosicao: Number(insc.esperaPosicao) || 0,
    emailStatus: insc.emailStatus || '',
    escolhas: prioridades.map(function (id, idx) {
      var el = eletivasPorId[id];
      return {
        prioridade: idx + 1, eletivaId: id,
        titulo: el ? el.titulo : id,
        professor: el ? el.professor : '',
        horario: el ? horarioTexto_(el) : ''
      };
    })
  };
}

function horarioTexto_(el) {
  var partes = [el.horarioDia, el.horarioInicio && el.horarioFim
    ? el.horarioInicio + ' às ' + el.horarioFim : (el.horarioInicio || '')];
  return partes.filter(Boolean).join(' · ');
}

function mapaEletivas_() {
  var mapa = {};
  lerTabela_('Eletivas').linhas.forEach(function (el) { mapa[el.id] = el; });
  return mapa;
}

/** Entrada do estudante: devolve SÓ os dados dele e as eletivas da turma. */
function apiEntrarEstudante(ra, email) {
  garantirAbas_();
  var conf = conferirEstudante_(ra, email);
  var est = conf.estudante;
  var cfg = lerConfig_();
  var eletivas = lerTabela_('Eletivas').linhas
    .filter(function (el) { return ehAtivo_(el.ativo) && eletivaPermitida_(el, est.turma); })
    .map(eletivaPublica_);
  var insc = inscricaoDoEstudante_(est.ra);
  return {
    estudante: { ra: est.ra, nome: est.nome, turma: est.turma, temEmail: !!txt_(est.email) },
    escolaNome: cfg.escolaNome, escolaLogo: cfg.escolaLogo,
    maxEscolhas: cfg.maxEscolhas, inscricoesAbertas: cfg.inscricoesAbertas,
    eletivas: eletivas,
    comprovante: insc ? comprovante_(insc, mapaEletivas_()) : null
  };
}

/** Comprovante consultável por RA + protocolo (sem precisar do e-mail). */
function apiConsultarComprovante(ra, protocolo) {
  garantirAbas_();
  var insc = inscricaoDoEstudante_(ra);
  if (!insc || txt_(insc.protocolo).toUpperCase() !== txt_(protocolo).toUpperCase()) {
    throw new Error('Comprovante não encontrado. Confira o RA e o protocolo.');
  }
  var cfg = lerConfig_();
  return {
    escolaNome: cfg.escolaNome, escolaLogo: cfg.escolaLogo,
    comprovante: comprovante_(insc, mapaEletivas_())
  };
}

/* ============================== inscrição + e-mail ============================== */

function gerarProtocolo_() {
  var existentes = {};
  lerTabela_('Inscricoes').linhas.forEach(function (i) { existentes[i.protocolo] = true; });
  var protocolo;
  do {
    protocolo = 'ELT-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  } while (existentes[protocolo]);
  return protocolo;
}

function enviarConfirmacao_(insc, eletivasPorId, escolaNome) {
  var destino = txt_(insc.email).toLowerCase();
  if (!destino) return { status: 'sem e-mail', detalhe: 'Estudante sem e-mail cadastrado/informado.' };
  var comp = comprovante_(insc, eletivasPorId);
  var linhas = comp.escolhas.map(function (c) {
    return c.prioridade + 'ª prioridade: ' + c.titulo +
      (c.professor ? ' (' + c.professor + (c.horario ? ' · ' + c.horario : '') + ')' : '');
  });
  var corpo = [
    'Olá, ' + insc.nome + '!',
    '',
    'Sua inscrição nas eletivas foi registrada.',
    '',
    'Turma: ' + insc.turma,
    'Protocolo: ' + insc.protocolo,
    'Data/hora: ' + insc.dataHora,
    '',
    'Suas prioridades:'
  ].concat(linhas).concat([
    '',
    'A inscrição registra suas prioridades; a vaga é definida depois, na',
    'alocação feita pela coordenação, respeitando as vagas de cada eletiva.',
    'Guarde o protocolo: com ele e seu RA você consulta o comprovante no sistema.',
    '',
    'Se algo estiver errado (nome, turma ou escolhas), procure a coordenação',
    'da escola informando o protocolo acima.',
    '',
    escolaNome
  ]).join('\n');
  try {
    MailApp.sendEmail(destino, 'Inscrição registrada — Eletivas (' + insc.protocolo + ')', corpo);
    return { status: 'enviado', detalhe: 'Enviado para ' + destino + ' em ' + agora_() };
  } catch (e) {
    return { status: 'falhou', detalhe: 'Falha ao enviar para ' + destino + ': ' + e.message };
  }
}

/**
 * Registra as prioridades. NÃO consome vaga: a vaga só existe depois da
 * alocação da coordenação. E-mail é tentado depois de gravar e nunca
 * bloqueia a inscrição.
 */
function apiInscrever(ra, email, escolhas) {
  garantirAbas_();
  var cfg = lerConfig_();
  if (!cfg.inscricoesAbertas) {
    throw new Error('As inscrições estão fechadas no momento. Procure a coordenação.');
  }
  var conf = conferirEstudante_(ra, email);
  var est = conf.estudante;
  escolhas = (escolhas || []).map(function (id) { return txt_(id); }).filter(Boolean);
  var disponiveis = lerTabela_('Eletivas').linhas.filter(function (el) {
    return ehAtivo_(el.ativo) && eletivaPermitida_(el, est.turma);
  }).length;
  var exigidas = Math.min(cfg.maxEscolhas, disponiveis);
  if (exigidas === 0) throw new Error('Nenhuma eletiva oferecida para a sua turma no momento.');
  if (escolhas.length !== exigidas) {
    throw new Error('Escolha exatamente ' + exigidas + ' eletiva(s), em ordem de prioridade.');
  }
  if (new Set(escolhas).size !== escolhas.length) {
    throw new Error('A mesma eletiva não pode ocupar duas prioridades.');
  }
  var eletivas = mapaEletivas_();
  escolhas.forEach(function (id) {
    var el = eletivas[id];
    if (!el || !ehAtivo_(el.ativo)) throw new Error('Uma das eletivas escolhidas não está mais disponível.');
    if (!eletivaPermitida_(el, est.turma)) {
      throw new Error('A eletiva "' + el.titulo + '" não é oferecida para a turma ' + est.turma + '.');
    }
  });

  return comTrava_(function () {
    var existente = inscricaoDoEstudante_(est.ra);
    if (existente) {
      throw new Error('Você já tem inscrição registrada (protocolo ' + existente.protocolo +
        '). Para corrigir, procure a coordenação.');
    }
    var insc = {
      protocolo: gerarProtocolo_(), ra: est.ra, nome: est.nome, turma: est.turma,
      email: conf.emailParaEnvio, prioridadesJson: JSON.stringify(escolhas),
      dataHora: agora_(), status: 'inscrito', alocadoEletivaId: '',
      alocadoPrioridade: '', esperaPosicao: '', emailStatus: '', emailDetalhe: '',
      remanejadoEm: '', remanejadoPor: '', observacao: ''
    };
    var tabela = lerTabela_('Inscricoes');
    var linha = acrescentarLinha_(tabela, insc);
    var envio = enviarConfirmacao_(insc, eletivas, cfg.escolaNome);
    insc.emailStatus = envio.status;
    insc.emailDetalhe = envio.detalhe;
    escreverLinha_(tabela, linha, insc);
    return {
      escolaNome: cfg.escolaNome, escolaLogo: cfg.escolaLogo,
      comprovante: comprovante_(insc, eletivas)
    };
  });
}

/* ============================== alocação ============================== */

/**
 * Calcula a alocação em rodadas: 1ª prioridade de todos, depois a 2ª de
 * quem não alocou, depois a 3ª. Dentro da rodada, ordem de inscrição.
 * Não grava nada — serve para a prévia e para a execução.
 */
function calcularAlocacao_() {
  var eletivas = lerTabela_('Eletivas').linhas.filter(function (el) { return ehAtivo_(el.ativo); });
  var porId = {};
  var vagasLivres = {};
  eletivas.forEach(function (el) {
    porId[el.id] = el;
    vagasLivres[el.id] = Math.max(0, Number(el.vagas) || 0);
  });
  var estudantesAtivos = {};
  lerTabela_('Estudantes').linhas.forEach(function (e) {
    if (ehAtivo_(e.ativo)) estudantesAtivos[txt_(e.ra)] = true;
  });
  var inscricoes = lerTabela_('Inscricoes').linhas
    .filter(function (i) { return estudantesAtivos[txt_(i.ra)]; })
    .sort(function (a, b) {
      if (a.dataHora !== b.dataHora) return a.dataHora < b.dataHora ? -1 : 1;
      return a.protocolo < b.protocolo ? -1 : 1;
    });
  var resultado = {}; // protocolo -> {status, eletivaId, prioridade, esperaPosicao}
  var maxPrioridade = 0;
  inscricoes.forEach(function (i) {
    var p = [];
    try { p = JSON.parse(i.prioridadesJson || '[]'); } catch (e) { p = []; }
    i._prioridades = p;
    if (p.length > maxPrioridade) maxPrioridade = p.length;
  });
  for (var rodada = 1; rodada <= maxPrioridade; rodada++) {
    inscricoes.forEach(function (i) {
      if (resultado[i.protocolo]) return;
      var id = i._prioridades[rodada - 1];
      if (id && porId[id] && vagasLivres[id] > 0) {
        vagasLivres[id]--;
        resultado[i.protocolo] = { status: 'alocado', eletivaId: id, prioridade: rodada, esperaPosicao: '' };
      }
    });
  }
  var posicao = 0;
  inscricoes.forEach(function (i) {
    if (!resultado[i.protocolo]) {
      posicao++;
      resultado[i.protocolo] = { status: 'lista de espera', eletivaId: '', prioridade: '', esperaPosicao: posicao };
    }
  });
  var porEletiva = eletivas.map(function (el) {
    var contagem = { eletivaId: el.id, titulo: el.titulo, vagas: Number(el.vagas) || 0, total: 0, porPrioridade: {} };
    inscricoes.forEach(function (i) {
      var r = resultado[i.protocolo];
      if (r && r.eletivaId === el.id) {
        contagem.total++;
        contagem.porPrioridade[r.prioridade] = (contagem.porPrioridade[r.prioridade] || 0) + 1;
      }
    });
    contagem.livres = contagem.vagas - contagem.total;
    return contagem;
  });
  return {
    inscricoes: inscricoes, resultado: resultado, porEletiva: porEletiva,
    totalInscritos: inscricoes.length,
    totalAlocados: inscricoes.filter(function (i) { return resultado[i.protocolo].status === 'alocado'; }).length,
    totalEspera: posicao
  };
}

function apiPreviaAlocacao(token) {
  exigirAdmin_(token);
  garantirAbas_();
  var calc = calcularAlocacao_();
  return {
    totalInscritos: calc.totalInscritos, totalAlocados: calc.totalAlocados,
    totalEspera: calc.totalEspera, porEletiva: calc.porEletiva
  };
}

/** Grava a alocação linha a linha. Rodar de novo recalcula do zero, sem duplicar. */
function apiExecutarAlocacao(token) {
  var admin = exigirAdmin_(token);
  garantirAbas_();
  return comTrava_(function () {
    var calc = calcularAlocacao_();
    var tabela = lerTabela_('Inscricoes');
    calc.inscricoes.forEach(function (i) {
      var r = calc.resultado[i.protocolo];
      var copia = {};
      Object.keys(i).forEach(function (k) { if (k !== '_linha' && k !== '_prioridades') copia[k] = i[k]; });
      copia.status = r.status;
      copia.alocadoEletivaId = r.eletivaId;
      copia.alocadoPrioridade = r.prioridade;
      copia.esperaPosicao = r.esperaPosicao;
      copia.remanejadoEm = '';
      copia.remanejadoPor = '';
      copia.observacao = 'Alocação executada por ' + admin.nome + ' em ' + agora_();
      escreverLinha_(tabela, i._linha, copia);
    });
    return {
      totalInscritos: calc.totalInscritos, totalAlocados: calc.totalAlocados,
      totalEspera: calc.totalEspera, porEletiva: calc.porEletiva
    };
  });
}

/** Remanejamento manual: move para eletiva com vaga, registrando quem/quando. */
function apiRemanejar(token, ra, eletivaId) {
  var admin = exigirAdmin_(token);
  garantirAbas_();
  ra = txt_(ra); eletivaId = txt_(eletivaId);
  return comTrava_(function () {
    var eletivas = mapaEletivas_();
    var destino = eletivas[eletivaId];
    if (!destino || !ehAtivo_(destino.ativo)) throw new Error('Eletiva de destino não encontrada ou inativa.');
    var tabela = lerTabela_('Inscricoes');
    var insc = null;
    var ocupadas = 0;
    tabela.linhas.forEach(function (i) {
      if (txt_(i.ra) === ra) insc = i;
      if (i.status === 'alocado' && i.alocadoEletivaId === eletivaId && txt_(i.ra) !== ra) ocupadas++;
    });
    if (!insc) throw new Error('Inscrição não encontrada para este RA.');
    if (insc.alocadoEletivaId === eletivaId && insc.status === 'alocado') {
      throw new Error('O estudante já está alocado nesta eletiva.');
    }
    if (ocupadas >= (Number(destino.vagas) || 0)) {
      throw new Error('A eletiva "' + destino.titulo + '" não tem vaga livre para remanejamento.');
    }
    var prioridades = [];
    try { prioridades = JSON.parse(insc.prioridadesJson || '[]'); } catch (e) { prioridades = []; }
    var copia = {};
    Object.keys(insc).forEach(function (k) { if (k !== '_linha') copia[k] = insc[k]; });
    copia.status = 'alocado';
    copia.alocadoEletivaId = eletivaId;
    copia.alocadoPrioridade = prioridades.indexOf(eletivaId) >= 0
      ? prioridades.indexOf(eletivaId) + 1 : 0; // 0 = fora das prioridades (manual)
    copia.esperaPosicao = '';
    copia.remanejadoEm = agora_();
    copia.remanejadoPor = admin.nome;
    copia.observacao = 'Remanejado manualmente por ' + admin.nome + ' em ' + copia.remanejadoEm;
    escreverLinha_(tabela, insc._linha, copia);
    return { ok: true, titulo: destino.titulo };
  });
}

function apiReenviarEmail(token, protocolo) {
  exigirAdmin_(token);
  garantirAbas_();
  var tabela = lerTabela_('Inscricoes');
  var insc = null;
  tabela.linhas.forEach(function (i) {
    if (txt_(i.protocolo).toUpperCase() === txt_(protocolo).toUpperCase()) insc = i;
  });
  if (!insc) throw new Error('Inscrição não encontrada.');
  var copia = {};
  Object.keys(insc).forEach(function (k) { if (k !== '_linha') copia[k] = insc[k]; });
  var envio = enviarConfirmacao_(copia, mapaEletivas_(), lerConfig_().escolaNome);
  copia.emailStatus = envio.status;
  copia.emailDetalhe = envio.detalhe;
  escreverLinha_(tabela, insc._linha, copia);
  return { emailStatus: envio.status, emailDetalhe: envio.detalhe };
}

/* ============================== coordenação: dados ============================== */

/** Dados completos SÓ para admin com token válido. Nunca inclui sal/hash. */
function apiAdminDados(token) {
  var admin = exigirAdmin_(token);
  garantirAbas_();
  var cfg = lerConfig_();
  var eletivas = lerTabela_('Eletivas').linhas.map(function (el) {
    var pub = eletivaPublica_(el);
    pub.ativo = ehAtivo_(el.ativo);
    return pub;
  });
  var estudantes = lerTabela_('Estudantes').linhas.map(function (e) {
    return { ra: e.ra, nome: e.nome, turma: e.turma, email: e.email, ativo: ehAtivo_(e.ativo) };
  });
  var porId = mapaEletivas_();
  var inscricoes = lerTabela_('Inscricoes').linhas.map(function (i) {
    var c = comprovante_(i, porId);
    c.email = i.email;
    c.emailDetalhe = i.emailDetalhe;
    c.remanejadoEm = i.remanejadoEm;
    c.remanejadoPor = i.remanejadoPor;
    c.observacao = i.observacao;
    return c;
  });
  var admins = lerTabela_('Admins').linhas.map(function (a) {
    return {
      id: a.id, nome: a.nome, usuario: a.usuario,
      ativo: ehAtivo_(a.ativo), master: txt_(a.master).toLowerCase() === 'sim'
    };
  });
  var turmas = [];
  estudantes.forEach(function (e) {
    if (e.turma && turmas.indexOf(e.turma) === -1) turmas.push(e.turma);
  });
  turmas.sort();
  return {
    versao: VERSAO, adminNome: admin.nome, master: admin.master,
    config: cfg, eletivas: eletivas, estudantes: estudantes,
    inscricoes: inscricoes, admins: admins, turmas: turmas
  };
}

function apiSalvarConfig(token, dados) {
  exigirAdmin_(token);
  garantirAbas_();
  dados = dados || {};
  if (dados.escolaNome !== undefined) gravarConfig_('escolaNome', txt_(dados.escolaNome) || 'Portal de Eletivas');
  if (dados.escolaLogo !== undefined) gravarConfig_('escolaLogo', String(dados.escolaLogo || ''));
  if (dados.maxEscolhas !== undefined) {
    gravarConfig_('maxEscolhas', [2, 3].indexOf(Number(dados.maxEscolhas)) >= 0 ? String(Number(dados.maxEscolhas)) : '3');
  }
  if (dados.inscricoesAbertas !== undefined) {
    gravarConfig_('inscricoesAbertas', dados.inscricoesAbertas ? 'sim' : 'nao');
  }
  return lerConfig_();
}

/* ============================== coordenação: eletivas ============================== */

function apiSalvarEletiva(token, dados) {
  exigirAdmin_(token);
  garantirAbas_();
  dados = dados || {};
  if (!txt_(dados.titulo)) throw new Error('Informe o título da eletiva.');
  if (!(Number(dados.vagas) > 0)) throw new Error('Informe o número de vagas (maior que zero).');
  return comTrava_(function () {
    var tabela = lerTabela_('Eletivas');
    var existente = null;
    tabela.linhas.forEach(function (el) { if (dados.id && el.id === txt_(dados.id)) existente = el; });
    var turmas = dados.turmasPermitidas; // null = TODAS; lista = só essas turmas
    var registro = {
      id: existente ? existente.id : 'elt-' + Utilities.getUuid().slice(0, 8),
      titulo: txt_(dados.titulo), categoria: txt_(dados.categoria),
      professor: txt_(dados.professor), horarioDia: txt_(dados.horarioDia),
      horarioInicio: txt_(dados.horarioInicio), horarioFim: txt_(dados.horarioFim),
      vagas: Number(dados.vagas),
      turmasPermitidas: Array.isArray(turmas) && turmas.length
        ? JSON.stringify(turmas.map(function (t) { return txt_(t); })) : 'TODAS',
      descricao: txt_(dados.descricao), objetivos: txt_(dados.objetivos),
      metodologia: txt_(dados.metodologia), habilidades: txt_(dados.habilidades),
      cronogramaJson: JSON.stringify(Array.isArray(dados.cronograma) ? dados.cronograma : []),
      videoUrl: txt_(dados.videoUrl), imagemUrl: txt_(dados.imagemUrl),
      cor: txt_(dados.cor) || 'verde',
      ativo: existente ? existente.ativo : 'sim',
      criadoEm: existente ? existente.criadoEm : agora_(),
      atualizadoEm: agora_()
    };
    if (existente) escreverLinha_(tabela, existente._linha, registro);
    else acrescentarLinha_(tabela, registro);
    return { id: registro.id };
  });
}

/** Inativa (não apaga): inscrições que apontam para ela continuam íntegras. */
function apiInativarEletiva(token, id, inativar) {
  exigirAdmin_(token);
  garantirAbas_();
  return comTrava_(function () {
    var tabela = lerTabela_('Eletivas');
    var alvo = null;
    tabela.linhas.forEach(function (el) { if (el.id === txt_(id)) alvo = el; });
    if (!alvo) throw new Error('Eletiva não encontrada.');
    var quantas = lerTabela_('Inscricoes').linhas.filter(function (i) {
      var p = [];
      try { p = JSON.parse(i.prioridadesJson || '[]'); } catch (e) { p = []; }
      return p.indexOf(alvo.id) >= 0 || i.alocadoEletivaId === alvo.id;
    }).length;
    var copia = {};
    Object.keys(alvo).forEach(function (k) { if (k !== '_linha') copia[k] = alvo[k]; });
    copia.ativo = inativar === false ? 'sim' : 'nao';
    copia.atualizadoEm = agora_();
    escreverLinha_(tabela, alvo._linha, copia);
    return {
      ok: true, inscricoesRelacionadas: quantas,
      aviso: quantas && inativar !== false
        ? 'Eletiva inativada preservando ' + quantas + ' inscrição(ões) relacionada(s). ' +
          'Ela sai do catálogo e da alocação; remaneje os estudantes se necessário.'
        : ''
    };
  });
}

/* ============================== coordenação: estudantes ============================== */

function apiSalvarEstudante(token, dados) {
  exigirAdmin_(token);
  garantirAbas_();
  dados = dados || {};
  var ra = txt_(dados.ra), nome = txt_(dados.nome), turma = txt_(dados.turma);
  var email = txt_(dados.email).toLowerCase();
  if (!ra || !nome || !turma) throw new Error('Informe RA, nome e turma do estudante.');
  if (email && email.indexOf('@') === -1) throw new Error('E-mail institucional inválido.');
  return comTrava_(function () {
    var tabela = lerTabela_('Estudantes');
    var existente = null;
    tabela.linhas.forEach(function (e) { if (txt_(e.ra) === ra) existente = e; });
    var registro = {
      ra: ra, nome: nome, turma: turma, email: email,
      ativo: existente ? existente.ativo : 'sim',
      criadoEm: existente ? existente.criadoEm : agora_(),
      atualizadoEm: agora_()
    };
    if (existente) escreverLinha_(tabela, existente._linha, registro);
    else acrescentarLinha_(tabela, registro);
    return { ra: ra, novo: !existente };
  });
}

/** Inativa (não apaga): a inscrição do estudante continua no histórico. */
function apiInativarEstudante(token, ra, inativar) {
  exigirAdmin_(token);
  garantirAbas_();
  return comTrava_(function () {
    var tabela = lerTabela_('Estudantes');
    var alvo = null;
    tabela.linhas.forEach(function (e) { if (txt_(e.ra) === txt_(ra)) alvo = e; });
    if (!alvo) throw new Error('Estudante não encontrado.');
    var temInscricao = !!inscricaoDoEstudante_(alvo.ra);
    var copia = {};
    Object.keys(alvo).forEach(function (k) { if (k !== '_linha') copia[k] = alvo[k]; });
    copia.ativo = inativar === false ? 'sim' : 'nao';
    copia.atualizadoEm = agora_();
    escreverLinha_(tabela, alvo._linha, copia);
    return {
      ok: true, temInscricao: temInscricao,
      aviso: temInscricao && inativar !== false
        ? 'Estudante inativado preservando a inscrição no histórico. ' +
          'Ele sai da próxima alocação; a vaga que ocupava só é liberada ao rodar a alocação de novo ou remanejar.'
        : ''
    };
  });
}

/**
 * Importação em massa: recebe só as linhas marcadas na prévia, confere
 * duplicados de novo no servidor e insere linha a linha.
 */
function apiImportarEstudantes(token, linhas) {
  exigirAdmin_(token);
  garantirAbas_();
  linhas = Array.isArray(linhas) ? linhas : [];
  return comTrava_(function () {
    var tabela = lerTabela_('Estudantes');
    var existentes = {};
    tabela.linhas.forEach(function (e) { existentes[txt_(e.ra)] = true; });
    var inseridos = 0, ignorados = [];
    linhas.forEach(function (l) {
      var ra = txt_(l.ra), nome = txt_(l.nome), turma = txt_(l.turma);
      var email = txt_(l.email).toLowerCase();
      if (!ra || !nome || !turma) { ignorados.push({ ra: ra, motivo: 'linha incompleta' }); return; }
      if (existentes[ra]) { ignorados.push({ ra: ra, motivo: 'RA já cadastrado' }); return; }
      acrescentarLinha_(lerTabela_('Estudantes'), {
        ra: ra, nome: nome, turma: turma, email: email.indexOf('@') >= 0 ? email : '',
        ativo: 'sim', criadoEm: agora_(), atualizadoEm: agora_()
      });
      existentes[ra] = true;
      inseridos++;
    });
    return { inseridos: inseridos, ignorados: ignorados };
  });
}

/* ============================== coordenação: admins ============================== */

function apiSalvarAdmin(token, dados) {
  var quem = exigirAdmin_(token);
  garantirAbas_();
  dados = dados || {};
  var nome = txt_(dados.nome), usuario = txt_(dados.usuario).toLowerCase();
  var senha = String(dados.senha || '');
  if (!nome || !usuario) throw new Error('Informe nome e usuário do administrador.');
  return comTrava_(function () {
    var tabela = lerTabela_('Admins');
    var existente = null;
    tabela.linhas.forEach(function (a) {
      if (dados.id && a.id === txt_(dados.id)) existente = a;
      else if (!dados.id && txt_(a.usuario).toLowerCase() === usuario) existente = a;
    });
    if (existente && !dados.id) throw new Error('Já existe administrador com este usuário.');
    if (!existente && senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
    if (existente && senha && senha.length < 6) throw new Error('A nova senha precisa ter pelo menos 6 caracteres.');
    var registro;
    if (existente) {
      registro = {};
      Object.keys(existente).forEach(function (k) { if (k !== '_linha') registro[k] = existente[k]; });
      registro.nome = nome;
      registro.usuario = usuario;
      if (senha) {
        registro.sal = novoSal_();
        registro.hash = hashSenha_(registro.sal, senha);
      }
      escreverLinha_(tabela, existente._linha, registro);
    } else {
      var sal = novoSal_();
      registro = {
        id: 'adm-' + Utilities.getUuid().slice(0, 8), nome: nome, usuario: usuario,
        sal: sal, hash: hashSenha_(sal, senha), ativo: 'sim', master: 'nao',
        criadoEm: agora_()
      };
      acrescentarLinha_(tabela, registro);
    }
    return { id: registro.id, criadoPor: quem.nome };
  });
}

function apiInativarAdmin(token, id, inativar) {
  var quem = exigirAdmin_(token);
  garantirAbas_();
  return comTrava_(function () {
    var tabela = lerTabela_('Admins');
    var alvo = null;
    tabela.linhas.forEach(function (a) { if (a.id === txt_(id)) alvo = a; });
    if (!alvo) throw new Error('Administrador não encontrado.');
    if (inativar !== false) {
      if (txt_(alvo.master).toLowerCase() === 'sim') {
        throw new Error('O administrador master não pode ser inativado.');
      }
      if (quem.id === alvo.id) throw new Error('Você não pode inativar a si mesmo.');
      if (adminsAtivos_().length <= 1) throw new Error('Mantenha ao menos um administrador ativo.');
    }
    var copia = {};
    Object.keys(alvo).forEach(function (k) { if (k !== '_linha') copia[k] = alvo[k]; });
    copia.ativo = inativar === false ? 'sim' : 'nao';
    escreverLinha_(tabela, alvo._linha, copia);
    return { ok: true };
  });
}
