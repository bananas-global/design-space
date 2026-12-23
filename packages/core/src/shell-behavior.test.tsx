import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { DesignSpace } from "./shell/DesignSpace.js";
import { DEFAULT_LABELS } from "./shell/labels.js";
import { TIP_DELAY } from "./shell/Tip.js";
import { FRAME_PARAM } from "./frame/index.js";
import type {
  ComponentPreview,
  ComponentPreviewProps,
  Control,
  ProductDefinition,
  ScreenProps,
} from "./types/index.js";

beforeAll(() => {
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
});

function RequestScreen({ params, context }: ScreenProps) {
  return (
    <main data-testid="screen">
      <h1>{`Request ${params.id ?? "queue"}`}</h1>
      <output data-testid="data">{JSON.stringify(context.data ?? null)}</output>
      <output data-testid="persona">{context.persona?.id ?? "none"}</output>
      <output data-testid="can">{String(context.can("requests.read"))}</output>
      <a href="/requests/REQ-9">open</a>
    </main>
  );
}

function ButtonPreview({ data }: ComponentPreviewProps<{ label: string }>) {
  return <button type="button">{data?.label ?? "empty"}</button>;
}

function product(overrides: Partial<ProductDefinition> = {}): ProductDefinition {
  return {
    id: "reference",
    name: "Reference",
    personas: [
      { id: "reviewer", name: "Reviewer", permissions: ["requests.read"] },
      { id: "requester", name: "Requester", permissions: [] },
    ],
    fixtures: [
      { id: "queue", label: "Queue", data: { total: 3 } },
      { id: "detail", label: "Detail", data: { id: "REQ-1" } },
    ],
    routes: [
      { path: "/requests", screen: RequestScreen, name: "Request queue" },
      { path: "/requests/:id", screen: RequestScreen, name: "Request detail" },
    ],
    scenarios: [
      {
        id: "queue",
        title: "Full queue",
        intent: "See everything waiting.",
        route: "/requests",
        persona: "reviewer",
        fixture: "queue",
        expected: ["Three requests are listed."],
        components: ["actions.button"],
      },
      {
        id: "queue-empty",
        title: "Empty queue",
        intent: "Explain the empty state.",
        route: "/requests",
        persona: "reviewer",
        fixture: "queue",
        network: "empty",
        expected: ["The empty state explains what to do."],
      },
      {
        id: "detail",
        title: "Detail",
        route: "/requests/REQ-1",
        persona: "reviewer",
        fixture: "detail",
        expected: ["The detail opens."],
      },
    ],
    components: [
      {
        id: "actions.button",
        name: "Button",
        group: "Actions",
        source: "components/button.ex → button/1",
        preview: ButtonPreview,
        fixtures: [
          { id: "default", label: "Default", data: { label: "Continue" } },
          { id: "long", label: "Long label", data: { label: "Continue to the next step" } },
        ],
      },
      { id: "feedback.notice", name: "Notice", group: "Feedback", preview: () => null },
    ],
    ...overrides,
  };
}

let root: Root | undefined;

async function mount(url: string, definition: ProductDefinition = product()) {
  window.history.replaceState(null, "", url);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<DesignSpace product={definition} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
  return container;
}

function button(container: HTMLElement, name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === name || item.getAttribute("aria-label") === name,
  );
  if (!found) throw new Error(`Botão não encontrado: ${name}`);
  return found;
}

async function click(element: Element) {
  await act(async () => {
    (element as HTMLElement).click();
  });
}

/** O select de um cartão das Variações, pelo rótulo dele. */
function select(container: HTMLElement, name: string): HTMLSelectElement {
  const found = [...container.querySelectorAll<HTMLLabelElement>(".ds-panel label.ds-vcard__field")].find(
    (label) => label.querySelector(".ds-field__label")?.textContent === name,
  );
  const element = found?.querySelector("select");
  if (!element) throw new Error(`Select não encontrado: ${name}`);
  return element;
}

async function choose(element: HTMLSelectElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    setter?.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const WINDOW_WIDTH = window.innerWidth;

/** Muda a largura da janela, como um redimensionamento. */
async function resizeWindow(width: number) {
  await act(async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    window.dispatchEvent(new Event("resize"));
  });
}

afterEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: WINDOW_WIDTH });
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
  try {
    window.localStorage.clear();
  } catch {
    // sem armazenamento no ambiente
  }
});

