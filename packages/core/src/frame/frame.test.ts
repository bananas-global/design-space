import { describe, expect, it } from "vitest";

import {
  BOARD_ATTRIBUTE,
  FRAME_PARAM,
  acceptFrameMessage,
  boardFrameKind,
  frameKey,
  fromFrameUrl,
  isFrameMode,
  mergeChromeParams,
  standaloneFrameUrl,
  toFrameUrl,
} from "./index.js";

describe("endereço do quadro", () => {
  it("tira os parâmetros do chrome e marca o modo quadro no fim", () => {
    const url = toFrameUrl(
      "/requests/REQ-1",
      "?scenario=requests.review&appearance=dark&panel=0&zoom=50&rotate=1&tab=info&chrome=0&viewport=mobile",
    );
    expect(url).toBe(`/requests/REQ-1?scenario=requests.review&viewport=mobile&${FRAME_PARAM}=1`);
  });

  it("leva o destaque de componentes, que é desenhado dentro do quadro", () => {
    expect(toFrameUrl("/requests", "?scenario=queue&highlight=1&zoom=50")).toBe(
      `/requests?scenario=queue&highlight=1&${FRAME_PARAM}=1`,
    );
  });

  it("é idempotente, então pai e quadro chegam à mesma string", () => {
    const once = toFrameUrl("/a", "?scenario=x&network=error");
    const { path, search } = fromFrameUrl(once);
    expect(toFrameUrl(path, search)).toBe(once);
    expect(search).toBe("?scenario=x&network=error");
  });

  it("troca de tela ou de componente muda a chave; o resto não", () => {
    const base = toFrameUrl("/requests", "?scenario=queue");
    expect(frameKey(toFrameUrl("/requests", "?scenario=queue-empty&network=error"))).toBe(
      frameKey(base),
    );
    expect(frameKey(toFrameUrl("/requests/REQ-1", "?scenario=queue"))).not.toBe(frameKey(base));
    expect(frameKey(toFrameUrl("/", "?component=a"))).not.toBe(
      frameKey(toFrameUrl("/", "?component=b")),
    );
  });

  describe("quadro sozinho, numa janela própria", () => {
    const origin = "https://review.example.test";
    const parent = {
      path: "/requests",
      search: "?scenario=queue&persona=requester&appearance=dark&zoom=75&chrome=0&tab=info",
    };

    it("parte do endereço que o quadro está mostrando, não do pai", () => {
      const url = standaloneFrameUrl(
        `${origin}/requests/REQ-1?scenario=detail&network=error&c.rows=none&aba=historico&${FRAME_PARAM}=1`,
        origin,
        parent,
      );
      expect(url).toBe(
        `/requests/REQ-1?scenario=detail&network=error&c.rows=none&aba=historico&${FRAME_PARAM}=1`,
      );
    });

    it("tira os parâmetros do chrome e mantém os do produto", () => {
      const url = standaloneFrameUrl(undefined, origin, {
        path: "/requests",
        search:
          "?scenario=queue&persona=requester&fixture=detail&network=slow&theme=dark&locale=en&c.rows=one&viewport=mobile&appearance=dark&zoom=75&rotate=1&chrome=0&panel=0&tab=info",
      });
      expect(url).toBe(
        `/requests?scenario=queue&persona=requester&fixture=detail&network=slow&theme=dark&locale=en&c.rows=one&${FRAME_PARAM}=1`,
      );
    });

    it("deixa o viewport de fora: a largura é a da janela nova", () => {
      expect(
        standaloneFrameUrl(
          `${origin}/requests?scenario=queue&viewport=custom&w=500&${FRAME_PARAM}=1`,
          origin,
          parent,
        ),
      ).toBe(`/requests?scenario=queue&${FRAME_PARAM}=1`);
      expect(standaloneFrameUrl(undefined, origin, { path: "/requests", search: "?viewport=mobile" })).toBe(
        `/requests?${FRAME_PARAM}=1`,
      );
    });

    it("repõe o modo quadro quando a navegação do quadro o perdeu", () => {
      expect(standaloneFrameUrl(`${origin}/requests/REQ-1?scenario=detail`, origin, parent)).toBe(
        `/requests/REQ-1?scenario=detail&${FRAME_PARAM}=1`,
      );
    });

    it("cai no estado do pai com o quadro em branco, em outra origem ou ilegível", () => {
      const expected = `/requests?scenario=queue&persona=requester&${FRAME_PARAM}=1`;
      for (const href of [undefined, "about:blank", "https://evil.example.test/requests/REQ-1", "não é url"]) {
        expect(standaloneFrameUrl(href, origin, parent), String(href)).toBe(expected);
      }
    });
  });

  it("uma navegação do quadro mantém os controles do chrome do pai", () => {
    const merged = mergeChromeParams(
      `?scenario=detail&${FRAME_PARAM}=1`,
      "?scenario=queue&appearance=light&zoom=75&panel=0",
    );
    expect(merged).toBe("?scenario=detail&appearance=light&panel=0&zoom=75");
    // E volta ao mesmo endereço de quadro: sem recarga à toa.
    expect(toFrameUrl("/x", merged)).toBe(toFrameUrl("/x", "?scenario=detail"));
  });
});

