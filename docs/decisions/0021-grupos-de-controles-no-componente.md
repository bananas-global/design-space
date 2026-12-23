# 0021 — Grupos de controles num componente do catálogo

**Data:** 2026-12-18
**Status:** proposta — implementada, ainda não publicada; a aceitação cabe a
quem mantém o motor (ver "Os três critérios")
**Proposta por:** nicolas-qa
**Decidido por:** a decidir
**Estende:** a [0019](0019-controles-por-propriedade-no-catalogo.md), que deixou
a porta aberta em "Por que `Control[]`, e não `ControlGroup[]`"
**Emenda:** a 0019, no item 8 (o que o botão "Ver matriz completa" solta) e na
consequência "não há campo para o componente dizer que não suporta a matriz"
**Emendada por:** a [0024](0024-controle-booleano-e-toggle.md): o controle com os
valores `false` e `true` é toggle, não select

## Contexto

A 0019 deu controles aos componentes do catálogo e os deixou numa lista só,
porque "o componente do catálogo é o próprio grupo". Ela registrou a saída:
"se um dia um componente precisar separar os controles em blocos,
`ControlGroup[]` entra como alternativa sem quebrar `Control[]`".

O dia chegou no primeiro componente grande. Um botão de um design system
catalogado tem oito controles, e o painel os mostra como oito selects
empilhados. Eles são de três naturezas, e a lista não diz qual é qual:

1. **Propriedades que mudam juntas.** Variante, estilo e estado formam um
   conjunto; tamanho e forma, outro; largura fica sozinha. O preview do produto
   já desenha uma folha por conjunto. O painel não mostra essa organização.
2. **Controles que não são propriedade do componente**, e sim de como vê-lo:
   em que plataforma, em que momento de interação (repouso, ponteiro em cima,
   pressionado, foco).
3. **O botão "Ver matriz completa" solta tudo**, inclusive os do item 2. O
   resultado é abrir sempre a vista mais larga e mais pesada — todas as
   plataformas vezes todos os momentos —, quando quem clica quer "todas as
   combinações das propriedades".

## Decisão

Compatível — tudo é opcional:

1. **`ComponentPreview.controls?: (Control | ComponentControlGroup)[]`.** Um
   item da lista pode ser um grupo: `id`, `title`, `controls` e, opcionais,
   `note` e `matrix`. É a forma de `ControlGroup` das telas, sem o `component`
   (que lá liga o grupo ao catálogo e aqui não tem para onde apontar) e com o
   `matrix`.
2. **O grupo só organiza o painel.** O id de cada controle continua único no
   componente inteiro, dentro ou fora de grupo; o parâmetro de URL continua
   `c.<id>` do controle; `ComponentPreviewProps.controls` continua um mapa e
   `freeControls` uma lista, planos. A ordem — da URL, de `freeControls` e de
   Informações — é a declarada, entrando em cada grupo. O id do grupo não vai
   para a URL.
3. **No painel, uma seção por grupo**, com o `title` (e a `note` como dica
   dele) e um select por controle, cada um com o rótulo. As seções dos grupos
   vêm depois da seção do componente, na ordem declarada. Controle fora de
   grupo continua na seção do componente, junto das fixtures, como antes.
4. **`matrix: false` no grupo o deixa fora do "Ver matriz completa".** Para
   esses controles:
   - o botão não os põe em "todos os valores": ficam no valor em que estão;
   - o botão fica desabilitado quando todos os **outros** controles já estão em
     "todos os valores", sem olhar para esses;
   - cada select continua oferecendo "todos os valores" para quem escolher à
     mão, e `default: "*"` e `c.<id>=*` continuam valendo.
5. **O botão continua onde a 0019 o pôs**: no cabeçalho da seção do
   componente, que agora fica acima de todas as seções de grupo. Componente
   sem nenhum controle na matriz não tem o botão.
6. **Sem grupo e sem `matrix: false`, nada muda** — nem o painel, nem a URL,
   nem as props do preview. `controls: Control[]` continua válido.

```ts
const button: ComponentPreview = {
  id: "actions.button",
  name: "Botão",
  preview: ButtonPreview,
  controls: [
    { id: "look", title: "Aparência", controls: [variant, style, state] },
    { id: "shape", title: "Tamanho e forma", controls: [size, shape] },
    width, // fora de grupo: na seção do componente
    { id: "view", title: "Visualização", matrix: false, controls: [platform, moment] },
  ],
};
```

### Por que aninhado, e não uma lista de grupos que cita ids

A alternativa era manter `controls: Control[]` plano e acrescentar um campo
`controlGroups` com os ids de cada grupo. Ela preserva o tipo do campo, mas
cria duas listas para manter em sincronia, e a validação passa a ter casos que
a forma aninhada não tem: grupo que cita id inexistente, controle em dois
grupos, ordem de uma lista contra a da outra. Aninhado, o controle está em um
lugar só e a ordem é a que se lê. É também a forma que as telas já usam em
`RouteDefinition.controls`. O custo é o tipo do campo ficar mais largo: quem lê
`component.controls` como `Control[]` num código próprio precisa passar a
distinguir o grupo.

