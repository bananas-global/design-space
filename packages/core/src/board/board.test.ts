import { describe, expect, it } from "vitest";

import {
  BOARD_ZOOM_MAX,
  BOARD_ZOOM_MIN,
  FIT_PADDING,
  cameraFromParam,
  cameraToParam,
  fitCamera,
  mixCamera,
  panBy,
  rectFromPoints,
  rectsIntersect,
  toScreen,
  toWorld,
  unionRects,
  viewRect,
  wheelPan,
  wheelZoom,
  zoomAt,
  zoomStop,
  type Camera,
} from "./camera.js";
import { BOARD_SPACING, layoutBoard, withPositions, wrapWidthFor } from "./layout.js";
import { MOUNT_CONCURRENCY, MOUNT_LIMIT, planMounts } from "./mounts.js";
import { boardStoreKey, parseBoardStore, serializeBoardStore, sizeKey } from "./store.js";

const area = { width: 1000, height: 600 };

describe("câmera do canvas", () => {
  it("leva um ponto do plano à tela e de volta", () => {
    const camera: Camera = { x: 120, y: -40, z: 0.5 };
    const point = { x: 300, y: 80 };
    expect(toScreen(camera, point)).toEqual({ x: 270, y: 0 });
    expect(toWorld(camera, toScreen(camera, point))).toEqual(point);
  });

  it("o zoom mantém parado o ponto que está sob o cursor", () => {
    const camera: Camera = { x: 37, y: -210, z: 0.73 };
    const anchor = { x: 412, y: 233 };
    const before = toWorld(camera, anchor);
    for (const zoom of [0.1, 1, 2.5, 8]) {
      const after = toWorld(zoomAt(camera, anchor, zoom), anchor);
      expect(after.x).toBeCloseTo(before.x, 6);
      expect(after.y).toBeCloseTo(before.y, 6);
    }
  });

  it("o zoom não passa dos limites, e no limite a câmera não se mexe", () => {
    const camera: Camera = { x: 10, y: 20, z: BOARD_ZOOM_MAX };
    expect(zoomAt(camera, { x: 5, y: 5 }, 100)).toBe(camera);
    expect(zoomAt({ ...camera, z: 1 }, { x: 0, y: 0 }, 0).z).toBe(BOARD_ZOOM_MIN);
  });

  it("a rolagem move a vista no sentido da rolagem", () => {
    const camera: Camera = { x: 0, y: 0, z: 2 };
    // Rolar para baixo mostra o que está mais abaixo: o plano sobe na tela.
    expect(panBy(camera, 30, 100)).toEqual({ x: -30, y: -100, z: 2 });
  });

  it("lê a roda em pixels, em linhas e em páginas, e Shift como rolagem horizontal", () => {
    expect(wheelPan({ deltaX: 3, deltaY: 7, deltaMode: 0, shiftKey: false })).toEqual({ x: 3, y: 7 });
    expect(wheelPan({ deltaX: 0, deltaY: 3, deltaMode: 1, shiftKey: false })).toEqual({ x: 0, y: 48 });
    expect(wheelPan({ deltaX: 0, deltaY: 1, deltaMode: 2, shiftKey: false }).y).toBe(800);
    expect(wheelPan({ deltaX: 0, deltaY: 40, deltaMode: 0, shiftKey: true })).toEqual({ x: 40, y: 0 });
    // O navegador já fez a troca: não troca de novo.
    expect(wheelPan({ deltaX: 40, deltaY: 0, deltaMode: 0, shiftKey: true })).toEqual({ x: 40, y: 0 });
  });

  it("a pinça é contínua e simétrica; o passo de uma roda de mouse é limitado", () => {
    const closer = wheelZoom(1, -5);
    expect(closer).toBeGreaterThan(1);
    expect(wheelZoom(closer, 5)).toBeCloseTo(1, 10);
    // Um clique de roda (delta 100 ou mais) não vale mais que o limite.
    expect(wheelZoom(1, -100)).toBe(wheelZoom(1, -25));
    expect(wheelZoom(1, -3, 1)).toBe(wheelZoom(1, -25));
    expect(wheelZoom(BOARD_ZOOM_MAX, -25)).toBe(BOARD_ZOOM_MAX);
  });

  it("o zoom do teclado para nas potências de dois", () => {
    expect(zoomStop(0.73, 1)).toBe(1);
    expect(zoomStop(0.73, -1)).toBe(0.5);
    expect(zoomStop(1, 1)).toBe(2);
    expect(zoomStop(1, -1)).toBe(0.5);
    expect(zoomStop(0.5, -1)).toBe(0.25);
    expect(zoomStop(BOARD_ZOOM_MAX, 1)).toBe(BOARD_ZOOM_MAX);
    expect(zoomStop(BOARD_ZOOM_MIN, -1)).toBe(BOARD_ZOOM_MIN);
  });

  it("enquadra com respiro, no centro, e sem ampliar além de 100%", () => {
    const big = { x: 100, y: 50, width: 4000, height: 1000 };
    const fit = fitCamera(big, area);
    expect(fit.z).toBeCloseTo((area.width - FIT_PADDING * 2) / big.width, 10);
    const view = viewRect(fit, area);
    expect(view.x + view.width / 2).toBeCloseTo(big.x + big.width / 2, 6);
    expect(view.y + view.height / 2).toBeCloseTo(big.y + big.height / 2, 6);

    const small = { x: 0, y: 0, width: 80, height: 40 };
    expect(fitCamera(small, area).z).toBe(1);
  });

  it("a câmera vai e volta da URL pelo centro da vista, em inteiros", () => {
    const camera = fitCamera({ x: 100, y: 50, width: 4000, height: 1000 }, area);
    const param = cameraToParam(camera, area);
    expect(param).toBe("2100_550_23");
    const back = cameraFromParam(param, area)!;
    expect(back.z).toBe(0.23);
    expect(cameraToParam(back, area)).toBe(param);
    // Numa janela de outro tamanho, o mesmo ponto continua no centro.
    const other = { width: 500, height: 900 };
    expect(cameraToParam(cameraFromParam(param, other)!, other)).toBe(param);
  });

  it("recusa câmera malformada", () => {
    for (const value of [undefined, "", "1_2", "a_b_c", "1_2_0", "1_2_-5", "1.5_2_100", "1,2,100"]) {
      expect(cameraFromParam(value, area)).toBeUndefined();
    }
    expect(cameraFromParam("-40_-10_150", area)).toBeDefined();
  });

  it("a animação começa numa câmera e termina exatamente na outra", () => {
    const from: Camera = { x: 0, y: 0, z: 1 };
    const to: Camera = { x: -300, y: 120, z: 0.25 };
    expect(mixCamera(from, to, area, 0)).toBe(from);
    expect(mixCamera(from, to, area, 1)).toBe(to);
    // No meio, a escala é a média geométrica: o zoom parece andar em ritmo constante.
    expect(mixCamera(from, to, area, 0.5).z).toBeCloseTo(0.5, 10);
  });

  it("retângulos: interseção, união e laço em qualquer direção", () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(rectsIntersect(a, { x: 9, y: 9, width: 5, height: 5 })).toBe(true);
    // Encostar não é cruzar.
    expect(rectsIntersect(a, { x: 10, y: 0, width: 5, height: 5 })).toBe(false);
    expect(unionRects([a, { x: 20, y: -5, width: 5, height: 5 }])).toEqual({ x: 0, y: -5, width: 25, height: 15 });
    expect(unionRects([])).toBeUndefined();
    expect(rectFromPoints({ x: 30, y: 5 }, { x: 10, y: 25 })).toEqual({ x: 10, y: 5, width: 20, height: 20 });
  });
});

