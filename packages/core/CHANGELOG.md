# Changelog

Versionamento semântico. **Patch** para correção sem mudança de contrato,
**minor** para funcionalidade compatível, **major** para mudança incompatível.

Mudança estrutural — pasta obrigatória nova, schema de cenário alterado — exige
comando explícito e revisável, nunca merge silencioso.

## 0.17.1 (2026-12-24) — escolha feita antes de o quadro carregar

**Patch.** Nenhum campo, tipo, export ou parâmetro de URL novo.

### Corrigido

- **Escolha feita no painel antes de o quadro terminar de carregar não se perde
  mais.** Ao montar, o quadro anunciava ao chrome uma navegação que ninguém fez,
  com o endereço com que ele tinha carregado; se algo tivesse sido escolhido
  enquanto isso, o chrome voltava atrás na URL e no painel, e o quadro continuava
  mostrando a escolha. O quadro agora só anuncia o que a tela escreveu de fato.
  O defeito vem da 0.10.0 e valia também para os quadros do canvas.
- Tela que grava a própria query ao abrir — uma aba, um filtro — também não
  desfaz a escolha: o chrome adota a query da tela e mantém os parâmetros do
  motor que já tinha.

### Migração

Nenhuma. Teste de produto que esperava o quadro carregar antes de mexer no
painel, só para contornar isto, não precisa mais esperar.

## 0.17.0 (2026-12-23) — controle booleano é toggle

**Minor.** Nenhum campo, tipo ou export novo, e nada muda na URL, em
`ControlsState` nem no que o preview recebe.

### Alterado

- **Controle com os valores `false` e `true` é toggle no painel Variações**, de
  componente ou de tela, sem nada para configurar
  ([decisão 0024](../../docs/decisions/0024-controle-booleano-e-toggle.md)). A
  regra olha só os `value` das opções, em qualquer ordem; todo outro controle
  continua select. Revê o "só selects" da 0.9.2.
  - Uma linha: o rótulo, o valor em texto (o `label` da opção) e o toggle.
  - Num componente, "todos os valores" é o estado do meio, com um traço. Dali o
    clique leva a `true`; o texto do valor, quando há um fixado, é o botão que
    volta a "todos". Numa tela o toggle tem só dois estados.
  - `role="checkbox"`, com `aria-checked="mixed"` no meio, e o `label` do
    controle como nome.
- O filtro do painel acha um toggle também pelos valores que não estão à vista,
  como já fazia com as opções de um select.

### Adicionado

- Rótulos `panel.matrixAnyShort` ("todos") e `panel.matrixRelease` (o nome do
  texto que volta a "todos"), com padrão e sobrescrevíveis por `theme.labels`.
  Só quem monta um objeto `Labels` inteiro precisa incluí-los.

### Migração

Nenhuma no produto. Um teste que procure o campo de um controle desses como
`combobox` (ou `select`) precisa procurar `checkbox`.

## 0.16.0 (2026-12-21) — chrome revisto, destaque, etiquetas, grupos de controles, canvas e caminhos

**Minor.** Nada incompatível: nenhum campo, rótulo existente ou parâmetro de
URL muda de sentido, e produto que não declara nada novo continua igual. O
chrome continua preto e branco, claro e escuro. O que é novo para o produto:

- um campo opcional, `ComponentPreview.groupTags`;
- `ComponentPreview.controls` aceita também grupos de controles
  (`ComponentControlGroup`, tipo novo exportado). Quem só declara `controls`
  não muda; código de produto que **lê** `component.controls` como `Control[]`
  precisa distinguir o grupo para compilar;
- rótulos novos, todos com padrão e sobrescrevíveis por `theme.labels`:
  `topbar.copyFailed`, `topbar.highlightOutside`, `topbar.highlightNone`,
  `sidebar.searchClear`, `panel.searchClear`, `shell.frameSize` e
  `highlight.noProps`, e o grupo `board` inteiro (o canvas). Só quem monta um
  objeto `Labels` inteiro, em vez de `LabelsOverride`, precisa incluí-los;
- dois parâmetros de URL, só do chrome: `canvas` e `cam`. `ControlsState`
  ganha os campos opcionais `canvas` e `camera`;
- caminhos (protótipo, proposta 0023): o campo opcional
  `ProductDefinition.walkthroughs`, os tipos `WalkthroughDefinition` e `WalkthroughStep` (ainda não
  exportados), o valor `walkthroughs` em `canvas` e em `BoardKind`, os parâmetros do
  chrome `walkthroughId` e `walkthroughStep` (`ControlsState.walkthrough` e `walkthroughStep`), e os
  rótulos `sidebar.walkthroughsTab`, `sidebar.tabTagged` e o grupo `walkthroughs`;
- classes do chrome que deixaram de existir — `ds-vcards__action`,
  `ds-vcard__field--labeled` e `ds-visually-hidden` — e o token `--ds-hover`.
  Não são contrato, mas um teste de produto que as procure precisa mudar.

O resto é comportamento e aparência do chrome, e mensagens internas novas no
protocolo do quadro (`highlight`; `size`, `zoom` e `exit`, só de um quadro que
está num canvas).

### Adicionado

- **Canvas: uma segunda visão do centro.** A barra superior ganha a troca
  entre "Um item por vez" (o padrão, como sempre foi) e "Canvas": um plano com
  zoom e pan onde cada componente — ou cada tela, conforme a aba da navegação —
  é um quadro com a UI viva do produto, num `<iframe>` próprio no mesmo
  endereço da visão de um item. Componentes ficam do tamanho do conteúdo,
  agrupados pelo `group`; telas, do tamanho do viewport escolhido, uma linha
  por fluxo. Nenhum campo novo no contrato: produto existente não muda uma
  linha, e nenhum preview precisa declarar tamanho.

  - **Câmera.** Rolar move a vista nos dois eixos; espaço + arrastar e o botão
    do meio também. Pinça e Cmd/Ctrl + rolar dão zoom no ponto do cursor, de
    2% a 800%, e o navegador não dá zoom na página. `+`/`-`, `Shift+0` (100%),
    `Shift+1` (enquadrar tudo) e `Shift+2` (enquadrar a seleção), também por
    botões na barra do canvas. A câmera vai para a URL (`cam`) sem criar
    entrada no histórico, e o navegador lembra a última.
  - **Seleção.** Clicar num quadro abre o item — URL, lista e painel
    acompanham —, e clicar na lista leva a câmera ao quadro. `Shift` + clique,
    laço, `Cmd/Ctrl+A`, `N`/`Shift+N` e `Esc`; `Esc` no meio de um arrasto ou
    do laço desfaz o gesto. Contorno e nome com espessura e tamanho constantes
    na tela. Canvas sem nada aberto é um estado válido: a raiz não redireciona,
    nem quando o produto tem uma tela em `/`. Trocar de visão entra no
    histórico do navegador; selecionar dentro do canvas, não.
  - **Variações.** O painel continua igual e vale para o quadro aberto; os
    outros ficam no estado inicial. A matriz faz o quadro do componente
    crescer, e os vizinhos andam.
  - **Organizar.** Arrastar um quadro ou vários (`Shift` prende a um eixo;
    setas movem 1 px, 10 com `Shift`). A posição fica no navegador, por
    produto; "Voltar ao arranjo automático" apaga.
  - **Entrar no quadro.** Fora de uso o quadro é inerte: não recebe ponteiro,
    foco nem leitor de tela. Duplo clique ou `Enter` entra, e a UI do produto
    responde; `Esc` — mesmo com o foco dentro do quadro, a menos que a UI do
    produto já o tenha usado, para fechar um diálogo dela — ou um clique fora,
    ou o foco indo para a lateral, sai. A medida que o componente manda
    enquanto está em uso vale quando ele sai. Um componente em uso abre até o viewport. Numa tela em uso, navegar
    pela UI do produto leva a seleção e a câmera ao quadro da outra tela, e
    voltar e avançar do navegador desfazem.
  - **Catálogo grande.** Só são montados os quadros perto da vista e legíveis
    no zoom atual, até 64 por vez e 4 carregando ao mesmo tempo; o tamanho
    medido é lembrado. Com 55 componentes, tudo montado em ~1,2 s e 60 fps em
    pan e zoom; com 201, nunca mais de 64 documentos vivos.
  - **Acesso.** Tudo o que o ponteiro faz tem teclado; entrar, sair e o
    tamanho da seleção são anunciados; `prefers-reduced-motion` tira a
    animação da câmera; a lista de gestos abre por um botão.

  Sem dependência nova. Ficaram de fora, e registrados: guias e encaixe, ferramenta de mão fixa, toque e
  arranjo num arquivo versionado. Não verificado: pinça física de trackpad,
  Safari e leitor de tela. Ver a
  [0022](../../docs/decisions/0022-canvas-no-centro.md), que ainda é proposta:
  traz a tabela de gestos estudados, as alternativas ao `<iframe>` por quadro,
  os números e o que pede decisão de quem mantém o motor.

- **Caminhos (protótipo).** Um caminho é a passagem de alguém pelas
  telas, na ordem: `ProductDefinition.walkthroughs`, cada passo um endereço — rota,
  parâmetros da rota, cenário e controles — e `via`, o rótulo da seta que
  chega a ele. A lateral ganha a terceira aba, **Caminhos**, com a etiqueta
  "beta" e os passos de cada caminho; clicar num passo abre a tela nele. O canvas ganha
  `canvas=walkthroughs`: um caminho por linha, um quadro por passo, setas com o rótulo
  no meio, de traço e texto constantes na tela; navegar dentro de um passo em
  uso leva ao passo seguinte que é aquela tela.

  **Novo caminho** abre o editor de um rascunho, gravando: cada tela aberta
  depois dele — pela lista, pelo canvas ou dentro da UI do produto — vira um
  passo, até pausar. No editor também se dá nome, escreve o que leva a cada
  passo, reordena, tira e põe telas; "Concluir" volta à lista. O rascunho fica
  no navegador, por produto; as ações de um caminho ficam num menu "⋯" com texto
  (editar, copiar código, duplicar, apagar com "Desfazer"), e **Copiar
  código** escreve a declaração para colar em `walkthroughs`.
  Validação nova: caminho sem id, id repetido, sem título, passo com rota ou
  cenário que não existe, ou cenário de outra tela (erros); caminho sem passos
  (aviso). O template declara dois caminhos. Ver a
  [0023](../../docs/decisions/0023-caminhos.md), que ainda é
  proposta: o critério dos dois produtos não está cumprido. O protótipo se
  chamava "fluxos desenhados" (`flows`, `FlowDefinition`, `FlowStep`,
  `canvas=flows`, `flowId`); o nome mudou antes de qualquer publicação porque
  colidia com o fluxo de `route.group` (`FlowNode`, `registry.flows()`), que
  fica como está.

