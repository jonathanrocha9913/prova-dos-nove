// Testes do núcleo da sessão (Issue #14): arquivo + ajustes -> estado visível.
// Rodar: node --test testes/
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Extrai o núcleo do arquivo único do app, sem depender de navegador.
const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'sintese.html'), 'utf8');
const inicio = html.indexOf('/* NUCLEO_INICIO */');
const fim = html.indexOf('/* NUCLEO_FIM */');
assert.ok(inicio !== -1 && fim !== -1, 'marcadores do núcleo encontrados no HTML');
const marcador = '/* NUCLEO_INICIO */';
const Nucleo = new Function(html.slice(inicio + marcador.length, fim) + '; return Nucleo;')();

const csvFicticio = fs.readFileSync(path.join(__dirname, '..', 'dados', 'estudos-ficticios.csv'), 'utf8');

function importar(texto) {
  return Nucleo.importarCsv(texto);
}

// --- 1. Importação básica do CSV fictício ---------------------------------

test('importa o CSV fictício sem perder nenhuma linha', () => {
  const estado = importar(csvFicticio);
  const r = estado.resumo;
  assert.equal(r.registros, 10, '10 linhas de dados');
  assert.equal(r.achados, 10, '10 achados');
  assert.equal(r.estudos, 10, '10 estudos distintos');
  assert.equal(r.colunasReconhecidas, 18, '18 colunas reconhecidas');
  assert.equal(r.linhasPerdidas, 0, 'nenhuma linha perdida');
  assert.equal(r.linhasVazias, 0, 'nenhuma linha vazia');
  assert.equal(estado.achados.map(a => a.codigo).join(','),
    'A01,A02,A03,A04,A05,A06,A07,A08,A09,A10', 'códigos na ordem de importação');
});

test('FIC-09 ganha aviso de sem trecho literal e FIC-10 vai para Sem tema', () => {
  const estado = importar(csvFicticio);
  const fic09 = estado.achados.find(a => a.idEstudo === 'FIC-09');
  const fic10 = estado.achados.find(a => a.idEstudo === 'FIC-10');
  assert.equal(fic09.semTrechoLiteral, true, 'FIC-09 marcada como sem trecho literal');
  assert.equal(fic09.situacaoTrecho, 'resumo', 'FIC-09 classificada como resumo/paráfrase');
  assert.equal(fic10.temaChaves.length, 0, 'FIC-10 sem tema');
  assert.equal(fic10.tema, '', 'FIC-10 com tema vazio');
  const avisos = estado.resumo.avisos.map(a => a.mensagem).join('\n');
  assert.match(avisos, /FIC-09.*sem trecho literal/, 'aviso de FIC-09 registrado');
  assert.match(avisos, /FIC-10.*tema vazio/, 'aviso de FIC-10 registrado');
});

test('FIC-06 e FIC-08 são resultado nulo e não viram benefício', () => {
  const estado = importar(csvFicticio);
  const fic06 = estado.achados.find(a => a.idEstudo === 'FIC-06');
  const fic08 = estado.achados.find(a => a.idEstudo === 'FIC-08');
  assert.equal(fic06.resultadoNulo, true, 'FIC-06 resultado nulo (direção neutro)');
  assert.equal(fic08.resultadoNulo, true, 'FIC-08 resultado nulo (direção neutro)');
  assert.equal(fic06.direcao, 'neutro', 'direção preservada como neutro');
  // O aviso precisa aparecer na lista da importação (aceite manual da Issue #14)
  const avisosNulos = estado.resumo.avisos.filter(a => a.mensagem.includes('resultado nulo'));
  assert.ok(avisosNulos.some(a => a.mensagem.includes('FIC-06')), 'aviso de resultado nulo de FIC-06 na lista');
  assert.ok(avisosNulos.some(a => a.mensagem.includes('FIC-08')), 'aviso de resultado nulo de FIC-08 na lista');
  assert.ok(avisosNulos.every(a => a.campo === 'direcao'), 'aviso classificado no campo direcao');
});