describe("chrome", () => {
  it("abre a raiz na primeira variação da primeira tela, sem Home", async () => {
    const container = await mount("/");
    expect(window.location.pathname).toBe("/requests");
    expect(new URLSearchParams(window.location.search).get("scenario")).toBe("queue");

    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]");
    expect(frame).not.toBeNull();
    expect(frame!.getAttribute("src")).toBe(`/requests?scenario=queue&${FRAME_PARAM}=1`);
    expect(container.querySelector(".ds-topbar")?.textContent).toContain("Reference");
  });

  it("abre no primeiro componente quando o produto não tem telas", async () => {
    const container = await mount("/", product({ routes: [], scenarios: [] }));
    expect(new URLSearchParams(window.location.search).get("component")).toBe("actions.button");
    // As duas abas ficam; a lateral abre em Componentes, e Telas explica onde
    // as telas entram.
    expect(container.querySelector(".ds-sidebar [role='tablist']")).not.toBeNull();
    expect(container.querySelector(".ds-sidebar")?.textContent).toContain("Button");
    await click(button(container, DEFAULT_LABELS.sidebar.screensTab));
    expect(container.querySelector(".ds-sidebar")?.textContent).toContain(DEFAULT_LABELS.sidebar.emptyScreens);
  });

  it("filtra o painel direito sem diferenciar acento, e Cmd+F foca o filtro", async () => {
    const container = await mount("/requests?scenario=queue&tab=info");
    const input = container.querySelector<HTMLInputElement>(`.ds-panel input[aria-label="${DEFAULT_LABELS.panel.searchLabel}"]`)!;
    expect(input).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", metaKey: true }));
    });
    expect(document.activeElement).toBe(input);

    const visibleRows = () =>
      [...container.querySelectorAll<HTMLElement>(".ds-panel [data-ds-filter]")].filter((row) => !row.hidden);
    const before = visibleRows().length;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "ROTA");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const after = visibleRows();
    expect(after.length).toBeGreaterThan(0);
    expect(after.length).toBeLessThan(before);
    expect(after.every((row) => row.textContent?.toLowerCase().includes("rota"))).toBe(true);

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "zzzz-nada");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.querySelector(".ds-panel")?.textContent).toContain(DEFAULT_LABELS.panel.noMatch("zzzz-nada"));
  });

  it("mostra Telas, Componentes e Caminhos, sem contagem fora da busca, e destaca o item ativo", async () => {
    const container = await mount("/requests?scenario=queue");
    const tabs = [...container.querySelectorAll(".ds-sidebar [role='tab']")].map(
      (tab) => tab.getAttribute("aria-label") ?? tab.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(tabs).toEqual([
      DEFAULT_LABELS.sidebar.screensTab,
      DEFAULT_LABELS.sidebar.componentsTab,
      // A aba Caminhos leva a etiqueta "beta", visível ao lado do rótulo e no nome.
      DEFAULT_LABELS.sidebar.tabTagged(DEFAULT_LABELS.sidebar.walkthroughsTab, DEFAULT_LABELS.walkthroughs.beta),
    ]);
    const tag = container.querySelector(".ds-sidebar .ds-tab__tag");
    expect(tag?.textContent).toBe(DEFAULT_LABELS.walkthroughs.beta);
    const active = container.querySelector(".ds-sidebar [aria-current='true']");
    expect(active?.textContent).toContain("Request queue");
  });

  it("toda aba tem ícone; o rótulo só é visível na aberta, e a outra o leva no nome e na dica", async () => {
    const container = await mount("/requests?scenario=queue");
    const tabs = [...container.querySelectorAll<HTMLButtonElement>(".ds-tab")];
    // Navegação (Telas, Componentes, Caminhos) e painel (Variações, Informações).
    expect(tabs).toHaveLength(5);
    for (const tab of tabs) {
      expect(tab.querySelector("svg.ds-icon"), tab.textContent ?? "").not.toBeNull();
      const label = tab.querySelector(".ds-tab__label")!;
      const tag = tab.querySelector(".ds-tab__tag")?.textContent;
      // O rótulo continua no DOM das duas: é o nome acessível da aba.
      expect(label.textContent! + (tag ?? "")).toBe(tab.textContent);
      const selected = tab.getAttribute("aria-selected") === "true";
      expect(tab.getAttribute("data-ds-tip")).toBe(
        selected ? null : tag ? DEFAULT_LABELS.sidebar.tabTagged(label.textContent!, tag) : label.textContent,
      );
      expect(tab.hasAttribute("title")).toBe(false);
    }
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "true", "false"]);

    // Trocar de aba troca qual das duas mostra o rótulo.
    await click(button(container, DEFAULT_LABELS.sidebar.componentsTab));
    const [screensTab, componentsTab] = [...container.querySelectorAll<HTMLButtonElement>(".ds-sidebar .ds-tab")];
    expect(screensTab!.getAttribute("data-ds-tip")).toBe(DEFAULT_LABELS.sidebar.screensTab);
    expect(componentsTab!.hasAttribute("data-ds-tip")).toBe(false);
  });

  it("as setas levam à aba fechada, nas duas barras, e o painel de cada uma aponta para a aba aberta", async () => {
    const container = await mount("/requests?scenario=queue");
    const press = (element: Element, key: string) =>
      act(async () => {
        element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });

    for (const region of [".ds-sidebar", ".ds-panel"]) {
      const tabs = () => [...container.querySelectorAll<HTMLButtonElement>(`${region} [role='tab']`)];
      const panel = () => container.querySelector(`${region} [role='tabpanel']`)!;
      const selected = () => tabs().map((tab) => tab.getAttribute("aria-selected") === "true");
      const only = (index: number) => tabs().map((_, at) => at === index);
      const last = tabs().length - 1;
      // Só a aberta entra na ordem de tabulação.
      expect(tabs().map((tab) => tab.tabIndex)).toEqual(only(0).map((open) => (open ? 0 : -1)));
      expect(panel().getAttribute("aria-labelledby")).toBe(tabs()[0]!.id);
      for (const tab of tabs()) expect(tab.getAttribute("aria-controls")).toBe(panel().id);

      tabs()[0]!.focus();
      await press(tabs()[0]!, "ArrowRight");
      expect(selected()).toEqual(only(1));
      expect(document.activeElement).toBe(tabs()[1]);
      expect(panel().getAttribute("aria-labelledby")).toBe(tabs()[1]!.id);

      // Home e End vão às pontas, e as setas dão a volta.
      await press(tabs()[1]!, "End");
      expect(selected()).toEqual(only(last));
      await press(tabs()[last]!, "ArrowRight");
      expect(selected()).toEqual(only(0));
      await press(tabs()[0]!, "ArrowLeft");
      expect(selected()).toEqual(only(last));
      await press(tabs()[last]!, "Home");
      expect(selected()).toEqual(only(0));
      expect(document.activeElement).toBe(tabs()[0]);
    }
  });

  it("o item aberto rola para a vista ao carregar e ao limpar a busca, nunca enquanto se digita", async () => {
    const scrolled: (string | null)[] = [];
    const prototype = Element.prototype as { scrollIntoView?: unknown };
    const original = prototype.scrollIntoView;
    prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.textContent);
    };
    try {
      const container = await mount("/?component=feedback.notice");
      expect(scrolled.at(-1)).toBe("Notice");

      const input = container.querySelector<HTMLInputElement>(".ds-sidebar input")!;
      const before = scrolled.length;
      await act(async () => setInputValue(input, "but"));
      expect(scrolled).toHaveLength(before);
      await act(async () => setInputValue(input, ""));
      expect(scrolled).toHaveLength(before + 1);
      expect(scrolled.at(-1)).toBe("Notice");
    } finally {
      prototype.scrollIntoView = original;
    }
  });

  it("na busca, Enter abre o primeiro resultado: o da aba aberta e, sem nenhum nela, o da outra", async () => {
    const container = await mount("/requests?scenario=queue");
    const input = container.querySelector<HTMLInputElement>(".ds-sidebar input")!;
    const enter = () =>
      act(async () => {
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      });
    const candidates = () =>
      [...container.querySelectorAll(".ds-sidebar .ds-item[data-candidate]")].map((item) => item.textContent);

    // Fora da busca, Enter não abre nada e nenhum item fica marcado.
    await enter();
    expect(window.location.pathname).toBe("/requests");
    expect(candidates()).toEqual([]);

    // Dois resultados na aba aberta: abre o primeiro, que é o marcado.
    await act(async () => setInputValue(input, "request"));
    expect(candidates()).toEqual(["Request queue2"]);
    await act(async () => setInputValue(input, "detail"));
    expect(candidates()).toEqual(["Request detail"]);
    await enter();
    expect(window.location.pathname).toBe("/requests/REQ-1");

    // Nada na aba Telas: o resultado está em Componentes, e Enter leva até lá.
    await act(async () => setInputValue(input, "notice"));
    expect(candidates()).toEqual([]);
    await enter();
    expect(window.location.search).toContain("component=feedback.notice");
    const tabs = [...container.querySelectorAll(".ds-sidebar [role='tab']")];
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["false", "true", "false"]);
    expect(candidates()).toEqual(["Notice"]);
  });

  it("com texto, a busca e o filtro trocam o atalho pelo botão de limpar", async () => {
    const container = await mount("/requests?scenario=queue");
    for (const [region, label] of [
      [".ds-sidebar", DEFAULT_LABELS.sidebar.searchClear],
      [".ds-panel", DEFAULT_LABELS.panel.searchClear],
    ] as const) {
      const field = container.querySelector(`${region} .ds-search`)!;
      const input = field.querySelector<HTMLInputElement>("input")!;
      expect(field.querySelector(".ds-kbd")).not.toBeNull();
      expect(field.querySelector(".ds-search__clear")).toBeNull();

      await act(async () => setInputValue(input, "que"));
      expect(field.querySelector(".ds-kbd")).toBeNull();
      const clear = field.querySelector<HTMLButtonElement>(".ds-search__clear")!;
      expect(clear.getAttribute("aria-label")).toBe(label);

      await click(clear);
      expect(input.value).toBe("");
      expect(document.activeElement).toBe(input);
      expect(field.querySelector(".ds-kbd")).not.toBeNull();
    }
  });

  it("busca sem diferenciar acento nem caixa, contando por aba", async () => {
    const container = await mount("/requests?scenario=queue");
    const input = container.querySelector<HTMLInputElement>(".ds-sidebar input")!;
    await act(async () => setInputValue(input, "BÚTTON"));

    const counts = [...container.querySelectorAll(".ds-sidebar [role='tab'] .ds-count")].map(
      (item) => item.textContent,
    );
    expect(counts).toEqual(["0", "1"]);

    await click(button(container, `${DEFAULT_LABELS.sidebar.componentsTab}1`));
    expect(container.querySelector(".ds-sidebar__list")?.textContent).toContain("Button");
    expect(container.querySelector(".ds-sidebar__list")?.textContent).not.toContain("Notice");
  });

  it("lista as variações da tela e troca de variação pela URL", async () => {
    const container = await mount("/requests?scenario=queue");
    const panel = container.querySelector(".ds-panel")!;
    expect(panel.textContent).toContain("Full queue");
    expect(panel.textContent).toContain("Empty queue");
    // Atalho compacto: a intenção fica na dica, não numa segunda linha.
    expect(button(container, "Full queue").title).toBe("See everything waiting.");

    await click(button(container, "Empty queue"));
    const params = new URLSearchParams(window.location.search);
    expect(params.get("scenario")).toBe("queue-empty");
    expect(window.location.pathname).toBe("/requests");
  });

  it("Informações da tela mostram rota, comportamento esperado e componentes com origem", async () => {
    const container = await mount("/requests?scenario=queue&tab=info");
    const panel = container.querySelector(".ds-panel")!;
    expect(panel.textContent).toContain("/requests");
    expect(panel.textContent).toContain(DEFAULT_LABELS.info.expected);
    expect(panel.textContent).toContain("Three requests are listed.");
    expect(panel.textContent).toContain("components/button.ex → button/1");
    expect(panel.textContent).not.toContain("Copiar para o PR");

    await click(button(container, "Button"));
    expect(new URLSearchParams(window.location.search).get("component")).toBe("actions.button");
  });

  it("Informações do componente mostram origem e onde é usado, com link", async () => {
    const container = await mount("/?component=actions.button&tab=info");
    const panel = container.querySelector(".ds-panel")!;
    expect(panel.textContent).toContain("components/button.ex → button/1");
    expect(panel.textContent).toContain(DEFAULT_LABELS.info.usedIn);

    await click(button(container, "Request queue"));
    expect(window.location.pathname).toBe("/requests");
    expect(new URLSearchParams(window.location.search).get("scenario")).toBe("queue");
  });

  it("as variações de um componente são as fixtures dele, num select", async () => {
    const container = await mount("/?component=actions.button");
    const title = container.querySelector(".ds-panel .ds-vcard [data-ds-filter-title]");
    expect(title?.textContent).toBe("Button");
    const fixtures = select(container, DEFAULT_LABELS.panel.componentVariations);
    expect([...fixtures.options].map((option) => option.textContent)).toEqual(["Default", "Long label"]);
    expect(fixtures.value).toBe("default");

    await choose(fixtures, "long");
    expect(new URLSearchParams(window.location.search).get("fixture")).toBe("long");
    expect(select(container, DEFAULT_LABELS.panel.componentVariations).value).toBe("long");
  });

  it("viewport, girar e zoom vão para a URL e para o tamanho do quadro", async () => {
    const container = await mount("/requests?scenario=queue");
    await click(button(container, DEFAULT_LABELS.viewport.mobile!));
    const frame = () => container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    expect(new URLSearchParams(window.location.search).get("viewport")).toBe("mobile");
    expect(frame().style.width).toBe("375px");
    expect(frame().style.height).toBe("812px");

    await click(button(container, DEFAULT_LABELS.topbar.rotate));
    expect(frame().style.width).toBe("812px");

    await click(button(container, DEFAULT_LABELS.topbar.zoomOut));
    expect(new URLSearchParams(window.location.search).get("zoom")).toBe("90");
    expect(frame().style.transform).toBe("scale(0.9)");
  });

  it("com viewport de tamanho fixo, as dimensões do quadro ficam escritas acima dele", async () => {
    const container = await mount("/requests?scenario=queue");
    const size = () => container.querySelector(".ds-canvas__size")?.textContent;
    // "Ajustar" não tem tamanho próprio: o quadro ocupa a área, sem leitura.
    expect(size()).toBeUndefined();

    await click(button(container, DEFAULT_LABELS.viewport.mobile!));
    expect(size()).toBe(DEFAULT_LABELS.shell.frameSize(375, 812));
    // Girado, lê o que o produto enxerga: a largura e a altura trocadas.
    await click(button(container, DEFAULT_LABELS.topbar.rotate));
    expect(size()).toBe(DEFAULT_LABELS.shell.frameSize(812, 375));
    // É do chrome: fica fora da caixa do quadro.
    expect(container.querySelector(".ds-canvas__box .ds-canvas__size")).toBeNull();

    await click(button(container, DEFAULT_LABELS.viewport.fit!));
    expect(size()).toBeUndefined();
  });

  it("Shift+C esconde o chrome e o botão discreto o traz de volta", async () => {
    const container = await mount("/requests?scenario=queue");
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "C", shiftKey: true }));
    });
    expect(container.querySelector(".ds-root")?.getAttribute("data-chrome")).toBe("hidden");
    expect(container.querySelector(".ds-topbar")).toBeNull();
    expect(new URLSearchParams(window.location.search).get("chrome")).toBe("0");

    await click(container.querySelector(".ds-restore")!);
    expect(container.querySelector(".ds-topbar")).not.toBeNull();
  });

  it("\"Abrir em nova janela\" abre o quadro sozinho, sem os parâmetros do chrome", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      const container = await mount(
        "/requests?scenario=queue&persona=requester&network=slow&viewport=mobile&appearance=dark&zoom=75&tab=info",
      );
      const openFrame = button(container, DEFAULT_LABELS.topbar.openFrame);
      expect(openFrame.getAttribute("data-ds-tip")).toBe(DEFAULT_LABELS.topbar.openFrame);

      await click(openFrame);
      expect(open).toHaveBeenCalledWith(
        `/requests?scenario=queue&persona=requester&network=slow&${FRAME_PARAM}=1`,
        "_blank",
        "noopener",
      );

      // Depois de o produto navegar dentro do quadro, abre onde o quadro está —
      // mesmo antes de a mensagem chegar ao pai.
      const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!.contentWindow!;
      const shown = `/requests/REQ-1?scenario=detail&aba=historico&${FRAME_PARAM}=1`;
      frame.history.replaceState(null, "", shown);
      await click(button(container, DEFAULT_LABELS.topbar.openFrame));
      expect(open).toHaveBeenLastCalledWith(shown, "_blank", "noopener");
      expect(window.location.pathname).toBe("/requests");

      // Sem o endereço do quadro (em branco, como antes de carregar), vale o
      // estado do pai, que já adotou a navegação.
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", {
            origin: window.location.origin,
            source: frame,
            data: { ds: 1, type: "navigate", url: shown, replace: false },
          }),
        );
      });
      const blank = vi
        .spyOn(HTMLIFrameElement.prototype, "contentWindow", "get")
        .mockReturnValue({ location: { href: "about:blank" } } as Window);
      await click(button(container, DEFAULT_LABELS.topbar.openFrame));
      blank.mockRestore();
      expect(open).toHaveBeenLastCalledWith(
        `/requests/REQ-1?scenario=detail&aba=historico&${FRAME_PARAM}=1`,
        "_blank",
        "noopener",
      );
    } finally {
      open.mockRestore();
    }
  });

  it("o painel fica sempre aberto com o chrome, e a barra mostra a versão do motor", async () => {
    const container = await mount("/requests?scenario=queue");
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", shiftKey: true }));
    });
    expect(container.querySelector(".ds-panel")).not.toBeNull();
    const version = container.querySelector<HTMLAnchorElement>(".ds-topbar__version");
    expect(version?.textContent).toMatch(/^Design Space \d+\.\d+\.\d+$/);
    expect(version?.href).toContain("npmjs.com/package/@brucesantos/design-space");
  });

  it("o destaque de componentes fica no centro da barra e vai para a URL e para o quadro", async () => {
    const container = await mount("/requests?scenario=queue");
    const toggle = button(container, DEFAULT_LABELS.topbar.highlight);
    expect(toggle.closest(".ds-topbar__view")).not.toBeNull();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const src = frame.getAttribute("src");
    const post = vi.spyOn(frame.contentWindow!, "postMessage");

    await click(toggle);
    expect(new URLSearchParams(window.location.search).get("highlight")).toBe("1");
    expect(button(container, DEFAULT_LABELS.topbar.highlight).getAttribute("aria-pressed")).toBe("true");
    // Ligar e desligar não recarrega a UI do produto: vai por mensagem.
    expect(frame.getAttribute("src")).toBe(src);
    expect(post).toHaveBeenCalledWith(
      { ds: 1, type: "location", url: `/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1` },
      window.location.origin,
    );

    await click(button(container, DEFAULT_LABELS.topbar.highlight));
    expect(new URLSearchParams(window.location.search).has("highlight")).toBe(false);
  });

  it("girar só vale para celular e tablet", async () => {
    const desktop = await mount("/requests?scenario=queue&viewport=desktop");
    expect(button(desktop, DEFAULT_LABELS.topbar.rotate).disabled).toBe(true);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const mobile = await mount("/requests?scenario=queue&viewport=mobile");
    expect(button(mobile, DEFAULT_LABELS.topbar.rotate).disabled).toBe(false);
  });

  it("a lista sabe que está em busca, para não se mover a cada tecla", async () => {
    const container = await mount("/requests?scenario=queue");
    const list = () => container.querySelector(".ds-sidebar__list")!;
    expect(list().hasAttribute("data-searching")).toBe(false);

    const input = container.querySelector<HTMLInputElement>(".ds-sidebar input")!;
    await act(async () => setInputValue(input, "button"));
    expect(list().getAttribute("data-searching")).toBe("true");

    await act(async () => setInputValue(input, ""));
    expect(list().hasAttribute("data-searching")).toBe(false);
  });

  it("o ícone que troca num botão só se anima depois de um clique, nunca na carga", async () => {
    const container = await mount("/requests?scenario=queue");
    const swaps = () => [...container.querySelectorAll(".ds-topbar .ds-swap")];
    expect(swaps()).toHaveLength(2);
    for (const swap of swaps()) expect(swap.hasAttribute("data-animate")).toBe(false);

    const before = button(container, DEFAULT_LABELS.topbar.darkMode).querySelector(".ds-swap");
    await click(button(container, DEFAULT_LABELS.topbar.darkMode));
    const after = button(container, DEFAULT_LABELS.topbar.lightMode).querySelector(".ds-swap")!;
    // Elemento novo, não o mesmo com outro ícone: é a entrada dele que se anima.
    expect(after).not.toBe(before);
    expect(after.hasAttribute("data-animate")).toBe(true);
    expect(after.querySelector("svg.ds-icon")).not.toBeNull();
  });

  it("\"Copiar link\" só confirma o que aconteceu: copiou, abriu o prompt ou não deu", async () => {
    const clipboard = (writeText: () => Promise<void>) =>
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const container = await mount("/requests?scenario=queue");
    const copyButton = () => container.querySelector<HTMLButtonElement>(".ds-topbar__tools .ds-btn")!;
    const t = DEFAULT_LABELS.topbar;
    vi.useFakeTimers();
    try {
      // Copiou: o visto.
      clipboard(() => Promise.resolve());
      await click(copyButton());
      expect(copyButton().getAttribute("aria-label")).toBe(t.copied);
      await act(async () => vi.advanceTimersByTime(1600));
      expect(copyButton().getAttribute("aria-label")).toBe(t.copyLink);

      // Clipboard negado: o prompt entrega o link, e o botão não diz que copiou.
      clipboard(() => Promise.reject(new Error("denied")));
      const prompt = vi.spyOn(window, "prompt").mockReturnValue(null);
      await click(copyButton());
      expect(prompt).toHaveBeenCalledWith(t.copyPrompt, expect.stringContaining("/requests?scenario=queue"));
      expect(copyButton().getAttribute("aria-label")).toBe(t.copyLink);

      // Sem clipboard e sem prompt: o botão diz que não deu, e nada é lançado.
      prompt.mockImplementation(() => {
        throw new Error("prompt() is not supported");
      });
      await click(copyButton());
      expect(copyButton().getAttribute("aria-label")).toBe(t.copyFailed);
      await act(async () => vi.advanceTimersByTime(1600));
      expect(copyButton().getAttribute("aria-label")).toBe(t.copyLink);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  describe("dica dos botões de ícone", () => {
    const over = (element: Element) =>
      act(async () => {
        element.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
      });
    const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
    const shown = (container: HTMLElement) => container.querySelector(".ds-tip");

    it("nenhum botão de ícone usa a dica do navegador: o texto vai em `data-ds-tip`, igual ao nome", async () => {
      const container = await mount("/orders", walkthroughDefinition());
      const iconOnly = [...container.querySelectorAll(".ds-btn--icon, .ds-tab:not([aria-selected='true'])")];
      expect(iconOnly.length).toBeGreaterThan(12);
      for (const item of iconOnly) {
        expect(item.hasAttribute("title"), item.outerHTML).toBe(false);
        const text = item.getAttribute("data-ds-tip");
        expect(text, item.outerHTML).toBeTruthy();
        if (item.hasAttribute("aria-label")) expect(item.getAttribute("aria-label")).toBe(text);
      }
    });

    it("espera antes da primeira, mostra a do vizinho na hora e fecha ao sair", async () => {
      vi.useFakeTimers();
      try {
        const container = await mount("/requests?scenario=queue");
        const mobile = button(container, DEFAULT_LABELS.viewport.mobile!);
        const tablet = button(container, DEFAULT_LABELS.viewport.tablet!);

        await over(mobile);
        await wait(TIP_DELAY - 1);
        expect(shown(container)).toBeNull();
        await wait(1);
        expect(shown(container)!.textContent).toBe(DEFAULT_LABELS.viewport.mobile);
        // Só visual: o nome do botão já diz o mesmo ao leitor de tela.
        expect(shown(container)!.getAttribute("aria-hidden")).toBe("true");
        expect(shown(container)!.hasAttribute("data-instant")).toBe(false);

        // O vizinho, com uma dica à vista: na hora e sem animação.
        await over(tablet);
        expect(shown(container)!.textContent).toBe(DEFAULT_LABELS.viewport.tablet);
        expect(shown(container)!.hasAttribute("data-instant")).toBe(true);

        // Fora de qualquer botão com dica, fecha.
        await over(container.querySelector(".ds-topbar__name")!);
        expect(shown(container)).toBeNull();

        // Depois de um tempo sem dica, volta a esperar.
        await wait(1000);
        await over(mobile);
        expect(shown(container)).toBeNull();
        await wait(TIP_DELAY);
        expect(shown(container)).not.toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("clicar fecha, e o texto novo do botão aparece como resposta ao clique", async () => {
      vi.useFakeTimers();
      try {
        const container = await mount("/requests?scenario=queue");
        const t = DEFAULT_LABELS.topbar;
        const theme = button(container, t.darkMode);
        await over(theme);
        await wait(TIP_DELAY);
        expect(shown(container)!.textContent).toBe(t.darkMode);

        await act(async () => {
          theme.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
        });
        expect(shown(container)).toBeNull();
        await click(theme);
        // O observador do atributo roda numa microtarefa.
        await act(async () => {
          await Promise.resolve();
        });
        expect(shown(container)!.textContent).toBe(t.lightMode);

        // Um botão cujo texto não muda continua fechado depois do clique.
        const mobile = button(container, DEFAULT_LABELS.viewport.mobile!);
        await over(mobile);
        expect(shown(container)!.textContent).toBe(DEFAULT_LABELS.viewport.mobile);
        await act(async () => {
          mobile.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
        });
        await click(mobile);
        await act(async () => {
          await Promise.resolve();
        });
        expect(shown(container)).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("com o foco do teclado aparece na hora, e Esc fecha", async () => {
      const container = await mount("/requests?scenario=queue");
      const rotate = button(container, DEFAULT_LABELS.topbar.zoomIn);
      await act(async () => rotate.focus());
      expect(shown(container)!.textContent).toBe(DEFAULT_LABELS.topbar.zoomIn);
      await act(async () => {
        rotate.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(shown(container)).toBeNull();

      await act(async () => rotate.focus());
      await act(async () => rotate.blur());
      expect(shown(container)).toBeNull();
    });

    it("no toque não há dica", async () => {
      vi.useFakeTimers();
      try {
        const container = await mount("/requests?scenario=queue");
        const touch = new MouseEvent("pointerover", { bubbles: true });
        Object.defineProperty(touch, "pointerType", { value: "touch" });
        await act(async () => {
          button(container, DEFAULT_LABELS.viewport.mobile!).dispatchEvent(touch);
        });
        await wait(TIP_DELAY * 2);
        expect(shown(container)).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("janela estreita", () => {
    const side = (container: HTMLElement, selector: string) => container.querySelector<HTMLElement>(selector)!;
    const toggle = (container: HTMLElement, name: string) =>
      container.querySelector<HTMLButtonElement>(`.ds-topbar [aria-expanded][aria-label="${name}"]`);
    const nav = DEFAULT_LABELS.sidebar.region;
    const panel = DEFAULT_LABELS.panel.region;

    it("com espaço, nada sai do fluxo e a barra não ganha botões", async () => {
      await resizeWindow(1440);
      const container = await mount("/requests?scenario=queue");
      expect(side(container, ".ds-sidebar").style.width).toBe("290px");
      expect(side(container, ".ds-panel").style.width).toBe("320px");
      expect(container.querySelector("[data-floating]")).toBeNull();
      expect(toggle(container, nav)).toBeNull();
      expect(toggle(container, panel)).toBeNull();
      expect(container.querySelector(".ds-root")!.hasAttribute("data-narrow")).toBe(false);
    });

    it("primeiro as laterais encolhem; a largura lembrada não muda", async () => {
      await resizeWindow(1000);
      const container = await mount("/requests?scenario=queue");
      expect(side(container, ".ds-sidebar").style.width).toBe("290px");
      expect(side(container, ".ds-panel").style.width).toBe("286px");
      expect(container.querySelector("[data-floating]")).toBeNull();
      await resizeWindow(1440);
      expect(side(container, ".ds-panel").style.width).toBe("320px");
    });

    it("sem caber, o painel sai do fluxo e abre por cima do centro pelo botão da barra", async () => {
      await resizeWindow(800);
      const container = await mount("/requests?scenario=queue");
      const panelEl = side(container, ".ds-panel");
      expect(container.querySelector(".ds-root")!.getAttribute("data-narrow")).toBe("true");
      expect(side(container, ".ds-sidebar").hasAttribute("data-floating")).toBe(false);
      expect(toggle(container, nav)).toBeNull();
      expect(panelEl.getAttribute("data-floating")).toBe("true");
      expect(panelEl.hidden).toBe(true);
      expect(container.querySelector(".ds-scrim")).toBeNull();

      const button = toggle(container, panel)!;
      expect(button.getAttribute("aria-expanded")).toBe("false");
      await click(button);
      expect(panelEl.hidden).toBe(false);
      expect(button.getAttribute("aria-expanded")).toBe("true");
      // O foco entra no painel, pelo filtro.
      expect(document.activeElement).toBe(panelEl.querySelector("input"));

      // O véu cobre o centro e fecha com um clique; o foco volta para o botão.
      await click(container.querySelector(".ds-scrim")!);
      expect(panelEl.hidden).toBe(true);
      expect(document.activeElement).toBe(button);

      // A janela voltou a ter espaço: o painel volta ao fluxo, sem botão.
      await resizeWindow(1440);
      expect(panelEl.hasAttribute("data-floating")).toBe(false);
      expect(panelEl.hidden).toBe(false);
      expect(toggle(container, panel)).toBeNull();
    });

    it("mais estreita ainda, a navegação também; escolher um item a fecha, e Esc também", async () => {
      await resizeWindow(560);
      const container = await mount("/requests?scenario=queue");
      const navEl = side(container, ".ds-sidebar");
      const panelEl = side(container, ".ds-panel");
      expect(navEl.hidden).toBe(true);
      expect(panelEl.hidden).toBe(true);

      await click(toggle(container, nav)!);
      expect(navEl.hidden).toBe(false);
      // Uma por vez.
      await click(toggle(container, panel)!);
      expect(navEl.hidden).toBe(true);
      expect(panelEl.hidden).toBe(false);

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });
      expect(panelEl.hidden).toBe(true);

      await click(toggle(container, nav)!);
      const detail = [...navEl.querySelectorAll<HTMLButtonElement>(".ds-item")].find((item) =>
        item.textContent?.includes("Request detail"),
      )!;
      await click(detail);
      expect(window.location.pathname).toBe("/requests/REQ-1");
      expect(navEl.hidden).toBe(true);
    });

    it("o atalho da busca e o do filtro abrem a lateral fechada e levam o foco ao campo", async () => {
      await resizeWindow(560);
      const container = await mount("/requests?scenario=queue");
      const navEl = side(container, ".ds-sidebar");
      const panelEl = side(container, ".ds-panel");

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
      });
      expect(navEl.hidden).toBe(false);
      expect(document.activeElement).toBe(navEl.querySelector("input"));

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", metaKey: true }));
      });
      expect(panelEl.hidden).toBe(false);
      expect(navEl.hidden).toBe(true);
      expect(document.activeElement).toBe(panelEl.querySelector("input"));

      // Esc com texto no filtro limpa o filtro; só o seguinte fecha o painel.
      const filter = panelEl.querySelector<HTMLInputElement>("input")!;
      await act(async () => setInputValue(filter, "que"));
      await act(async () => {
        filter.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
      expect(filter.value).toBe("");
      expect(panelEl.hidden).toBe(false);
      await act(async () => {
        filter.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
      expect(panelEl.hidden).toBe(true);
    });
  });

  it("segue o sistema por padrão e lembra a troca de tema", async () => {
    const container = await mount("/requests?scenario=queue");
    const rootElement = () => container.querySelector(".ds-root")!;
    expect(rootElement().getAttribute("data-appearance")).toBe("light");

    await click(button(container, DEFAULT_LABELS.topbar.darkMode));
    expect(rootElement().getAttribute("data-appearance")).toBe("dark");
    expect(new URLSearchParams(window.location.search).get("appearance")).toBe("dark");
    expect(window.localStorage.getItem("ds:appearance")).toBe("dark");
  });

  it("mostra o indicador de diagnóstico só quando há problema", async () => {
    const clean = await mount("/requests?scenario=queue");
    expect(clean.querySelector(".ds-diagnostics")).toBeNull();
    act(() => root?.unmount());
    document.body.innerHTML = "";

    const broken = await mount(
      "/requests?scenario=queue",
      product({
        scenarios: [
          ...product().scenarios,
          { id: "broken", title: "Broken", route: "/requests", fixture: "missing" },
        ],
      }),
    );
    const trigger = broken.querySelector<HTMLButtonElement>(".ds-diagnostics__trigger")!;
    expect(trigger.getAttribute("data-level")).toBe("error");
    await click(trigger);
    expect(broken.querySelector(".ds-diagnostics__popover")?.textContent).toContain("missing");
  });

  it("estado vazio simples quando o produto não tem nada", async () => {
    const container = await mount("/", product({ routes: [], scenarios: [], components: [] }));
    expect(container.textContent).toContain(DEFAULT_LABELS.shell.empty);
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("filtra a navegação pelo handoff", async () => {
    const container = await mount(
      "/requests/REQ-1?scenario=detail&handoff=1&allowScenario=detail&allowComponent=feedback.notice",
    );
    const sidebar = container.querySelector(".ds-sidebar")!;
    expect(sidebar.textContent).toContain("Request detail");
    expect(sidebar.textContent).not.toContain("Request queue");
    await click(button(container, DEFAULT_LABELS.sidebar.componentsTab));
    expect(sidebar.textContent).toContain("Notice");
    expect(sidebar.textContent).not.toContain("Button");
  });
});

describe("mensagens do quadro no chrome", () => {
  function frameWindow(container: HTMLElement): Window {
    return container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!.contentWindow!;
  }

  it("adota a navegação do quadro, mantendo os controles do chrome", async () => {
    const container = await mount("/requests?scenario=queue&appearance=dark&zoom=75");
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: window.location.origin,
          source: frameWindow(container),
          data: {
            ds: 1,
            type: "navigate",
            url: `/requests/REQ-1?scenario=detail&${FRAME_PARAM}=1`,
            replace: false,
          },
        }),
      );
    });

    expect(window.location.pathname).toBe("/requests/REQ-1");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("scenario")).toBe("detail");
    expect(params.get("appearance")).toBe("dark");
    expect(params.get("zoom")).toBe("75");
    expect(params.has(FRAME_PARAM)).toBe(false);
  });

  it("ignora mensagem de outra origem ou de outra janela", async () => {
    const container = await mount("/requests?scenario=queue");
    const data = {
      ds: 1,
      type: "navigate",
      url: `/requests/REQ-1?scenario=detail&${FRAME_PARAM}=1`,
      replace: false,
    };
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://evil.example.test",
          source: frameWindow(container),
          data,
        }),
      );
      window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, source: window, data }));
    });
    expect(window.location.pathname).toBe("/requests");
  });

  it("o botão de destaque avisa de componentes fora da área visível do quadro", async () => {
    const container = await mount("/requests?scenario=queue&highlight=1");
    const report = (counts: { total: number; outside: number } | null) =>
      act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", {
            origin: window.location.origin,
            source: frameWindow(container),
            data: { ds: 1, type: "highlight", counts },
          }),
        );
      });
    const plain = DEFAULT_LABELS.topbar.highlight;
    expect(button(container, plain).querySelector(".ds-btn__count")).toBeNull();

    await report({ total: 8, outside: 5 });
    const warned = button(container, DEFAULT_LABELS.topbar.highlightOutside(5));
    expect(warned.getAttribute("aria-pressed")).toBe("true");
    expect(warned.getAttribute("data-ds-tip")).toBe(DEFAULT_LABELS.topbar.highlightOutside(5));
    expect(warned.querySelector(".ds-btn__count")?.textContent).toBe("5");

    await report({ total: 8, outside: 0 });
    expect(button(container, plain).querySelector(".ds-btn__count")).toBeNull();

    // Desligado, uma contagem que sobrou não aparece — nem ao religar, antes de
    // o quadro mandar a nova.
    await report({ total: 8, outside: 2 });
    await click(button(container, DEFAULT_LABELS.topbar.highlightOutside(2)));
    expect(button(container, plain).querySelector(".ds-btn__count")).toBeNull();
    await click(button(container, plain));
    expect(button(container, plain).querySelector(".ds-btn__count")).toBeNull();
  });

  it("o botão de destaque avisa quando nada do catálogo foi achado", async () => {
    const container = await mount("/requests?scenario=queue&highlight=1");
    const report = (counts: { total: number; outside: number } | null) =>
      act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", {
            origin: window.location.origin,
            source: frameWindow(container),
            data: { ds: 1, type: "highlight", counts },
          }),
        );
      });
    await report({ total: 0, outside: 0 });
    const none = button(container, DEFAULT_LABELS.topbar.highlightNone);
    expect(none.getAttribute("data-ds-tip")).toBe(DEFAULT_LABELS.topbar.highlightNone);
    expect(none.querySelector(".ds-btn__count")?.textContent).toBe("0");

    // O destaque saiu do quadro: sem contagem, sem aviso.
    await report(null);
    expect(button(container, DEFAULT_LABELS.topbar.highlight).querySelector(".ds-btn__count")).toBeNull();
  });

  it("quadro que acabou de montar zera a contagem do destaque", async () => {
    const container = await mount("/requests?scenario=queue&highlight=1");
    const send = (data: unknown) =>
      act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", { origin: window.location.origin, source: frameWindow(container), data }),
        );
      });
    await send({ ds: 1, type: "highlight", counts: { total: 4, outside: 4 } });
    expect(container.querySelector(".ds-btn__count")?.textContent).toBe("4");
    await send({ ds: 1, type: "ready", url: `/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1` });
    expect(container.querySelector(".ds-btn__count")).toBeNull();
  });

  it("atalho repassado pelo quadro esconde o chrome", async () => {
    const container = await mount("/requests?scenario=queue");
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: window.location.origin,
          source: frameWindow(container),
          data: { ds: 1, type: "shortcut", key: "C" },
        }),
      );
    });
    expect(container.querySelector(".ds-root")?.getAttribute("data-chrome")).toBe("hidden");
  });
});

