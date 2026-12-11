# App de síntese para revisão sistemática

Contexto do app que apoia a fase de síntese de uma revisão sistemática: lê a planilha de extração, agrupa achados por tema mantendo o trecho-fonte e sinaliza possíveis repetições entre estudos para confirmação humana.

## Language

**Achado**:
Unidade central de informação do app: um resultado concreto (numérico ou qualitativo) extraído de um estudo sobre um desfecho ou fenômeno observado.
_Avoid_: Dado bruto, evidência solta, linha da planilha, extração

**Achado repetido**:
O mesmo resultado relatado por estudos diferentes, depois de confirmação humana. Número igual, isoladamente, não confirma repetição.
_Avoid_: Duplicata, achado duplicado, repetição de referência, número igual isolado

**Afirmação órfã**:
Frase de resultado na síntese que não aponta para nenhum código de achado válido e, portanto, não tem lastro verificável.
_Avoid_: Afirmação não confirmada, frase solta, texto sem fonte

**Características do estudo**:
Informações de contexto sobre o artigo como um todo — como população, intervenção, desenho, amostra, cenário e risco de viés — que acompanham o estudo mas não são achados.
_Avoid_: Achado de contexto, resultado descritivo, metadado clínico

**Duplicata**:
O mesmo artigo importado duas vezes na base de referências; problema de triagem, anterior à síntese.
_Avoid_: Achado repetido

**Estudo**:
Artigo ou trabalho primário incluído na revisão sistemática, identificado por autor e ano, que pode dar origem a um ou mais achados.
_Avoid_: Referência, artigo solto, linha

**Rastreabilidade**:
Cadeia verificável que liga cada afirmação da síntese ao código do achado e, a partir dele, ao estudo de origem, à localização e ao trecho-fonte.
_Avoid_: Citação simples, referência solta, lastro informal

**Trecho-fonte**:
Citação literal extraída do estudo original que sustenta um achado; quando falta ou é apenas resumo/paráfrase, o achado carrega o aviso "sem trecho literal".
_Avoid_: Resumo do revisor, paráfrase sem aviso, citação inventada

**Matriz de síntese**:
Tabela organizada por **Tema** que reúne **Achados** e preserva a ligação de cada resultado ao **Estudo** e ao **Trecho-fonte**, com os avisos de rastreabilidade necessários.
_Avoid_: Resumo sem fontes, tabela de artigos

**Possível repetição**:
Sinalização provisória de semelhança entre **Achados** de **Estudos** diferentes, sujeita à confirmação ou rejeição pela pesquisadora. Não equivale, por si só, a um **Achado repetido** confirmado.
_Avoid_: Repetição confirmada automaticamente, duplicata detectada

**Tema**:
Categoria de conteúdo que reúne **Achados** relacionados à pergunta da revisão. Um mesmo **Achado** pode estar relacionado a mais de um tema sem se tornar outro achado.
_Avoid_: Artigo, desfecho obrigatório, achado
