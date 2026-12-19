/**
 * Arranjo automático do canvas: onde cada quadro fica quando ninguém o moveu.
 *
 * Os quadros vêm em grupos — o `group` dos componentes, o fluxo das telas — e
 * cada grupo é um bloco com o título em cima e os quadros em linhas. Os blocos
 * se empilham. Função pura: recebe tamanhos, devolve retângulos.
 *
 * Quadro movido à mão não sai da conta: a vaga dele no arranjo continua
 * reservada, e só a posição desenhada muda (`withPositions`). É o que impede o
 * vizinho de escorregar para baixo de um quadro que foi empurrado dois dedos
 * para o lado.
 */

import { unionRects, type Point, type Rect, type Size } from "./camera.js";

export type BoardLayoutGroup = {
  key: string;
  items: ({ id: string } & Size)[];
};

export type BoardLayout = {
  rects: Record<string, Rect>;
  /** Onde o título de cada grupo se apoia: o canto de cima do bloco. */
  groups: { key: string; x: number; y: number }[];
  /** O que o arranjo ocupa; `undefined` sem nenhum quadro. */
  bounds: Rect | undefined;
};

/** Distâncias do arranjo, em px do plano. */
export const BOARD_SPACING = {
  /** Entre quadros da mesma linha. */
  item: 80,
  /** Entre linhas: cabe o nome do quadro de baixo. */
  row: 120,
  /** Entre o título do grupo e a primeira linha dele. */
  title: 72,
  /** Entre o fim de um grupo e a primeira linha do próximo: cabe o título dele. */
  group: 320,
} as const;

/** Proporção que o arranjo dos componentes procura, parecida com a da área. */
const TARGET_ASPECT = 1.6;
const MIN_WRAP = 1200;

export type BoardLayoutOptions = {
  /**
   * Largura em que a linha quebra. Sem ela, cada grupo é uma linha só — é o
   * arranjo das telas, em que a linha do fluxo é a ordem das telas.
   */
  wrap?: number;
  /** Distância entre quadros da mesma linha; o padrão é `BOARD_SPACING.item`. */
  gap?: number;
};

export function layoutBoard(groups: BoardLayoutGroup[], options: BoardLayoutOptions = {}): BoardLayout {
  const rects: Record<string, Rect> = {};
  const anchors: BoardLayout["groups"] = [];
  const gap = options.gap ?? BOARD_SPACING.item;
  let y = 0;

  for (const group of groups) {
    if (group.items.length === 0) continue;
    anchors.push({ key: group.key, x: 0, y });
    let top = y + BOARD_SPACING.title;
    let x = 0;
    let rowHeight = 0;
    for (const item of group.items) {
      if (options.wrap !== undefined && x > 0 && x + item.width > options.wrap) {
        x = 0;
        top += rowHeight + BOARD_SPACING.row;
        rowHeight = 0;
      }
      rects[item.id] = { x, y: top, width: item.width, height: item.height };
      x += item.width + gap;
      rowHeight = Math.max(rowHeight, item.height);
    }
    y = top + rowHeight + BOARD_SPACING.group;
  }

  return { rects, groups: anchors, bounds: boundsOf(rects, anchors) };
}

/**
 * Largura de quebra para o arranjo inteiro ficar perto da proporção da área:
 * com ela, "enquadrar tudo" aproveita a janela em vez de virar uma tira.
 */
export function wrapWidthFor(groups: BoardLayoutGroup[]): number {
  let area = 0;
  let widest = 0;
  for (const group of groups) {
    for (const item of group.items) {
      area += (item.width + BOARD_SPACING.item) * (item.height + BOARD_SPACING.row);
      widest = Math.max(widest, item.width);
    }
    area += BOARD_SPACING.group * MIN_WRAP;
  }
  return Math.max(MIN_WRAP, widest, Math.round(Math.sqrt(area * TARGET_ASPECT)));
}

/**
 * O arranjo com as posições escolhidas à mão por cima. Posição de quadro que
 * não existe mais é ignorada.
 */
export function withPositions(layout: BoardLayout, positions: Record<string, Point>): BoardLayout {
  let moved = false;
  const rects: Record<string, Rect> = {};
  for (const [id, rect] of Object.entries(layout.rects)) {
    const position = positions[id];
    if (position) {
      moved = true;
      rects[id] = { ...rect, x: position.x, y: position.y };
    } else {
      rects[id] = rect;
    }
  }
  if (!moved) return layout;
  return { rects, groups: layout.groups, bounds: boundsOf(rects, layout.groups) };
}

function boundsOf(rects: Record<string, Rect>, anchors: BoardLayout["groups"]): Rect | undefined {
  const all = Object.values(rects);
  if (all.length === 0) return undefined;
  return unionRects([...all, ...anchors.map((anchor) => ({ x: anchor.x, y: anchor.y, width: 0, height: 0 }))]);
}