test('campos com quebra de linha dentro de aspas não quebram o registro', () => {
  const comQuebra = 'autor_ano;resultado;tema\n' +
    '"Silva (2020); linha dois do campo";"Resultado A";Tema 1\n' +
    '"Souza (2021)";"Resultado\ncom quebra";Tema 2\n';
  const estado = importar(comQuebra);
  assert.equal(estado.resumo.achados, 2, '2 registros = 2 achados');
  const a1 = estado.achados[0];
  assert.equal(a1.linha, 2, 'linha da planilha do primeiro registro');
  assert.match(a1.autorAno, /linha dois do campo/, 'campo multilinha preservado');
  assert.equal(estado.achados[1].linha, 3, 'segundo registro na linha 3');
});

test('CSV com separador vírgula é reconhecido', () => {
  const comVirgula = 'autor_ano,resultado,tema\n"Silva (2020)","Resultado, com vírgula",Tema 1\n';
  const estado = importar(comVirgula);
  assert.equal(estado.resumo.achados, 1, '1 achado');
  assert.equal(estado.achados[0].resultado, 'Resultado, com vírgula', 'vírgula dentro de aspas preservada');
});

// --- 2. Campos obrigatórios e direção ------------------------------------

test('linha sem autor_ano ou sem resultado gera aviso, sem achado e sem descarte silencioso', () => {
  const texto = 'autor_ano;resultado;tema\n' +
    ';Resultado fantasma;Tema 1\n' +
    'Silva (2020);;Tema 1\n' +
    'Souza (2021);Resultado ok;Tema 1\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.achados, 1, 'só a linha válida virou achado');
  const avisos = estado.resumo.avisos;
  const avisoAutor = avisos.find(a => a.campo === 'autor_ano');
  const avisoResultado = avisos.find(a => a.campo === 'resultado');
  assert.ok(avisoAutor, 'aviso da linha sem autor_ano');
  assert.equal(avisoAutor.linha, 2, 'aviso aponta a linha 2');
  assert.ok(avisoResultado, 'aviso da linha sem resultado');
  assert.equal(avisoResultado.linha, 3, 'aviso aponta a linha 3');
});

test('direcao desconhecida vira não informado com aviso; achado é importado', () => {
  const texto = 'autor_ano;resultado;direcao\nSilva (2020);Resultado qualquer;melhorou muito\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.achados, 1, 'achado importado mesmo com direção inválida');
  assert.equal(estado.achados[0].direcao, 'não informado', 'direção exibida como não informado');
  assert.equal(estado.achados[0].direcaoInformada, false, 'marca de direção não informada');
  assert.ok(estado.resumo.avisos.some(a => a.campo === 'direcao'), 'aviso de direção registrado');
});

test('coluna obrigatória ausente impede a importação com mensagem clara', () => {
  assert.throws(
    () => importar('autor_ano;tema\nSilva (2020);Tema 1\n'),
    (erro) => erro.tipo === 'colunas-obrigatorias' &&
      erro.mensagem.includes('resultado') &&
      erro.faltantes.includes('resultado'),
    'mensagem diz qual coluna falta'
  );
});

// --- 3. Identidade do estudo ---------------------------------------------

test('mesmo autor_ano com id_estudo diferente vira dois estudos, com aviso', () => {
  const texto = 'id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Tema 1\n' +
    'E2;Silva (2020);Resultado dois;Tema 1\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.estudos, 2, 'dois estudos distintos');
  assert.equal(estado.resumo.achados, 2, 'nenhum achado fundido ou descartado');
  assert.ok(estado.resumo.avisos.some(a => a.mensagem.includes('id_estudo diferente')),
    'aviso de identidade divergente registrado');
  const estudo1 = estado.estudos.find(e => e.idEstudo === 'E1');
  const estudo2 = estado.estudos.find(e => e.idEstudo === 'E2');
  assert.notEqual(estudo1.chave, estudo2.chave, 'chaves de estudo diferentes');
});

test('linha sem id_estudo usa autor_ano e gera aviso de código ausente', () => {
  const texto = 'id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Tema 1\n' +
    ';Silva (2020);Resultado dois;Tema 1\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.estudos, 2, 'linha sem id é estudo próprio (autor_ano só)');
  assert.ok(estado.resumo.avisos.some(a => a.campo === 'id_estudo'),
    'aviso de código ausente registrado');
});