- **Grupos de controles num componente do catálogo.** Um item de
  `ComponentPreview.controls` pode ser um grupo — `{ id, title, controls,
  note?, matrix? }` —, para o componente com muitos controles separar no painel
  as propriedades que mudam juntas e o que não é propriedade dele. Cada grupo é
  uma seção própria no painel Variações, com o título (a nota é a dica dele) e
  um select por controle, depois da seção do componente e na ordem declarada;
  controle fora de grupo continua na seção do componente, como antes. O grupo
  só organiza o painel: o id do controle continua único no componente, a URL
  continua `c.<id>`, e o preview recebe `controls` e `freeControls` planos, sem
  saber de grupo.

  **`matrix: false`** no grupo o deixa fora do "Ver matriz completa": o botão
  não põe esses controles em "todos os valores" (ficam no valor em que estão)
  e fica desabilitado quando todos os outros já estão, sem olhar para esses.
  Serve para o que não é propriedade do componente, e sim de como vê-lo; sem
  isso o botão abria sempre a vista mais larga. O select continua oferecendo
  "todos os valores" para quem escolher à mão, e componente sem nenhum controle
  na matriz não tem o botão.

  Validação nova: `id` e `title` do grupo, `id` de grupo único no componente,
  `matrix` booleano, grupo dentro de grupo e item com `options` e `controls` ao
  mesmo tempo (erros); grupo sem controle (aviso, e ele não é desenhado). Sem
  grupo e sem `matrix: false`, nada muda — painel, URL e props do preview. Ver
  a [0021](../../docs/decisions/0021-grupos-de-controles-no-componente.md),
  que ainda é proposta e emenda a 0019 no que o botão solta.

- **Propriedades do componente destacado.** Com "Destacar componentes" ligado,
  o ponteiro sobre um contorno abre uma dica com as propriedades com que aquela
  instância foi renderizada: nome e valor do que é texto, número ou booleano,
  na ordem em que foram passados. Conteúdo (`children`), função, elemento e
  objeto ficam de fora, e valor padrão aplicado dentro do componente não
  aparece — só o que a tela escreveu. Em contornos aninhados vale o mais de
  dentro sob o ponteiro; componentes no mesmo nó entram os dois, cada um com as
  suas. A marcação manual `data-ds-component` não tem instância e fica sem
  dica. A camada continua sem receber ponteiro: a UI do produto segue clicável.
  Rótulo novo, sobrescrevível: `highlight.noProps`.

- **O botão de destaque avisa quando não há nada para ver.** Com o destaque
  ligado, o quadro conta os contornos e quantos deles não têm nenhum pedaço
  dentro da janela dele — o fim de uma tabela que rola, o pé de uma tela longa.
  O botão "Destacar componentes" mostra no canto o número dos que ficaram fora
  da vista, com a dica "Destacar componentes: 5 fora da área visível", e `0`
  quando nenhum componente foi achado, com a dica "Destacar componentes:
  nenhum encontrado". Antes, nos dois casos, ligar o destaque não mostrava
  nada. A contagem vai por uma mensagem nova do protocolo do quadro
  (`highlight`) e some quando há componente à vista e ao desligar. Componente
  cortado por uma área de rolagem interna, mas dentro da janela do quadro,
  conta como visível. Rótulos novos, sobrescrevíveis: `topbar.highlightOutside`
  e `topbar.highlightNone`.

- **`ComponentPreview.groupTags`** (`string[]`, opcional): etiquetas do grupo.
  Cada texto aparece numa etiqueta sem cor ao lado do nome do grupo, no
  cabeçalho da aba Componentes e em Informações, e a busca o encontra. Serve
  para o grupo que tem mais de uma informação — o nome e uma situação —, que
  antes ia inteira para dentro de `group` com um separador. As etiquetas fazem
  parte da identidade do grupo: mesmo `group` com `groupTags` diferentes são
  seções diferentes. O motor não interpreta o texto. Valor que não é lista de
  textos não vazios é erro de validação. Produto que não declara o campo não
  muda. Ver a
  [0020](../../docs/decisions/0020-etiquetas-no-grupo-de-componentes.md), que
  ainda é proposta.

- **Na busca da navegação, Enter abre o primeiro resultado**: o da aba aberta
  e, se ela não tem nenhum, o da outra, trocando de aba. Com o foco no campo, o
  item que Enter abre fica marcado na lista.

- **As dimensões do quadro ficam escritas acima dele** quando o viewport tem
  tamanho fixo (Celular, Tablet, Desktop e o personalizado por URL): largura e
  altura que o produto enxerga, já trocadas quando o quadro está girado. Em
  "Ajustar" e na revisão limpa não aparece. O texto vem de
  `labels.shell.frameSize`.

- **Dica própria nos botões só com ícone**, no lugar da dica do navegador
  (`title`), que demorava cerca de um segundo e tinha o desenho do sistema. Uma
  dica só para o chrome inteiro, invertida, junto do botão: espera 400ms sob o
  ponteiro; com uma já à vista ou recém-fechada, a do vizinho aparece na hora;
  com o foco do teclado, na hora. Clicar fecha, e se o clique mudou o texto do
  botão — "Copiar link" vira "Link copiado" — o texto novo aparece. Esc e a
  roda do mouse fecham; no toque não há dica. O texto é o mesmo do nome
  acessível, então a dica é só visual. Vale para os botões da barra, a aba
  fechada, a seta para o catálogo, o botão de limpar e o de voltar da revisão
  limpa. As dicas descritivas — nota de um grupo, `description` de um controle,
  nome inteiro de um grupo cortado — continuam no `title`; a nota do grupo
  passa do cabeçalho da seção para o título dela.

- **O chrome se ajusta à janela estreita.** As laterais mantinham a largura
  escolhida e o centro ficava com o que sobrava: em meia tela o quadro era
  esmagado, e a barra passava por cima do nome do produto. Agora o centro
  nunca fica com menos de 424px (o preset de celular com o respiro em volta):
  - sem caber, as laterais encolhem até o mínimo de cada uma, a direita
    primeiro, sem mexer na largura lembrada;
  - nem no mínimo, o painel sai do fluxo e abre por cima do centro, por um
    botão novo no fim da barra; mais estreita ainda, a navegação também, por
    um botão antes do nome do produto. Uma por vez, com um véu sobre o centro.
    Fecham com Esc, com um clique no véu, pelo botão e, na navegação, ao
    escolher um item; o foco entra na lateral pela busca e volta para o botão.
    ⌘K e ⌘F abrem a lateral fechada. O que estava digitado e recolhido nela
    se mantém;
  - abaixo de 840px de janela, a barra passa a duas linhas: produto e
    ferramentas na primeira, os controles de visualização na segunda.

  Os botões usam os nomes das regiões que já existiam
  (`labels.sidebar.region` e `labels.panel.region`); não há rótulo novo. Com
  espaço, nada muda.

### Alterado

- **No painel Informações, o rótulo do agrupamento da tela passa de "Fluxo"
  para "Grupo"** ("Flow" para "Group"), o nome do campo `route.group`. A chave
  continua `info.flow`; só o texto padrão muda. Assim "fluxo" não aparece na
  tela com dois sentidos ao lado da aba Caminhos.
- **O cinza de seleção fica mais claro.** Item aberto, aba aberta e botão
  ligado usavam o mesmo tom das bordas, a cor do texto a 10%, que em área cheia
  pesava demais. Passam a usar `--ds-selected`, a 6% no tema claro e 9% no
  escuro. O realce sob o ponteiro desce de 5% para 4% no claro, para continuar
  um degrau abaixo da seleção. Bordas, halo de foco e trechos de código
  continuam em `--ds-tint`.
- **Campo deixa de ser preenchido com o tom de seleção.** A busca da navegação,
  o filtro do painel e os selects das Variações usavam o mesmo cinza da aba e do
  item selecionados, e se liam como selecionados ou desabilitados. Agora campo é
  fundo do chrome com borda no tom; o tom cheio fica só para o que está
  selecionado. Há trava em `src/shell/boundary.test.ts`.
- **O select usa o chevron do chrome** no lugar da seta do navegador, que mudava
  de desenho entre sistemas. O select continua nativo: teclado, leitor de tela e
  a lista de opções são os do navegador.
- **Foco de campo visível.** Busca, filtro e select só escureciam a borda. Com
  foco, a borda vira a cor do texto e ganha um halo no tom. Botões, abas e itens
  seguem com o anel que já tinham.
- **Nada mais em maiúscula forçada.** Abas, títulos de grupo da navegação e
  títulos de cartão e de seção do painel usavam a mesma maiúscula espaçada: três
  níveis com a mesma voz, e os títulos ainda a 60% de um cinza, quase sem
  contraste. As abas passam a caixa normal. O título de seção passa a caixa
  normal, pequeno, pesado e na cor do texto; quem o separa do rótulo de campo é
  o peso e a cor. Nenhum texto muda, só a caixa. Há trava em
  `src/shell/boundary.test.ts`.
- **O cabeçalho de grupo da navegação é um acordeão de linha inteira.** Fluxos
  de telas e grupos de componentes: a linha toda é o botão, com a altura, o raio
  e o realce de um item; o nome fica numa linha só (corta com reticências e
  aparece inteiro na dica) e a contagem vai para o fim, numa etiqueta. O
  cabeçalho **fica preso no topo da lista** enquanto o grupo rola, para recolher
  um grupo longo sem voltar ao começo dele. Recolher e expandir funcionam como
  antes, e o nome acessível do botão é o mesmo.
- **Barra de rolagem própria nas áreas roláveis do chrome** (navegação, painel,
  área do quadro e diagnóstico): estreita, sem trilho, uma cápsula no tom que
  escurece com o ponteiro sobre a área e ao ser arrastada. A rolagem de dentro
  do quadro é do documento do produto e não muda: produto que quer a barra da
  janela do quadro no mesmo desenho a estiliza no próprio CSS global, com
  `scrollbar-width` e `scrollbar-color` em `html`. O chrome não herda essa cor
  (`.ds-root` volta `scrollbar-color` para `auto`).
- **Linha-guia no lugar do traço de cada item.** Os itens de um grupo ficam
  recuados, à direita de uma linha vertical que desce da seta do cabeçalho; o
  realce do item começa depois dela, e o trecho ao lado do item aberto fica na
  cor do texto. Lista sem cabeçalho de grupo — telas sem fluxo, atalhos do
  painel — não tem linha nem traço, e o texto alinha com o título do cartão.
- **Linha de lista com 32px.** Item e cabeçalho de grupo ficam mais baixos que
  um controle; botões, campos, abas e a busca continuam com 36px. A variável
  `--ds-row-h` deixa de acompanhar `--ds-control-h`.