describe("modo quadro", () => {
  it("renderiza só a UI do produto, sem nenhum elemento do chrome", async () => {
    const container = await mount(`/requests/REQ-1?scenario=detail&${FRAME_PARAM}=1`);
    expect(container.querySelector("[data-testid='screen']")?.textContent).toContain("Request REQ-1");
    expect(container.querySelector("[data-testid='data']")?.textContent).toBe('{"id":"REQ-1"}');
    expect(container.querySelector("[data-testid='persona']")?.textContent).toBe("reviewer");
    expect(container.querySelector("[class^='ds-'], [class*=' ds-']")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("com o destaque ligado, contorna os elementos marcados, pelo nome do catálogo", async () => {
    function MarkedScreen() {
      return (
        <main>
          <button type="button" data-ds-component="actions.button">Continue</button>
          <span data-ds-component="legacy.badge">Draft</span>
          <p>Loose markup</p>
        </main>
      );
    }
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const marked = this.hasAttribute("data-ds-component");
        return DOMRect.fromRect(marked ? { x: 10, y: 20, width: 120, height: 32 } : { width: 0, height: 0 });
      });
    try {
      const definition = product({ routes: [{ path: "/requests", screen: MarkedScreen }] });
      const off = await mount(`/requests?scenario=queue&${FRAME_PARAM}=1`, definition);
      expect(document.querySelector(".ds-highlight")).toBeNull();
      expect(off.querySelector("[class^='ds-'], [class*=' ds-']")).toBeNull();
      act(() => root?.unmount());
      document.body.innerHTML = "";

      const container = await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`, definition);
      await act(async () => {
        await new Promise((resolve) => window.requestAnimationFrame(() => resolve(null)));
      });
      // A camada fica fora da árvore do produto.
      expect(container.querySelector(".ds-highlight")).toBeNull();
      const boxes = [...document.querySelectorAll<HTMLElement>(".ds-highlight__box")];
      expect(boxes.map((box) => box.textContent)).toEqual([
        "Button",
        DEFAULT_LABELS.highlight.notInCatalog("legacy.badge"),
      ]);
      expect(boxes.map((box) => box.dataset.known)).toEqual(["true", "false"]);
      expect(boxes[0]!.style.top).toBe("20px");
      expect(boxes[0]!.style.width).toBe("120px");
      expect(document.querySelector(".ds-highlight")?.getAttribute("aria-hidden")).toBe("true");
    } finally {
      rect.mockRestore();
    }
  });

  it("sem o gancho do DevTools antes do React, o destaque fica na marcação manual e avisa uma vez", async () => {
    function Badge() {
      return <span>Draft</span>;
    }
    function MarkedScreen() {
      return (
        <main>
          <button type="button" data-ds-component="actions.button">Continue</button>
          <Badge />
        </main>
      );
    }
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => DOMRect.fromRect({ x: 10, y: 20, width: 120, height: 32 }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const base = product();
      const definition = product({
        routes: [{ path: "/requests", screen: MarkedScreen }],
        components: [...(base.components ?? []), { id: "feedback.badge", name: "Badge", preview: () => null, implementation: Badge }],
      });
      await mount(`/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`, definition);
      await act(async () => {
        await new Promise((resolve) => window.requestAnimationFrame(() => resolve(null)));
      });
      const boxes = [...document.querySelectorAll<HTMLElement>(".ds-highlight__box")];
      expect(boxes.map((box) => box.textContent)).toEqual(["Button"]);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain("@brucesantos/design-space/devtools-hook");
    } finally {
      rect.mockRestore();
      warn.mockRestore();
    }
  });

  it("renderiza o preview do componente com a fixture pedida", async () => {
    const container = await mount(`/?component=actions.button&fixture=long&${FRAME_PARAM}=1`);
    expect(container.textContent).toBe("Continue to the next step");
  });

  it("aplica persona e rede da URL do quadro", async () => {
    const container = await mount(
      `/requests?scenario=queue&persona=requester&network=empty&${FRAME_PARAM}=1`,
    );
    expect(container.querySelector("[data-testid='persona']")?.textContent).toBe("requester");
    expect(container.querySelector("[data-testid='data']")?.textContent).toBe("null");
  });

  it("links internos navegam dentro do quadro, sem recarregar", async () => {
    const container = await mount(`/requests?scenario=queue&${FRAME_PARAM}=1`);
    await click(container.querySelector("a")!);
    expect(window.location.pathname).toBe("/requests/REQ-9");
    expect(new URLSearchParams(window.location.search).get(FRAME_PARAM)).toBe("1");
    expect(container.querySelector("h1")?.textContent).toBe("Request REQ-9");
  });

  it("bloqueia endereço fora do handoff e preserva o recorte nos links", async () => {
    const blocked = await mount(
      `/requests?scenario=queue&handoff=1&allowScenario=detail&${FRAME_PARAM}=1`,
    );
    expect(blocked.textContent).toContain(DEFAULT_LABELS.shell.outsideHandoff);
    act(() => root?.unmount());
    document.body.innerHTML = "";

    const allowed = await mount(
      `/requests/REQ-1?scenario=detail&handoff=1&allowScenario=detail&allowRoute=%2Frequests%2F%3Aid&${FRAME_PARAM}=1`,
    );
    const href = allowed.querySelector("a")?.getAttribute("href") ?? "";
    const url = new URL(href, window.location.origin);
    expect(url.searchParams.get("handoff")).toBe("1");
    expect(url.searchParams.getAll("allowScenario")).toEqual(["detail"]);
  });
});

/* ------------------------------------------------ fluxos e controles */

function OrdersScreen({ context }: ScreenProps) {
  return (
    <main>
      <output data-testid="controls">{JSON.stringify(context.controls)}</output>
      <output data-testid="scenario">{context.scenario?.id ?? "none"}</output>
      <output data-testid="state">
        {context.error ? "error" : context.isLoading ? "loading" : context.data === undefined ? "undefined" : JSON.stringify(context.data)}
      </output>
      <button type="button" onClick={() => context.setControl("overlay", "none")}>
        close
      </button>
      <button
        type="button"
        onClick={() => {
          context.setControl("rows", "none");
          context.setControl("sort", "oldest");
          context.setControl("overlay", "none");
        }}
      >
        accumulate
      </button>
      <button type="button" onClick={() => context.setControls({ rows: "one", overlay: "cancel" })}>
        batch
      </button>
    </main>
  );
}

function OrderDetailScreen({ params, context }: ScreenProps) {
  return (
    <main>
      <h1>{`Order ${params.id}`}</h1>
      <button
        type="button"
        onClick={() => context.navigate("/orders", { controls: { rows: "one", sort: "recent" } })}
      >
        back
      </button>
    </main>
  );
}

function walkthroughDefinition(): ProductDefinition {
  return product({
    routes: [
      { path: "/help", screen: RequestScreen, name: "Help" },
      {
        path: "/orders",
        screen: OrdersScreen,
        name: "Order list",
        group: "Orders",
        expected: ["Orders are listed."],
        controls: [
          {
            id: "table",
            title: "Order table",
            component: "actions.button",
            note: "Rows of the table.",
            controls: [
              {
                id: "rows",
                label: "Rows",
                options: [
                  { value: "many", label: "Many" },
                  { value: "one", label: "One" },
                  { value: "none", label: "None" },
                ],
              },
              {
                id: "sort",
                label: "Sort",
                options: [
                  { value: "recent", label: "Most recent first" },
                  { value: "oldest", label: "Oldest first" },
                ],
              },
            ],
          },
          {
            id: "overlay",
            title: "Overlay",
            controls: [
              {
                id: "overlay",
                label: "Open",
                options: [
                  { value: "none", label: "Nothing" },
                  { value: "cancel", label: "Cancel" },
                ],
              },
            ],
          },
        ],
      },
      { path: "/orders/:id", screen: OrderDetailScreen, name: "Order detail", group: "Orders" },
    ],
    scenarios: [
      {
        id: "orders.cancel",
        title: "Cancelling",
        route: "/orders",
        fixture: "queue",
        controls: { overlay: "cancel" },
        expected: ["The modal asks for confirmation."],
      },
    ],
  });
}

describe("fluxos e controles", () => {
  it("a aba Telas agrupa por fluxo, com as telas soltas no topo", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    const list = container.querySelector(".ds-sidebar__list")!;
    const sections = [...list.querySelectorAll(".ds-group-section")];
    expect(sections).toHaveLength(2);
    expect(sections[0]!.querySelector(".ds-group-section__head")).toBeNull();
    expect(sections[0]!.textContent).toBe("Help");
    const head = sections[1]!.querySelector(".ds-group-section__head")!;
    expect(head.textContent).toBe("Orders2");
    // O cabeçalho é o botão do acordeão: nome numa linha, contagem em etiqueta,
    // e o nome inteiro na dica para quando ele não couber.
    expect(head.tagName).toBe("BUTTON");
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(head.getAttribute("title")).toBe("Orders");
    expect(head.querySelector(".ds-group-section__title")!.textContent).toBe("Orders");
    expect(head.querySelector(".ds-count.ds-tag")!.textContent).toBe("2");
    // As áreas roláveis do chrome usam a barra de rolagem dele.
    for (const selector of [".ds-sidebar__list", ".ds-panel__body", ".ds-canvas"]) {
      expect(container.querySelector(selector)!.classList.contains("ds-scroll"), selector).toBe(true);
    }

    await click(button(container, DEFAULT_LABELS.sidebar.toggleGroup("Orders")));
    expect(list.textContent).not.toContain("Order detail");
  });

  it("o painel mostra o cartão de contexto no topo, um cartão por grupo e os atalhos no fim", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    const heads = [...container.querySelectorAll(".ds-panel .ds-vcard__head [data-ds-filter-title]")].map(
      (item) => item.textContent,
    );
    expect(heads).toEqual([DEFAULT_LABELS.panel.context, "Order table", "Overlay", DEFAULT_LABELS.panel.shortcuts]);
    const panel = container.querySelector(".ds-panel")!;
    // Sem acordeão, sem contagem, sem segmentado: todo controle é um select.
    expect(panel.querySelector("[aria-expanded]")).toBeNull();
    expect(panel.querySelector(".ds-count")).toBeNull();
    expect(panel.querySelector("[role='radiogroup']")).toBeNull();
    expect(select(container, "Rows").value).toBe("many");
    // Todo select tem o rótulo à vista: no Contexto e nos cartões de grupo.
    const [context, table, overlay] = [...panel.querySelectorAll(".ds-vcard")];
    const fieldLabels = (card: Element) =>
      [...card.querySelectorAll(".ds-vcard__field > .ds-field__label")].map((item) => item.textContent);
    expect(fieldLabels(context!).slice(0, 2)).toEqual([DEFAULT_LABELS.panel.persona, DEFAULT_LABELS.panel.network]);
    expect(fieldLabels(table!)).toEqual(["Rows", "Sort"]);
    expect(fieldLabels(overlay!)).toEqual(["Open"]);
    expect(panel.querySelectorAll(".ds-vcard__field")).toHaveLength(panel.querySelectorAll(".ds-field__label").length);
    expect(select(container, "Sort").value).toBe("recent");
    expect(select(container, "Open").value).toBe("none");
    expect(select(container, DEFAULT_LABELS.panel.persona)).toBeTruthy();
    expect(select(container, DEFAULT_LABELS.panel.network)).toBeTruthy();
  });

  it("o cartão de grupo com componente tem o botão que o abre, e a nota fica só na dica", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    const cards = [...container.querySelectorAll<HTMLElement>(".ds-panel .ds-vcard")];
    const table = cards.find((card) => card.querySelector("[data-ds-filter-title]")?.textContent === "Order table")!;
    const overlay = cards.find((card) => card.querySelector("[data-ds-filter-title]")?.textContent === "Overlay")!;

    const panel = container.querySelector(".ds-panel")!;
    expect(panel.textContent).not.toContain("Rows of the table.");
    // A nota fica no título, não no cabeçalho inteiro: não aparece junto com a dica do botão ao lado.
    expect(table.querySelector(".ds-vcard__title")!.getAttribute("title")).toBe("Order table — Rows of the table.");
    expect(table.querySelector(".ds-vcard__head")!.hasAttribute("title")).toBe(false);

    // Botão só de ícone: o nome acessível vem do aria-label, sem texto visível.
    const link = table.querySelector<HTMLButtonElement>(".ds-vcard__link")!;
    expect(link.getAttribute("aria-label")).toBe(DEFAULT_LABELS.panel.openComponent("Button"));
    expect(link.textContent).toBe("");
    expect(overlay.querySelector(".ds-vcard__link")).toBeNull();

    await click(link);
    expect(new URLSearchParams(window.location.search).get("component")).toBe("actions.button");
  });

  it("mudar um controle vai para a URL e para o quadro por mensagem, sem recarregar", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const src = frame.getAttribute("src");
    const post = vi.spyOn(frame.contentWindow!, "postMessage");

    await choose(select(container, "Rows"), "none");
    expect(new URLSearchParams(window.location.search).get("c.rows")).toBe("none");
    expect(frame.getAttribute("src")).toBe(src);
    expect(post).toHaveBeenCalledWith(
      { ds: 1, type: "location", url: `/orders?c.rows=none&${FRAME_PARAM}=1` },
      window.location.origin,
    );

    // Voltar ao padrão tira o parâmetro.
    await choose(select(container, "Rows"), "many");
    expect(window.location.search).toBe("");
  });

  it("o filtro do painel alcança grupos, controles e opções", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    const input = container.querySelector<HTMLInputElement>(".ds-panel .ds-search input")!;
    await act(async () => setInputValue(input, "oldest"));
    const visible = [...container.querySelectorAll<HTMLElement>(".ds-panel [data-ds-filter]")].filter(
      (row) => !row.hidden && !row.closest("[hidden]"),
    );
    expect(visible.map((row) => row.textContent)).toEqual(["SortMost recent firstOldest first"]);

    await act(async () => setInputValue(input, "overlay"));
    const groups = [...container.querySelectorAll<HTMLElement>(".ds-panel [data-ds-filter-group]")].filter(
      (group) => !group.hidden,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]!.textContent).toContain("Cancel");
  });

  it("o cenário aplica os controles e deixa de aparecer destacado quando a combinação muda", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    await click(button(container, "Cancelling"));
    expect(new URLSearchParams(window.location.search).get("scenario")).toBe("orders.cancel");
    expect(new URLSearchParams(window.location.search).has("c.overlay")).toBe(false);
    expect(button(container, "Cancelling").getAttribute("aria-current")).toBe("true");
    expect(select(container, "Open").value).toBe("cancel");

    await choose(select(container, "Open"), "none");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("scenario")).toBe("orders.cancel");
    expect(params.get("c.overlay")).toBe("none");
    expect(button(container, "Cancelling").getAttribute("aria-current")).toBeNull();

    // Trocar um controle que o cenário não fixa não tira o destaque.
    await choose(select(container, "Open"), "cancel");
    await choose(select(container, "Rows"), "one");
    expect(button(container, "Cancelling").getAttribute("aria-current")).toBe("true");
  });

  it("valor inválido na URL cai no padrão e vira aviso no diagnóstico", async () => {
    const container = await mount("/orders?c.rows=all&c.ghost=1", walkthroughDefinition());
    expect(select(container, "Rows").value).toBe("many");
    const trigger = container.querySelector<HTMLButtonElement>(".ds-diagnostics__trigger")!;
    expect(trigger.getAttribute("data-level")).toBe("warning");
    await click(trigger);
    const popover = container.querySelector(".ds-diagnostics__popover")!.textContent;
    expect(popover).toContain(DEFAULT_LABELS.diagnostics.invalidControl("rows", "all", "many"));
    expect(popover).toContain(DEFAULT_LABELS.diagnostics.unknownControl("ghost", "1"));
  });

  it("Informações mostram fluxo, controles com o valor atual e o esperado da rota", async () => {
    const container = await mount("/orders?c.rows=one&tab=info", walkthroughDefinition());
    const panel = container.querySelector(".ds-panel")!;
    expect(panel.textContent).toContain(DEFAULT_LABELS.info.flow);
    expect(panel.textContent).toContain("Orders");
    expect(panel.textContent).toContain("One");
    expect(panel.textContent).toContain("c.rows=one");
    expect(panel.textContent).toContain("Orders are listed.");
  });

  it("navegar para outra tela deixa os controles da anterior para trás", async () => {
    const container = await mount("/orders?c.rows=one", walkthroughDefinition());
    await click(button(container, "Order detail"));
    expect(window.location.pathname).toBe("/orders/:id");
    expect(window.location.search).not.toContain("c.rows");
  });
});

describe("controles dentro do quadro", () => {
  it("a tela recebe os controles e `setControl` troca a URL do quadro e avisa o pai", async () => {
    const parent = { postMessage: vi.fn() };
    const descriptor = Object.getOwnPropertyDescriptor(window, "parent");
    Object.defineProperty(window, "parent", { configurable: true, value: parent });
    try {
      const container = await mount(`/orders?scenario=orders.cancel&${FRAME_PARAM}=1`, walkthroughDefinition());
      const output = () => JSON.parse(container.querySelector("[data-testid='controls']")!.textContent!);
      expect(output()).toEqual({ rows: "many", sort: "recent", overlay: "cancel" });

      await click(button(container, "close"));
      expect(output().overlay).toBe("none");
      expect(container.querySelector("[data-testid='scenario']")?.textContent).toBe("orders.cancel");
      const params = new URLSearchParams(window.location.search);
      expect(params.get("c.overlay")).toBe("none");
      expect(params.get(FRAME_PARAM)).toBe("1");
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        {
          ds: 1,
          type: "navigate",
          url: `/orders?scenario=orders.cancel&c.overlay=none&${FRAME_PARAM}=1`,
          replace: true,
        },
        window.location.origin,
      );
    } finally {
      if (descriptor) Object.defineProperty(window, "parent", descriptor);
      else delete (window as { parent?: unknown }).parent;
    }
  });
});

describe("tela sem cenário", () => {
  it("lê os padrões dos controles e respeita o estado de rede do contexto", async () => {
    const container = await mount(`/orders?network=error&${FRAME_PARAM}=1`, walkthroughDefinition());
    expect(JSON.parse(container.querySelector("[data-testid='controls']")!.textContent!)).toEqual({
      rows: "many",
      sort: "recent",
      overlay: "none",
    });
    expect(container.querySelector("[data-testid='state']")?.textContent).toBe("error");
    act(() => root?.unmount());
    document.body.innerHTML = "";

    const empty = await mount(`/orders?network=empty&${FRAME_PARAM}=1`, walkthroughDefinition());
    expect(empty.querySelector("[data-testid='state']")?.textContent).toBe("null");
    act(() => root?.unmount());
    document.body.innerHTML = "";

    const loading = await mount(`/orders?network=loading&${FRAME_PARAM}=1`, walkthroughDefinition());
    expect(loading.querySelector("[data-testid='state']")?.textContent).toBe("loading");
  });
});

/** O fluxo de pedidos com exemplo de parâmetro no detalhe, sem cenário nele. */
function flowWithParams(): ProductDefinition {
  const base = walkthroughDefinition();
  return {
    ...base,
    routes: base.routes.map((route) =>
      route.path === "/orders/:id"
        ? { ...route, params: { id: "ORD-7" }, components: ["feedback.notice"] }
        : route,
    ),
  };
}

function withParent<T>(run: (parent: { postMessage: ReturnType<typeof vi.fn> }) => Promise<T>): Promise<T> {
  const parent = { postMessage: vi.fn() };
  const descriptor = Object.getOwnPropertyDescriptor(window, "parent");
  Object.defineProperty(window, "parent", { configurable: true, value: parent });
  return run(parent).finally(() => {
    if (descriptor) Object.defineProperty(window, "parent", descriptor);
    else delete (window as { parent?: unknown }).parent;
  });
}

describe("0.9.1: controles acumulam dentro do quadro", () => {
  it("várias chamadas de `setControl` no mesmo handler se somam numa URL só", () =>
    withParent(async (parent) => {
      const container = await mount(`/orders?scenario=orders.cancel&${FRAME_PARAM}=1`, walkthroughDefinition());
      const output = () => JSON.parse(container.querySelector("[data-testid='controls']")!.textContent!);

      await click(button(container, "accumulate"));
      expect(output()).toEqual({ rows: "none", sort: "oldest", overlay: "none" });
      const params = new URLSearchParams(window.location.search);
      expect(params.get("c.rows")).toBe("none");
      expect(params.get("c.sort")).toBe("oldest");
      expect(params.get("c.overlay")).toBe("none");
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        {
          ds: 1,
          type: "navigate",
          url: `/orders?scenario=orders.cancel&c.rows=none&c.sort=oldest&c.overlay=none&${FRAME_PARAM}=1`,
          replace: true,
        },
        window.location.origin,
      );
    }));

  it("`setControls` muda vários de uma vez, com uma única mensagem ao pai", () =>
    withParent(async (parent) => {
      const container = await mount(`/orders?${FRAME_PARAM}=1`, walkthroughDefinition());
      parent.postMessage.mockClear();
      await click(button(container, "batch"));
      const navigations = parent.postMessage.mock.calls.filter(([message]) => message.type === "navigate");
      expect(navigations).toHaveLength(1);
      expect(navigations[0]![0].url).toBe(`/orders?c.rows=one&c.overlay=cancel&${FRAME_PARAM}=1`);

      // Sem mudança efetiva, não há navegação nenhuma.
      parent.postMessage.mockClear();
      await click(button(container, "batch"));
      expect(parent.postMessage.mock.calls.filter(([message]) => message.type === "navigate")).toHaveLength(0);
    }));
});

describe("0.9.1: navegação com controles preserva o contexto", () => {
  it("de dentro do quadro, `navigate(to, { controls })` leva persona, rede e viewport, e não os `c.*` anteriores", () =>
    withParent(async (parent) => {
      const container = await mount(
        `/orders/7?persona=requester&network=slow&viewport=mobile&fixture=queue&${FRAME_PARAM}=1`,
        walkthroughDefinition(),
      );
      await click(button(container, "back"));
      expect(window.location.pathname).toBe("/orders");
      const params = Object.fromEntries(new URLSearchParams(window.location.search));
      expect(params).toEqual({
        persona: "requester",
        network: "slow",
        viewport: "mobile",
        "c.rows": "one",
        [FRAME_PARAM]: "1",
      });
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        {
          ds: 1,
          type: "navigate",
          url: `/orders?persona=requester&network=slow&viewport=mobile&c.rows=one&${FRAME_PARAM}=1`,
          replace: false,
        },
        window.location.origin,
      );
    }));

  it("o chrome adota a navegação e devolve os próprios parâmetros", async () => {
    const container = await mount("/orders/7?persona=requester&zoom=75&tab=info", walkthroughDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!.contentWindow!;
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: window.location.origin,
          source: frame,
          data: { ds: 1, type: "navigate", url: `/orders?persona=requester&c.rows=one&${FRAME_PARAM}=1`, replace: false },
        }),
      );
    });
    expect(window.location.pathname).toBe("/orders");
    expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
      persona: "requester",
      "c.rows": "one",
      zoom: "75",
      tab: "info",
    });
  });
});

describe("0.9.1: `route.params`", () => {
  it("a lateral abre a tela sem cenário no caminho de exemplo", async () => {
    const container = await mount("/orders", flowWithParams());
    await click(button(container, "Order detail"));
    expect(window.location.pathname).toBe("/orders/ORD-7");
    expect(container.querySelector(".ds-sidebar [aria-current='true']")?.textContent).toContain("Order detail");
  });

  it("\"Usado em\" abre a tela sem cenário no caminho de exemplo", async () => {
    const container = await mount("/?component=feedback.notice&tab=info", flowWithParams());
    await click(button(container, "Order detail"));
    expect(window.location.pathname).toBe("/orders/ORD-7");
    expect(new URLSearchParams(window.location.search).has("component")).toBe(false);
  });

  it("sem `params`, o caminho continua literal e o diagnóstico avisa", async () => {
    const container = await mount("/orders", walkthroughDefinition());
    await click(container.querySelector<HTMLButtonElement>(".ds-diagnostics__trigger")!);
    expect(container.querySelector(".ds-diagnostics__popover")?.textContent).toContain("/orders/:id");
  });
});

describe("0.9.1: `defaultPersona`", () => {
  it("é a persona e as permissões da tela sem cenário, dentro do quadro", async () => {
    const container = await mount(`/requests?${FRAME_PARAM}=1`, product({ defaultPersona: "reviewer" }));
    expect(container.querySelector("[data-testid='persona']")?.textContent).toBe("reviewer");
    expect(container.querySelector("[data-testid='can']")?.textContent).toBe("true");
    act(() => root?.unmount());
    document.body.innerHTML = "";

    // A escolha explícita continua vencendo.
    const chosen = await mount(`/requests?persona=requester&${FRAME_PARAM}=1`, product({ defaultPersona: "reviewer" }));
    expect(chosen.querySelector("[data-testid='persona']")?.textContent).toBe("requester");
    expect(chosen.querySelector("[data-testid='can']")?.textContent).toBe("false");
  });

  it("o seletor do painel não oferece \"nenhuma\" e a URL só leva a persona quando difere", async () => {
    const container = await mount("/requests/REQ-4", product({ defaultPersona: "requester" }));
    const select = container.querySelector<HTMLSelectElement>(".ds-panel select")!;
    expect([...select.options].map((option) => option.value)).toEqual(["reviewer", "requester"]);
    expect(select.value).toBe("requester");

    await act(async () => {
      select.value = "reviewer";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(new URLSearchParams(window.location.search).get("persona")).toBe("reviewer");
    await act(async () => {
      select.value = "requester";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(new URLSearchParams(window.location.search).has("persona")).toBe(false);
  });

  it("sem `defaultPersona`, o seletor mantém a opção vazia", async () => {
    const container = await mount("/requests/REQ-4");
    const select = container.querySelector<HTMLSelectElement>(".ds-panel select")!;
    expect([...select.options].map((option) => option.value)).toEqual(["", "reviewer", "requester"]);
  });
});

describe("0.9.3: a query da tela sobrevive ao painel", () => {
  const screenQuery = (search = window.location.search) => {
    const params = new URLSearchParams(search);
    return { aba: params.get("aba"), page: params.get("page") };
  };

  it("trocar persona e rede mantém a query da tela", async () => {
    const container = await mount("/orders?aba=resumo&page=2", walkthroughDefinition());
    await choose(select(container, DEFAULT_LABELS.panel.persona), "requester");
    expect(new URLSearchParams(window.location.search).get("persona")).toBe("requester");
    expect(screenQuery()).toEqual({ aba: "resumo", page: "2" });

    await choose(select(container, DEFAULT_LABELS.panel.network), "slow");
    expect(new URLSearchParams(window.location.search).get("network")).toBe("slow");
    expect(screenQuery()).toEqual({ aba: "resumo", page: "2" });
  });

  it("mudar um controle mantém a query e o quadro a recebe por mensagem", async () => {
    const container = await mount("/orders?aba=resumo", walkthroughDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const post = vi.spyOn(frame.contentWindow!, "postMessage");

    await choose(select(container, "Rows"), "none");
    expect(window.location.search).toBe("?c.rows=none&aba=resumo");
    expect(post).toHaveBeenCalledWith(
      { ds: 1, type: "location", url: `/orders?c.rows=none&aba=resumo&${FRAME_PARAM}=1` },
      window.location.origin,
    );
  });

  it("zoom, girar e viewport mantêm a query, junto com o recorte de handoff", async () => {
    const container = await mount(
      "/orders?aba=resumo&handoff=1&allowRoute=%2Forders",
      walkthroughDefinition(),
    );
    await click(button(container, DEFAULT_LABELS.viewport.mobile!));
    const params = new URLSearchParams(window.location.search);
    expect(params.get("viewport")).toBe("mobile");
    expect(params.get("handoff")).toBe("1");
    expect(params.getAll("allowRoute")).toEqual(["/orders"]);
    expect(params.get("aba")).toBe("resumo");
  });

  it("\"Copiar link\" leva a query da tela", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const container = await mount("/orders?aba=resumo", walkthroughDefinition());
    await choose(select(container, DEFAULT_LABELS.panel.persona), "requester");
    await click(button(container, DEFAULT_LABELS.topbar.copyLink));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/orders?persona=requester&aba=resumo"));
  });

  it("trocar de tela pela lateral deixa a query da tela anterior para trás", async () => {
    const container = await mount("/orders?aba=resumo&persona=requester", walkthroughDefinition());
    await click(button(container, "Order detail"));
    expect(window.location.pathname).toBe("/orders/:id");
    expect(window.location.search).not.toContain("aba");
  });

  it("dentro do quadro, `setControl` mantém a query da tela no endereço e na mensagem ao pai", () =>
    withParent(async (parent) => {
      const container = await mount(`/orders?scenario=orders.cancel&aba=resumo&${FRAME_PARAM}=1`, walkthroughDefinition());
      await click(button(container, "close"));
      const params = new URLSearchParams(window.location.search);
      expect(params.get("aba")).toBe("resumo");
      expect(params.getAll(FRAME_PARAM)).toEqual(["1"]);
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        {
          ds: 1,
          type: "navigate",
          url: `/orders?scenario=orders.cancel&c.overlay=none&aba=resumo&${FRAME_PARAM}=1`,
          replace: true,
        },
        window.location.origin,
      );
    }));
});

describe("0.10.0: a query que a tela escreve sozinha", () => {
  /** O que uma aba faz ao abrir: reescreve a própria query com a History API. */
  const writeTab = (value: string) =>
    act(() => {
      const params = new URLSearchParams(window.location.search);
      params.set("list_tab", value);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params.toString()}`);
    });

  it("o quadro avisa o pai, que adota a query da tela", () =>
    withParent(async (parent) => {
      await mount(`/orders?scenario=orders.cancel&${FRAME_PARAM}=1`, walkthroughDefinition());
      await writeTab("list|history");
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        {
          ds: 1,
          type: "navigate",
          url: `/orders?scenario=orders.cancel&list_tab=list%7Chistory&${FRAME_PARAM}=1`,
          replace: true,
          screenQuery: true,
        },
        window.location.origin,
      );
    }));

  it("`setControl` depois disso mantém a aba no endereço e na mensagem ao pai", () =>
    withParent(async (parent) => {
      const container = await mount(`/orders?scenario=orders.cancel&${FRAME_PARAM}=1`, walkthroughDefinition());
      await writeTab("list|history");
      await click(button(container, "close"));
      expect(new URLSearchParams(window.location.search).get("list_tab")).toBe("list|history");
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        {
          ds: 1,
          type: "navigate",
          url: `/orders?scenario=orders.cancel&c.overlay=none&list_tab=list%7Chistory&${FRAME_PARAM}=1`,
          replace: true,
        },
        window.location.origin,
      );
    }));

  it("a tela não reescreve os parâmetros do motor nem tira o modo quadro", () =>
    withParent(async (parent) => {
      await mount(`/orders?scenario=orders.cancel&persona=requester&${FRAME_PARAM}=1`, walkthroughDefinition());
      await act(() => window.history.replaceState(null, "", "/orders?aba=resumo&persona=reviewer"));
      const params = new URLSearchParams(window.location.search);
      expect(params.get("persona")).toBe("requester");
      expect(params.get("scenario")).toBe("orders.cancel");
      expect(params.get("aba")).toBe("resumo");
      expect(params.get(FRAME_PARAM)).toBe("1");
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: "navigate",
          url: `/orders?scenario=orders.cancel&persona=requester&aba=resumo&${FRAME_PARAM}=1`,
        }),
        window.location.origin,
      );
    }));

  it("no chrome, a aba adotada do quadro sobrevive a uma troca no painel", async () => {
    const container = await mount("/orders?scenario=orders.cancel", walkthroughDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: window.location.origin,
          source: frame.contentWindow,
          data: {
            ds: 1,
            type: "navigate",
            url: `/orders?scenario=orders.cancel&list_tab=list%7Chistory&${FRAME_PARAM}=1`,
            replace: true,
          },
        }),
      );
    });
    expect(new URLSearchParams(window.location.search).get("list_tab")).toBe("list|history");
    await choose(select(container, DEFAULT_LABELS.panel.persona), "requester");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("persona")).toBe("requester");
    expect(params.get("list_tab")).toBe("list|history");
  });
});

