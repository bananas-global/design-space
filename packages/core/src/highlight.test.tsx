/**
 * Destaque automático de ponta a ponta: `<DesignSpace>` em modo quadro, com o
 * gancho instalado antes do `react-dom`, como o produto faz pelo entrypoint
 * `devtools-hook`. Por isso nada aqui importa `react-dom` estaticamente.
 */

import { act, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { installDevtoolsHook } from "./fiber/hook.js";
import { FRAME_PARAM } from "./frame/index.js";
import type { ProductDefinition } from "./types/index.js";

installDevtoolsHook(window);
const { createRoot } = await import("react-dom/client");
const { DesignSpace } = await import("./shell/DesignSpace.js");
const { DEFAULT_LABELS } = await import("./shell/labels.js");
const { countOutside, measureComponents } = await import("./shell/Highlight.js");
const { resetReadWarning } = await import("./fiber/read.js");

beforeAll(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

function Card({ children }: { children: ReactNode }) {
  return <section data-box="card">{children}</section>;
}
function Button({
  children,
  box = "button",
}: {
  children: ReactNode;
  box?: string;
  tone?: string;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return <button type="button" data-box={box}>{children}</button>;
}
/** Wrapper que só repassa: cai no mesmo nó do `Button`. */
function PrimaryButton({ children }: { children: ReactNode }) {
  return <Button box="primary">{children}</Button>;
}
/** Componente que também tem a marcação manual, no mesmo nó. */
function Badge() {
  return <em data-ds-component="feedback.badge" data-box="badge">New</em>;
}

function Screen() {
  return (
    <main>
      <Card>
        <PrimaryButton>Continue</PrimaryButton>
        <Button tone="quiet" disabled={false} onPress={() => {}}>
          Back
        </Button>
        <Badge />
        <em data-ds-component="legacy.badge" data-box="legacy">Draft</em>
        <p data-box="loose">Loose markup</p>
      </Card>
    </main>
  );
}

/** Tela só com marcação solta: nada do catálogo. */
function LooseScreen() {
  return (
    <main>
      <p data-box="loose">Loose markup</p>
    </main>
  );
}

function product(): ProductDefinition {
  return {
    id: "reference",
    name: "Reference",
    personas: [{ id: "reviewer", name: "Reviewer", permissions: [] }],
    fixtures: [{ id: "queue", label: "Queue", data: {} }],
    routes: [
      { path: "/requests", screen: Screen, name: "Request queue" },
      { path: "/notes", screen: LooseScreen, name: "Notes" },
    ],
    scenarios: [
      { id: "queue", title: "Queue", route: "/requests", persona: "reviewer", fixture: "queue" },
      { id: "notes", title: "Notes", route: "/notes", persona: "reviewer", fixture: "queue" },
    ],
    components: [
      { id: "layout.card", name: "Card", preview: () => null, implementation: Card },
      { id: "actions.button", name: "Button", preview: () => null, implementation: Button },
      { id: "actions.primary", name: "Primary", preview: () => null, implementation: PrimaryButton },
      { id: "feedback.badge", name: "Badge", preview: () => null, implementation: Badge },
    ],
  };
}

let root: ReturnType<typeof createRoot> | undefined;

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  resetReadWarning();
  vi.restoreAllMocks();
});

/**
 * Cada elemento com `data-box` ocupa uma faixa própria; o resto não aparece.
 * Com `nested`, o cartão passa a envolver as faixas dos outros.
 */
function mockRects({ nested = false, away = [] as string[] } = {}) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const order = ["card", "primary", "button", "badge", "legacy", "loose"].indexOf(this.dataset.box ?? "");
    if (order === -1) return DOMRect.fromRect({ width: 0, height: 0 });
    if (nested && order === 0) return DOMRect.fromRect({ x: 0, y: 30, width: 400, height: 400 });
    // `away`: depois da borda direita da janela, como numa tabela que rola.
    const x = away.includes(this.dataset.box!) ? window.innerWidth + 40 : 10;
    return DOMRect.fromRect({ x, y: 40 + order * 40, width: 200, height: 30 });
  });
}

