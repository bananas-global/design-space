/**
 * Destaque de componentes, desenhado dentro do quadro.
 *
 * Serve à avaliação de design: o que na tela é componente e o que é marcação
 * solta. Duas fontes, unidas (decisão 0017):
 *
 * 1. **A árvore do React.** Cada instância de um componente que o catálogo
 *    declara em `implementation` é contornada, pelo primeiro nó de DOM que ela
 *    renderiza — ou pela união dos nós de topo, se for fragment. A árvore vem
 *    do gancho do DevTools (`./fiber/`), não de propriedade interna do DOM.
 * 2. **A marcação manual** `data-ds-component="<id>"`, para o que a árvore não
 *    resolve. Continua valendo com a árvore disponível.
 *
 * Um contorno por conjunto de nós: componentes que caem nos mesmos nós — um
 * wrapper que só repassa, ou a marcação manual sobre um componente que a árvore
 * já achou — viram um contorno com os nomes juntos, sem repetir id. Componentes
 * aninhados com nós diferentes, como um botão dentro de um cartão, aparecem os
 * dois. Se a árvore não estiver disponível ou mudar de forma, fica só a
 * marcação manual, com um aviso no console.
 *
 * Com o ponteiro sobre um contorno, uma dica lista as propriedades com que
 * aquela instância foi renderizada (`../fiber/props.ts`). Vale o contorno mais
 * de dentro sob o ponteiro; a marcação manual não tem instância e fica sem
 * dica. O ponteiro é lido no documento, sem tirar o clique do produto.
 *
 * O chrome recebe a contagem — quantos contornos há e quantos não têm nenhum
 * pedaço dentro da janela do quadro, como o fim de uma tabela que rola — e a
 * mostra no botão do destaque. Sem ela, ligar o destaque numa tela em que nada
 * foi achado, ou em que tudo ficou fora da vista, não mostra nada.
 *
 * Nada aqui toca nos elementos do produto. Os contornos são uma camada fixa por
 * cima da UI, sem receber ponteiro, montada no `body` do quadro: um `transform`
 * no wrapper do produto não desloca a camada. Vale o mesmo preto e branco do
 * chrome — traço escuro com halo claro, legível sobre qualquer fundo.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Registry } from "../registry/index.js";
import { COMPONENT_ATTRIBUTE, postFrameMessage, type HighlightCounts } from "../frame/index.js";
import { installDevtoolsHook, subscribeCommits } from "../fiber/hook.js";
import { indexImplementations, type CataloguedNode, type ImplementationIndex } from "../fiber/tree.js";
import { readCatalogued } from "../fiber/read.js";
import { pinnedProps, type PinnedProp } from "../fiber/props.js";
import { useLabels } from "./labels.js";

type Box = {
  key: string;
  /** Ids do catálogo, o de fora antes do de dentro; a marcação manual por último. */
  ids: string[];
  /** Propriedades por id, só de quem veio da árvore do React. */
  props: Record<string, PinnedProp[]>;
  top: number;
  left: number;
  width: number;
  height: number;
};

/** Caixas dos componentes visíveis, em coordenadas da janela. */
export function measureComponents(doc: Document, index: ImplementationIndex = new Map()): Box[] {
  const win = doc.defaultView ?? window;
  const targets: CataloguedNode[] = readCatalogued(index, win);
  doc.querySelectorAll<HTMLElement>(`[${COMPONENT_ATTRIBUTE}]`).forEach((element) => {
    targets.push({ ids: [element.getAttribute(COMPONENT_ATTRIBUTE) ?? ""], elements: [element] });
  });

  // Mesmo conjunto de nós, um contorno só.
  const numbers = new Map<Element, number>();
  const byNodes = new Map<string, { ids: string[]; elements: Element[]; props: Record<string, PinnedProp[]> }>();
  for (const target of targets) {
    const elements = target.elements.filter((element) => element.isConnected && !element.closest(".ds-highlight"));
    if (elements.length === 0) continue;
    const key = elements
      .map((element) => {
        if (!numbers.has(element)) numbers.set(element, numbers.size);
        return numbers.get(element);
      })
      .join(",");
    const entry = byNodes.get(key) ?? { ids: [], elements, props: {} };
    for (const id of target.ids) {
      if (!entry.ids.includes(id)) entry.ids.push(id);
      if ("props" in target) entry.props[id] ??= pinnedProps(target.props);
    }
    byNodes.set(key, entry);
  }

  const boxes: Box[] = [];
  for (const [key, { ids, elements, props }] of byNodes) {
    let top = Infinity;
    let left = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      top = Math.min(top, rect.top);
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
    if (top === Infinity) continue;
    boxes.push({ key, ids, props, top, left, width: right - left, height: bottom - top });
  }
  return boxes;
}

