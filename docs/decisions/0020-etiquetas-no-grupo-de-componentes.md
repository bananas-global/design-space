# 0020 — Etiquetas no grupo de componentes

**Data:** 2026-12-18
**Status:** proposta — implementada, ainda não publicada; a aceitação cabe a
quem mantém o motor (ver "Os três critérios")
**Proposta por:** nicolas-qa
**Decidido por:** a decidir

## Contexto

Na aba Componentes, o grupo é um texto: `ComponentPreview.group`. O cabeçalho
do grupo mostra esse texto e a contagem.

Um produto que cataloga um design system agrupa os componentes por duas coisas
ao mesmo tempo: a que biblioteca pertencem e em que situação estão — conferido,
em revisão. Como o grupo só aceita um texto, as duas coisas foram para dentro
dele, coladas por um ponto mediano: "Biblioteca · em revisão", "Biblioteca ·
conferido". O cabeçalho passou a mostrar duas informações de natureza diferente
com o mesmo peso, e quem lê precisa desmontar o texto para saber qual é o nome
e qual é a situação.

O chrome já desenha um dado curto ao lado do nome do grupo: a contagem, numa
etiqueta. Faltava o produto poder dizer os outros.

## Decisão

Compatível — o campo é opcional:

1. **`ComponentPreview.groupTags?: string[]`.** Textos curtos que aparecem ao
   lado do nome do grupo no cabeçalho, cada um numa etiqueta, na ordem
   declarada, antes da contagem.
2. **As etiquetas fazem parte da identidade do grupo.** Dois componentes ficam
   na mesma seção quando têm o mesmo `group` e as mesmas `groupTags`, na mesma
   ordem. Mesmo nome com etiquetas diferentes são seções diferentes, cada uma
   recolhida por conta própria.
3. **O motor não interpreta o texto e não dá cor a ele.** A etiqueta é a mesma
   cápsula sem cor da contagem. Não existe tipo de etiqueta, nem nível, nem
   legenda.
4. **A busca acha pelo texto da etiqueta**, como já acha pelo nome do grupo.
5. **Em Informações, o grupo do componente aparece com as etiquetas.**
6. **O nome acessível do cabeçalho e a dica dizem o grupo inteiro**: nome e
   etiquetas, separados por vírgula.

### Por que na identidade do grupo, e não um registro de grupos

A alternativa era declarar os grupos à parte (`{ name, tags }` no produto) e
manter `group` como referência pelo nome. Aí duas seções com o mesmo nome e
situações diferentes não existem: o produto teria que inventar dois nomes, e
voltaria a escrever a situação dentro do nome. Com as etiquetas no componente,
o grupo continua sendo o que sempre foi — o que os componentes dizem que é —, e
não aparece uma segunda lista para manter em sincronia.

### Por que texto livre, e não `status`

A [0011](0011-revoga-a11y-e-ciclo-de-vida.md) tirou do motor o ciclo de vida:
`status`, legendas e contagens por status. Esta decisão não o traz de volta. O
motor não sabe o que a etiqueta significa, não filtra por ela, não conta por
ela e não a colore; é um texto ao lado de outro. O que o texto diz — situação,
plataforma, versão — é do produto.

### Por que sem cor

O chrome é preto e branco para todos
([0012](0012-chrome-unico-telas-como-rotas-e-iframe.md)). Uma etiqueta
"em revisão" amarela seria cor de produto no chrome. Quem quer a situação
colorida a desenha dentro do quadro, que é do produto.

## Os três critérios

O `AGENTS.md` exige os três ao mesmo tempo. Esta decisão **não passa no
primeiro**, e o texto abaixo existe para quem mantém o motor decidir com isso à
vista.

1. **Dois produtos — não comprovado.** Só um produto pediu. Não houve
   levantamento nos outros, e nenhum segundo produto escreveu situação dentro
   do nome do grupo de forma independente. Pela regra, é antecipação. O que há
   a favor: o contorno no produto é o próprio problema — o único lugar onde o
   produto consegue pôr o dado é dentro do nome —, e o cabeçalho é do chrome,
   onde o produto não desenha nada.
2. **Zero aparência — passa, com uma ressalva.** A etiqueta é a cápsula que o
   chrome já usa na contagem; o produto só entrega o texto. A ressalva: o campo
   dá ao produto um lugar novo para escrever no chrome, e texto longo ali
   disputa espaço com o nome. Sem espaço, o cabeçalho encolhe a etiqueta, com
   reticências, mais do que o nome.
3. **Zero domínio — passa.** O vocabulário é grupo e etiqueta. Os exemplos do
   motor são "estável" e "em revisão".

## Consequências

- Produto que não declara `groupTags` não muda em nada.
- O valor de `collapsed` da navegação passa a ser a identidade do grupo (nome e
  etiquetas), não só o nome. É estado em memória; nada persiste.
- `groupTags` que não é uma lista de textos não vazios é erro de validação.
- A descrição do PR não muda: ela lista componente e origem.

## Fora desta decisão

- **Fluxos de telas (`route.group`).** O cabeçalho é o mesmo componente, mas
  nenhum caso pediu etiqueta em fluxo.
- **Etiqueta por item** (um componente da lista com a própria etiqueta) e
  **etiqueta em título de cartão** do painel.
- **Filtro ou ordenação por etiqueta.**

## Alternativas descartadas

- **Contornar no produto**, renomeando os grupos para só a situação. Resolve o
  separador e perde o nome; e some assim que o produto tiver duas bibliotecas.
- **Partir o texto de `group` num separador combinado.** Faria um caractere do
  nome ter significado para o motor, e quebraria quem já o usa no nome.