describe("escolha feita no chrome enquanto o quadro carrega", () => {
  /** O que o quadro diz ao pai. */
  const say = (frame: HTMLIFrameElement, data: Record<string, unknown>) =>
    act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: window.location.origin,
          source: frame.contentWindow,
          data: { ds: 1, ...data },
        }),
      );
    });
  const loaded = `/orders?scenario=orders.cancel&${FRAME_PARAM}=1`;

  it("montar o quadro não anuncia navegação: só o `ready`", () =>
    withParent(async (parent) => {
      for (const url of [
        loaded,
        // A ordem dos parâmetros e o jeito de escapar também não são mudança.
        `/orders?aba=a%20b&scenario=orders.cancel&${FRAME_PARAM}=1`,
      ]) {
        parent.postMessage.mockClear();
        await mount(url, walkthroughDefinition());
        const types = parent.postMessage.mock.calls.map(([message]) => message.type);
        expect(types, url).toContain("ready");
        expect(types, url).not.toContain("navigate");
        act(() => root?.unmount());
      }
    }));

  /** Abre a tela e troca a persona antes de o quadro dizer qualquer coisa. */
  async function chooseBeforeReady() {
    const container = await mount("/orders?scenario=orders.cancel", walkthroughDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    await choose(select(container, DEFAULT_LABELS.panel.persona), "requester");
    const post = vi.spyOn(frame.contentWindow!, "postMessage");
    return { container, frame, post };
  }
  const expectBoth = (container: HTMLElement) => {
    const params = new URLSearchParams(window.location.search);
    expect(params.get("persona")).toBe("requester");
    expect(params.get("aba")).toBe("resumo");
    expect(select(container, DEFAULT_LABELS.panel.persona).value).toBe("requester");
  };
  /** O último estado que o pai entregou ao quadro. */
  const delivered = (post: { mock: { calls: unknown[][] } }) => {
    const message = post.mock.calls.at(-1)?.[0] as { type: string; url: string } | undefined;
    expect(message?.type).toBe("location");
    return new URL(message!.url, window.location.origin).searchParams;
  };

  it("o `ready` com o endereço antigo recebe o atual de volta", async () => {
    const { container, frame, post } = await chooseBeforeReady();
    await say(frame, { type: "ready", url: loaded });
    expect(new URLSearchParams(window.location.search).get("persona")).toBe("requester");
    expect(select(container, DEFAULT_LABELS.panel.persona).value).toBe("requester");
    expect(delivered(post).get("persona")).toBe("requester");
  });

  it("a tela grava a própria query depois de montar: ficam a escolha e a query", async () => {
    const { container, frame, post } = await chooseBeforeReady();
    await say(frame, { type: "ready", url: loaded });
    await say(frame, {
      type: "navigate",
      url: `/orders?scenario=orders.cancel&aba=resumo&${FRAME_PARAM}=1`,
      replace: true,
      screenQuery: true,
    });
    expectBoth(container);
    expect(delivered(post).get("persona")).toBe("requester");
    expect(delivered(post).get("aba")).toBe("resumo");
  });

  it("a tela grava a própria query antes do `ready`: ficam a escolha e a query", async () => {
    const { container, frame, post } = await chooseBeforeReady();
    await say(frame, { type: "ready", url: `/orders?scenario=orders.cancel&aba=resumo&${FRAME_PARAM}=1` });
    expectBoth(container);
    expect(delivered(post).get("persona")).toBe("requester");
    expect(delivered(post).get("aba")).toBe("resumo");
  });

  it("a query de uma tela que o pai já trocou não traz a tela de volta", async () => {
    const container = await mount("/requests?scenario=queue");
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const other = [...container.querySelectorAll<HTMLElement>(".ds-sidebar .ds-item__title")].find(
      (item) => item.textContent === "Request detail",
    )!;
    await click(other.closest("button") ?? other);
    expect(window.location.pathname).toBe("/requests/REQ-1");
    await say(frame, {
      type: "navigate",
      url: `/requests?scenario=queue&aba=resumo&${FRAME_PARAM}=1`,
      replace: true,
      screenQuery: true,
    });
    expect(window.location.pathname).toBe("/requests/REQ-1");
    expect(new URLSearchParams(window.location.search).has("aba")).toBe(false);
  });

  it("navegação de verdade feita pelo produto continua valendo inteira", async () => {
    const { frame } = await chooseBeforeReady();
    await say(frame, { type: "ready", url: loaded });
    await say(frame, {
      type: "navigate",
      url: `/requests?scenario=queue&${FRAME_PARAM}=1`,
      replace: false,
    });
    expect(window.location.pathname).toBe("/requests");
    expect(new URLSearchParams(window.location.search).has("persona")).toBe(false);
  });
});

