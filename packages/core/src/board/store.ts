/**
 * O que o canvas lembra no navegador, por produto e por canvas (componentes ou
 * telas): onde cada quadro movido à mão ficou, o tamanho medido de cada
 * componente e a última câmera.
 *
 * É conveniência de quem usa, como a largura das laterais: nada aqui muda a
 * situação exibida num quadro, que continua sendo assunto da URL. O tamanho
 * medido só existe para o arranjo não mudar de lugar a cada visita enquanto os
 * quadros carregam.
 */

import type { BoardKind } from "../types/index.js";
import type { Point, Size } from "./camera.js";

export type BoardStore = {
  /** Posição dos quadros movidos à mão, por id. */
  positions: Record<string, Point>;
  /** Tamanho medido, por `<largura do viewport>:<id>`. */
  sizes: Record<string, Size>;
  /** Última câmera, no formato da URL. */
  camera?: string;
};

export function boardStoreKey(productId: string, kind: BoardKind): string {
  return `ds:board:${productId}:${kind}`;
}

export function sizeKey(viewportWidth: number, id: string): string {
  return `${viewportWidth}:${id}`;
}

export function emptyBoardStore(): BoardStore {
  return { positions: {}, sizes: {} };
}

/** Lê o que foi guardado, descartando o que não tem a forma esperada. */
export function parseBoardStore(raw: string | undefined): BoardStore {
  const store = emptyBoardStore();
  if (!raw) return store;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return store;
  }
  if (!data || typeof data !== "object") return store;
  const { positions, sizes, camera } = data as Record<string, unknown>;

  if (positions && typeof positions === "object") {
    for (const [id, value] of Object.entries(positions as Record<string, unknown>)) {
      if (isPair(value)) store.positions[id] = { x: value[0], y: value[1] };
    }
  }
  if (sizes && typeof sizes === "object") {
    for (const [id, value] of Object.entries(sizes as Record<string, unknown>)) {
      if (isPair(value) && value[0] > 0 && value[1] > 0) store.sizes[id] = { width: value[0], height: value[1] };
    }
  }
  if (typeof camera === "string") store.camera = camera;
  return store;
}

export function serializeBoardStore(store: BoardStore): string {
  return JSON.stringify({
    positions: Object.fromEntries(
      Object.entries(store.positions).map(([id, point]) => [id, [Math.round(point.x), Math.round(point.y)]]),
    ),
    sizes: Object.fromEntries(
      Object.entries(store.sizes).map(([id, size]) => [id, [Math.round(size.width), Math.round(size.height)]]),
    ),
    camera: store.camera,
  });
}

function isPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number" &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}
