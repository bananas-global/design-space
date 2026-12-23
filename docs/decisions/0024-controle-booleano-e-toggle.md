# 0024 — Controle booleano é toggle

**Data:** 2026-12-23
**Status:** proposta — implementada, ainda não publicada; a aceitação cabe a
quem mantém o motor (ver "Os três critérios")
**Proposta por:** nicolas-qa
**Decidido por:** a decidir
**Revê:** o "só selects" da 0.9.2 (CHANGELOG), que a
[0019](0019-controles-por-propriedade-no-catalogo.md) manteve
**Emenda:** a 0019, nos itens 2 e 7 ("um select por controle"), e a
[0021](0021-grupos-de-controles-no-componente.md), no item 3

## Contexto

A 0.9.2 trocou os botões segmentados por selects: todo controle do painel
Variações passou a ser um `<select>`, para o painel ter um campo só para
aprender. Na época os controles eram de tela, poucos e com nomes de situação
("Todas", "Uma", "Nenhuma").

Com a 0019 os controles chegaram ao catálogo, e um design system catalogado
passou a declarar um controle por propriedade do código, com os valores do
código. Boa parte das propriedades de um componente é booleana. Num botão com
onze controles, seis são `false` ou `true`, e cada um ocupa duas linhas, com uma
caixa que precisa ser aberta para escolher entre duas palavras.

## Decisão

1. **Controle com os valores `false` e `true` é toggle.** A regra olha só os
   `value` das opções: exatamente dois, `"false"` e `"true"`, em qualquer ordem.
   Vale para controle de componente e de tela. O produto não configura nada, e
   não há campo para ligar ou desligar. Todo outro controle continua select,
   assim como persona, rede, tema, idioma, fonte de dados e fixtures.
2. **Uma linha só:** o rótulo à esquerda e, à direita, o valor em texto discreto
   e o toggle. Ligado é `true`, desligado é `false`. O texto é o `label` da
   opção.
3. **"Todos os valores" é o estado do meio.** Num componente do catálogo, o
   toggle em `*` fica no meio, com um traço, e o texto diz "todos". Num controle
   de tela esse estado não existe, e o toggle tem dois.
4. **Do meio, o clique liga.** O próximo desliga, e daí em diante alterna.
5. **A volta para "todos" é o texto ao lado.** Com um valor fixado, num
   componente, o texto do valor é um botão que devolve o controle a "todos os
   valores". "Ver matriz completa" continua soltando todos de uma vez.
6. **Nada muda por baixo:** `c.<id>=false|true`, `c.<id>=*`, a ausência como
   valor inicial, `ControlsState`, e o que o preview recebe em `controls` e
   `freeControls` — textos, como antes.

### Por que o clique do meio leva a `true`

As duas saídas são válidas, e uma precisa ser fixa para o clique ser previsível.

- É o que uma caixa de seleção mista faz no navegador e no padrão da ARIA: do
  meio, marca.
- Quem mexe numa propriedade a partir da matriz quer, quase sempre, ver o
  componente **com** ela: desabilitado, carregando, com borda. O `false` costuma
  ser o componente de sempre.
- O outro valor está a um clique.

Ir para o `default` do controle foi descartado: o controle que abre no meio tem
`default: "*"`, então não há o que consultar.

### Por que `checkbox`, e não `switch`

O desenho é de um interruptor, e o papel óbvio seria `role="switch"`. Mas
`switch` só tem ligado e desligado: `aria-checked="mixed"` nele é tratado como
`false`, e o leitor de tela anunciaria "desligado" num controle que está
mostrando os dois valores. `role="checkbox"` tem o estado misto. O papel é o
mesmo na tela, onde só há dois estados, para o mesmo desenho não ser anunciado
de dois jeitos.

É um `<button>` com o papel, e não um `<input type="checkbox">`: o estado misto
do `<input>` só existe por script, e o CSS global de um produto costuma
redesenhar `input[type="checkbox"]` com um seletor mais forte que o do chrome.
Do `<button>` vêm o Tab, o Espaço e o Enter. O nome é o do `<label>` ligado a
ele, igual ao rótulo.

### Por que o texto é um botão à parte

O texto fica **ao lado** do toggle, fora do `<label>` e fora do botão: controle
dentro de `<label>` ou de `<button>` é inválido, e o clique valeria para os dois.
O nome dele diz o que faz e começa pelo que está escrito — "true — voltar flat a
todos os valores" —, para quem comanda por voz. Em "todos" não há para onde
voltar, e o texto deixa de ser botão; por isso o foco passa para o toggle, em
vez de se perder.

## Os três critérios

1. **Dois produtos — não comprovado**, como na 0019: só um produto declara
   controles em componente do catálogo, e só ele pediu. A favor: não há contrato
   novo. É como o chrome desenha um campo que já é dele, e nenhum produto
   conseguiria fazê-lo de fora.
2. **Zero aparência — passa.** O toggle é do chrome, preto e branco, com os
   tokens que já existem. Nada alcança a UI do produto.
3. **Zero domínio — passa.** A regra é sobre `false` e `true`.

## Consequências

- Um produto que já tenha um controle com esses dois valores passa a ver um
  toggle ao atualizar, sem mudar nada. Um teste dele que procure o campo como
  `combobox` precisa procurar `checkbox`.
- Rótulos novos: `panel.matrixAnyShort` e `panel.matrixRelease`, com padrão em
  pt-BR e en-US e sobrescrevíveis.
- O filtro do painel continua achando o controle também pelos valores que não
  estão à vista, como já fazia com as opções de um select.
- `isSegmentedControl` continua exportada só por compatibilidade.

## Alternativas descartadas

- **Três posições** (todos, `false`, `true`), com tudo à vista e a um clique. É
  mais explícita, mas ocupa as duas linhas do select e traz de volta o botão
  segmentado que a 0.9.2 tirou. As duas foram desenhadas lado a lado, e o
  toggle foi o escolhido.
- **Um clique circular** (todos → `true` → `false` → todos). Dispensa o texto
  clicável, mas quem só quer alternar passa pela matriz a cada volta.
- **Um campo no `Control`** (`kind: "toggle"`). Seria contrato para dizer o que
  os valores já dizem, e abriria um toggle de "sm" e "lg".
- **Reconhecer outros pares** ("sim" e "não", "on" e "off"). Depende de idioma,
  e com nomes a direção do ligado deixa de ser óbvia.
