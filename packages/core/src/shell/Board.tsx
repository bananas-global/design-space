/**
 * Canvas: a segunda visão do centro. Em vez de um item por vez, todos os
 * componentes do catálogo — ou todas as telas, ou os caminhos — de uma
 * vez, cada um num quadro com o preview vivo do produto, num plano que se move
 * e se amplia. No de caminhos, cada caminho é uma linha de passos, com setas.
 *
 * Como funciona, em quatro partes:
 *
 * 1. **Câmera.** Os quadros ficam num contêiner com `transform: translate()
 *    scale()`. A câmera mora numa ref e é aplicada direto no estilo a cada
 *    gesto: mover a vista não passa pelo React. O estado do React só acompanha
 *    o que muda devagar — quais quadros estão montados, a seleção, o arranjo.
 * 2. **Um `<iframe>` por quadro**, com o mesmo endereço que a visão de um item
 *    usaria. É o que mantém o isolamento de CSS e a janela real de cada tela.
 *    Fora do quadro em uso eles são `inert` e não recebem ponteiro: o gesto é
 *    do canvas. Duplo clique entra num quadro, e aí ele é do produto.
 * 3. **Montagem aos poucos** (`board/mounts.ts`): só o que está à vista e
 *    perto, alguns por vez, com teto.
 * 4. **Tamanho.** Tela tem o tamanho do viewport. Componente tem o tamanho do
 *    que o preview desenha: o quadro mede o conteúdo e avisa (`size`).
 *
 * O item aberto — o da URL, que o painel mostra — é o quadro selecionado. A
 * seleção de vários existe só aqui, para mover; a posição de cada quadro e a
 * câmera ficam no navegador (`board/store.ts`), e a câmera vai também na URL.
 */

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  BOARD_ZOOM_MAX,
  BOARD_ZOOM_MIN,
  cameraFromParam,
  cameraToParam,
  fitCamera,
  mixCamera,
  panBy,
  rectFromPoints,
  rectsIntersect,
  toWorld,
  unionRects,
  viewRect,
  wheelPan,
  wheelZoom,
  zoomAt,
  zoomStop,
  type Camera,
  type Point,
  type Rect,
  type Size,
} from "../board/camera.js";
import {
  BOARD_SPACING,
  layoutBoard,
  withPositions,
  wrapWidthFor,
  type BoardLayoutGroup,
} from "../board/layout.js";
import { MOUNT_CONCURRENCY, planMounts } from "../board/mounts.js";
import { walkthroughArrow, type Arrow } from "../board/arrows.js";
import { walkthroughItemId, isDraft, nextStepOf, parseWalkthroughItemId } from "../walkthroughs/index.js";
import { boardStoreKey, parseBoardStore, serializeBoardStore, sizeKey } from "../board/store.js";
import {
  componentLocation,
  walkthroughStepLocation,
  screenLocation,
  type DesignSpaceLocation,
} from "../controls/state.js";
import {
  BOARD_ATTRIBUTE,
  FRAME_ATTRIBUTE,
  fromFrameUrl,
  toFrameUrl,
  type FrameShortcut,
  type HighlightCounts,
} from "../frame/index.js";
import type { Registry } from "../registry/index.js";
import { PARAM } from "../controls/params.js";
import type { BoardKind, ControlsState, WalkthroughDefinition, WalkthroughStep, ViewportSetting } from "../types/index.js";
import { useAreaSize } from "./Canvas.js";
import { useFrameSync } from "./frameSync.js";
import { Icon } from "./icons.js";
import { useLabels } from "./labels.js";
import { groupComponents } from "./Sidebar.js";
import { readStored, writeStored } from "./storage.js";
import { TIP_ATTRIBUTE, tip } from "./Tip.js";

export type BoardProps = {
  kind: BoardKind;
  productId: string;
  registry: Registry;
  location: DesignSpaceLocation;
  controls: ControlsState;
  viewport: ViewportSetting;
  /** O item aberto, quando ele é deste canvas: o quadro selecionado. */
  openId: string | undefined;
  /** A câmera da URL, quando o link trouxe uma. */
  camera: string | undefined;
  /** Pedido da navegação para levar a câmera a um quadro; `nonce` muda a cada pedido. */
  focusRequest: { id: string; nonce: number } | undefined;
  /** Desliga o ponteiro nos quadros enquanto uma lateral é arrastada. */
  resizing: boolean;
  /** Só no canvas de caminhos: os caminhos, declarados e rascunhos. */
  walkthroughs?: WalkthroughDefinition[];
  onOpen: (id: string) => void;
  /** Fecha o item aberto: nada selecionado. */
  onClose: () => void;
  /** A câmera parou em outro lugar; vai para a URL. */
  onCamera: (camera: string) => void;
  /** `walkthroughStep`: no canvas de caminhos, o passo (a partir de 0) para onde o quadro foi. */
  onFrameNavigate: (url: string, replace: boolean, walkthroughStep?: number) => void;
  onShortcut: (key: FrameShortcut) => void;
  onHighlightCounts: (counts: HighlightCounts | undefined) => void;
  /** O `<iframe>` do item aberto: "Abrir em nova janela" lê o endereço dele. */
  frameRef: RefObject<HTMLIFrameElement | null>;
};

/** Tamanho de um quadro de tela quando o viewport é "Ajustar", e a largura máxima de um componente. */
const DEFAULT_VIEWPORT = { width: 1280, height: 800 } as const;
/** Quadro de componente que ainda não foi medido. */
const UNMEASURED: Size = { width: 360, height: 200 };
/** Menor quadro de componente: o que não desenha nada continua com onde clicar. */
const MIN_FRAME: Size = { width: 96, height: 48 };
/** Maior lado de um `<iframe>` de componente, em px. */
const MAX_FRAME = 20000;

/** Distância, em px de tela, a partir da qual um clique vira arrasto. */
const DRAG_THRESHOLD = 4;
/** Dois cliques no mesmo quadro dentro deste tempo, em ms, entram nele. */
const DOUBLE_CLICK = 400;
/** Duração da animação da câmera, em ms. */
const CAMERA_MS = 180;
/** Depois de quanto tempo parado a câmera vai para a URL e para o navegador, em ms. */
const SETTLE_MS = 400;
/** De quanto em quanto tempo, movendo, o canvas reavalia o que montar, em ms. */
const VIEW_MS = 120;
/** Um quadro que não avisa que montou deixa de contar como carregando depois disto, em ms. */
const LOAD_TIMEOUT = 6000;
/** Um quadro que cresce a cada medida, mais vezes que isto em seguida, para de crescer. */
const GROWTH_LIMIT = 8;
/** Medidas com menos que isto entre uma e outra, em ms, contam como "em seguida". */
const GROWTH_WINDOW = 1500;
/** O que o navegador lembra é gravado depois de tanto tempo sem mudar, em ms. */
const SAVE_MS = 300;
/** Quanto as setas movem a seleção com Shift, em px do plano. */
const NUDGE_LARGE = 10;
/** Entre os passos de um caminho: cabe a seta e o rótulo dela. */
const WALKTHROUGH_GAP = 240;
/** Altura, em px, que a barra do canvas toma na base: o enquadramento não põe nada embaixo dela. */
const BAR_INSET = 40;

/** A área em que o enquadramento cabe: a do canvas, menos a faixa da barra. */
const fitArea = (area: Size): Size => ({ width: area.width, height: Math.max(1, area.height - BAR_INSET) });