test('mesmo id_estudo com autor_ano diferente mantém os dois registros, com aviso', () => {
  const texto = 'id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Tema 1\n' +
    'E1;Souza (2019);Resultado dois;Tema 1\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.estudos, 2, 'dois registros mantidos');
  assert.ok(estado.resumo.avisos.some(a => a.mensagem.includes('autor_ano diferente')),
    'aviso de inconsistência registrado');
});

test('estudo com dois achados conta uma vez nas contagens', () => {
  const texto = 'id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Tema 1\n' +
    'E1;Silva (2020);Resultado dois;Tema 1\n' +
    'E2;Souza (2021);Resultado três;Tema 1\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.achados, 3, '3 achados');
  assert.equal(estado.resumo.estudos, 2, '2 estudos distintos');
  const vista = Nucleo.visao(estado);
  const tema1 = vista.grupos.find(g => g.nome === 'Tema 1');
  assert.equal(tema1.contagemAchados, 3, '3 achados no tema');
  assert.equal(tema1.contagemEstudos, 2, '2 estudos distintos no tema');
});

// --- 4. Temas e visão geral ----------------------------------------------

test('Sem tema é o primeiro grupo e aparece mesmo sem achados', () => {
  const estado = importar(csvFicticio);
  const vista = Nucleo.visao(estado);
  assert.equal(vista.grupos[0].chave, 'sem-tema', 'Sem tema sempre primeiro');
  const semTema = vista.grupos[0];
  assert.equal(semTema.contagemAchados, 1, 'FIC-10 em Sem tema');
  assert.equal(semTema.achados[0].idEstudo, 'FIC-10', 'é a FIC-10');
});

test('grupos por tema com contagens de achados e estudos distintos', () => {
  const estado = importar(csvFicticio);
  const vista = Nucleo.visao(estado);
  const pressao = vista.grupos.find(g => g.nome === 'Controle pressórico');
  assert.ok(pressao, 'grupo Controle pressórico existe');
  assert.equal(pressao.contagemAchados, 2, 'FIC-01 e FIC-05');
  assert.equal(pressao.contagemEstudos, 2, 'dois estudos distintos');
  const adesao = vista.grupos.find(g => g.nome === 'Adesão medicamentosa');
  assert.equal(adesao.contagemAchados, 2, 'FIC-02 e FIC-07');
});

test('filtros mostram só os achados com o aviso e não escondem os demais sem filtro', () => {
  const estado = importar(csvFicticio);
  // Sem filtro: todos visíveis
  let vista = Nucleo.visao(estado);
  assert.equal(vista.visiveis, 10, 'sem filtro, todos os 10 visíveis');

  // Filtro sem tema
  vista = Nucleo.visao(Nucleo.aplicarFiltros(estado, { semTrechoLiteral: false, semTema: true, resultadoNulo: false }));
  assert.equal(vista.visiveis, 1, 'filtro sem tema mostra 1');
  assert.equal(vista.grupos[0].contagemAchados, 1, 'FIC-10 no grupo Sem tema');

  // Filtro sem trecho literal
  vista = Nucleo.visao(Nucleo.aplicarFiltros(estado, { semTrechoLiteral: true, semTema: false, resultadoNulo: false }));
  assert.equal(vista.visiveis, 1, 'filtro sem trecho literal mostra 1 (FIC-09)');

  // Filtro resultado nulo
  vista = Nucleo.visao(Nucleo.aplicarFiltros(estado, { semTrechoLiteral: false, semTema: false, resultadoNulo: true }));
  assert.equal(vista.visiveis, 2, 'filtro resultado nulo mostra 2 (FIC-06 e FIC-08)');

  // Voltar ao sem filtro: nada escondido
  vista = Nucleo.visao(Nucleo.aplicarFiltros(estado, { semTrechoLiteral: false, semTema: false, resultadoNulo: false }));
  assert.equal(vista.visiveis, 10, 'remover filtro restaura os 10');
});

// --- 5. Correções da revisão de código -----------------------------------

