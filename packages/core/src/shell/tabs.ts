/**
 * Teclado de uma barra de abas (`role="tablist"`).
 *
 * Só a aba aberta fica na ordem de tabulação; as setas levam às outras, e
 * chegar numa aba já a abre — o conteúdo é local e troca na hora, então não há
 * motivo para um segundo gesto. Sem isto, a aba fechada ficava inalcançável
 * para quem navega só por teclado.
 */

import type { KeyboardEvent } from "react";

export function onTabListKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const current = tabs.findIndex((tab) => tab === document.activeElement);
  if (current === -1) return;

  const last = tabs.length - 1;
  const next =
    event.key === "ArrowRight"
      ? current === last
        ? 0
        : current + 1
      : event.key === "ArrowLeft"
        ? current === 0
          ? last
          : current - 1
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? last
            : -1;
  if (next === -1 || next === current) return;

  event.preventDefault();
  const target = tabs[next]!;
  target.focus();
  target.click();
}
