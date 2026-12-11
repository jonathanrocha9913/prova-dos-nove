// Testes do núcleo da sessão (Issues #14, #15, #16, #17 e #18): arquivo + ajustes -> estado visível.
// Rodar: node --test testes/
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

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

// --- Utilitários de teste para gerar arquivos .xlsx válidos em memória ---

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
    }
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function criarZip(entradas, opcoes = {}) {
  const metodo = opcoes.metodo ?? 8; // 8 = DEFLATE, 0 = STORE
  const dataDescriptor = !!opcoes.dataDescriptor;
  const partesLocais = [];
  const partesCentral = [];
  let offset = 0;

  for (const [nome, conteudo] of Object.entries(entradas)) {
    const nomeBuf = Buffer.from(nome, 'utf8');
    const dadosOrig = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(String(conteudo), 'utf8');
    const dadosComp = metodo === 8
      ? zlib.deflateRawSync(dadosOrig, opcoes.zlibOptions || {})
      : dadosOrig;
    const crc = crc32(dadosOrig);
    const flags = (dataDescriptor ? 0x08 : 0) | 0x0800; // bit 11 = UTF-8

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(flags, 6);
    lh.writeUInt16LE(metodo, 8);
    lh.writeUInt32LE(dataDescriptor ? 0 : crc, 14);
    lh.writeUInt32LE(dataDescriptor ? 0 : dadosComp.length, 18);
    lh.writeUInt32LE(dataDescriptor ? 0 : dadosOrig.length, 22);
    lh.writeUInt16LE(nomeBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    partesLocais.push(lh, nomeBuf, dadosComp);
    let tamanhoLocal = lh.length + nomeBuf.length + dadosComp.length;

    if (dataDescriptor) {
      const dd = Buffer.alloc(16);
      dd.writeUInt32LE(0x08074b50, 0);
      dd.writeUInt32LE(crc, 4);
      dd.writeUInt32LE(dadosComp.length, 8);
      dd.writeUInt32LE(dadosOrig.length, 12);
      partesLocais.push(dd);
      tamanhoLocal += dd.length;
    }

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(metodo, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(dadosComp.length, 20);
    ch.writeUInt32LE(dadosOrig.length, 24);
    ch.writeUInt16LE(nomeBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt32LE(offset, 42);
    partesCentral.push(ch, nomeBuf);

    offset += tamanhoLocal;
  }

  const centralBuf = Buffer.concat(partesCentral);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(entradas).length, 8);
  eocd.writeUInt16LE(Object.keys(entradas).length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return new Uint8Array(Buffer.concat([...partesLocais, centralBuf, eocd]));
}

function escaparXml(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function indiceParaColuna(idx) {
  let n = idx + 1;
  let col = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    col = String.fromCharCode(65 + r) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function criarXlsxDeLinhas(linhas, opcoes = {}) {
  const strings = [];
  const mapaStrings = new Map();
  function addString(s) {
    if (!mapaStrings.has(s)) {
      mapaStrings.set(s, strings.length);
      strings.push(s);
    }
    return mapaStrings.get(s);
  }

  function montarSheetXml(matriz) {
    const rowsXml = [];
    for (let r = 0; r < matriz.length; r++) {
      const linha = matriz[r];
      if (linha == null) { continue; }
      const numLinha = r + 1;
      const cellsXml = [];
      for (let c = 0; c < linha.length; c++) {
        const cel = linha[c];
        if (cel === undefined || cel === null || cel === '') { continue; }
        const ref = indiceParaColuna(c) + numLinha;
        if (typeof cel === 'number') {
          cellsXml.push(`<c r="${ref}"><v>${cel}</v></c>`);
        } else if (typeof cel === 'object' && cel.xml) {
          cellsXml.push(cel.xml.replaceAll('{REF}', ref));
        } else {
          const idx = addString(String(cel));
          cellsXml.push(`<c r="${ref}" t="s"><v>${idx}</v></c>`);
        }
      }
      rowsXml.push(`<row r="${numLinha}">${cellsXml.join('')}</row>`);
    }
    if (opcoes.linhasFinaisVazias) {
      const base = matriz.length + 1;
      for (let i = 0; i < opcoes.linhasFinaisVazias; i++) {
        rowsXml.push(`<row r="${base + i}"><c r="A${base + i}" s="0"/></row>`);
      }
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetData>${rowsXml.join('')}</sheetData></worksheet>`;
  }

  const sheet1Xml = montarSheetXml(linhas);
  const sharedXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">` +
    strings.map(s => `<si><t xml:space="preserve">${escaparXml(s)}</t></si>`).join('') +
    `</sst>`;

  const targetSheet1 = opcoes.targetAbsoluto ? '/xl/worksheets/sheet1.xml' : 'worksheets/sheet1.xml';
  const sheetsXml = [`<sheet name="Dados" sheetId="1" r:id="rId1"/>`];
  const relsXml = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${targetSheet1}"/>`,
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`,
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
  ];

  const entradas = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': sheet1Xml,
    'xl/sharedStrings.xml': sharedXml,
    'xl/styles.xml': opcoes.stylesXml ||
      `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<cellXfs count="1"><xf numFmtId="0"/></cellXfs></styleSheet>`
  };

  if (opcoes.segundaAba) {
    sheetsXml.push(`<sheet name="OutraAba" sheetId="2" r:id="rId4"/>`);
    relsXml.push(`<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>`);
    entradas['xl/worksheets/sheet2.xml'] = montarSheetXml(opcoes.segundaAba);
  }
  if (opcoes.incluirMacro) {
    entradas['xl/vbaProject.bin'] = Buffer.from('VBA_MACRO_NAO_USAR', 'utf8');
    relsXml.push(`<Relationship Id="rId9" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>`);
  }

  entradas['xl/workbook.xml'] = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${sheetsXml.join('')}</sheets></workbook>`;
  entradas['xl/_rels/workbook.xml.rels'] = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsXml.join('')}</Relationships>`;

  if (opcoes.entradasExtras) {
    Object.assign(entradas, opcoes.entradasExtras);
  }
  return criarZip(entradas, opcoes);
}

// Converte um CSV simples (como o conjunto fictício) em matriz de linhas para montar um .xlsx equivalente.
function csvParaMatriz(texto) {
  const limpo = texto.replace(/^\uFEFF/, '').replace(/(?:\r\n|\n|\r)+$/, '');
  const linhas = [];
  let campos = [];
  let campo = '';
  let aspas = false;
  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i];
    if (aspas) {
      if (c === '"' && limpo[i + 1] === '"') { campo += '"'; i += 1; continue; }
      if (c === '"') { aspas = false; continue; }
      campo += c;
    } else if (c === '"' && campo === '') {
      aspas = true;
    } else if (c === ';') {
      campos.push(campo); campo = '';
    } else if (c === '\r' && limpo[i + 1] === '\n') {
      continue;
    } else if (c === '\n' || c === '\r') {
      campos.push(campo); linhas.push(campos); campos = []; campo = '';
    } else {
      campo += c;
    }
  }
  campos.push(campo);
  linhas.push(campos);
  return linhas;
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
  [
    'decodificarBytes', 'importarCsv', 'importarXlsx', 'importarArquivo',
    'substituirSessao', 'aplicarFiltros', 'visao', 'obterEstudo', 'descreverSituacao',
    'criarTema', 'renomearTema', 'excluirTema', 'vincularAchado', 'desvincularAchado',
    'temasDoAchado', 'avisosDoAchado', 'temasOrdenados', 'contagens',
    'possiveisRepeticoes', 'decidirRepeticao', 'statusRepeticaoAchado',
    'rotuloRepeticao', 'rotulosRepeticao', 'textoRegraRepeticao',
    'editarAchado', 'matriz', 'exportarMatrizTexto'
  ].forEach(nome => assert.equal(typeof Nucleo[nome], 'function', nome + ' exportada'));
  [
    'COLUNAS_CONHECIDAS', 'SITUACOES_TRECHO_VALIDAS', 'detectarSeparador', 'analisarCsv', 'buscarTema',
    'inflateRaw', 'abrirZip', 'analisarXml', 'lerPlanilhaXlsx', 'importarTabela',
    'limparCelulaTsv', 'textoTrechoParaTabela'
  ].forEach(nome => assert.equal(Nucleo[nome], undefined, nome + ' não é API pública'));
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
  assert.equal(decodificado, 'a\u00e7\u00e3' + 'o', 'decodifica como Windows-1252');
});

test('BOM de UTF-8 é removido da leitura', () => {
  const comBom = '\uFEFFautor_ano;resultado;tema\nSilva (2020);Resultado ok;Tema 1\n';
  const estado = importar(comBom);
  assert.equal(estado.resumo.achados, 1, 'cabeçalho reconhecido com BOM');
  assert.equal(estado.resumo.colunasReconhecidas, 3, '3 colunas reconhecidas');
});

// --- 7. Importação tolerante de CSV (Issue #15) --------------------------

test('separadores (; e ,) e codificações (UTF-8, UTF-8 com BOM, Windows-1252) produzem o mesmo estado com acentos corretos', () => {
  const pontoEVirgula = [
    'id_estudo;autor_ano;pais;populacao;tema;direcao;resultado;trecho_fonte',
    'E1;"Ação & Saúde (2021)";"São Tomé";"Atenção básica — população idosa";"Adesão à medicação";a favor;"Redução de 12,5% na internação";"Atenção básica reduziu internações em 12,5%"',
    'E2;"Coração & Vínculo (2022)";"México";"Adultos hipertensos";;neutro;"Sem diferença (p = 0,48)";"Não houve diferença entre os grupos"'
  ].join('\r\n');

  const virgula = [
    'id_estudo,autor_ano,pais,populacao,tema,direcao,resultado,trecho_fonte',
    'E1,"Ação & Saúde (2021)","São Tomé","Atenção básica — população idosa","Adesão à medicação",a favor,"Redução de 12,5% na internação","Atenção básica reduziu internações em 12,5%"',
    'E2,"Coração & Vínculo (2022)","México","Adultos hipertensos",,neutro,"Sem diferença (p = 0,48)","Não houve diferença entre os grupos"'
  ].join('\n');

  // Em Windows-1252, o travessão '—' (U+2014) corresponde ao byte 0x97.
  function paraWin1252(texto) {
    return Buffer.from(texto.replace(/\u2014/g, '\x97'), 'latin1');
  }

  const variantes = [
    Buffer.from(pontoEVirgula, 'utf8'),
    Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(pontoEVirgula, 'utf8')]),
    paraWin1252(pontoEVirgula),
    Buffer.from(virgula, 'utf8'),
    Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(virgula, 'utf8')]),
    paraWin1252(virgula)
  ];

  const estados = variantes.map(bytes => importar(Nucleo.decodificarBytes(bytes)));
  const referencia = estados[0];
  assert.equal(referencia.achados[0].autorAno, 'Ação & Saúde (2021)', 'acentos em autor_ano');
  assert.equal(referencia.estudos[0].contexto.pais, 'São Tomé', 'acento em pais');
  assert.equal(referencia.estudos[0].contexto.populacao, 'Atenção básica — população idosa', 'acentos e travessão');
  estados.forEach((est, idx) => {
    assert.deepEqual(est, referencia, 'variante ' + idx + ' produz exatamente o mesmo estado');
  });
});

test('detector de separador ignora o outro separador dentro de aspas no cabeçalho', () => {
  const texto = '"Coluna, com, varias, virgulas";autor_ano;resultado\nvalor extra;"Silva (2020)";"Melhora observada"\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.achados, 1, '1 achado');
  assert.deepEqual(estado.resumo.colunasNaoUsadas, ['Coluna, com, varias, virgulas'], 'coluna entre aspas lida inteira');
});

test('cabeçalho tolera maiúsculas, acentos e espaços; colunas desconhecidas são listadas como não usadas', () => {
  const texto = [
    '\uFEFF  Coluna Desconhecida ;  ID  Estudo ; AUTOR _ ANO ; País ; População ; Intervenção ; Direção ; Resultado ; Medida  Efeito ; Observações ; Anotações Extras ',
    'ignorar 1;E1;Silva (2020);Brasil;Adultos;SMS;A Favor;Queda de 4 mmHg;-4 mmHg;Nota A;extra 1'
  ].join('\n');

  const estado = importar(texto);
  assert.equal(estado.resumo.colunasReconhecidas, 9, '9 colunas conhecidas reconhecidas');
  assert.deepEqual(
    estado.resumo.colunasNaoUsadas,
    ['Coluna Desconhecida', 'Anotações Extras'],
    'colunas desconhecidas listadas na ordem sem BOM nem espaços sobrando'
  );
  assert.equal(estado.achados[0].idEstudo, 'E1');
  assert.equal(estado.achados[0].autorAno, 'Silva (2020)');
  assert.equal(estado.achados[0].medida, '-4 mmHg');
  assert.equal(estado.achados[0].observacoes, 'Nota A');
  assert.equal(estado.estudos[0].contexto.pais, 'Brasil');
  assert.equal(estado.estudos[0].contexto.populacao, 'Adultos');
  assert.equal(estado.estudos[0].contexto.intervencao, 'SMS');
});

test('multilinha entre aspas e aspas duplas escapadas preservam o número de registro da planilha', () => {
  const texto = [
    'id_estudo;autor_ano;resultado;trecho_fonte;tema',
    'E1;"Silva (2020)";"Linha 1 do resultado\nLinha 2 com ""aspas"" internas\nLinha 3";"Trecho\nem duas linhas";Tema A',
    'E2;"Souza (2021)";"Segundo registro normal";"Trecho simples";Tema B'
  ].join('\n');

  const estado = importar(texto);
  assert.equal(estado.resumo.achados, 2, '2 achados');
  assert.equal(estado.achados[0].linha, 2, 'primeiro registro é linha 2');
  assert.equal(estado.achados[0].resultado, 'Linha 1 do resultado\nLinha 2 com "aspas" internas\nLinha 3');
  assert.equal(estado.achados[0].trecho, 'Trecho\nem duas linhas');
  assert.equal(estado.achados[1].linha, 3, 'registro após multilinha mantém linha 3 (não 6)');
});

test('linhas totalmente vazias são contadas no resumo e nos avisos, e linhas sem autor_ano/resultado são avisadas', () => {
  const texto = [
    'autor_ano;resultado;tema',
    ';;;',
    ';Resultado sem autor;Tema 1',
    '   ;   ;   ',
    'Silva (2020);;Tema 1',
    ';;Tema sem autor nem resultado',
    'Souza (2021);Resultado válido;Tema 1'
  ].join('\n');

  const estado = importar(texto);
  const r = estado.resumo;
  assert.equal(r.registros, 6, '6 linhas de dados');
  assert.equal(r.achados, 1, 'apenas a linha válida gerou achado');
  assert.equal(r.linhasVazias, 2, '2 linhas totalmente vazias contadas');
  assert.equal(r.linhasPerdidas, 3, '3 linhas incompletas sem autor_ano/resultado');

  const msgs = r.avisos.map(a => a.mensagem).join('\n');
  assert.match(msgs, /Linha 2 está totalmente vazia/, 'aviso aponta linha vazia 2');
  assert.match(msgs, /Linha 4 está totalmente vazia/, 'aviso aponta linha vazia 4');
  assert.match(msgs, /Contagem de linhas totalmente vazias: 2/, 'aviso traz a contagem total de linhas vazias');

  const avisoAmbos = r.avisos.find(a => a.linha === 6);
  assert.ok(avisoAmbos, 'aviso para linha 6 sem autor_ano nem resultado');
  assert.equal(avisoAmbos.campo, 'autor_ano e resultado');
});

test('linha em branco no meio é contada; quebras de linha finais não criam registro fantasma', () => {
  const texto = 'autor_ano;resultado;tema\nSilva (2020);R1;Tema\n\nSouza (2021);R2;Tema\n\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.registros, 3, '3 registros de dados: 2 com conteúdo + 1 linha em branco no meio');
  assert.equal(estado.resumo.achados, 2, '2 achados');
  assert.equal(estado.resumo.linhasVazias, 1, 'só a linha em branco do meio é contada; a final não vira registro');
  assert.equal(estado.resumo.linhasPerdidas, 0, 'nenhuma linha perdida');
});

test('linha com campos vazios entre aspas conta como linha vazia, não como campo obrigatório ausente', () => {
  const texto = 'autor_ano;resultado;tema\n"";"";""\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.registros, 1, '1 linha de dados');
  assert.equal(estado.resumo.achados, 0, 'não gera achado');
  assert.equal(estado.resumo.linhasVazias, 1, 'conta como linha vazia');
  assert.equal(estado.resumo.linhasPerdidas, 0, 'não conta como linha sem campo obrigatório');
  assert.match(estado.resumo.avisos.map(a => a.mensagem).join('\n'),
    /Linha 2 está totalmente vazia/, 'aviso aponta a linha vazia');
});

test('aspas após espaço no início do campo são lidas como um único campo', () => {
  const texto = 'id_estudo;autor_ano;resultado\nE1; "Silva (2020)"; "valor; com ponto e virgula"\n';
  const estado = importar(texto);
  assert.equal(estado.resumo.achados, 1, '1 achado');
  assert.equal(estado.achados[0].autorAno, 'Silva (2020)', 'espaço antes da aspa não entra no valor');
  assert.equal(estado.achados[0].resultado, 'valor; com ponto e virgula',
    'ponto e vírgula interno fica no mesmo campo');
});

test('números, medida_efeito, ic95 e valor_p são preservados exatamente sem arredondar nem converter vírgula/ponto', () => {
  const texto = [
    'id_estudo;autor_ano;amostra;resultado;medida_efeito;ic95;valor_p',
    'E1;Silva (2020);1.200;"Queda de 6,40 mmHg e 0.500 kg";Diferença de médias: -4,500;-7,10 a -1,90;0,0010',
    'E2;Souza (2021);0;"Taxa 0.000 e razão 1.234567";RR 0.550;0.38 to 0.79;<0.0001'
  ].join('\n');

  const estado = importar(texto);
  assert.equal(estado.estudos[0].contexto.amostra, '1.200', 'ponto de milhar preservado');
  assert.equal(estado.achados[0].resultado, 'Queda de 6,40 mmHg e 0.500 kg', 'zeros à direita e vírgula/ponto intactos');
  assert.equal(estado.achados[0].medida, 'Diferença de médias: -4,500', 'zeros finais em medida_efeito preservados');
  assert.equal(estado.achados[0].ic95, '-7,10 a -1,90', 'ic95 com vírgula preservado');
  assert.equal(estado.achados[0].valorP, '0,0010', 'valor_p com zero final e vírgula preservado');

  assert.equal(estado.estudos[1].contexto.amostra, '0', 'zero preservado como string');
  assert.equal(estado.achados[1].resultado, 'Taxa 0.000 e razão 1.234567', 'casas decimais não arredondadas');
  assert.equal(estado.achados[1].medida, 'RR 0.550', 'ponto decimal preservado');
  assert.equal(estado.achados[1].ic95, '0.38 to 0.79', 'ic95 com ponto preservado');
  assert.equal(estado.achados[1].valorP, '<0.0001', 'sinal < e casas decimais preservados');
});

test('segunda importação pede confirmação e só substitui quando confirmada e válida', () => {
  const csv1 = 'autor_ano;resultado;tema\nSilva (2020);Resultado 1;Tema A\n';
  const csv2 = 'autor_ano;resultado;tema\nSouza (2021);Resultado 2;Tema B\n';
  const csvInvalido = 'autor_ano;tema\nSem resultado;Tema C\n';

  // Primeira importação sem sessão ativa não precisa de confirmação
  let pediuConfirmacao = false;
  const primeira = Nucleo.substituirSessao(null, csv1, () => {
    pediuConfirmacao = true;
    return false;
  });
  assert.equal(pediuConfirmacao, false, 'primeira importação não pede confirmação');
  assert.equal(primeira.substituida, true);
  assert.equal(primeira.estado.achados[0].autorAno, 'Silva (2020)');

  const sessaoOriginal = primeira.estado;

  // Segunda importação cancelada mantém a sessão atual
  pediuConfirmacao = false;
  const cancelada = Nucleo.substituirSessao(sessaoOriginal, csv2, () => {
    pediuConfirmacao = true;
    return false;
  });
  assert.equal(pediuConfirmacao, true, 'segunda importação pede confirmação');
  assert.equal(cancelada.substituida, false);
  assert.equal(cancelada.cancelada, true);
  assert.strictEqual(cancelada.estado, sessaoOriginal, 'sessão original preservada ao cancelar');

  // Segunda importação inválida falha na validação e mantém a sessão atual
  const invalida = Nucleo.substituirSessao(sessaoOriginal, csvInvalido, () => true);
  assert.equal(invalida.substituida, false);
  assert.equal(invalida.cancelada, false);
  assert.equal(invalida.erro.tipo, 'colunas-obrigatorias');
  assert.strictEqual(invalida.estado, sessaoOriginal, 'sessão original preservada quando novo CSV falha');

  // Segunda importação válida e confirmada substitui a sessão
  pediuConfirmacao = false;
  const confirmada = Nucleo.substituirSessao(sessaoOriginal, csv2, () => {
    pediuConfirmacao = true;
    return true;
  });
  assert.equal(pediuConfirmacao, true, 'pediu confirmação antes de substituir');
  assert.equal(confirmada.substituida, true);
  assert.equal(confirmada.cancelada, false);
  assert.equal(confirmada.erro, null);
  assert.notStrictEqual(confirmada.estado, sessaoOriginal);
  assert.equal(confirmada.estado.achados.length, 1);
  assert.equal(confirmada.estado.achados[0].autorAno, 'Souza (2021)');
});

// --- 8. Leitura de .xlsx offline (Issue #16) -----------------------------

test('XLSX com os mesmos dados do CSV fictício produz exatamente o mesmo estado, resumo, cartões, avisos e contagens', () => {
  const matriz = csvParaMatriz(csvFicticio);
  // Armazena a coluna amostra (índice 5) como número puro no XLSX, como faz o Excel.
  const matrizEstiloExcel = matriz.map((linha, idx) => {
    if (idx === 0) { return linha; }
    return linha.map((val, col) => (col === 5 && /^\d+$/.test(val) ? Number(val) : val));
  });

  const xlsxBytes = criarXlsxDeLinhas(matrizEstiloExcel, { linhasFinaisVazias: 5 });
  const estadoCsv = Nucleo.importarCsv(csvFicticio);
  const estadoXlsx = Nucleo.importarXlsx(xlsxBytes);
  const estadoArquivo = Nucleo.importarArquivo(xlsxBytes, 'estudos-ficticios.xlsx');

  assert.deepEqual(estadoXlsx, estadoCsv, 'importarXlsx produz exatamente o mesmo estado do CSV fictício');
  assert.deepEqual(estadoArquivo, estadoCsv, 'importarArquivo (.xlsx) produz exatamente o mesmo estado do CSV');
  assert.deepEqual(Nucleo.visao(estadoXlsx), Nucleo.visao(estadoCsv), 'visão geral e contagens idênticas');

  for (const filtro of [{ semTema: true }, { semTrechoLiteral: true }, { resultadoNulo: true }]) {
    assert.deepEqual(
      Nucleo.visao(Nucleo.aplicarFiltros(estadoXlsx, filtro)),
      Nucleo.visao(Nucleo.aplicarFiltros(estadoCsv, filtro)),
      'visão filtrada idêntica para ' + JSON.stringify(filtro)
    );
  }
});

test('fórmula é lida pelo valor calculado/exibido; outras abas e macros não são usadas', () => {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="2">` +
    `<numFmt numFmtId="164" formatCode="0.0000"/>` +
    `<numFmt numFmtId="165" formatCode="0.0%"/>` +
    `</numFmts>` +
    `<cellXfs count="5">` +
    `<xf numFmtId="0"/>` +
    `<xf numFmtId="9"/>` +
    `<xf numFmtId="164"/>` +
    `<xf numFmtId="165"/>` +
    `<xf numFmtId="11"/>` +
    `</cellXfs></styleSheet>`;

  const linhasPrimeiraAba = [
    ['id_estudo', 'autor_ano', 'amostra', 'resultado', 'medida_efeito', 'valor_p', 'localizacao_fonte', 'tema'],
    [
      'F1',
      { xml: '<c r="{REF}" t="str"><f>CONCAT("Quimera &amp; Borduna", " (2018)")</f><v>Quimera &amp; Borduna (2018)</v></c>' },
      { xml: '<c r="{REF}"><f>120+120</f><v>240</v></c>' },
      { xml: '<c r="{REF}" t="str"><f>A2&amp;B2</f><v>Redução calculada de 6,4 mmHg</v></c>' },
      { xml: '<c r="{REF}" s="1"><f>22/100</f><v>0.22</v></c>' },
      { xml: '<c r="{REF}" s="2"><f>1/1000</f><v>0.001</v></c>' },
      { xml: '<c r="{REF}"><f>A1</f></c>' }, // fórmula sem valor em cache -> vazio (nunca retorna "A1")
      'Controle pressórico'
    ],
    [
      'F2',
      'Souza (2022)',
      { xml: '<c r="{REF}"><f>0.1+0.2</f><v>0.30000000000000004</v></c>' },
      'Melhora na adesão',
      { xml: '<c r="{REF}" s="3"><f>1/8</f><v>0.125</v></c>' },
      { xml: '<c r="{REF}" s="4"><f>1E-5</f><v>1E-05</v></c>' },
      'p. 4',
      'Adesão medicamentosa'
    ]
  ];

  const segundaAba = [
    ['id_estudo', 'autor_ano', 'resultado', 'tema'],
    ['EXTRA-99', 'Estudo da Aba 2 (2025)', 'Não deve aparecer', 'Tema fantasma']
  ];

  const xlsxBytes = criarXlsxDeLinhas(linhasPrimeiraAba, {
    stylesXml,
    segundaAba,
    incluirMacro: true
  });

  const estado = Nucleo.importarXlsx(xlsxBytes);
  assert.equal(estado.resumo.achados, 2, 'apenas a primeira aba foi lida (segunda aba ignorada)');
  assert.equal(estado.achados.find(a => a.idEstudo === 'EXTRA-99'), undefined, 'dados da segunda aba ignorados');

  const a1 = estado.achados[0];
  assert.equal(a1.autorAno, 'Quimera & Borduna (2018)', 'fórmula de texto lida pelo valor calculado');
  assert.equal(a1.resultado, 'Redução calculada de 6,4 mmHg', 'fórmula de resultado lida pelo valor calculado');
  assert.equal(estado.estudos[0].contexto.amostra, '240', 'fórmula numérica lida pelo valor calculado');
  assert.equal(a1.medida, '22%', 'fórmula com formato de porcentagem lida pelo valor exibido');
  assert.equal(a1.valorP, '0.0010', 'número com formato decimal fixo preserva zeros exibidos');
  assert.equal(a1.localizacao, '', 'fórmula sem cache não expõe o texto da fórmula');

  const a2 = estado.achados[1];
  assert.equal(estado.estudos[1].contexto.amostra, '0.3', 'ruído IEEE-754 de fórmula limpo');
  assert.equal(a2.medida, '12.5%', 'porcentagem com 1 casa decimal formatada corretamente');
  assert.equal(a2.valorP, '1E-05', 'formato científico preservado sem truncar para 0.00');
});

test('aba reordenada no workbook (primeira aba apontando para sheet2) e macrosheet antes da aba são respeitados', () => {
  const entradas = {
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8"?>` +
      `<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<x:sheets>` +
      `<x:sheet name="MacroAntiga" sheetId="9" r:id="rIdMacro"/>` +
      `<x:sheet name="PrincipalReordenada" sheetId="2" r:id="rId2"/>` +
      `<x:sheet name="Secundaria" sheetId="1" r:id="rId1"/>` +
      `</x:sheets></x:workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rIdMacro" Type="http://schemas.microsoft.com/office/2006/relationships/xlMacrosheet" Target="macrosheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/>` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `</Relationships>`,
    'xl/macrosheets/sheet1.xml': `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>MACRO</t></is></c></row></sheetData></worksheet>`,
    'xl/worksheets/sheet2.xml': `<?xml version="1.0" encoding="UTF-8"?><x:worksheet><x:sheetData>` +
      `<x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>autor_ano</x:t></x:is></x:c><x:c r="B1" t="inlineStr"><x:is><x:t>resultado</x:t></x:is></x:c></x:row>` +
      `<x:row r="2"><x:c r="A2" t="inlineStr"><x:is><x:t>Estudo Certo (2024)</x:t></x:is></x:c><x:c r="B2" t="inlineStr"><x:is><x:t>Resultado da primeira aba real</x:t></x:is></x:c></x:row>` +
      `</x:sheetData></x:worksheet>`,
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8"?><worksheet><sheetData>` +
      `<row r="1"><c r="A1" t="inlineStr"><is><t>autor_ano</t></is></c><c r="B1" t="inlineStr"><is><t>resultado</t></is></c></row>` +
      `<row r="2"><c r="A2" t="inlineStr"><is><t>Aba Errada (2020)</t></is></c><c r="B2" t="inlineStr"><is><t>Não usar</t></is></c></row>` +
      `</sheetData></worksheet>`
  };
  const bytes = criarZip(entradas);
  const estado = Nucleo.importarXlsx(bytes);
  assert.equal(estado.resumo.achados, 1);
  assert.equal(estado.achados[0].autorAno, 'Estudo Certo (2024)', 'leu a primeira aba de dados ignorando macrosheet');
  assert.equal(estado.achados[0].resultado, 'Resultado da primeira aba real');
});

test('arquivo .xls antigo é recusado com mensagem simples explicando salvar como .xlsx ou .csv e sem iniciar importação', () => {
  const assinaturaOle2 = new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0, 0, 0]);

  for (const nome of ['planilha.xls', 'ESTUDOS.XLS', 'antigo.Xls']) {
    assert.throws(
      () => Nucleo.importarArquivo(assinaturaOle2, nome),
      (erro) => erro.tipo === 'formato-xls' &&
        erro.mensagem.includes('.xlsx') &&
        erro.mensagem.includes('.csv'),
      'rejeita ' + nome + ' com orientação clara'
    );
  }

  // Mesmo se alguém renomear um .xls antigo para .xlsx, a assinatura binária OLE2 é recusada.
  assert.throws(
    () => Nucleo.importarArquivo(assinaturaOle2, 'renomeado.xlsx'),
    (erro) => erro.tipo === 'formato-xls' &&
      erro.mensagem.includes('.xlsx') &&
      erro.mensagem.includes('.csv'),
    'rejeita .xls renomeado para .xlsx'
  );

  // Via substituirSessao: não pede confirmação e preserva a sessão anterior intacta.
  const sessaoAtiva = Nucleo.importarCsv('autor_ano;resultado\nSilva (2020);Ok\n');
  let chamouConfirmar = false;
  const res = Nucleo.substituirSessao(
    sessaoAtiva,
    { bytes: assinaturaOle2, nome: 'antiga.xls' },
    () => { chamouConfirmar = true; return true; }
  );
  assert.equal(chamouConfirmar, false, 'não pede confirmação ao recusar .xls');
  assert.equal(res.substituida, false, 'não inicia nem substitui a sessão');
  assert.equal(res.erro.tipo, 'formato-xls');
  assert.strictEqual(res.estado, sessaoAtiva, 'sessão anterior mantida');
});

test('extensões não suportadas e .xlsx corrompido retornam mensagens claras sem perder a sessão anterior', () => {
  const sessaoAtiva = Nucleo.importarCsv('autor_ano;resultado\nSilva (2020);Ok\n');

  const resPdf = Nucleo.substituirSessao(sessaoAtiva, { bytes: new Uint8Array([1, 2, 3]), nome: 'artigo.pdf' }, () => true);
  assert.equal(resPdf.substituida, false);
  assert.equal(resPdf.erro.tipo, 'formato-nao-suportado');
  assert.strictEqual(resPdf.estado, sessaoAtiva);

  // ZIP válido sem workbook (ex.: .docx ou .zip comum renomeado para .xlsx)
  const zipSemWorkbook = criarZip({ 'word/document.xml': '<doc/>' });
  const resDocx = Nucleo.substituirSessao(sessaoAtiva, { bytes: zipSemWorkbook, nome: 'texto.xlsx' }, () => true);
  assert.equal(resDocx.substituida, false);
  assert.equal(resDocx.erro.tipo, 'xlsx-invalido');
  assert.strictEqual(resDocx.estado, sessaoAtiva);

  // Bytes truncados com nome .xlsx
  const resTruncado = Nucleo.substituirSessao(sessaoAtiva, { bytes: new Uint8Array([0x50, 0x4B, 3, 4, 1]), nome: 'quebrado.xlsx' }, () => true);
  assert.equal(resTruncado.substituida, false);
  assert.equal(resTruncado.erro.tipo, 'xlsx-invalido');
  assert.strictEqual(resTruncado.estado, sessaoAtiva);
});

test('XLSX suporta ZIP sem compressão (STORE), DEFLATE com Data Descriptor, texto repetitivo e rich text sem fonética', () => {
  const textoLongoRepetitivo = 'Queda sustentada de pressão arterial sistólica em adultos hipertensos; '.repeat(40);
  const linhas = [
    ['id_estudo', 'autor_ano', 'resultado', 'tema'],
    ['R1', 'Silva & Costa (2023)', textoLongoRepetitivo, 'Controle pressórico']
  ];

  // Testa STORE (método 0), DEFLATE normal (método 8), DEFLATE com Data Descriptor (flag bit 3) e destino absoluto.
  const storeBytes = criarXlsxDeLinhas(linhas, { metodo: 0 });
  const deflateBytes = criarXlsxDeLinhas(linhas, { metodo: 8, targetAbsoluto: true });
  const ddBytes = criarXlsxDeLinhas(linhas, { metodo: 8, dataDescriptor: true });
  const fixedHuffBytes = criarXlsxDeLinhas(linhas, {
    metodo: 8,
    zlibOptions: { strategy: zlib.constants.Z_FIXED }
  });

  const esperado = Nucleo.importarXlsx(storeBytes);
  assert.equal(esperado.achados[0].resultado, textoLongoRepetitivo, 'texto longo repetitivo preservado');
  assert.deepEqual(Nucleo.importarXlsx(deflateBytes), esperado, 'DEFLATE dinâmico igual a STORE');
  assert.deepEqual(Nucleo.importarXlsx(ddBytes), esperado, 'DEFLATE com Data Descriptor igual a STORE');
  assert.deepEqual(Nucleo.importarXlsx(fixedHuffBytes), esperado, 'DEFLATE Huffman fixo igual a STORE');

  // Testa rich text <si><r><t> com <rPh> fonético ignorado e escape _x000D_\n do Excel.
  const sharedRich = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<si><t>autor_ano</t></si>` +
    `<si><t>resultado</t></si>` +
    `<si><r><t xml:space="preserve">Ação </t></r><r><rPr><b/></rPr><t>Clínica (2024)</t></r><rPh sb="0" eb="1"><t>IGNORAR</t></rPh></si>` +
    `<si><t xml:space="preserve">Linha 1_x000D_\nLinha 2 com &lt;script&gt;alert(1)&lt;/script&gt;</t></si>` +
    `</sst>`;
  const sheetRich = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>` +
    `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>` +
    `<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row>` +
    `</sheetData></worksheet>`;
  const richBytes = criarZip({
    'xl/workbook.xml': `<workbook><sheets><sheet name="Aba1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/sharedStrings.xml': sharedRich,
    'xl/worksheets/sheet1.xml': sheetRich
  });
  const estRich = Nucleo.importarXlsx(richBytes);
  assert.equal(estRich.achados[0].autorAno, 'Ação Clínica (2024)', 'rich text concatenado e <rPh> ignorado');
  assert.equal(estRich.achados[0].resultado, 'Linha 1\nLinha 2 com <script>alert(1)</script>',
    'quebra _x000D_ normalizada e <script> mantido como texto');
});

test('XLSX preserva número da linha da aba com linhas vazias no meio, colunas esparsas e substituição com confirmação', () => {
  // Linha 1 = cabeçalho; linha 2 = dados; linha 3 = omitida (vazia); linha 4 = dados; linhas 5..7 = vazias no final.
  const matriz = [
    ['id_estudo', 'autor_ano', 'coluna_extra', 'resultado', 'tema'],
    ['E1', 'Silva (2020)', 'ignorar', 'Resultado 1', 'Tema A'],
    null, // linha 3 vazia no meio da aba
    ['E2', 'Souza (2021)', '', 'Resultado 2', '']
  ];
  const xlsx1 = criarXlsxDeLinhas(matriz, { linhasFinaisVazias: 3 });
  const estado1 = Nucleo.importarXlsx(xlsx1);

  assert.equal(estado1.resumo.registros, 3, '3 linhas de dados (2, 3 vazia e 4); linhas finais vazias ignoradas');
  assert.equal(estado1.resumo.achados, 2, '2 achados');
  assert.equal(estado1.resumo.linhasVazias, 1, 'linha 3 vazia contada');
  assert.deepEqual(estado1.resumo.colunasNaoUsadas, ['coluna_extra'], 'coluna extra reportada');
  assert.equal(estado1.achados[0].linha, 2, 'primeiro achado na linha 2');
  assert.equal(estado1.achados[1].linha, 4, 'segundo achado mantém linha 4 da aba');
  assert.equal(estado1.achados[1].temaChaves.length, 0, 'tema vazio vai para Sem tema');

  // Segunda importação em .xlsx exige confirmação via substituirSessao.
  const xlsx2 = criarXlsxDeLinhas([
    ['autor_ano', 'resultado'],
    ['Pereira (2024)', 'Novo resultado']
  ]);
  const cancelada = Nucleo.substituirSessao(estado1, { bytes: xlsx2, nome: 'nova.xlsx' }, () => false);
  assert.equal(cancelada.cancelada, true);
  assert.strictEqual(cancelada.estado, estado1);

  const confirmada = Nucleo.substituirSessao(estado1, { bytes: xlsx2, nome: 'nova.xlsx' }, () => true);
  assert.equal(confirmada.substituida, true);
  assert.equal(confirmada.estado.achados.length, 1);
  assert.equal(confirmada.estado.achados[0].autorAno, 'Pereira (2024)');
});

test('leitura de .xlsx funciona totalmente offline (sem fetch/rede) e seletor de arquivo aceita .xlsx e .csv', () => {
  const matriz = csvParaMatriz(csvFicticio);
  const xlsxBytes = criarXlsxDeLinhas(matriz);

  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('nenhuma requisição de rede permitida'); };
  try {
    const estado = Nucleo.importarArquivo(xlsxBytes, 'estudos-ficticios.xlsx');
    assert.equal(estado.resumo.achados, 10, 'importou offline sem chamar rede');
  } finally {
    globalThis.fetch = fetchOriginal;
  }

  assert.match(html, /id="arquivo"[^>]*accept="[^"]*\.csv[^"]*\.xlsx/i,
    'seletor de arquivo aceita .csv e .xlsx');
});

test('DEFLATE com bloco não comprimido (level 0), datas Excel, coluna AA e zero numérico funcionam corretamente', () => {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts>` +
    `<cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>`;

  const cab = new Array(27).fill('');
  cab[0] = 'autor_ano';
  cab[1] = 'amostra';
  cab[2] = 'observacoes';
  cab[3] = 'localizacao_fonte';
  cab[26] = 'resultado'; // coluna AA

  const lin = new Array(27).fill('');
  lin[0] = 'Mendes (2023)';
  lin[1] = 0; // zero numérico preservado como '0'
  lin[2] = { xml: '<c r="{REF}" s="1"><v>44927</v></c>' }; // 01/01/2023 no sistema 1900
  lin[3] = { xml: '<c r="{REF}" s="2"><v>44927</v></c>' }; // 2023-01-01
  lin[26] = 'Resultado na coluna AA';

  const bytesLevel0 = criarXlsxDeLinhas([cab, lin], {
    stylesXml,
    metodo: 8,
    zlibOptions: { level: 0 } // força bloco DEFLATE BTYPE=0 (não comprimido)
  });
  const estado = Nucleo.importarXlsx(bytesLevel0);
  assert.equal(estado.resumo.achados, 1);
  assert.equal(estado.estudos[0].contexto.amostra, '0', 'zero numérico preservado');
  assert.equal(estado.achados[0].observacoes, '01/01/2023', 'data padrão Excel formatada em dd/mm/yyyy');
  assert.equal(estado.achados[0].localizacao, '2023-01-01', 'data ISO formatada em yyyy-mm-dd');
  assert.equal(estado.achados[0].resultado, 'Resultado na coluna AA', 'coluna AA (> Z) lida corretamente');
});

test('substituirSessao com objeto { bytes, nome } também importa CSV UTF-8 e Windows-1252 corretamente', () => {
  const csvWin1252 = Buffer.from('autor_ano;resultado;tema\nA\xE7\xE3o (2021);Redu\xE7\xE3o de 5%;Ades\xE3o\n', 'latin1');
  const res = Nucleo.substituirSessao(null, { bytes: new Uint8Array(csvWin1252), nome: 'dados.CSV' }, () => false);
  assert.equal(res.substituida, true);
  assert.equal(res.erro, null);
  assert.equal(res.estado.achados[0].autorAno, 'Ação (2021)');
  assert.equal(res.estado.achados[0].resultado, 'Redução de 5%');
  assert.equal(res.estado.achados[0].tema, 'Adesão');
});

test('XLSX com 300 linhas importa rapidamente preservando ordem, códigos e números de linha', () => {
  const matriz = [['id_estudo', 'autor_ano', 'resultado', 'tema']];
  for (let i = 1; i <= 300; i++) {
    matriz.push(['S' + i, 'Autor ' + i + ' (2024)', 'Resultado sintético ' + i, 'Tema ' + ((i % 5) + 1)]);
  }
  const bytes = criarXlsxDeLinhas(matriz);
  const estado = Nucleo.importarXlsx(bytes);
  assert.equal(estado.resumo.achados, 300);
  assert.equal(estado.resumo.estudos, 300);
  assert.equal(estado.achados[0].codigo, 'A01');
  assert.equal(estado.achados[0].linha, 2);
  assert.equal(estado.achados[299].codigo, 'A300');
  assert.equal(estado.achados[299].linha, 301);
});

test('formatarNumeroXlsx trata Standard como General e não converte códigos com letras comuns (como 0.00;-0.00;ND) em datas', () => {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="2">` +
    `<numFmt numFmtId="164" formatCode="Standard"/>` +
    `<numFmt numFmtId="165" formatCode="0.00;-0.00;ND"/>` +
    `</numFmts>` +
    `<cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`;

  const linhas = [
    ['id_estudo', 'autor_ano', 'amostra', 'resultado', 'valor_p', 'medida_efeito'],
    [
      'STD-1',
      'Almeida (2024)',
      { xml: '<c r="{REF}" s="1"><v>240</v></c>' },
      'Sem efeito (valor zero)',
      { xml: '<c r="{REF}" s="1"><v>0.001</v></c>' },
      { xml: '<c r="{REF}" s="2"><v>0</v></c>' }
    ]
  ];

  const bytes = criarXlsxDeLinhas(linhas, { stylesXml });
  const estado = Nucleo.importarXlsx(bytes);
  assert.equal(estado.estudos[0].contexto.amostra, '240', 'Standard preserva inteiro sem virar data');
  assert.equal(estado.achados[0].valorP, '0.001', 'Standard preserva decimal sem virar data');
  assert.equal(estado.achados[0].medida, '0', '0.00;-0.00;ND não transforma 0 em data');
});

test('analisarXml ignora declarações xmlns e xmlns:* sem sobrescrever attrs.r nem perder células', () => {
  const sheetXml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>` +
    `<row r="1">` +
    `<c r="A1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" t="inlineStr"><is><t>autor_ano</t></is></c>` +
    `<c xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r="B1" t="inlineStr"><is><t>resultado</t></is></c>` +
    `</row>` +
    `<row r="2">` +
    `<c r="A2" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" t="inlineStr"><is><t>Barbosa (2023)</t></is></c>` +
    `<c r="B2" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" t="inlineStr"><is><t>Célula preservada com xmlns:r</t></is></c>` +
    `</row></sheetData></worksheet>`;
  const bytes = criarZip({
    'xl/workbook.xml': `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Aba1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': sheetXml
  });
  const estado = Nucleo.importarXlsx(bytes);
  assert.equal(estado.resumo.achados, 1, 'nenhuma célula perdida por colisão com xmlns:r');
  assert.equal(estado.achados[0].autorAno, 'Barbosa (2023)');
  assert.equal(estado.achados[0].resultado, 'Célula preservada com xmlns:r');
});

test('porcentagens em XLSX alinham com o Excel para 0%, 0.0#% e 0.##%', () => {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="2">` +
    `<numFmt numFmtId="164" formatCode="0.0#%"/>` +
    `<numFmt numFmtId="165" formatCode="0.##%"/>` +
    `</numFmts>` +
    `<cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="9"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`;

  const linhas = [
    ['autor_ano', 'resultado', 'medida_efeito', 'ic95', 'valor_p'],
    [
      'Estudo P1 (2024)',
      'Taxa inteira arredondada',
      { xml: '<c r="{REF}" s="1"><v>0.226</v></c>' },
      { xml: '<c r="{REF}" s="2"><v>0.12</v></c>' },
      { xml: '<c r="{REF}" s="2"><v>0.1256</v></c>' }
    ],
    [
      'Estudo P2 (2024)',
      'Zeros opcionais',
      { xml: '<c r="{REF}" s="2"><v>0.125</v></c>' },
      { xml: '<c r="{REF}" s="3"><v>0.12</v></c>' },
      { xml: '<c r="{REF}" s="3"><v>0.125</v></c>' }
    ]
  ];

  const bytes = criarXlsxDeLinhas(linhas, { stylesXml });
  const estado = Nucleo.importarXlsx(bytes);
  assert.equal(estado.achados[0].medida, '23%', '0% arredonda 0.226 para 23%');
  assert.equal(estado.achados[0].ic95, '12.0%', '0.0#% preserva o zero obrigatório em 0.12');
  assert.equal(estado.achados[0].valorP, '12.56%', '0.0#% mantém a segunda casa quando não é zero');
  assert.equal(estado.achados[1].medida, '12.5%', '0.0#% remove apenas o zero opcional');
  assert.equal(estado.achados[1].ic95, '12%', '0.##% remove zeros opcionais e ponto');
  assert.equal(estado.achados[1].valorP, '12.5%', '0.##% mantém casa significativa');
});

test('entidades &#13;&#10;, escapes minúsculos _x000d_, nomes de protótipo e CD truncado no ZIP são tratados corretamente', () => {
  const shared = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<si><t>autor_ano</t></si>` +
    `<si><t>resultado</t></si>` +
    `<si><t>Costa (2024)</t></si>` +
    `<si><t xml:space="preserve">Linha A&#13;&#10;Linha B_x000d_\nLinha C_x000d_Linha D_x000a_Fim</t></si>` +
    `</sst>`;
  const sheet = `<?xml version="1.0" encoding="UTF-8"?><worksheet><sheetData>` +
    `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>` +
    `<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row>` +
    `</sheetData></worksheet>`;
  const bytes = criarZip({
    '__proto__': 'ignorar',
    'toString': 'ignorar',
    'xl/workbook.xml': `<workbook><sheets><sheet name="Aba1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/sharedStrings.xml': shared,
    'xl/worksheets/sheet1.xml': sheet
  });
  const estado = Nucleo.importarXlsx(bytes);
  assert.equal(estado.achados[0].resultado, 'Linha A\nLinha B\nLinha C\nLinha D\nFim',
    '&#13;&#10; e _x000d_/_x000a_ minúsculos normalizados para \\n');

  // Central Directory truncado (cdQtd maior do que cabe em cdTam) deve falhar com xlsx-invalido.
  const corrompido = new Uint8Array(bytes);
  const eocdOff = corrompido.length - 22;
  corrompido[eocdOff + 10] = 99; // cdQtd inflado além do limite real do diretório central
  assert.throws(
    () => Nucleo.importarXlsx(corrompido),
    (erro) => erro.tipo === 'xlsx-invalido',
    'diretório central truncado gera erro xlsx-invalido'
  );
});

test('XLSX com _rels/.rels real do Microsoft Excel (core, extended e custom properties) e OOXML estrito importa normalmente', () => {
  const matriz = csvParaMatriz(csvFicticio).map((linha, idx) => {
    if (idx === 0) { return linha; }
    return linha.map((val, col) => (col === 5 && /^\d+$/.test(val)
      ? { xml: `<c r="{REF}" s="0"><v>${val}</v></c>` }
      : val));
  });
  const relsExcelReal = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>` +
    `<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/>` +
    `</Relationships>`;

  const wbRelsComExtras = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rIdExt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="https://exemplo.invalido/estilos.xml" TargetMode="External"/>` +
    `<Relationship Id="rIdTab" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>` +
    `<Relationship Id="rIdTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const xlsxExcel = criarXlsxDeLinhas(matriz, {
    entradasExtras: {
      '_rels/.rels': relsExcelReal,
      'xl/_rels/workbook.xml.rels': wbRelsComExtras,
      'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"/>`,
      'docProps/app.xml': `<?xml version="1.0" encoding="UTF-8"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>`,
      'docProps/custom.xml': `<?xml version="1.0" encoding="UTF-8"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>`,
      'xl/tableStyles.xml': `<?xml version="1.0" encoding="UTF-8"?><styleSheet><cellXfs count="1"><xf numFmtId="14"/></cellXfs></styleSheet>`,
      'xl/theme/theme1.xml': `<?xml version="1.0" encoding="UTF-8"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"/>`
    }
  });

  const estadoCsv = Nucleo.importarCsv(csvFicticio);
  const estadoExcel = Nucleo.importarXlsx(xlsxExcel);
  assert.deepEqual(estadoExcel, estadoCsv, 'XLSX com _rels/.rels real do Excel importa exatamente como o CSV');

  // Também garante compatibilidade com OOXML estrito (purl.oclc.org/ooxml/...).
  const relsStrict = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
    `<Relationship Id="rId3" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/extended-properties" Target="docProps/app.xml"/>` +
    `<Relationship Id="rId4" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/custom-properties" Target="docProps/custom.xml"/>` +
    `</Relationships>`;

  const wbRelsStrict = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
    `<Relationship Id="rId3" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const xlsxStrict = criarXlsxDeLinhas(matriz, {
    entradasExtras: {
      '_rels/.rels': relsStrict,
      'xl/_rels/workbook.xml.rels': wbRelsStrict,
      'docProps/app.xml': `<?xml version="1.0" encoding="UTF-8"?><Properties><Application>Excel Strict</Application></Properties>`
    }
  });

  const estadoStrict = Nucleo.importarXlsx(xlsxStrict);
  assert.deepEqual(estadoStrict, estadoCsv, 'XLSX em formato OOXML estrito também importa normalmente');
});

test('seletor de arquivo em app/sintese.html permite selecionar .xls para acionar recusa educativa sem alterar a sessão', () => {
  const mInput = html.match(/<input\b[^>]*id="arquivo"[^>]*>/i);
  assert.ok(mInput, 'campo <input id="arquivo"> encontrado em app/sintese.html');
  const mAccept = mInput[0].match(/accept="([^"]*)"/i);
  assert.ok(mAccept, 'atributo accept presente no seletor de arquivo');
  const tokens = mAccept[1].split(',').map(t => t.trim().toLowerCase());
  assert.ok(tokens.includes('.csv'), 'accept inclui .csv');
  assert.ok(tokens.includes('.xlsx'), 'accept inclui .xlsx');
  assert.ok(tokens.includes('.xls'), 'accept inclui .xls para o usuário conseguir selecionar e ver o aviso');
  assert.ok(tokens.includes('application/vnd.ms-excel'), 'accept inclui o tipo MIME do .xls antigo');

  // Rótulo e orientações mantêm claro que só .csv e .xlsx são aceitos e que .xls é recusado com aviso.
  assert.match(html, /<label for="arquivo">[^<]*\.csv ou \.xlsx[^<]*<\/label>/i,
    'rótulo mantém claro que os formatos aceitos são .csv e .xlsx');
  assert.match(html, /Arquivos antigos <code>\.xls<\/code>[^<]*recusados\s+com aviso/i,
    'orientação informa que .xls é recusado com aviso');

  // Simula o fluxo da interface ao selecionar um .xls (recusa imediata antes da leitura, preservando a sessão aberta).
  const sessaoAberta = Nucleo.importarCsv(csvFicticio);
  let pediuConfirmacao = false;
  const res = Nucleo.substituirSessao(
    sessaoAberta,
    { bytes: new Uint8Array(0), nome: 'planilha-antiga.xls' },
    () => { pediuConfirmacao = true; return true; }
  );
  assert.equal(pediuConfirmacao, false, 'não pede confirmação ao recusar .xls');
  assert.equal(res.substituida, false, 'não inicia importação nem substitui a sessão');
  assert.equal(res.erro.tipo, 'formato-xls', 'tipo de erro indica formato .xls antigo');
  assert.ok(res.erro.mensagem.includes('.xlsx') && res.erro.mensagem.includes('.csv'),
    'mensagem educativa orienta a salvar como .xlsx ou .csv');
  assert.strictEqual(res.estado, sessaoAberta, 'sessão já aberta permanece intacta');
});

// --- 9. Possível repetição entre estudos (Issue #19) ----------------------

test('CSV fictício marca FIC-01/FIC-05 e FIC-02/FIC-07 e não marca os demais', () => {
  const estado = importar(csvFicticio);
  const pares = Nucleo.possiveisRepeticoes(estado);

  assert.deepEqual(pares.map(p => p.chave), ['A01|A05', 'A02|A07'],
    'somente os dois pares esperados, na ordem dos códigos');
  assert.equal(pares.length, 2, 'duas marcações; nenhuma marcação errada no conjunto fictício');

  const codigosMarcados = new Set();
  pares.forEach(p => {
    codigosMarcados.add(p.codigoA);
    codigosMarcados.add(p.codigoB);
    assert.notEqual(p.achadoA.estudoChave, p.achadoB.estudoChave,
      'o par é sempre de estudos diferentes');
    assert.equal(p.status, 'pendente', 'o par nasce pendente, sem confirmação automática');
    assert.ok(p.temas.length >= 1, 'o par compartilha ao menos um tema');
    assert.ok(p.termosComuns.length >= 2, 'há pelo menos 2 termos significativos em comum');
    assert.ok(p.termosComuns.every(t => !/^[0-9]+$/.test(t)),
      'números isolados não entram como termos de comparação');
    assert.ok(p.termosComuns.every(t => !['mmhg', 'mes', 'meses', 'ano', 'anos', 'dia', 'dias'].includes(t)),
      'unidades de medida e de tempo não entram como termos de comparação');
    assert.ok(p.semelhanca >= 0.25, 'similaridade textual atinge o limiar documentado');
  });

  // FIC-03/FIC-08 são um caso de possível divergência, não de repetição.
  ['A03', 'A08', 'A04', 'A06', 'A09', 'A10'].forEach(codigo => {
    assert.ok(!codigosMarcados.has(codigo), codigo + ' não é marcado como repetição');
  });
});

test('regra olha o conteúdo: mesmo tema/número não basta, direção diferente não marca', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';

  // Mesmo tema, mesma direção e o mesmo número (40%), mas conteúdo diferente: não marca.
  const soNumeroIgual = importar(cabecalho +
    'E1;Silva (2020);Queda de 40% na pressão arterial sistólica;Controle pressórico;a favor;Pressão arterial sistólica\n' +
    'E2;Souza (2021);Aumento de 40% no escore de conhecimento;Controle pressórico;a favor;Conhecimento sobre a doença\n');
  assert.equal(Nucleo.possiveisRepeticoes(soNumeroIgual).length, 0,
    'tema e número iguais, isoladamente, não confirmam repetição');

  // Conteúdo textual parecido, com números diferentes: marca (números não são o critério).
  const conteudoParecido = importar(cabecalho +
    'E1;Silva (2020);Queda média de 6,4 mmHg na pressão arterial sistólica;Controle pressórico;a favor;Pressão arterial sistólica\n' +
    'E2;Souza (2021);Queda média de 7,3 mmHg na pressão arterial sistólica;Controle pressórico;a favor;Pressão arterial sistólica\n');
  const parecidos = Nucleo.possiveisRepeticoes(conteudoParecido);
  assert.equal(parecidos.length, 1, 'texto parecido com números diferentes vira candidato');
  assert.ok(parecidos[0].termosComuns.includes('pressao'), 'termos do resultado sustentam o par');

  // Texto parecido, mas uma direção a favor e outra neutra: possível divergência, não repetição.
  const direcoesDiferentes = importar(cabecalho +
    'E1;Silva (2020);Faltas caíram de 40% para 22% com ligação;Comparecimento a consultas;a favor;Consultas perdidas\n' +
    'E2;Souza (2021);Faltas de 31% contra 29%, sem diferença significativa;Comparecimento a consultas;neutro;Consultas perdidas\n');
  assert.equal(Nucleo.possiveisRepeticoes(direcoesDiferentes).length, 0,
    'direções diferentes não são tratadas como repetição');
});

test('comparação lado a lado traz estudo, resultado, números, trecho e contexto dos dois lados', () => {
  const estado = importar(csvFicticio);
  const par = Nucleo.possiveisRepeticoes(estado).find(p => p.chave === 'A01|A05');

  ['achadoA', 'achadoB'].forEach(lado => {
    const a = par[lado];
    assert.ok(a.codigo && a.autorAno, lado + ' tem código e estudo');
    assert.ok(a.resultado && a.desfecho, lado + ' tem resultado e desfecho');
    ['medida', 'ic95', 'valorP', 'direcao', 'trecho', 'situacaoTrecho', 'linha', 'localizacao']
      .forEach(campo => assert.ok(campo in a, lado + ' inclui ' + campo));
  });
  assert.ok(par.estudoA && par.estudoB, 'contexto dos dois estudos disponível');
  assert.ok(par.diferencasContexto.length > 0, 'diferenças de contexto calculadas');
  const camposDiferentes = par.diferencasContexto.map(d => d.campo);
  assert.ok(camposDiferentes.includes('Amostra'), 'amostra diferente fica visível');
  assert.ok(camposDiferentes.includes('Intervenção'), 'intervenção diferente fica visível');
  par.diferencasContexto.forEach(d => {
    assert.ok(d.campo && d.valorA && d.valorB, 'diferença tem campo e os dois valores');
  });
  // A interface usa a mesma estrutura e oferece os botões de decisão.
  assert.match(html, /Diferenças de contexto/, 'interface mostra diferenças de contexto');
  assert.match(html, /Confirmar/, 'interface oferece Confirmar');
  assert.match(html, /Rejeitar/, 'interface oferece Rejeitar');
});

test('confirmar/rejeitar só muda o status e preserva achados, estudos e trechos', () => {
  let estado = importar(csvFicticio);
  const retrato = () => JSON.stringify({
    achados: estado.achados,
    estudos: estado.estudos,
    temas: estado.temas
  });
  const antes = retrato();
  const par = Nucleo.possiveisRepeticoes(estado).find(p => p.chave === 'A01|A05');

  assert.equal(Nucleo.rotuloRepeticao(estado, 'A01'), 'Possível repetição',
    'antes de confirmar, o rótulo é possível repetição');
  assert.ok(!Nucleo.rotuloRepeticao(estado, 'A01').includes('Achado repetido'),
    '"achado repetido" não aparece antes da confirmação');
  assert.equal(Nucleo.rotulosRepeticao(estado)['A01'], 'Possível repetição',
    'mapa de rótulos usado pela interface também começa em possível repetição');

  estado = Nucleo.decidirRepeticao(estado, par.chave, 'confirmada');
  assert.equal(Nucleo.statusRepeticaoAchado(estado, 'A01'), 'confirmada');
  assert.equal(Nucleo.statusRepeticaoAchado(estado, 'A05'), 'confirmada');
  assert.equal(Nucleo.rotuloRepeticao(estado, 'A01'), 'Achado repetido',
    'só depois de confirmar aparece "Achado repetido"');
  assert.equal(Nucleo.rotulosRepeticao(estado)['A01'], 'Achado repetido',
    'mapa de rótulos da interface reflete a confirmação');
  assert.equal(Nucleo.possiveisRepeticoes(estado).find(p => p.chave === par.chave).status,
    'confirmada', 'a decisão fica registrada no par');
  assert.equal(retrato(), antes, 'confirmar não funde, apaga nem altera achados, estudos ou temas');

  let rejeitado = importar(csvFicticio);
  const antesRejeitar = JSON.stringify({
    achados: rejeitado.achados,
    estudos: rejeitado.estudos,
    temas: rejeitado.temas
  });
  const parRejeitado = Nucleo.possiveisRepeticoes(rejeitado).find(p => p.chave === 'A02|A07');
  rejeitado = Nucleo.decidirRepeticao(rejeitado, parRejeitado.chave, 'rejeitada');
  assert.equal(Nucleo.statusRepeticaoAchado(rejeitado, 'A02'), 'rejeitada');
  assert.equal(Nucleo.rotuloRepeticao(rejeitado, 'A02'), null,
    'rejeitar não transforma o achado em repetido');
  assert.equal(JSON.stringify({
    achados: rejeitado.achados,
    estudos: rejeitado.estudos,
    temas: rejeitado.temas
  }), antesRejeitar, 'rejeitar também preserva os dados originais');
});

test('par que compartilha dois temas aparece uma vez só', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.criarTema(estado, 'Tema compartilhado');
  const chaveTema = estado.temas.find(t => t.nome === 'Tema compartilhado').chave;
  const a01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  const a05 = estado.achados.find(a => a.idEstudo === 'FIC-05');
  estado = Nucleo.vincularAchado(estado, a01.codigo, chaveTema);
  estado = Nucleo.vincularAchado(estado, a05.codigo, chaveTema);

  const pares = Nucleo.possiveisRepeticoes(estado).filter(p => p.chave === 'A01|A05');
  assert.equal(pares.length, 1, 'mesmo par aparece uma única vez');
  assert.equal(pares[0].temas.length, 2, 'os dois temas em comum ficam registrados no mesmo par');
  assert.deepEqual(pares[0].temas.map(t => t.chave).sort(),
    ['controle pressorico', chaveTema].sort(), 'temas do par preservados');
});

test('filtro por possível repetição funciona e resultado nulo continua nulo', () => {
  let estado = importar(csvFicticio);
  assert.equal(Nucleo.visao(estado).visiveis, 10, 'sem filtro, todos visíveis');

  estado = Nucleo.aplicarFiltros(estado, { possivelRepeticao: true });
  let vista = Nucleo.visao(estado);
  assert.equal(vista.visiveis, 4, 'filtro mostra os 4 achados dos 2 pares candidatos');
  const codigos = vista.grupos.reduce((lista, g) => lista.concat(g.achados.map(a => a.codigo)), []).sort();
  assert.deepEqual(codigos, ['A01', 'A02', 'A05', 'A07'], 'códigos dos candidatos');

  // Rejeitar um par tira os dois achados do filtro; o outro par continua.
  estado = Nucleo.decidirRepeticao(estado, 'A01|A05', 'rejeitada');
  assert.equal(Nucleo.visao(estado).visiveis, 2, 'par rejeitado sai do filtro');
  // Confirmar o outro par mantém os achados no filtro (agora como repetidos).
  estado = Nucleo.decidirRepeticao(estado, 'A02|A07', 'confirmada');
  assert.equal(Nucleo.visao(estado).visiveis, 2, 'par confirmado continua visível no filtro');

  // FIC-06 continua resultado nulo, nunca benefício, com ou sem filtro.
  const fic06 = estado.achados.find(a => a.idEstudo === 'FIC-06');
  assert.equal(fic06.resultadoNulo, true, 'FIC-06 permanece resultado nulo');
  assert.ok(fic06.avisos.some(m => m.includes('Resultado nulo')), 'aviso de resultado nulo mantido');

  estado = Nucleo.aplicarFiltros(estado, { possivelRepeticao: false });
  assert.equal(Nucleo.visao(estado).visiveis, 10, 'desligar o filtro restaura todos');
});

test('regra de repetição no app e no README descreve a regra real', () => {
  const regra = Nucleo.textoRegraRepeticao();
  assert.match(regra, /sem IA/i, 'regra diz que não usa IA');
  assert.match(regra, /textual/i, 'regra diz que a comparação é textual');
  assert.match(regra, /25%/, 'regra informa o limiar de similaridade');
  assert.match(regra, /4 primeiros caracteres/i, 'regra explica a aproximação por prefixo');
  assert.match(regra, /falsos positivos/i, 'regra admite o falso positivo do prefixo');
  assert.match(regra, /Sem tema não conta/i, 'regra exclui Sem tema');
  assert.match(regra, /direção vazia não forma par/i, 'regra documenta o portão de direção');
  assert.match(regra, /unidades de medida ou tempo/i, 'regra diz que unidades não contam');
  assert.match(regra, /par é único na sessão/i, 'regra diz que o par é único');
  assert.match(regra, /Números, palavras comuns/i, 'regra deixa claro que número isolado não marca');
  assert.match(regra, /decisão é sempre humana/i, 'regra preserva a confirmação humana');
  assert.match(regra,
    /idênticos após normalização e compartilham ao menos um termo significativo/i,
    'regra de texto idêntico exige ao menos um termo significativo em comum');

  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  [
    /possível repetição/i,
    /Jaccard/,
    /4 primeiros caracteres/i,
    /falsos?\s+positivos?/i,
    /Sem tema/,
    /direção vazia não forma par/i,
    /unidades de medida e de tempo/i,
    /50 pares pendentes por vez/i,
    /idênticos depois de normalização[\s\S]*compartilham ao menos um termo significativo/i,
    /não é\s+marcado[\s\S]*não tem botão Confirmar\/Rejeitar/i,
    /Editar o resultado/i,
    /situação do trecho[\s\S]*não descarta\s+a decisão/i,
    /Mover o achado de tema/i,
    /excluir um tema[\s\S]*descarta as decisões/i,
    /nova confirmação|feita de novo/i,
    /decisão aparece ao lado dos\s+botões/i,
    /pares rejeitados continuam visíveis/i
  ].forEach((padrao) => {
    assert.match(readme, padrao, 'README documenta a regra real: ' + padrao);
  });
});

test('decisão de repetição mostra retorno junto aos botões e mantém o par no lugar', () => {
  assert.match(html, /status-decisao/, 'interface tem retorno textual junto aos botões');
  assert.match(html, /Decisão registrada: achado repetido\./, 'confirmar mostra retorno explícito');
  assert.match(html, /Decisão registrada: repetição rejeitada\./, 'rejeitar mostra retorno explícito');
  assert.match(html, /Aguardando sua decisão\./, 'par pendente indica que aguarda decisão');
  assert.match(html, /focus\(\{ preventScroll: true \}\)/, 'foco não rola a página após a decisão');
  assert.match(html, /\.acoes-repeticao button\[aria-pressed="true"\]/,
    'botão ativo tem destaque visual');
  assert.match(html, /Nucleo\.paresExibidos\(pares, LIMITE_PARES_PENDENTES\)/,
    'painel limita só os pendentes e mantém os decididos visíveis');
});

test('acima de 50 pares, decidir libera vaga sem esconder o par decidido', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  let linhas = cabecalho;
  for (let n = 0; n < 8; n++) {
    linhas += 'E1;Silva (2020);Queda da pressão arterial sistólica;Controle pressórico;a favor;Pressão arterial sistólica\n';
    linhas += 'E2;Souza (2021);Queda da pressão arterial sistólica;Controle pressórico;a favor;Pressão arterial sistólica\n';
  }

  let estado = importar(linhas);
  let pares = Nucleo.possiveisRepeticoes(estado);
  assert.equal(pares.length, 64, 'conjunto fictício gera 64 pares pendentes');
  assert.ok(pares.every(p => p.status === 'pendente'), 'todos começam pendentes');

  const limite = 50;
  let exibidos = Nucleo.paresExibidos(pares, limite);
  assert.equal(exibidos.length, 50, 'mostra no máximo 50 pendentes');
  const ocultos = pares.filter(p => !exibidos.includes(p));
  assert.equal(ocultos.length, 14, 'os demais pendentes ficam fora da exibição');

  const decidido = exibidos[0];
  const indiceAntes = exibidos.indexOf(decidido);
  estado = Nucleo.decidirRepeticao(estado, decidido.chave, 'rejeitada');
  pares = Nucleo.possiveisRepeticoes(estado);
  exibidos = Nucleo.paresExibidos(pares, limite);

  const decididoDepois = pares.find(p => p.chave === decidido.chave);
  assert.equal(decididoDepois.status, 'rejeitada', 'rejeitar muda só o status do par');
  assert.equal(exibidos.indexOf(decididoDepois), indiceAntes,
    'o par decidido permanece na mesma posição');
  assert.ok(exibidos.some(p => p.chave === ocultos[0].chave),
    'decidir libera vaga para o próximo pendente');
  assert.equal(exibidos.filter(p => p.status === 'pendente').length, limite,
    'o limite continua valendo só para pendentes');
  assert.equal(exibidos.filter(p => p.status === 'rejeitada').length, 1,
    'o par decidido não some da lista');
  assert.equal(estado.achados.length, 16, 'decidir não apaga achados');
});

test('colisão de prefixo vira candidato e o painel mostra as duas grafias', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  const estado = importar(cabecalho +
    'E1;Silva (2020);Pressão arterial sistólica elevada;Controle pressórico;a favor;Pressão arterial sistólica\n' +
    'E2;Souza (2021);Presença de artrite sistêmica;Controle pressórico;a favor;Presença de artrite sistêmica\n');

  const pares = Nucleo.possiveisRepeticoes(estado);
  assert.equal(pares.length, 1, 'a colisão de prefixo é sinalizada como candidato');
  const par = pares[0];
  assert.ok(par.termosComuns.includes('pressao') && par.termosComuns.includes('sistolica'),
    'os termos do lado A aparecem no par');
  assert.ok(!par.achadoB.desfecho.includes('pressão') && !par.achadoB.desfecho.includes('sistólica'),
    'o lado B não contém literalmente as palavras do lado A (falso positivo esperado)');

  const detalhado = par.termosComunsDetalhados || [];
  const pressao = detalhado.find(t => t.palavraA === 'pressao');
  const sistolica = detalhado.find(t => t.palavraA === 'sistolica');
  assert.equal(pressao && pressao.palavraB, 'presenca', 'painel mostra "pressão ≈ presença"');
  assert.equal(sistolica && sistolica.palavraB, 'sistemica', 'painel mostra "sistólica ≈ sistêmica"');
  assert.match(html, /≈/, 'interface usa o símbolo de aproximação entre as grafias');
  assert.match(html, /textoRegraRepeticao\(\)/, 'interface exibe a regra textual');
});

test('flexão que colapsa no prefixo ainda forma par quando o texto é idêntico', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  const estado = importar(cabecalho +
    'E1;Silva (2020);Medicação e medicamento;Uso de medicamentos;a favor;\n' +
    'E2;Souza (2021);Medicação e medicamento;Uso de medicamentos;a favor;\n');

  const pares = Nucleo.possiveisRepeticoes(estado);
  assert.equal(pares.length, 1, 'texto idêntico não se perde quando só sobra um prefixo em comum');
  assert.equal(pares[0].textoIdentico, true, 'o par registra que os textos são idênticos após normalização');
  const detalhe = pares[0].termosComunsDetalhados[0];
  assert.equal(detalhe.palavraA, 'medicacao');
  assert.equal(detalhe.palavraB, 'medicacao',
    'as duas linhas idênticas usam a mesma grafia; o par não se perde');
});

test('unidades de medida e de tempo sozinhas não sustentam um par', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  const estado = importar(cabecalho +
    'E1;Silva (2020);Caiu 5 mmHg em 6 meses;Controle pressórico;a favor;Pressão arterial\n' +
    'E2;Souza (2021);Subiu 7 mmHg em 12 meses;Controle pressórico;a favor;Escore de conhecimento\n');

  assert.equal(Nucleo.possiveisRepeticoes(estado).length, 0,
    'mmHg, meses e números não sustentam repetição quando o conteúdo é diferente');
});

test('direção vazia nos dois lados não forma par (portão explícito)', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  const estado = importar(cabecalho +
    'E1;Silva (2020);Queda de 5 mmHg na pressão arterial;Controle pressórico;;Pressão arterial\n' +
    'E2;Souza (2021);Queda de 5 mmHg na pressão arterial;Controle pressórico;;Pressão arterial\n');

  assert.equal(Nucleo.possiveisRepeticoes(estado).length, 0,
    'sem direção informada nos dois lados, o par não é marcado');
});

test('editar o resultado descarta a decisão e exige nova confirmação', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  let estado = importar(cabecalho +
    'E1;Silva (2020);Caiu cinco;Controle pressórico;a favor;Dor\n' +
    'E2;Souza (2021);Caiu cinco;Controle pressórico;a favor;Dor\n');

  const par = Nucleo.possiveisRepeticoes(estado)[0];
  estado = Nucleo.decidirRepeticao(estado, par.chave, 'confirmada');
  const codigoB = par.codigoB;
  assert.equal(Nucleo.rotuloRepeticao(estado, codigoB), 'Achado repetido',
    'depois de confirmar, o achado aparece como repetido');

  estado = Nucleo.editarAchado(estado, codigoB, {
    resultado: 'Subiu sete'
  });
  assert.equal(estado.repeticoes[par.chave], undefined,
    'editar descarta a decisão do par que envolve o achado');
  assert.equal(Nucleo.rotuloRepeticao(estado, codigoB), null,
    'com o texto novo, o achado deixa de ser repetido');

  estado = Nucleo.editarAchado(estado, codigoB, {
    resultado: 'Caiu cinco'
  });
  assert.ok(Nucleo.possiveisRepeticoes(estado).some(p => p.chave === par.chave),
    'ao voltar o texto, o par volta a ser candidato');
  assert.equal(Nucleo.rotuloRepeticao(estado, codigoB), 'Possível repetição',
    'a confirmação antiga não reaparece sozinha');
  const novoPar = Nucleo.possiveisRepeticoes(estado).find(p => p.chave === par.chave);
  assert.equal(novoPar.status, 'pendente', 'o par volta pendente e pede nova decisão');
});

test('editar situação do trecho ou observações não perde a confirmação', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  let estado = importar(cabecalho +
    'E1;Silva (2020);Caiu cinco;Controle pressórico;a favor;Dor\n' +
    'E2;Souza (2021);Caiu cinco;Controle pressórico;a favor;Dor\n');

  const par = Nucleo.possiveisRepeticoes(estado)[0];
  estado = Nucleo.decidirRepeticao(estado, par.chave, 'confirmada');

  estado = Nucleo.editarAchado(estado, par.codigoB, {
    situacaoTrecho: 'resumo',
    observacoes: 'Conferido na revisão'
  });
  assert.equal(estado.repeticoes[par.chave], 'confirmada',
    'situação e observações não entram na regra e mantêm a decisão');
  assert.equal(Nucleo.rotuloRepeticao(estado, par.codigoB), 'Achado repetido',
    'o achado continua repetido depois da edição desses campos');

  estado = Nucleo.editarAchado(estado, par.codigoB, { resultado: 'Outro texto' });
  assert.equal(estado.repeticoes[par.chave], undefined,
    'mudar o resultado continua descartando a decisão');
});

test('texto idêntico sem termo significativo em comum não forma par', () => {
  const cabecalho = 'id_estudo;autor_ano;resultado;tema;direcao;desfecho\n';
  const estado = importar(cabecalho +
    'E1;Silva (2020);5 mmHg em 6 meses;Controle pressórico;a favor;\n' +
    'E2;Souza (2021);5 mmHg em 6 meses;Controle pressórico;a favor;\n');

  assert.equal(Nucleo.possiveisRepeticoes(estado).length, 0,
    'texto igual só com números/unidades não basta: falta termo significativo');
});

test('mover o achado de tema descarta a decisão e pede nova confirmação', () => {
  let estado = importar(csvFicticio);
  const a01 = estado.achados.find(a => a.idEstudo === 'FIC-01');
  const tema = estado.temas.find(t => t.nome === 'Controle pressórico');
  assert.ok(tema, 'tema do par existe no conjunto fictício');

  estado = Nucleo.decidirRepeticao(estado, 'A01|A05', 'confirmada');
  assert.equal(Nucleo.rotuloRepeticao(estado, a01.codigo), 'Achado repetido');

  estado = Nucleo.desvincularAchado(estado, a01.codigo, tema.chave);
  assert.equal(estado.repeticoes['A01|A05'], undefined,
    'desvincular o tema descarta a decisão do par');
  assert.ok(!Nucleo.possiveisRepeticoes(estado).some(p => p.chave === 'A01|A05'),
    'sem o tema em comum, o par deixa de ser candidato');

  estado = Nucleo.vincularAchado(estado, a01.codigo, tema.chave);
  const par = Nucleo.possiveisRepeticoes(estado).find(p => p.chave === 'A01|A05');
  assert.ok(par, 'revincular o tema traz o par de volta');
  assert.equal(par.status, 'pendente', 'o par volta pendente, não confirmado');
  assert.equal(Nucleo.rotuloRepeticao(estado, a01.codigo), 'Possível repetição',
    'a confirmação antiga não reaparece sozinha');
});

test('excluir tema descarta as decisões dos pares do achado', () => {
  let estado = importar(csvFicticio);
  const tema = estado.temas.find(t => t.nome === 'Controle pressórico');
  estado = Nucleo.decidirRepeticao(estado, 'A01|A05', 'confirmada');

  estado = Nucleo.excluirTema(estado, tema.chave);
  assert.equal(estado.repeticoes['A01|A05'], undefined,
    'excluir o tema descarta a decisão dos pares que envolvem os achados');
  assert.ok(!Nucleo.possiveisRepeticoes(estado).some(p => p.chave === 'A01|A05'),
    'o par some quando o tema deixa de existir');
  assert.equal(Nucleo.rotuloRepeticao(estado, 'A01'), null,
    'o achado deixa de aparecer como repetido');
});

// --- 10. Matriz de síntese rastreável (Issue #18) -----------------------

test('matriz organiza uma tabela por tema com Sem tema primeiro e exibe todos os campos esperados', () => {
  const estado = importar(csvFicticio);
  const m = Nucleo.matriz(estado);

  assert.equal(m.totalAchados, 10, '10 achados distintos');
  assert.equal(m.totalEstudos, 10, '10 estudos distintos');
  assert.equal(m.totalVinculos, 10, '10 vínculos achado x tema inicialmente');

  assert.equal(m.grupos[0].chave, 'sem-tema', 'Sem tema é o primeiro grupo da matriz');
  assert.equal(m.grupos[0].nome, 'Sem tema');
  assert.equal(m.grupos[0].contagemAchados, 1, 'FIC-10 aparece em Sem tema');
  assert.equal(m.grupos[0].linhas[0].idEstudo, 'FIC-10');
  assert.equal(m.grupos[0].linhas[0].semTema, true);

  const nomesTemas = m.grupos.slice(1).map(g => g.nome);
  const esperados = Nucleo.temasOrdenados(estado).map(t => t.nome);
  assert.deepEqual(nomesTemas, esperados, 'tabelas por tema na mesma ordem alfabética pt-BR');

  const pressao = m.grupos.find(g => g.nome === 'Controle pressórico');
  assert.ok(pressao, 'tabela de Controle pressórico existe');
  assert.equal(pressao.contagemAchados, 2, '2 linhas em Controle pressórico');
  assert.equal(pressao.contagemEstudos, 2, '2 estudos distintos em Controle pressórico');

  const a01 = pressao.linhas[0];
  assert.equal(a01.codigo, 'A01');
  assert.equal(a01.estudo, 'Quimera & Borduna (2018)');
  assert.equal(a01.idEstudo, 'FIC-01');
  assert.equal(a01.desfecho, 'Pressão arterial sistólica (mmHg) após 6 meses');
  assert.match(a01.resultado, /Queda média de 6,4 mmHg/);
  assert.equal(a01.direcao, 'a favor');
  assert.match(a01.trecho, /a pressão arterial sistólica caiu/);
  assert.equal(a01.situacaoTrecho, 'literal');
  assert.equal(a01.semTrechoLiteral, false);
  assert.equal(a01.resultadoNulo, false);
  assert.equal(a01.linha, 2, 'linha da planilha preservada');
  assert.equal(a01.localizacao, 'p. 6, Resultados, 2º parágrafo');
  assert.match(a01.observacoes, /Financiamento público/);
  assert.equal(a01.contexto.pais, 'Brasil');
  assert.equal(a01.contexto.desenho, 'Ensaio clínico randomizado');
  assert.equal(a01.contexto.amostra, '240');
  assert.deepEqual(a01.avisos, ['Possível repetição'], 'A01 sinaliza o par pendente');

  // FIC-09 tem aviso de sem trecho literal (resumo/paráfrase).
  const autogestao = m.grupos.find(g => g.nome === 'Autogestão e aceitação');
  const a09 = autogestao.linhas[0];
  assert.equal(a09.idEstudo, 'FIC-09');
  assert.equal(a09.situacaoTrecho, 'resumo');
  assert.equal(a09.semTrechoLiteral, true);
  assert.ok(a09.avisos.includes('Sem trecho literal (resumo/paráfrase).'),
    'aviso de sem trecho literal presente na matriz');

  // Comparecimento a consultas mostra FIC-03 (a favor) e FIC-08 (neutro / resultado nulo)
  // lado a lado com desfecho e direção visíveis, sem classificar contradição.
  const comparecimento = m.grupos.find(g => g.nome === 'Comparecimento a consultas');
  assert.equal(comparecimento.linhas.length, 2);
  assert.equal(comparecimento.linhas[0].direcao, 'a favor');
  assert.equal(comparecimento.linhas[1].direcao, 'neutro');
  assert.equal(comparecimento.linhas[1].resultadoNulo, true);
  assert.ok(comparecimento.linhas[1].avisos.some(av => av.includes('Resultado nulo')),
    'resultado nulo sinalizado nos avisos da matriz');
});

test('matriz exibe achado em dois temas com o mesmo código sem inflar totais e conta estudos distintos', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.vincularAchado(estado, 'A01', 'adesao medicamentosa');
  const m = Nucleo.matriz(estado);

  assert.equal(m.totalAchados, 10, 'total de achados distintos não infla');
  assert.equal(m.totalEstudos, 10, 'total de estudos distintos não infla');
  assert.equal(m.totalVinculos, 11, '11 linhas de vínculo achado x tema');

  const pressao = m.grupos.find(g => g.chave === 'controle pressorico');
  const adesao = m.grupos.find(g => g.chave === 'adesao medicamentosa');
  const l1 = pressao.linhas.find(l => l.codigo === 'A01');
  const l2 = adesao.linhas.find(l => l.codigo === 'A01');
  assert.ok(l1 && l2, 'A01 aparece nos dois temas');
  assert.notEqual(l1.chaveLinha, l2.chaveLinha, 'cada vínculo achado x tema tem chave de linha única');
  assert.equal(l1.emMultiplosTemas, true);
  assert.deepEqual(l1.outrosTemas, ['Adesão medicamentosa']);
  assert.deepEqual(l2.outrosTemas, ['Controle pressórico']);

  // Um mesmo estudo com dois achados no mesmo tema gera 2 linhas e conta 1 estudo.
  const doisDoMesmo = importar('id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2020);Resultado um;Tema X\n' +
    'E1;Silva (2020);Resultado dois;Tema X\n');
  const mMesmo = Nucleo.matriz(doisDoMesmo);
  const temaX = mMesmo.grupos.find(g => g.nome === 'Tema X');
  assert.equal(temaX.contagemAchados, 2);
  assert.equal(temaX.contagemEstudos, 1);
});

test('editarAchado reflete na matriz, na ficha e nos avisos sem perder código, linha ou vínculos', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.vincularAchado(estado, 'A01', 'adesao medicamentosa');
  const trechoOriginal = estado.achados[0].trecho;
  const localizacaoOriginal = estado.achados[0].localizacao;

  estado = Nucleo.editarAchado(estado, 'A01', {
    resultado: 'Queda média revisada de 6,4 mmHg no grupo com lembretes',
    situacaoTrecho: 'resumo',
    observacoes: 'Conferido na revisão em dupla.'
  });

  const m = Nucleo.matriz(estado);
  const emPressao = m.grupos.find(g => g.chave === 'controle pressorico').linhas.find(l => l.codigo === 'A01');
  const emAdesao = m.grupos.find(g => g.chave === 'adesao medicamentosa').linhas.find(l => l.codigo === 'A01');
  [emPressao, emAdesao].forEach(linha => {
    assert.equal(linha.codigo, 'A01', 'código preservado');
    assert.equal(linha.linha, 2, 'linha da planilha preservada');
    assert.equal(linha.estudo, 'Quimera & Borduna (2018)', 'estudo preservado');
    assert.equal(linha.idEstudo, 'FIC-01', 'id_estudo preservado');
    assert.equal(linha.localizacao, localizacaoOriginal, 'localização preservada');
    assert.equal(linha.trecho, trechoOriginal, 'texto extraído do trecho preservado');
    assert.equal(linha.resultado, 'Queda média revisada de 6,4 mmHg no grupo com lembretes');
    assert.equal(linha.situacaoTrecho, 'resumo');
    assert.equal(linha.semTrechoLiteral, true);
    assert.equal(linha.observacoes, 'Conferido na revisão em dupla.');
    assert.deepEqual(linha.temas, ['Controle pressórico', 'Adesão medicamentosa'], 'vínculos preservados');
    assert.ok(linha.avisos.includes('Sem trecho literal (resumo/paráfrase).'),
      'aviso derivado atualizado após edição da situação do trecho');
  });

  // Também reflete na Visão geral (ficha) e no filtro semTrechoLiteral.
  const vistaFiltrada = Nucleo.visao(Nucleo.aplicarFiltros(estado, { semTrechoLiteral: true }));
  assert.equal(vistaFiltrada.visiveis, 2, 'agora A01 e A09 aparecem no filtro sem trecho literal');
  const fichaA01 = estado.achados.find(a => a.codigo === 'A01');
  assert.equal(fichaA01.resultado, 'Queda média revisada de 6,4 mmHg no grupo com lembretes');
  assert.equal(fichaA01.observacoes, 'Conferido na revisão em dupla.');

  // Mudar FIC-09 (A09) de resumo para literal remove o aviso de sem trecho literal;
  // mudar para ausente atualiza o aviso para trecho ausente.
  estado = Nucleo.editarAchado(estado, 'A09', { situacaoTrecho: 'literal', observacoes: '' });
  const a09Literal = Nucleo.matriz(estado).grupos.find(g => g.nome === 'Autogestão e aceitação').linhas[0];
  assert.equal(a09Literal.semTrechoLiteral, false);
  assert.equal(a09Literal.observacoes, '');
  assert.ok(!a09Literal.avisos.some(av => av.includes('Sem trecho literal')),
    'aviso de sem trecho literal some quando situação vira literal');

  estado = Nucleo.editarAchado(estado, 'A09', { situacaoTrecho: 'ausente' });
  const a09Ausente = Nucleo.matriz(estado).grupos.find(g => g.nome === 'Autogestão e aceitação').linhas[0];
  assert.equal(a09Ausente.semTrechoLiteral, true);
  assert.ok(a09Ausente.avisos.includes('Sem trecho literal (trecho ausente).'),
    'aviso atualizado para trecho ausente');
});

test('editarAchado recusa resultado vazio ou situação inválida e ignora campos protegidos', () => {
  let estado = importar(csvFicticio);
  const antes = {
    codigo: estado.achados[0].codigo,
    linha: estado.achados[0].linha,
    estudoChave: estado.achados[0].estudoChave,
    resultado: estado.achados[0].resultado,
    situacaoTrecho: estado.achados[0].situacaoTrecho,
    observacoes: estado.achados[0].observacoes,
    temaChaves: estado.achados[0].temaChaves.slice()
  };

  estado = Nucleo.editarAchado(estado, 'A01', { resultado: '   ', observacoes: 'não deve salvar' });
  assert.equal(estado.achados[0].resultado, antes.resultado, 'resultado vazio recusado');
  assert.equal(estado.achados[0].observacoes, antes.observacoes, 'edição inválida não aplica parcial');

  estado = Nucleo.editarAchado(estado, 'A01', { situacaoTrecho: 'invalida', observacoes: 'não deve salvar' });
  assert.equal(estado.achados[0].situacaoTrecho, antes.situacaoTrecho, 'situação inválida recusada');
  assert.equal(estado.achados[0].observacoes, antes.observacoes);

  estado = Nucleo.editarAchado(estado, 'A01', {
    codigo: 'A99',
    linha: 999,
    estudoChave: 'forjado',
    temaChaves: [],
    resultado: 'Texto <script>alert(1)</script> mantido como texto'
  });
  assert.equal(estado.achados[0].codigo, antes.codigo, 'código nunca muda');
  assert.equal(estado.achados[0].linha, antes.linha, 'linha nunca muda');
  assert.equal(estado.achados[0].estudoChave, antes.estudoChave, 'estudo nunca muda');
  assert.deepEqual(estado.achados[0].temaChaves, antes.temaChaves, 'vínculos de tema nunca mudam');
  assert.equal(estado.achados[0].resultado, 'Texto <script>alert(1)</script> mantido como texto');
});

test('exportarMatrizTexto gera texto com tabulação colável com os mesmos achados e edições', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.vincularAchado(estado, 'A01', 'adesao medicamentosa');
  estado = Nucleo.editarAchado(estado, 'A01', {
    resultado: 'Linha 1\nLinha 2 com\ttabulação',
    observacoes: 'Nota\tcom\nquebra'
  });

  const tsv = Nucleo.exportarMatrizTexto(estado);
  const linhas = tsv.split('\n');
  const m = Nucleo.matriz(estado);
  assert.equal(linhas.length, 1 + m.totalVinculos, 'cabeçalho + uma linha por vínculo achado x tema');

  const cab = linhas[0].split('\t');
  assert.equal(cab.length, 12, '12 colunas tabuladas');
  assert.equal(cab[0], 'Tema');
  assert.equal(cab[1], 'Código');
  assert.equal(cab[2], 'Estudo');
  assert.equal(cab[4], 'Resultado relatado');
  assert.equal(cab[5], 'Direção');
  assert.equal(cab[6], 'Trecho-fonte');
  assert.equal(cab[11], 'Avisos');

  linhas.slice(1).forEach((l, i) => {
    assert.equal(l.split('\t').length, 12, 'linha ' + (i + 1) + ' preserva exatamente 12 colunas');
  });

  const linhasA01 = linhas.slice(1).filter(l => l.split('\t')[1] === 'A01');
  assert.equal(linhasA01.length, 2, 'A01 aparece nos dois temas vinculados com o mesmo código');
  linhasA01.forEach(l => {
    const cols = l.split('\t');
    assert.equal(cols[4], 'Linha 1 Linha 2 com tabulação', 'quebras e tabs internos higienizados no TSV');
    assert.equal(cols[10], 'Nota com quebra', 'observações editadas refletidas no TSV');
  });
  assert.ok(linhas.slice(1).some(l => l.startsWith('Sem tema\tA10\t')), 'Sem tema presente no texto copiado');
});

test('CSV e XLSX produzem exatamente a mesma matriz e o mesmo texto exportado', () => {
  const matrizDados = csvParaMatriz(csvFicticio);
  const xlsxBytes = criarXlsxDeLinhas(matrizDados);
  const estadoCsv = Nucleo.importarCsv(csvFicticio);
  const estadoXlsx = Nucleo.importarXlsx(xlsxBytes);
  assert.deepEqual(Nucleo.matriz(estadoXlsx), Nucleo.matriz(estadoCsv),
    'matriz gerada de .xlsx é idêntica à do .csv');
  assert.equal(Nucleo.exportarMatrizTexto(estadoXlsx), Nucleo.exportarMatrizTexto(estadoCsv),
    'TSV gerado de .xlsx é idêntico ao do .csv');
});

test('editarAchado recusa situacaoTrecho literal com trecho_fonte vazio, código inexistente e alteracoes nulo', () => {
  let estado = importar(
    'id_estudo;autor_ano;resultado;trecho_fonte;tema\n' +
    'F1;Alves (2022);Resultado sem citação;;Tema Base\n' +
    'F2;Bruno (2023);Resultado com espaços;   ;Tema Base\n'
  );
  assert.equal(estado.achados[0].trecho, '');
  assert.equal(estado.achados[0].situacaoTrecho, 'ausente');
  assert.equal(estado.achados[0].semTrechoLiteral, true);
  assert.equal(estado.achados[1].trecho, '');
  assert.equal(estado.achados[1].situacaoTrecho, 'ausente');

  estado = Nucleo.editarAchado(estado, 'A01', {
    situacaoTrecho: 'literal',
    observacoes: 'não deve salvar'
  });
  assert.equal(estado.achados[0].situacaoTrecho, 'ausente', 'literal recusado quando trecho_fonte está vazio');
  assert.equal(estado.achados[0].semTrechoLiteral, true, 'marca semTrechoLiteral preservada');
  assert.equal(estado.achados[0].observacoes, '', 'recusa não aplica alteração parcial');
  const linhaA01 = Nucleo.matriz(estado).grupos.find(g => g.nome === 'Tema Base').linhas[0];
  assert.ok(linhaA01.avisos.includes('Sem trecho literal (trecho ausente).'),
    'aviso de sem trecho literal mantido na matriz');

  // Mesmo quando o objeto tiver apenas espaços no trecho, literal continua recusado.
  estado.achados[1].trecho = '   ';
  estado = Nucleo.editarAchado(estado, 'A02', { situacaoTrecho: 'literal', resultado: 'Não deve salvar' });
  assert.equal(estado.achados[1].situacaoTrecho, 'ausente');
  assert.equal(estado.achados[1].resultado, 'Resultado com espaços');

  // Código inexistente e alteracoes nulo preservam o estado sem erro.
  const antesA01 = estado.achados[0].resultado;
  const retInexistente = Nucleo.editarAchado(estado, 'A99', { resultado: 'Outro', observacoes: 'Nota' });
  assert.equal(retInexistente, estado);
  assert.equal(estado.achados[0].resultado, antesA01);

  const retAltNulo = Nucleo.editarAchado(estado, 'A01', null);
  assert.equal(retAltNulo, estado);
  assert.equal(estado.achados[0].resultado, antesA01);

  assert.equal(Nucleo.editarAchado(null, 'A01', { resultado: 'X' }), null);
});

test('matriz trata Sem tema vazio e reflete renomearTema e excluirTema', () => {
  let estado = importar(
    'id_estudo;autor_ano;resultado;tema\n' +
    'E1;Silva (2021);Achado um;Tema Alfa\n' +
    'E2;Souza (2022);Achado dois;Tema Beta\n'
  );

  // Quando todos os achados têm tema, Sem tema continua primeiro com 0 achados.
  let m = Nucleo.matriz(estado);
  assert.equal(m.grupos[0].chave, 'sem-tema');
  assert.equal(m.grupos[0].nome, 'Sem tema');
  assert.equal(m.grupos[0].contagemAchados, 0);
  assert.equal(m.grupos[0].contagemEstudos, 0);
  assert.deepEqual(m.grupos[0].linhas, []);

  // Vincula A01 também ao Tema Beta e renomeia Tema Beta -> Tema Zeta.
  estado = Nucleo.vincularAchado(estado, 'A01', 'tema beta');
  estado = Nucleo.renomearTema(estado, 'tema beta', 'Tema Zeta');
  m = Nucleo.matriz(estado);
  assert.deepEqual(m.grupos.map(g => g.nome), ['Sem tema', 'Tema Alfa', 'Tema Zeta']);
  const a01Alfa = m.grupos.find(g => g.nome === 'Tema Alfa').linhas.find(l => l.codigo === 'A01');
  assert.deepEqual(a01Alfa.outrosTemas, ['Tema Zeta'], 'outrosTemas reflete renomeação');
  assert.deepEqual(a01Alfa.temas, ['Tema Alfa', 'Tema Zeta']);

  // Exclui Tema Zeta: tabela some, A02 vai para Sem tema e A01 permanece em Tema Alfa.
  estado = Nucleo.excluirTema(estado, 'tema zeta');
  m = Nucleo.matriz(estado);
  assert.deepEqual(m.grupos.map(g => g.nome), ['Sem tema', 'Tema Alfa']);
  assert.equal(m.totalAchados, 2, 'nenhum achado perdido ao excluir tema');
  assert.equal(m.totalEstudos, 2);
  assert.equal(m.totalVinculos, 2);
  assert.equal(m.grupos[0].contagemAchados, 1);
  assert.equal(m.grupos[0].linhas[0].codigo, 'A02');
  assert.equal(m.grupos[0].linhas[0].semTema, true);
  const a01Restante = m.grupos[1].linhas.find(l => l.codigo === 'A01');
  assert.equal(a01Restante.emMultiplosTemas, false);
  assert.deepEqual(a01Restante.outrosTemas, []);
});

test('matriz(null) e exportarMatrizTexto(null) retornam saída vazia segura', () => {
  assert.deepEqual(Nucleo.matriz(null), {
    grupos: [],
    totalAchados: 0,
    totalEstudos: 0,
    totalVinculos: 0
  });
  assert.deepEqual(Nucleo.matriz(undefined), {
    grupos: [],
    totalAchados: 0,
    totalEstudos: 0,
    totalVinculos: 0
  });
  const tsvNulo = Nucleo.exportarMatrizTexto(null);
  const linhas = tsvNulo.split('\n');
  assert.equal(linhas.length, 1, 'apenas o cabeçalho quando estado é nulo');
  const cols = linhas[0].split('\t');
  assert.equal(cols.length, 12);
  assert.equal(cols[0], 'Tema');
  assert.equal(cols[11], 'Avisos');
});

test('matriz e cópia refletem as decisões de repetição sem alterar os dados', () => {
  const estado = importar(csvFicticio);
  const dadosAntes = JSON.stringify({ achados: estado.achados, estudos: estado.estudos, temas: estado.temas });
  const rotulos = Object.fromEntries(['FIC-01', 'FIC-05', 'FIC-02', 'FIC-07'].map(id => [id, 'Possível repetição']));
  function conferir() {
    const linhas = Nucleo.matriz(estado).grupos.flatMap(grupo => grupo.linhas);
    const exportadas = Nucleo.exportarMatrizTexto(estado).split('\n').slice(1);
    linhas.forEach(linha => {
      const esperado = rotulos[linha.idEstudo] || null;
      assert.equal(linha.repeticao, esperado, linha.idEstudo);
      const copiada = exportadas.find(texto => texto.split('\t')[1] === linha.codigo).split('\t')[11];
      ['Possível repetição', 'Achado repetido'].forEach(rotulo => {
        assert.equal(linha.avisos.includes(rotulo), esperado === rotulo);
        assert.equal(copiada.includes(rotulo), esperado === rotulo);
      });
    });
    assert.equal(JSON.stringify({ achados: estado.achados, estudos: estado.estudos, temas: estado.temas }), dadosAntes);
  }
  conferir();
  Nucleo.decidirRepeticao(estado, 'A01|A05', 'confirmada');
  rotulos['FIC-01'] = rotulos['FIC-05'] = 'Achado repetido';
  conferir();
  Nucleo.decidirRepeticao(estado, 'A02|A07', 'rejeitada');
  delete rotulos['FIC-02'];
  delete rotulos['FIC-07'];
  conferir();
  Nucleo.decidirRepeticao(estado, 'A01|A05', 'rejeitada');
  delete rotulos['FIC-01'];
  delete rotulos['FIC-05'];
  conferir();
});

test('matriz mantém a marcação em múltiplos temas e acompanha a invalidação de decisões', () => {
  let estado = importar(csvFicticio);
  estado = Nucleo.vincularAchado(estado, 'A01', 'adesao medicamentosa');
  Nucleo.decidirRepeticao(estado, 'A01|A05', 'confirmada');
  const linhasDoAchado = () => Nucleo.matriz(estado).grupos.flatMap(grupo => grupo.linhas)
    .filter(linha => linha.codigo === 'A01');
  assert.equal(linhasDoAchado().length, 2);
  assert.ok(linhasDoAchado().every(linha => linha.repeticao === 'Achado repetido'));
  Nucleo.editarAchado(estado, 'A01', { observacoes: 'Nota fictícia de conferência' });
  assert.ok(linhasDoAchado().every(linha => linha.repeticao === 'Achado repetido'));
  Nucleo.editarAchado(estado, 'A01', { resultado: 'Relato fictício sobre satisfação com alimentação.' });
  assert.ok(linhasDoAchado().every(linha => linha.repeticao === 'Possível repetição'));
  assert.ok(linhasDoAchado().every(linha => !linha.avisos.includes('Achado repetido')));
  assert.ok(!Nucleo.exportarMatrizTexto(estado).includes('Achado repetido'));
});

test('matriz prioriza confirmação quando o achado tem outro par pendente ou rejeitado', () => {
  const estado = importar('id_estudo;autor_ano;resultado;tema;direcao;desfecho\n' +
    ['E1;Estudo fictício um', 'E2;Estudo fictício dois', 'E3;Estudo fictício três']
      .map(estudo => estudo + ';Redução da pressão arterial;Controle;a favor;Pressão arterial\n').join(''));
  Nucleo.decidirRepeticao(estado, 'A01|A02', 'confirmada');
  let linha = Nucleo.matriz(estado).grupos.flatMap(grupo => grupo.linhas).find(item => item.codigo === 'A01');
  assert.equal(linha.repeticao, 'Achado repetido');
  Nucleo.decidirRepeticao(estado, 'A01|A03', 'rejeitada');
  linha = Nucleo.matriz(estado).grupos.flatMap(grupo => grupo.linhas).find(item => item.codigo === 'A01');
  assert.equal(linha.repeticao, 'Achado repetido');
  Nucleo.decidirRepeticao(estado, 'A01|A02', 'rejeitada');
  linha = Nucleo.matriz(estado).grupos.flatMap(grupo => grupo.linhas).find(item => item.codigo === 'A01');
  assert.equal(linha.repeticao, null);
});

test('interface da Matriz de síntese suporta expansão por teclado, rolagem horizontal e script válido', () => {
  assert.match(html, /<section[^>]*id="tela-matriz"[\s\S]*?<div id="conteudo-matriz"><\/div>/i,
    'tela-matriz usa contêiner dinâmico #conteudo-matriz');
  assert.ok(!html.includes('será implementada na fatia\r\n      “05') && !html.includes('05 — Matriz de síntese rastreável'),
    'placeholder antigo da tela 4 foi substituído');
  assert.match(html, /\.tabela-rolavel\s*\{[^}]*overflow-x:\s*auto/i,
    'tabela da matriz tem rolagem horizontal para tela estreita');
  assert.match(html, /\.detalhe-matriz\s*\{[^}]*position:\s*sticky[^}]*max-width:/i,
    'painel expandido acompanha largura visível em telas estreitas');
  assert.match(html, /opt\.disabled\s*=\s*true/,
    'formulário desabilita opção literal quando trecho_fonte está vazio');
  assert.match(html, /aria-expanded/, 'controle de expansão expõe aria-expanded');
  assert.match(html, /aria-controls/, 'controle de expansão liga botão e linha detalhada via aria-controls');

  const uiInicio = html.indexOf('/* UI_INICIO */');
  const uiFim = html.indexOf('/* UI_FIM */');
  assert.ok(uiInicio !== -1 && uiFim !== -1, 'marcadores da UI encontrados');
  assert.doesNotThrow(() => new Function(html.slice(uiInicio, uiFim)),
    'script da interface compila sem erro de sintaxe');
});
