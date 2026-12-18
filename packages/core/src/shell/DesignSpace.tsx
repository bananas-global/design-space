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
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ControlsState, PanelTab, ProductDefinition } from "../types/index.js";
import { componentControlsOf, createRegistry, type Registry } from "../registry/index.js";
import { useDesignSpaceState } from "../controls/state.js";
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
import { FrameView } from "./FrameView.js";
import { LabelsContext, resolveLabels, useLabels } from "./labels.js";
import { tip, useTips } from "./Tip.js";
import { LEFT, RIGHT, TOPBAR_MIN, fitSides, useWindowWidth } from "./layout.js";
import {
  STORAGE_KEYS,
  storedTheme,
  useStoredWidth,
  useSystemTheme,
  writeStored,
} from "./storage.js";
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
  const component = registry.component(controls.component);
  const scenario = registry.scenario(controls.scenario);
  const screen = component
    ? undefined
    : registry
        .screensFor({ handoff })
        .find((item) => item.id === registry.screenForPath(location.path)?.id);
  const variation =
    screen && scenario && screen.variations.some((item) => item.id === scenario.id)
      ? scenario
      : undefined;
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
  const redirectPending =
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
    (url: string, replace: boolean) => {
      const { path, search } = fromFrameUrl(url);
      go(path, mergeChromeParams(search, locationRef.current.search), { replace });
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
            onOpenScreen={(id) => {
              openScreen(id);
              // Aberta por cima do centro, a navegação sai depois da escolha.
              if (leftOpen) closeSide();
            }}
            onOpenComponent={(id) => {
              openComponent(id);
              if (leftOpen) closeSide();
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
          ) : redirectPending ? null : (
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
            onOpenComponent={(id) => openComponent(id)}
            onOpenScreen={(id) => openScreen(id)}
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
