/**
 * Centro do chrome: a tela de fundo neutra e o quadro do produto.
 *
 * O quadro tem a largura do viewport — é a largura da janela que o produto
 * enxerga, então `@media` funciona. O zoom é só visualização: `transform:
 * scale` no quadro, com a caixa externa no tamanho já escalado para a rolagem
 * e a centralização baterem com o que se vê.
 *
 * A sincronização com o quadro está em `frameSync.ts`, que o canvas também
 * usa: navegação feita pela UI do produto chega por mensagem e vira a URL do
 * pai.
 *
 * Com viewport de tamanho fixo, as dimensões que o produto enxerga ficam
 * escritas acima do quadro, no respiro: quem avalia responsividade precisa
 * saber em que largura está, e o ícone do preset não diz.
 */

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { DesignSpaceLocation } from "../controls/state.js";
import {
  FRAME_ATTRIBUTE,
  type FrameShortcut,
  type HighlightCounts,
  toFrameUrl,
} from "../frame/index.js";
import type { ViewportSetting } from "../types/index.js";
import { useFrameSync } from "./frameSync.js";
import { useLabels } from "./labels.js";

export type CanvasProps = {
  location: DesignSpaceLocation;
  viewport: ViewportSetting;
  /**
   * Zoom em porcentagem. Em 100 (o padrão), um viewport mais largo que a área
   * central encolhe até caber; o valor efetivo volta por `onEffectiveZoom`.
   */
  zoom: number;
  onEffectiveZoom?: (zoom: number) => void;
  title: string;
  /** Desliga o ponteiro no quadro enquanto uma lateral é arrastada. */
  resizing: boolean;
  onFrameNavigate: (url: string, replace: boolean) => void;
  onShortcut: (key: FrameShortcut) => void;
  /** O que o destaque achou no quadro; `undefined` enquanto ele não disse nada. */
  onHighlightCounts: (counts: HighlightCounts | undefined) => void;
  /** O `<iframe>`, com o dono no chrome: "Abrir em nova janela" lê o endereço dele. */
  frameRef: RefObject<HTMLIFrameElement | null>;
};

/** Respiro entre o quadro e a borda quando o viewport tem tamanho fixo. */
const GUTTER = 24;

export function Canvas({
  location,
  viewport,
  zoom,
  title,
  resizing,
  onFrameNavigate,
  onShortcut,
  onHighlightCounts,
  onEffectiveZoom,
  frameRef,
}: CanvasProps) {
  const labels = useLabels();
  const areaRef = useRef<HTMLDivElement>(null);
  const area = useAreaSize(areaRef);

  const initialSrc = useFrameSync(frameRef, toFrameUrl(location.path, location.search), {
    onNavigate: onFrameNavigate,
    onShortcut,
    onHighlightCounts,
  });

  const fixed = Boolean(viewport.width);
  const gutter = fixed ? GUTTER : 0;
  const availableWidth = Math.max(0, area.width - gutter * 2);
  const availableHeight = Math.max(0, area.height - gutter * 2);
  const fits = !viewport.width || availableWidth === 0 || viewport.width <= availableWidth;
  const effectiveZoom =
    zoom === 100 && !fits ? Math.max(10, Math.floor((availableWidth / viewport.width!) * 100)) : zoom;
  const scale = effectiveZoom / 100;

  useEffect(() => {
    onEffectiveZoom?.(effectiveZoom);
  }, [effectiveZoom, onEffectiveZoom]);
  const width = viewport.width ?? availableWidth / scale;
  const height = viewport.height ?? availableHeight / scale;

  return (
    <div className="ds-canvas ds-scroll" ref={areaRef} data-fit={fixed ? undefined : "true"}>
      <div className="ds-canvas__stage">
        {fixed && (
          <p className="ds-canvas__size">{labels.shell.frameSize(Math.floor(width), Math.floor(height))}</p>
        )}
        <div
          className="ds-canvas__box"
          style={{ width: Math.floor(width * scale), height: Math.floor(height * scale) }}
        >
          <iframe
            ref={frameRef}
            {...{ [FRAME_ATTRIBUTE]: "" }}
            className="ds-frame"
            src={initialSrc}
            title={title}
            style={{
              width: Math.floor(width),
              height: Math.floor(height),
              transform: scale === 1 ? undefined : `scale(${scale})`,
              pointerEvents: resizing ? "none" : undefined,
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** Tamanho interno da área central, acompanhando redimensionamento. */
export function useAreaSize(ref: RefObject<HTMLDivElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}