describe("0.10.0: a tela que escreve a query durante a renderização", () => {
  function TabbedScreen({ params }: ScreenProps) {
    // Uma rota por aba: a rota diz qual aba abrir, e a tela grava na query.
    const search = new URLSearchParams(window.location.search);
    if (!search.has("main_tab")) {
      search.set("main_tab", `unit|${params.tab}`);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}?${search.toString()}`);
    }
    return <a href={`/units/${params.tab === "rooms" ? "docs" : "rooms"}`}>next</a>;
  }

  it("é adotada sem atualizar estado no meio da renderização, e cada tela grava a própria aba", () =>
    withParent(async (parent) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      // Uma rota por aba: cada aba é uma tela.
      const definition = product({
        scenarios: [],
        routes: [
          { path: "/units/rooms", screen: (props) => <TabbedScreen {...props} params={{ tab: "rooms" }} />, name: "Rooms" },
          { path: "/units/docs", screen: (props) => <TabbedScreen {...props} params={{ tab: "docs" }} />, name: "Docs" },
        ],
      });
      const container = await mount(`/units/rooms?${FRAME_PARAM}=1`, definition);
      expect(new URLSearchParams(window.location.search).get("main_tab")).toBe("unit|rooms");

      await click(container.querySelector("a")!);
      await act(async () => {
        await Promise.resolve();
      });
      expect(window.location.pathname).toBe("/units/docs");
      expect(new URLSearchParams(window.location.search).get("main_tab")).toBe("unit|docs");
      expect(parent.postMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: "navigate", url: `/units/docs?main_tab=unit%7Cdocs&${FRAME_PARAM}=1` }),
        window.location.origin,
      );
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
    }));
});

/* ------------------------------------------- controles de componente */

function TunableButtonPreview({
  data,
  controls,
  freeControls,
  themeMode,
  locale,
}: ComponentPreviewProps<{ label: string }>) {
  return (
    <main>
      <button type="button" data-variant={controls.variant} data-size={controls.size} disabled={controls.state === "disabled"}>
        {data?.label ?? "empty"}
      </button>
      <output data-testid="preview-controls">{JSON.stringify(controls)}</output>
      <output data-testid="preview-free">{JSON.stringify(freeControls)}</output>
      <output data-testid="preview-theme">{`${themeMode}/${locale}`}</output>
    </main>
  );
}

function catalogDefinition(overrides: Partial<ProductDefinition> = {}): ProductDefinition {
  return product({
    components: [
      {
        id: "actions.button",
        name: "Button",
        group: "Actions",
        source: "components/button.ex → button/1",
        preview: TunableButtonPreview,
        fixtures: [
          { id: "default", label: "Default", description: "Ready to use.", data: { label: "Continue" } },
          { id: "long", label: "Long label", data: { label: "Continue to the next step" } },
        ],
        controls: [
          {
            id: "variant",
            label: "Variant",
            description: "Visual weight of the action.",
            options: [
              { value: "primary", label: "Primary" },
              { value: "secondary", label: "Secondary" },
              { value: "danger", label: "Danger" },
            ],
          },
          {
            id: "size",
            label: "Size",
            default: "md",
            options: [
              { value: "sm", label: "Small" },
              { value: "md", label: "Medium" },
              { value: "lg", label: "Large" },
            ],
          },
          {
            id: "state",
            label: "State",
            options: [
              { value: "enabled", label: "Enabled" },
              { value: "disabled", label: "Disabled" },
            ],
          },
        ],
      },
      {
        // Só controles, sem fixture — e um `size` com outras opções.
        id: "forms.field",
        name: "Field",
        group: "Forms",
        preview: TunableButtonPreview,
        controls: [
          {
            id: "size",
            label: "Density",
            options: [
              { value: "compact", label: "Compact" },
              { value: "regular", label: "Regular" },
            ],
          },
        ],
      },
      { id: "feedback.notice", name: "Notice", group: "Feedback", preview: () => null },
    ],
    ...overrides,
  });
}

describe("etiquetas de grupo de componentes", () => {
  const tagged = () =>
    product({
      components: [
        { id: "actions.button", name: "Button", group: "Actions", groupTags: ["stable"], preview: ButtonPreview },
        { id: "actions.link", name: "Link", group: "Actions", groupTags: ["stable"], preview: ButtonPreview },
        { id: "actions.menu", name: "Menu", group: "Actions", groupTags: ["in review"], preview: ButtonPreview },
        { id: "feedback.notice", name: "Notice", group: "Feedback", preview: ButtonPreview },
      ],
    });
  const heads = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLButtonElement>(".ds-sidebar .ds-group-section__head"),
  ];
  const tagsOf = (head: Element) =>
    [...head.querySelectorAll(".ds-tag:not(.ds-count)")].map((item) => item.textContent);

  it("a etiqueta aparece ao lado do nome, e mesmo nome com etiquetas diferentes são grupos diferentes", async () => {
    const container = await mount("/?component=actions.button", tagged());
    const found = heads(container);
    expect(found.map((head) => head.querySelector(".ds-group-section__title")!.textContent)).toEqual([
      "Actions",
      "Actions",
      "Feedback",
    ]);
    expect(found.map(tagsOf)).toEqual([["stable"], ["in review"], []]);
    expect(found.map((head) => head.querySelector(".ds-count")!.textContent)).toEqual(["2", "1", "1"]);
    // O nome acessível e a dica dizem o grupo inteiro, etiqueta incluída.
    expect(found[0]!.getAttribute("aria-label")).toBe(DEFAULT_LABELS.sidebar.toggleGroup("Actions, stable"));
    expect(found[0]!.getAttribute("title")).toBe("Actions, stable");
    expect(found[2]!.getAttribute("aria-label")).toBe(DEFAULT_LABELS.sidebar.toggleGroup("Feedback"));
  });

  it("recolher um grupo não recolhe o de mesmo nome com outra etiqueta", async () => {
    const container = await mount("/?component=actions.button", tagged());
    await click(heads(container)[0]!);
    const list = container.querySelector(".ds-sidebar__list")!;
    expect(heads(container).map((head) => head.getAttribute("aria-expanded"))).toEqual(["false", "true", "true"]);
    expect(list.querySelectorAll(".ds-item")).toHaveLength(2);
    expect([...list.querySelectorAll(".ds-item")].map((item) => item.textContent)).toEqual(["Menu", "Notice"]);
  });

  it("a busca acha pelo texto da etiqueta", async () => {
    const container = await mount("/?component=actions.button", tagged());
    const input = container.querySelector<HTMLInputElement>(".ds-sidebar input")!;
    await act(async () => setInputValue(input, "REVIEW"));
    expect([...container.querySelectorAll(".ds-sidebar__list .ds-item")].map((item) => item.textContent)).toEqual([
      "Menu",
    ]);
    expect(heads(container).map(tagsOf)).toEqual([["in review"]]);
  });

  it("Informações do componente mostram o grupo com as etiquetas", async () => {
    const container = await mount("/?component=actions.menu&tab=info", tagged());
    const group = [...container.querySelectorAll(".ds-panel .ds-def")].find(
      (item) => item.querySelector("dt")?.textContent === DEFAULT_LABELS.info.group,
    )!;
    expect(group.querySelector("dd")!.textContent).toBe("Actionsin review");
    expect([...group.querySelectorAll(".ds-tag")].map((item) => item.textContent)).toEqual(["in review"]);
  });

  it("sem `groupTags`, o cabeçalho e as Informações ficam como eram", async () => {
    const container = await mount("/?component=feedback.notice&tab=info", tagged());
    expect(tagsOf(heads(container)[2]!)).toEqual([]);
    const group = [...container.querySelectorAll(".ds-panel .ds-def")].find(
      (item) => item.querySelector("dt")?.textContent === DEFAULT_LABELS.info.group,
    )!;
    expect(group.querySelector("dd")!.textContent).toBe("Feedback");
    expect(group.querySelector(".ds-tag")).toBeNull();
  });
});

describe("controles de componente", () => {
  const cardTitles = (container: HTMLElement) =>
    [...container.querySelectorAll(".ds-panel .ds-vcard__head [data-ds-filter-title]")].map((item) => item.textContent);

  it("o cartão do componente traz o select das fixtures e um select por controle", async () => {
    const container = await mount("/?component=actions.button", catalogDefinition());
    expect(cardTitles(container)).toEqual(["Button"]);
    // No cartão do componente o rótulo de cada select é visível: a fixture e uma
    // linha por propriedade. Nenhum fica só para o leitor de tela.
    const fields = [...container.querySelectorAll(".ds-panel .ds-vcard__field > .ds-field__label")].map(
      (item) => item.textContent,
    );
    expect(fields).toEqual([DEFAULT_LABELS.panel.componentVariations, "Variant", "Size", "State"]);
    expect(container.querySelectorAll(".ds-panel .ds-vcard .ds-visually-hidden")).toHaveLength(0);
    // O rótulo continua ligado ao select: é o nome acessível dele.
    expect(select(container, "Variant").closest("label")!.querySelector(".ds-field__label")!.textContent).toBe(
      "Variant",
    );
    expect(select(container, DEFAULT_LABELS.panel.componentVariations).value).toBe("default");
    expect(select(container, "Variant").value).toBe("primary");
    expect(select(container, "Size").value).toBe("md");
    // Além das opções dele, todo controle de componente tem "todos os valores".
    expect([...select(container, "Size").options].map((option) => option.textContent)).toEqual([
      DEFAULT_LABELS.panel.matrixAny,
      "Small",
      "Medium",
      "Large",
    ]);
    // A `description` continua como dica.
    expect(select(container, "Variant").closest("label")!.getAttribute("title")).toBe(
      "Variant — Visual weight of the action.",
    );
  });

  it("o rótulo é visível em todo select do painel: no componente, no Contexto e nos grupos da tela", async () => {
    const themed = catalogDefinition({ theme: { modes: ["light", "dark"], locales: ["pt-BR", "en-US"] } });
    const container = await mount("/?component=actions.button", themed);
    const [context, card] = [...container.querySelectorAll(".ds-panel .ds-vcard")];
    // Com um componente aberto, nenhum select do painel fica sem rótulo à vista.
    expect([...context!.querySelectorAll(".ds-field__label")].map((item) => item.textContent)).toEqual([
      DEFAULT_LABELS.panel.theme,
      DEFAULT_LABELS.panel.locale,
    ]);
    expect(card!.querySelectorAll(".ds-field__label")).toHaveLength(4);
    expect(container.querySelectorAll(".ds-panel .ds-vcard .ds-visually-hidden")).toHaveLength(0);

    // Numa tela também: o Contexto e os grupos.
    await click(button(container, DEFAULT_LABELS.sidebar.screensTab));
    await click(container.querySelector<HTMLButtonElement>(".ds-sidebar .ds-item")!);
    expect(window.location.search).not.toContain("component=");
    const fields = [...container.querySelectorAll(".ds-panel .ds-vcard__field")];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) {
      expect(field.querySelector(":scope > .ds-field__label")?.textContent, field.textContent ?? "").toBeTruthy();
    }
    expect(container.querySelectorAll(".ds-panel .ds-visually-hidden")).toHaveLength(0);
  });

  it("todo select do painel traz o chevron do chrome por cima, no lugar da seta do navegador", async () => {
    const container = await mount("/?component=actions.button", catalogDefinition());
    const selects = [...container.querySelectorAll<HTMLSelectElement>(".ds-panel select.ds-select")];
    expect(selects.length).toBeGreaterThan(0);
    for (const item of selects) {
      const wrap = item.parentElement!;
      expect(wrap.className).toBe("ds-select-wrap");
      expect(wrap.querySelector("svg.ds-icon")!.getAttribute("aria-hidden")).toBe("true");
      // O rótulo continua sendo o nome acessível: o select segue dentro do label.
      expect(item.closest("label.ds-vcard__field")).not.toBeNull();
    }
  });

  it("mudar um controle vai para a URL e para o quadro por mensagem, sem recarregar", async () => {
    const container = await mount("/?component=actions.button", catalogDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const src = frame.getAttribute("src");
    const post = vi.spyOn(frame.contentWindow!, "postMessage");

    await choose(select(container, "Variant"), "danger");
    await choose(select(container, "Size"), "lg");
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=danger&c.size=lg");
    expect(frame.getAttribute("src")).toBe(src);
    expect(post).toHaveBeenLastCalledWith(
      {
        ds: 1,
        type: "location",
        url: `/?component=actions.button&fixture=default&c.variant=danger&c.size=lg&${FRAME_PARAM}=1`,
      },
      window.location.origin,
    );
    expect(select(container, "Variant").value).toBe("danger");

    // A fixture troca sem mexer nos controles, e voltar ao padrão tira o parâmetro.
    await choose(select(container, DEFAULT_LABELS.panel.componentVariations), "long");
    expect(window.location.search).toBe("?component=actions.button&fixture=long&c.variant=danger&c.size=lg");
    await choose(select(container, "Variant"), "primary");
    await choose(select(container, "Size"), "md");
    expect(window.location.search).toBe("?component=actions.button&fixture=long");
  });

  it("componente só com controles, sem fixtures, tem cartão e funciona", async () => {
    const container = await mount("/?component=forms.field", catalogDefinition());
    expect(container.querySelector(".ds-panel")!.textContent).not.toContain(
      DEFAULT_LABELS.panel.noComponentVariations,
    );
    expect(cardTitles(container)).toEqual(["Field"]);
    await choose(select(container, "Density"), "regular");
    expect(window.location.search).toBe("?component=forms.field&c.size=regular");
  });

  it("componente sem fixtures nem controles continua dizendo que não tem variações", async () => {
    const container = await mount("/?component=feedback.notice&c.variant=danger", catalogDefinition());
    expect(container.querySelector(".ds-panel .ds-vcard")).toBeNull();
    expect(container.querySelector(".ds-panel")!.textContent).toContain(DEFAULT_LABELS.panel.noComponentVariations);
    // Quem não declara controles não ganha aviso por um `c.*` perdido na URL.
    expect(container.querySelector(".ds-diagnostics__trigger")?.getAttribute("data-level")).not.toBe("warning");
  });

  it("\"Copiar link\" e \"Abrir em nova janela\" levam os controles", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      const container = await mount("/?component=actions.button&zoom=75", catalogDefinition());
      await choose(select(container, "Variant"), "danger");
      await click(button(container, DEFAULT_LABELS.topbar.copyLink));
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("/?component=actions.button&fixture=default&c.variant=danger&zoom=75"),
      );

      vi.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue({
        location: { href: "about:blank" },
      } as Window);
      await click(button(container, DEFAULT_LABELS.topbar.openFrame));
      expect(open).toHaveBeenCalledWith(
        `/?component=actions.button&fixture=default&c.variant=danger&${FRAME_PARAM}=1`,
        "_blank",
        "noopener",
      );
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("recarregar a URL reabre a mesma combinação", async () => {
    const container = await mount(
      "/?component=actions.button&fixture=long&c.variant=danger&c.state=disabled",
      catalogDefinition(),
    );
    expect(select(container, DEFAULT_LABELS.panel.componentVariations).value).toBe("long");
    expect(select(container, "Variant").value).toBe("danger");
    expect(select(container, "Size").value).toBe("md");
    expect(select(container, "State").value).toBe("disabled");
    expect(container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!.getAttribute("src")).toBe(
      `/?component=actions.button&fixture=long&c.variant=danger&c.state=disabled&${FRAME_PARAM}=1`,
    );
  });

  it("valor inválido na URL cai no padrão e vira aviso no diagnóstico", async () => {
    const container = await mount("/?component=actions.button&c.size=xl&c.ghost=1", catalogDefinition());
    expect(select(container, "Size").value).toBe("md");
    const trigger = container.querySelector<HTMLButtonElement>(".ds-diagnostics__trigger")!;
    expect(trigger.getAttribute("data-level")).toBe("warning");
    await click(trigger);
    const popover = container.querySelector(".ds-diagnostics__popover")!.textContent;
    expect(popover).toContain(DEFAULT_LABELS.diagnostics.invalidControl("size", "xl", "md"));
    expect(popover).toContain(DEFAULT_LABELS.diagnostics.unknownComponentControl("ghost", "1"));

    // A primeira troca no painel limpa da URL o que não é do componente.
    await choose(select(container, "Variant"), "danger");
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=danger");
  });

  it("trocar de componente não leva para o outro um `c.*` que não é dele", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger&c.size=lg", catalogDefinition());
    // `forms.field` também tem um controle `size`, com outras opções.
    await click(button(container, "Field"));
    expect(window.location.search).toBe("?component=forms.field");
    expect(select(container, "Density").value).toBe("compact");
    expect(container.querySelector(".ds-diagnostics__trigger")?.getAttribute("data-level")).not.toBe("warning");

    await choose(select(container, "Density"), "regular");
    await click(button(container, "Notice"));
    expect(window.location.search).toBe("?component=feedback.notice");

    // E de volta ao botão, ele abre nos padrões.
    await click(button(container, "Button"));
    expect(window.location.search).toBe("?component=actions.button&fixture=default");
    expect(select(container, "Variant").value).toBe("primary");
  });

  it("abrir uma tela a partir do componente deixa os controles dele para trás", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger&tab=info", catalogDefinition());
    await click(button(container, "Request queue"));
    expect(window.location.pathname).toBe("/requests");
    expect(window.location.search).not.toContain("c.variant");
  });

  it("Informações do componente listam os controles com o valor atual", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger&tab=info", catalogDefinition());
    const panel = container.querySelector(".ds-panel")!;
    const titles = [...panel.querySelectorAll(".ds-section__title")].map((item) => item.textContent);
    expect(titles).toEqual([DEFAULT_LABELS.info.component, DEFAULT_LABELS.info.controls, DEFAULT_LABELS.info.usedIn]);
    expect(panel.textContent).toContain("Danger");
    expect(panel.textContent).toContain("c.variant=danger");
    expect(panel.textContent).toContain("c.size=md");

    // Componente sem controles não ganha a seção.
    await click(button(container, "Notice"));
    expect(
      [...container.querySelectorAll(".ds-panel .ds-section__title")].map((item) => item.textContent),
    ).toEqual([DEFAULT_LABELS.info.component, DEFAULT_LABELS.info.usedIn]);
  });

  it("o filtro do painel alcança controles e opções do componente", async () => {
    const container = await mount("/?component=actions.button", catalogDefinition());
    const input = container.querySelector<HTMLInputElement>(".ds-panel .ds-search input")!;
    const visible = () =>
      [...container.querySelectorAll<HTMLElement>(".ds-panel [data-ds-filter]")]
        .filter((row) => !row.hidden && !row.closest("[hidden]"))
        .map((row) => row.textContent);

    await act(async () => setInputValue(input, "danger"));
    expect(visible()).toEqual([`Variant${DEFAULT_LABELS.panel.matrixAny}PrimarySecondaryDanger`]);
    await act(async () => setInputValue(input, "size"));
    expect(visible()).toEqual([`Size${DEFAULT_LABELS.panel.matrixAny}SmallMediumLarge`]);
    // A ação da seção também é uma linha do filtro.
    await act(async () => setInputValue(input, DEFAULT_LABELS.panel.matrix));
    expect(visible()).toEqual([DEFAULT_LABELS.panel.matrix]);
  });

  it("dentro do quadro, o preview recebe os controles com os padrões aplicados", async () => {
    const container = await mount(
      `/?component=actions.button&fixture=long&c.variant=danger&c.size=lg&${FRAME_PARAM}=1`,
      catalogDefinition(),
    );
    const controls = () => JSON.parse(container.querySelector("[data-testid='preview-controls']")!.textContent!);
    expect(controls()).toEqual({ variant: "danger", size: "lg", state: "enabled" });
    const rendered = container.querySelector("button")!;
    expect(rendered.textContent).toBe("Continue to the next step");
    expect(rendered.dataset.variant).toBe("danger");
    expect(rendered.dataset.size).toBe("lg");
  });

  it("dentro do quadro, valor inválido chega como o padrão, e sem controles o preview recebe objeto vazio", async () => {
    const container = await mount(`/?component=actions.button&c.size=xl&${FRAME_PARAM}=1`, catalogDefinition());
    expect(JSON.parse(container.querySelector("[data-testid='preview-controls']")!.textContent!)).toEqual({
      variant: "primary",
      size: "md",
      state: "enabled",
    });
    act(() => root?.unmount());
    document.body.innerHTML = "";

    const Probe = ({ controls }: ComponentPreviewProps) => <output>{JSON.stringify(controls)}</output>;
    const plain = await mount(
      `/?component=feedback.notice&c.variant=danger&${FRAME_PARAM}=1`,
      catalogDefinition({ components: [{ id: "feedback.notice", name: "Notice", preview: Probe }] }),
    );
    expect(plain.textContent).toBe("{}");
  });

  it("o quadro troca os controles por mensagem do pai, sem recarregar", () =>
    withParent(async (parent) => {
      const container = await mount(`/?component=actions.button&${FRAME_PARAM}=1`, catalogDefinition());
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", {
            origin: window.location.origin,
            source: parent as unknown as MessageEventSource,
            data: {
              ds: 1,
              type: "location",
              url: `/?component=actions.button&fixture=default&c.state=disabled&${FRAME_PARAM}=1`,
            },
          }),
        );
      });
      expect(container.querySelector("button")!.disabled).toBe(true);
    }));
});

describe("tema e idioma com um componente aberto", () => {
  const themed = (theme: ProductDefinition["theme"]) => catalogDefinition({ theme });
  const cardTitles = (container: HTMLElement) =>
    [...container.querySelectorAll(".ds-panel .ds-vcard__head [data-ds-filter-title]")].map((item) => item.textContent);

  it("com mais de um modo de tema, o cartão Contexto aparece antes do cartão do componente", async () => {
    const container = await mount("/?component=actions.button", themed({ modes: ["light", "dark"] }));
    expect(cardTitles(container)).toEqual([DEFAULT_LABELS.panel.context, "Button"]);
    const theme = select(container, DEFAULT_LABELS.panel.theme);
    expect([...theme.options].map((option) => option.value)).toEqual(["light", "dark"]);
    expect(theme.value).toBe("light");

    // Persona, rede e idioma único ficam de fora.
    const context = container.querySelector(".ds-panel .ds-vcard")!;
    expect(context.querySelectorAll("select")).toHaveLength(1);
  });

  it("trocar o tema vai para a URL e para o quadro, e convive com os controles", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger", themed({ modes: ["light", "dark"] }));
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const post = vi.spyOn(frame.contentWindow!, "postMessage");

    await choose(select(container, DEFAULT_LABELS.panel.theme), "dark");
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=danger&theme=dark");
    expect(post).toHaveBeenLastCalledWith(
      {
        ds: 1,
        type: "location",
        url: `/?component=actions.button&fixture=default&c.variant=danger&theme=dark&${FRAME_PARAM}=1`,
      },
      window.location.origin,
    );

    // O tema é do ambiente: segue para o próximo componente.
    await click(button(container, "Field"));
    expect(window.location.search).toBe("?component=forms.field&theme=dark");
    expect(select(container, DEFAULT_LABELS.panel.theme).value).toBe("dark");
  });

  it("com mais de um idioma, o seletor de idioma aparece junto", async () => {
    const container = await mount(
      "/?component=actions.button",
      themed({ modes: ["light", "dark"], locales: ["pt-BR", "en-US"] }),
    );
    await choose(select(container, DEFAULT_LABELS.panel.locale), "en-US");
    expect(new URLSearchParams(window.location.search).get("locale")).toBe("en-US");
    expect(select(container, DEFAULT_LABELS.panel.theme)).toBeTruthy();
  });

  it("componente sem variações ainda oferece o tema", async () => {
    const container = await mount("/?component=feedback.notice", themed({ modes: ["light", "dark"] }));
    expect(cardTitles(container)).toEqual([DEFAULT_LABELS.panel.context]);
    expect(container.querySelector(".ds-panel")!.textContent).toContain(DEFAULT_LABELS.panel.noComponentVariations);
  });

  it("com um modo só, ou nenhum, o painel do componente fica como antes", async () => {
    const container = await mount("/?component=actions.button", themed({ modes: ["light"], locales: ["pt-BR"] }));
    expect(cardTitles(container)).toEqual(["Button"]);
  });

  it("dentro do quadro, o preview recebe o tema e o idioma escolhidos", async () => {
    const container = await mount(
      `/?component=actions.button&theme=dark&locale=en-US&${FRAME_PARAM}=1`,
      themed({ modes: ["light", "dark"], locales: ["pt-BR", "en-US"] }),
    );
    expect(container.querySelector("[data-testid='preview-theme']")!.textContent).toBe("dark/en-US");
  });

  it("nas telas, o cartão Contexto continua com persona, rede, tema e idioma, nesta ordem", async () => {
    const container = await mount(
      "/requests?scenario=queue",
      themed({ modes: ["light", "dark"], locales: ["pt-BR", "en-US"] }),
    );
    const context = container.querySelector(".ds-panel .ds-vcard")!;
    expect([...context.querySelectorAll(".ds-field__label")].map((item) => item.textContent)).toEqual([
      DEFAULT_LABELS.panel.persona,
      DEFAULT_LABELS.panel.network,
      DEFAULT_LABELS.panel.theme,
      DEFAULT_LABELS.panel.locale,
    ]);
  });
});

describe("matriz de um componente: \"todos os valores\" em cada controle", () => {
  const ALL = "*";
  const full = (container: HTMLElement) => button(container, DEFAULT_LABELS.panel.matrix);
  const any = DEFAULT_LABELS.panel.matrixAny;
  const cardTitles = (container: HTMLElement) =>
    [...container.querySelectorAll(".ds-panel .ds-vcard__head [data-ds-filter-title]")].map((item) => item.textContent);
  const openOnAny = () => {
    const definition = catalogDefinition();
    return {
      ...definition,
      components: definition.components!.map((component) => ({
        ...component,
        controls: component.controls?.map((control) => ({ ...control, default: ALL })),
      })),
    };
  };

  it("o botão é a ação da seção do componente, no cabeçalho dela, e não um item solto do painel", async () => {
    const container = await mount(
      "/?component=actions.button",
      catalogDefinition({ theme: { modes: ["light", "dark"] } }),
    );
    // Age só sobre os controles do componente: fica na seção deles, ao lado do
    // título, e não na do Contexto.
    const head = full(container).closest(".ds-vcard__head")!;
    expect(head.querySelector("[data-ds-filter-title]")!.textContent).toBe("Button");
    expect(full(container).classList.contains("ds-vcard__action")).toBe(true);
    // Com ícone, como as abas; o texto do botão continua sendo só o rótulo.
    expect(full(container).querySelector("svg.ds-icon")).not.toBeNull();
    expect(full(container).textContent).toBe(DEFAULT_LABELS.panel.matrix);
    const body = container.querySelector(".ds-panel .ds-panel__body .ds-vcards")!;
    expect([...body.children].every((child) => child.classList.contains("ds-vcard"))).toBe(true);
    expect(cardTitles(container)).toEqual([DEFAULT_LABELS.panel.context, "Button"]);
    // Não é alternador: sem `aria-pressed`. Habilitado porque há controle com valor fixado.
    expect(full(container).hasAttribute("aria-pressed")).toBe(false);
    expect(full(container).disabled).toBe(false);
    expect(DEFAULT_LABELS.panel.matrix).toBe("Ver matriz completa");
  });

  it("componente sem controles não tem o botão", async () => {
    const container = await mount("/?component=actions.button", product());
    expect(
      [...container.querySelectorAll(".ds-panel button")].some(
        (item) => item.textContent === DEFAULT_LABELS.panel.matrix,
      ),
    ).toBe(false);
  });

  it("abre na combinação padrão; o botão põe todos os selects em \"todos\" e fica desabilitado", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger", catalogDefinition());
    const frame = container.querySelector<HTMLIFrameElement>("iframe[data-ds-frame]")!;
    const src = frame.getAttribute("src");
    const post = vi.spyOn(frame.contentWindow!, "postMessage");
    expect(select(container, "Variant").value).toBe("danger");
    expect(select(container, "Size").value).toBe("md");

    await click(full(container));
    const search = "?component=actions.button&fixture=default&c.variant=*&c.size=*&c.state=*";
    expect(window.location.search).toBe(search);
    for (const name of ["Variant", "Size", "State"]) {
      expect(select(container, name).value).toBe(ALL);
      expect(select(container, name).selectedOptions[0]!.textContent).toBe(any);
    }
    expect(full(container).disabled).toBe(true);
    // A fixture não entra na matriz: continua uma por vez.
    expect(select(container, DEFAULT_LABELS.panel.componentVariations).value).toBe("default");
    // O quadro recebe por mensagem, sem recarregar.
    expect(frame.getAttribute("src")).toBe(src);
    expect(post).toHaveBeenLastCalledWith(
      { ds: 1, type: "location", url: `/${search}&${FRAME_PARAM}=1` },
      window.location.origin,
    );
  });

  it("fixar qualquer propriedade reabilita o botão; voltar todas para \"todos\" o desabilita", async () => {
    const container = await mount(
      "/?component=actions.button&c.variant=*&c.size=*&c.state=*",
      catalogDefinition(),
    );
    expect(full(container).disabled).toBe(true);

    await choose(select(container, "Variant"), "danger");
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=danger&c.size=*&c.state=*");
    expect(full(container).disabled).toBe(false);

    // Fixar no padrão do controle tira o parâmetro: a ausência é o padrão.
    await choose(select(container, "Size"), "md");
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=danger&c.state=*");
    expect(select(container, "Size").value).toBe("md");

    await choose(select(container, "Variant"), ALL);
    await choose(select(container, "Size"), ALL);
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=*&c.size=*&c.state=*");
    expect(full(container).disabled).toBe(true);
  });

  it("um select sozinho põe a propriedade em \"todos\", sem passar pelo botão", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger", catalogDefinition());
    await choose(select(container, "Size"), ALL);
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=danger&c.size=*");
    expect(full(container).disabled).toBe(false);
  });

  it("\"Copiar link\", \"Abrir em nova janela\" e a recarga levam os `*`", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      const container = await mount("/?component=actions.button&c.variant=*&c.state=disabled&zoom=75", catalogDefinition());
      expect(select(container, "Variant").value).toBe(ALL);
      expect(select(container, "State").value).toBe("disabled");

      await click(button(container, DEFAULT_LABELS.topbar.copyLink));
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("/?component=actions.button&c.variant=*&c.state=disabled&zoom=75"),
      );
      vi.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue({
        location: { href: "about:blank" },
      } as Window);
      await click(button(container, DEFAULT_LABELS.topbar.openFrame));
      expect(open).toHaveBeenCalledWith(
        `/?component=actions.button&c.variant=*&c.state=disabled&${FRAME_PARAM}=1`,
        "_blank",
        "noopener",
      );
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("trocar de componente não leva os `*` do anterior", async () => {
    const container = await mount("/?component=actions.button&c.variant=*&c.size=*&c.state=*", catalogDefinition());
    await click(button(container, "Field"));
    expect(window.location.search).toBe("?component=forms.field");
    expect(select(container, "Density").value).toBe("compact");
    expect(full(container).disabled).toBe(false);
    await click(button(container, "Notice"));
    expect(window.location.search).toBe("?component=feedback.notice");
  });

  it("Informações mostram \"todos os valores\" com o `c.<id>=*` que o reproduz", async () => {
    const container = await mount("/?component=actions.button&c.variant=danger&c.size=*&tab=info", catalogDefinition());
    const panel = container.querySelector(".ds-panel")!;
    expect(panel.textContent).toContain("c.variant=danger");
    expect(panel.textContent).toContain(`Size${any} c.size=*`);
    expect(panel.textContent).toContain("c.state=enabled");
  });

  it("`default: \"*\"` no controle faz o componente abrir na matriz completa, com o botão desabilitado", async () => {
    const container = await mount("/?component=actions.button", openOnAny());
    for (const name of ["Variant", "Size", "State"]) expect(select(container, name).value).toBe(ALL);
    expect(full(container).disabled).toBe(true);

    // Aqui o valor inicial é "todos": fixar escreve o valor, mesmo a primeira opção.
    await choose(select(container, "Variant"), "primary");
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.variant=primary");
    expect(full(container).disabled).toBe(false);
    await click(full(container));
    expect(window.location.search).toBe("?component=actions.button&fixture=default");
    expect(full(container).disabled).toBe(true);
  });

  describe("dentro do quadro", () => {
    const read = (container: HTMLElement) => ({
      controls: JSON.parse(container.querySelector("[data-testid='preview-controls']")!.textContent!),
      freeControls: JSON.parse(container.querySelector("[data-testid='preview-free']")!.textContent!),
    });

    it("com todos fixados, o preview recebe a combinação e nenhum controle solto", async () => {
      const container = await mount(`/?component=actions.button&c.variant=danger&${FRAME_PARAM}=1`, catalogDefinition());
      expect(read(container)).toEqual({
        controls: { variant: "danger", size: "md", state: "enabled" },
        freeControls: [],
      });
    });

    it("na matriz completa, todos chegam soltos, e `controls` continua completo com os padrões", async () => {
      const container = await mount(
        `/?component=actions.button&c.variant=*&c.size=*&c.state=*&${FRAME_PARAM}=1`,
        catalogDefinition(),
      );
      expect(read(container)).toEqual({
        controls: { variant: "primary", size: "md", state: "enabled" },
        freeControls: ["variant", "size", "state"],
      });
    });

    it("na matriz filtrada, só os que estão em \"todos\" chegam soltos; o preview nunca vê `*`", async () => {
      const container = await mount(
        `/?component=actions.button&c.variant=danger&c.state=*&${FRAME_PARAM}=1`,
        catalogDefinition(),
      );
      expect(read(container)).toEqual({
        controls: { variant: "danger", size: "md", state: "enabled" },
        freeControls: ["state"],
      });
      // Um preview que ignora `freeControls` mostra uma combinação válida.
      expect(container.querySelector("button")!.dataset.variant).toBe("danger");
      expect(container.querySelector("button")!.disabled).toBe(false);
    });

    it("com `default: \"*\"`, o solto vem em `controls` com a primeira opção", async () => {
      const container = await mount(`/?component=actions.button&c.size=lg&${FRAME_PARAM}=1`, openOnAny());
      expect(read(container)).toEqual({
        controls: { variant: "primary", size: "lg", state: "enabled" },
        freeControls: ["variant", "state"],
      });
    });

    it("componente sem controles recebe `controls` e `freeControls` vazios", async () => {
      const Probe = ({ controls, freeControls }: ComponentPreviewProps) => (
        <output>{JSON.stringify({ controls, freeControls })}</output>
      );
      const container = await mount(
        `/?component=feedback.notice&c.size=*&${FRAME_PARAM}=1`,
        catalogDefinition({ components: [{ id: "feedback.notice", name: "Notice", preview: Probe }] }),
      );
      expect(container.textContent).toBe(JSON.stringify({ controls: {}, freeControls: [] }));
    });
  });
});

