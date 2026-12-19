/**
 * `<DesignSpace />` — o único componente que o produto monta.
 *
 * Tudo que o produto entrega é uma `ProductDefinition`. O motor cuida de
 * navegação, deep link, controles, contexto e verificação; o produto cuida de
 * aparência, domínio e dados. Essa é a fronteira inteira (§8).
 *
 * O mesmo componente tem dois papéis, decididos pelo documento em que monta:
 *
 * - **Chrome** — o documento de cima: navegação, controles e painel, com a UI do
 *   produto num `<iframe>` da mesma origem e do mesmo bundle.
 * - **Quadro** — o documento do `<iframe>` (`ds-frame=1`): só a UI do produto.
 *
 * O centro do chrome tem duas visões: um item por vez (`Canvas.tsx`, o padrão)
 * e o canvas (`Board.tsx`, `canvas=components|screens|flows`), com todos os
 * itens de uma vez. O item aberto, a lista e o painel são os mesmos nas duas.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardKind, ControlsState, FlowDefinition, PanelTab, ProductDefinition } from "../types/index.js";
import { componentControlsOf, createRegistry, type Registry } from "../registry/index.js";
import {
  boardLocation,
  componentLocation,
  flowStepLocation,
  screenLocation,
  useDesignSpaceState,
} from "../controls/state.js";
import { getDeployContext } from "../deploy/index.js";
import { CONTROL_PARAM_PREFIX, PARAM, readControlParams } from "../controls/params.js";
import type { ValidationIssue } from "../registry/validate.js";
import {
  fromFrameUrl,
  isFrameMode,
  mergeChromeParams,
  standaloneFrameUrl,
  type FrameShortcut,
  type HighlightCounts,
} from "../frame/index.js";
import { Topbar } from "./Topbar.js";
import { Sidebar } from "./Sidebar.js";
import { Panel } from "./Panel.js";
import { Canvas } from "./Canvas.js";
import { Board } from "./Board.js";
import { FrameView } from "./FrameView.js";
import { LabelsContext, resolveLabels, useLabels } from "./labels.js";
import { tip, useTips } from "./Tip.js";
import { LEFT, RIGHT, TOPBAR_MIN, fitSides, useWindowWidth } from "./layout.js";
import {
  STORAGE_KEYS,
  storedTheme,
  useStoredWidth,
  useSystemTheme,
  readStored,
  writeStored,
} from "./storage.js";
import {
  DRAFT_PREFIX,
  flowDraftsKey,
  flowItemId,
  newDraftId,
  openStepOf,
  parseFlowDrafts,
  parseFlowItemId,
  sameStep,
  serializeFlowDrafts,
  stepFromLocation,
} from "../flows/index.js";
import "./shell.css";

export type DesignSpaceProps = {
  product: ProductDefinition;
};

export function DesignSpace({ product }: DesignSpaceProps) {
  const registry = useMemo(() => createRegistry(product), [product]);
  const labels = useMemo(() => resolveLabels(product.theme?.labels), [product.theme?.labels]);
  // Decidido uma vez: o papel do documento não muda enquanto ele existe.
  const [frame] = useState(() => isFrameMode());

  return (
    <LabelsContext.Provider value={labels}>
      {frame ? (
        <FrameView product={product} registry={registry} />
      ) : (
        <Chrome product={product} registry={registry} />
      )}
    </LabelsContext.Provider>
  );
}

function Chrome({ product, registry }: { product: ProductDefinition; registry: Registry }) {
  const labels = useLabels();
  const deploy = useMemo(() => getDeployContext(product.deploy), [product.deploy]);
  const { location, controls, viewport, setControls, openScenario, openComponent, openScreen, go } =
    useDesignSpaceState(registry);
  const locationRef = useRef(location);
  locationRef.current = location;
  const frameRef = useRef<HTMLIFrameElement>(null);

  const system = useSystemTheme();
  const [remembered, setRemembered] = useState(() => storedTheme());
  const theme = controls.chromeTheme ?? remembered ?? system;

  const [leftWidth, setLeftWidth] = useStoredWidth(
    STORAGE_KEYS.leftWidth,
    LEFT.initial,
    LEFT.min,
    LEFT.max,
  );
  const [rightWidth, setRightWidth] = useStoredWidth(
    STORAGE_KEYS.rightWidth,
    RIGHT.initial,
    RIGHT.min,
    RIGHT.max,
  );
  const [resizing, setResizing] = useState(false);

  // Janela estreita: as laterais encolhem e, sem caber, saem do fluxo e abrem
  // por cima do centro, uma por vez (ver `layout.ts`).
  const windowWidth = useWindowWidth();
  const sides = fitSides(windowWidth, leftWidth, rightWidth);
  const [openSide, setOpenSide] = useState<"left" | "right">();
  const leftOpen = sides.floatLeft && openSide === "left";
  const rightOpen = sides.floatRight && openSide === "right";
  const navToggleRef = useRef<HTMLButtonElement>(null);
  const panelToggleRef = useRef<HTMLButtonElement>(null);
  const openSideRef = useRef(openSide);
  openSideRef.current = openSide;
  const closeSide = useCallback(() => {
    const side = openSideRef.current;
    if (!side) return;
    // O foco que estava dentro da lateral volta para o botão que a abriu.
    const inside = document.activeElement?.closest(".ds-sidebar, .ds-panel");
    setOpenSide(undefined);
    if (inside) (side === "left" ? navToggleRef : panelToggleRef).current?.focus();
  }, []);
  const anySideOpen = leftOpen || rightOpen;
  // A lateral que voltou a caber não fica marcada como aberta para a próxima vez.
  const stale = (openSide === "left" && !sides.floatLeft) || (openSide === "right" && !sides.floatRight);
  useEffect(() => {
    if (stale) setOpenSide(undefined);
  }, [stale]);
  useEffect(() => {
    if (!anySideOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Esc que limpou uma busca já foi usado.
      if (event.key === "Escape" && !event.defaultPrevented) closeSide();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [anySideOpen, closeSide]);

  const handoff = controls.handoff;
  /** O que o canvas mostra; `undefined` na visão de um item. */
  const board = controls.canvas;
  const component = registry.component(controls.component);
  const scenario = registry.scenario(controls.scenario);
  // No canvas, a raiz sem cenário é "nada aberto": não abre a tela que por acaso
  // mora nela. No de componentes, só um componente pode estar aberto.
  const rootWithNothing =
    board !== undefined && location.path === "/" && !new URLSearchParams(location.search).has(PARAM.scenario);
  const screen = component || board === "components" || rootWithNothing
    ? undefined
    : registry
        .screensFor({ handoff })
        .find((item) => item.id === registry.screenForPath(location.path)?.id);
  const variation =
    screen && scenario && screen.variations.some((item) => item.id === scenario.id)
      ? scenario
      : undefined;
  /* --------------------------------------------- fluxos desenhados */

  const [drafts, setDrafts] = useFlowDrafts(product.id);
  const declaredFlows = product.flows;
  const flows = useMemo(() => [...(declaredFlows ?? []), ...drafts], [declaredFlows, drafts]);
  const activeFlow = flows.find((flow) => flow.id === controls.flow);
  const activeStep =
    activeFlow && screen
      ? openStepOf(
          registry,
          activeFlow,
          { path: location.path, scenario: controls.scenario },
          controls.flowStep === undefined ? undefined : controls.flowStep - 1,
        )
      : undefined;
  /** O rascunho aberto no editor da aba Fluxos. */
  const [editing, setEditing] = useState<string>();
  /** Se o editor grava: cada tela aberta vira um passo do rascunho. */
  const [recordingOn, setRecordingOn] = useState(false);
  const editingAlive = editing !== undefined && drafts.some((flow) => flow.id === editing);
  useEffect(() => {
    if (editing !== undefined && !editingAlive) setEditing(undefined);
  }, [editing, editingAlive]);
  const recording = editingAlive && recordingOn ? editing : undefined;
  /**
   * No canvas a aba da lateral é a do canvas. Com um rascunho no editor, a aba
   * Fluxos fica presa nele enquanto o centro mostra as telas por onde se grava;
   * escolher outra aba a solta, e "Ver o fluxo" prende de novo.
   */
  const [flowsPinned, setFlowsPinned] = useState(false);
  // No canvas de fluxos, abrir um passo é rever o fluxo, não andar por ele.
  const recordable = recording !== undefined && board !== "flows" && !rootWithNothing;
  useEffect(() => {
    if (!recordable || !recording) return;
    const step = stepFromLocation(registry, {
      path: location.path,
      scenario: controls.scenario,
      component: controls.component,
      controls: readControlParams(location.search),
    });
    if (!step) return;
    setDrafts((current) =>
      current.map((flow) => {
        if (flow.id !== recording) return flow;
        const last = flow.steps[flow.steps.length - 1];
        return last && sameStep(last, step) ? flow : { ...flow, steps: [...flow.steps, step] };
      }),
    );
  }, [controls.component, controls.scenario, location.path, location.search, recordable, recording, registry, setDrafts]);

  const componentFixture = useMemo(
    () => registry.resolveComponentFixture(component?.id, component ? controls.fixture : undefined),
    [component, controls.fixture, registry],
  );

  // Controle pedido na URL com valor que a tela — ou o componente aberto — não
  // tem: cai no padrão e vira aviso no diagnóstico, junto dos problemas do
  // contrato. Quem não declara controles não ganha aviso: os `c.*` não são dele.
  const issues = useMemo(() => {
    const requested = readControlParams(location.search);
    const invalid = component
      ? componentControlsOf(component).length > 0
        ? registry.resolveComponentControls(component.id, requested).invalid
        : []
      : screen && screen.controls.length > 0
        ? registry.resolveControls(screen, { scenario: variation, requested }).invalid
        : [];
    if (invalid.length === 0) return registry.issues;
    const unknown = component
      ? labels.diagnostics.unknownComponentControl
      : labels.diagnostics.unknownControl;
    const fromUrl: ValidationIssue[] = invalid.map((item) => ({
      level: "warning",
      where: `url:${CONTROL_PARAM_PREFIX}${item.id}`,
      message:
        item.reason === "invalid-value"
          ? labels.diagnostics.invalidControl(item.id, item.value, item.fallback ?? "")
          : unknown(item.id, item.value),
    }));
    return [...fromUrl, ...registry.issues];
  }, [component, labels, location.search, registry, screen, variation]);

  const firstScreen = registry.screensFor({ handoff })[0];
  const firstComponent = registry.componentsFor(handoff)[0];
  const isEmpty = !firstScreen && !firstComponent;

  // Sem Home: a raiz abre o primeiro item. Só quando o endereço não pediu nada —
  // um link para um item fora do handoff precisa mostrar o bloqueio, não sumir.
  const requestedSomething = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.has(PARAM.scenario) || params.has(PARAM.component);
  }, [location.search]);
  // No canvas, nada aberto é um estado válido: é o canvas com nada selecionado.
  const redirectPending =
    !board &&
    location.path === "/" &&
    !requestedSomething &&
    !registry.screenForPath("/") &&
    !isEmpty;

  useEffect(() => {
    if (!redirectPending) return;
    if (firstScreen) openScreen(firstScreen.id, { replace: true });
    else if (firstComponent) openComponent(firstComponent.id, { replace: true });
  }, [firstComponent, firstScreen, openComponent, openScreen, redirectPending]);

  const toggleChrome = useCallback(
    () => setControls({ chrome: !controls.chrome }),
    [controls.chrome, setControls],
  );
  // O que o destaque achou no quadro. Desligado, a contagem anterior não vale
  // para a próxima vez: o quadro manda outra depois de medir.
  const [highlightCounts, setHighlightCounts] = useState<HighlightCounts>();
  const highlightOn = Boolean(controls.highlight);
  useEffect(() => {
    if (!highlightOn) setHighlightCounts(undefined);
  }, [highlightOn]);

  const onShortcut = useCallback(
    (key: FrameShortcut) => {
      if (key === "C") {
        toggleChrome();
        return;
      }
      // Busca (K) e filtro (F) vindos do quadro: repete o atalho no documento do
      // chrome, onde a lateral e o painel escutam.
      window.dispatchEvent(new KeyboardEvent("keydown", { key: key.toLowerCase(), metaKey: true }));
    },
    [toggleChrome],
  );

  // Atalhos que não competem com os do navegador. Busca (Cmd/Ctrl+K) vive na
  // navegação; com o foco no quadro, o próprio quadro repassa Shift+C.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "C") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable='true'], [contenteditable='']")) return;
      event.preventDefault();
      onShortcut(event.key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onShortcut]);

  const onFrameNavigate = useCallback(
    (url: string, replace: boolean, flowStep?: number) => {
      const { path, search } = fromFrameUrl(url);
      let merged = mergeChromeParams(search, locationRef.current.search);
      // No canvas, o quadro pode levar de um componente a uma tela: o canvas
      // passa a ser o do que ficou aberto, e a câmera do outro não vale nele.
      const params = new URLSearchParams(merged);
      const canvas = params.get(PARAM.canvas);
      const kind = params.has(PARAM.component) ? "components" : "screens";
      // O canvas de fluxos mostra telas: continua nele.
      if (canvas && canvas !== kind && !(canvas === "flows" && kind === "screens")) {
        params.set(PARAM.canvas, kind);
        params.delete(PARAM.camera);
        merged = `?${params.toString()}`;
      }
      if (params.get(PARAM.canvas) === "flows" && params.has(PARAM.flow)) {
        // O canvas sabe para qual passo do fluxo o quadro foi: a mesma tela
        // pode ser mais de um passo. Fora do fluxo, o passo de antes não vale.
        if (flowStep === undefined) params.delete(PARAM.flowStep);
        else params.set(PARAM.flowStep, String(flowStep + 1));
        merged = `?${params.toString()}`;
      }
      go(path, merged, { replace });
    },
    [go],
  );

  // O quadro sozinho, numa janela própria: ferramenta de captura (como a que
  // leva HTML para o Figma) lê só o documento de cima e não entra no iframe.
  // Vale o endereço que o quadro mostra: quando o produto navega dentro dele, é
  // o quadro que tem a verdade, e o pai só a adota por mensagem.
  const openFrame = () => {
    let shown: string | undefined;
    try {
      shown = frameRef.current?.contentWindow?.location.href;
    } catch {
      // Quadro em outra origem: fica com o estado do pai.
    }
    const url = standaloneFrameUrl(shown, window.location.origin, locationRef.current);
    window.open(url, "_blank", "noopener");
  };

  // Canvas: a câmera vai até o quadro quando o item é aberto pela lista ou pelo
  // painel. Aberto por um clique no próprio quadro, ela fica onde está.
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number }>();
  const requestFocus = (id: string) =>
    setFocusRequest((current) => ({ id, nonce: (current?.nonce ?? 0) + 1 }));
  const openId =
    board === "components"
      ? component?.id
      : board === "screens"
        ? screen?.id
        : board === "flows" && activeFlow && activeStep !== undefined
          ? flowItemId(activeFlow.id, activeStep)
          : undefined;

  const openFlowStep = (flowId: string, index: number, options?: { replace?: boolean; focus?: boolean }) => {
    const step = flows.find((flow) => flow.id === flowId)?.steps[index];
    const target = step && flowStepLocation(registry, controls, flowId, index, step);
    if (!target) return;
    go(target.path, target.search, { replace: options?.replace });
    if (options?.focus !== false) requestFocus(flowItemId(flowId, index));
  };

  // Gravar é andar pelas telas: do canvas de fluxos, vai para o de telas.
  const toScreensCanvas = () => {
    if (board === "flows") {
      setControls({ canvas: "screens", camera: undefined, flow: undefined, flowStep: undefined }, { push: true });
    }
  };
  /** Um rascunho novo, aberto no editor e gravando: a tela aberta é o passo 1. */
  const newFlow = () => {
    const ids = flows.map((flow) => flow.id);
    const titles = new Set(flows.map((flow) => flow.title));
    let count = drafts.length + 1;
    while (titles.has(labels.flows.untitled(count))) count += 1;
    const id = newDraftId(ids);
    setDrafts((current) => [...current, { id, title: labels.flows.untitled(count), steps: [] }]);
    setEditing(id);
    setRecordingOn(true);
    setFlowsPinned(true);
    toScreensCanvas();
  };
  /** Abrir um rascunho no editor não grava: quem quer gravar liga. */
  const editFlow = (id: string) => {
    setEditing(id);
    setRecordingOn(false);
    setFlowsPinned(true);
  };
  /** Sair do editor. Rascunho sem passo nenhum não tem o que guardar. */
  const finishFlow = () => {
    const flow = drafts.find((item) => item.id === editing);
    if (flow && flow.steps.length === 0) removeDraft(flow.id);
    setEditing(undefined);
    setRecordingOn(false);
    setFlowsPinned(false);
    // No canvas, concluir mostra o fluxo desenhado: o canvas de fluxos, com a
    // câmera no primeiro passo dele.
    if (!board) return;
    const first = flow?.steps[0];
    const target =
      flow && first
        ? flowStepLocation(registry, { ...controls, canvas: "flows", camera: undefined }, flow.id, 0, first)
        : undefined;
    if (flow && target) {
      go(target.path, target.search);
      requestFocus(flowItemId(flow.id, 0));
    } else if (board !== "flows") {
      showBoard("flows");
    }
  };
  const recordFlow = (on: boolean) => {
    setRecordingOn(on);
    if (on) toScreensCanvas();
  };
  const changeDraft = (next: FlowDefinition) =>
    setDrafts((current) => current.map((flow) => (flow.id === next.id ? next : flow)));
  const removeDraft = (id: string) => setDrafts((current) => current.filter((flow) => flow.id !== id));
  const restoreDraft = (flow: FlowDefinition) =>
    setDrafts((current) => (current.some((item) => item.id === flow.id) ? current : [...current, flow]));
  /** A cópia de um fluxo — declarado ou rascunho — abre no editor. */
  const duplicateFlow = (id: string) => {
    const source = flows.find((flow) => flow.id === id);
    if (!source) return;
    const copy = {
      ...source,
      id: newDraftId(flows.map((flow) => flow.id)),
      title: labels.flows.copyOf(source.title),
      steps: source.steps.map((step) => ({ ...step })),
    };
    setDrafts((current) => [...current, copy]);
    editFlow(copy.id);
  };

  // Trocar de visão entra no histórico; mudar a seleção dentro do canvas, não.
  const setCanvas = (active: boolean) => {
    if (active) {
      if (board) return;
      setControls({ canvas: component || !firstScreen ? "components" : "screens" }, { push: true });
      return;
    }
    if (!board) return;
    if (openId !== undefined) {
      setControls({ canvas: undefined, camera: undefined }, { push: true });
      return;
    }
    const leaving = { ...controls, canvas: undefined, camera: undefined };
    // Sem nada aberto, a visão de um item abre o primeiro do que o canvas mostrava.
    const target =
      board === "components"
        ? firstComponent && componentLocation(registry, leaving, firstComponent.id)
        : firstScreen && screenLocation(registry, leaving, firstScreen.id);
    if (target) go(target.path, target.search);
    else setControls({ canvas: undefined, camera: undefined }, { push: true });
  };

  const showBoard = (kind: BoardKind) => {
    if (kind === board) return;
    const target = boardLocation(registry, controls, kind);
    go(target.path, target.search);
  };

  const closeItem = useCallback(() => {
    if (!board) return;
    const target = boardLocation(registry, controls, board);
    const current = locationRef.current;
    if (target.path !== current.path || target.search !== current.search) {
      go(target.path, target.search, { replace: true });
    }
  }, [board, controls, go, registry]);

  const setCamera = useCallback((camera: string) => setControls({ camera }), [setControls]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    writeStored(STORAGE_KEYS.appearance, next);
    setRemembered(next);
    setControls({ chromeTheme: next });
  };

  const change = (patch: Partial<ControlsState>) => setControls(patch);
  const linkUrl = `${deploy.origin}${location.path}${location.search}`;
  const panelTab: PanelTab = controls.panelTab ?? "variations";
  const zoom = controls.zoom ?? 100;
  const [effectiveZoom, setEffectiveZoom] = useState(zoom);
  const tips = useTips();

  return (
    <div
      className="ds-root"
      data-appearance={theme}
      data-chrome={controls.chrome ? "visible" : "hidden"}
      data-resizing={resizing ? "true" : undefined}
      data-viewport={viewport.id}
      data-narrow={windowWidth < TOPBAR_MIN ? "true" : undefined}
      {...tips.handlers}
    >
      {controls.chrome && (
        <Topbar
          productName={product.name}
          deploy={deploy}
          viewportId={controls.viewport}
          viewport={viewport}
          zoom={effectiveZoom}
          rotated={Boolean(controls.rotated)}
          highlight={Boolean(controls.highlight)}
          highlightCounts={controls.highlight ? highlightCounts : undefined}
          theme={theme}
          issues={issues}
          linkUrl={linkUrl}
          onViewport={(id) => change({ viewport: id })}
          onRotate={() => change({ rotated: !controls.rotated })}
          onHighlight={() => change({ highlight: !controls.highlight })}
          onZoom={(next) => change({ zoom: next })}
          onCleanReview={toggleChrome}
          onOpenFrame={openFrame}
          onToggleTheme={toggleTheme}
          canvas={isEmpty ? undefined : { active: Boolean(board), onChange: setCanvas }}
          openFrameDisabled={Boolean(board) && openId === undefined}
          navToggle={
            sides.floatLeft
              ? {
                  open: leftOpen,
                  label: labels.sidebar.region,
                  buttonRef: navToggleRef,
                  onToggle: () => (leftOpen ? closeSide() : setOpenSide("left")),
                }
              : undefined
          }
          panelToggle={
            sides.floatRight
              ? {
                  open: rightOpen,
                  label: labels.panel.region,
                  buttonRef: panelToggleRef,
                  onToggle: () => (rightOpen ? closeSide() : setOpenSide("right")),
                }
              : undefined
          }
        />
      )}

      <div className="ds-body">
        {controls.chrome && (
          <Sidebar
            registry={registry}
            handoff={handoff}
            activeScreen={screen?.id}
            activeComponent={component?.id}
            tab={board && editingAlive && flowsPinned ? "flows" : board}
            onTab={(kind) => {
              if (editingAlive) {
                setFlowsPinned(kind === "flows");
                if (kind === "flows") return;
              }
              showBoard(kind);
            }}
            onOpenScreen={(id) => {
              openScreen(id);
              requestFocus(id);
              // Aberta por cima do centro, a navegação sai depois da escolha.
              if (leftOpen) closeSide();
            }}
            onOpenComponent={(id) => {
              openComponent(id);
              requestFocus(id);
              if (leftOpen) closeSide();
            }}
            flows={{
              flows,
              activeFlow: activeFlow?.id,
              activeStep,
              editing: editingAlive ? editing : undefined,
              // No canvas de fluxos nada grava: abrir um passo é rever o fluxo.
              recording: recording !== undefined && board !== "flows",
              onNew: newFlow,
              onEdit: editFlow,
              onFinish: finishFlow,
              onRecord: recordFlow,
              onOpenStep: (flowId, index) => {
                openFlowStep(flowId, index);
                if (leftOpen) closeSide();
              },
              onChange: changeDraft,
              onRemove: removeDraft,
              onRestore: restoreDraft,
              onDuplicate: duplicateFlow,
            }}
            floating={sides.floatLeft}
            open={leftOpen}
            onReveal={sides.floatLeft ? () => setOpenSide("left") : undefined}
            width={sides.left}
            onResize={setLeftWidth}
            onResizeStart={() => setResizing(true)}
            onResizeEnd={() => setResizing(false)}
          />
        )}

        <main className="ds-main">
          {isEmpty ? (
            <div className="ds-chrome-empty">
              <h1 className="ds-chrome-empty__title">{labels.shell.empty}</h1>
              <p className="ds-muted">{labels.shell.emptyHint}</p>
            </div>
          ) : redirectPending ? null : board ? (
            <Board
              key={`${product.id}:${board}`}
              kind={board}
              productId={product.id}
              registry={registry}
              location={location}
              controls={controls}
              viewport={viewport}
              openId={openId}
              camera={controls.camera}
              focusRequest={focusRequest}
              resizing={resizing}
              flows={board === "flows" ? flows : undefined}
              onOpen={(id) => {
                if (board === "flows") {
                  const item = parseFlowItemId(id);
                  if (item) openFlowStep(item.flow, item.index, { replace: true, focus: false });
                } else {
                  (board === "components" ? openComponent : openScreen)(id, { replace: true });
                }
              }}
              onClose={closeItem}
              onCamera={setCamera}
              onFrameNavigate={onFrameNavigate}
              onShortcut={onShortcut}
              onHighlightCounts={setHighlightCounts}
              frameRef={frameRef}
            />
          ) : (
            <Canvas
              location={location}
              viewport={viewport}
              zoom={zoom}
              onEffectiveZoom={setEffectiveZoom}
              title={labels.shell.frameTitle(product.name)}
              resizing={resizing}
              onFrameNavigate={onFrameNavigate}
              onShortcut={onShortcut}
              onHighlightCounts={setHighlightCounts}
              frameRef={frameRef}
            />
          )}
          {/* O véu cobre só o centro: a lateral que continua no fluxo segue em uso. */}
          {anySideOpen && <div className="ds-scrim" aria-hidden="true" onClick={closeSide} />}
        </main>

        {controls.chrome && (
          <Panel
            registry={registry}
            controls={controls}
            screen={screen}
            variation={variation}
            component={component}
            componentFixture={componentFixture}
            tab={panelTab}
            onTab={(tab) => change({ panelTab: tab })}
            onOpenScenario={openScenario}
            onOpenComponent={(id) => {
              openComponent(id);
              requestFocus(id);
            }}
            onOpenScreen={(id) => {
              openScreen(id);
              requestFocus(id);
            }}
            onChange={change}
            floating={sides.floatRight}
            open={rightOpen}
            onReveal={sides.floatRight ? () => setOpenSide("right") : undefined}
            width={sides.right}
            onResize={setRightWidth}
            onResizeStart={() => setResizing(true)}
            onResizeEnd={() => setResizing(false)}
          />
        )}
      </div>

      {/* Sem chrome não há como voltar a não ser editando a URL, o que trava
          quem recebeu o link em revisão limpa. O botão é discreto e fica quase
          invisível até receber hover ou foco, então não pesa em captura. */}
      {!controls.chrome && (
        <button
          type="button"
          className="ds-restore"
          {...tip(labels.shell.restoreChrome)}
          onClick={toggleChrome}
        >
          <span className="ds-restore__dot" aria-hidden="true" />
        </button>
      )}
      {tips.element}
    </div>
  );
}

/**
 * Os rascunhos de fluxo deste produto, no `localStorage`: cada mudança é
 * gravada na hora. Só ids de rascunho entram (`DRAFT_PREFIX`).
 */
function useFlowDrafts(
  productId: string,
): [FlowDefinition[], (update: (current: FlowDefinition[]) => FlowDefinition[]) => void] {
  const key = flowDraftsKey(productId);
  const [drafts, setDrafts] = useState(() => parseFlowDrafts(readStored(key)));
  const update = useCallback(
    (change: (current: FlowDefinition[]) => FlowDefinition[]) =>
      setDrafts((current) => {
        const next = change(current).filter((flow) => flow.id.startsWith(DRAFT_PREFIX));
        writeStored(key, serializeFlowDrafts(next));
        return next;
      }),
    [key],
  );
  return [drafts, update];
}
