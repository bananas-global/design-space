import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { DesignSpace } from "./shell/DesignSpace.js";
import { DEFAULT_LABELS } from "./shell/labels.js";
import { BOARD_ATTRIBUTE, FRAME_PARAM } from "./frame/index.js";
import type { ComponentPreviewProps, ProductDefinition, ScreenProps } from "./types/index.js";

/**
 * O canvas dentro do chrome, em jsdom: o que liga a URL, a lista, o painel e os
 * quadros. jsdom não tem layout, então a área do canvas tem um tamanho fixo
 * aqui, e a geometria fina — câmera, arranjo, montagem — é testada como função
 * pura em `board/board.test.ts`. O que depende de navegador de verdade (pinça,
 * captura de ponteiro, o histórico com vários quadros) fica no e2e do template.
 */

const AREA = { width: 1000, height: 700 };
const b = DEFAULT_LABELS.board;

beforeAll(() => {
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
});

function Screen({ params }: ScreenProps) {
  return <main>{`Request ${params.id ?? "queue"}`}</main>;
}

function Preview({ data }: ComponentPreviewProps<{ label: string }>) {
  return <button type="button">{data?.label ?? "empty"}</button>;
}

function product(): ProductDefinition {
  return {
    id: "reference",
    name: "Reference",
    personas: [{ id: "reviewer", name: "Reviewer", permissions: [] }],
    fixtures: [{ id: "queue", label: "Queue", data: { total: 3 } }],
    routes: [
      { path: "/requests", screen: Screen, name: "Request queue", group: "Requests" },
      { path: "/requests/:id", screen: Screen, name: "Request detail", group: "Requests", params: { id: "REQ-1" } },
      { path: "/billing", screen: Screen, name: "Billing" },
    ],
    scenarios: [
      { id: "queue", title: "Full queue", route: "/requests", persona: "reviewer", fixture: "queue" },
    ],
    components: [
      {
        id: "actions.button",
        name: "Button",
        group: "Actions",
        preview: Preview,
        fixtures: [{ id: "default", label: "Default", data: { label: "Continue" } }],
      },
      { id: "actions.link", name: "Link", group: "Actions", preview: () => null },
      { id: "feedback.notice", name: "Notice", group: "Feedback", preview: () => null },
    ],
  };
}

let root: Root | undefined;
let restore: (() => void)[] = [];

beforeEach(() => {
  // A área do canvas: sem isto ela mede zero e nenhum quadro é montado.
  for (const [name, value] of [
    ["clientWidth", AREA.width],
    ["clientHeight", AREA.height],
  ] as const) {
    const original = Object.getOwnPropertyDescriptor(Element.prototype, name)!;
    Object.defineProperty(Element.prototype, name, {
      configurable: true,
      get(this: Element) {
        return this.classList.contains("ds-board") ? value : 0;
      },
    });
    restore.push(() => Object.defineProperty(Element.prototype, name, original));
  }
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  // Do último para o primeiro: o que foi trocado duas vezes volta ao original,
  // e não ao que a primeira troca tinha posto.
  for (const undo of restore.reverse()) undo();
  restore = [];
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
  window.localStorage.clear();
  vi.useRealTimers();
});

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

