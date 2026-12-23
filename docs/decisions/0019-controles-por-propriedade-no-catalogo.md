# 0019 — Controles por propriedade nos componentes do catálogo

**Data:** 2026-12-17
**Status:** proposta — implementada na 0.15.0 ainda não publicada; a aceitação
cabe a quem mantém o motor (ver "Os três critérios")
**Proposta por:** nicolas-qa
**Decidido por:** a decidir
**Emenda:** a [0009](0009-fixtures-de-componente-tem-escopo-local.md), no trecho
"fixtures nomeadas bastam, sem uma abstração separada de variants"
**Estende:** a [0013](0013-fluxos-e-controles-por-componente.md) ao catálogo, que
ela deixou de fora ("os previews do catálogo de componentes não mudam nesta
versão")
**Estendida por:** a [0021](0021-grupos-de-controles-no-componente.md), que
agrupa os controles do componente e deixa um grupo fora do botão do item 8
**Emendada por:** a [0024](0024-controle-booleano-e-toggle.md): o controle com os
valores `false` e `true` é toggle, não select

## Contexto

Um produto que é o design system de uma empresa está sendo catalogado no Design
Space: 55 componentes, cada um um `ComponentPreview`. O único eixo de variação
que o catálogo oferece é a lista de `fixtures`, e no primeiro componente aberto
a lista saiu assim: "padrão", "primário", "secundário", "tamanho pequeno",
"desabilitado"… Quem revisou apontou o problema na hora: aquilo não é uma lista,
são **propriedades** — variante, tamanho, estado —, e elas se combinam.

É a mesma conta da 0013, um nível abaixo. Lá, um fluxo de cinco telas virou uma
tela com 27 variações porque cada combinação de estado precisava de um cenário.
Aqui, um botão com 9 variantes, 4 tamanhos, 3 estilos, 2 formas e 3 estados tem
648 combinações. Uma lista de fixtures mostra as 21 opções uma de cada vez e
nunca "perigo, grande, desabilitado" juntos — ou mostra as 648. As combinações
crescem multiplicando; a lista, somando.

O motor já resolve isso para telas desde a 0.9: `RouteDefinition.controls`, um
select por `Control`, `c.<id>` na URL, valor inválido no diagnóstico. O catálogo
ficou de fora da 0013 de propósito, e a 0009, antes dela, tinha dito que
fixtures nomeadas bastavam.

Junto apareceu um segundo problema, menor. Com um componente aberto, o painel
não tem o cartão Contexto, então não há como trocar o tema: no produto, os modos
de `theme.modes` são as marcas do design system, e a marca só trocava escrevendo
`&theme=` na URL. O motor já lia o parâmetro e já entregava `themeMode` ao
preview; faltava o seletor.

## Decisão

Na 0.15.0 (compatível — tudo é opcional):

1. **`ComponentPreview.controls?: Control[]`.** Uma dimensão de variação por
   controle, com o mesmo tipo `Control` das telas: `id`, `label`, `options`,
   `default`, `description`.
2. **O painel Variações desenha um select por controle** no cartão do
   componente, depois do select das fixtures. **No cartão do componente o
   rótulo de cada select é visível**, em cima dele — o `label` do controle, e o
   das fixtures —, com `description` como dica. Componente só com controles,
   sem fixtures, tem o cartão do mesmo jeito.
3. **Na URL, o mesmo `c.<id>=<value>` das telas**, só quando difere do padrão.
   Não existe prefixo novo. Valor que não é opção cai no padrão e vira aviso
   no diagnóstico; `c.*` que o componente não tem, também. Trocar de componente
   deixa os `c.*` do anterior para trás.
4. **O preview recebe `controls: Record<string, string>`** em
   `ComponentPreviewProps`, com os padrões aplicados. Ele só lê: não há
   `setControl` para componente.
5. **Fixture e controle convivem e têm papéis diferentes.** Controle é
   propriedade do componente; fixture é conteúdo (rótulo longo, lista vazia,
   dado em erro). A 0009 continua valendo em todo o resto: fixture de componente
   tem escopo local, e nada de `ScenarioContext` no preview.
6. **Com um componente aberto, o cartão Contexto aparece só com tema e idioma,**
   quando o produto declara mais de um modo ou mais de um idioma. Persona, rede
   e fonte de dados são da situação de uma tela e ficam de fora. No cartão
   Contexto os selects têm rótulo visível, em componente e em tela.

7. **Todo controle de componente tem também "todos os valores".** Um select
   mostra uma combinação por vez, e quem revisa um componente quer ver a
   família inteira lado a lado. Não há modo separado: cada select ganha a opção
   "todos os valores", e o que o preview mostra sai só dos selects — tudo em
   "todos" é a matriz completa, alguns com valor é a matriz filtrada, todos com
   valor é uma combinação. Na URL é `c.<id>=*`, valor reservado. O preview
   recebe `freeControls: string[]`, os ids dos controles em "todos";
   `controls` continua completo. Quem desenha a grade é o preview.
8. **O botão "Ver matriz completa" é a ação da seção do componente**, no
   cabeçalho dela, ao lado do nome. Põe todos os controles em "todos os
   valores" e fica desabilitado quando já estão. Não é alternador: sai-se da
   matriz escolhendo valor nos selects. A primeira versão o punha no topo do
   painel, acima do contexto; ali ele se lia como ação do painel inteiro, e ele
   só age sobre os controles do componente, que estão nessa seção.
9. **Sem nada na URL, o componente abre numa combinação** — o padrão de cada
   controle —, com o botão habilitado. Um controle com `default: "*"` abre em
   "todos os valores". Qual das duas aberturas deve ser a do motor para o
   controle sem `default` **ainda está em aberto**: a escolha é uma linha
   (`componentControlInitial`, em `registry/index.ts`), e o resto — URL, painel,
   quadro — parte do que ela devolve.

### Por que rótulo visível aqui, e não nas telas

A 0013 escolheu select sem rótulo para as telas: o cartão é de um componente da
tela, tem poucos controles, e as opções dizem o que são ("Todas", "Uma",
"Nenhuma"). No catálogo o cartão é o próprio componente e os selects são as
propriedades dele — cinco, num botão —, com opções que se repetem entre elas
("padrão", "padrão") ou não dizem de qual são ("md", "cheio"). Quem abriu o
primeiro componente não conseguiu dizer qual select era Forma e qual era
Estado. O rótulo usa o estilo de rótulo pequeno que o chrome já tinha.

O cartão Contexto mostra os rótulos também, em componente e em tela: cada
select dele é de uma natureza — persona, rede, tema, idioma, fonte de dados —,
e o valor sozinho ("Sucesso", o nome de um modo) não diz qual. Quem revisou viu
um select só com o nome de uma marca e não soube que era o tema.

Os cartões de grupo das telas ficaram de fora na primeira versão, e o mesmo
problema apareceu neles: um grupo com dois selects mostrava "Todas" e "Todas as
situações", e não dava para dizer de que era cada um sem abrir a lista. O
rótulo passa a ser visível em todo select do painel — Contexto, componente e
grupo de tela —, e a diferença entre os cartões deixa de existir. Isso desfaz,
só nesse ponto, a escolha da 0.9.2 de esconder o rótulo dos selects das telas;
o resto dela continua (só selects, sem acordeão, sem contagem, nota só na
dica). Quem mantém o motor decide se fica assim.

### Por que não um modo ligado/desligado

A primeira versão tinha um botão alternador e um parâmetro `matrix=1`, com os
selects mudando de significado conforme o modo. Quem revisou apontou que eram
duas coisas para a mesma pergunta: "o que estou vendo?" já é respondido pelos
selects. Com "todos os valores" como opção de cada controle, o estado é um só,
a URL não ganha parâmetro, e o botão vira um atalho que só existe enquanto tem
o que fazer.

### Por que `*` no `c.<id>`

"Todos" precisa ser representável na URL sem colidir com um valor real. `*` não
é escapado numa query, lê-se como "qualquer", e vira reservado só onde tem
significado: opção de controle de **componente** com `value: "*"` é erro de
validação. Controle de tela não muda.

### Por que o motor não desenha a grade

Colocar N previews lado a lado é decidir coluna, espaçamento e legenda: é
anatomia de layout, e o critério de zero aparência a deixa no produto. O motor
entrega só o estado — quais controles estão em "todos" — e o produto percorre
as opções que ele mesmo declarou.

### Por que `controls` continua completo

A alternativa era entregar em `controls` só os fixados. O tipo
`Record<string, string>` esconderia o `undefined`, e o preview que ainda não lê
`freeControls` passaria `undefined` para a prop do componente assim que alguém
abrisse a matriz. Com `controls` completo — o solto com o padrão dele — e
`freeControls` ao lado, ignorar a matriz é seguro, e a pergunta "fixado ou
solto?" tem uma fonte só: `freeControls`. O `*` fica na URL e em
`ControlsState`; o preview nunca o vê.

### Por que `Control[]`, e não `ControlGroup[]`

Na tela, `ControlGroup` existe porque a tela tem vários componentes, e cada um
precisa de um título e de um link para o catálogo. O componente do catálogo é o
próprio grupo: o cartão já tem o nome dele. Um nível de grupo ali seria um
título sem nada para titular. Por dentro, a resolução é a mesma função das telas
(`resolveScreenControls`), com o componente como um grupo só. Se um dia um
componente precisar separar os controles em blocos, `ControlGroup[]` entra como
alternativa sem quebrar `Control[]`.

## Os três critérios

O `AGENTS.md` exige os três ao mesmo tempo. Esta decisão **não passa no
primeiro pela letra**, e o texto abaixo existe para quem mantém o motor decidir
com isso à vista.

1. **Dois produtos — não comprovado.** Só um produto pediu controles em
   componente do catálogo. Não houve levantamento nos outros produtos que usam o
   motor, e nenhum segundo produto implementou isso separadamente. Pela regra,
   um produto só é antecipação. O que existe a favor é de outra natureza:

   - **O mecanismo já é do motor.** Controle com opções, select no painel,
     `c.<id>` na URL e aviso no diagnóstico entraram na 0.9 pela 0013, que
     nasceu de um produto e de um laboratório irmão. Esta decisão não cria
     mecanismo: aponta o mesmo para o outro tipo de item que o painel abre. A
     0018 usou argumento parecido — a capacidade já era do motor, mudava a
     entrega —, mas lá dois produtos tinham improvisado a entrega, e aqui não.
   - **A evidência do único produto é larga, não funda.** São 55 componentes com
     o mesmo problema, não um caso isolado; e é um catálogo puro, o uso que o
     catálogo de componentes existe para servir.
   - **O contorno no produto é ruim de um jeito que o motor causa.** Sem o
     campo, o produto ou enumera o produto cartesiano em fixtures, ou desenha os
     próprios seletores dentro do preview — fora do painel, fora do filtro, fora
     de Informações, e com um formato de URL inventado por produto.

   Isso é um argumento para abrir exceção, não uma prova de que o critério foi
   atendido. A 0014 é o precedente do outro lado: com um produto só, ela
   implementou o que era incoerência de capacidade existente e deixou o
   conceito novo como proposta até aparecer o segundo.

   O item 6 (tema e idioma) é mais fácil de defender nos termos da 0014: o motor
   já lê `theme=` e já entrega `themeMode` ao preview, e o seletor só existir
   nas telas é incoerência, não conceito novo. Os itens 1 a 5 são contrato novo.

2. **Zero aparência — passa.** O painel usa a seção, o select e o botão que já
   existem; a única regra de CSS nova desenha o botão pequeno no cabeçalho da
   seção. A grade de combinações é desenhada pelo preview, não pelo motor. O motor não sabe o que é "perigo" nem "grande";
   recebe textos e devolve o `value` escolhido. Como cada combinação aparece é
   decisão do preview, que é do produto.

3. **Zero domínio — passa.** O vocabulário é controle, opção, valor. Os exemplos
   do motor são botão, variante e tamanho.

## Consequências

- `ComponentPreviewProps.controls` é obrigatório no tipo, como
  `ScenarioContext.setControls` foi na 0.9.1: o motor sempre entrega. Quebra só
  o typecheck de quem monta as props à mão num teste.
- Produto que não declara `controls` em componente não muda de URL nem de
  painel, com uma exceção deliberada: se declara mais de um modo de tema ou de
  idioma, o painel do componente ganha o cartão Contexto.
- `ComponentPreviewProps.freeControls` também é obrigatório no tipo.
- `*` vira `value` reservado em opção de controle de componente.
- O botão e a opção "todos os valores" aparecem em todo componente com
  `controls`, inclusive naquele cujo preview ainda não desenha a grade; nesse
  caso o preview segue mostrando uma combinação. Não há campo para o componente
  dizer que não suporta a matriz.
- A fixture não entra na matriz: continua uma por vez.
- O motor desenha **toda** combinação. Se alguma não existe no componente real,
  o preview decide o que mostrar; não há dependência entre controles nem opção
  escondida conforme outra.
- A lateral e a busca não mudam: a busca de componentes não olha controles.
- A descrição do PR não muda: ela lista componente e origem, não propriedades.
- Dois componentes podem ter controle com o mesmo id. O `c.<id>` é do item
  aberto, como já era entre telas.

## Fora desta decisão

- **`setControl` no preview.** Nenhum caso pediu; na tela ele existe para fechar
  modal e afins.
- **Combinações nomeadas** (um "atalho" de componente, como o cenário é da
  tela). As fixtures continuam sendo a única lista nomeada do componente.
- **Dependência entre controles** (esconder "tamanho" quando a forma é
  "ícone"). O produto que motivou a decisão desenha a matriz inteira.
- **Herdar os controles do catálogo num `ControlGroup` da tela**
  (`group.component` trazendo os `controls` do componente). É tentador e não tem
  caso: na tela, o controle descreve a situação da tela, não a propriedade do
  componente.

## Alternativas descartadas

- **Contornar no produto.** Descrito acima; quem propôs preferiu trazer a
  pergunta ao motor a criar um formato próprio de URL e de painel.
- **Guardar os valores em `ControlsState.screenControls`.** Economizaria um
  campo, mas faria `context.controls` do `wrapper` do produto receber controles
  de componente com nome de controle de tela. `componentControls` é um campo
  separado; o parâmetro de URL é o mesmo.
- **Um parâmetro de URL próprio** (`p.<id>`). Dois prefixos para o mesmo
  mecanismo, e só um item fica aberto por endereço.