describe("arranjo automático", () => {
  const groups = [
    {
      key: "a",
      items: [
        { id: "a1", width: 300, height: 200 },
        { id: "a2", width: 500, height: 100 },
        { id: "a3", width: 400, height: 300 },
      ],
    },
    { key: "vazio", items: [] },
    { key: "b", items: [{ id: "b1", width: 200, height: 100 }] },
  ];

  it("sem largura de quebra, cada grupo é uma linha só, na ordem recebida", () => {
    const layout = layoutBoard(groups);
    expect(layout.rects.a1).toEqual({ x: 0, y: BOARD_SPACING.title, width: 300, height: 200 });
    expect(layout.rects.a2!.x).toBe(300 + BOARD_SPACING.item);
    expect(layout.rects.a3!.x).toBe(300 + 500 + BOARD_SPACING.item * 2);
    expect(new Set([layout.rects.a1!.y, layout.rects.a2!.y, layout.rects.a3!.y]).size).toBe(1);
  });

  it("o grupo seguinte começa abaixo do quadro mais alto do anterior, e grupo vazio não ocupa lugar", () => {
    const layout = layoutBoard(groups);
    expect(layout.groups.map((group) => group.key)).toEqual(["a", "b"]);
    const second = layout.groups[1]!;
    expect(second.y).toBe(BOARD_SPACING.title + 300 + BOARD_SPACING.group);
    expect(layout.rects.b1!.y).toBe(second.y + BOARD_SPACING.title);
  });

  it("com largura de quebra, o quadro que não cabe desce para a linha seguinte", () => {
    const layout = layoutBoard(groups, { wrap: 900 });
    expect(layout.rects.a2!.y).toBe(layout.rects.a1!.y);
    expect(layout.rects.a3!.x).toBe(0);
    // A linha de baixo fica abaixo do mais alto da de cima.
    expect(layout.rects.a3!.y).toBe(layout.rects.a1!.y + 200 + BOARD_SPACING.row);
  });

  it("um quadro mais largo que a quebra fica sozinho na linha, sem sumir", () => {
    const layout = layoutBoard(groups, { wrap: 100 });
    expect(layout.rects.a1!.x).toBe(0);
    expect(layout.rects.a2!.x).toBe(0);
    expect(layout.rects.a2!.y).toBeGreaterThan(layout.rects.a1!.y);
  });

  it("os limites cobrem todos os quadros e os títulos", () => {
    const layout = layoutBoard(groups);
    expect(layout.bounds).toEqual({
      x: 0,
      y: 0,
      width: 300 + 500 + 400 + BOARD_SPACING.item * 2,
      height: layout.rects.b1!.y + 100,
    });
    expect(layoutBoard([]).bounds).toBeUndefined();
  });

  it("a largura de quebra cresce com o conteúdo e nunca é menor que o quadro mais largo", () => {
    const few = wrapWidthFor(groups);
    const many = wrapWidthFor(
      Array.from({ length: 8 }, (_, group) => ({
        key: `g${group}`,
        items: Array.from({ length: 12 }, (_, item) => ({ id: `${group}.${item}`, width: 400, height: 300 })),
      })),
    );
    expect(many).toBeGreaterThan(few);
    expect(wrapWidthFor([{ key: "x", items: [{ id: "largo", width: 9000, height: 10 }] }])).toBeGreaterThanOrEqual(9000);
  });

  it("quadro movido à mão muda de lugar sem tirar os vizinhos do deles", () => {
    const layout = layoutBoard(groups);
    const moved = withPositions(layout, { a1: { x: -500, y: 40 }, fantasma: { x: 1, y: 1 } });
    expect(moved.rects.a1).toEqual({ x: -500, y: 40, width: 300, height: 200 });
    expect(moved.rects.a2).toEqual(layout.rects.a2);
    expect(moved.rects.fantasma).toBeUndefined();
    expect(moved.bounds!.x).toBe(-500);
    // Sem nada movido, é o mesmo arranjo.
    expect(withPositions(layout, {})).toBe(layout);
  });
});

