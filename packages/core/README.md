# @brucesantos/design-space

Motor neutro do Bananas Design Space. Fornece o ambiente de revisão — telas e
componentes à esquerda, variações e informações à direita, deep links, controles
de persona/rede/viewport/zoom e o texto pronto para o PR — sem impor nenhum
componente visual, token ou identidade ao produto.

O chrome é o mesmo para todos os produtos: preto e branco, claro e escuro, sem
cor de cliente. A UI do produto roda num `<iframe>` da mesma origem e do mesmo
bundle, com a largura do viewport escolhido: CSS isolado nos dois sentidos, e
media queries respondendo como em produção.

```bash
pnpm add @brucesantos/design-space
```

## Uso

O produto entrega uma `ProductDefinition` e monta um único componente.

```tsx
// main.tsx — primeira linha, antes de qualquer import de React (ver
// "Destacar componentes").
import "@brucesantos/design-space/devtools-hook";
```

```tsx
import { DesignSpace } from "@brucesantos/design-space";
import "@brucesantos/design-space/styles.css";
import { productDefinition } from "./product";

export function App() {
  return <DesignSpace product={productDefinition} />;
}
```

## Telas e variações

**Uma tela é uma rota.** As **variações** de uma tela são os cenários cuja
`route` casa com o `path` dela — pelo mesmo casamento do roteador, então
`/requests/REQ-2043` é variação de `/requests/:id`, e `/requests/new` fica com a
rota literal. A ordem das telas é a de `routes`; a das variações, a de
`scenarios`. Rota sem cenário também é tela, aberta numa variação "Padrão".

```ts
routes: [
  { path: "/requests", screen: RequestList, name: "Fila de solicitações" },
  {
    path: "/requests/:id",
    screen: RequestDetail,
    name: "Detalhe da solicitação",
    description: "Análise e decisão de uma solicitação.",
  },
],
```

Sem `name`, a tela usa o título do primeiro cenário da rota e, na falta dele, o
`path`. Não existe módulo nem jornada (decisão 0012).

**Rota com parâmetro** (desde a 0.9.1): `params` dá um valor de exemplo para cada
`:param` (e para `*`, se houver). O motor usa o exemplo sempre que abre a tela
sem cenário — na lateral, na variação padrão, no "Usado em" de Informações e
no link da descrição do PR:

```ts
{ path: "/orders/:id", screen: OrderDetail, name: "Detalhe do pedido", params: { id: "1042" } }
// abre em /orders/1042, não em /orders/:id
```

Sem `params`, o caminho continua literal, e a validação avisa quando nenhum
cenário cobre a rota. Exemplo que a rota não tem, ou que monta um caminho de
outra rota (`/orders/new`), também é aviso.

## Fluxos e controles (0.9)

Uma feature raramente é uma tela: é um **fluxo** de algumas telas, e cada tela
tem **componentes** que variam de forma independente. Desde a 0.9 as duas coisas
são declaradas na rota, e nada disso é obrigatório
([decisão 0013](../../docs/decisions/0013-fluxos-e-controles-por-componente.md)).

```ts
routes: [
  {
    path: "/orders",
    screen: OrderList,
    name: "Lista de pedidos",
    group: "Pedidos", // o fluxo: agrupa as telas na aba Telas
    expected: ["A lista mostra os pedidos do período."],
    components: ["data.table"],
    controls: [
      {
        id: "table",
        title: "Tabela de pedidos · table",
        component: "data.table", // link para o catálogo no painel
        note: "Linhas e ordenação.",
        controls: [
          {
            id: "rows",
            label: "Linhas",
            options: [
              { value: "many", label: "Muitas" },
              { value: "one", label: "Uma" },
              { value: "none", label: "Nenhuma" },
            ],
          },
        ],
      },
      {
        id: "overlay",
        title: "Sobreposição",
        controls: [
          {
            id: "overlay",
            label: "Aberta",
            options: [
              { value: "none", label: "Nenhuma" },
              { value: "cancel", label: "Cancelar pedido" },
            ],
          },
        ],
      },
    ],
  },
  { path: "/orders/:id", screen: OrderDetail, name: "Detalhe do pedido", group: "Pedidos" },
],
```

- **Aba Telas:** agrupada por `group`, em seções recolhíveis com contagem, como
  os componentes. Tela sem `group` fica no topo, sem título. A busca casa também
  o nome do fluxo.
