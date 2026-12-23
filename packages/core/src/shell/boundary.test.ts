import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";


/**
 * Trava da fronteira visual do motor.
 *
 * Desde a 0.8 a UI do produto roda num `<iframe>`, então o CSS do chrome não
 * alcança o produto por herança. Continua alcançando por outro caminho: o mesmo
 * bundle carrega `shell.css` também no documento do quadro. A garantia é que
 * todo seletor comece em `.ds-` — no quadro não existe elemento `ds-` fora do
 * estado vazio, então nada casa.
 *
 * No sentido inverso, o CSS global do produto também carrega no documento do
 * chrome. Por isso `.ds-root` precisa definir fundo, fonte e cor por conta
 * própria, em vez de herdar do `body` que o produto estilizou.
 *
 * O teste lê o CSS como texto de propósito: não existe unidade de React que
 * pegue isso.
 */

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "shell.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** Corpo de uma regra CSS, pelo seletor exato. */
function ruleBody(selector: string): string {
  const index = css.indexOf(`${selector} {`);
  if (index === -1) throw new Error(`Regra não encontrada: ${selector}`);
  const start = css.indexOf("{", index);
  return css.slice(start, css.indexOf("}", start));
}

/** Propriedades declaradas em uma regra, ignorando custom properties. */
function declaredProperties(selector: string): string[] {
  return ruleBody(selector)
    .split(";")
    .map((declaration) => declaration.split(":")[0]?.trim() ?? "")
    .filter((property) => property.length > 0 && !property.startsWith("--"))
    .map((property) => property.replace(/^\{\s*/, ""));
}

/** Todos os seletores do arquivo, um por item de lista, sem at-rules. */
function selectors(): string[] {
  return [...css.matchAll(/([^{}]+)\{/g)]
    .map((match) => match[1]!.trim())
    .filter((selector) => selector.length > 0 && !selector.startsWith("@"))
    .flatMap((selector) => splitSelectorList(selector));
}

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of selector) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

describe("fronteira visual", () => {
  it("todo seletor começa numa classe `ds-`", () => {
    const offenders = selectors().filter((selector) => !selector.startsWith(".ds-"));
    expect(offenders, "Seletor fora do escopo do chrome alcança o documento do quadro.").toEqual([]);
  });

  it("não existe regra em `:root`, `html`, `body` nem `*` solto", () => {
    expect(css).not.toMatch(/(^|[\s,}])(:root|html|body)\b[^{]*\{/m);
    expect(selectors().filter((selector) => selector.startsWith("*"))).toEqual([]);
  });

  it("toda classe e toda custom property são prefixadas", () => {
    const classes = [...css.matchAll(/\.([a-zA-Z][\w-]*)/g)]
      .map((match) => match[1]!)
      .filter((name) => !name.startsWith("ds-"));
    expect([...new Set(classes)]).toEqual([]);

    // Declaração de custom property: começa a linha ou vem depois de `{`/`;`.
    // Um seletor como `.ds-item--stacked::before` não é declaração.
    const properties = [...css.matchAll(/(?:^|[{;])\s*(--[\w-]+)\s*:/gm)]
      .map((match) => match[1]!)
      .filter((name) => !name.startsWith("--ds-"));
    expect([...new Set(properties)]).toEqual([]);
  });

  it("`.ds-root` cobre a janela com fundo, fonte e cor próprios", () => {
    const declared = declaredProperties(".ds-root");
    for (const property of ["position", "inset", "background", "color", "font-family", "font-size"]) {
      expect(declared, property).toContain(property);
    }
  });

  it("os elementos do chrome voltam ao padrão antes do estilo do chrome", () => {
    expect(ruleBody(".ds-root :where(*:not(svg, svg *))")).toContain("all: revert");
  });

  it("claro e escuro usam os tokens preto e branco combinados", () => {
    const light = ruleBody(".ds-root");
    expect(light).toContain("--ds-bg: #ffffff");
    expect(light).toContain("--ds-fg: #0a0a0a");
    expect(light).toContain("--ds-muted: #737373");
    expect(light).toContain("--ds-border: #e5e5e5");
    expect(light).toContain("--ds-surface: #fafafa");
    expect(light).toContain("--ds-radius: 8px");
    expect(light).toContain("--ds-tint: rgb(10 10 10 / 0.1)");
    expect(light).toContain("--ds-selected: rgb(10 10 10 / 0.06)");
    expect(light).toContain("--ds-tint-hover: rgb(10 10 10 / 0.04)");
    expect(light).toContain("--ds-fs: 13px");
    expect(light).toContain("--ds-fs-sm: 12px");

    const dark = ruleBody('.ds-root[data-appearance="dark"]');
    expect(dark).toContain("--ds-bg: #0a0a0a");
    expect(dark).toContain("--ds-fg: #fafafa");
    expect(dark).toContain("--ds-muted: #a3a3a3");
    expect(dark).toContain("--ds-border: #262626");
    expect(dark).toContain("--ds-surface: #171717");
    expect(dark).toContain("--ds-tint: rgb(250 250 250 / 0.12)");
    expect(dark).toContain("--ds-selected: rgb(250 250 250 / 0.09)");
    expect(dark).toContain("--ds-tint-hover: rgb(250 250 250 / 0.06)");
  });

  it("toda custom property declarada é usada em alguma regra", () => {
    const declared = new Set([...css.matchAll(/(?:^|[{;])\s*(--ds-[\w-]+)\s*:/gm)].map((match) => match[1]!));
    const unused = [...declared].filter((name) => !css.includes(`var(${name})`));
    expect(unused, "Token declarado e nunca lido confunde quem lê o CSS.").toEqual([]);
  });

  it("a única cor além do preto, branco e cinzas é o vermelho do diagnóstico", () => {
    const colors = [...css.matchAll(/#([0-9a-f]{3,8})\b/gi)].map((match) => match[1]!.toLowerCase());
    const chromatic = colors.filter((hex) => {
      const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex.slice(0, 6);
      const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
      return !(r === g && g === b);
    });
    expect([...new Set(chromatic)].sort()).toEqual(["dc2626", "f87171"]);
    expect(ruleBody(".ds-diagnostics__trigger[data-level=\"error\"]")).toContain("var(--ds-danger)");
  });

  it("campo é fundo do chrome com borda no tom; o tom cheio fica para o que está selecionado", () => {
    const field = ruleBody(".ds-input,\n.ds-select");
    expect(field).toContain("background: var(--ds-bg)");
    expect(field).toContain("border: 1px solid var(--ds-tint)");
    // Nenhuma regra de campo volta a preencher com o tom de seleção.
    const filled = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(
      ([, selector, body]) =>
        /\.ds-(input|select)\b/.test(selector!) && /background(-color)?:\s*var\(--ds-tint\)/.test(body!),
    );
    expect(filled.map(([, selector]) => selector!.trim())).toEqual([]);
  });

  it("o select usa o chevron do chrome, e o foco de campo é borda cheia com halo no tom", () => {
    expect(css).toMatch(/\n\.ds-select \{[^}]*appearance: none/);
    expect(ruleBody(".ds-select-wrap > .ds-icon")).toContain("pointer-events: none");
    const focus = ruleBody(".ds-input:focus-visible,\n.ds-select:focus-visible");
    expect(focus).toContain("border-color: var(--ds-fg)");
    expect(focus).toContain("box-shadow: 0 0 0 3px var(--ds-tint)");
  });

  it("o chrome não força maiúscula: aba e título de seção são em caixa normal", () => {
    expect(css).not.toContain("text-transform");
    expect(ruleBody(".ds-tab")).not.toContain("letter-spacing");
    // O título de seção se separa do rótulo de campo por peso e cor.
    for (const selector of [".ds-section__title", ".ds-group-section__title"]) {
      expect(ruleBody(selector)).toContain("color: var(--ds-fg)");
      expect(ruleBody(selector)).toContain("font-weight: 600");
      expect(ruleBody(selector)).not.toContain("opacity");
    }
  });

  it("o cabeçalho de grupo fica preso no topo da lista, com fundo opaco por baixo", () => {
    const head = ruleBody(".ds-group-section__head");
    expect(head).toContain("position: sticky");
    expect(head).toContain("top: 0");
    expect(ruleBody(".ds-group-section__head::before")).toContain("background: var(--ds-bg)");
    // Etiqueta do chrome não tem cor: borda no tom, fundo de superfície.
    const tag = ruleBody(".ds-tag");
    expect(tag).toContain("border: 1px solid var(--ds-tint)");
    expect(tag).toContain("background: var(--ds-surface)");
  });

  it("o rótulo da aba só é visível na aberta; fora dela sai da vista sem sair do nome acessível", () => {
    const hidden = ruleBody('.ds-tab:not([aria-selected="true"]) .ds-tab__label');
    expect(hidden).toContain("clip: rect(0 0 0 0)");
    // `display: none` tiraria o rótulo do nome acessível da aba.
    expect(hidden).not.toContain("display");
    // A aberta ocupa a largura que sobra; a outra é um quadrado do tamanho de um controle.
    expect(ruleBody(".ds-tab")).toContain("min-width: var(--ds-control-h)");
    expect(css).toMatch(/\n\.ds-tab\[aria-selected="true"\] \{\s*flex: 1;/);
  });

  it("seção do painel não tem moldura: a caixa é o select", () => {
    const section = declaredProperties(".ds-vcard");
    for (const property of ["border", "border-radius", "padding", "background"]) {
      expect(section, property).not.toContain(property);
    }
    // O título fica no centro da linha do cabeçalho, alinhado com a ação e a
    // seta: o seletor precisa vencer o respiro de `.ds-section__title`.
    expect(ruleBody(".ds-section__title.ds-vcard__title")).toContain("padding: 0");
    expect(selectors()).not.toContain(".ds-vcard__title");
    // A ação da seção é um botão pequeno que não aumenta a linha do título.
    const action = ruleBody(".ds-vcard__action.ds-btn");
    expect(action).toContain("height: 24px");
    expect(action).toContain("margin: -2px 0");
  });

  it("nas Informações, o rótulo quebra dentro da coluna dele em vez de invadir o valor", () => {
    expect(ruleBody(".ds-def")).toContain("grid-template-columns: 96px minmax(0, 1fr)");
    const term = ruleBody(".ds-def dt");
    expect(term).toContain("min-width: 0");
    expect(term).toContain("overflow-wrap: anywhere");
  });

  it("linha de lista tem 32px; controle continua com 36px", () => {
    const root = ruleBody(".ds-root");
    expect(root).toContain("--ds-control-h: 36px");
    expect(root).toContain("--ds-row-h: 32px");
    // Item e cabeçalho de grupo são linhas; aba e campo de busca são controles.
    expect(ruleBody(".ds-item")).toContain("min-height: var(--ds-row-h)");
    expect(ruleBody(".ds-group-section__head")).toContain("min-height: var(--ds-row-h)");
    expect(ruleBody(".ds-tab")).toContain("height: var(--ds-control-h)");
    expect(ruleBody(".ds-input.ds-search__input")).not.toContain("height");
  });

  it("os itens de um grupo ficam à direita de uma linha-guia, sem traço por item", () => {
    const guide = ruleBody(".ds-group-section__head + .ds-items");
    expect(guide).toContain("border-left: 1px solid var(--ds-tint)");
    // A linha fica sob o centro da seta do cabeçalho: 6px de respiro + 6px.
    expect(guide).toContain("margin-left: 11px");
    // O único `::before` de item é o trecho da linha ao lado do item aberto:
    // existe em todo item do grupo, invisível, para poder aparecer aos poucos.
    expect([...new Set(selectors().filter((selector) => /\.ds-item\b.*::before/.test(selector)))]).toEqual([
      ".ds-group-section__head + .ds-items .ds-item::before",
      '.ds-group-section__head + .ds-items .ds-item[aria-current="true"]::before',
    ]);
    const mark = ruleBody(".ds-group-section__head + .ds-items .ds-item::before");
    expect(mark).toContain("background: var(--ds-fg)");
    expect(mark).toContain("opacity: 0");
    expect(ruleBody('.ds-group-section__head + .ds-items .ds-item[aria-current="true"]::before')).toContain(
      "opacity: 1",
    );
  });

  describe("movimento", () => {
    const MOTION = "@media (prefers-reduced-motion: no-preference) {";
    const start = css.indexOf(MOTION);
    const motion = css.slice(start);
    const transitions = [...motion.matchAll(/transition:\s*([^;]+);/g)].flatMap((match) =>
      match[1]!.split(",").map((part) => part.trim().replace(/\s+/g, " ")),
    );

    it("todo movimento mora num bloco só, que só vale para quem não pediu menos movimento", () => {
      expect(start).toBeGreaterThan(0);
      expect(css.split(MOTION)).toHaveLength(2);
      // O bloco é o fim do arquivo: nada depois dele escapa da condição.
      expect(motion.trimEnd().endsWith("\n}")).toBe(true);
      expect(motion).not.toMatch(/\n\}\n+[^\s}]/);
      // Antes dele, nenhum estado se move: troca na hora.
      expect(css.slice(0, start)).not.toMatch(/transition(-[a-z]+)?:|@starting-style \{|:active[^{]*\{[^}]*transform/);
      expect(transitions.length).toBeGreaterThan(0);
    });

    it("só anima cor, opacidade, filtro e transform — nada que refaça o layout", () => {
      const allowed = [
        "background-color",
        "border-color",
        "box-shadow",
        "color",
        "filter",
        "opacity",
        "text-decoration-color",
        "transform",
      ];
      for (const transition of transitions) expect(allowed).toContain(transition.split(" ")[0]);
      expect(css).not.toMatch(/transition:\s*all\b/);
    });

    it("nenhuma transição passa de 200ms, nem começa devagar", () => {
      for (const transition of transitions) {
        const [, duration, ...easing] = transition.split(" ");
        expect(Number.parseInt(duration!, 10)).toBeLessThanOrEqual(200);
        expect(duration).toMatch(/^\d+ms$/);
        expect(["ease", "var(--ds-ease-out)"]).toContain(easing.join(" "));
      }
      // O atraso existe num lugar só: a linha do redimensionador sob o ponteiro.
      expect(css.match(/transition-delay/g)).toHaveLength(1);
    });

    it("não há animação em laço nem por quadros-chave: entrada é `@starting-style`", () => {
      expect(css).not.toMatch(/@keyframes|animation(-[a-z]+)?:/);
      expect(motion.match(/@starting-style/g)!.length).toBeGreaterThan(0);
    });

    it("pressionar cede pouco, e movimento sob o ponteiro só existe com ponteiro de verdade", () => {
      const scales = [...motion.matchAll(/scale\(([\d.]+)\)/g)].map((match) => Number(match[1]));
      // Nada nasce do nada nem encolhe até sumir.
      for (const scale of scales) expect(scale).toBeGreaterThanOrEqual(0.5);
      const pressed = [...motion.matchAll(/:active[^{]*\{\s*transform: scale\(([\d.]+)\)/g)].map((match) =>
        Number(match[1]),
      );
      expect(pressed.length).toBeGreaterThanOrEqual(3);
      for (const scale of pressed) expect(scale).toBeGreaterThanOrEqual(0.93);
      // `:hover` que desloca fica atrás de `(hover: hover) and (pointer: fine)`.
      const fine = motion.indexOf("@media (hover: hover) and (pointer: fine) {");
      expect(fine).toBeGreaterThan(0);
      expect(motion.slice(0, fine)).not.toMatch(/:hover[^{]*\{[^}]*transform/);
    });

    it("durante a busca a lista não se move: muda a cada tecla", () => {
      const animated = selectors().filter((selector) => selector.endsWith(".ds-group-section__head + .ds-items"));
      expect(animated).toContain(".ds-sidebar__list:not([data-searching]) .ds-group-section__head + .ds-items");
    });
  });

  it("a barra de rolagem do chrome é estreita, sem trilho e no tom", () => {
    expect(ruleBody(".ds-scroll::-webkit-scrollbar")).toContain("width: 10px");
    expect(ruleBody(".ds-scroll::-webkit-scrollbar-track,\n.ds-scroll::-webkit-scrollbar-corner")).toContain(
      "background: transparent",
    );
    expect(ruleBody(".ds-scroll::-webkit-scrollbar-thumb")).toContain("background-color: var(--ds-tint)");
    // O padrão só entra onde os pseudo-elementos não existem; fora do
    // `@supports` ele os desligaria.
    expect(css).toMatch(/@supports not selector\(::-webkit-scrollbar\) \{\s*\.ds-scroll \{[^}]*scrollbar-width: thin/);
    expect(css.match(/scrollbar-width/g)).toHaveLength(1);
    // `scrollbar-color` herda: sem isto, a cor que o produto dá à barra da
    // própria janela chega às áreas do chrome e desliga os pseudo-elementos.
    expect(ruleBody(".ds-root")).toContain("scrollbar-color: auto");
  });

  it("todo select do painel tem o rótulo em cima; não existe mais rótulo escondido", () => {
    const field = ruleBody(".ds-vcard__field");
    expect(field).toContain("display: grid");
    expect(field).toContain("gap: 4px");
    expect(css).not.toContain("ds-vcard__field--labeled");
    expect(css).not.toContain("ds-visually-hidden");
  });

  it("toggle: três estados desenhados só com tokens, alvo de 24px e foco em volta do trilho", () => {
    expect(ruleBody(".ds-toggle")).toContain("height: 24px");
    expect(ruleBody(".ds-toggle__value")).toContain("height: 24px");
    expect(ruleBody(".ds-toggle__track")).toContain("background: var(--ds-tint)");
    expect(ruleBody('.ds-toggle[aria-checked="true"] > .ds-toggle__track')).toContain("background: var(--ds-fg)");
    // No meio a bolinha some e o traço aparece.
    expect(ruleBody('.ds-toggle[aria-checked="mixed"] > .ds-toggle__track::before')).toContain("opacity: 0");
    expect(ruleBody('.ds-toggle[aria-checked="mixed"] > .ds-toggle__track::after')).toContain("opacity: 1");
    // O anel sai do botão, que é invisível, e vai para o trilho.
    expect(ruleBody(".ds-toggle:focus-visible > .ds-toggle__track")).toContain("outline: 2px solid var(--ds-fg)");
    const colors = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter(([, selector]) => selector!.includes(".ds-toggle"))
      .flatMap(([, , body]) => [...body!.matchAll(/(?:background|color):\s*([^;]+)/g)].map((match) => match[1]!));
    expect(colors.filter((value) => value !== "none" && !value.startsWith("var(--ds-"))).toEqual([]);
  });

  it("o item que Enter abre na busca só fica marcado com o foco no campo", () => {
    const marked = selectors().filter((selector) => selector.includes("[data-candidate]"));
    expect(marked).toEqual([
      '.ds-sidebar:has(.ds-search__input:focus) .ds-item[data-candidate]:not([aria-current="true"])',
    ]);
    expect(ruleBody(marked[0]!)).toContain("background: var(--ds-tint-hover)");
  });

  it("`hidden` vale dentro do chrome, mesmo onde ele dá `display` próprio", () => {
    expect(ruleBody(".ds-root [hidden]")).toContain("display: none");
  });

  it("janela estreita: a barra passa a duas linhas, e a lateral fora do fluxo abre por cima com um véu", () => {
    const bar = ruleBody('.ds-root[data-narrow="true"] .ds-topbar');
    expect(bar).toContain("height: auto");
    expect(bar).toContain("grid-template-columns: minmax(0, 1fr) auto");
    const view = ruleBody('.ds-root[data-narrow="true"] .ds-topbar__view');
    expect(view).toContain("grid-row: 2");
    expect(view).toContain("flex-wrap: wrap");

    const floating = ruleBody('.ds-sidebar[data-floating="true"],\n.ds-panel[data-floating="true"]');
    expect(floating).toContain("position: absolute");
    // O véu fica abaixo da lateral aberta e acima do centro.
    expect(floating).toContain("z-index: 7");
    expect(ruleBody(".ds-scrim")).toContain("z-index: 6");
    expect(ruleBody(".ds-body")).toContain("position: relative");
    // Sem `@media`: quem decide é a largura medida, num lugar só (`layout.ts`).
    expect(css).not.toMatch(/@media[^{]*(min|max)-width/);
  });

  it("a dica é invertida, não recebe ponteiro, e só a primeira se anima", () => {
    const tip = ruleBody(".ds-tip");
    expect(tip).toContain("position: fixed");
    expect(tip).toContain("background: var(--ds-fg)");
    expect(tip).toContain("color: var(--ds-bg)");
    expect(tip).toContain("pointer-events: none");
    // A do vizinho, com uma já à vista, não tem estilo de entrada.
    expect(css).toMatch(/@starting-style \{\s*\.ds-tip:not\(\[data-instant\]\) \{/);
  });

  it("o atalho de teclado é desenhado como tecla, com borda e fundo próprios", () => {
    const key = ruleBody(".ds-kbd");
    expect(key).toContain("border: 1px solid var(--ds-tint)");
    expect(key).toContain("background: var(--ds-surface)");
  });

  it("seleção é por tom próprio, mais claro que o das bordas, com texto cheio", () => {
    expect(css).toMatch(
      /\.ds-item\[aria-current="true"\][^{]*\.ds-tab\[aria-selected="true"\]\s*\{\s*background: var\(--ds-selected\);\s*color: var\(--ds-fg\)/,
    );
    // O tom das bordas não preenche nada que se selecione.
    expect(css).not.toMatch(/\[aria-(current|selected|pressed|checked)="true"\][^{]*\{[^}]*background: var\(--ds-tint\)/);
  });
});

/**
 * Trava da fronteira de vocabulário.
 *
 * O motor carregava o domínio dos primeiros clientes nos comentários e nos testes
 * — convênio recusado, paciente menor de idade, guia — sem nenhum efeito em
 * runtime. O custo era outro: um agente que lê estes arquivos conclui que o motor
 * é de um setor específico e escreve como se fosse, e o exemplo de um cliente
 * aparece no repositório do concorrente dele.
 *
 * Exemplo em comentário e em teste é vocabulário genérico: solicitação, pedido,
 * cobrança. Nome de cliente, nunca.
 */
describe("fronteira de vocabulário", () => {
  const src = dirname(dirname(fileURLToPath(import.meta.url)));

  // Nome de cliente. O nome do estúdio não entra: ele assina o pacote, e o
  // problema nunca foi identificar quem fez — foi expor para quem.
  const CLIENTES = [/\bbloomy\b/i, /\bfinaya\b/i];

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) return sourceFiles(path);
      return /\.tsx?$/.test(entry) ? [path] : [];
    });
  }

  it("nenhum arquivo do motor nomeia um cliente", () => {
    const offenders = sourceFiles(src)
      .filter((path) => !path.endsWith("boundary.test.ts"))
      .filter((path) => CLIENTES.some((pattern) => pattern.test(readFileSync(path, "utf8"))))
      .map((path) => path.slice(src.length + 1));

    expect(
      offenders,
      "Nome de cliente citado no motor. Exemplo do motor usa vocabulário genérico.",
    ).toEqual([]);
  });

  it("nenhum documento publicado com o pacote nomeia um cliente", () => {
    // `README.md` e `CHANGELOG.md` vão dentro do tarball do npm, então são tão
    // públicos quanto o código — e foi num exemplo do README que o nome de um
    // cliente real apareceu.
    const pkg = dirname(src);

    const offenders = ["README.md", "CHANGELOG.md"].filter((file) =>
      CLIENTES.some((pattern) => pattern.test(readFileSync(join(pkg, file), "utf8"))),
    );

    expect(offenders, "Nome de cliente em documento publicado no npm.").toEqual([]);
  });
});
