/**
 * Câmera do canvas: a conta entre o plano dos quadros e a área na tela.
 *
 * O plano tem as coordenadas dos quadros, em px a 100%. A câmera diz onde a
 * origem do plano cai na área (`x`, `y`, em px de tela) e a escala (`z`): um
 * ponto `p` do plano aparece em `p * z + (x, y)`. Tudo aqui é função pura — o
 * canvas guarda uma câmera e aplica o resultado num `transform`.
 *
 * Os números de gesto (quanto um passo de roda aproxima, onde o zoom do teclado
 * para) vêm do estudo registrado na decisão 0022, e ficam todos neste arquivo.
 */

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;
export type Camera = { x: number; y: number; z: number };

/** Faixa do zoom do canvas, em escala (1 = 100%). */
export const BOARD_ZOOM_MIN = 0.02;
export const BOARD_ZOOM_MAX = 8;

/**
 * Zoom por roda: a escala muda `e^(-deltaY * ganho)`. Com 0,01, a pinça do
 * trackpad (deltas de 1 a 10 por evento) acompanha os dedos; o passo de uma
 * roda de mouse (100 ou mais por evento) é limitado para não saltar.
 */
const WHEEL_ZOOM_GAIN = 0.01;
const WHEEL_ZOOM_MAX_DELTA = 25;

/** Altura de uma "linha" e de uma "página" de roda, para `deltaMode` 1 e 2. */
const WHEEL_LINE = 16;
const WHEEL_PAGE = 800;

/** Respiro, em px de tela, entre o que foi enquadrado e a borda da área. */
export const FIT_PADDING = 48;

/**
 * Um deslocamento de roda em px, qualquer que seja a unidade em que o
 * navegador o entregou (`deltaMode`: px, linhas ou páginas). O quadro usa a
 * mesma conta ao repassar a pinça, para o zoom ser igual dentro e fora dele.
 */
export function wheelDeltaPx(delta: number, deltaMode = 0): number {
  return delta * (deltaMode === 1 ? WHEEL_LINE : deltaMode === 2 ? WHEEL_PAGE : 1);
}

export function clampBoardZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.min(BOARD_ZOOM_MAX, Math.max(BOARD_ZOOM_MIN, z));
}

/** Ponto da área (px de tela, relativo à área) para o plano. */
export function toWorld(camera: Camera, point: Point): Point {
  return { x: (point.x - camera.x) / camera.z, y: (point.y - camera.y) / camera.z };
}

/** Ponto do plano para a área. */
export function toScreen(camera: Camera, point: Point): Point {
  return { x: point.x * camera.z + camera.x, y: point.y * camera.z + camera.y };
}

/** O retângulo do plano que a área mostra. */
export function viewRect(camera: Camera, area: Size): Rect {
  const origin = toWorld(camera, { x: 0, y: 0 });
  return { x: origin.x, y: origin.y, width: area.width / camera.z, height: area.height / camera.z };
}

export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { x: camera.x - dx, y: camera.y - dy, z: camera.z };
}

/**
 * Muda a escala mantendo parado o ponto do plano que está sob `anchor` (px de
 * tela, relativo à área): é o que faz o zoom "entrar" onde o cursor está.
 */
export function zoomAt(camera: Camera, anchor: Point, zoom: number): Camera {
  const z = clampBoardZoom(zoom);
  if (z === camera.z) return camera;
  const world = toWorld(camera, anchor);
  return { x: anchor.x - world.x * z, y: anchor.y - world.y * z, z };
}

/**
 * Deslocamento de uma rolagem, em px. Trata roda que conta em linhas ou em
 * páginas, e Shift + roda vertical como rolagem horizontal quando o navegador
 * não fez a troca.
 */
export function wheelPan(event: {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shiftKey: boolean;
}): Point {
  let x = wheelDeltaPx(event.deltaX, event.deltaMode);
  let y = wheelDeltaPx(event.deltaY, event.deltaMode);
  if (event.shiftKey && x === 0) {
    x = y;
    y = 0;
  }
  return { x, y };
}

/** A escala depois de um evento de roda com Cmd/Ctrl (ou de pinça). */
export function wheelZoom(zoom: number, deltaY: number, deltaMode = 0): number {
  const delta = Math.max(-WHEEL_ZOOM_MAX_DELTA, Math.min(WHEEL_ZOOM_MAX_DELTA, wheelDeltaPx(deltaY, deltaMode)));
  return clampBoardZoom(zoom * Math.exp(-delta * WHEEL_ZOOM_GAIN));
}

/**
 * A próxima parada do zoom do teclado e dos botões: potências de dois (…, 25%,
 * 50%, 100%, 200%, …). De 73%, aproximar vai a 100% e afastar a 50%.
 */
export function zoomStop(zoom: number, direction: 1 | -1): number {
  const exponent = Math.log2(zoom);
  const epsilon = 1e-6;
  const next = direction > 0 ? Math.floor(exponent + epsilon) + 1 : Math.ceil(exponent - epsilon) - 1;
  return clampBoardZoom(2 ** next);
}

/**
 * A câmera que enquadra `rect` no centro da área, com respiro. Nunca passa de
 * `maxZoom`: enquadrar uma coisa pequena não a amplia além de 100%.
 */
export function fitCamera(rect: Rect, area: Size, maxZoom = 1, padding = FIT_PADDING): Camera {
  const roomX = Math.max(1, area.width - padding * 2);
  const roomY = Math.max(1, area.height - padding * 2);
  const z = clampBoardZoom(
    Math.min(maxZoom, roomX / Math.max(1, rect.width), roomY / Math.max(1, rect.height)),
  );
  return centerOn({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, area, z);
}

/** A câmera com `point` (do plano) no centro da área, na escala dada. */
export function centerOn(point: Point, area: Size, zoom: number): Camera {
  const z = clampBoardZoom(zoom);
  return { x: area.width / 2 - point.x * z, y: area.height / 2 - point.y * z, z };
}

/**
 * Câmera para a URL: `"<x>_<y>_<zoom>"`, com o ponto do plano que está no
 * centro da área e o zoom em porcentagem, tudo inteiro. Pelo centro, e não pelo
 * canto, para o link abrir no mesmo lugar numa janela de outro tamanho. O
 * separador é `_` porque vírgula e dois-pontos são escapados numa query.
 */
export function cameraToParam(camera: Camera, area: Size): string {
  const center = toWorld(camera, { x: area.width / 2, y: area.height / 2 });
  return `${Math.round(center.x)}_${Math.round(center.y)}_${Math.max(1, Math.round(camera.z * 100))}`;
}

export function cameraFromParam(value: string | undefined, area: Size): Camera | undefined {
  const match = value ? /^(-?\d+)_(-?\d+)_([1-9]\d*)$/.exec(value) : null;
  if (!match) return undefined;
  return centerOn(
    { x: Number(match[1]), y: Number(match[2]) },
    area,
    Number(match[3]) / 100,
  );
}

/** Câmera entre duas, para a animação: posição linear, escala geométrica. */
export function mixCamera(from: Camera, to: Camera, area: Size, t: number): Camera {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const middle = { x: area.width / 2, y: area.height / 2 };
  const a = toWorld(from, middle);
  const b = toWorld(to, middle);
  const z = from.z * (to.z / from.z) ** t;
  return centerOn({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, area, z);
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** O menor retângulo que contém todos; `undefined` sem nenhum. */
export function unionRects(rects: Iterable<Rect>): Rect | undefined {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const rect of rects) {
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  if (left === Infinity) return undefined;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Retângulo entre dois pontos, em qualquer ordem. */
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}
