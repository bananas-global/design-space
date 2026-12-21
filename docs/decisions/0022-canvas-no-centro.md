# 0022 — Canvas: uma segunda visão do centro

**Data:** 2026-12-18
**Status:** proposta — implementada, ainda não publicada; a aceitação cabe a
quem mantém o motor (ver "Os três critérios" e "O que pede decisão")
**Proposta por:** nicolas-qa
**Decidido por:** a decidir
**Estende:** a [0012](0012-chrome-unico-telas-como-rotas-e-iframe.md) (a UI do
produto num `<iframe>`) e a [0013](0013-fluxos-e-controles-por-componente.md)
(o fluxo só agrupa telas)

## Contexto

O centro do Design Space mostra um item por vez: uma tela ou um componente,
num quadro do tamanho do viewport. Serve para olhar de perto e para variar o
item. Não serve para ver o conjunto: quem quer comparar dois componentes, ver
se o design system está coerente ou ter as telas de um fluxo lado a lado troca
de item pela lista e guarda o anterior de cabeça.

O pedido foi uma segunda forma de ver, como a de uma ferramenta de design:
um plano sem fim, com zoom e pan, onde cada componente e cada tela é um quadro
que se pode mover — sem tirar a visão que existe.

## Decisão

Compatível — nada muda para o produto que não usa:

1. **O centro ganha uma segunda visão, o canvas.** A barra superior tem a
   troca ("Um item por vez" / "Canvas"). A visão de um item continua sendo o
   padrão, e a escolha vai na URL: `canvas=components` ou `canvas=screens`.
2. **A aba da navegação diz o que o canvas mostra.** Em Componentes, um quadro
   por componente do catálogo, agrupados pelo `group`; em Telas, um quadro por
   rota, uma linha por fluxo (`route.group`), na ordem declarada.
3. **Cada quadro é um `<iframe>` no mesmo endereço da visão de um item.** É a
   UI de verdade do produto, com o CSS dele, isolada como a 0012 decidiu. O
   quadro de tela tem o tamanho do viewport escolhido na barra; o de componente
   tem o tamanho do conteúdo.
4. **A seleção é o item aberto.** Clicar num quadro abre o item — URL, lista e
   painel acompanham, como se tivesse sido clicado na lista — e clicar na lista
   leva a câmera ao quadro. Canvas sem nada aberto é um estado válido: a raiz
   não redireciona, e o painel diz que não há nada selecionado.
5. **Variações valem para o quadro aberto.** O painel continua igual; o quadro
   selecionado reflete os controles da URL, e os outros ficam no estado inicial
   deles. A matriz de um componente faz o quadro dele crescer, e os vizinhos da
   linha andam.
6. **Um clique seleciona, dois entram.** Fora de uso, o quadro não recebe
   ponteiro, foco nem leitor de tela (`inert`): todo gesto é do canvas. Duplo
   clique ou Enter entra no quadro, e a UI do produto passa a responder; Esc
   ou um clique fora sai.
7. **Posição e câmera ficam no navegador**, por produto e por canvas
   (`localStorage`, chave `ds:board:<produto>:<canvas>`). A câmera vai também
   para a URL (`cam=<x>_<y>_<zoom%>`, o centro da vista), sem criar entrada no
   histórico, para o link abrir no mesmo lugar. "Voltar ao arranjo automático"
   apaga as posições.
8. **Nenhuma dependência nova**, e nenhum campo novo no contrato do produto.

### Por que um `<iframe>` por quadro

É o ponto de que o resto depende, e havia três caminhos:

| Caminho | O que dá | Por que não |
| --- | --- | --- |
| **Um `<iframe>` por quadro** (o escolhido) | A UI de verdade, isolada, no viewport certo: media queries, `position: fixed`, portais e foco funcionam por quadro. O protocolo, o `FrameView` e a URL já existem. | Cada quadro é um documento: custa memória e tempo de carga. Pede virtualização (abaixo). |
| Um documento só, com todos os previews dentro | Leve: um React, um CSS. | Media query passa a ser a do canvas, não a do quadro: toda tela responsiva sai errada. `position: fixed`, portais e `100vh` vazam para o plano. Com zoom por `transform`, medida e ponteiro dentro do preview ficam em outra escala. Seria outro contrato de preview. |
| Portal do React para dentro de `<iframe>` vazios | Um React só, isolamento de CSS. | O CSS do produto chega ao bundle por import e teria de ser copiado para cada documento; eventos e contexto atravessam documentos de forma diferente da UI real; bibliotecas que leem `document` global quebram. Trocaria um custo medido por erros difíceis de ver. |

### O que custa, e o que o canvas faz a respeito

Medido no template inflado para o tamanho de um catálogo real, em build de
desenvolvimento (com `StrictMode`, que dobra efeitos — é teto, não média), num
notebook, medindo quadros da thread principal:

| Caso | Resultado |
| --- | --- |
| 55 componentes, abrir o canvas | Todos montados e medidos em ~1,2 s; 59–60 fps durante a carga; nenhuma tarefa longa; heap de JS ~70–81 MB. |
| 55 quadros montados: pan e varredura de zoom | 60 fps; p95 ≤ 17,5 ms por quadro; nenhum acima de 33 ms. |
| Um componente com 108 combinações na matriz | O quadro cresce de 168 para 1568 px de altura em ~60 ms; nenhuma tarefa longa. |
| 201 componentes | Nunca mais de 64 `<iframe>`; todos medidos em ~6,1 s; 58 fps; uma tarefa longa de 103 ms; heap ~228 MB no pico. |

O que segura esses números:

- **Só monta o que está perto da vista**: a vista mais meia vista de margem
  para cada lado.
- **Não monta o que não dá para ler**: quadro com menos de 24 px na tela fica
  como retângulo com o nome. Em zoom baixo o canvas é um mapa.
- **Teto de 64 documentos vivos**, 4 carregando por vez. Passou do teto,
  desmonta o mais distante — nunca o aberto nem o que está em uso.
- **Quem já foi medido guarda o tamanho** (no navegador, por largura de
  viewport): na segunda visita o arranjo já nasce certo, sem montar tudo.
- **Vagas reservadas para medir.** Com mais quadros que o teto, parte das
  vagas fica para quem ainda não tem tamanho; sem isso o resto do catálogo
  nunca era medido.
- **A câmera é um `transform` só**, escrito direto no elemento, fora do React;
  o React só recalcula quem monta ~8 vezes por segundo.

O que os números não dizem: não medem o tempo de raster do compositor, não
foram tirados em máquina fraca nem em produto com previews pesados (imagem,
gráfico, fonte grande). O teto e a margem são constantes no código, e o lugar
de ajustar é um só (`board/mounts.ts`).

O peso no bundle do motor: +28 kB minificado (+10,7 kB em gzip) de JavaScript
e +0,6 kB em gzip de CSS. Não há carregamento sob demanda: o canvas vem junto
mesmo para quem nunca o abre.

### O tamanho do quadro de componente

O preview de um componente não declara tamanho, e a decisão foi não pedir:
nenhum preview existente muda. Dentro de um quadro do canvas, o `FrameView`
embrulha o preview num bloco com a largura do conteúdo (`width: fit-content`),
mede com `ResizeObserver` e avisa o chrome (`size`); o chrome recorta o
`<iframe>` na caixa medida. O documento continua com a largura do viewport
escolhido (1280 em "Ajustar"), então media queries do preview continuam valendo.

Dois casos em que a medida não é a esperada, e o que acontece:

- **Preview de largura fluida** (`width: 100%`, grade que preenche a linha):
  dentro do bloco, ele toma a largura do próprio conteúdo, até a do viewport.
  Pode sair mais estreito que na visão de um item, onde tem o documento todo.
