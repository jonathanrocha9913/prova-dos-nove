# Relatório de transparência — uso de inteligência artificial

**Data:** 14/12/2026

**Fontes:** Issues #6, #13 e #21; Pull Requests #12, #22–#27 e #29–#32; arquivos do repositório na branch `main` (commit `556acf0`). Os números #13–#21 e #28 não são PRs: são Issues.

**Regra deste documento:** só foram usados fatos registrados nessas fontes. Onde não há registro, aparece `[PREENCHER: ...]` em vez de suposição.

**Palavras técnicas usadas aqui:** Issue = registro de tarefa no GitHub; PR (Pull Request) = pedido de integração de código; branch = ramo paralelo do repositório; commit = registro de versão; merge = integração de um ramo; CI = verificação automática a cada mudança; lint = análise automática de estilo e erros; prompt = texto de instruções para a IA; agente = programa de IA que executa tarefas; thread = conversa; T3 Code = ambiente de trabalho com agentes citado no PR #30.

## 1. Resumo

O projeto usou IA na implementação, nos testes, na revisão de código e na documentação. O grau de participação da IA na descoberta e na especificação não está registrado. A pessoa usuária definiu o problema, os critérios de sucesso, as regras de privacidade e o aceite; a IA executou boa parte do trabalho técnico e produziu registros de verificação. O aceite final e as autorizações de integração foram humanos.

Não há registro, nas fontes consultadas, de uso de dados reais de pacientes, estudantes ou participantes. O projeto trabalhou com um conjunto fictício de 10 estudos. Também não há registro de envio de segredos, chaves ou arquivos `.env` ao repositório.

Este relatório não é uma certificação. Ele descreve o que está registrado e aponta o que falta para uma auditoria completa.

## 2. Modelos por etapa

A maior lacuna de registro é o nome e a versão dos modelos usados no desenvolvimento. Os PRs citam o ambiente e as ferramentas, mas não o modelo exato em cada etapa.

| Etapa | O que está registrado | Modelo e versão | Fonte |
|---|---|---|---|
| Descoberta e decisões de produto | A especificação diz que deriva do mapa #1 e das decisões #2–#11 | `[PREENCHER: modelo/ferramenta usada na descoberta]` | Issue #13 |
| Especificação do MVP | A Issue #13 fixa problema, histórias, decisões e critérios (MVP = versão mínima do produto); o conjunto de tecnologias e bibliotecas ficou para a implementação | `[PREENCHER: modelo/ferramenta usada na especificação]` | Issue #13 |
| Implementação por fatia | PRs #22–#27 e #29–#32 registram branches, commits, testes e revisões; o PR #30 cita o “T3 Code” como ambiente de uma revisão | `[PREENCHER: modelo e versão do agente de implementação]` | PRs #22–#27 e #29–#32 |
| Revisão independente | O PR #22 registra a habilidade `code-review` com dois agentes auxiliares em contextos separados (Padrões e Especificação); o PR #30 registra revisão em conversa separada do T3 Code | `[PREENCHER: modelo e versão dos revisores]` | PRs #22, #30 e #32 |
| Testes automatizados | A suíte usa Node.js (programa que executa JavaScript fora do navegador) e a biblioteca padrão; os testes de navegador usam Chrome por um canal local de comunicação | Não se aplica modelo generativo em tempo de execução; o código dos testes foi produzido com apoio de IA | PRs #22–#27 e #29–#32; `README.md` |
| Aceite manual | A integrante e a pessoa usuária usaram o app com o CSV fictício; a integrante relatou tempos e impressões, e a pessoa usuária autorizou o aceite | Não se aplica | Issue #21 |
| Uso do prompt no chat | O prompt foi colado no ChatGPT e a resposta foi registrada na #21; a #13 também se refere a ChatGPT/Claude como destino possível | ChatGPT; `[PREENCHER: versão do ChatGPT usada]` | Issue #21 |
| Redação deste relatório | Documento redigido por um agente de IA nesta thread, a pedido do estudante | Modelo indicado pelo ambiente: DeepSeek V4.1 Flash Free (`opencode/deepseek-v4.1-flash-free`) | Esta thread |