- **Microinterações no chrome.** Todo movimento mora num bloco só de
  `shell.css`, que só vale com `prefers-reduced-motion: no-preference`; sem
  ele, cada estado troca na hora. Só se anima cor, opacidade, filtro e
  `transform`, nunca por mais de 200ms, sem laço e sem quadros-chave:
  - realce, foco e estado desabilitado em transição de 120ms (botões, abas,
    itens, campos, links e cabeçalhos de grupo);
  - tudo que é clicável cede um pouco ao ser pressionado;
  - ao abrir uma aba, o rótulo dela chega do lado do ícone; ao trocar a aba do
    painel, o conteúdo novo sobe um pouco ao chegar;
  - ao abrir um grupo, os itens descem do cabeçalho; o trecho da linha-guia
    cresce ao lado do item aberto. Durante a busca, em que a lista muda a cada
    tecla, nada se move;
  - o ícone que troca num botão (copiar vira confirmado, tema claro e escuro)
    cresce no lugar do antigo, só depois de um clique;
  - com o foco na busca, a lupa acende e o atalho sai; a linha do
    redimensionador aparece aos poucos, e só para o ponteiro que parou nela;
  - o popover de diagnóstico cresce a partir do botão que o abriu;
  - com ponteiro de verdade, a seta do select e a do atalho para o catálogo se
    deslocam sob o ponteiro.
- **As seções do painel Variações perdem a moldura.** O select já é uma caixa,
  e a moldura em volta dava caixa dentro de caixa. Quem separa uma seção da
  outra é o espaço e o título, como nas Informações. Os campos alinham com a
  busca e as abas do painel. As classes `ds-vcard*` continuam as mesmas.
- **"Ver matriz completa" é a ação da seção do componente**: um botão pequeno,
  com ícone, no cabeçalho dela, ao lado do nome, no lugar do botão de largura total no
  topo do painel. Ele só age sobre os controles do componente, que estão nessa
  seção. O rótulo, o comportamento e a URL não mudam. A classe
  `ds-vcards__action` deixa de existir; a nova é `ds-vcard__action`.
- **Abas com ícone, e rótulo só na aberta.** Telas, Componentes, Variações e
  Informações ganham ícone. A aba aberta mostra ícone e rótulo e ocupa a
  largura que sobra; a outra vira um quadrado com o ícone (e a contagem,
  durante a busca), com o rótulo no nome acessível e na dica. Os rótulos e
  `theme.labels` não mudam.
- **O atalho de teclado da busca e do filtro é desenhado como tecla**: uma
  cápsula com borda, no lugar do texto solto.
- **Todo select do painel Variações tem rótulo visível**, em cima dele: os do
  cartão Contexto (persona, estado de rede, tema, idioma e fonte de dados) e os
  dos cartões de grupo das telas, que desde a 0.9.2 escondiam o rótulo. O valor
  sozinho não dizia de que era — "Sucesso", o nome de um modo, ou um grupo com
  dois selects mostrando "Todas" e "Todas as situações". O `label` de cada
  controle já existia e era lido pelo leitor de tela e pelo filtro; nenhum
  produto precisa declarar nada. As classes `ds-vcard__field--labeled` e
  `ds-visually-hidden` deixam de existir: todo campo é `ds-vcard__field`.
- **O token `--ds-hover` sai do chrome.** Nenhuma regra o lia desde que o
  realce sob o ponteiro passou a `--ds-tint-hover`. Há trava nova: toda custom
  property declarada em `shell.css` precisa ser lida por alguma regra.
- **A busca e o filtro ganham o botão de limpar.** Com texto no campo, ele
  ocupa o lugar do atalho desenhado como tecla. Esc continua limpando. Rótulos
  novos: `labels.sidebar.searchClear` e `labels.panel.searchClear`.

### Corrigido

- **A aba fechada volta a ser alcançável por teclado.** Com o rótulo só na aba
  aberta, a outra saiu da ordem de tabulação e nenhuma tecla levava até ela.
  Nas duas barras de abas, as setas esquerda e direita passam de uma aba à
  outra e já a abrem, e Home e End vão às pontas. Cada painel de aba aponta
  para a aba aberta (`aria-labelledby`), e cada aba, para o painel
  (`aria-controls`).
- **O item aberto fica à vista na navegação.** Um link direto para uma tela ou
  um componente longe na lista chegava com a navegação parada no topo. A lista
  rola até o item aberto ao carregar, ao trocar de item e ao limpar a busca, e
  ele para abaixo do cabeçalho de grupo preso no topo.
- **"Copiar link" só confirma o que aconteceu.** O visto aparecia mesmo quando
  o clipboard estava bloqueado e o botão só tinha aberto o prompt com o link;
  onde nem o prompt existe, o clique lançava um erro sem aviso. Agora o visto é
  só de link copiado de fato; com o prompt aberto o botão não muda; e sem
  clipboard nem prompt ele diz que não deu, com o rótulo novo
  `labels.topbar.copyFailed`.
- **Nas Informações, "Comportamento esperado" não encosta mais no valor.** A
  coluna do rótulo passa de 84px para 96px e o rótulo quebra dentro dela — o
  de um controle vem do produto e pode ser mais longo que qualquer coluna.
- **`hidden` vale dentro do chrome sem depender do produto.** O chrome dá
  `display` próprio a quase todo elemento, e isso vence o `hidden` do
  navegador; uma linha do painel escondida pelo filtro só sumia porque o CSS
  global do produto costuma reforçar `hidden`. O chrome passa a garantir isso
  sozinho. Há regra e trava.

## 0.15.0 (2026-12-21)

**Minor.** Um campo opcional em `ComponentPreview`, dois campos em
`ComponentPreviewProps` e o cartão Contexto com um componente aberto. Nenhum
export novo, nenhum parâmetro de URL novo (um valor reservado, `*`, nos `c.<id>`
de componente), e nada muda nas telas.
Produto que não declara `controls` em componente só nota uma diferença: com mais
de um modo de tema ou idioma, o painel do componente ganha os seletores. Ver
[0019](../../docs/decisions/0019-controles-por-propriedade-no-catalogo.md), que
emenda a [0009](../../docs/decisions/0009-fixtures-de-componente-tem-escopo-local.md)
e estende a [0013](../../docs/decisions/0013-fluxos-e-controles-por-componente.md)
ao catálogo.

### Adicionado

- **`ComponentPreview.controls`** (`Control[]`, opcional): uma dimensão de
  variação por controle — variante, tamanho, estado —, com o mesmo tipo `Control`
  que as telas usam em `ControlGroup.controls`. No painel Variações, o cartão do
  componente passa a ter, depois do select das fixtures, um select por controle.
  No cartão do componente **cada select tem o rótulo visível** em cima dele — o
  `label` do controle, e `labels.panel.componentVariations` no das fixtures,
  que antes só o leitor de tela lia. Os selects das telas continuam sem rótulo
  visível. `description` segue como dica. Componente só com
  `controls`, sem fixtures, também tem o cartão; antes caía em "não declara
  variações".
- **`ComponentPreviewProps.controls`** (`Record<string, string>`): o valor de
  cada controle, com os padrões aplicados e sempre uma das opções declaradas;
  `{}` quando o componente não declara controles. **Obrigatório** no tipo: o
  motor é quem monta as props e sempre o entrega. Só quebra typecheck de quem
  monta `ComponentPreviewProps` à mão (um teste que renderiza o preview direto,
  por exemplo): acrescente `controls: {}, freeControls: []`.
- **A matriz de um componente.** Todo select de controle de componente ganha,
  antes das opções declaradas, a opção "Todos os valores". O que o
  preview mostra sai só dos selects: tudo em "todos os valores" é a matriz
  completa, alguns com valor escolhido é a matriz filtrada, todos com valor é
  uma combinação. No topo do painel, acima de tudo, o botão **Ver matriz
  completa** põe todos os controles em "todos os valores" e fica desabilitado
  quando já estão. Não há modo ligado/desligado.
- **`ComponentPreviewProps.freeControls`** (`string[]`): os ids dos controles em
  "todos os valores", na ordem declarada; `[]` quando há uma combinação só. O
  motor não desenha a grade: o preview combina as opções desses controles e
  mantém os demais no valor de `controls`, que continua completo — o controle
  solto vem com o padrão dele —, então um preview que ignora `freeControls`
  segue mostrando uma combinação válida. **Obrigatório** no tipo, como
  `controls`.
- **`c.<id>=*` na URL**: "todos os valores" de um controle de componente. `*` é
  reservado — opção de controle de componente com esse `value` é erro de
  validação — e não tem significado em controle de tela. Vale a regra de
  sempre: só vai para a URL o que difere do valor inicial do controle.
- **`default: "*"` num controle de componente** faz ele abrir em "todos os
  valores"; com todos assim, o componente abre na matriz completa. Sem isso,
  cada controle abre no padrão dele, e o componente, numa combinação.
- **`theme.labels.panel.matrix`** e **`theme.labels.panel.matrixAny`**:
  o texto do botão e o da opção "todos os valores".
- **`c.<id>=<value>` com um componente aberto.** O mesmo parâmetro das telas:
  só o que difere do padrão vai para a URL, depois da fixture
  (`?component=actions.button&c.variant=danger&c.size=lg`). Sobrevive a "Copiar
  link", a "Abrir em nova janela" e à recarga, e trocar um controle atualiza o
  quadro por mensagem, sem recarregar. Valor que não é opção cai no padrão, e
  tanto ele quanto um `c.*` que o componente não tem viram aviso no diagnóstico.
  Trocar de componente não leva os `c.*` do anterior, mesmo quando os dois têm
  um controle com o mesmo id.
- **Tema e idioma com um componente aberto.** Quando o produto declara mais de
  um modo em `theme.modes` ou mais de um idioma em `theme.locales`, o painel
  Variações do componente abre com o cartão **Contexto**, só com esses dois
  seletores. Antes o cartão só existia nas telas, e num componente o tema só
  trocava por `&theme=` na URL. Persona, rede e fonte de dados continuam só nas
  telas.
- **Informações do componente** lista os controles com o valor atual e o
  `c.<id>=<value>` que o reproduz, e o filtro do painel alcança controles e
  opções do componente.
- **`Registry.resolveComponentControls(componentId, requested?)`**: valores dos
  controles de um componente (valor inicial → URL), com os pedidos inválidos em
  `invalid`. Um valor pode ser `"*"`.
- **`ControlsState.componentControls`**: os valores dos controles do componente
  aberto, `"*"` para o que está em "todos os valores"; `applyOverrides` e
  `componentUrl` (via `overrides`) escrevem como `c.*`.
- **Validação** dos controles de componente, a mesma das telas: id único dentro
  do componente e no formato de parâmetro de URL, `label` obrigatório, ao menos
  uma opção, opção sem valor repetido e `default` entre as opções (ou `"*"`).
