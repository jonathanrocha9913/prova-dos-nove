# primeiro-projeto-ia

Projeto de estudo para praticar o uso de agentes de IA no desenvolvimento de software, com apoio das skills do curso.

## O app de síntese

Aplicativo local de apoio à síntese de uma revisão sistemática: lê a planilha de
extração (CSV ou Excel `.xlsx`, totalmente offline), mostra os achados com a
origem de cada um (estudo, linha e trecho), agrupa os achados por tema (criar,
renomear, excluir e vincular sem perder achados), monta a **Matriz de síntese**
rastreável por tema (com expansão por mouse e teclado, edição preservando código
e vínculos e cópia em texto/tabulação), sinaliza possíveis repetições entre
estudos para confirmação humana e prepara o terreno para o prompt de verificação.
Especificação completa: Issue [#13](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/13).

### Como abrir o app

1. Abra a pasta `app/` deste repositório.
2. Dê **duplo clique** em `sintese.html` (ou arraste o arquivo para o navegador).
3. Não é preciso instalar nada, configurar servidor ou ter internet. Funciona
   em Chrome, Edge e Firefox atuais.
4. Na tela **1. Importar planilha**, escolha o arquivo
   `dados/estudos-ficticios.csv` (ou a mesma planilha salva em `.xlsx`) para ver
   o app com o conjunto fictício de teste.

O app é um arquivo único, com a leitura de `.xlsx` embutida sem CDN nem rede.
Ele não envia nada para a internet e não guarda a planilha: ao fechar a página,
o conteúdo some. Arquivos antigos `.xls` são recusados com uma mensagem simples
orientando salvar como `.xlsx` ou `.csv`. Nada de dados reais de pacientes —
use somente planilhas de artigos publicados, com dados fictícios, sintéticos ou
anonimizados.

### Como rodar os testes

Requisito: [Node.js](https://nodejs.org) 18 ou mais novo (não precisa instalar
pacotes — os testes usam apenas a biblioteca padrão).

```powershell
node --test testes/nucleo.test.js
```

### Regra de possível repetição

A marcação é **textual, transparente e offline** (sem IA e sem serviço
externo). Dois achados só aparecem como candidatos quando:

1. vêm de **estudos diferentes**;
2. compartilham ao menos um **tema** de verdade (o grupo **Sem tema** não conta);
3. os dois têm a **mesma direção informada** — a regra exige direção preenchida
   nos dois lados; direção vazia não forma par e direção diferente é tratada como
   possível divergência, não como repetição (decisão explícita para não marcar
   como repetição o que pode ser divergência);
4. o conteúdo do **desfecho + resultado** compartilha ao menos **2 termos
   significativos** e similaridade de **pelo menos 25% (Jaccard)** depois de
   remover palavras comuns, unidades de medida e de tempo e números. Textos
   idênticos depois de normalização (maiúsculas, acentos e espaços) também são
   candidatos quando compartilham ao menos um termo significativo, mesmo que a
   aproximação por prefixo reduza o conteúdo a um termo.

A comparação usa os **4 primeiros caracteres** de cada palavra para aproximar
plurais e flexões (por exemplo, “tomadas” e “tomar”). Por isso ela também pode
unir palavras diferentes (por exemplo, “pressão” e “presença”): esse falso
positivo é esperado, o painel mostra as duas grafias normalizadas (“pressao ≈
presenca”, sem acentos, como são comparadas) e a decisão é sempre humana. Pelo
mesmo motivo, uma flexão que não compartilhe os 4
primeiros caracteres pode escapar da marcação. Nesse caso, o par **não é
marcado**, não aparece no painel e **não tem botão Confirmar/Rejeitar**; a
conferência manual dos achados na Visão geral e na Matriz continua necessária.

Números são ignorados: tema ou número igual, isoladamente, não marca repetição.
Unidades genéricas (mmHg, mg, mL, kg, cm, mm) e de tempo (mês/meses, ano/anos,
semana/semanas, dia/dias, hora/horas) não sustentam um par sozinhas. Cada par é
único na sessão, mesmo quando os dois achados compartilham dois temas. O app
mostra os candidatos lado a lado (estudo, resultado, números, trecho e diferenças
de contexto). **Confirmar** ou **Rejeitar** muda apenas o status; os achados,
estudos, números e trechos não são fundidos, apagados ou alterados. “Achado
repetido” só aparece depois da confirmação humana. A decisão aparece ao lado dos
botões e o par permanece na mesma posição. Pares rejeitados continuam visíveis,
com o status “Repetição rejeitada”, para você poder rever a decisão.

Na **Matriz de síntese**, a coluna **Avisos** também mostra **Possível repetição**
ou **Achado repetido**, conforme a decisão. Use **Comparar repetições** na linha
para abrir os dois achados lado a lado e **Confirmar** ou **Rejeitar** sem sair
da matriz. Os avisos das linhas e o texto de **Copiar matriz** acompanham a
decisão. Pares rejeitados continuam acessíveis pelo mesmo botão, para revisão,
mas não recebem marcação de repetição na linha nem no texto copiado.

O painel exibe no máximo **50 pares pendentes por vez**. Os pares já confirmados
ou rejeitados continuam visíveis, na mesma posição, e não ocupam essas 50 vagas:
confirme ou rejeite um par pendente para ver os próximos. O aviso informa quantos
pares pendentes ficaram fora da exibição.

**Editar o resultado** de um achado descarta as decisões dos pares em que ele
aparece: com o texto novo, a confirmação ou rejeição precisa ser feita de novo.
Isso evita que um “Achado repetido” antigo reapareça sozinho se o texto voltar a
casar. Editar somente a **situação do trecho** ou as **observações** não descarta
a decisão, porque esses campos não entram na regra. **Mover o achado de tema**
(vincular ou desvincular) ou **excluir um tema** também descarta as decisões dos
pares que envolvem o achado, pois o tema faz parte da regra; o par precisa ser
confirmado de novo.

### O que os testes cobrem

A suíte `testes/nucleo.test.js` exercita o núcleo da sessão (arquivo + ajustes
→ estado visível), sem depender de navegador:

- importação do CSV fictício: 10 achados, 10 estudos, 18 colunas reconhecidas,
  nenhuma linha perdida, códigos A01–A10 na ordem;
- leitura offline de `.xlsx` (Issue #16): importar um `.xlsx` com os mesmos
  dados do CSV fictício produz exatamente o mesmo estado, resumo, cartões,
  avisos, identidade do estudo e contagens;
- fórmulas, abas e macros no `.xlsx`: fórmulas são lidas pelo valor
  calculado/exibido (texto, número, porcentagem, decimais fixos, datas e
  notação científica); outras abas (inclusive com abas reordenadas) e macros
  (`vbaProject.bin` / macrosheets) não são usadas;
- recusa do `.xls` antigo (por extensão `.xls` ou assinatura binária OLE2,
  mesmo renomeado) e de formatos não suportados ou `.xlsx` corrompidos, com
  mensagem simples e sem iniciar a importação nem alterar a sessão anterior;
- compatibilidade do leitor embutido de `.xlsx`: ZIP sem compressão (STORE) e
  comprimido (DEFLATE dinâmico, Huffman fixo, bloco não comprimido e Data
  Descriptor), texto rico (`<r><t>`) ignorando fonética (`<rPh>`), quebras de
  linha internas (`_x000D_`), colunas além de `Z` (`AA`), linhas vazias no meio
  preservando o número da linha na aba, linhas vazias finais ignoradas e
  planilha com 300 linhas;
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
- segunda importação (CSV ou XLSX): só substitui a sessão após confirmação
  explícita; arquivo inválido mantém a sessão anterior;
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
- possível repetição (Issue #19): no conjunto fictício, só FIC-01/FIC-05 e
  FIC-02/FIC-07 são candidatos; FIC-03/FIC-08 (direções diferentes) e
  FIC-04/FIC-06/FIC-09/FIC-10 não são marcados; a regra rejeita tema ou número
  igual isolado, exige direção informada nos dois lados e aceita texto parecido
  com números diferentes; colisões de prefixo de 4 letras são sinalizadas e o
  painel mostra as duas grafias; texto idêntico com flexão que colapsa no prefixo
  vira candidato quando há ao menos um termo significativo em comum; unidades de
  medida e de tempo sozinhas não formam par; editar o resultado descarta a decisão
  anterior, mas editar situação do trecho ou observações a mantém; mover o achado
  de tema (vincular/desvincular) e excluir o tema também descartam a decisão e
  pedem nova confirmação; o par que compartilha dois temas aparece
  uma vez; confirmar/rejeitar preserva os dados e “Achado repetido” só aparece
  após confirmar; a decisão aparece ao lado dos botões, o par não muda de posição
  e, acima de 50 pares pendentes, decidir um dos visíveis libera vaga sem esconder
  os já decididos; o filtro por possível repetição mostra os achados dos pares
  pendentes/confirmados e mantém resultado nulo como nulo;
- matriz de síntese rastreável (Issue #18): tabela por tema com **Sem tema**
  primeiro, uma linha por vínculo achado × tema, código, estudo, desfecho,
  resultado, direção, trecho-fonte e avisos; expansão com cadeia completa de
  rastreabilidade e contexto do estudo; edição de resultado, situação do trecho
  e observações refletindo na matriz, na ficha e nos avisos sem perder código,
  linha ou vínculos; cópia em texto com tabulação (TSV) com os mesmos achados;
  rolagem horizontal e controles acessíveis por teclado;
- privacidade e operação offline: o app não usa rede, URLs externas,
  armazenamento, `innerHTML` nem `eval`; célula com `<script>` fica como texto;
  leitura de `.xlsx` executa sem `fetch`/rede.

O número da linha nos avisos é o número do registro (cabeçalho = 1) no CSV e o
número da linha na aba no `.xlsx`, mantendo correspondência com a planilha
mesmo quando há campos multilinha.

### Aceite manual (não coberto por teste automático)

- Abrir `sintese.html` com duplo clique e percorrer as 5 telas;
- importar o CSV e uma versão `.xlsx` equivalente pelo seletor de arquivo, com a
  internet desligada (ou aba Network do navegador aberta), conferindo que nenhuma
  requisição de rede é feita e que resumo, cartões, avisos e contagens batem;
- selecionar um arquivo `.xls` antigo e conferir que aparece mensagem simples
  orientando salvar como `.xlsx` ou `.csv`, sem iniciar a importação;
- abrir a ficha de um achado e conferir a cadeia de rastreabilidade;
- testar os filtros na tela "Visão geral", inclusive o filtro por possível
  repetição;
- comparar FIC-01/FIC-05 e FIC-02/FIC-07 lado a lado, conferir as diferenças de
  contexto e testar Confirmar/Rejeitar sem perder achados; conferir que
  “Achado repetido” só aparece depois de confirmar;
- na tela "Temas": criar um tema, renomear, excluir (confirmar que os achados
  vão para Sem tema) e verificar as contagens;
- na ficha de um achado: marcar dois temas ao mesmo tempo e conferir que o
  código não muda e o achado não duplica;
- na tela "Matriz de síntese": expandir uma linha por clique e por teclado
  e testar **Comparar repetições**, **Confirmar** e **Rejeitar** nos pares
  FIC-01/FIC-05 e FIC-02/FIC-07; conferir os avisos na linha e no texto copiado,
  a ausência de marcação em FIC-03/FIC-08 e a preservação dos dados;
- na tela "Matriz de síntese": expandir uma linha por clique e por teclado
  (`Tab` + `Enter`/`Espaço`), conferir a cadeia completa de rastreabilidade e o
  contexto do estudo, editar resultado, situação do trecho e observações (e
  conferir que reflete na ficha sem perder código nem vínculos), copiar a matriz
  e colar no Word ou em uma planilha, e testar a rolagem horizontal em tela
  estreita (390 px);
- testar em tela estreita (390 px) e navegação por teclado;
- colar o prompt gerado (fatia 07) no ChatGPT/Claude e conferir as checagens.

Registro do aceite manual fica na Issue do ticket correspondente.

## Estrutura

```
app/sintese.html          app em arquivo único (núcleo + leitor .xlsx offline + interface)
dados/estudos-ficticios.* conjunto fictício de teste (Issue #5)
testes/nucleo.test.js     suíte de testes automatizados (CSV, XLSX, temas, matriz e repetição)
docs/                     pesquisas e documentação de agentes
GLOSSARY.md               vocabulário do domínio
```