- **Preview sem largura própria** (uma barra, um divisor, ou tudo em
  `position: absolute`): mede menos de 24 px, e o bloco passa a ter 480 px, ou
  o viewport se for menor. É o caso em que um campo opcional de tamanho no
  `ComponentPreview` faria sentido — não foi criado porque nenhum produto
  pediu.

**Em uso, o quadro de componente abre até o viewport inteiro** e cobre os
vizinhos enquanto alguém interage. É o que deixa um menu, uma dica ou um
diálogo do componente terem onde aparecer. O custo é o salto visual ao entrar.
Ver "O que pede decisão".

### Navegar dentro de um quadro de tela

No canvas de telas, a UI do produto em uso pode levar a outra tela. O chrome
adota a navegação como sempre: a URL muda, a seleção e a câmera vão para o
quadro da outra tela, e quem estava usando continua usando, agora lá. O quadro
de origem volta ao endereço dele.

Um detalhe que custou caro para achar: o navegador guarda, em cada entrada do
histórico, o endereço de **cada** `<iframe>` da página. Sem cuidado, o "voltar"
devolvia o quadro de origem à tela seguinte, o chrome adotava de novo, e o
histórico entrava em laço. O canvas corrige o endereço do quadro de origem
(`history.replaceState` dentro dele) antes de o chrome criar a entrada nova.
Existe teste e2e para voltar e avançar.

### Ligações entre telas (ficam para depois)

O pedido separou: fluxos desenhados — setas, ordem, ramificação — são um
segundo momento. Nada foi implementado. O que foi pensado, para não fechar a
porta:

- **De onde viria a ligação.** Três fontes possíveis, da mais barata à mais
  cara: (a) a ordem das rotas dentro do `group`, que já existe e hoje vira a
  ordem dos quadros na linha; (b) um campo opcional na rota dizendo para onde
  ela leva; (c) as navegações que o motor já observa (`navigate` do quadro)
  enquanto alguém usa o produto. A (b) é contrato novo e passa pelos três
  critérios; a (c) não pede nada do produto, mas só conhece o que foi clicado.
- **Onde seria desenhada.** Numa camada do plano, abaixo dos quadros: o arranjo
  já devolve o retângulo de cada item por id, e é tudo de que uma seta precisa.
- **O que o modelo atual não impede.** Posição é por id de rota; a linha por
  fluxo é só o arranjo automático, e quem arrasta sai dela. Nada assume que um
  fluxo é uma linha reta.
- **O cuidado com a 0013.** Ela proíbe camada entre rota e cenário. Uma seta é
  uma relação entre rotas, não uma camada — mas "jornada" entrando pela porta
  dos fundos é o risco, e a decisão que criar ligações precisa dizer por que
  não é isso.

## Os gestos: o que foi estudado e o que o motor faz

A referência foi o canvas do Figma, que quem pediu usa todo dia. **O
comportamento de referência abaixo vem da documentação pública e do uso; as
constantes (ganho da roda, curva de animação) não foram medidas no produto de
referência** — as do motor foram ajustadas a olho e estão num lugar só
(`board/camera.ts`). Paridade aqui é de comportamento: nenhum ícone, cor ou
texto foi copiado, e o chrome continua preto e branco.

Como cada linha foi conferida: **N** = no navegador, com entrada de verdade
(e2e do template em Chromium, build de produção, ou à mão no preview);
**J** = só em jsdom.