- **`theme.labels.diagnostics.unknownComponentControl`**: o texto do aviso para
  um `c.*` que o componente aberto não tem.

### Sem mudança

- Componente sem `controls` continua com a mesma URL, o mesmo cartão de
  fixtures e nenhum aviso por `c.*` na URL.
- Telas: `route.controls`, `Scenario.controls`, `context.controls` e
  `context.setControl` não mudam. O cartão Contexto das telas tem os mesmos
  seletores, na mesma ordem.

### Para migrar

Nada é obrigatório. Para trocar uma lista de fixtures que enumera combinações
("primário", "secundário", "tamanho pequeno", "desabilitado"…) por propriedades:

1. Declare em `controls` uma entrada por propriedade do componente, com as
   opções e o `default`.
2. No preview, leia `controls.<id>` e passe ao componente. Para a matriz,
   desenhe as combinações das opções dos controles em `freeControls` quando a
   lista não for vazia; sem isso o botão e a opção "todos os valores" existem e
   o preview segue mostrando uma combinação. Deixe em `fixtures` só
   o que é conteúdo (rótulo longo, lista vazia, dado em erro), ou remova
   `fixtures` se não sobrar nada.
3. Links antigos com `fixture=<id removido>` abrem na fixture padrão, com o
   aviso de fallback que o painel já mostrava.

## 0.14.2 (2026-12-17)

**Patch.** Correção em `daysBetween`; nenhum contrato muda.

### Corrigido

- **`daysBetween` não erra mais um dia ao cruzar uma mudança de horário.** Entre
  duas datas sem horário a conta dividia o tempo decorrido por 24 horas, e onde
  existe horário de verão um dia do ano tem 23 horas: de `2026-03-01` a
  `2026-04-01` saíam 30 dias em vez de 31 num navegador em Lisboa ou Nova York, e
  de `2018-11-04` a `2018-11-05` saía 0 em São Paulo. Agora a diferença entre
  datas sem horário é de calendário, igual em qualquer fuso. Quando alguma das
  duas traz horário, continua valendo o tempo decorrido.

## 0.14.1 (2026-11-18)

**Patch.** Correção na descrição do PR; nenhum contrato muda.

### Corrigido

- **A linha "Preview" do bloco do PR abre a tela do PR.** Antes ela trazia a
  raiz do preview, que abre a primeira tela do produto. Com a base comparada,
  ela agora leva à primeira tela que o PR toca, no primeiro cenário novo ou
  alterado dela (ou no caminho de exemplo, se a tela não tem cenário). Sem
  base, ou quando o PR não toca tela nenhuma, continua na raiz.

## 0.14.0 (2026-10-22)

**Minor.** Um entrypoint e um comando novos; sai o botão "Copiar para o PR".
Nenhum export, campo de cenário ou parâmetro de URL muda. Ver
[0018](../../docs/decisions/0018-descricao-do-pr-gerada-do-registro.md).

### Adicionado

- **`design-space-pr`**: comando do pacote que escreve na descrição do PR os
  critérios de aceite gerados do registro. No CI, num `pull_request`, compara o
  produto do PR com o da base e reescreve só o bloco entre
  `<!-- design-space:pr:start -->` e `<!-- design-space:pr:end -->`: as telas
  que o PR cria ou altera, com link de cada cenário (`--origin`), `intent`,
  pré-condições, ações, comportamento esperado numerado, regras com o enunciado
  e a tabela componente → origem; os cenários que mudaram vêm marcados, e o
  `ticket` do cenário entra como link. Nada no PR se preenche à mão: numa
  descrição em branco, ela é só o bloco. Precisa de `GH_TOKEN` com
  `pull-requests: write`. `--body <arquivo>` confere o resultado sem falar com o
  GitHub.
- **`@brucesantos/design-space/pr`**: as funções puras por trás do comando —
  `buildPrSection`, `mergePrBody`, `diffProducts` e `PR_MARKERS`.
- **`theme.labels.pr`** ganhou os textos do bloco.

### Removido

- O botão **Copiar para o PR** do painel Informações. A descrição gerada
  substitui o caminho manual.

### Obsoleto

- `labels.info.copyForPr`, `copiedForPr` e `copyPrompt`, e `labels.pr.variations`,
  `commit`, `immutableLink`, `controls`, `shortcuts` e `defaultOption` continuam
  aceitos em `theme.labels` e não têm mais efeito. Saem na próxima major.

### Para migrar

1. Acrescente ao workflow do PR, depois de instalar as dependências, o passo
   `pnpm exec design-space-pr --origin "<origem do preview>"` com
   `GH_TOKEN: ${{ github.token }}` e `permissions: pull-requests: write`. Ver
   `packages/template/docs/handoff.md`.
2. Apague o modelo de PR do produto, ou ao menos a seção de comportamento
   esperado, e qualquer script que comente links de cenário no PR.
3. Revise os `expected` escritos com dado da fixture ("Unimed, ANS 999901"):
   quem valida confere o sistema real.

## 0.13.0 (2026-10-15)

**Minor.** Um campo opcional em `ComponentPreview` e um entrypoint novo; nenhum
export, parâmetro ou comportamento existente muda. Ver
[0017](../../docs/decisions/0017-destaque-automatico-pela-arvore-do-react.md),
que emenda a [0016](../../docs/decisions/0016-destaque-de-componentes.md).

### Adicionado

- **Destaque automático.** "Destacar componentes" acha sozinho, pela árvore do
  React, as instâncias dos componentes do catálogo, sem marcação no JSX. O
  casamento é pela referência da função (desembrulhando `memo` e `forwardRef`;
  `lazy` casa pelo original), então vale no build minificado. Contorna o
  primeiro nó de DOM do componente, ou a união dos nós de topo num fragment;
  aninhados aparecem os dois; componentes que caem nos mesmos nós viram um
  contorno com os nomes juntos (`Primário · Botão`).
- **`ComponentPreview.implementation`**: o componente React real que a entrada
  cataloga, ou uma lista deles. A validação acusa erro quando o valor não é
  componente (um nome em texto, por exemplo).
- **`@brucesantos/design-space/devtools-hook`**: entrypoint sem React que
  instala o gancho do React DevTools, ou encadeia no da extensão quando ela está
  aberta. Precisa ser o primeiro import do ponto de entrada.

### Sem mudança

- `data-ds-component` continua valendo, como marcação manual para o que a
  árvore não resolve. No mesmo nó que a árvore achou, junta-se ao contorno
  existente em vez de duplicá-lo.
- Sem o import do gancho, ou com uma árvore que o motor não reconhece, o
  destaque se comporta como na 0.11 — só a marcação manual — e avisa uma vez no
  console.

### Migração

Nenhuma obrigatória. Para o destaque automático:

1. Na primeira linha do ponto de entrada (`src/main.tsx`), antes de qualquer
   import de React: `import "@brucesantos/design-space/devtools-hook";`.
2. Em cada entrada do catálogo, `implementation: <componente real>`.
3. Opcional: remover os `data-ds-component` que o catálogo agora cobre.

## 0.12.0 (2026-10-11)

**Minor.** Botão novo no chrome e um rótulo novo em `Labels`; nenhum export,
parâmetro ou comportamento existente muda.

### Adicionado

- **"Abrir em nova janela" na barra superior**, ao lado da revisão limpa. Abre
  numa aba nova o quadro sozinho (`ds-frame=1`), sem chrome e sem `<iframe>`, no
  endereço que o quadro está mostrando — inclusive depois de a UI do produto
  navegar dentro dele. Os parâmetros só do chrome e o viewport ficam de fora
  (a largura é a da janela nova, em "Ajustar"); cenário, persona, fixture,
  rede, controles, query da tela, tema, idioma e handoff vão junto. É o caminho para ferramenta de captura que lê só o documento de cima,
  como as extensões que levam HTML para o Figma: com `chrome=0` a UI continua
  dentro do `<iframe>`, e a captura vê um bloco só.
- Rótulo `topbar.openFrame` ("Abrir em nova janela" / "Open in new window"),
  sobrescrevível por `theme.labels` como os demais.

### Sem mudança

- `chrome=0` continua escondendo o chrome com a UI dentro do
  `<iframe data-ds-frame>`.

### Migração

- Produto que declara `Labels` inteiro (em vez de override parcial) precisa
  incluir `topbar.openFrame`. Quem usa `theme.labels` parcial ou
  `EN_US_LABELS` não faz nada.

## 0.11.0 (2026-10-09)

**Minor.** Funcionalidade compatível: um parâmetro de URL, um campo opcional em
`ControlsState`, um export e um grupo de rótulos. Nenhum produto precisa mudar
para atualizar. Ver
[0016](../../docs/decisions/0016-destaque-de-componentes.md).

### Adicionado

- **Destacar componentes.** Botão no centro da barra, ao lado da revisão limpa,
  que contorna na UI do produto cada elemento marcado com
  `data-ds-component="<id do catálogo>"`, com o nome do componente no catálogo.
  Serve à avaliação de design: o que fica sem contorno ainda não é componente.
  Id que o catálogo não conhece aparece tracejado, com o rótulo
  `highlight.notInCatalog`. Os contornos são uma camada por cima da UI, no
  `body` do quadro, sem receber ponteiro e sem tocar nos elementos do produto.
- **`?highlight=1`.** O destaque vai para a URL, então um link pode abrir com
  ele ligado. Ligar e desligar chega ao quadro por mensagem, sem recarregar.
- **`COMPONENT_ATTRIBUTE`** (`"data-ds-component"`), exportado ao lado de
  `FRAME_ATTRIBUTE`, para marcar componente e para seletor de teste.
- **Rótulos.** `topbar.highlight` e `highlight.notInCatalog`, sobrescrevíveis por
  `theme.labels`.

### Para aproveitar

Sem marcação, o destaque não contorna nada. Para usar, marque a raiz de cada
componente do catálogo:

```tsx
<span data-ds-component="actions.buttons" className="…">…</span>
```

## 0.10.0 (2026-10-04)

**Minor.** Nenhum tipo, export ou parâmetro novo, mas muda um comportamento
padrão: a query da tela deixa de atravessar para outra tela. Ver
[0015](../../docs/decisions/0015-query-da-tela-e-da-tela.md).

### Corrigido

- **A query que a tela escreve pela History API não some mais ao mudar um
  controle.** A 0.9.3 preservava a query da tela que o motor conhecia, mas a
  tela que guarda estado escrevendo direto em `history.replaceState` (uma aba que
  se lembra de onde estava, como `?main_tab=geral|historico`) ficava invisível
  para o motor e para o chrome: a próxima troca de persona, rede ou controle —
  pelo painel ou por `context.setControl` — reconstruía a URL sem ela, e a tela
  voltava para a primeira aba. Agora o quadro adota a query que a tela escreve
  (`replaceState` ou `pushState` no mesmo caminho), avisa o chrome, e a mudança
  de controle seguinte a preserva. "Copiar link" e recarregar a página também
  passam a levar a aba aberta.

