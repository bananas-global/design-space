/**
 * Dica do chrome: o texto curto que aparece junto de um botão só com ícone.
 *
 * A dica do navegador (`title`) demora cerca de um segundo, tem o desenho do
 * sistema e não acompanha o tema. Esta é uma só para o chrome inteiro: o
 * elemento declara o texto em `data-ds-tip` (ver `tip()`), e a raiz do chrome
 * escuta ponteiro e foco por delegação — nenhum botão ganha estado próprio.
 *
 * - Com o ponteiro, espera um instante antes da primeira; com uma dica à vista
 *   ou recém-fechada, a do vizinho aparece na hora, sem animação: percorrer a
 *   barra lê os botões em sequência.
 * - Com o foco do teclado, aparece na hora.
 * - Clicar fecha. Se o clique mudou o texto do botão — "Copiar link" vira
 *   "Link copiado" —, o texto novo aparece: é a resposta ao clique.
 * - Esc e a roda do mouse fecham. No toque não há dica.
 *
 * O texto é sempre o mesmo do nome acessível do botão, então a dica é só
 * visual (`aria-hidden`): o leitor de tela já leu.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

export const TIP_ATTRIBUTE = "data-ds-tip";

/** Nome acessível e dica de um botão só com ícone: o mesmo texto nos dois. */
export function tip(label: string): { "aria-label": string; "data-ds-tip": string } {
  return { "aria-label": label, [TIP_ATTRIBUTE]: label };
}

/** Espera antes da primeira dica sob o ponteiro, em ms. */
export const TIP_DELAY = 400;
/** Depois de uma dica fechar, por quanto tempo a próxima abre sem esperar. */
const WARM = 300;
/** Distância do botão e da borda da janela, em px. */
const GAP = 6;
const EDGE = 8;

type Shown = { trigger: HTMLElement; text: string; instant: boolean };

function triggerOf(target: EventTarget | null): HTMLElement | undefined {
  if (!(target instanceof Element)) return undefined;
  return target.closest<HTMLElement>(`[${TIP_ATTRIBUTE}]`) ?? undefined;
}

function hasKeyboardFocus(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

export function useTips(): {
  handlers: {
    onPointerOver: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
    onPointerDown: () => void;
    onClick: () => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    onWheel: () => void;
  };
  element: ReactNode;
} {
  const [shown, setShown] = useState<Shown>();
  const tipRef = useRef<HTMLDivElement>(null);
  /** O botão sob o ponteiro ou com o foco, com a dica à vista ou não. */
  const current = useRef<HTMLElement | undefined>(undefined);
  const visible = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const hiddenAt = useRef(0);
  const observer = useRef<MutationObserver | undefined>(undefined);

  const show = useCallback((trigger: HTMLElement, instant: boolean) => {
    const text = trigger.getAttribute(TIP_ATTRIBUTE);
    if (!text) return;
    visible.current = true;
    setShown({ trigger, text, instant });
  }, []);

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    if (!visible.current) return;
    visible.current = false;
    hiddenAt.current = Date.now();
    setShown(undefined);
  }, []);

  const leave = useCallback(() => {
    observer.current?.disconnect();
    current.current = undefined;
    hide();
  }, [hide]);

  const enter = useCallback(
    (trigger: HTMLElement, immediate: boolean) => {
      window.clearTimeout(timer.current);
      observer.current?.disconnect();
      current.current = trigger;
      // O texto do botão mudou enquanto ele está sob o ponteiro ou com o foco:
      // a dica acompanha, mesmo que o clique a tenha fechado.
      if (typeof MutationObserver !== "undefined") {
        observer.current ??= new MutationObserver(() => {
          const target = current.current;
          if (!target) return;
          if (target.getAttribute(TIP_ATTRIBUTE)) show(target, true);
          else hide();
        });
        observer.current.observe(trigger, { attributes: true, attributeFilter: [TIP_ATTRIBUTE] });
      }
      const warm = visible.current || Date.now() - hiddenAt.current < WARM;
      if (immediate || warm) show(trigger, warm);
      else timer.current = window.setTimeout(() => show(trigger, false), TIP_DELAY);
    },
    [hide, show],
  );

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      observer.current?.disconnect();
    },
    [],
  );

  // A posição sai do tamanho real da dica: embaixo do botão, centrada nele,
  // sem passar da borda da janela; sem espaço embaixo, vai para cima. A origem
  // da escala aponta para o botão.
  useLayoutEffect(() => {
    const element = tipRef.current;
    if (!element || !shown) return;
    const rect = shown.trigger.getBoundingClientRect();
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const below = rect.bottom + GAP + height <= window.innerHeight - EDGE;
    const center = rect.left + rect.width / 2;
    const left = Math.max(EDGE, Math.min(center - width / 2, window.innerWidth - EDGE - width));
    const top = below ? rect.bottom + GAP : rect.top - GAP - height;
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(top)}px`;
    element.style.transformOrigin = `${Math.round(center - left)}px ${below ? "top" : "bottom"}`;
  }, [shown]);

  return {
    handlers: {
      onPointerOver: (event) => {
        if (event.pointerType === "touch") return;
        const trigger = triggerOf(event.target);
        if (trigger === current.current) return;
        if (trigger) enter(trigger, false);
        else leave();
      },
      onPointerLeave: leave,
      onPointerDown: hide,
      // O clique pode ter tirado o botão da tela (o atalho que troca de item):
      // a dica não fica órfã.
      onClick: () => {
        window.setTimeout(() => {
          if (current.current && !current.current.isConnected) leave();
        }, 0);
      },
      onFocus: (event) => {
        const trigger = triggerOf(event.target);
        if (trigger && hasKeyboardFocus(event.target)) enter(trigger, true);
      },
      onBlur: (event) => {
        if (triggerOf(event.target) === current.current) leave();
      },
      onKeyDown: (event) => {
        if (event.key === "Escape") hide();
      },
      onWheel: hide,
    },
    element: shown ? (
      <div ref={tipRef} className="ds-tip" aria-hidden="true" data-instant={shown.instant ? "" : undefined}>
        {shown.text}
      </div>
    ) : null,
  };
}
