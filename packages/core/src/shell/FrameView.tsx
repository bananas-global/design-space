/**
 * Modo quadro: o documento dentro do `<iframe>` do chrome.
 *
 * Renderiza **só** a UI do produto — o wrapper do produto mais a tela da rota
 * ou o preview do componente. Nenhum elemento do chrome, nenhuma classe `ds-`
 * fora do estado vazio e da camada do destaque de componentes (que fica fora da
 * árvore do produto, no `body`), e nenhuma regra do chrome alcança este
 * documento.
 *
 * Os dados, a persona e a rede saem da URL do próprio quadro, que o pai mantém
 * em sincronia por mensagem.
 *
 * No canvas, cada quadro é um documento destes. Dois comportamentos só existem
 * lá: o quadro de um componente toma a largura do conteúdo e avisa o tamanho
 * dele ao pai, e todo quadro entrega ao canvas a pinça e o Esc que acontecem
 * dentro dele.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { wheelDeltaPx } from "../board/camera.js";
import type { ProductDefinition, ScenarioContext } from "../types/index.js";
import { componentControlsOf, controlDefault, type Registry } from "../registry/index.js";
import { ANY_CONTROL_VALUE } from "../controls/params.js";
import { useDesignSpaceState } from "../controls/state.js";
import { resolveRoute } from "../router/index.js";
import { fixtureAdapter } from "../adapters/index.js";
import { useScenarioData } from "../adapters/useScenarioData.js";
import { PARAM } from "../controls/params.js";
import {
  applyHandoffScope,
  handoffAllowsComponent,
  handoffAllowsPath,
  handoffAllowsScenario,
} from "../handoff/index.js";
import { boardFrameKind, postFrameMessage, type FrameShortcut } from "../frame/index.js";
import { StageEmpty } from "./Stage.js";
import { Highlight } from "./Highlight.js";
import { useLabels } from "./labels.js";

/** Abaixo desta largura, em px, o conteúdo não tem largura própria. */
const HUG_MIN_WIDTH = 24;
/** Largura de um componente sem largura própria — uma barra, um divisor. */
const HUG_FALLBACK_WIDTH = 480;