**Observação:** “revisão independente” nos PRs significa revisão em contexto separado do código que estava sendo implementado, não revisão por uma pessoa externa. As duas frentes continuam sendo feitas por IA.

## 3. Divisão de trabalho entre humano e IA

| Atividade | Trabalho humano | Trabalho de IA | Evidência |
|---|---|---|---|
| Definir o problema e o público | A pessoa usuária descreveu a dor da síntese manual e o risco de citação inventada; a Issue #13 registra o problema | `[PREENCHER: participação da IA na descoberta]` | Issue #13 |
| Definir critérios de sucesso | A pessoa usuária acordou os 12 critérios: seis obrigatórios, dois de evidência de uso e quatro “bom o suficiente” | `[PREENCHER: participação da IA na redação do checklist]` | Issue #6 |
| Decidir escopo e privacidade | A pessoa usuária aprovou o que entra, o que fica fora e a regra de só usar dados fictícios | A IA implementou as regras e os avisos | Issues #6 e #13 |
| Escrever o código | A pessoa usuária autorizou as fatias e fez o aceite manual | A IA implementou o app em arquivo único, por Issue, com testes e PR | PRs #22–#27 e #29–#32 |
| Revisar o código | A pessoa usuária autorizou a integração depois da revisão | A IA revisou em contexto separado, apontou achados e corrigiu | PRs #22–#27 e #29–#32 |
| Testar | A integrante fez o aceite manual no navegador, com dados fictícios, e relatou tempos e impressões; a pessoa usuária confirmou e autorizou | A IA escreveu e executou a suíte automatizada, inclusive testes de navegador | Issue #21; PRs #22–#27 e #29–#32 |
| Usar o prompt no chat | A pessoa usuária relatou e confirmou o uso do prompt no ChatGPT; as respostas foram registradas na #21 | O app apenas gera o texto; não chama IA nem valida a resposta | Issue #21 |
| Decidir publicar e encerrar | A pessoa usuária autorizou expressamente integrar o código, enviá-lo ao GitHub e encerrar a #21 | A IA executou as operações autorizadas e registrou o resultado | Issue #21; PR #32 |
| Julgar clinicamente | A pessoa usuária e a revisão humana continuam responsáveis | A IA não emite julgamento clínico nem valida resultados | Issue #13 |

## 4. Como o código foi produzido

O app foi construído em fatias pequenas, cada uma com uma Issue, uma branch, testes e um PR. O padrão registrado é: implementar, rodar a suíte local, abrir o PR com evidências, passar por revisão independente, corrigir os achados e integrar somente depois da autorização da pessoa usuária.