test('contagem de estudos no topo reflete o conjunto visível com filtro ativo', () => {
  const estado = importar(csvFicticio);
  let vista = Nucleo.visao(estado);
  assert.equal(vista.estudosVisiveis, 10, 'sem filtro: 10 estudos visíveis');

  const comFiltro = Nucleo.aplicarFiltros(estado, { resultadoNulo: true });
  vista = Nucleo.visao(comFiltro);
  assert.equal(vista.visiveis, 2, '2 achados visíveis (FIC-06 e FIC-08)');
  assert.equal(vista.estudosVisiveis, 2, 'contagem de estudos acompanha o visível');
  assert.equal(vista.estudos, 10, 'total da sessão continua 10');
});

test('aplicarFiltros aceita só o filtro que muda e preserva os demais', () => {
  const estado = importar(csvFicticio);
  const um = Nucleo.aplicarFiltros(estado, { semTema: true });
  assert.equal(um.filtros.semTema, true, 'semTema ligado');
  assert.equal(um.filtros.semTrechoLiteral, false, 'semTrechoLiteral preservado');
  const dois = Nucleo.aplicarFiltros(um, { semTrechoLiteral: true });
  assert.equal(dois.filtros.semTema, true, 'semTema continua ligado');
  assert.equal(dois.filtros.semTrechoLiteral, true, 'semTrechoLiteral ligado');
  assert.equal(dois.filtros.resultadoNulo, false, 'resultadoNulo continua desligado');
});

test('obterEstudo devolve o estudo pela chave e null quando não existe', () => {
  const estado = importar(csvFicticio);
  const achado = estado.achados.find(a => a.idEstudo === 'FIC-03');
  const estudo = Nucleo.obterEstudo(estado, achado.estudoChave);
  assert.ok(estudo, 'estudo encontrado');
  assert.equal(estudo.idEstudo, 'FIC-03', 'é o estudo do achado');
  assert.equal(Nucleo.obterEstudo(estado, 'nao-existe'), null, 'chave desconhecida devolve null');
});

test('o núcleo exporta só o que a interface e os testes usam', () => {
  ['decodificarBytes', 'importarCsv', 'aplicarFiltros', 'visao', 'obterEstudo', 'descreverSituacao',
    'criarTema', 'renomearTema', 'excluirTema', 'vincularAchado', 'desvincularAchado',
    'temasDoAchado', 'avisosDoAchado', 'temasOrdenados', 'contagens']
    .forEach(nome => assert.equal(typeof Nucleo[nome], 'function', nome + ' exportada'));
  ['COLUNAS_CONHECIDAS', 'detectarSeparador', 'analisarCsv', 'buscarTema']
    .forEach(nome => assert.equal(Nucleo[nome], undefined, nome + ' não é API pública'));
});

test('descreverSituacao traduz os estados do trecho para o texto do app', () => {
  assert.equal(Nucleo.descreverSituacao('literal'), 'literal');
  assert.equal(Nucleo.descreverSituacao('ausente'), 'trecho ausente');
  assert.equal(Nucleo.descreverSituacao('resumo'), 'resumo/paráfrase');
});

// --- 6. Temas da sessão (Issue #17) ---------------------------------------

test('temas da planilha viram temas da sessão automaticamente', () => {
  const estado = importar(csvFicticio);
  const nomesPlanilha = [...new Set(estado.achados.map(a => a.tema).filter(t => t !== ''))];
  assert.equal(estado.temas.length, nomesPlanilha.length, 'um tema por nome distinto da planilha');
  const fic01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  assert.equal(fic01.temaChaves.length, 1, 'FIC-01 vinculada ao tema da planilha');
  assert.equal(fic01.temaChaves[0], 'controle pressorico', 'nome normalizado sem acento/maiúscula');
  assert.equal(Nucleo.temasDoAchado(estado, fic01)[0], 'Controle pressórico', 'exibição preserva o nome original');
  const fic10 = estado.achados.find(a => a.idEstudo === 'FIC-10');
  assert.equal(fic10.temaChaves.length, 0, 'FIC-10 sem vínculo');
  const cont = Nucleo.contagens(estado, 'controle pressorico');
  assert.equal(cont.achados, 2, 'FIC-01 e FIC-05 no tema');
  assert.equal(cont.estudos, 2, 'dois estudos distintos');
});