/** As contagens do destaque que o pai de mentira recebeu, na ordem. */
function highlightReports(parent: { postMessage: ReturnType<typeof vi.fn> }) {
  return parent.postMessage.mock.calls
    .map((call) => call[0] as { type: string; counts?: unknown })
    .filter((message) => message.type === "highlight")
    .map((message) => message.counts);
}

/** O quadro dentro de um pai de mentira, que só recebe mensagem. */
async function withParent(run: (parent: { postMessage: ReturnType<typeof vi.fn> }) => Promise<void>) {
  const parent = { postMessage: vi.fn() };
  const descriptor = Object.getOwnPropertyDescriptor(window, "parent");
  Object.defineProperty(window, "parent", { configurable: true, value: parent });
  try {
    await run(parent);
  } finally {
    if (descriptor) Object.defineProperty(window, "parent", descriptor);
    else delete (window as { parent?: unknown }).parent;
  }
}

/** Ponteiro sobre um ponto do quadro; `pointerleave` é a saída do quadro. */
function point(x: number, y: number) {
  act(() => {
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: x, clientY: y, bubbles: true }));
  });
}

/** A dica como `[nome do componente, [propriedade, valor][]]`, uma entrada por componente. */
function tip() {
  const element = document.querySelector(".ds-highlight__tip");
  if (!element) return undefined;
  return [...element.querySelectorAll(".ds-highlight__tip-group")].map((group) => [
    group.querySelector(".ds-highlight__tip-name")?.textContent,
    [...group.querySelectorAll(".ds-highlight__tip-row")].map((row) => [
      row.querySelector(".ds-highlight__tip-key")?.textContent,
      row.querySelector(".ds-highlight__tip-value")?.textContent,
    ]),
  ]);
}

async function mount(url: string) {
  window.history.replaceState(null, "", url);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<DesignSpace product={product()} />));
  await act(async () => {
    await new Promise((resolve) => window.requestAnimationFrame(() => resolve(null)));
  });
  return container;
}

