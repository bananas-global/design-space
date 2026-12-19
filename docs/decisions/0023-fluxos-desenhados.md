# 0023 — Fluxos desenhados: o caminho entre telas, com setas

**Data:** 2026-12-18
**Status:** proposta — protótipo implementado, ainda não publicado; a
aceitação cabe a quem mantém o motor (ver "Os três critérios" e "O que pede
decisão")
**Proposta por:** nicolas-qa
**Decidido por:** a decidir
**Estende:** a [0022](0022-canvas-no-centro.md) (o canvas), que deixou de fora
"ligações entre telas (setas e ordem de fluxo)"
**Não reabre:** a [0013](0013-fluxos-e-controles-por-componente.md) — ver
"Por que não é a jornada de volta"

## Contexto

O canvas de telas mostra as telas lado a lado, uma linha por `route.group`,
na ordem em que as rotas foram declaradas. Isso agrupa, mas não diz o
caminho: quem revisa uma funcionalidade quer ver "a fila, depois o detalhe
desta solicitação neste cenário, depois a fila de volta", com o que leva de
uma tela à outra. Hoje esse caminho vive na cabeça de quem apresenta, ou num
quadro de ferramenta de design que desatualiza na primeira mudança de tela.

O pedido foi um ensaio: como seria ter fluxos no Design Space e como criá-los,
com um botão novo na lateral esquerda. As escolhas de quem pediu:

- protótipo clicável no template, mais este registro;
- o fluxo nasce **gravando** a navegação **e** também se monta **à mão**;
- fica **no navegador** como rascunho, e um botão **copia o código** para
  colar na definição do produto;
- o botão é uma **terceira aba, "Fluxos"**, ao lado de Telas e Componentes.

## Decisão (do protótipo)

Compatível — produto que não declara fluxos ganha só a aba, vazia, com o
botão de criar.

1. **Um campo opcional no contrato: `ProductDefinition.flows`.** Um fluxo é
   `{ id, title, description?, steps }`, e um passo é
   `{ route, params?, scenario?, controls?, via? }`: a rota (o `path`
   declarado, como em `route.group`), os parâmetros do caminho que não são os
   de exemplo, o cenário em que a tela abre (precisa ser uma variação dela), os
   controles da tela (`c.<id>`) e o rótulo da seta que chega a ele. É tudo
   endereço — nada do passo é novo para o motor: abrir um passo é abrir a tela
   naquele cenário, com aqueles controles.
2. **A aba Fluxos, com a etiqueta "beta".** A etiqueta diz que a
   funcionalidade ainda está em teste e pode mudar; aparece ao lado do rótulo
   na aba aberta e vai no nome acessível ("Fluxos (beta)") e na dica da aba
   fechada. Sai quando a proposta for aceita. A aba lista os declarados e,
   depois, os rascunhos (com a etiqueta "rascunho"), cada um com os passos
   numerados e o rótulo da seta.
   Clicar num passo abre a tela dele; o passo aberto fica marcado.
3. **Criar gravando.** "Novo fluxo" cria um rascunho e começa a gravar: a tela
   aberta vira o passo 1, e cada tela aberta depois disso — pela lista, pelo
   canvas ou navegando dentro da UI do produto — vira o passo seguinte, até
   "Parar de gravar". Abrir de novo o mesmo passo não repete. Uma faixa entre a
   busca e as abas diz que está gravando, em qualquer aba. Gravar no canvas de
   fluxos levaria a rever o fluxo, não a andar por ele: "Novo fluxo" dali vai
   para o canvas de telas.
4. **Editar à mão.** Num rascunho: nome, o rótulo de cada seta, subir, descer,
   tirar um passo e "Adicionar uma tela" (uma lista das telas). "Gravar mais
   passos" retoma a gravação no fim.
5. **Guardar: navegador e código.** Rascunhos ficam no `localStorage`, por
   produto (`ds:flows:<produto>`), com id `draft-N`. "Copiar código" escreve a
   declaração — com id tirado do título — para colar em `flows`; sem acesso à
   área de transferência, o código aparece num campo para copiar à mão. Os
   declarados não se editam na aba: são do repositório; "Duplicar como
   rascunho" faz uma cópia editável.
6. **O canvas de fluxos** (`canvas=flows`). Cada fluxo é uma linha; cada passo,
   um quadro da tela no estado do passo, com o nome "2. Detalhe da
   solicitação"; setas ligam os passos na ordem, com o rótulo no meio. O traço
   e o rótulo têm o mesmo tamanho na tela em qualquer zoom; as setas do fluxo
   aberto ficam na cor do texto. Arrastar um quadro curva a seta para sair e
   entrar pelos lados que se olham. Os gestos são os da 0022.
7. **Seguir o fluxo dentro do quadro.** Num passo em uso, quando a UI do
   produto leva a outra tela, a seleção e a câmera vão para o passo seguinte
   que é aquela tela — não para o primeiro passo que a tem. Ao seguir, só a
   tela conta: a UI do produto não navega por cenário.
8. **URL.** `flowId` (o fluxo) e `flowStep` (o passo, a partir de 1), só do
   chrome. `flowStep` desempata a mesma tela duas vezes no fluxo (a fila no
   começo e no fim); sem ele, vale o primeiro passo que casa por inteiro.
9. **Validação.** Fluxo sem id, id repetido, sem título, passo com rota que não
   existe, cenário que não existe ou que não é da tela do passo: erro. Fluxo
   sem passos: aviso (ele não aparece no canvas).

### Por que `flowId`, e não `flow`

`flow` e `step` eram os parâmetros da jornada removida na 0.8, e existe um
teste que garante que um link antigo com eles é ignorado. Reaproveitar `flow`
faria um link de antes da 0.8 abrir outra coisa.

### Por que não é a jornada de volta

A 0013 tirou a jornada porque ela era uma camada **entre** rota e cenário: um
passo da jornada era um lugar onde a tela existia, e o motor precisava saber em
que jornada se estava para mostrar a tela. Aqui nada muda nisso. Uma tela
continua sendo uma rota, e as variações continuam sendo os controles e os
cenários; o fluxo desenhado é uma **lista de endereços**, por cima de tudo,
que nada abaixo dele precisa conhecer. Apagar `flows` não muda o que nenhuma
tela mostra.

## Quando há acesso ao repositório do produto

Na maior parte das vezes, quem monta o Design Space tem acesso ao repositório
oficial do produto em que ele vai ser instalado. Ali os fluxos já existem: as
rotas, os links e botões que levam de uma tela à outra, o redirecionamento
depois de uma ação, a tela de erro quando uma regra bloqueia. Ler isso é
trabalho de minutos para um agente — e o resultado é mais fiel do que um fluxo
gravado clicando, que só mostra o caminho que alguém lembrou de percorrer.

Isso muda a ordem dos caminhos, não o desenho:

1. **Com o repositório, o fluxo nasce do código.** O agente lê as navegações do
   sistema real e escreve `flows` direto na definição do produto: um passo por
   tela, `via` com o texto do botão ou link que leva a ela, o cenário que
   reproduz o estado em que a tela aparece naquele ponto. Ramos (aprovação
   permitida e bloqueada) viram fluxos separados, como no template.
2. **Sem o repositório, ou para o que ainda não existe, grava-se.** Feature
   nova, proposta de mudança de caminho, revisão com quem não escreve código:
   a gravação e a edição à mão continuam sendo o jeito rápido, e "Copiar
   código" leva o rascunho ao mesmo lugar.

O motor não passa a ler repositório nenhum: roda no navegador, não tem acesso
ao disco e não ganha dependência para isso. Ler o código do produto é trabalho
do agente no repositório do Design Space, e o lugar de ensinar como é o
`AGENTS.md` do template — convenção, não motor. Como o contrato do passo é só
endereço, nada nele depende de como o fluxo foi escrito.

O que isso não resolve: o fluxo declarado pode divergir do sistema real quando
o produto muda. A validação pega rota e cenário que não existem no Design
Space, não caminho que mudou no sistema real; essa divergência é registro do
produto, como as outras.

## Alternativas consideradas

- **Só código.** O fluxo só existiria declarado. Com o repositório do produto
  à mão é o caminho principal (ver acima), mas não cobre tudo: quem desenha um
  fluxo novo é quem conhece a funcionalidade, não necessariamente quem escreve
  a definição do produto, e um caminho que ainda não existe no sistema real não
  tem código para ler.
- **Só navegador.** O fluxo ficaria no `localStorage`, como o arranjo do
  canvas. Não viaja: o link copiado abriria um fluxo que quem recebe não tem.
  O rascunho no navegador existe para desenhar; para compartilhar, vira código.
- **Um arquivo versionado escrito pelo motor.** O motor roda no navegador, sem
  acesso ao repositório; escrever arquivo exigiria um servidor de
  desenvolvimento com rota própria — dependência e superfície que o motor não
  tem hoje.
- **Arrastar setas entre quadros no canvas de telas.** Mais parecido com uma
  ferramenta de design, mas uma tela pode aparecer em vários fluxos e duas
  vezes no mesmo; a seta precisaria de um lugar para morar que não é a tela. O
  canvas de fluxos dá a cada passo o seu quadro.

## Os três critérios

1. **Dois produtos.** **Não cumprido.** Um produto só pediu, e o pedido foi de
   ensaio. É a razão de isto ser proposta.
2. **Zero aparência.** Cumprido: o chrome continua preto e branco; nenhuma
   cor, raio ou tipografia do produto entra.
3. **Zero domínio.** Cumprido: um fluxo é uma lista de endereços com rótulos
   escritos pelo produto.

## O que pede decisão

- **O nome.** `route.group` já se chama "Fluxo" na aba Telas (`FlowNode`,
  `registry.flows()`, rótulo `info.flow` no painel). Ter "Fluxos" na aba nova e
  "fluxo" como grupo de rotas é confuso. Opções: chamar o novo de "Caminho" ou
  "Roteiro"; ou renomear o rótulo do agrupamento para "Grupo" (o campo
  `route.group` já tem esse nome).
- **Exportar `FlowDefinition` e `FlowStep`** no `src/index.ts`. O protótipo não
  exporta: `ProductDefinition["flows"]` tipa a declaração. Quem declara fluxos
  num arquivo separado vai querer o tipo.
- **Validação de rascunho.** Rascunho com tela que saiu do branch mostra "Tela
  fora deste branch" e não tem quadro; não há aviso no diagnóstico.
- **Fluxo no PR.** `/pr` poderia listar os fluxos que mudaram com link para o
  canvas de fluxos.
- **Guia para escrever fluxos a partir do repositório do produto**, no
  `AGENTS.md` do template: onde procurar as navegações, como escolher o
  cenário de cada passo, quando separar um ramo em outro fluxo.
- **Origem do passo.** Um campo opcional que aponte onde, no sistema real, a
  navegação acontece (arquivo do link ou da ação) ajudaria a conferir
  divergência. Fica de fora até um produto precisar: caminho de arquivo num
  preview público é o problema que a
  [0005](0005-source-mapping-so-em-desenvolvimento.md) evitou.
- **Quando tirar o "beta".** Ao aceitar a proposta.

## Limitações conhecidas do protótipo

- A busca da lateral não olha os fluxos.
- Clicar numa variação no painel com um passo aberto leva ao canvas de telas.
- Uma posição arrastada é do índice do passo: tirar um passo do meio desloca as
  posições dos seguintes ("Voltar ao arranjo automático" resolve).
- Navegar, dentro do quadro, para uma tela que não é passo do fluxo deixa o
  canvas sem nada selecionado.
- Não verificado: leitor de tela na aba e na gravação, Safari.

## Consequências

- Campo opcional novo no contrato (minor), tipos novos, dois parâmetros de URL
  do chrome, `BoardKind` com `"flows"` e um grupo de rótulos `flows` mais
  `sidebar.flowsTab`.
- O template declara dois fluxos de exemplo.
- Se a proposta for recusada, o protótipo sai inteiro: está num commit
  próprio, e nada da 0022 depende dele.
