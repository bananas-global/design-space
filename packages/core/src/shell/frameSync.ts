/**
 * Sincronização do chrome com um quadro — o `<iframe>` da visão de um item e
 * cada `<iframe>` do canvas.
 *
 * - outra tela ou outro componente troca o endereço do quadro com
 *   `location.replace`, que não cria entrada no histórico do navegador;
 * - variação, persona, rede e dados vão por mensagem, sem recarregar;
 * - navegação feita pela UI do produto chega por mensagem, e quem usa o hook
 *   decide o que fazer com ela.
 */

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { keepScreenQuery } from "../controls/state.js";
import {
  type FrameShortcut,
  type HighlightCounts,
  acceptFrameMessage,
  frameKey,
  fromFrameUrl,
  postFrameMessage,
  toFrameUrl,
} from "../frame/index.js";

export type FrameSyncHandlers = {
  /** A UI do produto navegou dentro do quadro, ou o quadro chegou sozinho a outro endereço. */
  onNavigate?: (url: string, replace: boolean) => void;
  onShortcut?: (key: FrameShortcut) => void;
  /** O que o destaque achou no quadro; `undefined` enquanto ele não disse nada. */
  onHighlightCounts?: (counts: HighlightCounts | undefined) => void;
  /** Um documento montou no quadro. */
  onReady?: () => void;
  /** Só no canvas: a caixa do conteúdo, em px do documento do quadro. */
  onSize?: (box: { x: number; y: number; width: number; height: number }) => void;
  /** Só no canvas: pinça ou Cmd/Ctrl + rolagem dentro do quadro. */
  onZoom?: (gesture: { deltaY: number; x: number; y: number }) => void;
  /** Só no canvas: Esc com o foco dentro do quadro. */
  onExit?: () => void;
};

/**
 * Mantém o quadro em `desired` e entrega o que ele diz. Devolve o `src` da
 * montagem: ele é fixado ali, e depois disso o quadro é conduzido por
 * `location.replace` e por mensagem, nunca pelo atributo — trocar o atributo
 * empilharia entradas no histórico do navegador.
 */
export function useFrameSync(
  frameRef: RefObject<HTMLIFrameElement | null>,
  desired: string,
  handlers: FrameSyncHandlers,
  /**
   * Quando muda, o quadro é conferido de novo contra `desired`, mesmo com
   * `desired` igual. É para o quadro que saiu sozinho do endereço dele e que
   * ninguém mais acompanha: no canvas, o que deixou de ser o item aberto.
   */
  revision?: unknown,
): string {
  const [initialSrc] = useState(desired);
  /** O endereço que o quadro deve estar mostrando agora. */
  const shownRef = useRef(desired);
  /** O último endereço carregado por navegação completa. */
  const loadedRef = useRef(desired);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const load = useCallback(
    (url: string) => {
      loadedRef.current = url;
      const target = frameRef.current?.contentWindow;
      try {
        target?.location.replace(new URL(url, origin).toString());
      } catch {
        if (frameRef.current) frameRef.current.src = url;
      }
    },
    [frameRef, origin],
  );

  useEffect(() => {
    if (desired === shownRef.current) return;
    const previous = shownRef.current;
    shownRef.current = desired;
    if (frameKey(previous) !== frameKey(desired)) {
      load(desired);
    } else {
      postFrameMessage(frameRef.current?.contentWindow, { ds: 1, type: "location", url: desired }, origin);
    }
  }, [desired, frameRef, load, origin, revision]);

  useEffect(() => {
    /**
     * A tela escreveu a própria query, e o resto do endereço dela pode ser de
     * antes de uma escolha feita no chrome: do quadro vem só a query da tela, e
     * os parâmetros do motor ficam os do pai.
     */
    const adoptScreenQuery = (url: string, replace: boolean) => {
      const shown = shownRef.current;
      // O pai já foi para outra tela: a query é da que está saindo.
      if (frameKey(url) !== frameKey(shown)) return;
      const { path, search } = fromFrameUrl(shown);
      const merged = toFrameUrl(path, keepScreenQuery(search, fromFrameUrl(url).search));
      shownRef.current = merged;
      if (merged !== url) {
        postFrameMessage(frameRef.current?.contentWindow, { ds: 1, type: "location", url: merged }, origin);
      }
      handlersRef.current.onNavigate?.(merged, replace);
    };

    const onMessage = (event: MessageEvent) => {
      const message = acceptFrameMessage(event, {
        origin,
        source: frameRef.current?.contentWindow,
      });
      if (!message) return;
      const on = handlersRef.current;

      switch (message.type) {
        case "ready": {
          // Documento novo no quadro: a contagem do anterior não vale mais, e o
          // destaque dele manda a sua depois da primeira medida.
          on.onHighlightCounts?.(undefined);
          on.onReady?.();
          if (message.url === shownRef.current) return;
          if (message.url === loadedRef.current) {
            // O quadro montou no endereço pedido, mas o estado mudou enquanto
            // ele carregava: entrega o atual.
            postFrameMessage(
              frameRef.current?.contentWindow,
              { ds: 1, type: "location", url: shownRef.current },
              origin,
            );
            return;
          }
          if (isScreenQueryOf(loadedRef.current, message.url)) {
            // Também montou onde foi pedido, e a tela já escreveu a própria query.
            adoptScreenQuery(message.url, true);
            return;
          }
          // O quadro chegou sozinho a outro endereço (navegação completa feita
          // pelo produto): ele é a verdade, e o pai adota.
          shownRef.current = message.url;
          loadedRef.current = message.url;
          on.onNavigate?.(message.url, true);
          return;
        }
        case "navigate":
          if (message.screenQuery) {
            adoptScreenQuery(message.url, message.replace);
            return;
          }
          shownRef.current = message.url;
          on.onNavigate?.(message.url, message.replace);
          return;
        case "shortcut":
          on.onShortcut?.(message.key);
          return;
        case "highlight":
          on.onHighlightCounts?.(message.counts ?? undefined);
          return;
        case "size":
          on.onSize?.({ x: message.x, y: message.y, width: message.width, height: message.height });
          return;
        case "zoom":
          on.onZoom?.({ deltaY: message.deltaY, x: message.x, y: message.y });
          return;
        case "exit":
          on.onExit?.();
          return;
        default:
          return;
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameRef, origin]);

  return initialSrc;
}

/** `url` é `loaded` com outra query da tela: mesmo caminho, mesmos parâmetros do motor. */
function isScreenQueryOf(loaded: string, url: string): boolean {
  const from = fromFrameUrl(loaded);
  const to = fromFrameUrl(url);
  return from.path === to.path && keepScreenQuery(from.search, to.search) === keepScreenQuery(to.search, to.search);
}