export function FrameView({ product, registry }: { product: ProductDefinition; registry: Registry }) {
  const labels = useLabels();
  const { location, controls, viewport, navigate, openScenario, setScreenControls } = useDesignSpaceState(
    registry,
    { frame: true },
  );
  const rootRef = useRef<HTMLDivElement>(null);
  // Decidido uma vez: o quadro não muda de lugar enquanto existe.
  const [board] = useState(() => boardFrameKind());
  const hug = board === "component";

  // Canvas: a pinça e Cmd/Ctrl + rolagem dentro do quadro dariam zoom na página
  // inteira. O quadro cancela e entrega o gesto ao canvas, que é quem amplia.
  // Esc também sobe: é como se sai de um quadro em uso.
  useEffect(() => {
    if (!board || window.parent === window) return;
    const origin = window.location.origin;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      postFrameMessage(
        window.parent,
        { ds: 1, type: "zoom", deltaY: wheelDeltaPx(event.deltaY, event.deltaMode), x: event.clientX, y: event.clientY },
        origin,
      );
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // Esc que o produto já usou — fechar um diálogo dele — não sai do quadro.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      postFrameMessage(window.parent, { ds: 1, type: "exit" }, origin);
    };
    const onGesture = (event: Event) => event.preventDefault();
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("gesturestart", onGesture);
    window.addEventListener("gesturechange", onGesture);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("gesturestart", onGesture);
      window.removeEventListener("gesturechange", onGesture);
    };
  }, [board]);

  // Canvas, quadro de componente: a raiz deixa de ser transparente para o
  // layout e passa a ter a largura do conteúdo, e o quadro avisa a caixa dela.
  // É assim que o quadro toma o tamanho do que o preview desenha, sem o preview
  // saber. Conteúdo sem largura própria — uma barra de progresso com 100% —
  // ficaria com zero: nesse caso a raiz ganha uma largura fixa.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!hug || !root || window.parent === window) return;
    const origin = window.location.origin;
    let last = "";
    const measure = () => {
      root.style.width = "fit-content";
      let rect = root.getBoundingClientRect();
      if (rect.width < HUG_MIN_WIDTH) {
        root.style.width = `min(100%, ${HUG_FALLBACK_WIDTH}px)`;
        rect = root.getBoundingClientRect();
      }
      const x = Math.max(0, Math.floor(rect.left + window.scrollX));
      const y = Math.max(0, Math.floor(rect.top + window.scrollY));
      const width = Math.ceil(rect.right + window.scrollX) - x;
      const height = Math.ceil(rect.bottom + window.scrollY) - y;
      // A largura da janela entra na conta: trocar o viewport mede de novo
      // mesmo quando o conteúdo não muda, e o canvas sabe em que largura foi.
      const key = `${x},${y},${width},${height},${window.innerWidth}`;
      if (key === last) return;
      last = key;
      postFrameMessage(
        window.parent,
        { ds: 1, type: "size", x, y, width: Math.max(0, width), height: Math.max(0, height) },
        origin,
      );
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(root);
    // Fonte que chega depois muda a largura do texto sem mudar a caixa de fora.
    void document.fonts?.ready.then(measure);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [hug]);

  // Link comum da UI do produto dentro do quadro: navega sem recarregar e sem
  // perder o modo quadro. Clique com modificador, `target` e download seguem o
  // navegador — abrir em nova aba leva ao chrome completo, que é o desejado.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const raw = anchor.getAttribute("href") ?? "";
      if (raw.startsWith("#")) return;
      let url: URL;
      try {
        url = new URL(raw, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      navigate(`${url.pathname}${url.search}`);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [navigate]);

  // Atalhos do chrome com o foco dentro do quadro: o teclado não atravessa o
  // iframe, então o quadro repassa. Campos de texto ficam de fora.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (window.parent === window) return;
      const key = frameShortcutOf(event);
      if (!key) return;
      const target = event.target as HTMLElement | null;
      if (key === "C" && target?.closest?.("input, textarea, select, [contenteditable='true'], [contenteditable='']")) return;
      event.preventDefault();
      postFrameMessage(window.parent, { ds: 1, type: "shortcut", key }, window.location.origin);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Com handoff, links internos carregam o recorte: vale para nova aba e para
  // "copiar endereço", sem alcançar links externos nem âncoras locais.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !controls.handoff) return;

    const preserveScope = () => {
      for (const anchor of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
        const raw = anchor.getAttribute("href");
        if (!raw || raw.startsWith("#")) continue;
        let url: URL;
        try {
          url = new URL(raw, window.location.href);
        } catch {
          continue;
        }
        if (url.origin !== window.location.origin) continue;
        applyHandoffScope(url.searchParams, controls.handoff);
        const scoped = `${url.pathname}${url.search}${url.hash}`;
        if (raw !== scoped) anchor.setAttribute("href", scoped);
      }
    };

    preserveScope();
    const observer = new MutationObserver(preserveScope);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] });
    return () => observer.disconnect();
  }, [controls.handoff]);

  const scenario = registry.scenario(controls.scenario);
  const component = registry.component(controls.component);
  const requested = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return {
      scenario: params.get(PARAM.scenario) ?? undefined,
      component: params.get(PARAM.component) ?? undefined,
    };
  }, [location.search]);
  const handoffBlocked = Boolean(
    controls.handoff &&
      ((requested.scenario && !handoffAllowsScenario(controls.handoff, requested.scenario)) ||
        (requested.component && !handoffAllowsComponent(controls.handoff, requested.component)) ||
        (!requested.component &&
          !handoffAllowsPath(controls.handoff, location.path, product.scenarios))),
  );

  const componentFixture = useMemo(
    () => registry.resolveComponentFixture(component?.id, component ? controls.fixture : undefined),
    [component, controls.fixture, registry],
  );
  const componentData = useMemo(() => {
    const value = componentFixture.fixture?.data;
    return typeof value === "function" ? (value as () => unknown)() : value;
  }, [componentFixture.fixture]);

  const persona = registry.persona(controls.persona ?? scenario?.persona);
  const fixture = registry.fixture(controls.fixture ?? scenario?.fixture);

  const adapter = useMemo(() => {
    const id = controls.dataSource ?? "fixtures";
    if (id === "fixtures") return fixtureAdapter;
    return product.dataSources?.adapters?.find((a) => a.id === id) ?? fixtureAdapter;
  }, [controls.dataSource, product.dataSources?.adapters]);

  const { data, isLoading, error } = useScenarioData({
    scenario,
    fixture,
    network: controls.network,
    adapter,
    screen: location.path,
  });

  const permissions = useMemo(() => {
    // Sem cenário, as permissões são as da persona efetiva (a da URL ou a
    // padrão do produto).
    if (!scenario) return registry.persona(controls.persona)?.permissions ?? [];
    // Persona trocada no controle manda sobre a do cenário: é assim que se
    // responde "e se um perfil sem permissão abrir esta tela?" sem um segundo
    // cenário.
    if (controls.persona && controls.persona !== (scenario.persona ?? registry.defaultPersona)) {
      return registry.persona(controls.persona)?.permissions ?? [];
    }
    return registry.permissionsOf(scenario);
  }, [controls.persona, registry, scenario]);

  // Controles da tela: a UI do produto lê os valores e pode mudar um ou vários.
  // A mudança troca o endereço do quadro e avisa o pai, que adota a URL nova.
  // Cada chamada parte do endereço mais recente, então chamadas seguidas no
  // mesmo handler se acumulam em vez de a última apagar as outras.
  const screenControls = controls.screenControls;
  const values = useMemo(() => screenControls ?? {}, [screenControls]);
  // Controles do componente aberto: o preview só lê. Quem muda é o painel. O
  // estado guarda `"*"` no controle em "todos os valores"; o preview nunca vê
  // esse valor. Ele recebe o mapa completo — o controle solto com o padrão
  // dele — e, ao lado, os ids dos soltos.
  const componentControls = controls.componentControls;
  const previewControls = useMemo(() => {
    const values: Record<string, string> = {};
    for (const control of componentControlsOf(component)) {
      const value = componentControls?.[control.id];
      values[control.id] =
        value === undefined || value === ANY_CONTROL_VALUE ? controlDefault(control) : value;
    }
    return values;
  }, [component, componentControls]);
  const freeControls = useMemo(
    () =>
      componentControlsOf(component)
        .map((control) => control.id)
        .filter((id) => componentControls?.[id] === ANY_CONTROL_VALUE),
    [component, componentControls],
  );
  const setControl = useCallback(
    (id: string, value: string) => setScreenControls({ [id]: value }),
    [setScreenControls],
  );

  const context: ScenarioContext = useMemo(
    () => ({
      scenario,
      persona,
      permissions,
      can: (permission) => permissions.includes(permission),
      data,
      fixture,
      network: controls.network,
      isLoading,
      error,
      rules: registry.rulesOf(scenario),
      viewport,
      themeMode: controls.themeMode,
      locale: controls.locale,
      navigate,
      openScenario,
      controls: values,
      setControl,
      setControls: setScreenControls,
    }),
    [
      scenario,
      persona,
      permissions,
      data,
      fixture,
      controls.network,
      controls.themeMode,
      controls.locale,
      isLoading,
      error,
      registry,
      viewport,
      navigate,
      openScenario,
      values,
      setControl,
      setScreenControls,
    ],
  );

  const match = resolveRoute(product.routes ?? [], location.path);
  const Wrapper = product.wrapper;
  const NotFound = product.notFound;
  const Preview = component?.preview;

  const screen = handoffBlocked ? (
    <StageEmpty title={labels.shell.outsideHandoff}>
      <p>{labels.shell.outsideHandoffHint}</p>
    </StageEmpty>
  ) : Preview ? (
    <Preview
      fixture={componentFixture.fixture}
      data={componentData}
      viewport={viewport}
      themeMode={controls.themeMode ?? "default"}
      locale={controls.locale ?? "default"}
      controls={previewControls}
      freeControls={freeControls}
    />
  ) : match ? (
    <match.definition.screen params={match.params} context={context} />
  ) : NotFound ? (
    <NotFound path={location.path} />
  ) : (
    <StageEmpty title={labels.shell.noRoute}>
      <p>
        <code>{location.path}</code> {labels.shell.noRouteHint}
      </p>
    </StageEmpty>
  );

  return (
    // `display: contents` deixa o layout do produto como se este nó não
    // existisse: ele só serve de raiz para observar os links. No quadro de um
    // componente no canvas, a raiz é a caixa que se mede.
    <div ref={rootRef} style={hug ? { display: "flow-root", width: "fit-content" } : { display: "contents" }}>
      {Wrapper && !handoffBlocked ? <Wrapper context={context}>{screen}</Wrapper> : screen}
      {controls.highlight && !handoffBlocked && <Highlight registry={registry} />}
    </div>
  );
}

/** O atalho do chrome que este evento representa, se algum. */
export function frameShortcutOf(
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): FrameShortcut | undefined {
  if (event.altKey) return undefined;
  if (event.shiftKey && !event.metaKey && !event.ctrlKey && event.key === "C") return "C";
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey) {
    const key = event.key.toLowerCase();
    if (key === "k") return "K";
    if (key === "f") return "F";
  }
  return undefined;
}