| Gesto | Referência | O que o motor faz | Conf. | Ficou de fora |
| --- | --- | --- | --- | --- |
| Rolar (roda ou dois dedos) | Move a vista nos dois eixos | Igual; a página não rola | N | — |
| Espaço + arrastar | Mão temporária; cursor de mão | Igual (cursor aberto e fechado) | N | Ferramenta de mão fixa (tecla H) |
| Botão do meio + arrastar | Move a vista | Igual | N | — |
| Inércia do pan | A do sistema, vinda do trackpad | A do sistema; nenhuma sintética | N | Inércia ao soltar um arrasto com mouse |
| Pinça no trackpad | Zoom no ponto do cursor | Igual (chega ao navegador como roda com Ctrl) | N¹ | — |
| Cmd/Ctrl + rolar | Zoom no ponto do cursor | Igual; o zoom da página é cancelado | N | — |
| `+` e `-` | Aproxima e afasta em passos | Potências de dois (…50, 100, 200…) | N | Ferramenta de zoom (tecla Z, clique e área) |
| Shift+0 | Zoom em 100% | Igual | N | — |
| Shift+1 | Enquadra tudo | Igual, sem passar de 100% e sem pôr nada sob a barra do canvas | N | — |
| Shift+2 | Enquadra a seleção | Igual, sem passar de 100% | J | — |
| Limites de zoom | Muito largos | 2% a 800% | J | Acima de 800%: a UI é DOM, não vetor |
| Clique | Seleciona; nome do quadro em destaque | Seleciona e abre o item | N | — |
| Shift + clique | Soma ou tira da seleção | Igual | N | — |
| Arrastar no vazio | Laço de seleção | Igual; pega o que o laço toca | N | Laço só do que fica inteiro dentro |
| Esc | Limpa a seleção | Sai do quadro em uso; depois, limpa | N | — |
| Cmd/Ctrl+A | Seleciona tudo | Igual | J | — |
| N e Shift+N | Próximo quadro e anterior | Igual, e a câmera acompanha | N | — |
| Contorno e nome | Espessura e tamanho constantes na tela | Igual; abaixo de 20% o nome encolhe com o plano | N | — |
| Arrastar um quadro | Move; vários se vários selecionados | Igual; limiar de 4 px | N | Guias, encaixe e distâncias |
| Shift ao arrastar | Prende a um eixo | Igual | J | — |
| Setas | 1 px; com Shift, 10 px | Igual | J | Passo configurável |
| Arrastar até a borda | A vista anda junto | — | — | Pan automático na borda |
| Alt + arrastar, apagar, redimensionar | Duplica, apaga, redimensiona | — | — | O quadro é do registro: não se cria, apaga nem redimensiona |
| Duplo clique / Enter | Entra no quadro | Entra para **usar** a UI do produto | N | Selecionar camadas dentro do quadro |
| Rolar sobre um quadro em uso | — | A rolagem é do produto: a tela rola | N | Mover o canvas sem sair do quadro (Cmd/Ctrl + rolar ainda dá zoom) |
| Animação da câmera | Curta, ao enquadrar | 180 ms, desaceleração cúbica; nenhuma com `prefers-reduced-motion` | N | — |
| Toque (dois dedos na tela) | — | — | — | Multitoque: só mouse, trackpad e teclado |

¹ Conferido com roda + Ctrl, que é como o Chromium entrega a pinça. A pinça
física num trackpad não foi exercitada por automação, e o caminho do Safari
(`gesturestart`/`gesturechange`) foi escrito e não foi testado em Safari.

## Acesso

- O canvas é uma região focável (`role="application"`, com nome), e o quadro
  selecionado é o `aria-activedescendant` dela. Cada quadro é um grupo com o
  nome do item.
- Tudo o que o ponteiro faz tem teclado: andar pelos quadros, selecionar,
  mover, entrar, sair, zoom e enquadrar. A lista de gestos abre por um botão
  da barra do canvas.
- Entrar e sair de um quadro e o tamanho da seleção são anunciados numa região
  viva.
- Fora de uso, o Tab não entra nos quadros: 55 documentos na ordem de
  tabulação seriam uma armadilha.
- `prefers-reduced-motion` tira a animação da câmera.
- **Não verificado:** leitor de tela de verdade. `role="application"` desliga
  os atalhos de leitura dentro da região, e é uma escolha que pede teste com
  quem usa — a lista da lateral continua sendo o caminho que não depende do
  canvas.

## Os três critérios