const board = (container: HTMLElement) => container.querySelector<HTMLElement>(".ds-board")!;
const item = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[data-ds-board-item="${id}"]`)!;
const frameOf = (container: HTMLElement, id: string) => item(container, id).querySelector("iframe")!;
const selected = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.ds-board__item[data-selected="true"]')].map(
    (element) => element.dataset.dsBoardItem,
  );
const zoomOf = (container: HTMLElement) => Number(board(container).style.getPropertyValue("--ds-board-zoom"));
const query = () => new URLSearchParams(window.location.search);

function labelled(container: HTMLElement, name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((element) => element.getAttribute("aria-label") === name);
  if (!found) throw new Error(`Botão não encontrado: ${name}`);
  return found;
}

/** Evento de ponteiro: jsdom entrega ao React pelo tipo, e o canvas só lê estes campos. */
function pointer(target: Element, type: string, x: number, y: number, init: MouseEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, ...init });
  Object.defineProperty(event, "pointerId", { value: 1 });
  target.dispatchEvent(event);
}

async function press(target: Element, init: MouseEventInit = {}) {
  await act(async () => {
    pointer(target, "pointerdown", 10, 10, init);
    pointer(target, "pointerup", 10, 10, init);
  });
}

async function drag(target: Element, dx: number, dy: number, init: MouseEventInit = {}) {
  await act(async () => {
    pointer(target, "pointerdown", 100, 100, init);
    pointer(target, "pointermove", 100 + dx, 100 + dy, init);
  });
  await act(async () => {
    pointer(target, "pointerup", 100 + dx, 100 + dy, init);
  });
}

async function key(target: EventTarget, init: KeyboardEventInit) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  });
}

async function fromFrame(frame: HTMLIFrameElement, data: Record<string, unknown>) {
  await act(async () => {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: window.location.origin,
        source: frame.contentWindow,
        data: { ds: 1, ...data },
      }),
    );
  });
}

describe("a visão de um item continua sendo o padrão", () => {
  it("sem `canvas` na URL não há canvas, e a barra oferece a troca", async () => {
    const container = await mount("/requests?scenario=queue");
    expect(board(container)).toBeNull();
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(labelled(container, b.focusView).getAttribute("aria-pressed")).toBe("true");
    expect(labelled(container, b.canvasView).getAttribute("aria-pressed")).toBe("false");
    // O zoom da barra é o da visão de um item.
    expect(labelled(container, DEFAULT_LABELS.topbar.zoomIn)).toBeDefined();
  });

  it("produto sem nada declarado não ganha a troca de visão", async () => {
    const container = await mount("/", {
      id: "empty",
      name: "Empty",
      routes: [],
      scenarios: [],
      personas: [],
      fixtures: [],
    });
    expect(container.querySelector(`[aria-label="${b.canvasView}"]`)).toBeNull();
  });
});

describe("entrar e sair do canvas", () => {
  it("o botão leva ao canvas do que está aberto, com o item selecionado, e o endereço guarda a escolha", async () => {
    const container = await mount("/requests?scenario=queue");
    await act(async () => labelled(container, b.canvasView).click());

    expect(query().get("canvas")).toBe("screens");
    expect(window.location.pathname).toBe("/requests");
    expect(board(container).getAttribute("aria-label")).toBe(b.screensRegion);
    expect(selected(container)).toEqual(["/requests"]);
    // O zoom da barra sai: o canvas tem o dele.
    expect(container.querySelector(`.ds-topbar [aria-label="${DEFAULT_LABELS.topbar.zoomIn}"]`)).toBeNull();

    await act(async () => labelled(container, b.focusView).click());
    expect(query().has("canvas")).toBe(false);
    expect(query().has("cam")).toBe(false);
    expect(window.location.pathname).toBe("/requests");
    expect(board(container)).toBeNull();
  });

  it("com um componente aberto, o canvas é o de componentes", async () => {
    const container = await mount("/?component=actions.button");
    await act(async () => labelled(container, b.canvasView).click());
    expect(query().get("canvas")).toBe("components");
    expect(board(container).getAttribute("aria-label")).toBe(b.componentsRegion);
    expect(selected(container)).toEqual(["actions.button"]);
  });

  it("o canvas sem nada aberto é um estado válido: fica na raiz, sem redirecionar", async () => {
    const container = await mount("/?canvas=components");
    expect(window.location.pathname).toBe("/");
    expect(query().has("component")).toBe(false);
    expect(selected(container)).toEqual([]);
    expect(container.querySelector(".ds-panel")!.textContent).toContain(DEFAULT_LABELS.panel.nothingSelected);
    expect(labelled(container, DEFAULT_LABELS.topbar.openFrame).disabled).toBe(true);
  });

  it("sair do canvas sem nada aberto abre o primeiro item do que ele mostrava", async () => {
    const container = await mount("/?canvas=components");
    await act(async () => labelled(container, b.focusView).click());
    expect(query().get("component")).toBe("actions.button");
    expect(query().has("canvas")).toBe(false);
  });

  it("a aba da navegação diz o que o canvas mostra", async () => {
    const container = await mount("/requests?scenario=queue&canvas=screens");
    const tabs = container.querySelectorAll<HTMLElement>(".ds-sidebar [role='tab']");
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
    await act(async () => tabs[1]!.click());
    expect(query().get("canvas")).toBe("components");
    expect(window.location.pathname).toBe("/");
    expect(board(container).getAttribute("aria-label")).toBe(b.componentsRegion);
    expect(selected(container)).toEqual([]);
  });
});

describe("quadros do canvas", () => {
  it("um quadro por componente, com o nome, agrupado, e o `<iframe>` no endereço do item", async () => {
    const container = await mount("/?canvas=components&viewport=mobile");
    expect([...container.querySelectorAll(".ds-board__item")].map((element) => element.getAttribute("aria-label"))).toEqual([
      "Button",
      "Link",
      "Notice",
    ]);
    expect([...container.querySelectorAll(".ds-board__title-text")].map((element) => element.textContent)).toEqual([
      "Actions",
      "Feedback",
    ]);
    const frame = frameOf(container, "actions.button");
    expect(frame.getAttribute(BOARD_ATTRIBUTE)).toBe("component");
    expect(frame.title).toBe(b.frameTitle("Button"));
    // O mesmo endereço da visão de um item: estado inicial do componente e o ambiente do chrome.
    expect(frame.getAttribute("src")).toBe(`/?component=actions.button&fixture=default&viewport=mobile&${FRAME_PARAM}=1`);
    // Fora de uso, o documento do quadro não recebe foco nem leitor de tela.
    expect(frame.inert).toBe(true);
  });

  it("um quadro por tela, no tamanho do viewport, uma linha por fluxo", async () => {
    const container = await mount("/?canvas=screens&viewport=tablet");
    const queue = item(container, "/requests");
    const detail = item(container, "/requests/:id");
    const billing = item(container, "/billing");
    expect(frameOf(container, "/requests").getAttribute(BOARD_ATTRIBUTE)).toBe("screen");
    expect(frameOf(container, "/requests").getAttribute("src")).toBe(
      `/requests?scenario=queue&viewport=tablet&${FRAME_PARAM}=1`,
    );
    expect(frameOf(container, "/requests/:id").getAttribute("src")).toBe(
      `/requests/REQ-1?viewport=tablet&${FRAME_PARAM}=1`,
    );
    expect([queue.style.width, queue.style.height]).toEqual(["768px", "1024px"]);
    // As telas do mesmo fluxo lado a lado; a tela sem fluxo, numa linha própria.
    expect(detail.style.top).toBe(queue.style.top);
    expect(parseFloat(detail.style.left)).toBeGreaterThan(parseFloat(queue.style.left));
    expect(billing.style.top).not.toBe(queue.style.top);
  });

  it("o quadro de componente toma o tamanho que o conteúdo dele mede, e o navegador lembra", async () => {
    const container = await mount("/?canvas=components");
    const frame = frameOf(container, "actions.button");
    await fromFrame(frame, { type: "size", x: 8, y: 16, width: 240, height: 90 });

    const element = item(container, "actions.button");
    expect([element.style.width, element.style.height]).toEqual(["240px", "90px"]);
    // O `<iframe>` é recortado na caixa do conteúdo.
    expect([frame.style.left, frame.style.top]).toEqual(["-8px", "-16px"]);
    expect(parseFloat(frame.style.height)).toBe(106);
    // O vizinho da mesma linha anda para dar lugar.
    expect(parseFloat(item(container, "actions.link").style.left)).toBeGreaterThan(240);

    act(() => root!.unmount());
    root = undefined;
    const stored = JSON.parse(window.localStorage.getItem("ds:board:reference:components")!);
    expect(stored.sizes["1280:actions.button"]).toEqual([240, 90]);
  });

  it("medida de outra janela que não a do quadro é ignorada", async () => {
    const container = await mount("/?canvas=components");
    const before = item(container, "actions.button").style.width;
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://evil.example.test",
          source: frameOf(container, "actions.button").contentWindow,
          data: { ds: 1, type: "size", x: 0, y: 0, width: 999, height: 999 },
        }),
      );
    });
    expect(item(container, "actions.button").style.width).toBe(before);
  });
});

describe("seleção ligada à lista e ao painel", () => {
  it("clicar num quadro abre o item: URL, lista e painel acompanham", async () => {
    const container = await mount("/?canvas=components");
    await press(item(container, "feedback.notice"));
    expect(query().get("component")).toBe("feedback.notice");
    expect(query().get("canvas")).toBe("components");
    expect(selected(container)).toEqual(["feedback.notice"]);
    expect(container.querySelector('.ds-sidebar .ds-item[aria-current="true"]')!.textContent).toContain("Notice");
    expect(board(container).getAttribute("aria-activedescendant")).toBe(item(container, "feedback.notice").id);
    expect(labelled(container, DEFAULT_LABELS.topbar.openFrame).disabled).toBe(false);
  });

  it("clicar num item da lista seleciona o quadro dele", async () => {
    const container = await mount("/?canvas=components");
    const entry = [...container.querySelectorAll<HTMLElement>(".ds-sidebar .ds-item")].find((element) =>
      element.textContent!.includes("Link"),
    )!;
    await act(async () => entry.click());
    expect(query().get("component")).toBe("actions.link");
    expect(query().get("canvas")).toBe("components");
    expect(selected(container)).toEqual(["actions.link"]);
  });

  it("Shift + clique soma e tira da seleção; o item aberto continua sendo o primeiro", async () => {
    const container = await mount("/?canvas=components&component=actions.button");
    await press(item(container, "feedback.notice"), { shiftKey: true });
    expect(selected(container)).toEqual(["actions.button", "feedback.notice"]);
    expect(query().get("component")).toBe("actions.button");
    expect(container.querySelector(".ds-board__status")!.textContent).toBe(b.selectedCount(2));

    await press(item(container, "actions.button"), { shiftKey: true });
    expect(selected(container)).toEqual(["feedback.notice"]);
    expect(query().get("component")).toBe("feedback.notice");
  });

  it("clique no vazio e Esc limpam a seleção e fecham o item", async () => {
    const container = await mount("/?canvas=components&component=actions.button");
    await press(board(container));
    expect(selected(container)).toEqual([]);
    expect(query().has("component")).toBe(false);
    expect(query().get("canvas")).toBe("components");

    await press(item(container, "actions.link"));
    await key(board(container), { key: "Escape" });
    expect(selected(container)).toEqual([]);
    expect(query().has("component")).toBe(false);
  });

  it("o laço seleciona o que ele cruza e só abre o item quando solta", async () => {
    const container = await mount("/?canvas=components");
    await act(async () => {
      pointer(board(container), "pointerdown", 0, 0);
      pointer(board(container), "pointermove", AREA.width, AREA.height);
    });
    expect(container.querySelector(".ds-board__marquee")).not.toBeNull();
    expect(selected(container)).toEqual(["actions.button", "actions.link", "feedback.notice"]);
    expect(query().has("component")).toBe(false);
    await act(async () => pointer(board(container), "pointerup", AREA.width, AREA.height));
    expect(container.querySelector(".ds-board__marquee")).toBeNull();
    expect(query().get("component")).toBe("actions.button");
  });

  it("pelo teclado: N e Shift+N andam pelos quadros, Cmd/Ctrl+A seleciona todos", async () => {
    const container = await mount("/?canvas=components");
    await key(board(container), { key: "n" });
    expect(query().get("component")).toBe("actions.button");
    await key(board(container), { key: "n" });
    expect(query().get("component")).toBe("actions.link");
    await key(board(container), { key: "N", shiftKey: true });
    expect(query().get("component")).toBe("actions.button");
    await key(board(container), { key: "a", ctrlKey: true });
    expect(selected(container)).toHaveLength(3);
    expect(query().get("component")).toBe("actions.button");
  });
});

describe("organizar", () => {
  it("arrastar move o quadro, o navegador lembra, e o arranjo automático volta com um clique", async () => {
    const container = await mount("/?canvas=components");
    const element = item(container, "actions.link");
    const start = { left: parseFloat(element.style.left), top: parseFloat(element.style.top) };
    const zoom = zoomOf(container);
    expect(labelled(container, b.tidy).disabled).toBe(true);

    await drag(element, 60, 30);
    expect(parseFloat(element.style.left)).toBe(start.left + Math.round(60 / zoom));
    expect(parseFloat(element.style.top)).toBe(start.top + Math.round(30 / zoom));
    // Arrastar seleciona o que foi arrastado.
    expect(selected(container)).toEqual(["actions.link"]);
    // Os outros não saem do lugar.
    expect(item(container, "actions.button").style.left).toBe("0px");

    await act(async () => labelled(container, b.tidy).click());
    expect(parseFloat(element.style.left)).toBe(start.left);
    expect(labelled(container, b.tidy).disabled).toBe(true);
  });

  it("a posição escolhida sobrevive a recarregar", async () => {
    let container = await mount("/?canvas=components");
    await drag(item(container, "feedback.notice"), -40, 80);
    const left = item(container, "feedback.notice").style.left;
    act(() => root!.unmount());
    document.body.innerHTML = "";
    container = await mount("/?canvas=components");
    expect(item(container, "feedback.notice").style.left).toBe(left);
  });

  it("recarregar logo depois de mover não perde a posição: o que falta guardar vai na saída da página", async () => {
    const container = await mount("/?canvas=components");
    await drag(item(container, "actions.link"), 60, 30);
    const left = parseFloat(item(container, "actions.link").style.left);
    // Ainda dentro do intervalo em que o canvas junta as gravações.
    window.dispatchEvent(new Event("pagehide"));
    const stored = JSON.parse(window.localStorage.getItem("ds:board:reference:components")!);
    expect(stored.positions["actions.link"][0]).toBe(left);
    // A câmera do momento vai junto: a página volta na mesma vista.
    expect(stored.camera).toMatch(/^-?\d+_-?\d+_\d+$/);
  });

  it("arrastar um quadro de uma seleção de vários leva todos; Shift prende o eixo", async () => {
    const container = await mount("/?canvas=components&component=actions.button");
    await press(item(container, "actions.link"), { shiftKey: true });
    const before = ["actions.button", "actions.link"].map((id) => ({
      left: parseFloat(item(container, id).style.left),
      top: parseFloat(item(container, id).style.top),
    }));
    await drag(item(container, "actions.link"), 50, 10, { shiftKey: true });
    const delta = Math.round(50 / zoomOf(container));
    ["actions.button", "actions.link"].forEach((id, index) => {
      expect(parseFloat(item(container, id).style.left)).toBe(before[index]!.left + delta);
      // O movimento menor, no outro eixo, é descartado.
      expect(parseFloat(item(container, id).style.top)).toBe(before[index]!.top);
    });
  });

  it("um movimento menor que o limiar é clique, não arrasto", async () => {
    const container = await mount("/?canvas=components");
    const element = item(container, "actions.link");
    const left = element.style.left;
    await drag(element, 2, 1);
    expect(element.style.left).toBe(left);
    expect(labelled(container, b.tidy).disabled).toBe(true);
    expect(query().get("component")).toBe("actions.link");
  });

  it("as setas movem a seleção de 1 em 1, e de 10 em 10 com Shift", async () => {
    const container = await mount("/?canvas=components&component=actions.button");
    const element = item(container, "actions.button");
    await key(board(container), { key: "ArrowRight" });
    await key(board(container), { key: "ArrowDown", shiftKey: true });
    expect(element.style.left).toBe("1px");
    expect(parseFloat(element.style.top)).toBe(72 + 10);
  });
});

describe("entrar num quadro", () => {
  it("duplo clique entra, Esc de dentro do quadro sai, e o estado é anunciado", async () => {
    const container = await mount("/?canvas=components");
    const element = item(container, "actions.button");
    await press(element);
    expect(element.dataset.entered).toBeUndefined();
    await press(element);
    expect(element.dataset.entered).toBe("true");
    expect(frameOf(container, "actions.button").inert).toBe(false);
    expect(container.querySelector(".ds-board__status")!.textContent).toBe(b.entered("Button"));
    // Em uso, o quadro abre até a janela: um menu do componente tem onde aparecer.
    expect([element.style.width, element.style.height]).toEqual(["1280px", "800px"]);

    await fromFrame(frameOf(container, "actions.button"), { type: "exit" });
    expect(element.dataset.entered).toBeUndefined();
    expect(frameOf(container, "actions.button").inert).toBe(true);
    // Sair não desfaz a seleção.
    expect(selected(container)).toEqual(["actions.button"]);
  });

  it("Enter entra no quadro selecionado; clicar fora sai", async () => {
    const container = await mount("/?canvas=components&component=actions.link");
    await key(board(container), { key: "Enter" });
    expect(item(container, "actions.link").dataset.entered).toBe("true");
    await press(item(container, "feedback.notice"));
    expect(item(container, "actions.link").dataset.entered).toBeUndefined();
    expect(selected(container)).toEqual(["feedback.notice"]);
  });

  it("com o quadro em uso, o ponteiro dentro dele é do produto", async () => {
    const container = await mount("/?canvas=components&component=actions.link");
    await key(board(container), { key: "Enter" });
    const element = item(container, "actions.link");
    const left = element.style.left;
    await drag(element, 80, 80);
    expect(element.style.left).toBe(left);
    expect(element.dataset.entered).toBe("true");
  });

  it("só o item aberto conduz a URL: navegação de outro quadro é ignorada", async () => {
    const container = await mount("/requests?scenario=queue&canvas=screens");
    await fromFrame(frameOf(container, "/billing"), {
      type: "navigate",
      url: `/requests/REQ-7?${FRAME_PARAM}=1`,
      replace: false,
    });
    expect(window.location.pathname).toBe("/requests");
  });

  it("a UI do produto leva a outra tela: a seleção passa para o quadro dela, e quem usava continua usando", async () => {
    const container = await mount("/requests?scenario=queue&canvas=screens&cam=0_0_100");
    await key(board(container), { key: "Enter" });
    expect(item(container, "/requests").dataset.entered).toBe("true");

    await fromFrame(frameOf(container, "/requests"), {
      type: "navigate",
      url: `/requests/REQ-9?scenario=queue&${FRAME_PARAM}=1`,
      replace: false,
    });
    expect(window.location.pathname).toBe("/requests/REQ-9");
    expect(query().get("canvas")).toBe("screens");
    expect(selected(container)).toEqual(["/requests/:id"]);
    expect(item(container, "/requests/:id").dataset.entered).toBe("true");
    expect(item(container, "/requests").dataset.entered).toBeUndefined();
  });

  it("de um componente a uma tela, o canvas passa a ser o de telas", async () => {
    const container = await mount("/?canvas=components&component=actions.button&cam=0_0_100");
    await fromFrame(frameOf(container, "actions.button"), {
      type: "navigate",
      url: `/billing?${FRAME_PARAM}=1`,
      replace: false,
    });
    expect(window.location.pathname).toBe("/billing");
    expect(query().get("canvas")).toBe("screens");
    // A câmera era do canvas de componentes.
    expect(query().has("cam")).toBe(false);
    expect(selected(container)).toEqual(["/billing"]);
  });
});

describe("câmera", () => {
  const scaleOf = (container: HTMLElement) =>
    Number(/scale\(([\d.]+)\)/.exec(container.querySelector<HTMLElement>(".ds-board__world")!.style.transform)![1]);
  const offsetOf = (container: HTMLElement) =>
    /translate\((-?\d+)px, (-?\d+)px\)/
      .exec(container.querySelector<HTMLElement>(".ds-board__world")!.style.transform)!
      .slice(1)
      .map(Number);

  function wheel(target: Element, init: WheelEventInit) {
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  it("abre enquadrando tudo, sem passar de 100%", async () => {
    const container = await mount("/?canvas=components");
    expect(scaleOf(container)).toBeLessThanOrEqual(1);
    expect(scaleOf(container)).toBeGreaterThan(0.1);
    expect(board(container).dataset.ready).toBe("true");
  });

  it("a câmera da URL vence, e é o centro da vista", async () => {
    const container = await mount("/?canvas=components&cam=500_300_200");
    expect(scaleOf(container)).toBe(2);
    expect(offsetOf(container)).toEqual([AREA.width / 2 - 500 * 2, AREA.height / 2 - 300 * 2]);
  });

  it("sem câmera na URL, volta a que o navegador lembra", async () => {
    window.localStorage.setItem(
      "ds:board:reference:components",
      JSON.stringify({ positions: {}, sizes: {}, camera: "0_0_50" }),
    );
    const container = await mount("/?canvas=components");
    expect(scaleOf(container)).toBe(0.5);
  });

  it("a rolagem move a vista e não rola a página", async () => {
    const container = await mount("/?canvas=components&cam=0_0_100");
    const [x, y] = offsetOf(container);
    const event = wheel(board(container), { deltaX: 30, deltaY: 120 });
    expect(event.defaultPrevented).toBe(true);
    expect(offsetOf(container)).toEqual([x! - 30, y! - 120]);
    expect(scaleOf(container)).toBe(1);
  });

  it("pinça e Cmd/Ctrl + rolagem ampliam no ponto do cursor, e o navegador não dá zoom na página", async () => {
    const container = await mount("/?canvas=components&cam=0_0_100");
    const [x, y] = offsetOf(container);
    const anchor = { x: 200, y: 100 };
    const world = { x: anchor.x - x!, y: anchor.y - y! };
    const event = wheel(board(container), { deltaY: -10, ctrlKey: true, clientX: anchor.x, clientY: anchor.y });
    expect(event.defaultPrevented).toBe(true);
    const zoom = scaleOf(container);
    expect(zoom).toBeCloseTo(Math.exp(0.1), 4);
    // O ponto do plano que estava sob o cursor continua sob ele (a posição é arredondada a 1 px).
    const [nx, ny] = offsetOf(container);
    expect(Math.abs(world.x * zoom + nx! - anchor.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(world.y * zoom + ny! - anchor.y)).toBeLessThanOrEqual(1);
  });

  it("os botões e os atalhos de zoom param nas potências de dois, e Shift+0 volta a 100%", async () => {
    const container = await mount("/?canvas=components&cam=0_0_73");
    await act(async () => labelled(container, b.zoomIn).click());
    expect(scaleOf(container)).toBe(1);
    await act(async () => labelled(container, b.zoomOut).click());
    expect(scaleOf(container)).toBe(0.5);
    await key(window, { key: "+" });
    expect(scaleOf(container)).toBe(1);
    await key(window, { key: "-" });
    await key(window, { key: "-" });
    expect(scaleOf(container)).toBe(0.25);
    await key(window, { key: ")", code: "Digit0", shiftKey: true });
    expect(scaleOf(container)).toBe(1);
  });

  it("os atalhos de zoom não disparam com o foco num campo", async () => {
    const container = await mount("/?canvas=components&cam=0_0_100");
    const search = container.querySelector<HTMLInputElement>(".ds-sidebar input")!;
    await key(search, { key: "-" });
    expect(scaleOf(container)).toBe(1);
  });

  it("enquadrar tudo e enquadrar a seleção, por botão e por atalho — sem animação para quem pede menos movimento", async () => {
    // Com `prefers-reduced-motion`, a câmera chega de uma vez; sem ele, anima.
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (media: string) => ({ matches: media.includes("prefers-reduced-motion") }),
    });
    restore.push(() => {
      if (original) Object.defineProperty(window, "matchMedia", original);
      else delete (window as { matchMedia?: unknown }).matchMedia;
    });
    const container = await mount("/?canvas=components&component=feedback.notice&cam=9000_9000_400");
    expect(labelled(container, b.fitSelection).disabled).toBe(false);
    await act(async () => labelled(container, b.fitAll).click());
    const all = scaleOf(container);
    expect(all).toBeLessThanOrEqual(1);
    const fitted = offsetOf(container);

    await key(window, { key: "@", code: "Digit2", shiftKey: true });
    // O quadro selecionado no centro da área.
    const element = item(container, "feedback.notice");
    const zoom = scaleOf(container);
    const [x, y] = offsetOf(container);
    const center = {
      x: (parseFloat(element.style.left) + parseFloat(element.style.width) / 2) * zoom + x!,
      y: (parseFloat(element.style.top) + parseFloat(element.style.height) / 2) * zoom + y!,
    };
    expect(Math.abs(center.x - AREA.width / 2)).toBeLessThanOrEqual(1);
    // Na vertical, o centro do que sobra acima da barra do canvas (40 px na base).
    expect(Math.abs(center.y - (AREA.height - 40) / 2)).toBeLessThanOrEqual(1);

    await key(window, { key: "!", code: "Digit1", shiftKey: true });
    expect(offsetOf(container)).toEqual(fitted);
    expect(scaleOf(container)).toBe(all);
  });

  it("a pinça dentro do quadro em uso amplia o canvas", async () => {
    const container = await mount("/?canvas=components&component=actions.button&cam=0_0_100");
    await key(board(container), { key: "Enter" });
    await fromFrame(frameOf(container, "actions.button"), { type: "zoom", deltaY: -10, x: 20, y: 20 });
    expect(scaleOf(container)).toBeCloseTo(Math.exp(0.1), 4);
  });

  it("depois de parar, a câmera vai para a URL sem criar entrada no histórico, e para o navegador", async () => {
    vi.useFakeTimers();
    const container = await mount("/?canvas=components&cam=0_0_100");
    const entries = window.history.length;
    wheel(board(container), { deltaX: 100, deltaY: 50 });
    expect(query().get("cam")).toBe("0_0_100");
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(query().get("cam")).toBe("100_50_100");
    expect(window.history.length).toBe(entries);
    expect(JSON.parse(window.localStorage.getItem("ds:board:reference:components")!).camera).toBe("100_50_100");
  });

  it("espaço liga o modo de mão, e arrastar com ele move a vista sem mexer na seleção", async () => {
    const container = await mount("/?canvas=components&component=actions.button&cam=0_0_100");
    const [x, y] = offsetOf(container);
    await key(board(container), { key: " " });
    expect(board(container).dataset.hand).toBe("true");
    await drag(item(container, "actions.link"), 40, -20);
    expect(offsetOf(container)).toEqual([x! + 40, y! - 20]);
    expect(selected(container)).toEqual(["actions.button"]);
    expect(item(container, "actions.link").style.transform).toBe("");
    await act(async () => {
      board(container).dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true }));
    });
    expect(board(container).dataset.hand).toBeUndefined();
  });

  it("o botão do meio arrasta a vista", async () => {
    const container = await mount("/?canvas=components&cam=0_0_100");
    const [x, y] = offsetOf(container);
    await drag(board(container), -25, 15, { button: 1 });
    expect(offsetOf(container)).toEqual([x! - 25, y! + 15]);
    expect(selected(container)).toEqual([]);
  });
});

describe("gestos e atalhos à mão", () => {
  it("a lista de gestos abre pelo botão, fecha com Esc no botão e com um clique fora", async () => {
    const container = await mount("/?canvas=components");
    const toggle = labelled(container, b.help);
    expect(container.querySelector(".ds-board__help")).toBeNull();
    await act(async () => toggle.click());
    const help = container.querySelector(".ds-board__help")!;
    expect(help.querySelectorAll("dt")).toHaveLength(b.gestures.length);
    expect(help.textContent).toContain(b.gestures[0]!.action);
    expect(toggle.getAttribute("aria-controls")).toBe(help.id);
    expect(toggle.hasAttribute("aria-pressed")).toBe(false);

    // O foco fica no botão depois do clique: é dali que vem o Esc.
    toggle.focus();
    await key(toggle, { key: "Escape" });
    expect(container.querySelector(".ds-board__help")).toBeNull();
    expect(document.activeElement).toBe(toggle);

    await act(async () => toggle.click());
    await act(async () => pointer(board(container), "pointerdown", 500, 300));
    expect(container.querySelector(".ds-board__help")).toBeNull();
  });
});

describe("o documento de um quadro, dentro de um canvas", () => {
  /** Faz este documento ser o de um `<iframe>` do canvas (ou de fora dele, com `undefined`). */
  function asFrame(kind: "component" | "screen" | undefined) {
    const parent = { postMessage: vi.fn() };
    const descriptors = (["parent", "frameElement"] as const).map(
      (name) => [name, Object.getOwnPropertyDescriptor(window, name)] as const,
    );
    Object.defineProperty(window, "parent", { configurable: true, value: parent });
    Object.defineProperty(window, "frameElement", {
      configurable: true,
      value: {
        hasAttribute: () => true,
        getAttribute: (name: string) => (name === BOARD_ATTRIBUTE ? (kind ?? null) : null),
      },
    });
    restore.push(() => {
      for (const [name, descriptor] of descriptors) {
        if (descriptor) Object.defineProperty(window, name, descriptor);
        else delete (window as unknown as Record<string, unknown>)[name];
      }
    });
    const sent = (type: string) =>
      parent.postMessage.mock.calls.map(([message]) => message).filter((message) => message.type === type);
    return { sent };
  }

  it("componente: a raiz passa a ter a largura do conteúdo e o quadro avisa a caixa dela", async () => {
    const { sent } = asFrame("component");
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return DOMRect.fromRect(
          this.style.display === "flow-root" ? { x: 10.4, y: 20, width: 199.2, height: 50 } : { width: 0, height: 0 },
        );
      });
    restore.push(() => rect.mockRestore());

    const container = await mount(`/?component=actions.button&${FRAME_PARAM}=1`);
    expect(container.querySelector("button")!.textContent).toBe("Continue");
    expect([...container.querySelectorAll("div")].some((element) => element.style.display === "flow-root")).toBe(true);
    // Para fora: a caixa inteira, em px inteiros, sem cortar meio pixel do conteúdo.
    expect(sent("size")).toEqual([{ ds: 1, type: "size", x: 10, y: 20, width: 200, height: 50 }]);
  });

  it("tela, e componente fora do canvas: o layout do produto fica como era e nada é medido", async () => {
    const screen = asFrame("screen");
    let container = await mount(`/requests?scenario=queue&${FRAME_PARAM}=1`);
    expect([...container.querySelectorAll("div")].some((element) => element.style.display === "flow-root")).toBe(false);
    expect(screen.sent("size")).toEqual([]);
    act(() => root!.unmount());
    document.body.innerHTML = "";

    const outside = asFrame(undefined);
    container = await mount(`/?component=actions.button&${FRAME_PARAM}=1`);
    expect([...container.querySelectorAll("div")].some((element) => element.style.display === "flow-root")).toBe(false);
    expect(outside.sent("size")).toEqual([]);
  });

  it("entrega ao canvas a pinça e o Esc que acontecem dentro do quadro", async () => {
    const { sent } = asFrame("screen");
    await mount(`/requests?scenario=queue&${FRAME_PARAM}=1`);

    const pinch = new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -6, clientX: 40, clientY: 30 });
    window.dispatchEvent(pinch);
    // Cancelado: senão o navegador daria zoom na página inteira.
    expect(pinch.defaultPrevented).toBe(true);
    expect(sent("zoom")).toEqual([{ ds: 1, type: "zoom", deltaY: -6, x: 40, y: 30 }]);

    // Rolagem comum é do produto: a tela rola como rolaria sozinha.
    const scroll = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 40 });
    window.dispatchEvent(scroll);
    expect(scroll.defaultPrevented).toBe(false);
    expect(sent("zoom")).toHaveLength(1);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(sent("exit")).toEqual([{ ds: 1, type: "exit" }]);

    // Esc que o produto já usou — fechar um diálogo dele — fica no quadro.
    document.body.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(sent("exit")).toHaveLength(1);
  });

  it("fora do canvas, o quadro não toma a pinça nem avisa do Esc", async () => {
    const { sent } = asFrame(undefined);
    await mount(`/requests?scenario=queue&${FRAME_PARAM}=1`);
    const pinch = new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -6 });
    window.dispatchEvent(pinch);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(pinch.defaultPrevented).toBe(false);
    expect(sent("zoom")).toEqual([]);
    expect(sent("exit")).toEqual([]);
  });
});

describe("canvas de caminhos", () => {
  const withWalkthroughs = (): ProductDefinition => ({
    ...product(),
    walkthroughs: [
      {
        id: "loop",
        title: "Queue and back",
        steps: [
          { route: "/requests", scenario: "queue" },
          { route: "/requests/:id", params: { id: "REQ-7" }, via: "Open the request" },
          { route: "/requests", via: "Back to the queue" },
        ],
      },
    ],
  });

  it("uma linha por caminho, um quadro por passo, com setas e o que leva de um ao outro", async () => {
    const container = await mount("/?canvas=walkthroughs", withWalkthroughs());
    expect(board(container).getAttribute("aria-label")).toBe(DEFAULT_LABELS.walkthroughs.region);
    const ids = [...container.querySelectorAll<HTMLElement>(".ds-board__item")].map((element) => element.dataset.dsBoardItem);
    expect(ids).toEqual(["loop:0", "loop:1", "loop:2"]);
    expect(item(container, "loop:1").getAttribute("aria-label")).toBe(DEFAULT_LABELS.walkthroughs.stepName(2, "Request detail"));
    expect(frameOf(container, "loop:1").getAttribute("src")).toBe(
      // Os parâmetros do chrome — canvas, caminho, passo — não vão para o quadro.
      `/requests/REQ-7?${FRAME_PARAM}=1`,
    );
    expect(item(container, "loop:2").style.top).toBe(item(container, "loop:0").style.top);
    expect(container.querySelectorAll(".ds-board__arrow")).toHaveLength(2);
    expect([...container.querySelectorAll(".ds-board__via")].map((label) => label.textContent)).toEqual([
      "Open the request",
      "Back to the queue",
    ]);
  });

  it("clicar no passo 3 abre ele, não o 1, mesmo sendo a mesma tela", async () => {
    const container = await mount("/?canvas=walkthroughs", withWalkthroughs());
    await press(item(container, "loop:2"));
    expect(selected(container)).toEqual(["loop:2"]);
    expect(window.location.pathname).toBe("/requests");
    expect(query().get("walkthroughStep")).toBe("3");
    // A seta que chega ao caminho aberto fica em destaque.
    expect(container.querySelectorAll('.ds-board__arrows [data-active="true"]')).toHaveLength(2);
  });

  it("o quadro em uso que leva à tela do passo seguinte passa a ser ele", async () => {
    const container = await mount("/requests/REQ-7?canvas=walkthroughs&walkthroughId=loop&walkthroughStep=2", withWalkthroughs());
    expect(selected(container)).toEqual(["loop:1"]);
    await fromFrame(frameOf(container, "loop:1"), { type: "navigate", url: `/requests?${FRAME_PARAM}=1`, replace: false });
    expect(window.location.pathname).toBe("/requests");
    expect(query().get("walkthroughStep")).toBe("3");
    expect(selected(container)).toEqual(["loop:2"]);
  });
});

describe("gestos interrompidos e medidas em uso", () => {
  it("Esc no meio do laço desfaz o laço e devolve a seleção de antes", async () => {
    const container = await mount("/?canvas=components&component=actions.link");
    await act(async () => {
      pointer(board(container), "pointerdown", 0, 0);
      pointer(board(container), "pointermove", AREA.width, AREA.height);
    });
    expect(selected(container)).toHaveLength(3);
    await key(board(container), { key: "Escape" });
    expect(container.querySelector(".ds-board__marquee")).toBeNull();
    expect(selected(container)).toEqual(["actions.link"]);
    // O ponteiro que solta depois não volta a selecionar.
    await act(async () => pointer(board(container), "pointerup", AREA.width, AREA.height));
    expect(query().get("component")).toBe("actions.link");
  });

  it("um segundo ponteiro não toma o gesto do primeiro", async () => {
    const container = await mount("/?canvas=components");
    await act(async () => {
      pointer(board(container), "pointerdown", 0, 0);
      const second = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 500, clientY: 500, button: 0 });
      Object.defineProperty(second, "pointerId", { value: 2 });
      board(container).dispatchEvent(second);
      pointer(board(container), "pointermove", AREA.width, AREA.height);
    });
    // O laço do primeiro continua, do ponto em que ele começou.
    expect(selected(container)).toHaveLength(3);
    await act(async () => pointer(board(container), "pointerup", AREA.width, AREA.height));
    expect(container.querySelector(".ds-board__marquee")).toBeNull();
  });

  it("a medida que chega com o quadro em uso vale quando ele sai", async () => {
    const container = await mount("/?canvas=components&component=actions.button");
    const frame = frameOf(container, "actions.button");
    await fromFrame(frame, { type: "size", x: 0, y: 0, width: 240, height: 90 });
    await key(board(container), { key: "Enter" });
    // Em uso, um acordeão do componente abriu: a medida chega, mas o quadro está aberto.
    await fromFrame(frame, { type: "size", x: 0, y: 0, width: 240, height: 300 });
    expect(item(container, "actions.button").style.height).toBe("800px");
    await fromFrame(frame, { type: "exit" });
    expect(item(container, "actions.button").style.height).toBe("300px");
  });

  it("a contagem do destaque é de cada quadro, e volta quando ele volta a ser o aberto", async () => {
    const container = await mount("/?canvas=components&component=actions.button&highlight=1");
    const count = () => container.querySelector(".ds-topbar .ds-btn__count")?.textContent;
    await fromFrame(frameOf(container, "actions.button"), { type: "highlight", counts: { total: 3, outside: 2 } });
    expect(count()).toBe("2");
    // Outro quadro aberto: a contagem é a dele, que ainda não chegou.
    await press(item(container, "actions.link"));
    expect(count()).toBeUndefined();
    // De volta, o quadro não manda de novo — só manda quando muda —, e a contagem volta.
    await press(item(container, "actions.button"));
    expect(count()).toBe("2");
  });
});