describe("controle booleano é toggle", () => {
  const ALL = "*";
  const p = DEFAULT_LABELS.panel;
  const bool = (id: string, extra: Partial<Control> = {}): Control => ({
    id,
    label: id,
    options: [
      { value: "false", label: "false" },
      { value: "true", label: "true" },
    ],
    ...extra,
  });
  const flat = bool("flat", { default: ALL, description: "No shadow." });
  const rounded = bool("rounded");
  const withControls = (...controls: NonNullable<ComponentPreview["controls"]>) =>
    catalogDefinition({
      components: [{ id: "actions.button", name: "Button", preview: TunableButtonPreview, controls }],
    });
  const url = "/?component=actions.button";

  const rows = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLElement>(".ds-panel .ds-vcard__toggle"),
  ];
  const row = (container: HTMLElement, name: string) => {
    const found = rows(container).find((item) => item.querySelector("label")?.textContent === name);
    if (!found) throw new Error(`Toggle não encontrado: ${name}`);
    return found;
  };
  const toggle = (container: HTMLElement, name: string) =>
    row(container, name).querySelector<HTMLButtonElement>('[role="checkbox"]')!;
  const state = (container: HTMLElement, name: string) => ({
    checked: toggle(container, name).getAttribute("aria-checked"),
    text: row(container, name).querySelector(".ds-toggle__value")!.textContent,
  });
  const release = (container: HTMLElement, name: string) =>
    row(container, name).querySelector<HTMLButtonElement>("button.ds-toggle__value");

  it("a regra é só os valores: `false` e `true`, em qualquer ordem, com qualquer rótulo", async () => {
    const options = (...values: string[]) => values.map((value) => ({ value, label: value }));
    const container = await mount(
      url,
      withControls(
        flat,
        bool("reversed", { options: options("true", "false") }),
        bool("named", {
          options: [
            { value: "false", label: "Off" },
            { value: "true", label: "On" },
          ],
        }),
        bool("three", { options: options("false", "true", "auto") }),
        bool("one", { options: options("true") }),
        bool("yesno", { options: options("no", "yes") }),
        bool("cased", { options: options("False", "True") }),
      ),
    );
    expect(rows(container).map((item) => item.querySelector("label")!.textContent)).toEqual([
      "flat",
      "reversed",
      "named",
    ]);
    // Os outros continuam select, e um booleano não tem select nenhum.
    for (const name of ["three", "one", "yesno", "cased"]) expect(select(container, name)).toBeTruthy();
    expect(container.querySelectorAll(".ds-panel select")).toHaveLength(4);
    // O texto ao lado é o rótulo da opção; a ordem não muda quem é ligado.
    expect(state(container, "reversed")).toEqual({ checked: "true", text: "true" });
    expect(state(container, "named")).toEqual({ checked: "false", text: "Off" });
  });

  it("três estados: do meio o clique liga, depois alterna, e o texto volta para \"todos\"", async () => {
    const container = await mount(url, withControls(flat, rounded));
    expect(state(container, "flat")).toEqual({ checked: "mixed", text: p.matrixAnyShort });
    // Em "todos" não há para onde voltar: o texto não é botão.
    expect(release(container, "flat")).toBeNull();
    expect(window.location.search).toBe("?component=actions.button");

    await click(toggle(container, "flat"));
    expect(state(container, "flat")).toEqual({ checked: "true", text: "true" });
    expect(window.location.search).toBe("?component=actions.button&c.flat=true");
    await click(toggle(container, "flat"));
    expect(state(container, "flat")).toEqual({ checked: "false", text: "false" });
    expect(window.location.search).toBe("?component=actions.button&c.flat=false");

    // `default: "*"`: voltar a "todos" é a ausência do parâmetro.
    await click(release(container, "flat")!);
    expect(state(container, "flat")).toEqual({ checked: "mixed", text: p.matrixAnyShort });
    expect(window.location.search).toBe("?component=actions.button");
    // O botão do texto deixou de existir; o foco fica na linha, no toggle.
    expect(document.activeElement).toBe(toggle(container, "flat"));

    // Com outro valor inicial, "todos" é o `*` de sempre.
    expect(state(container, "rounded")).toEqual({ checked: "false", text: "false" });
    await click(release(container, "rounded")!);
    expect(window.location.search).toBe("?component=actions.button&c.rounded=*");
    expect(state(container, "rounded").checked).toBe("mixed");
  });

  it("a URL reabre cada estado, e valor inválido cai no padrão com aviso", async () => {
    const definition = withControls(bool("a"), bool("b"), bool("c"), bool("d"));
    const container = await mount(`${url}&c.a=true&c.b=false&c.c=*&c.d=maybe`, definition);
    expect(["a", "b", "c", "d"].map((name) => state(container, name).checked)).toEqual([
      "true",
      "false",
      "mixed",
      "false",
    ]);
    expect(container.querySelector(".ds-diagnostics__trigger")!.getAttribute("data-level")).toBe("warning");
  });

  it("\"Ver matriz completa\" solta os toggles junto com os selects", async () => {
    const size = {
      id: "size",
      label: "Size",
      options: [
        { value: "sm", label: "Small" },
        { value: "md", label: "Medium" },
      ],
    };
    const container = await mount(url, withControls(size, rounded));
    await click(button(container, p.matrix));
    expect(state(container, "rounded").checked).toBe("mixed");
    expect(select(container, "Size").value).toBe(ALL);
    expect(button(container, p.matrix).disabled).toBe(true);
    await click(toggle(container, "rounded"));
    expect(button(container, p.matrix).disabled).toBe(false);
  });

  it("o preview recebe os mesmos textos de sempre em `controls` e `freeControls`", async () => {
    const container = await mount(`${url}&c.rounded=true&${FRAME_PARAM}=1`, withControls(flat, rounded));
    expect(JSON.parse(container.querySelector("[data-testid='preview-controls']")!.textContent!)).toEqual({
      flat: "false",
      rounded: "true",
    });
    expect(JSON.parse(container.querySelector("[data-testid='preview-free']")!.textContent!)).toEqual(["flat"]);
  });

  it("acessibilidade: nome é o rótulo, botões nativos na ordem do Tab, e nada aninhado", async () => {
    const container = await mount(`${url}&c.flat=true`, withControls(flat));
    const box = toggle(container, "flat");
    const label = row(container, "flat").querySelector("label")!;
    // `<button>` nativo: Tab, Espaço e Enter vêm do navegador (conferidos no e2e do template).
    expect(box.tagName).toBe("BUTTON");
    expect(box.type).toBe("button");
    expect(box.tabIndex).toBe(0);
    expect(label.htmlFor).toBe(box.id);
    expect([...box.labels!].map((item) => item.textContent)).toEqual(["flat"]);
    expect(box.hasAttribute("aria-label")).toBe(false);
    expect(label.title).toBe("flat — No shadow.");

    // O texto que volta a "todos" tem nome próprio, que contém o que está escrito.
    const back = release(container, "flat")!;
    expect(back.type).toBe("button");
    expect(back.getAttribute("aria-label")).toBe(p.matrixRelease("flat", "true"));
    expect(back.getAttribute("aria-label")).toContain(back.textContent!);
    expect(back.closest("label")).toBeNull();
    expect(back.parentElement!.closest("button")).toBeNull();
    expect(label.querySelector("button")).toBeNull();

    // Clicar no rótulo é clicar no toggle.
    await click(label);
    expect(state(container, "flat").checked).toBe("false");
  });

  it("o filtro acha pelo rótulo, pelo valor à vista e pelos que não estão à vista", async () => {
    const container = await mount(url, withControls(flat, rounded));
    const input = container.querySelector<HTMLInputElement>(".ds-panel .ds-search input")!;
    const visible = () =>
      rows(container)
        .filter((item) => !item.hidden)
        .map((item) => item.querySelector("label")!.textContent);
    await act(async () => setInputValue(input, "FLAT"));
    expect(visible()).toEqual(["flat"]);
    await act(async () => setInputValue(input, "true"));
    expect(visible()).toEqual(["flat", "rounded"]);
    await act(async () => setInputValue(input, p.matrixAny));
    expect(visible()).toEqual(["flat", "rounded"]);
    await act(async () => setInputValue(input, "nothing here"));
    expect(visible()).toEqual([]);
  });

  it("numa tela o toggle tem só dois estados, e o texto não é botão", async () => {
    const definition = product({
      routes: [
        {
          path: "/requests",
          screen: RequestScreen,
          name: "Request queue",
          controls: [{ id: "list", title: "List", controls: [bool("dense")] }],
        },
      ],
    });
    const container = await mount("/requests", definition);
    expect(state(container, "dense")).toEqual({ checked: "false", text: "false" });
    expect(release(container, "dense")).toBeNull();
    await click(toggle(container, "dense"));
    expect(state(container, "dense")).toEqual({ checked: "true", text: "true" });
    expect(new URLSearchParams(window.location.search).get("c.dense")).toBe("true");
    expect(release(container, "dense")).toBeNull();
    await click(toggle(container, "dense"));
    expect(new URLSearchParams(window.location.search).has("c.dense")).toBe(false);
  });
});

