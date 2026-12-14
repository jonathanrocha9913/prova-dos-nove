# Dossiê técnico — app local de síntese para revisão sistemática

**Data:** 14/12/2026

**Fontes:** Issues (registros de tarefa no GitHub) #6, #13 e #21; Pull Requests (PRs, pedidos de integração de código) #12, #22–#27 e #29–#32; arquivos do repositório no ramo principal `main` (commit, isto é, registro de versão, `556acf0`). Os números #13–#21 e #28 não são PRs: são Issues.

**Regra:** só foram usados fatos registrados nessas fontes. Onde não há registro, aparece `[PREENCHER: ...]` em vez de suposição.

## 1. Problema e objetivo

Na síntese de uma revisão sistemática, a pesquisadora já tem a planilha de extração pronta, com uma linha por estudo. Para escrever, precisa agrupar achados por tema, manter visíveis o estudo e o trecho de origem e perceber repetições com palavras diferentes — hoje isso é manual, lento e sem método de conferência.

O objetivo foi criar um app local, em um único arquivo no navegador, para chegar a uma síntese rastreável e conferida sem perder achados (Issue #13). O app não é ferramenta clínica validada: apoia a organização e a conferência, não julga estudos nem substitui a revisão humana.

A Issue #6 definiu 12 critérios: seis obrigatórios (importação sem perda silenciosa; todo achado com destino; estudo e trecho-fonte visíveis; dois pares de repetição marcados com até duas marcações erradas; prompt copiável; uso local com dados fictícios), dois de evidência de uso (prompt no ChatGPT/Claude; comparação cronometrada de três temas) e quatro “bom o suficiente” (ajustar tema, corrigir texto, ver estudos por tema e copiar ou exportar a matriz).

## 2. Escopo entregue

O MVP (versão mínima do produto) tem cinco telas, em qualquer ordem após a importação: **Importar planilha** (CSV e `.xlsx`, resumo e avisos); **Visão geral** (cartões, rastreabilidade e filtros); **Temas** (criar, renomear, excluir e vincular sem perder achados, com “Sem tema” visível); **Matriz de síntese** (tabela por tema, rastreabilidade e cópia em texto); e **Prompt** (instruções para a IA, contexto e rascunho opcionais, cópia manual e download em `.txt`).

O conjunto fictício veio no PR #12: 10 estudos, 18 colunas e casos plantados (dois pares de repetição, uma possível divergência, um achado sem trecho literal, uma linha sem tema e um resultado nulo).

Fora do escopo (Issue #13): busca e triagem; extração; meta-análise; referências; leitura de PDFs; escrita automática; multiusuário, contas e nuvem; IA dentro do app para temas, repetição ou contradições; histórico e exportação para Word; `.xls` antigo, macros e outras abas; e uso clínico validado.

As nove fatias (01 a 09, Issues #14–#21 e #28) foram concluídas. Os PRs #22–#27 e #29–#32 foram integrados à `main` entre 09 e 12/12/2026, e a Issue #21 foi encerrada com o PR #32, após o aceite final; o commit de integração é `556acf0`.

## 3. Arquitetura

O app é um único arquivo HTML (`app/sintese.html`), com HTML, CSS e JavaScript juntos: sem servidor, instalação, conta, build (etapa de montagem), biblioteca externa, CDN (servidor externo de arquivos) ou chamada de rede. A leitura de `.xlsx` usa um leitor dos formatos internos do Excel (ZIP e XML) escrito no próprio arquivo.

O código tem duas partes: o **núcleo da sessão** (importação, estado, temas, contagens, repetição, matriz e prompt), exposto como objeto `Nucleo` entre marcadores; e a **interface** (telas, formulários, tabelas e avisos), que chama o núcleo. O fluxo é: arquivo → leitura → estado só em memória → telas e prompt. Ao fechar ou recarregar, tudo some: nada é gravado no navegador (`localStorage`, `sessionStorage`, cookies, IndexedDB) nem em arquivo; o download do prompt é ação explícita. Células aparecem como texto, nunca como HTML executável; o app não usa `innerHTML`, `eval`, `fetch`, `XMLHttpRequest` nem `WebSocket`.

Os testes não usam pacotes externos: `testes/nucleo.test.js` extrai o núcleo do HTML e o executa em Node.js (JavaScript fora do navegador) com `new Function`; `testes/prompt.test.js` confere o modelo aprovado; `testes/prompt-navegador.test.js` abre o arquivo no Chrome por um canal local e só roda com `SINTESE_CHROME` apontando para Chrome/Chromium.

## 4. Dados

Todos os exemplos e testes usam o conjunto fictício `dados/estudos-ficticios.csv`: 10 estudos e 10 achados, com autores, números, páginas e trechos inventados, sem dados identificáveis. A Issue #21 registra na importação 10 achados, 10 estudos, 18 colunas, nenhuma linha vazia e quatro avisos, entre eles FIC-09 (sem trecho literal) e FIC-10 (tema vazio → “Sem tema”).

A leitura aceita CSV em UTF-8 (texto com acentos, com ou sem BOM) ou Windows-1252 (codificação do Excel em português), separador `;` ou `,`, campos entre aspas e cabeçalhos tolerantes a maiúsculas, acentos e espaços. No `.xlsx`, só a primeira aba é lida, fórmulas usam o valor exibido e macros não rodam; `.xls` é recusado com orientação para salvar como `.xlsx` ou `.csv`.

Privacidade é regra do projeto: o app não envia nem guarda a planilha; o texto só sai do computador quando a pesquisadora copia o prompt. O app exibe a frase oficial de privacidade e o aviso de que não é ferramenta clínica validada. Os quatro arquivos de teste enviados por uma integrante não foram publicados; uma planilha com acentos corrompidos foi preservada (Issue #21).

## 5. Decisões de projeto

| Decisão | Motivo registrado | Consequência |
|---|---|---|
| Arquivo único HTML, offline, estado só em memória | Uso pessoal sem internet ou conta; não deixar dados no computador (Issue #13) | Abre com duplo clique; sem programa no servidor, etapa de montagem ou publicação; ao fechar ou recarregar, tudo some |
| Estudo identificado por `autor_ano` + `id_estudo` quando houver `id_estudo`; só `autor_ano` quando não houver | Evitar fundir estudos diferentes ou contar o mesmo estudo várias vezes (Issue #13) | Mesmo autor com IDs diferentes gera dois estudos, com aviso; linha sem ID gera aviso |
| Excluir tema move os achados para “Sem tema” | Não perder trabalho (Issue #13) | Nenhum achado é apagado ao excluir um tema |
| Repetição por regra textual, sem IA, e sem detecção automática de contradições | Transparência e controle da pesquisadora; evitar classificação errada sem contexto (Issue #13) | “Possível repetição” só vira “achado repetido” após confirmar; o prompt aponta possíveis divergências |
| Prompt fixo, marcado como “desatualizado” após mudanças | Evitar colar uma versão velha (Issue #13) | É preciso gerar de novo após alterar tema, resultado ou marcação |

## 6. Verificação

A verificação combinou testes automatizados, revisão independente e aceite manual com o conjunto fictício.

**Testes.** A suíte cresceu ao longo das fatias; os números são os registrados em cada PR, não recalculados.

| PR | #22 | #23 | #24 | #25 | #26 | #27 | #29 | #30 | #31 | #32 |
|---|---|---|---|---|---|---|---|---|---|---|
| Testes | 25 | 35 | 35 | 60 | 62 | 72 | 90 | 93 | 98 | 104* |

\* 104 com Chrome; sem `SINTESE_CHROME`, 97 aprovados e 7 ignorados.

**Revisão independente.** Cada PR passou por revisão em contexto separado (Padrões e Especificação): #22 tratou 12 achados; #24 cobriu 8 critérios e tratou 4; #29 teve três rodadas; #30, duas; #32 registra zero achados em Padrões e zero bugs confirmados em Especificação. Não é garantia de ausência de erro.

**Aceite manual.** O checklist de oito itens da #6 foi executado com o conjunto fictício e registrado na #21: importação sem perda; temas e “Sem tema”; estudo, linha e trecho visíveis; pares A01/A05 e A02/A07; prompt copiado e atualizado; uso local sem internet; e uso no ChatGPT, com a possível divergência A03/A08. A contagem humana foi de dois pares por método, com zero marcações extras no app.

**Comparação de tempo.** A #21 registra 20min15s no método manual e 1min12s com o prompt no ChatGPT, mas ressalva abrangência diferente e falta de controle de familiaridade e ordem; não é prova geral de desempenho.

**Outras verificações.** Foram registrados: cinco telas; 390 px e 1280 px; foco visível; `<script>` tratado como texto; 300 linhas sintéticas; e 38 ms em medição local. Não há CI (verificação automática a cada mudança) nem lint (análise automática de estilo e erros).

## 7. Limitações conhecidas

- **Sem CI, sem lint e testes de navegador opcionais.** A verificação é local; sem `SINTESE_CHROME`, 7 testes são ignorados.
- **Aceite humano não exaustivo.** O checklist foi cumprido com o conjunto fictício; não há registro de teste em todos os dispositivos, navegadores ou leitores de tela, nem certificação de acessibilidade. Os 38 ms e as 300 linhas vêm de um computador.
- **Repetição e contradições não são automáticas.** A regra compara texto, usa os quatro primeiros caracteres das palavras e pode gerar falsos positivos e negativos; o limite de 50 pares pendentes pode esconder candidatos. O app não classifica divergências: mostra desfecho e direção e deixa a análise para o prompt e a pesquisadora.
- **O prompt não garante obediência da IA.** As regras reduzem citações inventadas e instruções maliciosas, mas não eliminam esses riscos; a resposta precisa ser conferida por uma pessoa.
- **Comparação de tempo e planilha real.** Os tempos de 20min15s e 1min12s têm escopo diferente e não controlam familiaridade ou ordem; o teste com planilha real é opcional e não há registro de que tenha sido feito.
- **Versões não registradas.** Não há registro das versões exatas de Node.js, Chrome, Edge ou Firefox usadas no aceite. `[PREENCHER: versões exatas usadas no aceite manual e nos testes]`

## 8. Reprodutibilidade

**Para abrir:** abra a pasta `app/`, dê duplo clique em `sintese.html` e, na tela “1. Importar planilha”, escolha `dados/estudos-ficticios.csv` (ou a mesma planilha em `.xlsx`). Confira o resumo: 10 achados, 10 estudos, 18 colunas e quatro avisos.

**Para rodar os testes:** é preciso Node.js 18 ou mais novo; não é necessário instalar pacotes.

```sh
node --test testes/*.test.js
```

Windows/PowerShell, com Chrome no caminho padrão:

```powershell
$env:SINTESE_CHROME = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node --test testes/*.test.js
```

macOS:

```sh
SINTESE_CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test testes/*.test.js
```

Sem `SINTESE_CHROME`, os testes de navegador são ignorados; com a variável, o fechamento registrou 104 testes aprovados. O roteiro do aceite manual está no `README.md` e o resultado na Issue #21.

**Onde conferir as fontes:** Issues #6, #13 e #21; PRs #12, #22–#27 e #29–#32. O commit de integração final usado como base é `556acf0`.

`[PREENCHER: link permanente para o pacote de entrega ou para a apresentação, se o curso exigir]`
