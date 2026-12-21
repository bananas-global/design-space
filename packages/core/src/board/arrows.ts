/**
 * A seta entre dois quadros de um caminho, em coordenadas do plano. Pura.
 *
 * Sai do lado de `from` que olha para `to` e entra no lado de `to` que olha
 * para `from`, numa curva que começa e termina perpendicular aos lados: na
 * linha do arranjo automático ela é uma reta; com um quadro arrastado para
 * baixo ou para trás, ela contorna sem atravessar o quadro de onde sai.
 */

import type { Point, Rect } from "./camera.js";

export type Arrow = {
  /** O caminho, para o atributo `d` de um `<path>`. */
  d: string;
  /** Onde a seta termina, na borda de `to`. */
  end: Point;
  /** Direção da ponta, em graus (0 aponta para a direita). */
  angle: number;
  /** O meio da curva: onde fica o rótulo. */
  middle: Point;
};

type Side = "left" | "right" | "top" | "bottom";

/** Quanto, no mínimo, a curva sai reta de cada lado, em px do plano. */
const MIN_REACH = 40;

export function walkthroughArrow(from: Rect, to: Rect): Arrow {
  const a = center(from);
  const b = center(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // O eixo que domina decide os lados. Na horizontal, o espaço entre os
  // quadros pesa mais: telas lado a lado são o caso comum.
  const horizontal = Math.abs(dx) / Math.max(1, from.width + to.width) >= Math.abs(dy) / Math.max(1, from.height + to.height);
  const out: Side = horizontal ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "bottom" : "top";
  const into: Side = opposite(out);

  const start = anchor(from, out);
  const end = anchor(to, into);
  const reach = Math.max(MIN_REACH, (horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) / 2);
  const c1 = push(start, out, reach);
  const c2 = push(end, into, reach);

  const middle = bezier(start, c1, c2, end, 0.5);
  const angle = (Math.atan2(end.y - c2.y, end.x - c2.x) * 180) / Math.PI;
  return {
    d: `M ${round(start.x)} ${round(start.y)} C ${round(c1.x)} ${round(c1.y)}, ${round(c2.x)} ${round(c2.y)}, ${round(end.x)} ${round(end.y)}`,
    end,
    angle: round(angle),
    middle: { x: round(middle.x), y: round(middle.y) },
  };
}

function center(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function anchor(rect: Rect, side: Side): Point {
  const c = center(rect);
  if (side === "left") return { x: rect.x, y: c.y };
  if (side === "right") return { x: rect.x + rect.width, y: c.y };
  if (side === "top") return { x: c.x, y: rect.y };
  return { x: c.x, y: rect.y + rect.height };
}

function opposite(side: Side): Side {
  return side === "left" ? "right" : side === "right" ? "left" : side === "top" ? "bottom" : "top";
}

function push(point: Point, side: Side, distance: number): Point {
  if (side === "left") return { x: point.x - distance, y: point.y };
  if (side === "right") return { x: point.x + distance, y: point.y };
  if (side === "top") return { x: point.x, y: point.y - distance };
  return { x: point.x, y: point.y + distance };
}

function bezier(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return {
    x: w0 * p0.x + w1 * p1.x + w2 * p2.x + w3 * p3.x,
    y: w0 * p0.y + w1 * p1.y + w2 * p2.y + w3 * p3.y,
  };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