describe("quais quadros ficam montados", () => {
  const grid = (count: number) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, index) => [
        `f${index}`,
        { x: (index % 10) * 500, y: Math.floor(index / 10) * 400, width: 400, height: 300 },
      ]),
    );
  const base = { zoom: 1, mounted: [], keep: [], unmeasured: [], budget: MOUNT_CONCURRENCY };

  it("monta o que está à vista, do centro para fora, alguns por vez", () => {
    const rects = grid(100);
    const view = { x: 0, y: 0, width: 1000, height: 800 };
    const first = planMounts({ ...base, rects, view });
    expect(first).toHaveLength(MOUNT_CONCURRENCY);
    // O mais perto do centro da vista vem primeiro.
    expect(first[0]).toBe("f11");
    // Com esses carregados, entram os próximos, e os primeiros continuam.
    const second = planMounts({ ...base, rects, view, mounted: first });
    expect(second).toHaveLength(MOUNT_CONCURRENCY * 2);
    expect(second.slice(0, MOUNT_CONCURRENCY)).toEqual(first);
  });

  it("não monta o que está longe nem o que ficaria minúsculo na tela", () => {
    const rects = grid(100);
    const view = { x: 0, y: 0, width: 1000, height: 800 };
    const all = planMounts({ ...base, rects, view, budget: 1000 });
    expect(all).not.toContain("f99");
    expect(all).toContain("f0");
    // A 2%, um quadro de 400 px tem 8 px: fica só o lugar dele.
    const far = { x: 0, y: 0, width: 50000, height: 40000 };
    expect(planMounts({ ...base, rects, view: far, zoom: 0.02, budget: 1000 })).toEqual([]);
  });

  it("o item aberto e o quadro em uso ficam montados onde estiverem, sem gastar a vez de ninguém", () => {
    const rects = grid(100);
    const view = { x: 0, y: 0, width: 1000, height: 800 };
    const plan = planMounts({ ...base, rects, view, keep: ["f99", "sumiu"], budget: 0 });
    expect(plan).toEqual(["f99"]);
  });

  it("respeita o teto e, passando dele, larga o mais antigo fora da vista", () => {
    const rects = grid(100);
    const everything = { x: 0, y: 0, width: 5000, height: 4000 };
    const mounted = Array.from({ length: MOUNT_LIMIT }, (_, index) => `f${99 - index}`);
    const plan = planMounts({
      ...base,
      rects,
      view: { x: 0, y: 0, width: 1000, height: 800 },
      mounted,
      budget: 4,
    });
    expect(plan).toHaveLength(MOUNT_LIMIT);
    expect(plan).toContain("f11");
    // O último da lista de montados é o mais antigo.
    expect(plan).not.toContain(mounted[mounted.length - 1]);
    expect(planMounts({ ...base, rects, view: everything, budget: 1000 })).toHaveLength(MOUNT_LIMIT);
  });

  it("mede quem ainda não tem tamanho, mesmo com as vagas tomadas pelo que está à vista", () => {
    const rects = grid(100);
    const everything = { x: 0, y: 0, width: 5000, height: 4000 };
    const mounted = planMounts({ ...base, rects, view: everything, budget: 1000 });
    const unmeasured = Object.keys(rects).filter((id) => !mounted.includes(id));
    const plan = planMounts({ ...base, rects, view: everything, mounted, unmeasured, budget: MOUNT_CONCURRENCY });
    expect(plan).toHaveLength(MOUNT_LIMIT);
    expect(plan.filter((id) => unmeasured.includes(id))).toHaveLength(MOUNT_CONCURRENCY);
  });

  it("fora da vista, quem falta medir entra depois do que está à vista", () => {
    const rects = grid(100);
    const view = { x: 0, y: 0, width: 1000, height: 800 };
    const plan = planMounts({ ...base, rects, view, unmeasured: ["f99", "f98"], budget: 3 });
    expect(plan).toHaveLength(3);
    expect(plan).not.toContain("f99");
    const later = planMounts({ ...base, rects, view, mounted: plan, unmeasured: ["f99", "f98"], budget: 100 });
    expect(later).toContain("f99");
    expect(later).toContain("f98");
  });
});