describe("grupos de controles num componente do catálogo", () => {
  const ALL = "*";
  const any = DEFAULT_LABELS.panel.matrixAny;
  const full = (container: HTMLElement) => button(container, DEFAULT_LABELS.panel.matrix);
  const hasFull = (container: HTMLElement) =>
    [...container.querySelectorAll(".ds-panel button")].some(
      (item) => item.textContent === DEFAULT_LABELS.panel.matrix,
    );
  const cards = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>(".ds-panel .ds-vcard")].map((card) => ({
      title: card.querySelector("[data-ds-filter-title]")!.textContent,
      fields: [...card.querySelectorAll(".ds-field__label")].map((item) => item.textContent),
    }));
  const surface = {
    id: "surface",
    label: "Surface",
    options: [
      { value: "plain", label: "Plain" },
      { value: "raised", label: "Raised" },
    ],
  };
  /**
   * O botão do catálogo de teste com os mesmos controles em blocos: variante e
   * estado num grupo, tamanho solto, e um grupo de como ver, fora da matriz.
   */
  const grouped = (view: object = {}) => {
    const definition = catalogDefinition();
    const [base, ...rest] = definition.components!;
    const [variant, size, state] = base!.controls as Control[];
    return {
      ...definition,
      components: [
        {
          ...base!,
          controls: [
            { id: "look", title: "Look", note: "Change together.", controls: [variant!, state!] },
            size!,
            { id: "view", title: "View", matrix: false, controls: [surface], ...view },
          ],
        },
        ...rest,
      ],
    };
  };

  it("uma seção por grupo, na ordem declarada; o controle fora de grupo fica na seção do componente", async () => {
    const container = await mount("/?component=actions.button", grouped());
    expect(cards(container)).toEqual([
      { title: "Button", fields: [DEFAULT_LABELS.panel.componentVariations, "Size"] },
      { title: "Look", fields: ["Variant", "State"] },
      { title: "View", fields: ["Surface"] },
    ]);
    // A nota do grupo é a dica do título, como nos grupos de uma tela.
    const titles = [...container.querySelectorAll<HTMLElement>(".ds-panel .ds-vcard [data-ds-filter-title]")];
    expect(titles[1]!.title).toBe("Look — Change together.");
    expect(titles[2]!.title).toBe("View");
  });

  it("o botão continua no cabeçalho da seção do componente, acima de todas as propriedades", async () => {
    const container = await mount("/?component=actions.button", grouped());
    const head = full(container).closest(".ds-vcard__head")!;
    expect(head.querySelector("[data-ds-filter-title]")!.textContent).toBe("Button");
    expect(container.querySelectorAll(".ds-panel .ds-vcard__action")).toHaveLength(1);
    expect(head.closest(".ds-vcard")).toBe(container.querySelector(".ds-panel .ds-vcard"));
  });

  it("com tudo em grupos e sem fixture, a seção do componente é só o cabeçalho com o botão", async () => {
    const definition = grouped();
    const [base, ...rest] = definition.components!;
    const onlyGroups = {
      ...definition,
      components: [
        { ...base!, fixtures: undefined, controls: base!.controls!.filter((item) => "controls" in item) },
        ...rest,
      ],
    };
    const container = await mount("/?component=actions.button", onlyGroups);
    expect(cards(container)).toEqual([
      { title: "Button", fields: [] },
      { title: "Look", fields: ["Variant", "State"] },
      { title: "View", fields: ["Surface"] },
    ]);
    expect(container.querySelector(".ds-panel .ds-vcard")!.querySelector(".ds-vcard__body")).toBeNull();
    expect(full(container).disabled).toBe(false);
  });

  it("\"Ver matriz completa\" solta os controles da matriz e deixa o grupo de fora no valor em que está", async () => {
    const container = await mount("/?component=actions.button&c.surface=raised", grouped());
    expect(select(container, "Surface").value).toBe("raised");
    await click(full(container));
    expect(window.location.search).toBe(
      "?component=actions.button&fixture=default&c.variant=*&c.state=*&c.size=*&c.surface=raised",
    );
    for (const name of ["Variant", "State", "Size"]) expect(select(container, name).value).toBe(ALL);
    expect(select(container, "Surface").value).toBe("raised");
    // Desabilitado: todos os OUTROS já estão em "todos". O grupo de fora não conta.
    expect(full(container).disabled).toBe(true);
  });

  it("mexer no controle de fora não reabilita o botão; filtrar uma propriedade, sim", async () => {
    const container = await mount("/?component=actions.button&c.variant=*&c.state=*&c.size=*", grouped());
    expect(full(container).disabled).toBe(true);
    await choose(select(container, "Surface"), "raised");
    expect(full(container).disabled).toBe(true);
    await choose(select(container, "State"), "disabled");
    expect(full(container).disabled).toBe(false);
    await click(full(container));
    expect(window.location.search).toBe(
      "?component=actions.button&fixture=default&c.variant=*&c.state=*&c.size=*&c.surface=raised",
    );
  });

  it("o select do controle de fora ainda oferece \"todos os valores\", para quem escolher à mão", async () => {
    const container = await mount("/?component=actions.button", grouped());
    expect(select(container, "Surface").options[0]!.textContent).toBe(any);
    await choose(select(container, "Surface"), ALL);
    expect(window.location.search).toBe("?component=actions.button&fixture=default&c.surface=*");
    // O botão não desfaz a escolha: ele não mexe no grupo de fora.
    await click(full(container));
    expect(select(container, "Surface").value).toBe(ALL);
    expect(window.location.search).toBe(
      "?component=actions.button&fixture=default&c.variant=*&c.state=*&c.size=*&c.surface=*",
    );
  });

  it("`matrix: true` é o padrão: o grupo entra na matriz como os controles soltos", async () => {
    const container = await mount("/?component=actions.button", grouped({ matrix: true }));
    await click(full(container));
    expect(window.location.search).toBe(
      "?component=actions.button&fixture=default&c.variant=*&c.state=*&c.size=*&c.surface=*",
    );
    expect(full(container).disabled).toBe(true);
  });

  it("componente só com controles fora da matriz não tem o botão", async () => {
    const definition = grouped();
    const [base, ...rest] = definition.components!;
    const container = await mount("/?component=actions.button", {
      ...definition,
      components: [
        { ...base!, controls: [{ id: "view", title: "View", matrix: false, controls: [surface] }] },
        ...rest,
      ],
    });
    expect(cards(container).map((card) => card.title)).toEqual(["Button", "View"]);
    expect(hasFull(container)).toBe(false);
  });

  it("grupo sem controle não é desenhado", async () => {
    const container = await mount("/?component=actions.button", grouped({ controls: [] }));
    expect(cards(container).map((card) => card.title)).toEqual(["Button", "Look"]);
  });

  it("o filtro do painel acha o grupo pelo título e mostra os selects dele", async () => {
    const container = await mount("/?component=actions.button", grouped());
    const input = container.querySelector<HTMLInputElement>(".ds-panel .ds-search input")!;
    await act(async () => setInputValue(input, "look"));
    const visible = [...container.querySelectorAll<HTMLElement>(".ds-panel .ds-vcard")]
      .filter((card) => !card.hidden)
      .map((card) => card.querySelector("[data-ds-filter-title]")!.textContent);
    expect(visible).toEqual(["Look"]);
    expect(select(container, "Variant").closest<HTMLElement>("[data-ds-filter]")!.hidden).toBe(false);
  });

  it("Informações lista todos os controles, de grupo ou não, na ordem declarada", async () => {
    const container = await mount("/?component=actions.button&c.surface=*&tab=info", grouped());
    const terms = [...container.querySelectorAll(".ds-panel .ds-section")]
      .find((section) => section.querySelector(".ds-section__title")!.textContent === DEFAULT_LABELS.info.controls)!
      .querySelectorAll("dt");
    expect([...terms].map((item) => item.textContent)).toEqual(["Variant", "State", "Size", "Surface"]);
    expect(container.querySelector(".ds-panel")!.textContent).toContain(`Surface${any} c.surface=*`);
  });

  it("dentro do quadro, o preview recebe o mapa e a lista planos, sem saber de grupo", async () => {
    const container = await mount(
      `/?component=actions.button&c.variant=danger&c.size=*&c.surface=*&${FRAME_PARAM}=1`,
      grouped(),
    );
    expect(JSON.parse(container.querySelector("[data-testid='preview-controls']")!.textContent!)).toEqual({
      variant: "danger",
      state: "enabled",
      size: "md",
      surface: "plain",
    });
    expect(JSON.parse(container.querySelector("[data-testid='preview-free']")!.textContent!)).toEqual([
      "size",
      "surface",
    ]);
  });

  it("um `c.*` com o id de um grupo é controle desconhecido no diagnóstico", async () => {
    const container = await mount("/?component=actions.button&c.look=x", grouped());
    await click(container.querySelector<HTMLButtonElement>(".ds-diagnostics__trigger")!);
    expect(container.querySelector(".ds-diagnostics__popover")!.textContent).toContain(
      DEFAULT_LABELS.diagnostics.unknownComponentControl("look", "x"),
    );
  });
});