### Por que um tipo novo, e não `ControlGroup`

`ControlGroup` tem `component`, o id de catálogo do componente da tela a que o
grupo pertence, que vira a seta "abrir no catálogo". Dentro de um componente do
catálogo esse campo não tem sentido. E `matrix` não tem sentido numa tela, onde
não existe matriz. Os dois tipos têm os mesmos `id`, `title`, `controls` e
`note`, e o painel os desenha com a mesma seção.

### Por que `matrix` no grupo, e não no controle

O que fica fora da matriz é uma natureza de controle — "como ver" —, e ela já
pede um título próprio no painel para não se confundir com propriedade. No
grupo, a declaração diz as duas coisas de uma vez. No `Control`, o campo
entraria num tipo que as telas também usam, sem sentido lá. Um controle
sozinho que precise ficar fora vai num grupo de um.

### Por que o botão não some com o grupo de fora em "todos"

Se alguém põe à mão um controle de fora em "todos os valores", o botão não
desfaz e não reabilita: ele responde "as propriedades já estão todas soltas?",
e a resposta não depende do grupo de fora. O estado continua sendo só os
selects, como na 0019.

## Os três critérios

1. **Dois produtos — não comprovado**, como na 0019 e pelo mesmo motivo: só um
   produto usa controles em componente do catálogo, e só ele pediu grupos. O que
   há a favor é o que havia lá: o mecanismo (grupo com título, seção no painel)
   já é do motor desde a 0013, para telas; a 0019 previu esta extensão pelo
   nome; e o contorno no produto seria desenhar os próprios títulos e o próprio
   botão dentro do preview, fora do painel. Se a 0019 não for aceita, esta cai
   junto.
2. **Zero aparência — passa.** O painel usa a seção, o título e o select que já
   existem; nenhuma regra de CSS nova. A grade continua sendo do preview.
3. **Zero domínio — passa.** O vocabulário é grupo, controle, matriz. O motor
   não sabe o que é plataforma nem momento de interação: recebe um `title` e um
   booleano.

## Consequências

- `ComponentPreview.controls` passa a aceitar grupo. Código de produto que lê
  esse campo como `Control[]` deixa de compilar; quem só declara não muda.
- Tipo novo exportado: `ComponentControlGroup`.
- A seção do componente pode ficar só com o cabeçalho (o nome e o botão),
  quando todos os controles estão em grupos e não há fixture.
- Grupo sem controle é aviso de validação e não é desenhado. Grupo dentro de
  grupo, id de grupo repetido, `matrix` que não é booleano e item com `options`
  e `controls` ao mesmo tempo são erro.
- A consequência da 0019 "não há campo para o componente dizer que não suporta
  a matriz" continua verdadeira para o componente; o que existe agora é um
  grupo dizer que fica fora do botão.
- Informações continua listando os controles numa lista só, sem título de
  grupo, como já faz com os grupos de uma tela.
- No filtro do painel, a seção de grupo se comporta como as outras: o filtro
  acha o grupo pelo título e mostra os selects dele.

## Fora desta decisão

- **Uma ação por grupo** que solte só os controles dele ("ver todos deste
  bloco"). É barata de fazer — a seção já aceita uma ação no cabeçalho —, mas
  pede um rótulo novo e põe um segundo botão de matriz em cada bloco; o mesmo
  resultado sai de dois selects. Fica como ideia até alguém sentir falta.
- **`matrix` por controle.** Ver acima.
- **Controle solto entre dois grupos.** O painel põe os soltos na seção do
  componente e os grupos depois; não intercala. Quem quer um bloco no meio
  declara um grupo.
- **Grupo de um controle só com título igual ao rótulo.** A seção mostra a
  mesma palavra duas vezes seguidas: no título e em cima do select. Apareceu
  no uso, com um controle que pedia um bloco próprio depois dos outros. A saída
  no motor seria não repetir o rótulo visível quando ele é igual ao título do
  grupo, mantendo-o como nome do select para o leitor de tela. Ficou de fora
  porque é uma regra por igualdade de texto e abre exceção ao "rótulo visível
  em todo select" da 0019. Até lá, a saída é do produto: título que diga o
  bloco e rótulo que diga a propriedade, ou o controle fora de grupo.
- **Grupo recolhível.** O painel das telas deixou o acordeão na 0.9.2; aqui
  vale o mesmo.
- **Herdar os grupos do componente num `ControlGroup` de tela.** Continua fora,
  como na 0019.

## Alternativas descartadas

- **Campo `controlGroups` citando ids.** Descrito acima.
- **Contornar no produto**, com o título de cada bloco dentro do `label` dos
  controles ("Aparência: variante"). Polui o rótulo, não resolve o botão e
  repete o título em cada select.
- **Um parâmetro de URL para "matriz sem os de visualização".** Seria um modo,
  e a 0019 já descartou modo: o estado são os selects.