describe("destaque automático", () => {
  it("contorna pelo catálogo, sem marcação, e une o que cai no mesmo nó", async () => {
    mockRects();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
    const boxes = [...document.querySelectorAll<HTMLElement>(".ds-highlight__box")];
    expect(boxes.map((box) => [box.textContent, box.dataset.known, box.style.top])).toEqual([
      ["Card", "true", "40px"],
      // O wrapper e o `Button` que ele renderiza: um contorno, os dois nomes.
      ["Primary · Button", "true", "80px"],
      ["Button", "true", "120px"],
      // Achado pela árvore e marcado à mão no mesmo nó, com o mesmo id: um só.
      ["Badge", "true", "160px"],
      [DEFAULT_LABELS.highlight.notInCatalog("legacy.badge"), "false", "200px"],
    ]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("propriedades do componente destacado", () => {
  it("o ponteiro sobre o contorno mostra as propriedades da instância", async () => {
    mockRects();
    await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
    expect(tip()).toBeUndefined();

    point(20, 130);
    expect(tip()).toEqual([
      [
        "Button",
        [
          ["tone", "quiet"],
          ["disabled", "false"],
        ],
      ],
    ]);
    const hovered = [...document.querySelectorAll<HTMLElement>(".ds-highlight__box")].filter(
      (box) => box.dataset.hover === "true",
    );
    expect(hovered.map((box) => box.textContent)).toEqual(["Button"]);

    // A dica não recebe ponteiro: a UI do produto continua clicável por baixo.
    expect(document.querySelector(".ds-highlight__tip")!.closest(".ds-highlight")).not.toBeNull();
  });

  it("componentes no mesmo nó entram os dois, cada um com as suas", async () => {
    mockRects();
    await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
    point(20, 90);
    const groups = tip()!;
    expect(groups.map((group) => group[0])).toEqual(["Primary", "Button"]);
    // O wrapper não recebeu nada além do conteúdo; o de dentro recebeu `box`.
    expect(groups[0]![1]).toEqual([]);
    expect(document.querySelector(".ds-highlight__tip-group")!.textContent).toContain(
      DEFAULT_LABELS.highlight.noProps,
    );
    expect(groups[1]![1]).toEqual([["box", "primary"]]);
  });

  it("aninhados: vale o contorno mais de dentro sob o ponteiro", async () => {
    mockRects({ nested: true });
    await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
    point(20, 130);
    expect(tip()!.map((group) => group[0])).toEqual(["Button"]);
    point(300, 300);
    expect(tip()!.map((group) => group[0])).toEqual(["Card"]);
  });

  it("marcação manual não tem instância para ler, e sair do quadro fecha a dica", async () => {
    mockRects();
    await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
    point(20, 210);
    expect(tip()).toBeUndefined();

    point(20, 130);
    expect(tip()).toBeDefined();
    act(() => {
      document.documentElement.dispatchEvent(new MouseEvent("pointerleave"));
    });
    expect(tip()).toBeUndefined();
  });
});

describe("contornos fora da área visível", () => {
  const box = (left: number, top: number) => ({ key: `${left},${top}`, ids: ["a"], props: {}, top, left, width: 50, height: 20 });

  it("conta só o que não tem nenhum pedaço dentro da janela", () => {
    expect(
      countOutside(
        [
          box(10, 10),
          // Um pedaço à vista ainda é visível.
          box(380, 10),
          box(-40, 10),
          // Fora por cada um dos quatro lados.
          box(400, 10),
          box(-50, 10),
          box(10, 300),
          box(10, -20),
        ],
        400,
        300,
      ),
    ).toBe(4);
    expect(countOutside([], 400, 300)).toBe(0);
  });

  it("o quadro avisa o pai da contagem, e zera ao sair", () =>
    withParent(async (parent) => {
      mockRects({ away: ["button", "badge"] });
      await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
      expect(highlightReports(parent)).toEqual([{ total: 5, outside: 2 }]);
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        { ds: 1, type: "highlight", counts: { total: 5, outside: 2 } },
        window.location.origin,
      );

      // Sem destaque no quadro não há contagem: nem zero, que seria "nada achado".
      act(() => root?.unmount());
      root = undefined;
      expect(highlightReports(parent)).toEqual([{ total: 5, outside: 2 }, null]);
    }));

  it("tela sem nada do catálogo avisa que o total é zero", () =>
    withParent(async (parent) => {
      mockRects();
      await mount(`/notes?scenario=notes&highlight=1&${FRAME_PARAM}=1`);
      expect(document.querySelectorAll(".ds-highlight__box")).toHaveLength(0);
      expect(highlightReports(parent)).toEqual([{ total: 0, outside: 0 }]);
    }));

  it("sozinho numa janela, sem pai, o quadro não manda nada", async () => {
    mockRects({ away: ["button"] });
    const post = vi.spyOn(window, "postMessage");
    await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`);
    expect(post.mock.calls.filter((call) => (call[0] as { type?: string })?.type === "highlight")).toEqual([]);
  });
});

describe("degradação", () => {
  it("árvore de forma desconhecida cai para a marcação manual e avisa uma vez", () => {
    mockRects();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const hook = (window as unknown as { __REACT_DEVTOOLS_GLOBAL_HOOK__: { getFiberRoots: unknown } })
      .__REACT_DEVTOOLS_GLOBAL_HOOK__;
    const original = hook.getFiberRoots;
    hook.getFiberRoots = () => new Set([{ current: { unexpected: true } }]);
    try {
      const element = document.createElement("em");
      element.dataset.box = "legacy";
      element.setAttribute("data-ds-component", "legacy.badge");
      document.body.append(element);
      const index = new Map<unknown, string[]>([[Button, ["actions.button"]]]);
      expect(measureComponents(document, index).map((box) => box.ids)).toEqual([["legacy.badge"]]);
      expect(measureComponents(document, index)).toHaveLength(1);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain("forma esperada");
    } finally {
      hook.getFiberRoots = original;
    }
  });
});
