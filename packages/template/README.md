# Design Space — template

Molde de novos Design Spaces. Um Design Space é a representação viva, navegável e
executável da experiência pretendida de um produto: UI real em React, cenários
controlados, dados sintéticos, regras, personas e documentação em um ambiente
compartilhável por link.

Este template **inicia** um repositório novo. Ele não atualiza projeto existente:
o que evolui continuamente é o motor, distribuído como pacote versionado
(`@brucesantos/design-space`).

## Começar

```bash
pnpm install
pnpm dev
```

A porta é derivada do nome em `package.json`, então é sempre a mesma para este
projeto e não colide com outros Design Spaces abertos ao mesmo tempo.

Abra a raiz: ela abre a primeira tela. À esquerda ficam **Telas** e
**Componentes**; à direita, as **Variações** da tela aberta e as
**Informações** para implementar. Cada variação abre por URL própria. A
descrição de cada PR é escrita pelo `design-space-pr` a partir do registro: ver
`docs/handoff.md`.

## Criar um produto a partir deste template

1. Copie o diretório para um repositório novo, `<produto>-design-space`.
2. Troque `name` no `package.json` — isso muda a porta de dev automaticamente.
3. Troque a dependência do motor de `workspace:*` para a versão publicada
   (`^0.9.0`). `workspace:*` só resolve dentro do monorepo do motor: fora dele, o
   `pnpm install` falha.
4. Substitua os tokens em `src/tokens/tokens.css` pela identidade do cliente.
5. Reescreva `src/app/catalog.ts` com o vocabulário do cliente e ajuste as rotas
   em `src/app/product.ts`. Cada rota é uma tela — dê a ela um `name` e, se for
   parte de um fluxo, um `group`. As variações da tela são controles por
   componente (`controls`, ver `queueControls`), e os cenários da rota são
   atalhos para combinações deles.
6. Substitua domínio, personas, fixtures, regras e cenários.
7. Escreva `docs/product.md` e o primeiro registro em `docs/decisions/` — só o que
   for específico deste produto. As decisões do modelo já estão no repositório do
   motor e não devem ser copiadas para cá.
8. Se o time do cliente revisa em outro idioma, traduza o chrome do motor em
   `theme.labels`, em `src/app/product.ts`. O template usa `EN_US_LABELS`; o
   padrão do motor continua em português.