type FrameBox = { x: number; y: number; width: number; height: number };
/** A caixa medida e a largura de viewport em que foi medida. */
type MeasuredBox = FrameBox & { at: number };

type Gesture =
  | { type: "pan"; pointer: number; x: number; y: number }
  | { type: "press"; pointer: number; x: number; y: number; id: string | undefined; shift: boolean; wasSelected: boolean }
  | { type: "drag"; pointer: number; origin: Point; ids: string[] }
  | { type: "marquee"; pointer: number; origin: Point; base: string[] };

type FrameHandlers = {
  navigate: (id: string, url: string, replace: boolean, frame: HTMLIFrameElement | null) => void;
  ready: (id: string) => void;
  size: (id: string, box: FrameBox) => void;
  zoom: (gesture: { deltaY: number; x: number; y: number }, frame: HTMLIFrameElement | null) => void;
  exit: () => void;
  shortcut: (key: FrameShortcut) => void;
  highlight: (id: string, counts: HighlightCounts | undefined) => void;
};

export function Board(props: BoardProps) {
  const { kind, registry, controls, location, viewport, openId, focusRequest, resizing, frameRef } = props;
  const labels = useLabels();
  const b = labels.board;
  const domId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const area = useAreaSize(rootRef);
  const areaRef = useRef(area);
  areaRef.current = area;
  const propsRef = useRef(props);
  propsRef.current = props;

  const frameWidth = Math.round(viewport.width ?? DEFAULT_VIEWPORT.width);
  const frameHeight = Math.round(viewport.height ?? DEFAULT_VIEWPORT.height);
  const frameWidthRef = useRef(frameWidth);
  frameWidthRef.current = frameWidth;

  /* ------------------------------------------------------------- itens */

  const handoff = controls.handoff;
  const walkthroughs = props.walkthroughs;
  /** O passo de cada quadro do canvas de caminhos. */
  const steps = useMemo(() => {
    const map = new Map<string, { walkthrough: string; index: number; step: WalkthroughStep }>();
    if (kind !== "walkthroughs") return map;
    for (const walkthrough of walkthroughs ?? []) {
      walkthrough.steps.forEach((step, index) => map.set(walkthroughItemId(walkthrough.id, index), { walkthrough: walkthrough.id, index, step }));
    }
    return map;
  }, [walkthroughs, kind]);
  const groups = useMemo(() => {
    if (kind === "walkthroughs") {
      const screens = new Map(registry.screensFor({ handoff }).map((screen) => [screen.id, screen.name]));
      return (walkthroughs ?? []).map((walkthrough) => ({
        key: `walkthroughs:${walkthrough.id}`,
        title: walkthrough.title,
        tags: isDraft(walkthrough) ? [labels.walkthroughs.draft] : [],
        // Passo de uma tela fora deste branch não tem quadro.
        items: walkthrough.steps.flatMap((step, index) => {
          const name = screens.get(step.route);
          return name ? [{ id: walkthroughItemId(walkthrough.id, index), name: labels.walkthroughs.stepName(index + 1, name) }] : [];
        }),
      }));
    }
    if (kind === "components") {
      return groupComponents(registry.componentsFor(handoff), labels.sidebar.ungrouped).map((group) => ({
        key: group.key,
        title: group.group,
        tags: group.tags,
        items: group.items.map((component) => ({ id: component.id, name: component.name })),
      }));
    }
    return registry.flows({ handoff }).map((group) => ({
      key: `flow:${group.name ?? ""}`,
      title: group.name ?? "",
      tags: [] as string[],
      items: group.screens.map((screen) => ({ id: screen.id, name: screen.name })),
    }));
  }, [walkthroughs, handoff, kind, labels.walkthroughs, labels.sidebar.ungrouped, registry]);
  const order = useMemo(() => groups.flatMap((group) => group.items.map((item) => item.id)), [groups]);
  const names = useMemo(
    () => new Map(groups.flatMap((group) => group.items.map((item) => [item.id, item.name] as const))),
    [groups],
  );

  // O endereço de cada quadro: o item aberto mostra o estado da URL; os outros,
  // o estado inicial deles, com o mesmo ambiente (viewport, tema, idioma).
  // A câmera muda a URL a cada parada, mas não chega aos quadros: sem ela na
  // conta, parar a câmera não reescreve o endereço de todos.
  const environment = JSON.stringify({ ...controls, camera: undefined });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableControls = useMemo(() => controls, [environment]);
  const openUrl = toFrameUrl(location.path, location.search);
  const urls = useMemo(() => {
    const map = new Map<string, string>();
    for (const id of order) {
      if (id === openId) {
        map.set(id, openUrl);
        continue;
      }
      const step = steps.get(id);
      const target =
        kind === "components"
          ? componentLocation(registry, stableControls, id)
          : step
            ? walkthroughStepLocation(registry, stableControls, step.walkthrough, step.index, step.step)
            : screenLocation(registry, stableControls, id);
      if (target) map.set(id, toFrameUrl(target.path, target.search));
    }
    return map;
  }, [kind, openId, openUrl, order, registry, stableControls, steps]);
  const urlsRef = useRef(urls);
  urlsRef.current = urls;

  /* ----------------------------------------------- o que o navegador lembra */

  const storeKey = boardStoreKey(props.productId, kind);
  const [store] = useState(() => parseBoardStore(readStored(storeKey)));
  const saveTimer = useRef<number | undefined>(undefined);
  /** Na saída, o que ainda não assentou entra na gravação: a câmera do momento. */
  const beforeSave = useRef<(() => void) | undefined>(undefined);
  const saveStore = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => writeStored(storeKey, serializeBoardStore(store)), SAVE_MS);
  }, [store, storeKey]);
  useEffect(() => {
    // O que estava para ser guardado não se perde ao sair do canvas, nem ao
    // recarregar ou fechar a página logo depois de mover um quadro.
    const flush = () => {
      window.clearTimeout(saveTimer.current);
      beforeSave.current?.();
      writeStored(storeKey, serializeBoardStore(store));
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [store, storeKey]);

  const [positions, setPositions] = useState<Record<string, Point>>(() => store.positions);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const movePositions = useCallback(
    (next: Record<string, Point>) => {
      store.positions = next;
      positionsRef.current = next;
      setPositions(next);
      saveStore();
    },
    [saveStore, store],
  );

  /* ---------------------------------------------------------- tamanhos */

  /** A caixa do conteúdo de cada componente, como o quadro dele mediu. */
  const [boxes, setBoxes] = useState<Record<string, MeasuredBox>>({});
  const boxesRef = useRef(boxes);
  boxesRef.current = boxes;
  /** Medida da largura de viewport atual: a de outra largura só serve de palpite. */
  const freshBox = (id: string): MeasuredBox | undefined => {
    const box = boxes[id];
    return box && box.at === frameWidth ? box : undefined;
  };
  const growth = useRef(new Map<string, { count: number; at: number }>());

  const sizeOf = useCallback(
    (id: string): Size => {
      if (kind !== "components") return { width: frameWidth, height: frameHeight };
      const box = boxes[id];
      const fresh = box && box.at === frameWidth ? box : undefined;
      const known = fresh ?? store.sizes[sizeKey(frameWidth, id)] ?? box ?? UNMEASURED;
      return {
        width: Math.max(MIN_FRAME.width, known.width),
        height: Math.max(MIN_FRAME.height, known.height),
      };
    },
    [boxes, frameHeight, frameWidth, kind, store],
  );

  /** Quadros que carregaram e não disseram o tamanho: não voltam à fila de medida. */
  const [silent, setSilent] = useState<ReadonlySet<string>>(() => new Set());
  const unmeasured = useMemo(
    () =>
      kind === "components"
        ? order.filter(
            (id) => boxes[id]?.at !== frameWidth && !silent.has(id) && !store.sizes[sizeKey(frameWidth, id)],
          )
        : [],
    [boxes, frameWidth, kind, order, silent, store],
  );

  // A largura em que as linhas quebram só é refeita enquanto falta medir algum
  // quadro, ou quando o conjunto muda. Depois disso fica parada: abrir a matriz
  // de um componente aumenta o quadro dele sem redistribuir o canvas inteiro.
  const wrapRef = useRef<{ key: string; value: number } | undefined>(undefined);
  const layout = useMemo(() => {
    const sized: BoardLayoutGroup[] = groups.map((group) => ({
      key: group.key,
      items: group.items.map((item) => ({ id: item.id, ...sizeOf(item.id) })),
    }));
    let wrap: number | undefined;
    if (kind === "components") {
      const key = `${frameWidth}:${order.join("\u0000")}`;
      if (!wrapRef.current || wrapRef.current.key !== key || unmeasured.length > 0) {
        wrapRef.current = { key, value: wrapWidthFor(sized) };
      }
      wrap = wrapRef.current.value;
    }
    return withPositions(layoutBoard(sized, { wrap, gap: kind === "walkthroughs" ? WALKTHROUGH_GAP : undefined }), positions);
  }, [frameWidth, groups, kind, order, positions, sizeOf, unmeasured.length]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  /* ------------------------------------------------------------ câmera */

  const cameraRef = useRef<Camera>({ x: 0, y: 0, z: 1 });
  const [ready, setReady] = useState(false);
  beforeSave.current = () => {
    if (ready && areaRef.current.width > 0) store.camera = cameraToParam(cameraRef.current, areaRef.current);
  };
  /** Enquanto ninguém mexeu, a câmera continua enquadrando tudo: os quadros ainda estão chegando. */
  const autoFit = useRef(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  /** Muda quando a vista mudou o bastante para rever o que montar. */
  const [viewTick, setViewTick] = useState(0);
  const viewTimer = useRef<number | undefined>(undefined);
  const settleTimer = useRef<number | undefined>(undefined);
  const animation = useRef<number | undefined>(undefined);
  /** A última câmera que este canvas escreveu na URL. */
  const writtenCamera = useRef<string | undefined>(props.camera);
  /** O zoom já escrito no estilo: mover sem ampliar não invalida o estilo dos nomes. */
  const paintedZoom = useRef<number | undefined>(undefined);

  const paint = useCallback((camera: Camera) => {
    cameraRef.current = camera;
    const root = rootRef.current;
    const world = worldRef.current;
    if (!root || !world) return;
    // Posição em px inteiros: a 100%, o texto dos quadros não fica entre dois pixels.
    world.style.transform = `translate(${Math.round(camera.x)}px, ${Math.round(camera.y)}px) scale(${camera.z})`;
    if (paintedZoom.current !== camera.z) {
      paintedZoom.current = camera.z;
      root.style.setProperty("--ds-board-zoom", String(camera.z));
    }

    if (viewTimer.current === undefined) {
      viewTimer.current = window.setTimeout(() => {
        viewTimer.current = undefined;
        setViewTick((tick) => tick + 1);
        setZoomPercent(Math.round(cameraRef.current.z * 100));
      }, VIEW_MS);
    }
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const size = areaRef.current;
      if (size.width === 0) return;
      const param = cameraToParam(cameraRef.current, size);
      store.camera = param;
      saveStore();
      if (param !== writtenCamera.current) {
        writtenCamera.current = param;
        propsRef.current.onCamera(param);
      }
    }, SETTLE_MS);
  }, [saveStore, store]);

  const stopAnimation = useCallback(() => {
    if (animation.current !== undefined) cancelAnimationFrame(animation.current);
    animation.current = undefined;
  }, []);

  /** Um gesto de quem usa: a câmera passa a ser dele. */
  const takeCamera = useCallback(() => {
    autoFit.current = false;
    stopAnimation();
  }, [stopAnimation]);

  const moveTo = useCallback(
    (target: Camera, animate = true) => {
      stopAnimation();
      // Aba em segundo plano não desenha quadros de animação: vai direto.
      if (!animate || prefersReducedMotion() || document.hidden) {
        paint(target);
        return;
      }
      const from = cameraRef.current;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / CAMERA_MS);
        // Saída forte, como as curvas do chrome: chega rápido e assenta.
        const eased = 1 - (1 - t) ** 3;
        paint(mixCamera(from, target, areaRef.current, eased));
        animation.current = t < 1 ? requestAnimationFrame(step) : undefined;
      };
      animation.current = requestAnimationFrame(step);
    },
    [paint, stopAnimation],
  );

  const fitAll = useCallback(
    (animate = true) => {
      const bounds = layoutRef.current.bounds;
      if (bounds) moveTo(fitCamera(bounds, fitArea(areaRef.current)), animate);
    },
    [moveTo],
  );

  const focusFrame = useCallback(
    (id: string, animate = true) => {
      const rect = layoutRef.current.rects[id];
      if (rect) moveTo(fitCamera(rect, fitArea(areaRef.current)), animate);
    },
    [moveTo],
  );

  const zoomTo = useCallback(
    (zoom: number, anchor?: Point) => {
      takeCamera();
      const size = areaRef.current;
      paint(zoomAt(cameraRef.current, anchor ?? { x: size.width / 2, y: size.height / 2 }, zoom));
    },
    [paint, takeCamera],
  );

  // Primeira câmera: a da URL, a que o navegador lembra, ou tudo enquadrado.
  useLayoutEffect(() => {
    if (ready || area.width === 0 || area.height === 0) return;
    const fromUrl = cameraFromParam(props.camera, area);
    let camera = fromUrl ?? cameraFromParam(store.camera, area);
    if (!camera) {
      autoFit.current = true;
      camera = layout.bounds ? fitCamera(layout.bounds, fitArea(area)) : { x: 0, y: 0, z: 1 };
    } else if (!fromUrl && openId) {
      // Câmera lembrada de outra visita com um item aberto fora dela: o item vence.
      const rect = layout.rects[openId];
      if (rect && !rectsIntersect(rect, viewRect(camera, area))) camera = fitCamera(rect, fitArea(area));
    }
    paint(camera);
    setZoomPercent(Math.round(camera.z * 100));
    setReady(true);
  }, [area, layout, openId, paint, props.camera, ready, store]);

  useLayoutEffect(() => {
    if (ready && autoFit.current && layout.bounds) paint(fitCamera(layout.bounds, fitArea(area)));
  }, [area, layout.bounds, paint, ready]);

  // Câmera que mudou na URL sem ter saído daqui: voltar e avançar do navegador.
  useEffect(() => {
    if (!ready || !props.camera || props.camera === writtenCamera.current) return;
    writtenCamera.current = props.camera;
    const camera = cameraFromParam(props.camera, areaRef.current);
    if (camera) moveTo(camera);
  }, [moveTo, props.camera, ready]);

  useEffect(
    () => () => {
      window.clearTimeout(viewTimer.current);
      window.clearTimeout(settleTimer.current);
      stopAnimation();
    },
    [stopAnimation],
  );

  /* ----------------------------------------------------------- seleção */

  const [selection, setSelection] = useState<string[]>(() => (openId ? [openId] : []));
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const [entered, setEntered] = useState<string>();
  const enteredRef = useRef(entered);
  enteredRef.current = entered;
  const openRef = useRef(openId);
  openRef.current = openId;
  /** Quadro para onde a câmera vai quando ele passar a ser o aberto. */
  const pendingFocus = useRef<string | undefined>(undefined);
  /** O quadro em uso levou a outra tela: o quadro dela passa a ser o em uso. */
  const followEnter = useRef(false);

  const applySelection = useCallback((ids: string[]) => {
    selectionRef.current = ids;
    setSelection(ids);
  }, []);

  /** Seleciona, abrindo o primeiro: é ele que o painel mostra. */
  const select = useCallback(
    (ids: string[]) => {
      applySelection(ids);
      const first = ids[0];
      if (first === undefined) {
        if (openRef.current !== undefined) propsRef.current.onClose();
      } else if (!openRef.current || !ids.includes(openRef.current)) {
        propsRef.current.onOpen(first);
      }
    },
    [applySelection],
  );

  // O item aberto mudou por fora — lista, painel, voltar do navegador.
  useEffect(() => {
    if (openId === undefined) {
      if (selectionRef.current.length > 0) applySelection([]);
    } else if (!selectionRef.current.includes(openId)) {
      applySelection([openId]);
    }
    const follow = followEnter.current && openId !== undefined && pendingFocus.current === openId;
    followEnter.current = false;
    if (follow) setEntered(openId);
    else if (enteredRef.current !== undefined && enteredRef.current !== openId) setEntered(undefined);
    if (openId !== undefined && pendingFocus.current === openId) {
      pendingFocus.current = undefined;
      focusFrame(openId);
    }
  }, [applySelection, focusFrame, openId]);

  // O pedido que já existia quando este canvas montou era de outro momento.
  const handledFocus = useRef(focusRequest?.nonce);
  useEffect(() => {
    if (!focusRequest || !ready || handledFocus.current === focusRequest.nonce) return;
    handledFocus.current = focusRequest.nonce;
    autoFit.current = false;
    if (layoutRef.current.rects[focusRequest.id]) focusFrame(focusRequest.id);
    // Só o pedido novo move a câmera; o arranjo mudar depois não a traz de volta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce, ready]);

  const enter = useCallback(
    (id: string) => {
      select([id]);
      setEntered(id);
    },
    [select],
  );

  const leave = useCallback(() => {
    if (enteredRef.current === undefined) return;
    setEntered(undefined);
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  /** A caixa que um quadro mediu e o canvas passa a usar. */
  const applySize = useCallback(
    (id: string, box: FrameBox) => {
      const at = frameWidthRef.current;
      const previous = boxesRef.current[id];
      if (
        previous &&
        previous.at === at &&
        previous.x === box.x &&
        previous.y === box.y &&
        previous.width === box.width &&
        previous.height === box.height
      ) {
        return;
      }
      // Conteúdo que depende da altura da janela cresce a cada vez que o
      // quadro cresce para caber nele. Depois de algumas voltas, para.
      if (previous && previous.at === at && box.height > previous.height) {
        const now = performance.now();
        const guard = growth.current.get(id) ?? { count: 0, at: 0 };
        guard.count = now - guard.at < GROWTH_WINDOW ? guard.count + 1 : 1;
        guard.at = now;
        growth.current.set(id, guard);
        if (guard.count > GROWTH_LIMIT) return;
      }
      const next = { ...boxesRef.current, [id]: { ...box, at } };
      boxesRef.current = next;
      setBoxes(next);
      // Só o estado inicial é lembrado: é com ele que o arranjo é feito.
      if (id !== openRef.current) {
        store.sizes[sizeKey(at, id)] = { width: box.width, height: box.height };
        saveStore();
      }
    },
    [saveStore, store],
  );

  // Com o quadro em uso, ele tem a janela inteira e a medida fica guardada; ao
  // sair, ela passa a valer. Sem isto, abrir um acordeão dentro do quadro e
  // sair deixava o quadro na altura de antes, com o conteúdo cortado.
  const heldSizes = useRef(new Map<string, FrameBox>());
  const previousEntered = useRef<string | undefined>(undefined);
  useEffect(() => {
    const previous = previousEntered.current;
    previousEntered.current = entered;
    if (previous === undefined || previous === entered) return;
    const held = heldSizes.current.get(previous);
    heldSizes.current.delete(previous);
    if (held) applySize(previous, held);
  }, [applySize, entered]);

  /* ------------------------------------------------------- montagem */

  const [mounted, setMounted] = useState<string[]>([]);
  const mountedRef = useRef(mounted);
  const loading = useRef(new Map<string, number>());
  const [loadTick, setLoadTick] = useState(0);

  const loaded = useCallback((id: string) => {
    const timer = loading.current.get(id);
    if (timer === undefined) return;
    window.clearTimeout(timer);
    loading.current.delete(id);
    setLoadTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!ready || area.width === 0) return;
    const camera = cameraRef.current;
    const next = planMounts({
      rects: layout.rects,
      view: viewRect(camera, area),
      zoom: camera.z,
      mounted: mountedRef.current,
      keep: [openId, entered].filter((id): id is string => id !== undefined),
      unmeasured,
      budget: MOUNT_CONCURRENCY - loading.current.size,
    });
    const before = mountedRef.current;
    if (next.length === before.length && next.every((id, index) => id === before[index])) return;
    const previous = new Set(before);
    const kept = new Set(next);
    for (const id of next) {
      if (previous.has(id) || loading.current.has(id)) continue;
      loading.current.set(
        id,
        window.setTimeout(() => {
          // Não montou a tempo: sai da conta dos que carregam e da fila de
          // medida, para não segurar a vaga de quem ainda falta.
          setSilent((current) => new Set(current).add(id));
          loaded(id);
        }, LOAD_TIMEOUT),
      );
    }
    for (const id of before) {
      if (kept.has(id)) continue;
      window.clearTimeout(loading.current.get(id));
      loading.current.delete(id);
    }
    mountedRef.current = next;
    setMounted(next);
  }, [area, entered, layout.rects, loadTick, loaded, openId, ready, unmeasured, viewTick]);

  useEffect(() => {
    const timers = loading.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, []);

  /* ------------------------------------------- o que os quadros dizem */

  const handlers = useMemo<FrameHandlers>(
    () => ({
      navigate: (id, url, replace, frame) => {
        // Só o item aberto conduz a URL. Os outros mostram o estado inicial.
        if (id !== openRef.current) return;
        const current = propsRef.current;
        let walkthroughStep: number | undefined;
        if (current.kind !== "components") {
          const { path, search } = fromFrameUrl(url);
          let target: string | undefined;
          if (current.kind === "walkthroughs") {
            // No caminho, o quadro vai para o passo seguinte que é aquela tela.
            const item = parseWalkthroughItemId(id);
            const walkthrough = item && current.walkthroughs?.find((candidate) => candidate.id === item.walkthrough);
            const scenario = new URLSearchParams(search).get(PARAM.scenario) ?? undefined;
            walkthroughStep = item && walkthrough ? nextStepOf(current.registry, walkthrough, item.index, { path, scenario }) : undefined;
            target = item && walkthroughStep !== undefined ? walkthroughItemId(item.walkthrough, walkthroughStep) : undefined;
          } else {
            target = current.registry.screenForPath(path)?.id;
          }
          if (target && target !== id) {
            // A UI do produto levou a outra tela: a seleção e a câmera vão para
            // o quadro dela, e quem estava usando o quadro continua usando.
            pendingFocus.current = target;
            followEnter.current = enteredRef.current === id;
            // Este quadro volta a ser a tela dele. O endereço é devolvido já,
            // antes de o chrome criar a entrada nova no histórico: o navegador
            // guarda o endereço de cada quadro em cada entrada, e "voltar"
            // traria este quadro de novo na outra tela.
            const home = urlsRef.current.get(id);
            try {
              const inner = frame?.contentWindow;
              if (inner && home) inner.history.replaceState(inner.history.state, "", home);
            } catch {
              // Quadro em outra origem: fica como está.
            }
          }
        }
        current.onFrameNavigate(url, replace, walkthroughStep);
      },
      ready: (id) => {
        growth.current.delete(id);
        loaded(id);
      },
      size: (id, box) => {
        // Com o quadro em uso, ele tem a janela inteira: a medida fica para quando sair.
        if (id === enteredRef.current) heldSizes.current.set(id, box);
        else applySize(id, box);
      },
      zoom: (gesture, frame) => {
        const root = rootRef.current;
        if (!root || !frame) return;
        const camera = cameraRef.current;
        const rootRect = root.getBoundingClientRect();
        const frameRect = frame.getBoundingClientRect();
        takeCamera();
        paint(
          zoomAt(
            camera,
            {
              x: frameRect.left - rootRect.left + gesture.x * camera.z,
              y: frameRect.top - rootRect.top + gesture.y * camera.z,
            },
            wheelZoom(camera.z, gesture.deltaY),
          ),
        );
      },
      exit: () => leave(),
      shortcut: (key) => propsRef.current.onShortcut(key),
      highlight: (id, counts) => {
        // Cada quadro conta o dele, e só manda quando muda: guardado, o painel
        // tem a contagem de um quadro assim que ele passa a ser o aberto.
        highlightCounts.current.set(id, counts);
        if (id === openRef.current) propsRef.current.onHighlightCounts(counts);
      },
    }),
    [applySize, leave, loaded, paint, takeCamera],
  );
  const highlightCounts = useRef(new Map<string, HighlightCounts | undefined>());
  const { onHighlightCounts } = props;
  useEffect(() => {
    onHighlightCounts(openId === undefined ? undefined : highlightCounts.current.get(openId));
  }, [onHighlightCounts, openId]);

  /* ------------------------------------------------------------ gestos */

  const gesture = useRef<Gesture | undefined>(undefined);
  const [panning, setPanning] = useState(false);
  const [hand, setHand] = useState(false);
  const handRef = useRef(false);
  const [drag, setDrag] = useState<{ ids: string[]; dx: number; dy: number }>();
  const [marquee, setMarquee] = useState<Rect>();
  // O ponteiro manda mais eventos que quadros de tela: o arrasto e o laço
  // guardam o último e desenham uma vez por quadro de animação.
  const pendingDrag = useRef<{ ids: string[]; dx: number; dy: number } | undefined>(undefined);
  const pendingMarquee = useRef<Rect | undefined>(undefined);
  const drawRequest = useRef<number | undefined>(undefined);
  const drawGesture = useCallback(() => {
    drawRequest.current = undefined;
    setDrag(pendingDrag.current);
    setMarquee(pendingMarquee.current);
  }, []);
  /** O primeiro desenho de um gesto é já, para ele aparecer sem atraso; os outros esperam o quadro. */
  const scheduleDraw = (immediate: boolean) => {
    if (immediate) {
      if (drawRequest.current !== undefined) cancelAnimationFrame(drawRequest.current);
      drawGesture();
    } else if (drawRequest.current === undefined) {
      drawRequest.current = requestAnimationFrame(drawGesture);
    }
  };
  const clearGestureDrawing = () => {
    if (drawRequest.current !== undefined) cancelAnimationFrame(drawRequest.current);
    drawRequest.current = undefined;
    pendingDrag.current = undefined;
    pendingMarquee.current = undefined;
    setDrag(undefined);
    setMarquee(undefined);
  };
  useEffect(
    () => () => {
      if (drawRequest.current !== undefined) cancelAnimationFrame(drawRequest.current);
    },
    [],
  );
  const lastClick = useRef<{ id: string; at: number } | undefined>(undefined);

  const pointOf = (event: { clientX: number; clientY: number }): Point => {
    const rect = rootRef.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isBoardControl(event.target)) return;
    // Um gesto por vez: um segundo dedo ou a caneta não tomam o do primeiro.
    if (gesture.current) return;
    const root = rootRef.current;
    if (!root) return;
    const id = itemIdOf(event.target);
    // Dentro do quadro em uso o ponteiro é do produto; fora dele, sai.
    if (enteredRef.current !== undefined) {
      if (id === enteredRef.current) return;
      setEntered(undefined);
    }
    takeCamera();

    if (event.button === 1 || (event.button === 0 && handRef.current)) {
      event.preventDefault();
      capturePointer(root, event.pointerId);
      gesture.current = { type: "pan", pointer: event.pointerId, x: event.clientX, y: event.clientY };
      setPanning(true);
      return;
    }
    if (event.button !== 0) return;

    capturePointer(root, event.pointerId);
    const wasSelected = id !== undefined && selectionRef.current.includes(id);
    // Como numa ferramenta de design, o clique seleciona ao apertar, não ao soltar.
    if (id !== undefined && !event.shiftKey && !wasSelected) select([id]);
    gesture.current = {
      type: "press",
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      id,
      shift: event.shiftKey,
      wasSelected,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;

    if (current.type === "pan") {
      paint(panBy(cameraRef.current, current.x - event.clientX, current.y - event.clientY));
      current.x = event.clientX;
      current.y = event.clientY;
      return;
    }

    if (current.type === "press") {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < DRAG_THRESHOLD) return;
      const origin = pointOf({ clientX: current.x, clientY: current.y });
      if (current.id !== undefined) {
        let ids = selectionRef.current;
        if (!ids.includes(current.id)) {
          ids = current.shift ? [...ids, current.id] : [current.id];
          select(ids);
        }
        gesture.current = { type: "drag", pointer: current.pointer, origin: toWorld(cameraRef.current, origin), ids };
      } else {
        gesture.current = {
          type: "marquee",
          pointer: current.pointer,
          origin,
          base: current.shift ? selectionRef.current : [],
        };
      }
    }

    const active = gesture.current;
    if (active?.type === "drag") {
      const now = toWorld(cameraRef.current, pointOf(event));
      let dx = now.x - active.origin.x;
      let dy = now.y - active.origin.y;
      // Shift prende o movimento ao eixo em que ele é maior.
      if (event.shiftKey) {
        if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const first = pendingDrag.current === undefined;
      pendingDrag.current = { ids: active.ids, dx: Math.round(dx), dy: Math.round(dy) };
      scheduleDraw(first);
      return;
    }
    if (active?.type === "marquee") {
      const rect = rectFromPoints(active.origin, pointOf(event));
      const camera = cameraRef.current;
      const from = toWorld(camera, rect);
      const world: Rect = { x: from.x, y: from.y, width: rect.width / camera.z, height: rect.height / camera.z };
      const rects = layoutRef.current.rects;
      const hits = order.filter((id) => rects[id] && rectsIntersect(rects[id]!, world));
      const first = pendingMarquee.current === undefined;
      pendingMarquee.current = rect;
      scheduleDraw(first);
      const hitSet = new Set(hits);
      const next = [...active.base.filter((id) => !hitSet.has(id)), ...hits];
      const current = selectionRef.current;
      if (next.length !== current.length || next.some((id, index) => id !== current[index])) applySelection(next);
    }
  };

  const endGesture = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = undefined;
    releasePointer(rootRef.current, event.pointerId);

    if (current.type === "pan") {
      setPanning(false);
      return;
    }

    if (current.type === "drag") {
      const moved = pendingDrag.current;
      clearGestureDrawing();
      if (cancelled || !moved || (moved.dx === 0 && moved.dy === 0)) return;
      const rects = layoutRef.current.rects;
      const next = { ...positionsRef.current };
      for (const id of moved.ids) {
        const rect = rects[id];
        if (rect) next[id] = { x: rect.x + moved.dx, y: rect.y + moved.dy };
      }
      movePositions(next);
      return;
    }

    if (current.type === "marquee") {
      clearGestureDrawing();
      if (cancelled) {
        applySelection(openRef.current ? [openRef.current] : []);
        return;
      }
      // Só agora o laço vira item aberto: enquanto ele anda, a URL não muda.
      select(selectionRef.current);
      return;
    }

    if (cancelled) return;
    const { id } = current;
    if (id === undefined) {
      // Clique no vazio limpa a seleção.
      if (!current.shift) select([]);
      return;
    }
    if (current.shift) {
      const ids = selectionRef.current;
      select(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
      return;
    }
    // Clique num quadro de uma seleção de vários fica só com ele.
    if (current.wasSelected && selectionRef.current.length > 1) select([id]);
    const now = performance.now();
    if (lastClick.current?.id === id && now - lastClick.current.at < DOUBLE_CLICK) {
      lastClick.current = undefined;
      enter(id);
    } else {
      lastClick.current = { id, at: now };
    }
  };

  // Roda e pinça. Listener nativo: o React registra `wheel` como passivo, e
  // sem cancelar o evento o navegador rola a página ou dá zoom nela.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      // A lista de atalhos rola sozinha.
      if (event.target instanceof Element && event.target.closest(".ds-board__help")) return;
      event.preventDefault();
      takeCamera();
      const camera = cameraRef.current;
      if (event.ctrlKey || event.metaKey) {
        const rect = root.getBoundingClientRect();
        paint(
          zoomAt(
            camera,
            { x: event.clientX - rect.left, y: event.clientY - rect.top },
            wheelZoom(camera.z, event.deltaY, event.deltaMode),
          ),
        );
      } else {
        const delta = wheelPan(event);
        paint(panBy(camera, delta.x, delta.y));
      }
    };
    // Pinça num navegador que a entrega como gesto próprio, e não como roda.
    let gestureZoom = 1;
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      takeCamera();
      gestureZoom = cameraRef.current.z;
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      const pinch = event as Event & { scale?: number; clientX?: number; clientY?: number };
      const rect = root.getBoundingClientRect();
      paint(
        zoomAt(
          cameraRef.current,
          { x: (pinch.clientX ?? rect.left + rect.width / 2) - rect.left, y: (pinch.clientY ?? rect.top + rect.height / 2) - rect.top },
          gestureZoom * (pinch.scale ?? 1),
        ),
      );
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("gesturestart", onGestureStart);
    root.addEventListener("gesturechange", onGestureChange);
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("gesturestart", onGestureStart);
      root.removeEventListener("gesturechange", onGestureChange);
    };
  }, [paint, takeCamera]);

  /* ----------------------------------------------------------- teclado */

  const fitSelection = useCallback(() => {
    const rects = layoutRef.current.rects;
    const bounds = unionRects(selectionRef.current.flatMap((id) => (rects[id] ? [rects[id]!] : [])));
    if (!bounds) return;
    autoFit.current = false;
    moveTo(fitCamera(bounds, fitArea(areaRef.current)));
  }, [moveTo]);

  const step = useCallback(
    (direction: 1 | -1) => {
      const current = openRef.current ? order.indexOf(openRef.current) : -1;
      const next = order[(current + direction + order.length) % order.length];
      if (next === undefined) return;
      autoFit.current = false;
      pendingFocus.current = next;
      select([next]);
      if (next === openRef.current) focusFrame(next);
    },
    [focusFrame, order, select],
  );

  const nudge = useCallback(
    (dx: number, dy: number) => {
      const ids = selectionRef.current;
      if (ids.length === 0) return;
      const rects = layoutRef.current.rects;
      const next = { ...positionsRef.current };
      for (const id of ids) {
        const rect = rects[id];
        if (rect) next[id] = { x: rect.x + dx, y: rect.y + dy };
      }
      movePositions(next);
    },
    [movePositions],
  );

  const setHandMode = (on: boolean) => {
    handRef.current = on;
    setHand(on);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Só com o foco no canvas em si: um botão da barra dele fica com as teclas.
    if (event.target !== rootRef.current) return;
    const command = event.metaKey || event.ctrlKey;

    if (command && !event.altKey) {
      // Com o foco no canvas, o zoom do teclado é o dele, não o da página.
      if (event.key === "=" || event.key === "+") {
        event.preventDefault();
        zoomTo(zoomStop(cameraRef.current.z, 1));
      } else if (event.key === "-") {
        event.preventDefault();
        zoomTo(zoomStop(cameraRef.current.z, -1));
      } else if (event.key === "0") {
        event.preventDefault();
        zoomTo(1);
      } else if (event.key.toLowerCase() === "a" && !event.shiftKey) {
        event.preventDefault();
        select(openRef.current ? [openRef.current, ...order.filter((id) => id !== openRef.current)] : order);
      }
      return;
    }
    if (event.altKey) return;

    switch (event.key) {
      case " ":
        event.preventDefault();
        if (!event.repeat) setHandMode(true);
        return;
      case "Escape": {
        const active = gesture.current;
        if (active?.type === "drag" || active?.type === "marquee") {
          // Esc no meio do gesto desfaz o gesto: nada sai do lugar, e o laço
          // devolve a seleção de antes.
          gesture.current = undefined;
          releasePointer(rootRef.current, active.pointer);
          clearGestureDrawing();
          if (active.type === "marquee") applySelection(openRef.current ? [openRef.current] : []);
        } else if (selectionRef.current.length > 0) {
          event.preventDefault();
          select([]);
        }
        return;
      }
      case "Enter":
        if (selectionRef.current.length === 1) {
          event.preventDefault();
          enter(selectionRef.current[0]!);
        }
        return;
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown": {
        event.preventDefault();
        const amount = event.shiftKey ? NUDGE_LARGE : 1;
        nudge(
          event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0,
          event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0,
        );
        return;
      }
      case "n":
      case "N":
        event.preventDefault();
        step(event.shiftKey ? -1 : 1);
        return;
      default:
        return;
    }
  };

  const onKeyUp = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === " ") setHandMode(false);
  };

  // Zoom e enquadramento valem com o foco em qualquer lugar do chrome que não
  // seja um campo: quem acabou de clicar na lista não precisa voltar ao canvas.
  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable='true'], [contenteditable='']")) return;
      if (event.shiftKey && event.code === "Digit0") zoomTo(1);
      else if (event.shiftKey && event.code === "Digit1") {
        autoFit.current = false;
        fitAll();
      } else if (event.shiftKey && event.code === "Digit2") fitSelection();
      else if (event.key === "+" || (event.key === "=" && !event.shiftKey)) zoomTo(zoomStop(cameraRef.current.z, 1));
      else if (event.key === "-" && !event.shiftKey) zoomTo(zoomStop(cameraRef.current.z, -1));
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [fitAll, fitSelection, zoomTo]);

  /* ------------------------------------------------------------ desenho */

  const [help, setHelp] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  const closeHelp = useCallback((refocus: boolean) => {
    setHelp(false);
    if (refocus) helpButton.current?.focus();
  }, []);
  // A lista de gestos fecha com um clique fora dela, como um menu.
  useEffect(() => {
    if (!help) return;
    const onPointerDownOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".ds-board__bar")) return;
      closeHelp(false);
    };
    document.addEventListener("pointerdown", onPointerDownOutside, true);
    return () => document.removeEventListener("pointerdown", onPointerDownOutside, true);
  }, [closeHelp, help]);
  const mountedSet = useMemo(() => new Set(mounted), [mounted]);
  const selectedSet = useMemo(() => new Set(selection), [selection]);
  const dragging = drag ? new Set(drag.ids) : undefined;
  const enteredName = entered ? names.get(entered) : undefined;
  const status = enteredName
    ? b.entered(enteredName)
    : selection.length > 1
      ? b.selectedCount(selection.length)
      : "";
  // Posição lembrada de um item que não está mais no canvas não conta.
  const hasPositions = order.some((id) => positions[id] !== undefined);
  const anchors = new Map(layout.groups.map((group) => [group.key, group]));
  const frameKind = kind === "components" ? "component" : "screen";
  // As setas ligam os passos que têm quadro, na ordem do caminho.
  const arrows = useMemo(() => {
    const list: { key: string; arrow: Arrow; via: string | undefined; active: boolean }[] = [];
    if (kind !== "walkthroughs") return list;
    const openWalkthrough = openId ? parseWalkthroughItemId(openId)?.walkthrough : undefined;
    for (const group of groups) {
      for (let index = 1; index < group.items.length; index += 1) {
        const from = layout.rects[group.items[index - 1]!.id];
        const toId = group.items[index]!.id;
        const to = layout.rects[toId];
        const step = steps.get(toId);
        if (!from || !to || !step) continue;
        list.push({
          key: toId,
          arrow: walkthroughArrow(from, to),
          via: step.step.via,
          active: step.walkthrough === openWalkthrough,
        });
      }
    }
    return list;
  }, [groups, kind, layout.rects, openId, steps]);

  return (
    <div
      ref={rootRef}
      className="ds-board"
      role="application"
      aria-label={kind === "components" ? b.componentsRegion : kind === "walkthroughs" ? labels.walkthroughs.region : b.screensRegion}
      aria-activedescendant={openId !== undefined && order.includes(openId) ? itemDomId(domId, order.indexOf(openId)) : undefined}
      tabIndex={0}
      data-ready={ready ? "true" : undefined}
      data-hand={hand ? "true" : undefined}
      data-panning={panning ? "true" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => endGesture(event, false)}
      onPointerCancel={(event) => endGesture(event, true)}
      onLostPointerCapture={(event) => endGesture(event, true)}
      onMouseDown={(event) => {
        // Botão do meio: sem isto o navegador entra na rolagem automática.
        if (event.button === 1) event.preventDefault();
      }}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={(event) => {
        setHandMode(false);
        // O foco foi para fora do canvas — a lateral, o painel: o quadro deixa
        // de estar em uso. Para dentro do quadro, ou para fora da janela, fica.
        const next = event.relatedTarget;
        if (enteredRef.current !== undefined && next instanceof Node && !rootRef.current?.contains(next)) {
          setEntered(undefined);
        }
      }}
    >
      <div ref={worldRef} className="ds-board__world">
        {arrows.length > 0 && (
          <svg className="ds-board__arrows" aria-hidden="true" width="1" height="1">
            {arrows.map(({ key, arrow, active }) => (
              <g key={key} data-active={active ? "true" : undefined}>
                <path className="ds-board__arrow" d={arrow.d} />
                <path
                  className="ds-board__arrow-head"
                  d="M -9 -5 L 0 0 L -9 5"
                  style={{
                    transform: `translate(${arrow.end.x}px, ${arrow.end.y}px) rotate(${arrow.angle}deg) scale(var(--ds-board-ink))`,
                  }}
                />
              </g>
            ))}
          </svg>
        )}
        {groups.map((group) => {
          const anchor = anchors.get(group.key);
          if (!anchor || !group.title) return null;
          return (
            <div
              key={group.key}
              className="ds-board__title"
              style={{ left: anchor.x, top: anchor.y + BOARD_SPACING.title }}
            >
              <span className="ds-board__title-text">{group.title}</span>
              {group.tags.map((tag) => (
                <span key={tag} className="ds-tag">
                  {tag}
                </span>
              ))}
            </div>
          );
        })}
        {order.map((id, index) => {
          const rect = layout.rects[id];
          const url = urls.get(id);
          if (!rect || !url) return null;
          const name = names.get(id) ?? id;
          const isEntered = id === entered;
          // A medida da largura atual decide a largura do documento; a de outra
          // largura, enquanto o quadro não mede de novo, só a altura.
          const fresh = kind === "components" ? freshBox(id) : undefined;
          const box = kind === "components" ? (fresh ?? boxes[id]) : undefined;
          // O `<iframe>` de um componente é maior que o quadro: ele tem a
          // largura do viewport, e o quadro recorta a caixa do conteúdo. Em
          // uso, o quadro abre até a janela inteira, para um menu ou um
          // diálogo do componente ter onde aparecer.
          const innerWidth =
            kind !== "components" ? frameWidth : Math.min(MAX_FRAME, Math.max(frameWidth, fresh ? fresh.x + fresh.width : 0));
          const innerHeight =
            kind !== "components"
              ? frameHeight
              : isEntered
                ? Math.min(MAX_FRAME, Math.max(frameHeight, box ? box.y + box.height : 0))
                : Math.min(MAX_FRAME, Math.max(1, box ? box.y + box.height : 0));
          const open = isEntered && kind === "components";
          const moving = dragging?.has(id) && drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined;
          return (
            <div
              key={id}
              id={itemDomId(domId, index)}
              className="ds-board__item"
              role="group"
              aria-label={name}
              aria-current={selectedSet.has(id) ? "true" : undefined}
              data-ds-board-item={id}
              data-selected={selectedSet.has(id) ? "true" : undefined}
              data-entered={isEntered ? "true" : undefined}
              data-moving={moving ? "true" : undefined}
              style={{
                left: rect.x,
                top: rect.y,
                width: open ? innerWidth : rect.width,
                height: open ? innerHeight : rect.height,
                transform: moving,
              }}
            >
              <span className="ds-board__name" aria-hidden="true" style={{ ["--ds-board-w" as string]: String(rect.width) }}>
                {name}
              </span>
              <div className="ds-board__frame">
                {mountedSet.has(id) && (
                  <BoardFrame
                    id={id}
                    kind={frameKind}
                    url={url}
                    title={b.frameTitle(name)}
                    width={innerWidth}
                    height={innerHeight}
                    offsetX={open || !box ? 0 : box.x}
                    offsetY={open || !box ? 0 : box.y}
                    entered={isEntered}
                    interactive={isEntered && !resizing}
                    primary={id === openId}
                    openRef={frameRef}
                    handlers={handlers}
                  />
                )}
              </div>
            </div>
          );
        })}
        {/* Por cima dos quadros: em zoom baixo o rótulo é maior que o vão entre eles. */}
        {arrows.map(({ key, arrow, via, active }) =>
          via ? (
            <span
              key={`via:${key}`}
              className="ds-board__via"
              aria-hidden="true"
              data-active={active ? "true" : undefined}
              style={{ left: arrow.middle.x, top: arrow.middle.y }}
            >
              {via}
            </span>
          ) : null,
        )}
      </div>

      {marquee && (
        <div
          className="ds-board__marquee"
          style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }}
        />
      )}

      {order.length === 0 && (
        <p className="ds-board__empty ds-muted">
          {kind === "components"
            ? labels.sidebar.emptyComponents
            : kind === "walkthroughs"
              ? labels.walkthroughs.emptyCanvas
              : labels.sidebar.emptyScreens}
        </p>
      )}

      <output className="ds-board__status" aria-live="polite">
        {status}
      </output>

      <div
        className="ds-board__bar"
        onKeyDown={(event) => {
          if (event.key === "Escape" && help) {
            event.preventDefault();
            closeHelp(true);
          }
        }}
      >
        <div className="ds-group" role="group" aria-label={b.zoomGroup}>
          <button
            type="button"
            className="ds-btn ds-btn--icon"
            {...tip(b.zoomOut)}
            disabled={zoomPercent <= BOARD_ZOOM_MIN * 100}
            onClick={() => zoomTo(zoomStop(cameraRef.current.z, -1))}
          >
            <Icon name="minus" />
          </button>
          {/* O nome acessível começa pelo valor que está escrito no botão. */}
          <button
            type="button"
            className="ds-btn ds-btn--zoom"
            aria-label={b.zoomResetAt(zoomPercent)}
            {...{ [TIP_ATTRIBUTE]: b.zoomReset }}
            onClick={() => zoomTo(1)}
          >
            {labels.topbar.zoomValue(zoomPercent)}
          </button>
          <button
            type="button"
            className="ds-btn ds-btn--icon"
            {...tip(b.zoomIn)}
            disabled={zoomPercent >= BOARD_ZOOM_MAX * 100}
            onClick={() => zoomTo(zoomStop(cameraRef.current.z, 1))}
          >
            <Icon name="plus" />
          </button>
        </div>
        <div className="ds-group" role="group" aria-label={b.arrangeGroup}>
          <button
            type="button"
            className="ds-btn ds-btn--icon"
            {...tip(b.fitAll)}
            disabled={order.length === 0}
            onClick={() => {
              autoFit.current = false;
              fitAll();
            }}
          >
            <Icon name="fit-all" />
          </button>
          <button
            type="button"
            className="ds-btn ds-btn--icon"
            {...tip(b.fitSelection)}
            disabled={selection.length === 0}
            onClick={fitSelection}
          >
            <Icon name="fit-selection" />
          </button>
          <button
            type="button"
            className="ds-btn ds-btn--icon"
            {...tip(b.tidy)}
            disabled={!hasPositions}
            onClick={() => movePositions({})}
          >
            <Icon name="tidy" />
          </button>
        </div>
        <button
          ref={helpButton}
          type="button"
          className="ds-btn ds-btn--icon"
          aria-expanded={help}
          aria-controls={`${domId}-help`}
          {...tip(b.help)}
          onClick={() => setHelp((value) => !value)}
        >
          <Icon name="keyboard" />
        </button>
        {help && (
          <div id={`${domId}-help`} className="ds-board__help ds-scroll" role="dialog" aria-label={b.help}>
            <dl className="ds-board__gestures">
              {b.gestures.map((item) => (
                <div key={`${item.keys}:${item.action}`} className="ds-board__gesture">
                  <dt>{item.keys}</dt>
                  <dd>{item.action}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- quadro */

type BoardFrameProps = {
  id: string;
  kind: "component" | "screen";
  url: string;
  title: string;
  /** Tamanho da janela que o produto enxerga, em px. */
  width: number;
  height: number;
  /** Quanto do documento fica fora do quadro, à esquerda e em cima. */
  offsetX: number;
  offsetY: number;
  /** Alguém entrou neste quadro: o foco vai para ele. */
  entered: boolean;
  /** Recebe ponteiro, teclado e foco: em uso, e sem uma lateral sendo arrastada. */
  interactive: boolean;
  /** É o item aberto: o `<iframe>` dele é o que "Abrir em nova janela" lê. */
  primary: boolean;
  openRef: RefObject<HTMLIFrameElement | null>;
  handlers: FrameHandlers;
};

const BoardFrame = memo(function BoardFrame({
  id,
  kind,
  url,
  title,
  width,
  height,
  offsetX,
  offsetY,
  entered,
  interactive,
  primary,
  openRef,
  handlers,
}: BoardFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const src = useFrameSync(
    ref,
    url,
    {
      onNavigate: (next, replace) => handlers.navigate(id, next, replace, ref.current),
      onReady: () => handlers.ready(id),
      onSize: (box) => handlers.size(id, box),
      onZoom: (gesture) => handlers.zoom(gesture, ref.current),
      onExit: handlers.exit,
      onShortcut: handlers.shortcut,
      onHighlightCounts: (counts) => handlers.highlight(id, counts),
    },
    // A UI do produto levou este quadro a outra tela, e o item aberto passou a
    // ser o quadro dela: este volta ao endereço dele.
    primary,
  );

  // Fora de uso, o documento do quadro não recebe foco, teclado nem leitor de
  // tela: para o resto da página ele é uma imagem do produto.
  useLayoutEffect(() => {
    const frame = ref.current;
    if (frame) frame.inert = !interactive;
  }, [interactive]);
  // Só ao entrar: soltar uma lateral arrastada não toma o foco de volta.
  useLayoutEffect(() => {
    if (entered) ref.current?.focus({ preventScroll: true });
  }, [entered]);

  useEffect(() => {
    if (!primary) return;
    const frame = ref.current;
    openRef.current = frame;
    return () => {
      if (openRef.current === frame) openRef.current = null;
    };
  }, [openRef, primary]);

  return (
    <iframe
      ref={ref}
      {...{ [FRAME_ATTRIBUTE]: "", [BOARD_ATTRIBUTE]: kind }}
      className="ds-board__iframe"
      src={src}
      title={title}
      tabIndex={-1}
      scrolling={kind === "component" && !interactive ? "no" : undefined}
      style={{ width, height, left: -offsetX, top: -offsetY }}
    />
  );
});

function itemDomId(prefix: string, index: number): string {
  return `${prefix}-frame-${index}`;
}

/** O id do quadro em que o evento caiu, se caiu em algum. */
function itemIdOf(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element)) return undefined;
  return target.closest<HTMLElement>("[data-ds-board-item]")?.dataset.dsBoardItem;
}

/** Barra e lista de atalhos do canvas: clicar nelas não é gesto do canvas. */
function isBoardControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(".ds-board__bar") !== null;
}

/**
 * Prende o ponteiro ao canvas: o gesto continua mesmo passando por cima de uma
 * lateral ou saindo da janela. Um ponteiro que já foi solto faz o navegador
 * recusar; o gesto segue sem a captura.
 */
function capturePointer(root: HTMLElement, pointer: number): void {
  try {
    root.setPointerCapture?.(pointer);
  } catch {
    // Sem captura o gesto ainda funciona dentro do canvas.
  }
}

function releasePointer(root: HTMLElement | null, pointer: number): void {
  try {
    if (root?.hasPointerCapture?.(pointer)) root.releasePointerCapture(pointer);
  } catch {
    // O ponteiro já tinha sido solto.
  }
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