/**
 * O contorno com propriedades para mostrar sob um ponto: o de menor área, que
 * é o mais de dentro; no empate, o que veio depois na árvore.
 */
export function boxAt(boxes: readonly Box[], x: number, y: number): Box | undefined {
  let found: Box | undefined;
  for (const box of boxes) {
    if (Object.keys(box.props).length === 0) continue;
    if (x < box.left || x > box.left + box.width || y < box.top || y > box.top + box.height) continue;
    if (!found || box.width * box.height <= found.width * found.height) found = box;
  }
  return found;
}

/** Quantos contornos não têm nenhum pedaço dentro de uma janela `width` × `height`. */
export function countOutside(boxes: readonly Box[], width: number, height: number): number {
  return boxes.filter(
    (box) => box.left >= width || box.top >= height || box.left + box.width <= 0 || box.top + box.height <= 0,
  ).length;
}

function sameBoxes(a: Box[], b: Box[]): boolean {
  return (
    a.length === b.length &&
    a.every((box, i) => {
      const other = b[i]!;
      return (
        box.key === other.key &&
        box.top === other.top &&
        box.left === other.left &&
        box.width === other.width &&
        box.height === other.height &&
        box.ids.join("\n") === other.ids.join("\n") &&
        JSON.stringify(box.props) === JSON.stringify(other.props)
      );
    })
  );
}

/** Altura do rótulo, em px; igual à de `.ds-highlight__label`. */
const LABEL_HEIGHT = 16;
/** Distância da dica ao contorno e à borda da janela, em px. */
const TIP_GAP = 6;
const TIP_MARGIN = 8;

