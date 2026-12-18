/**
 * Quanto cabe na janela: as larguras das laterais e quando elas saem do fluxo.
 *
 * As laterais têm a largura que quem revisa escolheu, e o centro fica com o
 * que sobra. Numa janela estreita — meia tela, por exemplo — isso esmagava o
 * quadro. A regra, em ordem:
 *
 * 1. Tudo cabe: nada muda.
 * 2. Não cabe: as laterais encolhem até o mínimo de cada uma, a direita
 *    primeiro, sem mexer na largura lembrada.
 * 3. Nem no mínimo: o painel sai do fluxo e passa a abrir por cima do centro,
 *    por um botão da barra.
 * 4. Nem só com a navegação: ela também.
 */

import { useEffect, useState } from "react";

/** Larguras das laterais: padrão, mínimo e máximo, em px. */
export const LEFT = { initial: 290, min: 200, max: 480 } as const;
export const RIGHT = { initial: 320, min: 260, max: 560 } as const;

/** O centro nunca fica mais estreito que o preset de celular com o respiro em volta. */
export const MAIN_MIN = 424;
/** Abaixo desta largura de janela, a barra não cabe numa linha só. */
export const TOPBAR_MIN = 840;
/** Faixa do centro que continua à vista ao lado de uma lateral aberta por cima. */
const FLOAT_MARGIN = 48;

export type SideLayout = {
  left: number;
  right: number;
  /** A lateral está fora do fluxo: abre por cima do centro. */
  floatLeft: boolean;
  floatRight: boolean;
};

export function fitSides(windowWidth: number, left: number, right: number): SideLayout {
  const room = windowWidth - MAIN_MIN;
  const floating = (width: number) => Math.max(0, Math.min(width, windowWidth - FLOAT_MARGIN));

  if (left + right <= room) return { left, right, floatLeft: false, floatRight: false };

  if (LEFT.min + RIGHT.min <= room) {
    const fittedRight = Math.max(RIGHT.min, room - left);
    return { left: Math.min(left, room - fittedRight), right: fittedRight, floatLeft: false, floatRight: false };
  }

  if (LEFT.min <= room) {
    return { left: Math.min(left, room), right: floating(right), floatLeft: false, floatRight: true };
  }

  return { left: floating(left), right: floating(right), floatLeft: true, floatRight: true };
}

/** Largura da janela, acompanhando o redimensionamento. */
export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return width;
}