A tabela segue a numeração das fatias (Issues #14–#21 e #28), não a data de integração: o PR #24 (Temas) foi integrado antes do #25 (leitura de `.xlsx`), e o #30 (fatia 09) antes do #31 e do #32.

| Fatia | PR | O que entrou | Testes registrados |
|---|---|---|---|
| 01 | #22 | App de arquivo único, importação CSV e Visão geral | 25/25 |
| 02 | #23 | Importação tolerante de CSV | 35/35 |
| 03 | #25 e #26 | Leitura de `.xlsx` offline e correção para Excel/LibreOffice reais | 60/60 e 62/62 |
| 04 | #24 | Temas, criação, renomeação, exclusão e vínculo múltiplo | 35/35 |
| 05 | #27 | Matriz de síntese rastreável | 72/72 |
| 06 | #29 | Possível repetição entre estudos | 90/90 |
| 07 | #31 | Prompt de verificação | 98/98 |
| 08 | #32 | Fechamento, acessibilidade e privacidade | 104/104 com Chrome; 97 + 7 ignorados sem Chrome |
| 09 | #30 | Repetição na matriz | 93/93 |

O código é um único HTML, sem dependências. O núcleo fica entre marcadores e é extraído pelos testes; a interface é separada. Os testes de navegador abrem o arquivo local e usam um canal local de comunicação com o Chrome, sem servidor e sem biblioteca de automação. Não há CI (verificação automática) nem lint (análise de estilo) no repositório; a verificação é local e registrada nos PRs.

As revisões produziram correções concretas. Exemplos: o PR #22 tratou 12 achados; o PR #24 tratou 4 achados e cobriu 8 critérios de aceite; o PR #25 foi aprovado após corrigir leitura de datas, porcentagens, caracteres especiais e limites do arquivo compactado; o PR #26 corrigiu a leitura de `.xlsx` real do Excel/LibreOffice; o PR #29 passou por três rodadas e ajustou a transparência da regra de repetição; o PR #30 teve duas rodadas; o PR #31 corrigiu um teste que falhava e a invalidação da prévia do prompt; o PR #32 registrou zero achados em Padrões e zero bugs confirmados em Especificação.

## 5. Dados

O projeto usou somente o conjunto fictício `dados/estudos-ficticios.csv` (planilha em formato texto): 10 estudos, 10 achados e 18 colunas. Autores, números, páginas e trechos são inventados. O PR #12 registra a escolha de sobrenomes que não coincidem com pesquisadores reais e a conferência de que não há dado de paciente, estudante ou participante.

O app não envia nem guarda a planilha. O conteúdo fica só em memória e some ao fechar ou recarregar. O único momento em que o texto sai do computador é quando a pesquisadora copia o prompt e cola em outro serviço. O app exibe a frase oficial de privacidade e o aviso de que não é ferramenta clínica validada.

Os documentos de teste enviados por uma integrante (arquivos `.docx` e `.xlsx`) não foram anexados ao GitHub nem incluídos em commits; a Issue #21 registra que foram lidos sem alteração e preservados. Uma planilha enviada tinha acentos corrompidos em células; o original foi preservado e o problema não foi atribuído ao app.

Não há registro de teste com planilha real. A Issue #6 prevê esse teste como opcional, local e não registrado; portanto, se ele aconteceu, não faz parte da evidência pública.

## 6. Limites e riscos

- **Erro de IA.** Todo texto e código produzido por IA pode conter erro. As revisões reduzem o risco, mas não o eliminam.
- **Revisão por IA não é revisão humana independente.** As frentes de Padrões e Especificação foram feitas em contextos separados, mas ainda por IA. Não substituem uma banca, um orientador ou uma revisão por pares.
- **Viés de automação (confiar demais na máquina).** A pessoa pode confiar demais no app ou na resposta do chat. O projeto tenta reduzir isso com avisos, rastreabilidade e confirmação humana obrigatória.
- **Citação inventada.** O prompt pede que a IA use somente os dados fornecidos e diga “não encontrado nos dados fornecidos” quando faltar informação. Isso reduz, mas não elimina, o risco de citação inventada ou de coerência forçada.
- **Injeção de prompt (instruções escondidas nos dados).** O app trata células como texto e o prompt manda tratar achados, trechos e rascunho como dados, não como instruções. A defesa é razoável, mas não é garantia absoluta.
- **Repetição com falso positivo (marcar o que não é) ou falso negativo (deixar passar o que é).** A regra é textual, usa os quatro primeiros caracteres das palavras e pode unir palavras diferentes ou deixar passar flexões. A confirmação é humana. O limite de 50 pares pendentes também pode esconder candidatos.
- **Sem detecção automática de contradições.** O app não classifica divergências; ele mostra desfecho e direção e deixa a análise para o prompt e para a pessoa.
- **Acessibilidade não certificada.** Houve verificação de foco, rótulos, contraste e largura de 390 px, mas não há auditoria completa com leitor de tela nem certificação.
- **Sem CI e sem lint.** A suíte é local. Um erro pode passar se ninguém rodar os testes.
- **Versões não registradas.** Não há registro das versões exatas de Node.js, Chrome, Edge, Firefox, nem dos modelos de IA usados no desenvolvimento. Isso limita a possibilidade de repetir o resultado. `[PREENCHER: versões exatas e modelos por etapa]`
- **Privacidade depende do uso.** Se a pessoa colar dados reais no prompt, o texto sai do computador. O app avisa, mas não impede esse uso.
- **Não é ferramenta clínica.** O app não calcula efeito, não combina estudos, não atribui certeza e não valida clinicamente resultados.
- **Comparação de tempo limitada.** Os tempos de 20min15s (manual) e 1min12s (app + ChatGPT) têm abrangência diferente e não controlam familiaridade ou ordem. Não são prova geral de desempenho.

## 7. O que a IA não decidiu

A IA não decidiu, sozinha:

- o problema, o público ou o recorte da versão mínima do produto;
- os critérios de sucesso da Issue #6;
- a regra de privacidade e a proibição de dados reais;
- o que entra e o que fica fora do escopo;
- o aceite final, as marcações do checklist ou o encerramento da Issue #21;
- a integração dos PRs na `main`;
- que o app é ou não é ferramenta clínica validada;
- o uso de dados reais (a regra humana proíbe);
- a decisão final sobre repetição, contradição ou qualidade dos estudos.

Essas decisões estão registradas como humanas ou como autorizadas expressamente pela pessoa usuária. A IA executou, documentou e apontou problemas; a decisão de aceitar ficou com a pessoa.

## 8. Incidentes

Não há registro de incidente com dados reais, segredo exposto ou envio não autorizado ao GitHub. Os problemas registrados foram técnicos ou de processo:

| Incidente | O que aconteceu | Tratamento | Fonte |
|---|---|---|---|
| Aviso de resultado nulo | Durante o aceite da fatia 01, o aviso de resultado nulo foi apontado como incorreto | Corrigido antes da conclusão da fatia | PR #22 |
| Diálogos bloqueados no navegador | O navegador da pessoa usuária bloqueava `prompt`/`confirm` usados na edição de temas | A edição passou a ser na própria linha, sem janelas de diálogo | PR #24, commit `ab4fdc3` |
| Leitura de `.xlsx` real | Informações auxiliares do arquivo do Excel/LibreOffice podiam ser confundidas com a planilha principal | A busca passou a exigir o tipo exato; testes com arquivos reais foram adicionados | PR #26 |
| Decisão de repetição “sumindo” | O par mudava de posição e a página pulava, escondendo o retorno da decisão | Retorno ao lado dos botões, botão ativo destacado e par mantido no lugar | PR #29, commits `d9cedaf` e `bfc3663` |
| Limite de 50 pares | O limite podia esconder candidatos pendentes | O limite passou a valer só para pendentes; decididos continuam visíveis e liberam vaga | PR #29, commit `6350886` |
| Teste do prompt falhando | O teste falhava por ausência de `gerar-prompt`; a prévia continuava “atualizada” após editar o contexto | Implementação e invalidação corrigidas e cobertas por regressão | PR #31 |
| Planilha com acentos corrompidos | Uma planilha enviada pela integrante tinha acentos corrompidos em células | Original preservado; problema não atribuído ao app; orientação para corrigir a partir da fonte | Issue #21 |
| Documentos não publicados | Quatro arquivos de teste (três `.docx` e um `.xlsx`) não foram anexados ao GitHub | Foram lidos sem alteração e preservados; nenhum anexo foi publicado | Issue #21 |
| Revisões reprovadas ou com achados | PRs tiveram rodadas de revisão com achados, inclusive uma reprovação inicial no #29 | Achados tratados e nova rodada executada | PRs #22, #24, #29, #30 e #31 |

## 9. O que falta registrar

Para uma auditoria completa, ainda faltam:

- `[PREENCHER: modelo e versão usados na descoberta, na especificação, na implementação e em cada revisão]`
- `[PREENCHER: versões de Node.js e dos navegadores usados no aceite]`
- `[PREENCHER: registro público do prompt colado e da resposta recebida no ChatGPT, se o curso permitir publicar]`
- `[PREENCHER: identificação de quem realizou cada aceite manual, se necessário]`
- `[PREENCHER: política de guarda e descarte dos documentos locais de teste]`
- `[PREENCHER: auditoria exaustiva de marcações erradas na interface, se for exigida além do relato humano]`

**Conclusão:** o projeto tem evidência registrada de uso de IA em implementação, testes, revisão e documentação, com decisões e aceite humanos. As lacunas acima impedem tratar o registro como auditoria completa, mas permitem reconstruir o que foi feito e conferir as fontes.