test('criar tema novo aparece vazio e aceita achado de Sem tema', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.criarTema(estado, 'Aderência digital');
  const chave = estado.temas.find(t => t.nome === 'Aderência digital').chave;
  let vista = Nucleo.visao(estado);
  const grupo = vista.grupos.find(g => g.chave === chave);
  assert.ok(grupo, 'tema criado aparece na visão');
  assert.equal(grupo.contagemAchados, 0, 'tema novo começa vazio');
  assert.equal(vista.grupos[0].chave, 'sem-tema', 'Sem tema continua primeiro');

  const fic10 = estado.achados.find(a => a.idEstudo === 'FIC-10');
  estado = Nucleo.vincularAchado(estado, fic10.codigo, chave);
  vista = Nucleo.visao(estado);
  assert.equal(vista.grupos[0].contagemAchados, 0, 'Sem tema vazio — mas continua visível');
  assert.equal(vista.grupos.find(g => g.chave === chave).contagemAchados, 1, 'achado movido para o tema');
  assert.equal(fic10.temaChaves.length, 1, 'FIC-10 não está mais sem tema');
  assert.equal(vista.total, 10, 'total geral não muda');
});

test('renomear tema reflete nos grupos e nos nomes dos achados', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.renomearTema(estado, 'controle pressorico', 'Pressão arterial');
  let vista = Nucleo.visao(estado);
  assert.ok(vista.grupos.some(g => g.nome === 'Pressão arterial'), 'grupo com nome novo');
  assert.ok(!vista.grupos.some(g => g.nome === 'Controle pressórico'), 'nome antigo some da visão');
  const fic01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  assert.deepEqual(Nucleo.temasDoAchado(estado, fic01), ['Pressão arterial'],
    'achado exibe o nome novo');

  // Renomear para nome já usado por outro tema é recusado (unicidade do nome).
  const nomeAntes = estado.temas.find(t => t.chave === 'pressao arterial').nome;
  estado = Nucleo.renomearTema(estado, 'pressao arterial', 'adesao medicamentosa');
  assert.equal(estado.temas.find(t => t.chave === 'pressao arterial').nome, nomeAntes,
    'renomeação recusada não altera o tema');
});

test('excluir tema move achados para Sem tema sem apagar nada', () => {
  let estado = importar(csvFicticio);
  const antes = estado.achados.length;
  estado = Nucleo.excluirTema(estado, 'controle pressorico');
  assert.ok(!estado.temas.some(t => t.chave === 'controle pressorico'), 'tema excluído da lista');
  const fic01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  const fic05 = estado.achados.find(a => a.idEstudo === 'FIC-05');
  assert.equal(fic01.temaChaves.length, 0, 'FIC-01 foi para Sem tema');
  assert.equal(fic05.temaChaves.length, 0, 'FIC-05 foi para Sem tema');
  assert.equal(estado.achados.length, antes, 'nenhum achado apagado');
  const vista = Nucleo.visao(estado);
  assert.equal(vista.total, 10, 'total continua 10');
  assert.equal(vista.grupos[0].chave, 'sem-tema', 'Sem tema é o primeiro grupo');
  assert.equal(vista.grupos[0].contagemAchados, 3, 'Sem tema com FIC-01, FIC-05 e FIC-10');
  assert.ok(!vista.grupos.some(g => g.nome === 'Controle pressórico'), 'grupo do tema some');
});

test('achado em dois temas mantém o mesmo código e não duplica', () => {
  let estado = importar(csvFicticio);
  const fic01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  estado = Nucleo.vincularAchado(estado, fic01.codigo, 'adesao medicamentosa');
  const vista = Nucleo.visao(estado);
  const pressao = vista.grupos.find(g => g.chave === 'controle pressorico');
  const adesao = vista.grupos.find(g => g.chave === 'adesao medicamentosa');
  assert.ok(pressao.achados.some(a => a.codigo === 'A01'), 'continua no tema original');
  assert.ok(adesao.achados.some(a => a.codigo === 'A01'), 'aparece também no segundo tema');
  assert.equal(pressao.contagemAchados, 2, 'contagem do tema original não muda');
  assert.equal(adesao.contagemAchados, 3, 'segundo tema inclui o achado');
  assert.equal(vista.total, 10, 'total geral não infla');
  assert.equal(estado.achados.length, 10, 'nenhum achado duplicado na sessão');
  assert.equal(vista.estudos, 10, 'estudos distintos não inflam');
  const soma = vista.grupos.reduce((s, g) => s + g.contagemAchados, 0);
  assert.ok(soma > vista.total, 'soma por tema excede o total: o total conta distintos');
});