### Alterado

- **A query da tela fica para trás numa navegação para outra tela.** Antes,
  `context.navigate("/outra")` levava a query inteira da tela anterior, e com
  query própria a chave antiga só saía se o destino trouxesse a mesma. Agora,
  como os `c.*`, a query da tela só segue enquanto a tela é a mesma (a mesma
  rota ou, sem rota, o mesmo caminho); em outra tela entra só a que o destino
  traz. O contexto do motor — persona, rede, viewport, tema, idioma, fonte,
  handoff, chrome — segue como antes.
- **O quadro restaura os próprios parâmetros.** Escrita da tela pela History API
  que mude um parâmetro do motor ou tire o `ds-frame=1` é corrigida na hora;
  só a query da tela é adotada. Escrita que troca o caminho continua fora do
  motor.

### Sem mudança

- `persona` e `fixture` explícitas sobrevivem a qualquer mudança de controle.
  Elas só saem da URL quando repetem o que o cenário (ou a persona padrão) já
  dá — a URL é normalizada, e a situação na tela é a mesma.

### Migração

- Produto que guardava parâmetro **global** na query, para atravessar telas,
  precisa levá-lo explicitamente: `navigate("/outra?param=…")`. Nenhum produto
  conhecido faz isso.
- Produto que repunha a aba na URL depois de uma mudança de controle (guardando
  a última aba lida e reescrevendo-a) pode apagar o contorno.
- Produto que mandava vazio o parâmetro da tela anterior (`aba=`) para ele não
  vazar para a próxima tela pode parar.
- A faixa `^0.9.x` não alcança a 0.10.0: atualize a dependência para `^0.10.0`.

## 0.9.3 (2026-09-29)

**Patch.** Correção sem contrato novo: nenhum tipo, export ou parâmetro muda.

### Corrigido

- **Mudar um controle não apaga mais a query da tela.** Trocar persona, rede,
  viewport, zoom, tema ou um controle da tela — pelo painel ou por
  `context.setControl`/`setControls` de dentro do quadro — reconstruía a URL só
  com os parâmetros do motor, e o estado que a tela guardava na query (aba,
  passo, filtro, página) se perdia. Agora todo parâmetro que o motor não lê
  continua na URL, depois dos do motor. Abrir outra tela, cenário ou componente
  continua descartando essa query.

### Sem mudança

- A navegação entre telas ainda leva a query da tela anterior. Fica registrado
  como limitação conhecida na
  [0014](../../docs/decisions/0014-query-da-tela.md), sem mudança até um segundo
  produto precisar.

### Migração

Nenhuma. Produto que contornava a perda chamando
`context.navigate(pathAtual + query, { controls, replace: true })` no lugar de
`context.setControl` pode voltar a usar `setControl`.

## 0.9.2 (2026-09-29)

**Patch.** Só o chrome muda; nenhum contrato, tipo ou export novo. Motivo: o
time achava o painel Variações complexo demais para usar.

### Alterado

- **Painel Variações em cartões.** Contexto primeiro, depois um cartão por
  `ControlGroup` e, no fim, os Atalhos (só quando a tela tem cenários). O título
  do cartão ocupa uma linha; grupo com `component` ganha um botão ícone ↗
  ("Abrir X no catálogo") no lugar do link textual.
- **Só selects.** Todo controle é um `<select>`, com o rótulo oculto
  visualmente (continua acessível e alcançado pelo filtro) e a `description` na
  dica. Acabaram os botões segmentados. `isSegmentedControl` continua exportada
  só por compatibilidade e não é mais usada pelo painel.
- **Sem acordeão, sem contagem, sem nota visível.** Os blocos não recolhem mais,
  o cabeçalho não mostra quantos controles há, e a `note` do grupo fica só no
  `title` do cabeçalho.
- **Variações de componente** viram um cartão com o nome do componente e um
  select das fixtures, no lugar da lista.
- Tela sem controles e sem cenários não mostra mais o item "Padrão" em Atalhos.

## 0.9.1 (2026-09-29)

**Patch/minor compatível.** Três limitações que um produto real encontrou na
0.9.0, mais a persona padrão do produto. Nada muda para quem não usa o que é
novo; `navigate(to)` sem query nem opções se comporta como antes.

### Corrigido

- **`context.navigate` com query própria não perde mais o contexto.** Antes, a
  query do destino substituía a atual inteira, e persona, rede, viewport, tema,
  idioma, fonte de dados e handoff precisavam ser remontados à mão. Agora os
  parâmetros de contexto do motor — tudo que não é `scenario`, `fixture`,
  `component` nem `c.*` — seguem, a menos que o destino traga o mesmo parâmetro.
  Os `c.*` da tela anterior continuam descartados. A persona que vinha do cenário
  deixado para trás vira `persona=` explícito (salvo quando é a persona padrão);
  a rede e a fixture do cenário ficam com ele. Vale também para navegação que
  nasce dentro do quadro e para link comum com query no quadro.
- **`setControl` chamado várias vezes no mesmo ciclo acumula.** Antes, cada
  chamada partia do valor da última renderização, e só a última sobrevivia. Agora
  cada chamada parte do endereço mais recente (atualização funcional), dentro e
  fora do quadro; chamada sem mudança efetiva não toca no histórico nem avisa o
  pai. `DesignSpaceState.setControls` também parte do endereço mais recente.
- **Tela com parâmetro aberta sem cenário** não precisa mais ir para o caminho
  literal (`/x/:id`): ver `RouteDefinition.params` abaixo. Sem `params`, o
  comportamento é o de antes, agora com aviso de validação.

### Adicionado

- **`navigate(to, options?)`** em `ScenarioContext` e `DesignSpaceState`, com
  `NavigateOptions` (tipo exportado): `controls` (id → value) vira `c.*` do
  destino, sem os valores iguais ao padrão da tela de destino (ou ao que o
  cenário de destino fixa); `replace` substitui a entrada do histórico. Passar
  `controls` já faz a navegação ser explícita, como uma query própria.
- **`ScenarioContext.setControls(patch)`** — vários controles numa única
  atualização de URL e uma só mensagem ao pai. **Obrigatório** no tipo: o motor é
  quem monta o contexto e sempre o entrega. Só quebra typecheck de quem monta um
  `ScenarioContext` à mão (um mock de teste, por exemplo): acrescente
  `setControls: () => {}`.
- **`DesignSpaceState.setScreenControls(patch)`** — o mesmo, para quem usa
  `useDesignSpaceState` diretamente.
- **`RouteDefinition.params`** — valores de exemplo dos parâmetros do `path` (e
  de `*`). Usados sempre que o motor abre a tela sem cenário: lateral, variação
  padrão, "Usado em" em Informações (que agora abre também tela sem
  variação) e "Copiar para o PR". `ScreenNode.href` passa a trazer o caminho com
  os exemplos, codificados.
- **`ProductDefinition.defaultPersona`** — persona efetiva de toda tela e todo
  cenário sem persona própria: `context.persona`, `context.permissions` e
  `context.can` refletem ela, também no quadro. O seletor do painel deixa de
  oferecer "—" e mostra o padrão; `persona=` só vai para a URL quando difere do
  padrão efetivo. Persona do cenário e a escolhida no painel continuam vencendo.
  `Registry.defaultPersona`; `permissionsOf` usa a persona padrão para cenário
  sem persona. Sem `defaultPersona`, nada muda.
- **Validação:** rota com `:param` sem exemplo e sem cenário que a cubra
  (aviso); `params` com nome que a rota não tem, vazio, ou que monta caminho de
  outra rota (aviso); `params` que não é objeto (erro); `defaultPersona` que não
  é persona registrada (erro).

## 0.9.0 (2026-09-29)

**Minor (compatível).** Fluxos agrupam telas, e as variações de uma tela passam a
ser controles por componente que se combinam. Tudo é opcional: um produto da 0.8
continua funcionando sem mudar nada. Ver
`docs/decisions/0013-fluxos-e-controles-por-componente.md`.

### Adicionado

- **Tipos:** `ControlOption`, `Control` e `ControlGroup`.
- **`RouteDefinition`:** `group` (o fluxo da tela), `controls` (grupos de
  controles por componente), `expected` (comportamento esperado da tela sem
  cenário ativo) e `components` (ids do catálogo usados pela tela).
- **`Scenario.controls`:** a combinação que o cenário fixa. Abrir o cenário
  aplica esses valores sobre os padrões da tela.
- **`ScenarioContext.controls`** (valor de cada controle, com os padrões
  aplicados) e **`ScenarioContext.setControl(id, value)`**, que funciona dentro
  do quadro: troca o endereço do quadro e avisa o chrome, que adota a URL.
- **URL:** `c.<id>=<value>` para cada controle fora do padrão (ou do que o
  cenário fixa). Valor inválido cai no padrão e aparece como aviso no
  diagnóstico; controle que a tela não tem também. Os `c.*` chegam ao quadro, e
  mudar um controle atualiza o quadro por mensagem, sem recarregar. Ao navegar
  para outra tela, os `c.*` da anterior ficam para trás.
  `ControlsState.screenControls`, `CONTROL_PARAM_PREFIX`; `applyOverrides` (e
  portanto `pathFor`/`scenarioUrl` com `overrides`) aceita `screenControls`.
- **Registry:** `flows()`, `flowOf(screen)`, `controlsOf(screen)`,
  `resolveControls(screen, { scenario, requested })`; `ScreenNode.group` e
  `ScreenNode.controls`. Tipos `FlowNode`, `ControlResolution`,
  `InvalidControl`. `searchScreens` casa também o nome do fluxo.
- **Aba Telas** agrupada por fluxo, com seções recolhíveis e contagem; tela sem
  `group` fica no topo, sem título.
- **Painel Variações** em três partes: **contexto** no topo (persona, rede, e
  tema, idioma e fonte de dados quando declarados), **um bloco por grupo de
  controles** (título, link para o componente do catálogo, `note`, e cada
  controle como botões segmentados ou select) e **atalhos** (os cenários da tela,
  compactos, com a intenção na dica). O filtro alcança grupos, controles e
  opções.
- **Informações:** fluxo, controles com o valor atual, comportamento esperado do
  cenário ativo ou da rota, e componentes de `route.components` mais os do
  cenário.
- **Copiar para o PR por fluxo:** numa tela com `group`, o markdown traz o fluxo
  inteiro — para cada tela, nome, rota, link absoluto (com os controles atuais na
  tela aberta), controles disponíveis, atalhos, comportamento esperado e a tabela
  componente → origem.
