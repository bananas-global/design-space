/**
 * Campo de busca do chrome — a busca da navegação e o filtro do painel.
 *
 * A lupa, o campo e, à direita, uma coisa só: o atalho desenhado como tecla
 * enquanto o campo está vazio, o botão de limpar quando tem texto. Esc limpa
 * também; com o campo já vazio, Esc não é do campo e segue para quem estiver
 * ouvindo.
 */

import type { RefObject } from "react";
import { Icon } from "./icons.js";

export type SearchFieldProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  shortcut: string;
  clearLabel: string;
  onEnter?: () => void;
};

export function SearchField({
  inputRef,
  value,
  onChange,
  placeholder,
  label,
  shortcut,
  clearLabel,
  onEnter,
}: SearchFieldProps) {
  return (
    <div className="ds-search">
      <Icon name="search" size={14} />
      <input
        ref={inputRef}
        className="ds-input ds-search__input"
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          } else if (event.key === "Enter") {
            onEnter?.();
          }
        }}
      />
      {value ? (
        <button
          type="button"
          className="ds-btn ds-btn--icon ds-search__clear"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <Icon name="close" size={14} />
        </button>
      ) : (
        <kbd className="ds-kbd" aria-hidden="true">
          {shortcut}
        </kbd>
      )}
    </div>
  );
}