test('criar tema não duplica nome existente nem usa nome reservado', () => {
  let estado = importar(csvFicticio);
  const antes = estado.temas.length;
  estado = Nucleo.criarTema(estado, 'CONTROLE PRESSORICO');
  assert.equal(estado.temas.length, antes, 'mesmo tema com outra caixa/acentos não duplica');
  estado = Nucleo.criarTema(estado, 'Sem tema');
  assert.equal(estado.temas.length, antes, 'nome reservado é recusado');
  estado = Nucleo.criarTema(estado, '   ');
  assert.equal(estado.temas.length, antes, 'nome vazio é recusado');
  estado = Nucleo.criarTema(estado, 'Novo tema');
  assert.equal(estado.temas.length, antes + 1, 'nome novo cria o tema');
});

test('contagens: estudo com dois achados no mesmo tema conta uma vez', () => {
  const comDois = importar('id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Tema X\n' +
    'E1;Silva (2020);Resultado dois;Tema X\n' +
    'E2;Souza (2021);Resultado três;Tema X\n');
  const cont = Nucleo.contagens(comDois, 'tema x');
  assert.equal(cont.achados, 3, 'três achados no tema');
  assert.equal(cont.estudos, 2, 'estudo com dois achados conta uma vez');
  const semTema = Nucleo.contagens(comDois, null);
  assert.equal(semTema.achados, 0, 'Sem tema vazio');
  assert.equal(semTema.estudos, 0, 'Sem tema sem estudos');
});

test('aviso de Sem tema deriva do estado atual e não fica obsoleto', () => {
  let estado = importar(csvFicticio);
  const fic10 = estado.achados.find(a => a.idEstudo === 'FIC-10');
  const fic01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  const aviso = 'Tema vazio: achado em Sem tema.';
  assert.ok(Nucleo.avisosDoAchado(fic10).includes(aviso), 'aviso presente em Sem tema');
  assert.ok(!Nucleo.avisosDoAchado(fic01).includes(aviso), 'achado com tema não tem o aviso');

  // Vincular: o aviso some na hora (história 19 — mover de Sem tema).
  estado = Nucleo.vincularAchado(estado, fic10.codigo, 'qualidade de vida');
  assert.ok(!Nucleo.avisosDoAchado(fic10).includes(aviso), 'aviso some ao vincular');

  // Desvincular: o aviso volta, porque o estado mudou.
  estado = Nucleo.desvincularAchado(estado, fic10.codigo, 'qualidade de vida');
  assert.ok(Nucleo.avisosDoAchado(fic10).includes(aviso), 'aviso volta ao desvincular');

  // Excluir o tema do achado também devolve o aviso.
  estado = Nucleo.criarTema(estado, 'Tema Exclusão');
  estado = Nucleo.vincularAchado(estado, fic10.codigo, 'tema exclusao');
  estado = Nucleo.excluirTema(estado, 'tema exclusao');
  assert.ok(Nucleo.avisosDoAchado(fic10).includes(aviso), 'aviso volta ao excluir o tema');
});

test('valor "Sem tema" vindo da planilha não cria grupo homônimo', () => {
  const estado = importar('id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Sem tema\n' +
    'E2;Souza (2021);Resultado dois;Tema X\n');
  assert.equal(estado.temas.length, 1, 'só o tema normal da planilha é criado');
  assert.ok(!estado.temas.some(t => t.nome === 'Sem tema'), 'nome reservado não vira tema');
  const e1 = estado.achados.find(a => a.idEstudo === 'E1');
  assert.equal(e1.temaChaves.length, 0, 'achado foi para Sem tema');
  assert.ok(Nucleo.avisosDoAchado(e1).some(m => m.includes('nome reservado')),
    'aviso explica o tratamento');
  const vista = Nucleo.visao(estado);
  assert.equal(vista.grupos.length, 2, 'Sem tema + Tema X, sem grupo duplicado');
  assert.equal(vista.grupos[0].chave, 'sem-tema', 'Sem tema continua primeiro');
  assert.equal(vista.grupos[0].contagemAchados, 1, 'achado conta em Sem tema');
});