- **Validação:** ids de grupo e de controle únicos por tela, id de controle sem
  espaço, opções não vazias e sem duplicata, `default` entre as opções e
  `Scenario.controls` usando controles e valores da tela do cenário (erros);
  `route.components` e `group.component` inexistentes (avisos).
- **Rótulos** novos, em pt-BR e en-US: `panel.context`, `panel.shortcuts`,
  `panel.toggleGroup`, `panel.openComponent`, `info.flow`, `info.controls`,
  `diagnostics.invalidControl`, `diagnostics.unknownControl`, `pr.open`,
  `pr.controls`, `pr.shortcuts`, `pr.defaultOption`.

### Alterado

- **Tela sem cenário respeita o estado de rede.** Antes, sem cenário, `network`
  não tinha efeito; agora `loading`, `slow`, `empty` e `error` chegam à tela
  (`isLoading`, `data: null`, `error`), como com cenário. `useScenarioData`
  aceita `screen` para nomear o erro simulado.
- A lista de cenários do painel virou **Atalhos**, depois dos controles, em uma
  linha cada; a intenção foi para a dica (`title`) do item.
- `parseControls(search, registry, path?)` e `serializeControls(state, registry,
  path?)` aceitam o caminho aberto, para resolver os controles pela tela dele.
  Sem ele, vale a tela do cenário, como antes.
- `componentsOfScreen(screen, scenario?)` inclui `route.components`, e aceita um
  cenário para restringir aos componentes dele; `usagesOf` considera
  `route.components`.

### Guia de uso

1. Dê um `group` às rotas de um mesmo fluxo:
   `{ path: "/orders", screen: OrderList, name: "Lista de pedidos", group: "Pedidos" }`.
2. Declare os controles da tela por componente, em `controls`: um `ControlGroup`
   por componente (`id`, `title`, `component` opcional, `note` opcional) com os
   `Control`s dele (`id`, `label`, `options`, `default` opcional).
3. Na tela, leia `context.controls` e monte os dados sintéticos a partir deles.
   Quando a UI do produto precisa mudar um controle (fechar um modal), chame
   `context.setControl(id, value)`.
4. Troque os cenários que eram só combinações por atalhos: `controls: { … }` no
   cenário. Mantenha cenário para o que tem persona, fixture, regra ou
   comportamento esperado próprios.
5. Mova para `route.expected` e `route.components` o que vale para a tela
   inteira, e rode a validação: ela aponta controle inexistente, valor fora das
   opções e `default` inválido.
6. Nos testes, um link com controles sai de
   `pathFor(scenario, { screenControls: { rows: "none" } })`.

## 0.8.0 (2026-09-28)

**Major (incompatível).** Chrome novo, modelo de organização novo e a UI do
produto dentro de um `<iframe>`. Ver
`docs/decisions/0012-chrome-unico-telas-como-rotas-e-iframe.md`.

> **Primeira publicação depois da 0.6.0.** A 0.7.0 nunca foi publicada no npm:
> quem está em `^0.6.0` recebe as mudanças da 0.7.0 (acima, na seção dela) e as
> desta versão de uma vez. Leia os dois guias de migração, na ordem 0.7 → 0.8.

### Removido

- **Módulos e jornadas:** `Module`, `Flow`, `FlowStep`, `ProductDefinition.modules`,
  `ModuleNode`, `Registry.tree`, `Registry.orphans`, `Registry.treeFor`,
  `Registry.orphansFor`, `Registry.module` e `Registry.flow`. A validação não
  exige mais prefixo de módulo no id nem avisa quando falta; passos e
  ramificações de jornada deixam de ser validados.
- **Home e palco inline:** `Home`, `HomeProps`, `Stage`, `StageProps`. A raiz
  abre o primeiro item. `StageEmpty` continua exportado.
- **Rótulos:** os grupos `controls`, `inspector` e `home` e as chaves de fluxo e
  de módulo em `sidebar` e `topbar` (`flowsTab`, `withoutModule`, `homeTitle`,
  `toggleNav`, `panel`, `cleanReviewTitle`, `copyPrompt` de cenário…). Override
  em `theme.labels` que declare esses grupos passa a ser erro de tipo.
- `buildHomeUrl`, `buildCleanReviewUrl`, `nextItemId` (eram exports internos do
  shell, usados só em teste).

### Adicionado

- **Telas e variações.** Uma tela é uma rota; as variações são os cenários cuja
  `route` casa com o `path` (mesmo casamento e especificidade do roteador). Rota
  sem cenário é tela com variação implícita "Padrão". `RouteDefinition.name` e
  `RouteDefinition.description`. Nome da tela: `name` ?? título do primeiro
  cenário ?? `path`.
- **Registry:** `screens`, `screen`, `screenForPath`, `screenOf`, `screensFor`
  (com handoff), `searchScreens`, `searchComponents` (nome, descrição, grupo, id
  e `source`, sem acento nem caixa), `componentsOfScreen`, `usagesOf`. Tipo
  `ScreenNode`. `normalizeSearch` exportado.
- **`Scenario.components`**: ids de `ComponentPreview` usados na tela. Alimenta
  "Componentes usados", o "Usado em" do componente e o "Copiar para o PR". Id
  não registrado gera aviso.
- **`ComponentPreview.source`**: origem no sistema real, texto livre.
- **Chrome novo, preto e branco**, claro e escuro, sem cor de cliente e sem
  logo. Seleção por tom (a cor do texto a 10%), grupos e abas em cápsula,
  controles de 36px.
  - Barra superior em três partes: o nome do produto e a versão do motor, com
    link para o pacote; no centro, viewport (Celular 375, Tablet 768, Desktop
    1280, Ajustar), girar (só celular e tablet), zoom de 25% a 150% e revisão
    limpa (`Shift` + `C`); à direita, copiar link, tema e o indicador de
    diagnóstico. Em 100%, um viewport mais largo que a área encolhe até caber.
  - Lateral esquerda: busca (`Cmd`/`Ctrl` + `K`) e as abas **Telas |
    Componentes**, sempre visíveis; componentes agrupados por `group`, com
    grupos recolhíveis.
  - Lateral direita, sempre aberta com o chrome: filtro (`Cmd`/`Ctrl` + `F`)
    e as abas **Variações | Informações**, com o botão **Copiar para o PR**.
  - As duas laterais são redimensionáveis, e a largura é lembrada no navegador.
- **Quadro (`<iframe>`)**: a UI do produto roda na mesma origem e no mesmo
  bundle, com `ds-frame=1`. A largura do viewport é a largura real da janela do
  produto. Protocolo por `postMessage` validando origem e janela nos dois lados.
  Exports `FRAME_PARAM` e `FRAME_ATTRIBUTE`; em `/testing`, `FRAME_SELECTOR`.
- **Estado na URL:** `zoom`, `rotate`, `tab` (aba do painel). `appearance` aceita
  `dark` e `light`; sem ele, o tema segue a última escolha e, na falta dela, o
  sistema. `ControlsState` ganha `zoom`, `rotated` e `panelTab`; tipo
  `PanelTab`. `ZOOM_MIN`, `ZOOM_MAX`, `ZOOM_DEFAULT` e `clampZoom`.
- `useDesignSpaceState(registry, { frame })`; o retorno ganha `openScreen` e
  `go`, e `openComponent` aceita `{ replace }`.
- **Validação de rotas:** `path` duplicado, `path` sem `/` inicial e `screen`
  ausente são erro; `modules` ainda declarado vira aviso.

### Alterado

- **`VIEWPORTS`**: `mobile` 375×812, `tablet` 768×1024, `desktop` 1280×800.
  `custom` continua, só por URL (`viewport=custom&w=…`).
- **`ControlsState.chromeTheme`** fica `undefined` quando a URL não informa, em
  vez de `dark`.
- **`scenariosForRoute`** devolve as variações da tela que renderiza o endereço,
  pelo casamento de rota, e não mais cenários com o mesmo texto de caminho.
- **`validateScenario`**: id é minúsculo, kebab-case com pontos opcionais; não
  precisa de prefixo.
- **`ProductDefinition.tagline`** continua no tipo, mas o chrome não o exibe.
- **CSS:** todos os seletores começam em `.ds-`; `.ds-root` agora define fundo,
  fonte e cor e cobre a janela, porque o palco não é mais descendente dele. Os
  tokens `--ds-*` foram todos renomeados para a paleta preto e branco.

### Migração

1. **Remova `modules`** da `ProductDefinition` (e os `flows` dentro dele). O
   TypeScript aponta onde; se sobrar em JavaScript, o diagnóstico avisa.
2. **Dê `name` às rotas** — é o nome da tela na lista. Opcionalmente, uma
   `description`. Sem `name`, a tela usa o título do primeiro cenário da rota.
3. **Ids de cenário continuam válidos.** O prefixo de módulo deixa de ter
   significado, mas não precisa mudar: links antigos continuam abrindo.
4. **Opcional:** liste em `components` de cada cenário os ids de componente que
   a tela usa, e preencha `source` em cada `ComponentPreview`. É o que alimenta
   "Componentes usados" e o "Copiar para o PR".
5. **Troque container queries por media queries** onde elas existiam só porque
   o palco não era uma janela. Dentro do quadro, `md:`/`lg:` respondem à largura
   do viewport escolhido.
6. **Testes de ponta a ponta:** a UI do produto está num iframe. Use
   `page.frameLocator(FRAME_SELECTOR)` (de `@brucesantos/design-space/testing`)
   para a UI e `page` para o chrome. Links do produto dentro do quadro navegam
   sem recarregar e atualizam a URL do chrome.
7. **Rótulos:** se `theme.labels` sobrescrevia `controls`, `inspector` ou `home`,
   mova para `panel`, `info`, `diagnostics` e `shell`; o TypeScript aponta cada
   chave. `EN_US_LABELS` já traz o dicionário novo completo.
8. **CSS global do produto:** nada a fazer. O chrome define os próprios estilos
   e ignora preflight e `body { … }` do produto. Se o produto dependia de algo
   do chrome herdado no palco, isso acabou — o que é o objetivo.
9. Links antigos com `module`, `flow`, `view`, `showPorted` ou parâmetros de
   acessibilidade abrem sem erro: os parâmetros são ignorados.

## 0.7.0 (2026-09-28) — não publicada

**Major (incompatível).** O motor deixa de impor acessibilidade e ciclo de vida
de cenário. Todo cenário registrado é simplesmente exibido. Ver
`docs/decisions/0011-revoga-a11y-e-ciclo-de-vida.md`.

### Removido