describe("caminhos", () => {
  const f = DEFAULT_LABELS.walkthroughs;
  const declared: ProductDefinition["walkthroughs"] = [
    {
      id: "review",
      title: "Review a request",
      steps: [
        { route: "/requests", scenario: "queue" },
        { route: "/requests/:id", scenario: "detail", via: "Open the request" },
      ],
    },
  ];
  const walkthroughsTab = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLButtonElement>(".ds-sidebar [role='tab']")].find(
      (tab) => tab.querySelector(".ds-tab__label")?.textContent === DEFAULT_LABELS.sidebar.walkthroughsTab,
    )!;
  const steps = (container: HTMLElement) =>
    [...container.querySelectorAll(".ds-walkthrough__steps .ds-item__title")].map((item) => item.textContent);

  afterEach(() => window.localStorage.removeItem("ds:walkthroughs:reference"));

  it("a aba Caminhos lista os declarados, e abrir um passo abre a tela no cenário dele", async () => {
    const container = await mount("/requests?scenario=queue", product({ walkthroughs: declared }));
    await click(walkthroughsTab(container));
    expect(container.querySelector(".ds-walkthrough .ds-group-section__title")?.textContent).toBe("Review a request");
    expect(steps(container)).toEqual([f.stepName(1, "Request queue"), f.stepName(2, "Request detail")]);

    await click(container.querySelectorAll(".ds-walkthrough__steps .ds-item")[1]!);
    expect(window.location.pathname).toBe("/requests/REQ-1");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("scenario")).toBe("detail");
    expect(params.get("walkthroughId")).toBe("review");
    expect(params.get("walkthroughStep")).toBe("2");
    // O passo aberto fica marcado, e a aba continua a de Caminhos.
    expect(container.querySelector(".ds-walkthrough__steps [aria-current='true']")?.textContent).toContain("Request detail");
    expect(walkthroughsTab(container).getAttribute("aria-selected")).toBe("true");
  });

  /** No editor o número fica na bolinha; o nome vem sem ele. */
  const editorSteps = (container: HTMLElement) =>
    [...container.querySelectorAll(".ds-walkthrough-step")].map(
      (item) => `${item.querySelector(".ds-walkthrough-step__n")?.textContent}. ${item.querySelector(".ds-walkthrough-step__name")?.textContent}`,
    );
  const menuOf = async (container: HTMLElement, title: string) => {
    await click(button(container, f.actions(title)));
    return container.querySelector<HTMLElement>(".ds-menu")!;
  };
  const menuItem = (menu: HTMLElement, name: string) =>
    [...menu.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find((item) => item.textContent === name)!;

  it("Novo caminho abre o editor gravando: a tela aberta é o passo 1, e cada tela aberta depois vira o próximo", async () => {
    const container = await mount("/requests?scenario=queue");
    await click(walkthroughsTab(container));
    expect(container.querySelector(".ds-walkthroughs .ds-empty")?.textContent).toBe(f.empty);

    await click(button(container, f.newWalkthrough));
    // O editor toma a aba: nome em foco e selecionado, gravação ligada.
    const name = container.querySelector<HTMLInputElement>(".ds-walkthrough-editor input")!;
    expect(name.value).toBe(f.untitled(1));
    expect(document.activeElement).toBe(name);
    expect(container.querySelector(".ds-walkthrough-rec")?.getAttribute("data-on")).toBe("true");
    expect(editorSteps(container)).toEqual([f.stepName(1, "Request queue")]);

    // Gravando, abrir telas por outra aba: a aba não volta sozinha, e a faixa
    // no alto diz que grava e leva de volta ao editor.
    await click(button(container, DEFAULT_LABELS.sidebar.screensTab));
    await click(button(container, "Request detail"));
    // Abrir a mesma tela de novo não repete o passo.
    await click(button(container, "Request detail"));
    const bar = container.querySelector(".ds-walkthrough-recording")!;
    expect(bar.textContent).toContain(f.recording(f.untitled(1)));
    expect(bar.textContent).toContain(f.stepsSoFar(2));
    await click(button(container, f.backToWalkthrough));
    expect(container.querySelector(".ds-walkthrough-recording")).toBeNull();
    expect(editorSteps(container)).toEqual([f.stepName(1, "Request queue"), f.stepName(2, "Request detail")]);

    // Pausado, abrir uma tela não grava.
    await click(button(container, f.pause));
    expect(container.querySelector(".ds-walkthrough-rec")?.getAttribute("data-on")).toBeNull();
    await click(button(container, DEFAULT_LABELS.sidebar.screensTab));
    // O item da fila leva a contagem de variações no texto.
    await click(
      [...container.querySelectorAll(".ds-sidebar .ds-item")].find(
        (item) => item.querySelector(".ds-item__title")?.textContent === "Request queue",
      )!,
    );
    expect(container.querySelector(".ds-walkthrough-recording")).toBeNull();
    await click(walkthroughsTab(container));
    expect(editorSteps(container)).toHaveLength(2);

    await click(button(container, f.done));
    expect(container.querySelector(".ds-walkthrough-editor")).toBeNull();
    expect(steps(container)).toEqual([f.stepName(1, "Request queue"), f.stepName(2, "Request detail")]);
    const stored = JSON.parse(window.localStorage.getItem("ds:walkthroughs:reference") ?? "[]");
    expect(stored).toEqual([
      {
        id: "draft-1",
        title: f.untitled(1),
        steps: [
          { route: "/requests", scenario: "queue" },
          { route: "/requests/:id", scenario: "detail" },
        ],
      },
    ]);
  });

  it("concluir um rascunho sem passos não deixa nada para trás", async () => {
    const container = await mount("/?canvas=walkthroughs");
    await click(walkthroughsTab(container));
    await click(button(container, f.newWalkthrough));
    // Do canvas de caminhos, gravar leva ao de telas; nada aberto, nada gravado.
    expect(new URLSearchParams(window.location.search).get("canvas")).toBe("screens");
    expect(container.querySelector(".ds-walkthrough-editor__empty")?.textContent).toBe(f.noStepsRecording);
    await click(button(container, f.back));
    expect(container.querySelector(".ds-walkthrough-editor")).toBeNull();
    expect(window.localStorage.getItem("ds:walkthroughs:reference")).toBe("[]");
  });

  it("um rascunho se edita à mão e vira código para colar no produto", async () => {
    window.localStorage.setItem(
      "ds:walkthroughs:reference",
      JSON.stringify([{ id: "draft-1", title: "Draft", steps: [{ route: "/requests", scenario: "queue" }] }]),
    );
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const container = await mount("/requests?scenario=queue");
    await click(walkthroughsTab(container));

    await click(menuItem(await menuOf(container, "Draft"), f.edit));
    // Editar um rascunho que existe não liga a gravação.
    expect(container.querySelector(".ds-walkthrough-rec")?.getAttribute("data-on")).toBeNull();
    const title = container.querySelector<HTMLInputElement>(".ds-walkthrough-editor input")!;
    await act(async () => setInputValue(title, "Decide a request"));
    await choose(container.querySelector<HTMLSelectElement>(`select[aria-label="${f.addStep}"]`)!, "/requests/:id");
    const via = container.querySelector<HTMLInputElement>(`input[aria-label="${f.viaField(2)}"]`)!;
    await act(async () => setInputValue(via, "Open it"));
    await click(button(container, f.moveUp(2)));
    expect(editorSteps(container)).toEqual([f.stepName(1, "Request detail"), f.stepName(2, "Request queue")]);

    await click(button(container, f.copyCode));
    expect(writeText).toHaveBeenCalledWith(
      [
        "{",
        '  id: "decide-a-request",',
        '  title: "Decide a request",',
        "  steps: [",
        '    { route: "/requests/:id", via: "Open it" },',
        '    { route: "/requests", scenario: "queue" },',
        "  ],",
        "},",
      ].join("\n"),
    );
    expect(container.querySelector(".ds-walkthrough-editor .ds-walkthrough__notice")?.textContent).toBe(f.copied);

    await click(button(container, f.done));
    expect(steps(container)).toEqual([f.stepName(1, "Request detail"), f.stepName(2, "Request queue")]);

    // Apagar avisa e dá para desfazer.
    await click(menuItem(await menuOf(container, "Decide a request"), f.remove));
    expect(window.localStorage.getItem("ds:walkthroughs:reference")).toBe("[]");
    expect(container.querySelector(".ds-walkthrough__undo")?.textContent).toContain(f.removed("Decide a request"));
    await click(button(container, f.undo));
    expect(steps(container)).toEqual([f.stepName(1, "Request detail"), f.stepName(2, "Request queue")]);
  });

  it("as ações de um caminho ficam num menu com texto, que se usa pelo teclado", async () => {
    const container = await mount("/requests?scenario=queue", product({ walkthroughs: declared }));
    await click(walkthroughsTab(container));
    // Nenhuma fileira de ícones na lista: só o botão do menu, no canto do cabeçalho.
    expect(container.querySelectorAll(".ds-walkthroughs .ds-walkthrough > .ds-menu-anchor .ds-btn")).toHaveLength(1);
    expect(container.querySelectorAll(".ds-walkthroughs .ds-btn--icon")).toHaveLength(1);

    const trigger = button(container, f.actions("Review a request"));
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    const menu = await menuOf(container, "Review a request");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    // Declarado: duplicar e copiar, sem editar nem apagar.
    expect([...menu.querySelectorAll("[role='menuitem']")].map((item) => item.textContent)).toEqual([
      f.duplicate,
      f.copyCode,
    ]);
    expect(document.activeElement).toBe(menuItem(menu, f.duplicate));
    await act(async () => {
      menu.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement).toBe(menuItem(menu, f.copyCode));
    await act(async () => {
      menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector(".ds-menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Clique fora fecha.
    await menuOf(container, "Review a request");
    await act(async () => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(container.querySelector(".ds-menu")).toBeNull();

    // Duplicar abre a cópia no editor, com outro nome.
    await click(menuItem(await menuOf(container, "Review a request"), f.duplicate));
    const name = container.querySelector<HTMLInputElement>(".ds-walkthrough-editor input")!;
    expect(name.value).toBe(f.copyOf("Review a request"));
    expect(editorSteps(container)).toEqual([f.stepName(1, "Request queue"), f.stepName(2, "Request detail")]);
  });
});