9. Escolha a hospedagem, se for haver alguma: `pnpm setup:hosting vercel`. O padrão
   é nenhuma. Ver [Hospedagem](#hospedagem).

## Estrutura

```
src/
├── app/           # catalog.ts (especificação) e product.ts (integração com o motor)
├── components/    # componentes exclusivos e catálogo visual deste produto
├── screens/       # composições de tela
├── scenarios/     # cenários registráveis
├── fixtures/      # dados sintéticos e determinísticos
├── personas/      # papéis e permissões
├── rules/         # regras de negócio e sua implementação
├── contracts/     # tipos do domínio
└── tokens/        # identidade visual
docs/
├── product.md
├── handoff.md
└── decisions/
tests/
├── product.test.ts   # contrato de cenário e regras
└── e2e/              # jornadas Playwright, com a UI dentro do iframe do chrome
hosting/              # arquivos por provedor, instalados por escolha explícita
└── vercel/
```

## Qualidade

```bash
pnpm check      # typecheck + testes + build
pnpm test:e2e   # jornada real contra o preview publicado ou o build local
```

O que quebra o build de propósito:

- **Typecheck.** Contrato de componente e de cenário.
- **Contrato de cenário.** Fixture, persona, regra ou rota inexistente.
- **Regras de negócio.** Cada regra em `src/rules/` tem teste próprio.

Sem `PREVIEW_URL`, `pnpm test:e2e` roda `pnpm build` e serve o resultado com
`vite preview` na porta seguinte à do `pnpm dev`, que pode continuar aberto. Um
`pnpm preview` aberto ao mesmo tempo ocupa essa porta e faz o Playwright parar:
ele nunca reaproveita servidor, para não testar um build velho.

## Hospedagem

Escolha explícita, e o padrão é **nenhuma**:

```bash
pnpm setup:hosting          # nenhuma: só local
pnpm setup:hosting vercel   # publica preview e produção
```

Sem hospedagem, o Design Space roda por `pnpm dev` e a revisão acontece ao lado de
quem desenha ou por chamada com tela compartilhada. É um uso completo do modelo,
não uma versão reduzida: `env` fica `development` e o cabeçalho da revisão omite
branch e commit, e nada mais muda.

O que você perde é a revisão **assíncrona** e o link imutável por commit. Se a
revisão precisar citar uma versão exata, use o permalink do commit no Git.

`hosting/<provedor>/` guarda os arquivos que cada provedor exige. O script copia
para a raiz e para `.github/workflows/`, e remove o que o provedor anterior
instalou — então trocar de alvo não deixa resto.

### Vercel

`pnpm setup:hosting vercel` instala `vercel.json` e o workflow `deploy.yml`. Depois
falta o que só uma pessoa faz: criar o projeto na Vercel, gravar os secrets
`VERCEL_TOKEN`, `VERCEL_ORG_ID` e `VERCEL_PROJECT_ID` no GitHub e desligar Vercel
Authentication no preview.

Quem publica é o workflow, não a integração Git — no plano Pro a Vercel só publica
commit cujo autor é membro pago do time, e pelo token o autor deixa de importar. O
mesmo workflow grava o `build-info.json` que dá branch e commit ao cabeçalho da
revisão.

O preview fica **público, sem login**: quem tem o link abre e revisa, sem conta e
sem convite. `X-Robots-Tag: noindex, nofollow` mantém a URL clicável e fora de
busca — preview aberto não é preview indexado.

- **URL de branch** — revisão em andamento, sempre o último commit daquela branch.
- **URL de commit** — handoff e referência a uma versão exata. Imutável, então o
  que foi discutido não muda de conteúdo depois.

Se algum dia um projeto precisar ser fechado, saiba o que isso custa antes de
decidir: **Vercel Authentication exige que cada pessoa que revisa seja membro do
time na Vercel**, e no plano Pro seat é pago. Não é ligar uma chave — é passar a
administrar acesso, e é o oposto do que este ambiente existe para fazer.

## Revisão assíncrona

Quando o projeto usa Vercel, a Toolbar oferece threads ancoradas na página, com
status, para revisão assíncrona com PO e cliente. Ela exige conta para comentar.
O template não inclui, por enquanto, um coletor de feedback próprio no preview.

Todo cenário registrado aparece na navegação: o motor não tem estado de ciclo de
vida nem coleção de referências separada desde a 0.7.

A aba **Componentes** é alimentada por `ProductDefinition.components`. Cada item
aponta para um preview React local: o motor organiza e cria o deep link, mas
componente, conteúdo e aparência continuam exclusivos deste produto.

Fixtures de componente ficam junto do item em `src/components/catalog.tsx` e não
se misturam às fixtures de cenário em `src/fixtures/`. O exemplo `actions.buttons`
cobre padrão, preenchido, vazio, carregando, erro, desabilitado e conteúdo longo;
`feedback.status` demonstra que um componente antigo sem fixture continua válido.
Estado interativo efêmero, como foco ou modal aberto, permanece local ao preview.

As **propriedades** de um componente — variante, tamanho, estado — ficam em
`controls` do item, uma por controle, e se combinam: o painel Variações mostra um
campo para cada uma (um toggle quando os valores são `false` e `true`, um select
nos outros casos), o preview lê os valores em `controls`, e a URL leva só o
que difere do padrão (`?component=actions.buttons&c.variant=danger&c.size=lg`).
`actions.buttons` declara Variante e Tamanho ao lado das fixtures: a fixture
traz o conteúdo, o controle traz a propriedade.

Cada campo tem também "todos os valores" (`c.<id>=*` na URL), e o botão
**Ver matriz completa**, no cabeçalho da seção do componente, põe todos os
controles nela de uma vez. O preview recebe em `freeControls` os ids dos controles que estão assim e
desenha as combinações — veja `casesOf` em `src/components/catalog.tsx`, que
combina as opções deles e mantém os demais no valor de `controls`. Para um
controle abrir já em "todos os valores", declare `default: "*"` nele.

Um item de `controls` também pode ser um **grupo**, que dá título a um bloco de
controles e vira uma seção própria no painel. `actions.buttons` tem um:
"Visualização", com o controle Fundo tingido, que não é propriedade do botão e
sim de como vê-lo. O grupo declara `matrix: false`, então **Ver matriz completa** o
deixa onde está — a matriz são as combinações das propriedades. O preview não
sabe de grupo: `controls.tinted` chega no mesmo mapa plano.

Para entrega à engenharia, `HandoffScope` limita por URL os cenários, padrões de
rota e componentes autorizados. O motor aplica a allowlist a telas, variações,
busca e catálogo visual e bloqueia tentativas fora do recorte. O modelo está em [`docs/handoff.md`](docs/handoff.md). Esse mecanismo é
foco de UX, não isolamento: preview que precisa ocultar o catálogo exige build
separado ou autenticação/autorização próprias.

O chrome é o do motor, preto e branco, igual em todo produto; o template o usa em
en-US. O tema claro/escuro do chrome segue o sistema, é independente do tema do
produto e viaja no deep link como `appearance=`.

A UI do produto roda num `<iframe>` com a largura do viewport escolhido, então
media queries (`md:`, `lg:`) respondem como em produção — não use container
queries para contornar o palco. Nos testes de ponta a ponta, a UI fica em
`page.frameLocator(FRAME_SELECTOR)`, de `@brucesantos/design-space/testing`.

## Ver também

- [`AGENTS.md`](AGENTS.md) — instruções e guardrails para agentes de IA.
- [`docs/product.md`](docs/product.md) — visão, vocabulário e personas.
- [`docs/handoff.md`](docs/handoff.md) — modelo de entrega para engenharia.
- [`docs/decisions/`](docs/decisions/) — decisões **deste produto**. As do modelo
  vivem no [repositório do motor](https://github.com/bananas-global/design-space/tree/main/docs/decisions).