- **Ciclo de vida do cenário:** `Scenario.status`, `Scenario.approvedAt`,
  `ScenarioStatus`, `SCENARIO_STATUSES`, `ScenarioView`, `ControlsState.view` e
  `showPorted`, a visão de referências portadas, a legenda e as contagens por
  status na Home, na navegação e no Diagnóstico, os marcadores de status e os
  parâmetros de URL `view` e `showPorted`. `Registry.byStatus` e
  `Registry.coverage` saíram; `ScenarioQueryOptions` agora só tem `handoff`.
  `useDesignSpaceState` não devolve mais `setScenarioView`. `Home` e `Sidebar`
  perderam `view`, `onViewChange` e `showPorted`; `buildHomeUrl` perdeu o
  parâmetro de visão.
- **Acessibilidade:** `Scenario.a11y`, `A11yContract`, `KeyboardCoverage`,
  `ContrastTarget`, `ContrastPair`, `ProductTheme.contrastPairs`,
  `ScenarioContext.a11y`, `ComponentPreviewProps.a11y`, todo `src/a11y/`
  (`contrastRatio`, `checkContrastPair(s)`, `assertContrastPairs`,
  `CONTRAST_THRESHOLDS`, `parseColor`, `flatten`, `relativeLuminance`,
  `readCssVariable`, `computeRole`, `describeElement`, `shortSelector`,
  `tabbableElements`, `useKeyboardMode` e tipos), `TabOrderOverlay`, o modo
  teclado (atalho `Shift` + `K`), redução de movimento e ampliação de texto
  (`TEXT_SCALES`, `keyboardMode`, `reducedMotion`, `textScale` e os parâmetros
  `kb`, `motion`, `scale`), a aba Acessibilidade do Inspector.
  `StageProps` ficou só com `viewport` e `children`.
- **Rótulos:** grupos `status`, `statusMeaning` e `keyboard`; exports
  `STATUS_LABELS`, `STATUS_MEANING` e `KEYBOARD_LABELS`; as chaves de
  referências portadas, aprovação, contraste e modo teclado em `sidebar`,
  `controls`, `inspector` e `home`. Override em `theme.labels` que declare esses
  grupos passa a ser erro de tipo.
- **`/testing`:** `scenariosUnderTest`, `keyboardScenarios` e a reexportação das
  funções de contraste. Continuam `testOrigin`, `urlFor`, `pathFor`,
  `scenarioUrl`, `assertValidProduct`, `validateProduct`, `hasErrors` e
  `formatIssues`.

### Alterado

- **`persona` é opcional em `Scenario`.** Cenário sem persona tem permissões
  vazias, a menos que declare `permissions`. A validação só reclama de persona
  inexistente quando ela é informada, e `scenarioUrl()` omite `persona` da URL
  quando o cenário não declara uma.
- **Produto só de componentes é válido.** `routes` vazio só é erro quando há
  cenários. Sem cenários e com `components`, a Home abre no catálogo de
  componentes agrupado por `group`, e a navegação abre direto na lista de
  componentes, sem aba de fluxos vazia.
- A Home sem cenário nem componente mostra um único estado vazio
  (`home.noScenarios`); a navegação usa `sidebar.emptyScenarios`. Novo rótulo
  `home.componentsLead`.

### Migração

1. Apague `a11y`, `status` e `approvedAt` de todos os cenários e
   `theme.contrastPairs` da definição do produto.
2. `persona` agora é opcional: mantenha onde ela decide permissões, remova onde
   não acrescenta nada.
3. Remova de `theme.labels` os grupos `status`, `statusMeaning` e `keyboard` e as
   chaves listadas acima; o TypeScript aponta cada uma.
4. Se os testes do produto usavam `scenariosUnderTest`, `keyboardScenarios` ou
   as funções de contraste de `/testing`, troque por `product.scenarios` (ou um
   filtro do próprio produto) e apague os testes de contraste e axe que
   dependiam delas.
5. Links antigos com `view=ported`, `showPorted=1`, `kb=1`, `motion=1` ou
   `scale=…` continuam abrindo: os parâmetros são ignorados.

## 0.6.0 (2026-08-13)

### Adicionado

- **Escopo explícito de handoff por URL.** `HandoffScope` traz allowlists neutras
  de cenários, padrões de rota e componentes. O formato legível usa `handoff=1`
  com parâmetros repetíveis `allowScenario`, `allowRoute` e `allowComponent`.
- Home, árvore, busca, flows, referências portadas e catálogo de componentes
  respeitam o recorte. Navegação interna e links de Home/revisão limpa o
  preservam; tentativas fora do escopo recebem mensagem clara sem montar a tela
  solicitada.
- Helpers públicos `applyHandoffScope`, `parseHandoffScope`,
  `normalizeHandoffScope`, `handoffAllowsScenario`, `handoffAllowsPath` e
  `handoffAllowsComponent` permitem construir e verificar o mesmo contrato fora
  do shell. `scenarioUrl()` e `componentUrl()` aceitam o recorte em
  `overrides.handoff`.

### Alterado

- O Inspector agrupa visual e semanticamente dados da tarefa e contexto herdado
  do produto/persona. A aba Acessibilidade distingue contrato da tarefa,
  inspeção ao vivo da tela e verificações gerais do produto; Diagnóstico declara
  que continua avaliando o catálogo inteiro.
- Cenário `approved` sem `approvedAt` aparece como **Aprovado — registro
  pendente**, com alerta no painel e warning equivalente no validador. O status
  e o marcador só recebem tratamento completo de aprovação quando existe uma URL
  de commit registrada.

O handoff é bloqueio de foco/UX, não controle de acesso. Preview que exige
isolamento real precisa de build separado ou autenticação/autorização no produto.
Não há mudança obrigatória no schema de `Scenario` nem nos catálogos existentes.

## 0.5.1 (2026-08-12)

### Adicionado

- A home agora traz uma legenda dos sete status com o mesmo marcador colorido da
  navegação, o rótulo e o significado completo. A informação permanece textual
  e compreensível sem depender apenas de cor, responde em duas ou uma coluna e
  continua sobrescrevível por `theme.labels`.

## 0.5.0 (2026-08-12)

### Adicionado

- Visões separadas **Trabalho ativo** e **Referências portadas**. A segunda é
  reproduzível com `view=ported`, mostra somente cenários `ported` e oferece
  retorno textual ao trabalho ativo.
- `ScenarioView` e `ControlsState.view` modelam a coleção atual. As consultas do
  registry aceitam `{ view: "ported" }`; `{ includePorted: true }` continua
  representando o catálogo completo para diagnóstico.
- Estados vazios únicos oferecem “Ver N referências portadas” no próprio
  contexto. Quando existe trabalho ativo, a mesma entrada fica discreta na
  navegação e na home.

### Alterado

- Módulos sem cenários na visão ou busca atual deixam de ser renderizados. Não há
  mais contador zero, chevron ou mensagem vazia por módulo.
- Home, busca, jornadas, árvore e contagens operam somente sobre a visão atual.
  O diagnóstico continua avaliando todo o catálogo.
- O checkbox aditivo “Mostrar portados” foi removido. A troca de visão usa botão
  textual semântico, com foco visível e nome da visão anunciado na região.
- Deep links diretos para portados inferem a visão de referências. Links antigos
  com `showPorted=1` continuam aceitos na leitura e passam a ser serializados como
  `view=ported`.

Migração: nenhuma obrigatória. Produtos que montam links ou controles próprios
com `showPorted` podem migrar para `view: "ported"`; links existentes continuam
funcionando. Nenhuma mudança é necessária no catálogo de cenários.

## 0.4.0 (2026-08-12)

### Adicionado

- **Fixtures próprias para previews de componentes.** `ComponentPreview<T>` aceita
  `fixtures` e `defaultFixture`; cada `ComponentPreviewFixture<T>` tem id estável,
  rótulo, descrição opcional e dados sintéticos como valor ou factory determinística.
- `ComponentPreviewProps<T>` entrega fixture resolvida, dados, viewport, tema,
  idioma e preferências de acessibilidade ao preview. Previews 0.3.0 sem props e
  componentes sem fixtures continuam válidos.
- O deep link de componente passa a incluir sua fixture:
  `?component=actions.button&fixture=disabled`. `componentUrl()` monta esse link.
- O validador detecta ids inválidos ou duplicados dentro do componente e
  `defaultFixture` inexistente. Uma fixture desconhecida na URL cai explicitamente
  no default (ou na primeira) e mostra o fallback no painel.
- Opção discreta **Mostrar portados**, reproduzível como `showPorted=1`.

### Alterado

- Cenários `ported` deixam de aparecer por padrão na home, árvore de Fluxos,
  busca, jornadas e contagens de trabalho ativo. Continuam em
  `ProductDefinition`, `registry.tree`, `registry.issues`, `byStatus()`, diagnóstico,
  deep links diretos e continuam fora de `scenariosUnderTest()`.
- `Registry.search()`, `coverage()` e `scenariosForRoute()` agora consultam trabalho
  ativo por padrão; `{ includePorted: true }` restaura o catálogo completo.
  `activeScenarios()`, `treeFor()` e `orphansFor()` tornam o recorte explícito.
- Um produto contendo somente portados mostra que não há trabalho ativo. Um
  portado aberto por deep link continua visível como item ativo na navegação,
  mesmo com a opção desligada.
- O painel de componente passa a mostrar nome, grupo, id, fixture ativa e as
  descrições do componente e da fixture.

Migração: nenhuma obrigatória para consumidores 0.3.0. Para adotar dados por
componente, tipar o preview com `ComponentPreviewProps<T>` e declarar `fixtures`.
Fixtures globais de cenário não são usadas automaticamente por componentes.

## 0.3.0

### Adicionado

- **Estado de ciclo de vida `ported` (`Portado — não validado`).** Identifica um
  cenário trazido do sistema existente que ainda não foi validado e não representa
  proposta, aprovação ou compromisso de implementação. É uma adição compatível:
  os seis estados anteriores preservam valor, rótulo e comportamento.
- `ported` passa a fazer parte de `ScenarioStatus` e `SCENARIO_STATUSES`, da
  validação em runtime, de `Registry.byStatus()` e da cobertura por status. O mapa,
  a navegação e o diagnóstico mostram o estado com rótulo, significado, chip
  neutro e indicador visual próprio.
- `scenariosUnderTest()` não inclui cenários portados no recorte padrão. Um produto
  ainda pode testá-los explicitamente com `scenariosUnderTest(product, ["ported"])`,
  sem transformar a importação em compromisso de manutenção de jornada E2E.
- **Catálogo opcional de componentes.** `ProductDefinition.components` recebe
  referências visuais implementadas pelo produto (`id`, nome, grupo, descrição e
  componente React). O motor organiza a aba, busca, deep link `?component=…` e
  painel de contexto sem incorporar UI, tokens ou domínio do produto.
- **Navegação por teclado na lateral.** `Command/Ctrl + K` e `Command/Ctrl + F`
  focam a busca; setas percorrem os resultados filtrados.
