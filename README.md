# Prova dos Nove

**Síntese rastreável de revisões sistemáticas — local, offline e sem envio de dados.**

![Tela inicial do app Prova dos Nove](docs/imagens/prova-dos-nove-inicio.png)

Aplicativo local de apoio à síntese de uma revisão sistemática: lê a planilha de
extração (CSV ou Excel `.xlsx`, totalmente offline), mostra os achados com a
origem de cada um (estudo, linha e trecho), agrupa os achados por tema (criar,
renomear, excluir e vincular sem perder achados), monta a **Matriz de síntese**
rastreável por tema (com expansão por mouse e teclado, edição preservando código
e vínculos e cópia em texto/tabulação), sinaliza possíveis repetições entre
estudos para confirmação humana e gera o prompt de verificação aprovado.
Especificação completa: Issue [#13](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/13).

**O que o app faz:**

- importa a planilha de extração em `.csv` ou `.xlsx` sem usar a internet;
- mostra cada achado com estudo, linha e trecho-fonte, para a conferência ser rastreável;
- organiza os achados por tema e monta a **Matriz de síntese**;
- sinaliza possíveis repetições entre estudos e só as marca como repetidas após confirmação humana;
- gera o prompt de verificação para você colar, por escolha própria, em outro serviço de IA.

**O que o app não faz:**

- não usa IA por dentro e não envia dados para a internet; o app é um arquivo único que roda no navegador;
- não guarda a planilha: ao fechar a página, o conteúdo carregado some;
- não é ferramenta clínica validada e não substitui a revisão humana.

## Como usar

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

```sh
node --test testes/*.test.js
```

A suíte usa somente a biblioteca padrão do Node.js. Os testes do navegador são
opcionais nesse comando e aparecem como ignorados sem `SINTESE_CHROME`.
Para executá-los também, informe o caminho de Chrome/Chromium instalado. No macOS:

```sh
SINTESE_CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test testes/*.test.js
```

No Windows/PowerShell, com Google Chrome instalado no caminho padrão:

```powershell
$env:SINTESE_CHROME = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node --test testes/*.test.js
```

Se estiver em outra pasta, ajuste o caminho para o executável do seu navegador.
Não é necessário instalar outro navegador nem pacotes para abrir o app. A variável
acima serve somente para executar os testes automatizados do navegador.
Não há configuração de análise estática (lint) nem integração contínua (CI)
neste repositório; portanto, essas verificações não estão sendo presumidas.

A conferência do navegador abre um perfil temporário isolado, sem usar seu perfil
pessoal, e importa somente o CSV fictício. Ela usa o protocolo local do navegador
por pipes (sem servidor, rede, pacotes ou biblioteca de automação).

### Prompt de verificação

Na tela **5. Prompt**, o contexto da revisão e o rascunho da síntese são opcionais.
Abra **Contexto da revisão** para preencher pergunta, tipo, método/justificativa,
certeza por desfecho e critério de agrupamento. Campos vazios viram “NÃO INFORMADO”
ou “NÃO FORNECIDO”; o app não atribui certeza nem inventa dados.

**Gerar prompt de verificação** prepara uma prévia de somente leitura, seguindo o
modelo aprovado no Anexo A da especificação. Ela inclui todos os achados da sessão,
mesmo com filtros ativos, com os temas atuais, trechos, situação do trecho, linha,
localização, observações, medida de efeito, IC 95%, valor de p e decisões de
repetição, além do contexto dos estudos. Tempo de acompanhamento e risco de
viés são declarados como não informados quando não disponíveis no estado da sessão.
Um achado vinculado a dois temas aparece uma única vez, com ambos os vínculos.
As tabelas usam células em notação JSON: aspas e quebras internas são representadas
com escapes, preservando o conteúdo, e barras verticais são escapadas para não
quebrar as colunas. Isso não é uma mudança dos valores originais.

Qualquer alteração que mude o conteúdo do prompt — contexto, rascunho, temas,
resultado, situação do trecho, observações ou decisões de repetição — marca a
prévia como **desatualizada**. O texto anterior permanece visível, mas os botões
de cópia e download ficam desabilitados até gerar novamente. Trocar apenas o
filtro ou a tela não altera o texto e não invalida a prévia. Substituir a planilha
com confirmação inicia outra sessão e limpa o contexto e a prévia anteriores.

**Copiar prompt** usa a área de transferência e oferece seleção do texto para
cópia manual se o navegador bloquear a operação. **Selecionar texto para cópia
manual** também fica disponível diretamente. **Baixar .txt** salva exatamente o
conteúdo exibido em UTF-8, como `prompt-verificacao.txt`.

O app não chama ChatGPT/Claude nem interpreta sua resposta. Colar o prompt em
outro serviço é uma ação externa e deliberada. As checagens A/B/C/D e as regras
contra fontes inventadas ou instruções nos dados são orientações para a IA;
não garantem sua obediência e não substituem a revisão humana. Use só dados
fictícios, sintéticos ou verdadeiramente anonimizados, conforme o AGENTS.md.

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

## Testes e aceite manual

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
- prompt (Issue #20): preservação das instruções do modelo aprovado, dez códigos,
  fontes e avisos, campos vazios, vínculos múltiplos sem duplicação, filtros que
  não excluem achados da saída, resultado/tema/decisões atuais e conteúdo com
  marcadores ou comandos mantido como dado; os testes do navegador conferem
  geração, desatualização, regeneração, cópia com seleção manual e download;
- privacidade e operação offline: o app não usa rede, URLs externas,
  armazenamento, `innerHTML` nem `eval`; célula com `<script>` fica como texto;
  leitura de `.xlsx` executa sem `fetch`/rede.

O número da linha nos avisos é o número do registro (cabeçalho = 1) no CSV e o
número da linha na aba no `.xlsx`, mantendo correspondência com a planilha
mesmo quando há campos multilinha.

### Aceite manual (não coberto por teste automático)

Os testes em Chrome/Chromium percorrem as cinco telas com arquivo local,
verificam rótulos, ativação das telas por teclado, foco, avisos permanentes,
comparação dos dois pares fictícios, tema longo e renomeação em 390 px e notebook.
Também importam 300 linhas sintéticas, conferem as contagens, navegam nas cinco
telas nas duas larguras e verificam HTML/instruções maliciosas como texto na
Visão geral, matriz e prompt. O tempo de importação é informado no resultado,
sem impor um limite universal para computadores diferentes.
Essas verificações não substituem seu uso real, a avaliação visual de contraste,
a conferência com leitor de tela ou a experimentação do prompt em outro chat.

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
- na tela Prompt, preencher ou deixar vazio o contexto, gerar, editar tema,
  resultado ou marcação e conferir o aviso de prévia desatualizada; gerar de novo,
  copiar, testar a seleção manual com a permissão de cópia bloqueada e abrir o
  `.txt` baixado para comparar com o texto da prévia;
- colar o prompt gerado no ChatGPT/Claude, apenas com os dados fictícios, e
  conferir as checagens; essa etapa humana não é feita pela suíte automática.

Registro do aceite manual fica na Issue do ticket correspondente.

#### Fechamento dos oito itens da #6 (Issue #21)

O aceite é da pessoa que usa o app, não do agente. Use apenas
**dados fictícios** e registre o resultado na #21, com referência à #6:

1. Importe `dados/estudos-ficticios.csv`: confira 10 achados, 10 estudos e
   quatro avisos; nenhuma linha pode sumir sem aviso.
2. Confira os temas e **Sem tema**: FIC-10/A10 deve continuar visível.
3. Abra os achados e confira estudo, linha e trecho-fonte; FIC-09/A09
   permanece com o aviso **Sem trecho literal**.
4. Compare A01/A05 e A02/A07. Confirme ou rejeite após conferir o conteúdo;
   **Achado repetido** exige sua confirmação. Registre eventuais marcações
   erradas (no máximo duas, conforme a #6).
5. Gere o prompt e copie, ou use seleção manual quando a cópia for bloqueada.
6. Abra o HTML por duplo clique e use-o localmente, inclusive sem internet.
7. Cole o prompt **fictício** no ChatGPT/Claude, sem reescrever suas instruções.
   Confira trechos rastreáveis, a possível divergência FIC-03/FIC-08 e as
   repetições plantadas. Para avaliar afirmações da síntese, inclua um rascunho
   fictício: sem rascunho, o prompt só permite conferir os achados.
8. Cronometre a montagem dos mesmos três temas pelo método anterior e pelo app.
   Registre os dois tempos, quantas repetições percebeu em cada método e uma
   impressão de três frases. Não use o tempo do teste automático como se fosse
   seu tempo de trabalho.

Registre cada item como **confirmado pela pessoa**, **falhou** ou **pendente**.
Passar nos testes técnicos não autoriza marcar os oito itens como aceitos nem
fechar a #21 enquanto faltarem a experiência em outro chat e a comparação humana.

## Estrutura

```
app/sintese.html          app em arquivo único (núcleo + leitor .xlsx offline + interface)
dados/estudos-ficticios.* conjunto fictício de teste (Issue #5)
testes/                   testes do núcleo, prompt e navegador; fixture do modelo aprovado
docs/                     pesquisas, imagens e documentação de agentes
GLOSSARY.md               vocabulário do domínio
LICENSE                   licença MIT do projeto
CITATION.cff              ficha de citação do projeto
```

## Licença e citação

O projeto usa a licença MIT (veja [LICENSE](LICENSE)). O titular é
**Equipe Prova dos Nove UNIFESP**. Para citar o app em trabalhos acadêmicos,
use o arquivo [CITATION.cff](CITATION.cff) ou o botão **Cite this repository**
na página do repositório no GitHub.

## Sobre o projeto

Projeto de estudo para praticar o uso de agentes de IA no desenvolvimento de
software, com apoio das skills do curso.