- **Painel Variações:** uma pilha de **cartões**, sem acordeão nem contagem.
  Primeiro o cartão **Contexto** (persona, rede, e tema, idioma e fonte de dados
  quando o produto declara), depois um cartão por `ControlGroup` e, por fim, o
  cartão **Atalhos** com os cenários da tela (só quando existem). O título do
  cartão fica numa linha só; com `component`, uma seta ↗ ao lado abre o
  componente no catálogo, e a `note` do grupo aparece só como dica (`title`) do
  cabeçalho. **Todo controle é um select**, com o `label` visível em cima
  dele, **ou um toggle**, com o `label` ao lado, quando os valores são `false` e
  `true` — ver [Controle booleano](#controle-booleano-toggle); a `description`
  vira dica. Num componente, o cartão tem o nome dele, um select das fixtures e,
  desde a 0.15, um campo por controle do componente — ver
  [Catálogo de componentes](#catálogo-de-componentes).
  O filtro (`Cmd`/`Ctrl` + `F`) alcança grupos, controles e opções.
- **Na URL:** cada controle fora do padrão vai como `c.<id>=<value>`. Valor
  inválido cai no padrão e aparece como aviso no diagnóstico. Os `c.*` chegam ao
  quadro, e mudar um controle atualiza o quadro por mensagem, sem recarregar.
- **Na tela:** `context.controls` traz o valor de cada controle, com os padrões
  aplicados; `context.setControl(id, value)` muda um deles a partir da UI do
  produto (fechar um modal volta a sobreposição para "nenhuma") e atualiza a URL,
  e `context.setControls({ … })` muda vários numa única atualização. Desde a
  0.9.1, chamadas seguidas no mesmo handler se acumulam — cada uma parte do
  endereço mais recente, não do valor da última renderização —, inclusive dentro
  do quadro.
  Sem cenário, a tela monta os próprios dados sintéticos a partir dos controles —
  é o caso normal agora —, e o estado de rede do contexto continua valendo.
- **Navegando com controles:** `context.navigate("/orders", { controls: { rows:
  "one" } })` abre a tela de destino com esses controles (valor igual ao padrão
  da tela de destino não entra na URL). Ver [Navegação](#navegação).
- **Cenário como atalho:** `Scenario.controls` fixa uma combinação. Abrir o
  cenário aplica esses valores sobre os padrões; mudar um controle depois não
  troca de cenário, mas o atalho deixa de aparecer destacado quando a combinação
  deixa de ser a dele.

```ts
{ id: "orders.cancel", title: "Cancelando um pedido", route: "/orders",
  fixture: "orders", controls: { overlay: "cancel" }, expected: ["O modal pede confirmação."] }
```

```tsx
function OrderList({ context }: ScreenProps) {
  const rows = buildRows(context.controls.rows); // dado sintético do produto
  return (
    <>
      <Table rows={rows} />
      {context.controls.overlay === "cancel" && (
        <CancelModal onClose={() => context.setControl("overlay", "none")} />
      )}
      <button onClick={() => context.setControls({ rows: "many", overlay: "none" })}>Limpar</button>
    </>
  );
}
```

Informações mostra rota, grupo, descrição, os controles com o valor atual, o
comportamento esperado (o do cenário ativo, senão `route.expected`) e os
componentes (`route.components` mais os do cenário).

A validação checa ids de grupo e de controle únicos por tela, `default` entre as
opções e `Scenario.controls` usando controles e valores da tela do cenário; id de
componente inexistente em `route.components` ou `group.component` é aviso.

## O contrato de cenário

Um cenário combina intenção, persona, permissões, pré-condições, dados, ações,
regras e resultado esperado. O `title` é o nome da variação na lista.

```ts
import type { Scenario } from "@brucesantos/design-space";

export const approveBlocked: Scenario = {
  id: "requests.approve-blocked",
  title: "Aprovação bloqueada por falta de documento",
  intent: "Verificar se a regra fica legível na tela.",
  route: "/requests/REQ-2043",
  persona: "approver",
  permissions: ["requests.read", "requests.approve"],
  fixture: "request-without-document",
  rules: ["approval-needs-document"],
  expected: ["O motivo do bloqueio aparece junto da ação indisponível."],
  components: ["actions.primary-button", "feedback.notice"],
};
```

O vocabulário do exemplo é genérico de propósito: o domínio é do produto, nunca do
motor.

- `id` é qualquer id estável, minúsculo, em kebab-case com pontos opcionais.
  Precisa ser único; não precisa de prefixo.
- `persona` é opcional. Cenário sem persona usa a persona padrão do produto
  (`ProductDefinition.defaultPersona`, desde a 0.9.1) e, sem ela, tem permissões
  vazias, a menos que declare `permissions`.

### Persona padrão

`defaultPersona: "<id>"` na `ProductDefinition` é a persona efetiva de toda tela
e todo cenário sem persona própria: `context.persona`, `context.permissions` e
`context.can` refletem ela, também dentro do quadro. O seletor de persona do
painel deixa de oferecer "—" e mostra o padrão selecionado, e `persona=` só vai
para a URL quando difere do padrão efetivo. Persona do cenário e a escolhida no
painel continuam vencendo. Id inexistente é erro de validação. Sem
`defaultPersona`, nada muda.
- `components` lista os ids de `ComponentPreview` usados na tela. Alimenta
  "Componentes usados", o "Usado em" de cada componente e a tabela de
  componentes da descrição do PR.

## O chrome

| Região | Conteúdo |
| --- | --- |
| Barra superior | Nome do produto; viewport (Celular 375, Tablet 768, Desktop 1280, Ajustar), girar, zoom 25–150%, revisão limpa, abrir em nova janela, copiar link, tema, painel e — quando a validação tem algo a dizer — o indicador de diagnóstico. |
| Esquerda | **Telas** e **Componentes**, com contagem e busca sem acento nem caixa (nome, descrição, fluxo ou grupo, id e `source`). Telas agrupadas por fluxo (`route.group`), componentes por `group`. Redimensionável. |
| Centro | O quadro do produto no tamanho do viewport, com zoom só de visualização — ou o [canvas](#o-canvas), com todos os componentes ou todas as telas. |
| Direita | **Variações** (contexto no topo, controles da tela por componente e os cenários como atalhos; num componente, tema e idioma quando o produto declara mais de um, e o cartão dele com as fixtures e um campo por controle) e **Informações** (rota, grupo, controles, intenção, pré-condições, ações, comportamento esperado, regras e componentes usados; num componente, origem, controles e onde é usado). Redimensionável. |

Sem Home: a raiz abre a primeira tela na primeira variação ou, sem telas, o
primeiro componente. O tema segue o sistema, e a troca é lembrada.

### A descrição do PR (desde a 0.14)

O critério de aceite é escrito uma vez, no cenário, e chega ao PR sem cópia: o
comando `design-space-pr`, que vem no pacote, roda no CI a cada push, compara o
registro do PR com o da base e reescreve a descrição (decisão 0018). O botão
"Copiar para o PR" saiu.

```yaml
# no workflow do PR, com `permissions: pull-requests: write`
# fora de PR do Dependabot e de fork, cujo token é só de leitura
- name: Critérios de aceite na descrição do PR
  if: >-
    github.event_name == 'pull_request' &&
    github.actor != 'dependabot[bot]' &&
    github.event.pull_request.head.repo.full_name == github.repository
  run: pnpm exec design-space-pr --origin "<origem do preview deste PR>"
  env:
    GH_TOKEN: ${{ github.token }}
```

- **Dentro do bloco** entre `<!-- design-space:pr:start -->` e
  `<!-- design-space:pr:end -->`: as telas que o PR cria ou altera, com todos os
  cenários de cada uma — link (com `--origin`), `intent`, pré-condições, ações,
  comportamento esperado numerado, regras com o enunciado e a tabela componente
  → origem. Os que mudaram vêm marcados como novo ou alterado; removidos
  aparecem pelo nome. Abre com o recado para quem valida, inclusive agentes: o
  bloco é a referência e vale mais que o ticket, os dados são sintéticos,
  divergência se aponta.
- **Fora do bloco**, nada é tocado, e nada se preenche à mão: numa descrição em
  branco, ela é só o bloco. O ticket, quando houver, vem do `ticket` do cenário.
- O produto é carregado pelo Vite do próprio produto, com a configuração dele; o
  comando procura `src/app/product.ts` ou `.tsx` (ou `--entry`) e o export
  `productDefinition`, `product` ou `default`.
- Para conferir sem abrir PR: `design-space-pr --body <arquivo> --base <dir>`
  imprime a descrição nova.

As funções puras estão em `@brucesantos/design-space/pr`: `buildPrSection`,
`mergePrBody`, `diffProducts` e `PR_MARKERS`. O texto segue `theme.labels.pr`.

O guia de handoff do template traz orientações para comunicar os ajustes em uma
revisão. [Como comunicar uma revisão](https://github.com/bananas-global/design-space/blob/main/packages/template/docs/handoff.md#como-comunicar-uma-revis%C3%A3o)

### O quadro

O chrome renderiza `<iframe data-ds-frame>` apontando para o mesmo endereço com
`ds-frame=1`. Nesse modo, `<DesignSpace>` renderiza **só** o wrapper do produto e
a tela ou o preview. Trocar variação, persona ou rede vai por `postMessage`, sem
recarregar; trocar de tela ou de componente troca o endereço do quadro sem criar
entrada no histórico. Navegação feita pela UI do produto (`context.navigate`,
`openScenario` ou um link comum) volta para a URL do chrome. Os dois lados só
aceitam mensagem da mesma origem e da janela esperada.

### Abrir em nova janela

O botão ao lado da revisão limpa abre o quadro sozinho, numa aba nova: o mesmo
endereço com `ds-frame=1`, sem chrome e sem `<iframe>`. É o caminho para
ferramenta de captura que lê só o documento de cima — como as extensões que
levam HTML para o Figma. `chrome=0` não serve para isso: ele esconde o chrome,
mas a UI continua dentro do `<iframe>`, e a ferramenta enxerga um bloco só.

O endereço é o que o quadro está mostrando, inclusive depois de o produto
navegar dentro dele. Cenário, persona, fixture, rede, controles e query da tela,
tema, idioma e handoff vão junto; os parâmetros só do chrome (`appearance`,
`chrome`, `panel`, `tab`, `zoom`, `rotate`) ficam de fora. O viewport (`viewport`,
`w`) também fica: a largura é a da janela nova, e o quadro abre em "Ajustar",
então `context.viewport` e `@media` concordam. Para capturar a tela de celular,
estreite a janela. Sem janela pai, o quadro funciona sozinho; só os atalhos do
chrome deixam de existir.

### O canvas

A segunda visão do centro: em vez de um item por vez, todos — num plano com
zoom e pan, cada um num quadro que se pode mover. A troca fica na barra
superior ("Um item por vez" / "Canvas"); a visão de um item continua sendo o
padrão, e nada muda para quem não abre o canvas.

A aba da navegação diz o que ele mostra. Em **Componentes**, um quadro por
componente do catálogo, do tamanho do conteúdo, agrupados pelo `group`. Em
**Telas**, um quadro por rota, do tamanho do viewport escolhido na barra, uma
linha por fluxo (`route.group`). Cada quadro é a UI de verdade do produto, num
`<iframe>` próprio, no mesmo endereço da visão de um item.

- **Selecionar é abrir.** Clicar num quadro abre o item: a URL, a lista e o
  painel acompanham. Clicar na lista leva a câmera ao quadro. Variações valem
  para o quadro aberto; os outros ficam no estado inicial deles.
- **Um clique seleciona, dois entram.** Fora de uso, o quadro não recebe
  ponteiro nem foco: todo gesto é do canvas. Duplo clique ou `Enter` entra, e a
  UI do produto responde; `Esc` ou um clique fora sai. Um componente em uso
  abre até o viewport, para um menu ou diálogo dele ter onde aparecer.
- **Organizar.** Arrastar move o quadro, ou todos os selecionados. A posição
  fica no navegador, por produto; "Voltar ao arranjo automático", na barra do
  canvas, apaga.
- **Leve com catálogo grande.** Só são montados os quadros perto da vista e
  legíveis no zoom atual, no máximo 64 de uma vez; os outros ficam como um
  retângulo com o nome. O tamanho medido de cada componente é lembrado.

| Gesto | Efeito |
| --- | --- |
| Rolar | Move a vista |
| `Espaço` + arrastar, ou botão do meio | Move a vista |
| Pinça, ou `Command/Ctrl` + rolar | Zoom no ponto sob o cursor, de 2% a 800% |
| `+` e `-` | Aproxima e afasta |
| `Shift` + `0` | Zoom em 100% |
| `Shift` + `1` | Enquadra tudo |
| `Shift` + `2` | Enquadra a seleção |
| Clique | Seleciona um quadro e abre o item |
| `Shift` + clique | Soma à seleção ou tira dela |
| Arrastar no vazio | Seleciona o que o laço tocar |
| Arrastar um quadro | Move; `Shift` prende a um eixo |
| Setas | Movem a seleção 1 px; com `Shift`, 10 px |
| `N` e `Shift` + `N` | Próximo quadro e anterior |
| `Command/Ctrl` + `A` | Seleciona todos |
| Duplo clique, ou `Enter` | Interage dentro do quadro |
| `Esc` | Sai do quadro; depois, limpa a seleção |

A mesma lista abre pelo botão de ajuda da barra do canvas. Os atalhos de zoom
valem com o foco em qualquer lugar do chrome, fora de campos de texto; os de
seleção, com o foco no canvas. Com `prefers-reduced-motion`, a câmera chega sem
animar. O que ficou de fora — guias e encaixe, ferramenta de mão fixa, toque,
ligações entre telas — e os números de desempenho estão na
[0022](../../docs/decisions/0022-canvas-no-centro.md).

### Caminhos (proposta)

Um caminho é a passagem de alguém pelas telas, na ordem, com o que leva de uma à
outra. O produto declara em `walkthroughs`; cada passo é um endereço — a rota, os
parâmetros da rota, o cenário e os controles em que a tela abre — e `via`, o
rótulo da seta que chega a ele:

```ts
walkthroughs: [
  {
    id: "aprovar-uma-solicitacao",
    title: "Aprovar uma solicitação",
    steps: [
      { route: "/requests", scenario: "requests.queue" },
      { route: "/requests/:id", scenario: "requests.approve-allowed", via: "Abrir a solicitação" },
      { route: "/requests", via: "Aprovar e voltar à fila" },
    ],
  },
],
```

A aba **Caminhos** (com a etiqueta "beta" enquanto a proposta não é aceita), ao
lado de Telas e Componentes, lista os caminhos e os passos;
clicar num passo abre a tela nele. No canvas, a aba mostra um caminho por linha,
um quadro por passo, com setas. **Novo caminho** abre o editor do rascunho,
gravando: cada tela aberta depois dele — pela lista, pelo canvas ou dentro da
UI do produto — vira um passo, até pausar. No editor também se dá nome,
escreve o que leva a cada passo, reordena, tira e põe telas; **Concluir** volta
à lista. O rascunho fica no navegador, e as ações dele (editar, copiar código,
duplicar, apagar) ficam no menu "⋯" do caminho; **Copiar código** escreve a
declaração para colar aqui. Com
acesso ao repositório do produto real, o caminho mais fiel é outro: um agente
lê as navegações de lá e escreve `walkthroughs` direto. Ver a
[0023](../../docs/decisions/0023-caminhos.md), que ainda é proposta.

### Destacar componentes

O botão no centro da barra (`?highlight=1`) contorna, dentro do quadro, cada
componente do catálogo que aparece na tela, com o nome dele. Serve à avaliação
de design: o que fica sem contorno ainda não é componente.

O motor acha os componentes sozinho, pela árvore do React, casando cada
instância com o `implementation` das entradas do catálogo — pela referência da
função, não pelo nome, então vale no build minificado. Para isso, o ponto de
entrada importa `@brucesantos/design-space/devtools-hook` **antes** de qualquer
import de React: o React só procura o gancho do DevTools quando o `react-dom`
carrega. Com o React DevTools aberto, o gancho dele é respeitado.

- Contorna o primeiro nó de DOM que o componente renderiza, ou a união dos nós
  de topo quando ele devolve fragment. Aninhados aparecem os dois.
- Componentes que caem nos mesmos nós — um wrapper que só repassa — viram um
  contorno só, com os nomes juntos.
- `data-ds-component="<id do catálogo>"` (`COMPONENT_ATTRIBUTE`) continua
  valendo como marcação manual, para o que a árvore não resolve. No mesmo nó
  que a árvore já achou, não duplica: o id se junta ao contorno existente. Id
  fora do catálogo aparece tracejado.
- Com o ponteiro sobre um contorno, uma dica lista as propriedades daquela
  instância — texto, número e booleano que a tela passou, sem o conteúdo. A
  marcação manual não tem instância, então não tem dica.
- Contorno inteiro fora da área visível do quadro é contado, e o botão mostra
  o número: é o sinal de que há componente para ver rolando a tela. Sem nenhum
  componente achado, o botão mostra `0`.
- Sem o import, ou se uma versão do React mudar a forma da árvore, o destaque
  fica só com a marcação manual e avisa uma vez no console.

Ver [0017](../../docs/decisions/0017-destaque-automatico-pela-arvore-do-react.md).

### Navegação

`context.navigate(to, options?)` — e um link comum dentro do quadro — segue duas
regras, conforme o destino:

- **Sem query e sem `controls`** (`navigate("/orders/1042")`): a query atual
  segue inteira; numa tela diferente, os `c.*` e a [query da
  tela](#query-da-tela) anterior ficam para trás.
- **Com query própria ou com `controls`** (`navigate("/orders?c.rows=one")`,
  `navigate("/orders", { controls: { rows: "one" } })`): o destino manda. Desde a
  0.9.1, o contexto do motor — tudo que não é `scenario`, `fixture`, `component`
  nem `c.*`: persona, rede, viewport, tema, idioma, fonte de dados, handoff e os
  parâmetros do chrome — é preservado, a menos que o destino traga o mesmo
  parâmetro. A query da tela segue da mesma forma, mas só na mesma tela; numa
  tela diferente, só entra a que o destino traz. Os `c.*` da tela anterior são
  descartados. A persona que vinha do
  cenário deixado para trás vira `persona=` explícito (quando difere da persona
  padrão), para quem está olhando não mudar; a rede e a fixture do cenário ficam
  com ele. `controls` vira `c.*` do destino, sem os valores que já são o padrão
  da tela de destino (ou o que o cenário de destino fixa).

`options.replace` substitui a entrada do histórico em vez de criar outra. O
recorte de handoff atual é sempre reaplicado.

"Mesma tela" é a mesma rota (`/orders/1` e `/orders/2` são a mesma tela) ou,
sem rota, o mesmo caminho. Ver
[0015](../../docs/decisions/0015-query-da-tela-e-da-tela.md).

## A URL é o estado

Todo controle é serializado na query string, então a mesma URL sempre produz a
mesma situação. `?scenario=<id>` sozinho já herda persona, fixture e estado de
rede declarados no cenário.

| Parâmetro | Efeito |
| --- | --- |
| `scenario` | Cenário ativo. Define os padrões dos demais. |
| `component` | Referência ativa no catálogo visual do produto. |
| `persona` | Troca o papel e as permissões. Omitido quando é o do cenário ou a persona padrão do produto. |
| `fixture` | Troca a fixture global do cenário ou a fixture local do componente ativo. Omitido quando é a do cenário. |
| `network` | `success`, `loading`, `empty`, `error`, `slow`. |
| `c.<id>` | Valor de um controle da tela ou, com `component`, de um controle do componente aberto. Omitido quando é o padrão (ou o que o cenário fixa). Com `component`, `c.<id>=*` é "todos os valores" do controle. |
| `viewport` | `fit`, `mobile`, `tablet`, `desktop`; `custom` para links antigos. |
| `w` | Largura, quando `viewport=custom`. |
| `rotate=1` | Troca largura e altura do viewport. |
| `zoom` | Zoom da visualização, 25–150. Omitido em 100. |
| `theme`, `locale`, `source` | Variações declaradas pelo produto. `theme` e `locale` valem também com um componente aberto. |
| `appearance` | Tema do chrome, `light` ou `dark`. Omitido: última escolha ou o sistema. |
| `canvas` | `components`, `screens` ou `walkthroughs`: abre o [canvas](#o-canvas) no lugar da visão de um item. Só do chrome: não chega ao quadro. |
| `cam` | Câmera do canvas, `<x>_<y>_<zoom%>`: o ponto do plano no centro da vista e o zoom. Escrita sem criar entrada no histórico. Omitida: a última do navegador, ou tudo enquadrado. |
| `walkthroughId` | O [caminho](#caminhos-proposta) em que a tela aberta é um passo. Só do chrome. |
| `walkthroughStep` | O passo desse caminho, a partir de 1: desempata a mesma tela duas vezes no caminho. Só do chrome. |
| `chrome=0` | Revisão limpa: oculta o chrome do ambiente. |
| `highlight=1` | Destaca os componentes do catálogo na tela. |
| `panel=0` | Oculta o painel direito. |
| `tab=info` | Abre o painel direito em Informações. |
| `handoff=1` | Ativa um recorte explícito de revisão/handoff. |
| `allowScenario` | Cenário permitido; pode ser repetido e autoriza também a rota do cenário. |
| `allowRoute` | Padrão de rota permitido, como `/requests/:id`; pode ser repetido. |
| `allowComponent` | Componente permitido; pode ser repetido. |

### Query da tela

Qualquer parâmetro fora da tabela acima é da tela do produto: aba, passo de um
fluxo, filtro, página. O motor não o lê, só o carrega, e a regra é a mesma dos
`c.*`: **vale enquanto a tela é a mesma.**

| O que acontece | Query da tela |
| --- | --- |
| Mudar persona, rede, viewport, zoom, tema, o painel ou um controle — pelo painel ou por `context.setControl`/`setControls` | Fica (desde a 0.9.3). |
| `context.navigate` ou link comum para a mesma tela | Fica; o que o destino traz manda na mesma chave. |
| `context.navigate` ou link comum para outra tela | Sai; só entra a que o destino traz (desde a 0.10.0). |
| Abrir tela, cenário ou componente pela lateral ou pelos atalhos do chrome | Sai. |
| "Copiar link" | Vai junto. |

A tela pode escrever a própria query de duas formas: por `context.navigate`
(`navigate("/orders?aba=historico", { replace: true })`) ou direto pela History
API, como uma aba que se lembra de onde estava
(`history.replaceState(null, "", "?aba=historico")`). Desde a 0.10.0, o quadro
adota o que a tela escreve pela History API: guarda a query nova, avisa o
chrome — a URL do chrome e o link copiado passam a levá-la — e o próximo
controle a preserva. Só a query da tela é adotada: se a escrita mexer num
parâmetro do motor ou tirar o `ds-frame=1`, o quadro restaura o dele. O quadro
nunca cria entrada no histórico, então `pushState` vira uma entrada no histórico
do chrome. Escrita que troca o caminho continua fora do motor; para isso existe
`context.navigate`.

A tela lê essa query em `window.location.search`. É garantido que a URL do
quadro já está em dia quando a tela renderiza: o motor troca o endereço do
quadro com `replaceState` antes de atualizar o estado.

## Handoff focado por URL

O handoff é uma allowlist transportada junto dos demais controles. Ela filtra
telas, variações, busca e componentes. A raiz abre o primeiro item permitido;
uma tentativa de abrir cenário, rota ou componente fora da lista mostra um
bloqueio claro no quadro, sem montar a tela solicitada. Links internos da UI do
produto carregam o recorte.

```ts
import {
  scenarioUrl,
  type HandoffScope,
} from "@brucesantos/design-space";

const handoff = {
  scenarios: ["requests.approve-blocked", "requests.approve-allowed"],
  routes: ["/help/:topic"],
  components: ["actions.primary-button"],
} satisfies HandoffScope;

const url = scenarioUrl(approveBlocked, {
  origin: "https://review.example.test",
  overrides: { handoff },
});
```

O endereço resultante usa parâmetros repetíveis e legíveis:

```text
?scenario=requests.approve-blocked&persona=approver&fixture=request-without-document&handoff=1&allowScenario=requests.approve-allowed&allowScenario=requests.approve-blocked&allowRoute=%2Fhelp%2F%3Atopic&allowComponent=actions.primary-button
```

As listas são uma união: cenários tornam suas próprias rotas acessíveis, rotas
explícitas cobrem páginas sem cenário e componentes precisam ser listados
separadamente. `applyHandoffScope()` e `parseHandoffScope()` constroem ou leem o
mesmo contrato em URLs próprias.

Este recorte é um bloqueio de foco/UX, **não segurança**. O bundle e o catálogo
continuam no navegador. Preview público que precisa ocultar de fato o restante do
produto exige build separado para o recorte ou autenticação/autorização no
produto que publica o preview.

O indicador de diagnóstico continua deliberadamente geral: avalia o catálogo
inteiro, inclusive fora do handoff.

## API

### Shell

- `DesignSpace` — o ambiente completo: chrome no documento de cima, UI do
  produto no quadro.
- `StageEmpty` — estado vazio neutro, para `notFound` e casos fora do padrão.
- `FRAME_PARAM`, `FRAME_ATTRIBUTE` — o parâmetro do modo quadro e o atributo do
  `<iframe>`.

### Rótulos do chrome

O chrome vem em português por padrão e é traduzível pelo produto, por grupo. O que
não for declarado fica no padrão.

```ts
theme: {
  labels: {
    network: { success: "Success", error: "Error" },
    topbar: { copyLink: "Copy link" },
    pr: EN_US_LABELS.pr,
  },
}
```

- `DEFAULT_LABELS` — o dicionário completo, em português.
- `EN_US_LABELS` — o dicionário completo em inglês dos Estados Unidos.
- `resolveLabels(override)` — mescla por grupo. Útil fora de React.
- `useLabels()` — os rótulos resolvidos, dentro do chrome.
- `Labels`, `LabelsOverride` — os tipos.

Rótulo de **produto** continua vindo do produto: nome de tela, título de cenário,
nome de persona, rótulo de fixture.

Para usar o chrome integralmente em en-US:

```ts
import { EN_US_LABELS } from "@brucesantos/design-space";

const product = {
  // ...
  theme: {
    locales: ["en-US"],
    labels: EN_US_LABELS,
  },
};
```

### Aparência do chrome

Preto e branco, igual em todo produto. O botão de tema alterna claro e escuro sem
tocar na UI do produto; a escolha vai para `?appearance=` e fica lembrada no
navegador. Sem escolha, vale o `prefers-color-scheme` do sistema. Não existe
tema, cor ou logo por produto.

### Registry e validação

- `createRegistry(product)` — índice consultável.
- `screens`, `screen(id)`, `screenForPath(path)`, `screenOf(scenario)` — telas
  (`ScreenNode`) e suas variações. `ScreenNode.href` é o caminho da tela sem
  cenário, com os exemplos de `route.params`.
- `defaultPersona` — a persona padrão do produto, quando registrada; entra em
  `permissionsOf(scenario)` para cenário sem persona.
- `screensFor({ handoff })`, `activeScenarios()`, `search()`,
  `searchScreens()`, `searchComponents()`, `componentsFor(handoff)` — aplicam o
  recorte; a busca não diferencia acento nem caixa (`normalizeSearch`).
- `componentsOfScreen(screen, scenario?)`, `usagesOf(componentId)` — componentes
  de uma tela e telas de um componente, a partir de `route.components` e
  `Scenario.components`.
- `flows(options)`, `flowOf(screen)` — telas agrupadas por fluxo (`FlowNode`).
  `controlsOf(screen)` e `resolveControls(screen, { scenario, requested })` —
  controles da tela e seus valores (padrão → cenário → URL), com os pedidos
  inválidos em `invalid` (`ControlResolution`).
  `resolveComponentControls(componentId, requested?)` faz o mesmo para os
  controles de um componente do catálogo (padrão → URL).
- `validateProduct(product)` / `validateScenario(scenario)` — validação em runtime
  do contrato. Pega fixture, persona, regra ou rota inexistente, rota duplicada,
  id duplicado e componente citado sem registro — o que o TypeScript não
  alcança. `routes` vazio só é erro quando há cenários, então um produto que é
  só catálogo de componentes é válido.

### Catálogo de componentes

O motor fornece navegação, busca e deep link; cada preview continua sendo UI do
produto. Um produto pode ser só catálogo: com `scenarios`, `fixtures` e `routes`
vazios, a aba Telas some e a raiz abre o primeiro componente. As **variações** de
um componente são as `fixtures` dele (os dados) e, desde a 0.15, os `controls`
(as propriedades); `source` diz de onde ele vem no sistema real.

```tsx
// O mesmo componente que as telas importam.
import { PrimaryButton } from "./components/PrimaryButton";

type ButtonData = {
  label: string;
  disabled?: boolean;
};

function PrimaryButtonPreview({
  fixture,
  data,
  viewport,
  themeMode,
  locale,
}: ComponentPreviewProps<ButtonData>) {
  return (
    <button disabled={data?.disabled} data-viewport={viewport.id}>
      {data?.label ?? fixture?.label ?? "Botão"}
    </button>
  );
}

const product: ProductDefinition = {
  // ...
  components: [
    {
      id: "actions.primary-button",
      name: "Botão primário",
      group: "Ações",
      description: "Ação principal da página",
      source: "components/button.ex → button/1",
      // O componente real que as telas usam; é por ele que o destaque acha
      // cada instância na tela. Aceita memo, forwardRef, lazy ou uma lista.
      implementation: PrimaryButton,
      preview: PrimaryButtonPreview,
      defaultFixture: "default",
      fixtures: [
        {
          id: "default",
          label: "Padrão",
          description: "Ação pronta para uso.",
          data: { label: "Continuar" },
        },
        {
          id: "disabled",
          label: "Desabilitado",
          data: () => ({ label: "Continuar", disabled: true }),
        },
        {
          id: "long-content",
          label: "Conteúdo longo",
          data: { label: "Continuar para a próxima etapa do processo" },
        },
      ],
    },
  ],
};
```

Abrir o exemplo produz
`?component=actions.primary-button&fixture=default`; trocar os dados para o
estado desabilitado produz
`?component=actions.primary-button&fixture=disabled`. Se a URL pedir uma fixture
inexistente, o preview usa `defaultFixture` (ou a primeira fixture) e o painel
nomeia o fallback; a URL inválida não é descartada silenciosamente.

`group` é o nome do grupo na aba Componentes. Quando o grupo tem mais de uma
informação — o nome e uma situação, por exemplo —, a segunda vai em
`groupTags`, e não dentro do nome com um separador:

```tsx
{ id: "actions.button", name: "Botão", group: "Ações", groupTags: ["em revisão"], preview: ButtonPreview }
```

Cada texto de `groupTags` aparece numa etiqueta ao lado do nome, no cabeçalho
do grupo e em Informações, e a busca o encontra. As etiquetas fazem parte da
identidade do grupo: mesmo `group` com `groupTags` diferentes são seções
diferentes. O motor não interpreta o texto nem dá cor a ele. Ver a
[decisão 0020](../../docs/decisions/0020-etiquetas-no-grupo-de-componentes.md).

`ComponentPreview`, `ComponentPreviewFixture` e `ComponentPreviewProps` são os
tipos públicos. Um preview 0.3.0 sem props continua compatível:

```tsx
function StatusPreview() {
  return <StatusBadge status="approved" />;
}
```

#### Controles do componente (0.15)

Um componente raramente varia numa lista só: ele tem **propriedades**
— variante, tamanho, estado —, e elas se combinam. `ComponentPreview.controls`
declara uma dimensão por controle, com o mesmo tipo `Control` das telas, e o
preview recebe os valores em `ComponentPreviewProps.controls`
([decisão 0019](../../docs/decisions/0019-controles-por-propriedade-no-catalogo.md)).

```tsx
function ButtonPreview({ data, controls }: ComponentPreviewProps<ButtonData>) {
  return (
    <Button
      variant={controls.variant as ButtonVariant}
      size={controls.size as ButtonSize}
      disabled={controls.state === "disabled"}
    >
      {data?.label ?? "Continuar"}
    </Button>
  );
}

const button: ComponentPreview<ButtonData> = {
  id: "actions.button",
  name: "Botão",
  preview: ButtonPreview,
  controls: [
    {
      id: "variant",
      label: "Variante",
      description: "Peso visual da ação.", // vira dica do select
      options: [
        { value: "primary", label: "Primária" },
        { value: "secondary", label: "Secundária" },
        { value: "danger", label: "Perigo" },
      ],
    },
    {
      id: "size",
      label: "Tamanho",
      default: "md", // sem `default`, vale a primeira opção
      options: [
        { value: "sm", label: "Pequeno" },
        { value: "md", label: "Médio" },
        { value: "lg", label: "Grande" },
      ],
    },
    {
      id: "state",
      label: "Estado",
      options: [
        { value: "enabled", label: "Habilitado" },
        { value: "disabled", label: "Desabilitado" },
      ],
    },
  ],
  // `fixtures` continua opcional e convive com os controles.
};
```

- **No painel Variações**, o cartão do componente tem o select das fixtures
  (quando ele declara fixtures) e, embaixo, um campo por controle. Como em
  todo cartão do painel, **cada campo tem o rótulo visível**: o
  `label` do controle (e "Variações do componente" no das fixtures). As
  propriedades ficam uma embaixo da outra, e opções como "padrão" ou "md" não
  dizem de qual são. O `label` é também o nome do campo para o leitor de tela
  e o filtro, e a `description`, a dica. Componente só com `controls`, sem
  fixtures, tem o cartão do mesmo jeito. Sem fixtures nem controles, o painel
  diz que o componente não declara variações, como antes.
- **Tema e idioma.** Com um componente aberto, o painel abre com o cartão
  **Contexto** só com tema e idioma, quando o produto declara mais de um modo
  em `theme.modes` ou mais de um idioma em `theme.locales`. Persona, rede e
  fonte de dados são da situação de uma tela e não aparecem. A escolha vai para
  `theme=`/`locale=`, chega ao preview em `themeMode`/`locale` (e ao `wrapper`
  do produto em `context.themeMode`/`context.locale`) e segue de um componente
  para o outro.
- **Na URL**, cada controle fora do padrão vai como `c.<id>=<value>`, depois da
  fixture: `?component=actions.button&c.variant=danger&c.size=lg`. O link
  copiado, "Abrir em nova janela" e a recarga reabrem a mesma combinação, e
  trocar um controle atualiza o quadro por mensagem, sem recarregar. Valor que
  não é opção cai no padrão e vira aviso no diagnóstico, assim como um `c.*` que
  o componente não tem.
- **No preview**, `controls` traz o valor de cada controle (id → value) com os
  padrões aplicados, sempre uma das opções declaradas; é `{}` quando o
  componente não declara controles. O preview só lê: quem muda é o painel.
- **Trocar de componente** não leva os `c.*` do anterior. Dois componentes podem ter um controle com o mesmo id; cada um abre
  nos próprios padrões.
- **Informações** lista os controles com o valor atual e o `c.<id>=<value>` que
  o reproduz.
- **Validação:** id de controle único dentro do componente e no formato de
  parâmetro de URL, `label` obrigatório, ao menos uma opção, opção sem valor
  repetido e `default` entre as opções.
- **Em link gerado por código:** `componentUrl(component, { overrides: {
  componentControls: { variant: "danger" } } })`.

##### A matriz: "todos os valores" em cada controle

Não existe um modo separado. Todo select de controle de componente tem, além
das opções declaradas, uma primeira opção "Todos os valores"
(`labels.panel.matrixAny`); num toggle, é o estado do meio. O que o preview
mostra sai só dos campos:

- todo controle em "todos os valores": a **matriz completa**;
- um ou mais com valor escolhido: a matriz **filtrada** por eles;
- todos com valor escolhido: **uma combinação**.

No cabeçalho da seção do componente, ao lado do nome dele, fica o botão **Ver
matriz completa** (`labels.panel.matrix`). Ele põe todos os
controles em "todos os valores", e fica desabilitado quando já estão. Não é um
alternador: para sair da matriz, escolhe-se um valor nos campos. Um grupo de
controles pode ficar fora do botão — ver "Grupos de controles", abaixo.

O motor não desenha a grade — isso é aparência, e é do preview. Ele entrega:

```ts
interface ComponentPreviewProps<TData> {
  // ...
  /** Sempre completo e sempre uma opção declarada. O controle em "todos os valores" vem com o padrão dele. */
  controls: Record<string, string>;
  /** Ids dos controles em "todos os valores", na ordem declarada. `[]` = uma combinação só. */
  freeControls: string[];
}
```

`freeControls` é a única fonte para saber se um controle está fixado ou solto;
o valor em `controls` de um controle solto é só um preenchimento. O preview
percorre as opções dos controles em `freeControls` (as que ele mesmo declarou)
e mantém os demais no valor de `controls`:

```tsx
function ButtonPreview({ controls, freeControls }: ComponentPreviewProps) {
  if (freeControls.length === 0) return <Button variant={controls.variant} size={controls.size} />;
  const free = buttonControls.filter((control) => freeControls.includes(control.id));
  return combinations(free).map((values) => (
    <Button key={JSON.stringify(values)} {...controls} {...values} />
  ));
}
```

`controls` continua completo de propósito: um preview que ainda não lê
`freeControls` segue funcionando e mostra uma combinação válida, em vez de
receber `undefined` — ou o `*` da URL — numa prop do componente.

**Na URL**, "todos os valores" é `c.<id>=*`. A matriz completa de um botão com
variante e tamanho é `?component=actions.button&c.variant=*&c.size=*`; a
filtrada, `&c.variant=danger&c.size=*`. `*` é reservado: opção de controle de
componente não pode ter esse `value` (erro de validação), e numa tela ele não
tem significado. A regra de sempre continua valendo — só vai para a URL o que
difere do valor inicial do controle.

**Como o componente abre.** Sem nada na URL, cada controle abre no padrão dele
(`default`, ou a primeira opção): uma combinação, com o botão habilitado. Para
um controle abrir em "todos os valores", declare `default: "*"` nele; com todos
assim, o componente abre na matriz completa. Nesse caso o valor inicial é `*`,
então é o valor fixado que vai para a URL (`c.variant=primary`).

A fixture não entra na matriz: continua sendo uma por vez.

##### Controle booleano: toggle

Um controle cujas opções têm exatamente os valores `false` e `true`, em qualquer
ordem, aparece como toggle, numa linha só. É automático, e vale também para os
controles de uma tela
([decisão 0024](../../docs/decisions/0024-controle-booleano-e-toggle.md)):

```ts
{
  id: "disabled",
  label: "disabled",
  default: "*", // opcional: abre em "todos os valores", no meio
  options: [
    { value: "false", label: "false" },
    { value: "true", label: "true" },
  ],
}
```

- Ligado é `true`, desligado é `false`. O texto ao lado é o `label` da opção.
- Num componente, "todos os valores" é o estado do meio, com um traço e o texto
  "todos" (`labels.panel.matrixAnyShort`). Dali, o clique leva a `true`. Com um
  valor fixado, clicar no texto volta a "todos". Numa tela não há esse estado.
- Os valores continuam textos: `c.disabled=true` na URL, e
  `controls.disabled === "true"` no preview e na tela.

##### Grupos de controles

Um componente com muitos controles vira uma pilha de campos, e a pilha não diz
quais propriedades mudam juntas nem quais controles não são propriedade
nenhuma. Um item de `controls` pode ser um **grupo**
(`ComponentControlGroup`), que dá um título a um bloco
([decisão 0021](../../docs/decisions/0021-grupos-de-controles-no-componente.md)):

```ts
const button: ComponentPreview<ButtonData> = {
  id: "actions.button",
  name: "Botão",
  preview: ButtonPreview,
  controls: [
    // Dois grupos de propriedades que mudam juntas.
    { id: "look", title: "Aparência", controls: [variant, style, state] },
    { id: "shape", title: "Tamanho e forma", note: "Mudam juntos.", controls: [size, shape] },
    // Fora de grupo: fica na seção do componente, como sempre.
    width,
    // Não é propriedade do botão, é de como vê-lo: fora da matriz completa.
    { id: "view", title: "Visualização", matrix: false, controls: [surface, moment] },
  ],
};
```

- **No painel**, cada grupo é uma seção própria, com o `title` (a `note` é a
  dica dele) e um campo por controle, cada um com o rótulo. As seções dos
  grupos vêm depois da seção do componente, na ordem declarada. Controle fora
  de grupo continua na seção do componente, com as fixtures. Com todos os
  controles em grupos e sem fixture, a seção do componente é só o cabeçalho: o
  nome e o botão.
- **O grupo só organiza o painel.** O id do controle continua único no
  componente inteiro, o parâmetro de URL continua `c.<id>` do controle (o id do
  grupo não vai para a URL), e o preview recebe `controls` e `freeControls`
  planos, na ordem declarada, sem saber de grupo. Um preview que já existe não
  muda uma linha.
- **`matrix: false`** deixa o grupo fora do **Ver matriz completa**: o botão
  não põe esses controles em "todos os valores" — eles ficam no valor em que
  estão — e fica desabilitado quando todos os *outros* já estão, sem olhar para
  esses. Cada campo continua oferecendo "todos os valores" para quem escolher
  à mão. Componente sem nenhum controle na matriz não tem o botão.
- **Validação:** `id` e `title` do grupo obrigatórios, `id` de grupo único no
  componente, `matrix` booleano, e nada de grupo dentro de grupo. Grupo sem
  controle é aviso, e o painel não o desenha.
- Sem grupo e sem `matrix: false`, nada muda: `controls: Control[]` continua
  válido.

O que é propriedade do componente vai em `controls`; o que é conteúdo — rótulo
longo, lista vazia, dado em erro — continua em `fixtures`. O motor desenha toda
combinação que os controles permitem: se uma combinação não existe no
componente real, o preview é quem decide o que mostrar nela.

### Quatro tipos de estado

- **Fixture de cenário:** vive em `ProductDefinition.fixtures` e materializa uma
  situação completa, com persona, permissões, regras e intenção.
- **Fixture de componente:** vive em `ComponentPreview.fixtures`, tem escopo
  somente naquele componente e representa dados como padrão, preenchido, vazio,
  carregando, erro ou conteúdo longo. Não recebe nem simula `ScenarioContext`.
- **Controle de componente:** vive em `ComponentPreview.controls`, solto ou
  dentro de um grupo, tem escopo somente naquele componente e representa uma
  propriedade dele — variante, tamanho, estado. Combina com os outros controles
  e com a fixture.
- **Estado interativo local:** modal aberto, checkbox marcado, hover ou foco
  continuam no próprio preview, quando não vale a pena endereçá-los por link.

### Deploy e deep links

O motor não conhece provedor de hospedagem, e um Design Space que roda só local é
caso suportado: sem contexto, o ambiente é `development` e o cabeçalho da revisão
omite branch e commit.

- `getDeployContext(overrides)` — monta branch, commit, ambiente e origem absoluta
  a partir do que o produto informou em `ProductDefinition.deploy`. Não lê
  ambiente: o motor é biblioteca compilada e não alcança o build de quem o
  consome.
- `scenarioUrl(scenario, options)` — URL absoluta reproduzível.
- `componentUrl(component, options)` — URL absoluta do componente com sua fixture;
  `overrides.componentControls` acrescenta os `c.<id>` (`"*"` para "todos os
  valores").
- `commitUrl(scenario, { template })` — URL imutável do cenário num commit. O
  template é do produto, com `{commit}` ou `{shortCommit}`.

### Dados

- `fixtureAdapter` — o padrão. Materializa os cinco estados de rede.
- `createHttpAdapter(options)` — adapter REST/GraphQL com fallback para fixture.
- `useScenarioData(...)` — resolução do cenário ativo pelo adapter selecionado.

### Testes

`@brucesantos/design-space/testing` — entrypoint separado, fora do bundle do
preview.

- `pathFor(scenario, overrides)` — caminho relativo para `page.goto`, deixando o
  `baseURL` do Playwright decidir entre preview e dev server.
- `testOrigin(fallback)` — lê `PREVIEW_URL` quando existe um ambiente publicado
  para testar; sem ela, o Playwright roda contra o dev server local.
- `assertValidProduct(product)` — falha o teste quando o contrato tem erro.
- `FRAME_SELECTOR` — o seletor do quadro. A UI do produto está num iframe:

```ts
await page.goto(pathFor(scenario));
const app = page.frameLocator(FRAME_SELECTOR);
await expect(app.getByRole("heading", { name: "Fila" })).toBeVisible();
await expect(page).toHaveURL(/scenario=/); // o chrome fica em `page`
```

## Atalhos

| Atalho | Efeito |
| --- | --- |
| `Command/Ctrl` + `K` | Foco na busca da lateral |
| `Shift` + `C` | Revisão limpa: esconde e mostra o chrome |
| `Command/Ctrl` + `F` | Foco no filtro do painel direito |

Os três funcionam também com o foco dentro do quadro; `Shift` + `C`, fora de
campos de texto. Os gestos e atalhos do canvas estão em [O canvas](#o-canvas).

## Créditos

Os ícones do chrome seguem o traço do [Lucide](https://lucide.dev/),
disponibilizado sob licença MIT. Obrigado às pessoas mantenedoras e
contribuidoras do projeto. Os SVGs são incorporados ao motor, portanto não existe
dependência de runtime do Lucide.

## Fronteira

O motor **não** contém e não deve conter: componente visual, token, tipografia,
cor, ícone, persona de domínio, fixture, regra de negócio ou conteúdo de cliente.
Isso é exclusivo de cada produto — e é o que permite que dois produtos sobre o
mesmo motor continuem parecendo produtos distintos. O chrome em preto e branco é
ferramenta, não identidade: a identidade do cliente fica inteira dentro do
quadro.

Três coisas que também não pertencem ao motor, cada uma travada por teste:
provedor de hospedagem, texto visível fixo em componente do chrome e nome de
cliente em exemplo.

## Licença

MIT.
