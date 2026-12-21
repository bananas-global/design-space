/**
 * Ícones do chrome: traço simples, `currentColor`, 16px. Sem texto, sem cor.
 * Todo ícone é decorativo; o nome acessível fica no botão que o contém.
 */

import type { ReactNode } from "react";

export type IconName =
  | "mobile"
  | "tablet"
  | "desktop"
  | "fit"
  | "rotate"
  | "minus"
  | "plus"
  | "link"
  | "arrow-up-right"
  | "check"
  | "fullscreen"
  | "components"
  | "external"
  | "sun"
  | "moon"
  | "panel"
  | "sidebar"
  | "alert"
  | "chevron"
  | "search"
  | "copy"
  | "screens"
  | "variations"
  | "info"
  | "grid"
  | "close"
  | "frame"
  | "board"
  | "fit-all"
  | "fit-selection"
  | "tidy"
  | "keyboard"
  | "walkthroughs"
  | "record"
  | "trash"
  | "edit"
  | "up"
  | "down"
  | "code"
  | "more"
  | "back"
  | "pause";

const PATHS: Record<IconName, ReactNode> = {
  mobile: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2" />
      <path d="M11 18.5h2" />
    </>
  ),
  tablet: (
    <>
      <rect x="4.5" y="2.5" width="15" height="19" rx="2" />
      <path d="M11 18.5h2" />
    </>
  ),
  desktop: (
    <>
      <rect x="2.5" y="4" width="19" height="12.5" rx="1.5" />
      <path d="M8.5 20.5h7M12 16.5v4" />
    </>
  ),
  fit: <path d="M3 12h7M3 12l3-3M3 12l3 3M21 12h-7M21 12l-3-3M21 12l-3 3" />,
  rotate: (
    <>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v4.5h-4.5" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  plus: <path d="M5 12h14M12 5v14" />,
  "arrow-up-right": <path d="M7 17 17 7M8 7h9v9" />,
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  fullscreen: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  components: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
      <path d="M13 4h7v7M4 13v7h7" strokeDasharray="2 2" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6M20 4l-8.5 8.5" />
      <path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.2v.3" />
    </>
  ),
  chevron: <path d="M9 6l6 6-6 6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2" />
    </>
  ),
  screens: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M9 9v11" />
    </>
  ),
  variations: (
    <>
      <path d="M4 7.5h8M18 7.5h2M4 16.5h2M12 16.5h8" />
      <circle cx="15" cy="7.5" r="2.5" />
      <circle cx="9" cy="16.5" r="2.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.8v.3" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M3.5 12h17M12 3.5v17" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  frame: (
    <>
      <rect x="4" y="7" width="16" height="13" rx="1.5" />
      <path d="M4 3.5h7" />
    </>
  ),
  board: (
    <>
      <rect x="3" y="4" width="8" height="6" rx="1" />
      <rect x="14.5" y="4" width="6.5" height="9" rx="1" />
      <rect x="3" y="13.5" width="8" height="6.5" rx="1" />
      <rect x="14.5" y="16.5" width="6.5" height="3.5" rx="1" />
    </>
  ),
  "fit-all": (
    <>
      <path d="M4 8.5V5a1 1 0 0 1 1-1h3.5M15.5 4H19a1 1 0 0 1 1 1v3.5M20 15.5V19a1 1 0 0 1-1 1h-3.5M8.5 20H5a1 1 0 0 1-1-1v-3.5" />
      <rect x="8.5" y="9" width="7" height="6" rx="1" />
    </>
  ),
  "fit-selection": (
    <>
      <path d="M4 8.5V5a1 1 0 0 1 1-1h3.5M15.5 4H19a1 1 0 0 1 1 1v3.5M20 15.5V19a1 1 0 0 1-1 1h-3.5M8.5 20H5a1 1 0 0 1-1-1v-3.5" />
      <path d="M12 9.5v5M9.5 12h5" />
    </>
  ),
  tidy: (
    <>
      <path d="M4 4v16" />
      <rect x="7.5" y="5" width="12.5" height="5" rx="1" />
      <rect x="7.5" y="14" width="8" height="5" rx="1" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6.5 10h.01M10.2 10h.01M13.8 10h.01M17.5 10h.01M7.5 14h9" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="12" height="12" rx="2" />
      <path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
    </>
  ),
  walkthroughs: (
    <>
      <rect x="3" y="4" width="6" height="6" rx="1.5" />
      <rect x="15" y="14" width="6" height="6" rx="1.5" />
      <path d="M9 7h3a3 3 0 0 1 3 3v4" />
    </>
  ),
  record: <circle cx="12" cy="12" r="5.5" />,
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  code: <path d="M9 7 4 12l5 5M15 7l5 5-5 5" />,
  more: (
    <>
      <circle cx="6" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="18" cy="12" r="1" />
    </>
  ),
  back: <path d="M15 6l-6 6 6 6" />,
  pause: <path d="M9 6v12M15 6v12" />,
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="ds-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