describe("o que o navegador lembra do canvas", () => {
  it("a chave é por produto e por canvas", () => {
    expect(boardStoreKey("acme", "components")).toBe("ds:board:acme:components");
    expect(boardStoreKey("acme", "screens")).not.toBe(boardStoreKey("acme", "components"));
    expect(sizeKey(1280, "actions.button")).toBe("1280:actions.button");
  });

  it("vai e volta, com inteiros", () => {
    const raw = serializeBoardStore({
      positions: { a: { x: 10.4, y: -20.6 } },
      sizes: { "1280:a": { width: 300.2, height: 120 } },
      camera: "10_20_50",
    });
    expect(parseBoardStore(raw)).toEqual({
      positions: { a: { x: 10, y: -21 } },
      sizes: { "1280:a": { width: 300, height: 120 } },
      camera: "10_20_50",
    });
  });

  it("descarta o que não tem a forma esperada em vez de quebrar", () => {
    const empty = { positions: {}, sizes: {} };
    expect(parseBoardStore(undefined)).toEqual(empty);
    expect(parseBoardStore("não é json")).toEqual(empty);
    expect(parseBoardStore("[1,2]")).toEqual(empty);
    expect(
      parseBoardStore(
        JSON.stringify({
          positions: { ok: [1, 2], torto: [1], texto: "x", nan: [null, 2] },
          sizes: { ok: [10, 20], zero: [0, 20], negativo: [-1, 5] },
          camera: 42,
        }),
      ),
    ).toEqual({ positions: { ok: { x: 1, y: 2 } }, sizes: { ok: { width: 10, height: 20 } } });
  });
});
