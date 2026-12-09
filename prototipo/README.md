# Protótipo — Jornada e telas

Artefato descartável do ticket [Jornada e telas do protótipo (#10)](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/10), parte do [mapa da descoberta](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/1).

## Como abrir

Dê **duplo clique** em `jornada-e-telas.html` (ou arraste o arquivo para o navegador). É um único arquivo, sem instalação, servidor, conta ou internet. Funciona em Chrome, Edge e Firefox atuais.

## O que explorar

1. **Importar planilha** — o que entra, os avisos e as colunas usadas.
2. **Visão geral dos estudos** — o mapa dos 10 estudos e a ficha de cada um.
3. **Agrupar por tema** — mover, criar tema e vincular um achado a dois temas.
4. **Matriz de síntese** — trecho-fonte, rastreabilidade, repetições lado a lado e contradição.
5. **Prompt de verificação** — o texto gerado, o checklist A/B/C e o botão de copiar.

Em cada tela, o botão **“Notas desta tela”** abre o que aparece, o que a pessoa faz e o que fica escondido.

## Dados e privacidade

Todos os estudos, autores, números e trechos são **fictícios**, do conjunto de teste do ticket [Conjunto fictício de estudos para testar (#5)](https://github.com/jonathanrocha9913/primeiro-projeto-ia/issues/5). Nenhum dado real de paciente, estudante ou participante foi usado.

O protótipo não envia nem guarda nada. O estado vive só na memória da página; ao fechar ou recarregar, some. O prompt só sai do computador quando a pessoa escolhe colá-lo no ChatGPT ou no Claude.

## Limites

- Não é o app final e não lê planilhas reais. A planilha fictícia já vem carregada.
- O modelo completo do prompt já está aprovado no ticket “Formato e conteúdo do prompt de verificação” (#9); o texto do protótipo é uma versão simplificada dele.
- Detecção automática de repetição/contradição, IA para temas, leitura de PDF e exportação para Word ficam para a implementação ou para a v2.
- Este protótipo é um artefato de decisão, não código de produção. Ele não deve ser promovido diretamente para a branch principal.