export function Highlight({ registry }: { registry: Registry }) {
  const labels = useLabels();
  const index = useMemo(() => indexImplementations(registry.componentsFor()), [registry]);
  // A primeira medida espera o efeito: no render inicial do quadro, a raiz do
  // React ainda não fez o commit que a registra no gancho.
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [hoverKey, setHoverKey] = useState<string>();
  const measured = useRef<Box[]>([]);
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined);
  const tipRef = useRef<HTMLDivElement>(null);
  /** A última contagem que o chrome recebeu; `null` é "sem destaque". */
  const reported = useRef<HighlightCounts | null>(null);

  // Remede no próximo quadro de animação a cada coisa que pode mover um
  // componente: commit do React, rolagem em qualquer contêiner, janela
  // redimensionada, DOM alterado, transição ou animação terminada.
  useEffect(() => {
    // Sem efeito quando o ponto de entrada já instalou; sem ele, só serve para
    // encadear no DevTools real, se houver.
    installDevtoolsHook(window);
    let frame = 0;
    // Só quando muda, e só com um pai para ouvir: aberto sozinho numa janela, o
    // quadro não tem botão de destaque a quem avisar.
    const report = (counts: HighlightCounts | null) => {
      const last = reported.current;
      if (last === counts || (last && counts && last.total === counts.total && last.outside === counts.outside)) return;
      reported.current = counts;
      if (window.parent !== window) {
        postFrameMessage(window.parent, { ds: 1, type: "highlight", counts }, window.location.origin);
      }
    };
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const next = measureComponents(document, index);
        // O próprio `setBoxes` faz commit; sem esta checagem, cada commit
        // agendaria outra medida.
        setBoxes((previous) => (sameBoxes(previous, next) ? previous : next));
        // A rolagem move os contornos sem mover o ponteiro: o que está sob ele muda.
        measured.current = next;
        setHoverKey(pointer.current && boxAt(next, pointer.current.x, pointer.current.y)?.key);
        report({ total: next.length, outside: countOutside(next, window.innerWidth, window.innerHeight) });
      });
    };
    // O ponteiro é lido no documento: a camada não o recebe, e o produto segue
    // clicável. `pointerdown` cobre o toque, que não tem ponteiro parado.
    const track = (event: MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      setHoverKey(boxAt(measured.current, event.clientX, event.clientY)?.key);
    };
    const leave = () => {
      pointer.current = undefined;
      setHoverKey(undefined);
    };
    // A própria camada muda a cada medida; reagir a ela seria remedir à toa.
    const observer = new MutationObserver((records) => {
      const outside = records.some((record) => {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        return !target?.closest(".ds-highlight");
      });
      if (outside) schedule();
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    document.addEventListener("transitionend", schedule, true);
    document.addEventListener("animationend", schedule, true);
    document.addEventListener("pointermove", track, { capture: true, passive: true });
    document.addEventListener("pointerdown", track, { capture: true, passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    const unsubscribe = subscribeCommits(schedule, window);
    schedule();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("transitionend", schedule, true);
      document.removeEventListener("animationend", schedule, true);
      document.removeEventListener("pointermove", track, true);
      document.removeEventListener("pointerdown", track, true);
      document.documentElement.removeEventListener("pointerleave", leave);
      unsubscribe();
      report(null);
    };
  }, [index]);

  const hovered = boxes.find((box) => box.key === hoverKey);

  // Abaixo do contorno, alinhada à esquerda dele e presa à janela; sem espaço
  // embaixo vai para cima, depois do rótulo, e num contorno mais alto que a
  // janela fica no pé dela. Sem estado: a posição não é motivo para outro commit.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !hovered) return;
    const { width, height } = tip.getBoundingClientRect();
    const floor = window.innerHeight - TIP_MARGIN - height;
    let top = hovered.top + hovered.height + TIP_GAP;
    if (top > floor) {
      const above = hovered.top - (hovered.top < LABEL_HEIGHT ? 0 : LABEL_HEIGHT) - TIP_GAP - height;
      top = above >= TIP_MARGIN ? above : Math.max(TIP_MARGIN, floor);
    }
    const left = Math.max(TIP_MARGIN, Math.min(hovered.left, window.innerWidth - TIP_MARGIN - width));
    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
  });

  return createPortal(
    <div className="ds-highlight" aria-hidden="true">
      {boxes.map((box) => {
        const entries = box.ids.map((id) => ({ id, known: registry.component(id) }));
        return (
          <div
            key={box.key}
            className="ds-highlight__box"
            data-known={entries.every((entry) => entry.known) ? "true" : "false"}
            // Rótulo acima do contorno, para não cobrir o componente; dentro
            // dele só quando não há espaço no alto da janela.
            data-label={box.top < LABEL_HEIGHT ? "inside" : "above"}
            data-hover={box === hovered ? "true" : undefined}
            style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
          >
            <span className="ds-highlight__label">
              {entries
                .map((entry) => (entry.known ? entry.known.name : labels.highlight.notInCatalog(entry.id)))
                .join(" · ")}
            </span>
          </div>
        );
      })}
      {hovered && (
        <div ref={tipRef} className="ds-highlight__tip">
          {hovered.ids
            .filter((id) => hovered.props[id])
            .map((id) => {
              const props = hovered.props[id]!;
              return (
                <div key={id} className="ds-highlight__tip-group">
                  <span className="ds-highlight__tip-name">{registry.component(id)?.name ?? id}</span>
                  {props.length === 0 ? (
                    <span className="ds-highlight__tip-empty">{labels.highlight.noProps}</span>
                  ) : (
                    props.map((prop) => (
                      <span key={prop.name} className="ds-highlight__tip-row">
                        <span className="ds-highlight__tip-key">{prop.name}</span>
                        <span className="ds-highlight__tip-value">{prop.value}</span>
                      </span>
                    ))
                  )}
                </div>
              );
            })}
        </div>
      )}
    </div>,
    document.body,
  );
}