test('temasOrdenados devolve os temas em ordem alfabética pt-BR', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.criarTema(estado, 'aferição domiciliar');
  const nomes = Nucleo.temasOrdenados(estado).map(t => t.nome);
  const esperado = [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  assert.deepEqual(nomes, esperado, 'mesma ordem usada na visão e na tela de Temas');
  // Ordem pt-BR ignora maiúscula: "Adesão" < "aferição" < "Autogestão".
  assert.ok(nomes.indexOf('Adesão medicamentosa') < nomes.indexOf('aferição domiciliar'),
    'aferição vem depois de Adesão');
  assert.ok(nomes.indexOf('aferição domiciliar') < nomes.indexOf('Autogestão e aceitação'),
    'aferição vem antes de Autogestão');
  // A visão usa a mesma fonte de ordenação.
  const vista = Nucleo.visao(estado);
  const nomesGrupos = vista.grupos.slice(1).map(g => g.nome);
  assert.deepEqual(nomesGrupos, nomes, 'grupos da visão na mesma ordem');
});


// --- 7. Segurança e privacidade ------------------------------------------

test('célula com <script> é texto e não vira HTML', () => {
  const texto = 'autor_ano;resultado;tema\n' +
    'Silva (2020);<script>alert("virus")</script>;Tema 1\n';
  const estado = importar(texto);
  assert.equal(estado.achados[0].resultado, '<script>alert("virus")</script>',
    'conteúdo preservado como texto puro');
});

test('o arquivo do app não usa rede nem armazenamento', () => {
  // Varredura estática do texto do app. Ela é uma checagem complementar, não uma prova
  // de comportamento: a prova de "nenhuma requisição durante a sessão" é o teste manual
  // com a aba Network do navegador, registrado no aceite da Issue #14.
  const proibidos = [
    'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie',
    'XMLHttpRequest', 'fetch(', 'sendBeacon', 'WebSocket', 'navigator.onLine',
    'EventSource', 'RTCPeerConnection', 'navigator.geolocation', 'navigator.mediaDevices'
  ];
  proibidos.forEach(palavra => {
    assert.ok(!html.includes(palavra), 'app não referencia ' + palavra);
  });
  assert.ok(!/src\s*=\s*["']https?:/i.test(html), 'sem script externo');
  assert.ok(!/href\s*=\s*["']https?:/i.test(html), 'sem link externo carregado');
  assert.ok(!/https?:\/\//i.test(html), 'nenhuma URL externa escrita no app');
});

test('o app não usa innerHTML nem eval (conteúdo sempre como texto)', () => {
  assert.ok(!html.includes('innerHTML'), 'sem innerHTML');
  assert.ok(!html.includes('insertAdjacentHTML'), 'sem insertAdjacentHTML');
  assert.ok(!/\beval\s*\(/.test(html), 'sem eval');
});

test('codificação Windows-1252 é aceita quando o UTF-8 falha', () => {
  // "ação" em Windows-1252: 0xE7 0xE3 0x6F... bytes inválidos em UTF-8 isolados
  const bytes = Buffer.from([0x61, 0xE7, 0xE3, 0x6F]); // a, ç, ã, o em Windows-1252
  const decodificado = Nucleo.decodificarBytes(bytes);
  assert.equal(decodificado, 'açã' + 'o', 'decodifica como Windows-1252');
});

test('BOM de UTF-8 é removido da leitura', () => {
  const comBom = '\uFEFFautor_ano;resultado;tema\nSilva (2020);Resultado ok;Tema 1\n';
  const estado = importar(comBom);
  assert.equal(estado.resumo.achados, 1, 'cabeçalho reconhecido com BOM');
  assert.equal(estado.resumo.colunasReconhecidas, 3, '3 colunas reconhecidas');
});
