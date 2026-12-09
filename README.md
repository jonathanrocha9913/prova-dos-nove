# primeiro-projeto-ia

Projeto de estudo para praticar o uso de agentes de IA no desenvolvimento de software, com apoio das skills do curso.

## O app de síntese

Aplicativo local de apoio à síntese de uma revisão sistemática: lê a planilha de
extração (CSV), mostra os achados com a origem de cada um (estudo, linha e
trecho), agrupa os achados por tema (criar, renomear, excluir e vincular sem
perder achados) e prepara o terreno para a matriz e o prompt de verificação.
Especificação completa: Issue [#13](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/13).

### Como abrir o app

1. Abra a pasta `app/` deste repositório.
2. Dê **duplo clique** em `sintese.html` (ou arraste o arquivo para o navegador).
3. Não é preciso instalar nada, configurar servidor ou ter internet. Funciona
   em Chrome, Edge e Firefox atuais.
4. Na tela **1. Importar planilha**, escolha o arquivo
   `dados/estudos-ficticios.csv` para ver o app com o conjunto fictício de teste.

O app é um arquivo único. Ele não envia nada para a internet e não guarda a
planilha: ao fechar a página, o conteúdo some. Nada de dados reais de pacientes —
use somente planilhas de artigos publicados, com dados fictícios, sintéticos ou
anonimizados.

### Como rodar os testes

Requisito: [Node.js](https://nodejs.org) 18 ou mais novo (não precisa instalar
pacotes — os testes usam apenas a biblioteca padrão).

```powershell
node --test testes/nucleo.test.js
```

### O que os testes cobrem

A suíte `testes/nucleo.test.js` exercita o núcleo da sessão (arquivo + ajustes
→ estado visível), sem depender de navegador:

- importação do CSV fictício: 10 achados, 10 estudos, 18 colunas reconhecidas,
  nenhuma linha perdida, códigos A01–A10 na ordem;
- avisos de FIC-09 (sem trecho literal) e FIC-10 (tema vazio → Sem tema);
- resultado nulo de FIC-06 e FIC-08 como nulo, não como benefício;
- campos entre aspas com quebra de linha; aspas após espaço no início do campo;
  separador `;` e `,`; UTF-8 com BOM; codificação Windows-1252;
- cabeçalho tolerante a maiúsculas, acentos, espaços e sublinhados; colunas
  desconhecidas são ignoradas e listadas como não usadas;
- linhas totalmente vazias são contadas e informadas; linha em branco no meio
  conta, mas quebras de linha finais do arquivo não criam registro fantasma;
- linhas sem `autor_ano` ou `resultado` → aviso com linha e campo, sem descarte
  silencioso (os valores dessas linhas não são importados); `direcao`
  desconhecida → "não informado" com aviso;
- segunda importação: só substitui a sessão após confirmação explícita; CSV
  inválido mantém a sessão anterior;
- coluna obrigatória ausente → importação não começa, com mensagem clara;
- identidade do estudo: mesmo `autor_ano` com `id_estudo` diferente vira dois
  estudos com aviso; linha sem `id_estudo` gera aviso de código ausente; mesmo
  `id_estudo` com autor diferente mantém os dois registros com aviso; contagem de
  estudos distintos (um estudo com dois achados conta uma vez);
- grupos por tema com contagens; **Sem tema** sempre primeiro; filtros por aviso
  (sem trecho literal, sem tema, resultado nulo) que não escondem achados quando
  desligados;
- temas da sessão (Issue #17): temas da planilha entram sozinhos na importação;
  criar, renomear (nome único, sem diferenciar maiúsculas/acentos) e excluir
  (move para Sem tema, nunca apaga achado); vínculo de um achado a dois temas
  com o mesmo código, sem duplicar; **Sem tema** visível mesmo vazio; contagens
  por tema e totais gerais distintos (um achado em dois temas conta uma vez);
- privacidade: o app não usa rede, armazenamento, `innerHTML` nem `eval`;
  célula com `<script>` fica como texto.

O número da linha nos avisos é o número do registro (cabeçalho = 1), não a linha
física da planilha. É uma decisão da Issue #15: com campos multilinha, é o
registro que corresponde à linha da planilha.

### Aceite manual (não coberto por teste automático)

- Abrir `sintese.html` com duplo clique e percorrer as 5 telas;
- importar o CSV pelo seletor de arquivo e conferir resumo e avisos na tela;
- abrir a ficha de um achado e conferir a cadeia de rastreabilidade;
- testar os filtros na tela "Visão geral";
- na tela "Temas": criar um tema, renomear, excluir (confirmar que os achados
  vão para Sem tema) e verificar as contagens;
- na ficha de um achado: marcar dois temas ao mesmo tempo e conferir que o
  código não muda e o achado não duplica;
- testar em tela estreita (390 px) e navegação por teclado;
- colar o prompt gerado (fatia 07) no ChatGPT/Claude e conferir as checagens.

Registro do aceite manual fica na Issue do ticket correspondente.

## Estrutura

```
app/sintese.html          app em arquivo único (núcleo + interface)
dados/estudos-ficticios.* conjunto fictício de teste (Issue #5)
testes/nucleo.test.js     primeira suíte de testes automatizados
docs/                     pesquisas e documentação de agentes
GLOSSARY.md               vocabulário do domínio
```