1. **Dois produtos — não comprovado.** Um produto pediu. O que há a favor: o
   canvas não é capacidade de um domínio, é outra forma de mostrar o que o
   registro já tem, e nenhum produto conseguiria fazê-lo fora do motor — o
   centro é do chrome.
2. **Zero aparência — passa, com uma ressalva.** O canvas é chrome: preto e
   branco, sem tema por produto. A ressalva é que o arranjo automático decide
   distâncias entre quadros (80, 120, 320 px) — é anatomia do chrome, não do
   produto, mas é o tipo de número que alguém vai querer mudar.
3. **Zero domínio — passa.** O vocabulário é quadro, câmera, seleção, arranjo.

## O que pede decisão

1. **Aceitar o canvas no motor**, dado o critério 1.
2. **O quadro de componente em uso abrir até o viewport.** A alternativa é
   ficar do tamanho do conteúdo e deixar o que transborda (menu, dica) cortado
   — mais calmo, e errado para todo componente que abre algo.
3. **O teto de 64 documentos e a margem de meia vista.** São palpites que os
   números acima sustentam num notebook; um produto com previews pesados pode
   pedir menos.
4. **Tipo `BoardKind` fora do `index.ts`.** `ControlsState` ganhou `canvas` e
   `camera`, opcionais; o tipo do valor não foi exportado para não crescer o
   compromisso de versão. Quem precisar escreve `ControlsState["canvas"]`.
5. **Arranjo num arquivo versionado.** Hoje a posição é de cada navegador. Um
   arranjo do time — commitado no produto, igual para todos — é a evolução
   natural e é contrato novo. Fica como ideia.
6. **Dependência.** A decisão foi não adicionar; a comparação está abaixo para
   quem quiser rever.

### Bibliotecas consideradas

Tamanhos em ordem de grandeza, de memória da documentação de cada uma, não
medidos aqui.

| Opção | O que resolveria | Custo |
| --- | --- | --- |
| Biblioteca de pan e zoom (só câmera) | Roda, pinça, limites, animação | Dezenas de kB e uma dependência de runtime para ~150 linhas de geometria que o motor agora testa. Não resolve seleção, arrasto nem `<iframe>`. |
| Biblioteca de grafo de nós | Câmera, seleção, arrasto, e setas prontas para os fluxos | Centenas de kB com as dependências dela; traz estilo próprio, que teria de ser anulado para o chrome continuar preto e branco; o modelo de nó não conhece `<iframe>` que engole evento. Volta a fazer sentido **se** as ligações entre telas entrarem. |
| Biblioteca de quadro branco completa | Tudo, inclusive desenho livre | Megabytes, licença com condições de uso comercial, e uma interface inteira que não é a do motor. |

A regra do repositório — `react` e `react-dom` como peers e nada mais — pesou
mais que o ganho: o que o canvas precisa é pouco e é específico (quadros que
são documentos), e ficou em ~1.900 linhas, com teste.

## Consequências

- Parâmetros novos na URL, só do chrome (não chegam ao quadro): `canvas` e
  `cam`.
- Mensagens novas no protocolo do quadro: `size`, `zoom` e `exit`. Só são
  enviadas por um quadro que está num canvas; a visão de um item não muda.
- `ControlsState` ganha `canvas?` e `camera?`. Nenhum campo novo em
  `ProductDefinition`, `RouteDefinition` ou `ComponentPreview`.
- Rótulos novos em `labels.board`, com padrão em pt-BR e en-US e
  sobrescrevíveis. Quem monta um objeto `Labels` inteiro precisa incluí-los.
- Classes novas do chrome, todas `ds-board…`; nenhuma regra alcança a UI do
  produto.
- Um preview de componente passa a poder rodar dentro de um bloco
  `fit-content` (só no canvas). Preview que dependia de ocupar a largura do
  documento sem declarar largura pode sair mais estreito no canvas do que na
  visão de um item.
- `localStorage` ganha `ds:board:<produto>:components` e `…:screens`.
