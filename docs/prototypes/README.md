# Protótipo da jornada de síntese

Rascunho descartável para a tarefa **Jornada e telas do protótipo**. Nenhuma opção foi aprovada ainda. Não é código de produção nem ferramenta clínica validada.

Abra `10-jornada-telas.prototipo.html` diretamente no navegador, com dois cliques. Não exige instalação, servidor, internet ou dependências externas.

O seletor inferior alterna três propostas estruturais:

- **A — Passo a passo:** uma etapa em destaque, com navegação sequencial.
- **B — Bancada de trabalho:** menu lateral e contexto do estudo em consulta.
- **C — Caderno de temas:** índice de temas como acesso direto à matriz.

Também é possível acrescentar `?variant=A`, `?variant=B` ou `?variant=C` ao endereço do arquivo. As setas do teclado alternam as opções quando nenhum campo está em edição. A escolha visual aparece na URL; dados e ajustes vivem somente na memória e são apagados ao recarregar. O seletor é exclusivo deste rascunho descartável: não deve integrar o produto.

## Percurso para avaliar

1. Simule a importação do conjunto fictício. O protótipo não abre arquivos pessoais nem lê planilhas reais; CSV/Excel são uma interação ilustrada nesta etapa.
2. Consulte os dez estudos e seus trechos de origem. Examine o aviso de linha inválida na etapa de importação.
3. Ajuste os temas, inclusive o achado sem tema, e vincule um achado a dois temas. Seu código e o total de achados únicos permanecem iguais.
4. Compare os pares fictícios e confirme, rejeite ou deixe pendentes as marcações. Elas são pré-carregadas para avaliação visual, sem algoritmo de detecção. Confira também resultados diferentes e o achado sem trecho literal.
5. Gere o prompt aprovado, preencha ou deixe vazios os campos metodológicos e copie o texto. Se o navegador não permitir a área de transferência, o texto será selecionado para cópia pelo teclado. Não há chamada de IA.

Os dados foram incorporados de `dados/estudos-ficticios.csv`, inteiramente sintéticos. O prompt foi incorporado do modelo aprovado na [tarefa do prompt](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/9#issuecomment-7560453340). Os dez estudos produzem dez achados nesta demonstração; o modelo de domínio continua permitindo vários achados por estudo.

## O que cada etapa apresenta

| Etapa | O que aparece | O que a pessoa faz | O que fica recolhido ou fora da etapa |
|---|---|---|---|
| Importar | Nome do conjunto fictício e início da sessão | Simula a carga ou um aviso de linha inválida | O aviso é expansível; leitura real de Excel/CSV não foi implementada |
| Visão dos estudos | Estudo, desenho, país, amostra, código do achado e temas | Seleciona um estudo para ver sua origem | População, intervenção, comparador e desfecho ficam em detalhes expansíveis |
| Ajustar temas | Resultado e fonte do achado selecionado; temas disponíveis | Marca ou desmarca temas, cria um tema e resolve o caso sem tema | Os demais achados ficam no seletor; não há subtemas |
| Matriz | Resultado, direção, trecho, origem e avisos em tabela | Filtra tema e confirma, rejeita ou mantém uma marcação pendente | Medida e contexto ficam em detalhes; o comparador vem abaixo da tabela |
| Prompt | Contexto da revisão, campos metodológicos, rascunho opcional e texto gerado | Preenche campos, gera e copia o prompt | O texto só aparece depois de gerar; a conversa com IA ocorre fora do protótipo |

## Conferência técnica do rascunho

Percurso conferido em Chrome local: carga dos exemplos, classificação de A10, vínculo de A01 a dois temas sem duplicação, confirmação e rejeição de marcação, geração do modelo aprovado com dez achados, invalidação do prompt após edição, preservação do estado ao alternar as três opções e reinício ao recarregar. As três opções também foram conferidas em largura de 390 pixels, com rolagem própria da tabela, e não apresentaram exceções JavaScript no percurso verificado. A sintaxe JavaScript e a integridade UTF-8 foram conferidas.

Essa conferência não substitui a avaliação da participante em seu navegador nem os critérios de aceite do aplicativo futuro. Não foi criada suíte de testes para este rascunho descartável. A cópia pelo navegador depende da permissão de área de transferência; o caminho alternativo é selecionar e copiar pelo teclado.

## Limites e estado

É uma simulação para avaliar navegação, organização e visibilidade das fontes. Não importa arquivos, não calcula certeza da evidência, não detecta contradições e não implementa comparação de texto. As sugestões pré-carregadas não demonstram precisão de detecção. Nada é gravado em banco de dados ou enviado a serviços externos. Só a ação manual de colar o prompt em outro serviço pode transferir seu conteúdo.

A tarefa permanece aberta até a avaliação da participante. Nenhuma variante deve ser promovida diretamente à versão principal; o protótipo fica em uma branch própria como referência de planejamento.