describe("validação de postMessage", () => {
  const source = {} as MessageEventSource;
  const expected = { origin: "https://review.example.test", source };
  const message = { ds: 1, type: "navigate", url: "/a?ds-frame=1", replace: false };

  it("aceita a mesma origem vinda da janela esperada", () => {
    expect(acceptFrameMessage({ origin: expected.origin, source, data: message }, expected)).toEqual(
      message,
    );
  });

  it("recusa outra origem", () => {
    expect(
      acceptFrameMessage({ origin: "https://evil.example.test", source, data: message }, expected),
    ).toBeUndefined();
  });

  it("recusa a mesma origem vinda de outra janela", () => {
    const other = {} as MessageEventSource;
    expect(acceptFrameMessage({ origin: expected.origin, source: other, data: message }, expected))
      .toBeUndefined();
    expect(
      acceptFrameMessage({ origin: expected.origin, source, data: message }, { ...expected, source: null }),
    ).toBeUndefined();
  });

  it("aceita a contagem do destaque, ou a falta dela, e só com inteiros coerentes", () => {
    const accept = (counts: unknown) =>
      acceptFrameMessage({ origin: expected.origin, source, data: { ds: 1, type: "highlight", counts } }, expected);
    expect(accept({ total: 5, outside: 3 })).toEqual({ ds: 1, type: "highlight", counts: { total: 5, outside: 3 } });
    expect(accept({ total: 0, outside: 0 })).toBeDefined();
    // Destaque desligado dentro do quadro: não há contagem.
    expect(accept(null)).toBeDefined();
    for (const counts of [
      undefined,
      3,
      {},
      { total: 5 },
      { total: -1, outside: 0 },
      { total: 5, outside: 1.5 },
      { total: "5", outside: 0 },
      // Não dá para ter mais fora da vista do que o total.
      { total: 2, outside: 3 },
    ]) {
      expect(accept(counts)).toBeUndefined();
    }
  });

  it("recusa mensagem fora do protocolo", () => {
    for (const data of [
      null,
      "navigate",
      { type: "navigate", url: "/a" },
      { ds: 1, type: "desconhecida" },
      { ds: 1, type: "navigate" },
      { ds: 1, type: "shortcut", key: "X" },
    ]) {
      expect(acceptFrameMessage({ origin: expected.origin, source, data }, expected)).toBeUndefined();
    }
  });
});

describe("modo quadro", () => {
  it("é ligado pelo parâmetro", () => {
    const win = { location: { search: `?${FRAME_PARAM}=1` }, frameElement: null } as unknown as Window;
    expect(isFrameMode(win)).toBe(true);
  });

  it("é ligado quando o documento está dentro do iframe do chrome", () => {
    const frameElement = { hasAttribute: (name: string) => name === "data-ds-frame" };
    const win = { location: { search: "" }, frameElement } as unknown as Window;
    expect(isFrameMode(win)).toBe(true);
  });

  it("fica desligado no documento de cima", () => {
    const win = { location: { search: "?scenario=a" }, frameElement: null } as unknown as Window;
    expect(isFrameMode(win)).toBe(false);
    expect(isFrameMode(undefined)).toBe(false);
  });
});

describe("quadro num canvas", () => {
  it("canvas e câmera são do chrome: não chegam ao endereço do quadro", () => {
    expect(toFrameUrl("/", "?component=actions.button&canvas=components&cam=10_20_50")).toBe(
      `/?component=actions.button&${FRAME_PARAM}=1`,
    );
  });

  it("uma navegação vinda do quadro não derruba o canvas nem a câmera do chrome", () => {
    expect(mergeChromeParams("?scenario=queue", "?scenario=detail&canvas=screens&cam=10_20_50")).toBe(
      "?scenario=queue&canvas=screens&cam=10_20_50",
    );
  });

  it("o quadro sabe que está num canvas pelo `<iframe>` que o contém", () => {
    const inside = (value: string | null) =>
      ({ frameElement: { getAttribute: (name: string) => (name === BOARD_ATTRIBUTE ? value : null) } }) as unknown as Window;
    expect(boardFrameKind(inside("component"))).toBe("component");
    expect(boardFrameKind(inside("screen"))).toBe("screen");
    expect(boardFrameKind(inside("outra-coisa"))).toBeUndefined();
    expect(boardFrameKind(inside(null))).toBeUndefined();
    // Janela própria, e quadro em outra origem (ler `frameElement` lança).
    expect(boardFrameKind({ frameElement: null } as unknown as Window)).toBeUndefined();
    const foreign = Object.defineProperty({}, "frameElement", {
      get() {
        throw new Error("cross-origin");
      },
    }) as Window;
    expect(boardFrameKind(foreign)).toBeUndefined();
  });

  describe("mensagens do canvas", () => {
    const source = {} as MessageEventSource;
    const expected = { origin: "https://review.example.test", source };
    const accept = (data: unknown) => acceptFrameMessage({ origin: expected.origin, source, data }, expected);

    it("aceita o tamanho do conteúdo só com números finitos e não negativos", () => {
      expect(accept({ ds: 1, type: "size", x: 0, y: 12, width: 320, height: 96 })).toBeDefined();
      for (const patch of [{ width: -1 }, { height: Number.NaN }, { x: "0" }, { y: undefined }, { width: Infinity }]) {
        expect(accept({ ds: 1, type: "size", x: 0, y: 0, width: 10, height: 10, ...patch })).toBeUndefined();
      }
    });

    it("aceita a pinça vinda de dentro do quadro, nos dois sentidos", () => {
      expect(accept({ ds: 1, type: "zoom", deltaY: -4.5, x: 100, y: 40 })).toBeDefined();
      expect(accept({ ds: 1, type: "zoom", deltaY: 12, x: 0, y: 0 })).toBeDefined();
      expect(accept({ ds: 1, type: "zoom", deltaY: "4", x: 0, y: 0 })).toBeUndefined();
      expect(accept({ ds: 1, type: "zoom", deltaY: 4 })).toBeUndefined();
    });

    it("aceita o pedido de saída e recusa tipo desconhecido", () => {
      expect(accept({ ds: 1, type: "exit" })).toEqual({ ds: 1, type: "exit" });
      expect(accept({ ds: 1, type: "enter" })).toBeUndefined();
    });
  });
});