- **Light mode do chrome.** A topbar alterna entre `dark` e `light`, e o estado
  fica no deep link como `?appearance=light`. Os tokens claros preservam contraste
  WCAG AA e não alcançam a UI do produto no palco.
- **Dicionário `EN_US_LABELS`.** Tradução integral do vocabulário do motor —
  navegação, controles, status, significados, diagnóstico, acessibilidade e
  estados vazios — pronta para uso em `theme.labels`.

### Alterado

- O botão que ocultava a lateral foi removido; a navegação permanece como parte
  estrutural da mesa de revisão e se reorganiza acima do palco em telas estreitas.
- “Revisão limpa” abre uma nova aba com `chrome=0`, preservando a mesa de revisão
  original. O controle invisível de retorno continua disponível em deep links
  recebidos diretamente nesse modo.
- O seletor global de fixtures saiu da barra inferior. Dados, persona e rede do
  cenário ativo aparecem juntos como escopo na lateral; overrides explícitos por
  URL continuam compatíveis.
- A seção temporária de controles de acessibilidade saiu da barra inferior. O
  contrato obrigatório, o painel de inspeção e os parâmetros de URL continuam
  disponíveis.
- Presets de viewport usam ícones derivados do [Lucide](https://lucide.dev/), sob
  licença MIT, incorporados como SVG para não adicionar dependência de runtime.
- O inspetor ganhou largura, espaçamento e cartões para separar situação,
  reprodução, permissões, ações e critérios.

Migração: nenhuma para produtos que usam os seis estados anteriores. Ao trazer
cenários de um sistema existente sem validação, declare `status: "ported"` e só os
promova para outro estado quando houver a decisão correspondente.

## 0.2.0

Hospedagem deixa de ser suposição do motor. Um Design Space que roda só na
máquina de quem desenha passa a ser caso suportado e documentado, não um caso
degradado de um modelo que pressupõe um fornecedor.

### Alterado (incompatível)

- **`commitUrl` recebe um template de URL em vez de projeto e escopo.** O formato
  do endereço é de quem hospeda, não do motor.

  ```ts
  // 0.1.x
  commitUrl(scenario, { project: "acme", scope: "time" });

  // 0.2.0
  commitUrl(scenario, { template: "https://acme-{shortCommit}-time.example.app" });
  commitUrl(scenario, { template: "https://{commit}.review.acme.dev" });
  ```

  `{commit}` e `{shortCommit}` são substituídos. Sem commit a função continua
  devolvendo `undefined`, porque aprovação sem commit não é rastreável.

  Migração: nenhum produto usava a função. Se o seu usa, monte o template com o
  endereço que o seu host produz.

- **`getDeployContext` não lê mais variável de ambiente.** O contexto vem só de
  `ProductDefinition.deploy`. A leitura anterior de `import.meta.env` e
  `process.env` era inócua em produto real — o motor é biblioteca compilada, o
  `import.meta.env` dele foi resolvido no build do pacote (ver 0.1.1) — então na
  prática nada muda para quem já informava o campo `deploy`. Quem dependia da
  detecção automática nunca teve detecção.

  Campo vazio agora é tratado como ausente: `branch: ""`, que é o que um `define`
  de bundler produz quando a variável não existe, deixa de virar um rótulo vazio
  no cabeçalho da revisão.

### Adicionado

- **`theme.labels`: o chrome deixa de ser fixo em português.** Todo rótulo de
  mecanismo — status, estado de rede, viewport, botão, aba, mensagem do painel —
  vive em `DEFAULT_LABELS` e pode ser sobrescrito por grupo:

  ```ts
  theme: {
    labels: {
      status: { approved: "Approved", "in-review": "In review" },
      topbar: { copyLink: "Copy link" },
    },
  }
  ```

  O que não for declarado fica no padrão. Novos exports: `DEFAULT_LABELS`,
  `resolveLabels`, `useLabels`, `Labels`, `LabelsOverride`. `STATUS_LABELS`,
  `STATUS_MEANING`, `NETWORK_LABELS` e `KEYBOARD_LABELS` continuam exportados,
  agora como atalhos para os grupos de `DEFAULT_LABELS`.

  O motivo: o chrome divide a tela com a UI do cliente. Um Design Space revisado
  em inglês misturava "Em revisão" e "Copiar link" com a interface dele, e
  traduzir só os status seria pior que não traduzir.

- **Trava de fronteira de hospedagem** (`src/deploy/hosting.test.ts`): reprova o
  build se qualquer arquivo do motor citar um provedor, ou se `deploy/index.ts`
  voltar a ler ambiente. No mesmo espírito da trava de fronteira visual.

- **Trava de idioma** (`src/shell/labels.test.ts`): reprova o build quando um
  componente do chrome tem texto visível fixo — nó de texto, `aria-label`,
  `title` ou `placeholder`. Sem ela, o próximo rótulo nasce no JSX e volta a ser
  intraduzível.

- **Trava de vocabulário** (`src/shell/boundary.test.ts`): reprova o build se o
  motor nomear um cliente.

### Corrigido

- **O motor não carrega mais o domínio dos primeiros clientes.** Comentários,
  exemplos de JSDoc e fixtures de teste usavam o vocabulário do setor de um
  cliente, inclusive o exemplo do README deste pacote. Nada disso tinha efeito em
  runtime; o efeito era outro, e caro: um agente que lê esses arquivos conclui que
  o motor serve a um setor e escreve como se fosse. Os exemplos passaram a usar
  vocabulário genérico — solicitação, aprovação, cobrança.

- **Testes do módulo de deploy** (`src/deploy/deploy.test.ts`), que não existiam:
  contexto local sem hospedagem, precedência do que o produto informa, string
  vazia como ausente e substituição no template de aprovação.

## 0.1.1

### Corrigido

- **O motor não conseguia detectar o contexto do deployment.** `getDeployContext`
  lia `import.meta.env`, mas o motor é uma biblioteca já compilada: esse
  `import.meta.env` foi resolvido no build do **pacote**, não no build do produto,
  então não sobrava nada para o bundler do produto substituir. O resultado era o
  cabeçalho da revisão sempre em "development", sem branch nem commit — e é o
  commit que torna uma aprovação rastreável.

  Uma biblioteca publicada não tem como ler o ambiente de build de quem a consome.
  Quem tem acesso a ele é o produto.

### Adicionado

- **`ProductDefinition.deploy`** (`DeployOverrides`): o produto informa `env`,
  `branch`, `commit`, `branchUrl` e `deploymentUrl`. O que vier preenchido tem
  precedência sobre a detecção por ambiente, que continua funcionando quando o
  motor roda a partir do código-fonte.

  ```ts
  deploy: {
    env: import.meta.env.VITE_VERCEL_ENV,
    branch: import.meta.env.VITE_VERCEL_GIT_COMMIT_REF,
    commit: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA,
  }
  ```

  Compatível com 0.1.0: o campo é opcional e quem não passar continua no
  comportamento anterior — que, na prática, nunca detectou nada em produto real.

## 0.1.0

Primeira versão do motor. Fase 1 do roadmap.

### Adicionado

- **Contratos** (`types/`): `Scenario`, `Persona`, `Rule`, `Fixture`, `Module`,
  `Flow`, `ProductDefinition`, `ScenarioContext`, `A11yContract`. `a11y` é campo
  obrigatório do cenário.
- **Registry** (`createRegistry`): árvore de módulos, busca por vocabulário de
  negócio sem acento, cobertura por status, resolução de permissões efetivas.
- **Validação em runtime** (`validateProduct`, `validateScenario`): forma do
  cenário e integridade de referências entre cenário, persona, fixture, regra e
  rota.
- **Shell**: mapa de situações na raiz, navegação por módulo, painel de contexto
  com abas de cenário, acessibilidade e diagnóstico, barra de controles e modo de
  revisão limpa.
- **Roteamento declarativo** sem dependência externa, com casamento de
  especificidade e parâmetros dinâmicos.
- **Deep links**: a URL é o estado. Todo controle é serializado, com precedência
  de parâmetro explícito sobre valor declarado no cenário.
- **Contexto de deployment** (`getDeployContext`, `scenarioUrl`, `commitUrl`):
  monta a URL absoluta de qualquer cenário sem domínio hardcoded.
- **Adapters**: `fixtureAdapter` como padrão, materializando os cinco estados de
  rede; `createHttpAdapter` com fallback para fixture.
- **Acessibilidade**: razão de contraste do WCAG 2.x com composição de alfa,
  `assertContrastPairs` para falhar o build, leitura da árvore acessível do
  elemento em foco e modo teclado com ordem de tabulação evidenciada.
- **Entrypoint de testes** (`/testing`): `pathFor`, `testOrigin`,
  `assertValidProduct`, recortes de cenário por status.
- 49 testes unitários cobrindo contraste, roteamento, registry, serialização de
  controles e a fronteira visual do CSS.

### Corrigido durante a construção do primeiro produto

- **Vazamento de estilo do chrome para a UI do produto.** `.ds-root` definia
  `color`, `font-family`, `font-size` e `line-height`. Como o palco é descendente
  dele, todo elemento do produto que não declarava cor própria herdava o
  cinza-claro do chrome — e o axe do produto piloto reprovou as tabelas do
  cliente por contraste de 1.21:1 contra uma cor que o cliente nunca escolheu.

  As propriedades herdáveis passaram para uma classe `.ds-chrome`, aplicada
  apenas nas regiões do chrome. `src/shell/boundary.test.ts` trava a regressão:
  ele lê o CSS e falha se qualquer propriedade herdável voltar para `.ds-root`,
  se algum seletor alcançar o palco, ou se aparecer regra em elemento nu.

- `checkContrastPair`, `checkContrastPairs` e `contrastRatio` passaram a ser
  exportados por `/testing`. O produto valida os próprios tokens; o motor só sabe
  medir.

### Extraído por evidência, depois do segundo produto

- **`parseIsoDate`, `ageInYears` e `daysBetween`.** Primeira capacidade a entrar no
  motor pela régua do Princípio 10 — apareceu em dois produtos independentes, não
  carrega aparência e não carrega domínio.

  O bug de origem: `new Date("2011-09-08")` é meia-noite **UTC** e, formatado em
  qualquer fuso a oeste de Greenwich, exibe o dia anterior. Em um produto isso
  deslocava uma data de nascimento e, com ela, a idade calculada e uma regra que
  dependia da idade; em outro, errava um vencimento por um dia. Os dois produtos
  escreveram a mesma correção separadamente, sem saber um do outro.

  `ageInYears` exige a data de referência como parâmetro obrigatório de propósito:
  um padrão `new Date()` faria fixture depender do relógio.

  O que **não** foi extraído, e por quê, está registrado no repositório do segundo
  produto. A régua para a próxima extração: **dois produtos, zero aparência, zero
  domínio.**
