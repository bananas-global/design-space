/**
 * A aba Caminhos da lateral: os caminhos — os que o produto declara e os
 * rascunhos deste navegador.
 *
 * Duas vistas, cada uma com um trabalho só:
 *
 * - **A lista** é para ler e abrir: cada caminho com os passos, e clicar num passo
 *   abre a tela nele. As ações de um caminho ficam num menu com texto ("⋯"), não
 *   numa fileira de ícones.
 * - **O editor** é para montar um rascunho: nome, gravação, passos com o que
 *   leva a cada um, ordem, tirar e pôr telas. "Novo caminho" abre o editor já
 *   gravando — a tela aberta é o passo 1, e cada tela aberta depois vira o
 *   próximo, na navegação ou dentro do centro. "Concluir" volta à lista.
 *
 * Os declarados não se editam: são do repositório. Duplicar faz um rascunho, e
 * "Copiar código" leva um rascunho para `ProductDefinition.walkthroughs`.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { WalkthroughDefinition, WalkthroughStep, HandoffScope } from "../types/index.js";
import type { Registry } from "../registry/index.js";
import { walkthroughToCode, isDraft } from "../walkthroughs/index.js";
import { Icon, type IconName } from "./icons.js";
import { useLabels } from "./labels.js";
import { tip } from "./Tip.js";

/** Quanto tempo um aviso (código copiado, rascunho apagado) fica à vista, em ms. */
const NOTICE_MS = 6000;

export type WalkthroughsTabProps = {
  /** Declarados primeiro, rascunhos depois. */
  walkthroughs: WalkthroughDefinition[];
  activeWalkthrough: string | undefined;
  /** O passo aberto do caminho ativo, a partir de 0. */
  activeStep: number | undefined;
  /** O rascunho aberto no editor. */
  editing: string | undefined;
  /** Se o editor está gravando a navegação. */
  recording: boolean;
  onNew: () => void;
  onEdit: (walkthroughId: string) => void;
  onFinish: () => void;
  onRecord: (on: boolean) => void;
  onOpenStep: (walkthroughId: string, index: number) => void;
  /** Só rascunhos mudam. */
  onChange: (walkthrough: WalkthroughDefinition) => void;
  onRemove: (walkthroughId: string) => void;
  /** Desfaz o apagar. */
  onRestore: (walkthrough: WalkthroughDefinition) => void;
  onDuplicate: (walkthroughId: string) => void;
};

/**
 * Faixa no alto da lateral enquanto o editor grava e a aba Caminhos não está à
 * vista: diz que cada tela aberta vira passo, e leva de volta ao editor.
 */
export function RecordingBar({
  walkthrough,
  onBack,
  onPause,
}: {
  walkthrough: WalkthroughDefinition;
  onBack: () => void;
  onPause: () => void;
}) {
  const f = useLabels().walkthroughs;
  return (
    <div className="ds-walkthrough-recording" role="status">
      <span className="ds-walkthrough-recording__dot" aria-hidden="true" />
      <span className="ds-walkthrough-recording__text">
        <span className="ds-walkthrough-recording__title">{f.recording(walkthrough.title)}</span>
        <span className="ds-item__hint">{f.stepsSoFar(walkthrough.steps.length)}</span>
      </span>
      <button type="button" className="ds-btn ds-btn--small" onClick={onBack}>
        {f.backToWalkthrough}
      </button>
      <button type="button" className="ds-btn ds-btn--icon ds-btn--small" {...tip(f.pause)} onClick={onPause}>
        <Icon name="pause" />
      </button>
    </div>
  );
}

export function WalkthroughsPanel({
  registry,
  handoff,
  ...props
}: WalkthroughsTabProps & { registry: Registry; handoff: HandoffScope | undefined }) {
  const editing = props.editing ? props.walkthroughs.find((walkthrough) => walkthrough.id === props.editing) : undefined;
  if (editing) return <WalkthroughEditor registry={registry} handoff={handoff} walkthrough={editing} {...props} />;
  return <WalkthroughList registry={registry} handoff={handoff} {...props} />;
}

/* ------------------------------------------------------------- copiar */

/** Copia o código de um caminho e diz como foi; sem permissão, mostra o código. */
function useCopyCode() {
  const [copied, setCopied] = useState<{ id: string; ok: boolean }>();
  useEffect(() => {
    if (!copied?.ok) return;
    const timer = window.setTimeout(() => setCopied(undefined), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async (walkthrough: WalkthroughDefinition) => {
    try {
      await navigator.clipboard.writeText(walkthroughToCode(walkthrough));
      setCopied({ id: walkthrough.id, ok: true });
    } catch {
      // Sem acesso à área de transferência: o código aparece para copiar à mão.
      setCopied({ id: walkthrough.id, ok: false });
    }
  };
  return { copied, copy };
}

function CopyResult({ walkthrough, ok }: { walkthrough: WalkthroughDefinition; ok: boolean }) {
  const f = useLabels().walkthroughs;
  return (
    <>
      <p className="ds-field__hint ds-walkthrough__notice" role="status">
        {ok ? f.copied : f.copyFailed}
      </p>
      {!ok && (
        <textarea
          className="ds-input ds-walkthrough__code"
          readOnly
          aria-label={f.copyCode}
          value={walkthroughToCode(walkthrough)}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------- lista */

function WalkthroughList({
  registry,
  handoff,
  walkthroughs,
  activeWalkthrough,
  activeStep,
  onNew,
  onEdit,
  onOpenStep,
  onRemove,
  onRestore,
  onDuplicate,
}: WalkthroughsTabProps & { registry: Registry; handoff: HandoffScope | undefined }) {
  const labels = useLabels();
  const f = labels.walkthroughs;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [removed, setRemoved] = useState<WalkthroughDefinition>();
  const { copied, copy } = useCopyCode();
  const screens = registry.screensFor({ handoff });
  const screenName = (route: string) => screens.find((screen) => screen.id === route)?.name;

  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(undefined), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="ds-walkthroughs">
      <button type="button" className="ds-btn ds-btn--block ds-walkthroughs__new" onClick={onNew}>
        <Icon name="plus" />
        <span>{f.newWalkthrough}</span>
      </button>

      {removed && (
        <p className="ds-walkthrough__undo" role="status">
          <span>{f.removed(removed.title)}</span>
          <button
            type="button"
            className="ds-link"
            onClick={() => {
              onRestore(removed);
              setRemoved(undefined);
            }}
          >
            {f.undo}
          </button>
        </p>
      )}

      {walkthroughs.length === 0 && <p className="ds-empty">{f.empty}</p>}

      {walkthroughs.map((walkthrough) => {
        const draft = isDraft(walkthrough);
        const isCollapsed = collapsed.has(walkthrough.id);
        const actions: MenuAction[] = draft
          ? [
              { icon: "edit", label: f.edit, run: () => onEdit(walkthrough.id) },
              {
                icon: "code",
                label: f.copyCode,
                disabled: walkthrough.steps.length === 0,
                run: () => void copy(walkthrough),
              },
              { icon: "copy", label: f.duplicate, run: () => onDuplicate(walkthrough.id) },
              {
                icon: "trash",
                label: f.remove,
                run: () => {
                  onRemove(walkthrough.id);
                  setRemoved(walkthrough);
                },
              },
            ]
          : [
              { icon: "copy", label: f.duplicate, run: () => onDuplicate(walkthrough.id) },
              { icon: "code", label: f.copyCode, run: () => void copy(walkthrough) },
            ];
        return (
          <section key={walkthrough.id} className="ds-group-section ds-walkthrough">
            <ActionsMenu label={f.actions(walkthrough.title)} actions={actions} />
            <button
              type="button"
              className="ds-group-section__head ds-walkthrough__toggle"
              aria-expanded={!isCollapsed}
              aria-label={labels.sidebar.toggleGroup(walkthrough.title)}
              onClick={() => toggle(walkthrough.id)}
            >
              <Icon name="chevron" size={12} />
              <span className="ds-group-section__title">{walkthrough.title}</span>
              {draft && <span className="ds-tag">{f.draft}</span>}
              <span className="ds-count ds-tag">{walkthrough.steps.length}</span>
            </button>

            {!isCollapsed &&
              (walkthrough.steps.length === 0 ? (
                <p className="ds-empty">{f.noSteps}</p>
              ) : (
                <ol className="ds-items ds-walkthrough__steps">
                  {walkthrough.steps.map((step, index) => {
                    const name = screenName(step.route);
                    return (
                      <li key={index}>
                        <button
                          type="button"
                          className="ds-item ds-item--stacked"
                          aria-current={walkthrough.id === activeWalkthrough && index === activeStep ? "true" : undefined}
                          disabled={!name}
                          onClick={() => onOpenStep(walkthrough.id, index)}
                        >
                          <span className="ds-item__title">
                            {name ? f.stepName(index + 1, name) : f.missingScreen(step.route)}
                          </span>
                          {step.via && <span className="ds-item__hint">{step.via}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ))}

            {copied?.id === walkthrough.id && <CopyResult walkthrough={walkthrough} ok={copied.ok} />}
          </section>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- menu */

type MenuAction = { icon: IconName; label: string; run: () => void; disabled?: boolean };

/**
 * O menu de ações de um caminho: um botão "⋯" e uma lista de ações com texto.
 * Setas andam pelas ações, Esc fecha e devolve o foco ao botão, clique fora
 * fecha.
 */
function ActionsMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>("[role='menuitem']:not(:disabled)") ?? [])];
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menu.current?.contains(target) || button.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const focus = (index: number) => list[(index + list.length) % list.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focus(at + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focus(at - 1);
        break;
      case "Home":
        event.preventDefault();
        focus(0);
        break;
      case "End":
        event.preventDefault();
        focus(list.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  return (
    <span className="ds-menu-anchor">
      <button
        ref={button}
        type="button"
        className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet"
        aria-haspopup="menu"
        aria-expanded={open}
        {...tip(label)}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div ref={menu} className="ds-menu" role="menu" aria-label={label} onKeyDown={onMenuKeyDown}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="ds-menu__item"
              disabled={action.disabled}
              onClick={() => {
                close(true);
                action.run();
              }}
            >
              <Icon name={action.icon} />
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

/* ------------------------------------------------------------- editor */

function WalkthroughEditor({
  registry,
  handoff,
  walkthrough,
  recording,
  onFinish,
  onRecord,
  onChange,
}: WalkthroughsTabProps & { registry: Registry; handoff: HandoffScope | undefined; walkthrough: WalkthroughDefinition }) {
  const f = useLabels().walkthroughs;
  const { copied, copy } = useCopyCode();
  const screens = registry.screensFor({ handoff });
  const screenName = (route: string) => screens.find((screen) => screen.id === route)?.name;
  const nameRef = useRef<HTMLInputElement>(null);

  // Ao abrir, o foco vai para o nome, selecionado: digitar já troca o nome
  // provisório.
  useEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [walkthrough.id]);

  const changeSteps = (steps: WalkthroughStep[]) => onChange({ ...walkthrough, steps });
  const move = (index: number, by: -1 | 1) => {
    const steps = [...walkthrough.steps];
    const [step] = steps.splice(index, 1);
    if (!step) return;
    steps.splice(index + by, 0, step);
    changeSteps(steps);
  };

  return (
    <div
      className="ds-walkthrough-editor"
      onKeyDown={(event) => {
        // Esc fora de um campo conclui, como o botão de voltar.
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if ((event.target as HTMLElement).closest("input, textarea, select")) return;
        event.preventDefault();
        onFinish();
      }}
    >
      <div className="ds-walkthrough-editor__top">
        <button type="button" className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet" {...tip(f.back)} onClick={onFinish}>
          <Icon name="back" />
        </button>
        <span className="ds-walkthrough-editor__kicker">{f.editingDraft}</span>
      </div>

      <label className="ds-field">
        <span className="ds-field__label">{f.titleField}</span>
        <input
          ref={nameRef}
          className="ds-input"
          value={walkthrough.title}
          onChange={(event) => onChange({ ...walkthrough, title: event.target.value })}
        />
      </label>

      <div className="ds-walkthrough-rec" data-on={recording ? "true" : undefined}>
        <div className="ds-walkthrough-rec__line">
          <span className="ds-walkthrough-recording__dot" aria-hidden="true" />
          <span className="ds-walkthrough-recording__title" role="status">
            {recording ? f.recordingOn : f.recordingOff}
          </span>
          <button type="button" className="ds-btn ds-btn--small" aria-pressed={recording} onClick={() => onRecord(!recording)}>
            <Icon name={recording ? "pause" : "record"} />
            <span>{recording ? f.pause : f.record}</span>
          </button>
        </div>
        <p className="ds-walkthrough-rec__hint">{recording ? f.recordingHint : f.pausedHint}</p>
      </div>

      <div className="ds-walkthrough-editor__section">
        <span className="ds-field__label">{f.steps}</span>
        {walkthrough.steps.length === 0 ? (
          <p className="ds-empty ds-walkthrough-editor__empty">{recording ? f.noStepsRecording : f.noSteps}</p>
        ) : (
          <ol className="ds-walkthrough-steps">
            {walkthrough.steps.map((step, index) => {
              const name = screenName(step.route);
              // O cenário diz em que estado a tela abre; igual ao nome da tela, não diz nada.
              const scenarioTitle = step.scenario ? registry.scenario(step.scenario)?.title : undefined;
              const scenario = scenarioTitle !== name ? scenarioTitle : undefined;
              const number = index + 1;
              return (
                <li key={index} className="ds-walkthrough-step">
                  <span className="ds-walkthrough-step__n" aria-hidden="true">
                    {number}
                  </span>
                  <div className="ds-walkthrough-step__main">
                    <div className="ds-walkthrough-step__line">
                      {/* O número está na bolinha e na ordem da lista: o nome vai sem ele. */}
                      <span className="ds-walkthrough-step__name">{name ?? f.missingScreen(step.route)}</span>
                      <span className="ds-walkthrough-step__tools" role="group" aria-label={f.stepActions(number)}>
                        <button
                          type="button"
                          className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet"
                          {...tip(f.moveUp(number))}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <Icon name="up" />
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet"
                          {...tip(f.moveDown(number))}
                          disabled={index === walkthrough.steps.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <Icon name="down" />
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet"
                          {...tip(f.removeStep(number))}
                          onClick={() => changeSteps(walkthrough.steps.filter((_, at) => at !== index))}
                        >
                          <Icon name="close" />
                        </button>
                      </span>
                    </div>
                    {scenario && <span className="ds-item__hint">{scenario}</span>}
                    {index > 0 && (
                      <input
                        className="ds-input ds-walkthrough-step__via"
                        value={step.via ?? ""}
                        placeholder={f.viaPlaceholder}
                        aria-label={f.viaField(number)}
                        onChange={(event) => {
                          const via = event.target.value;
                          changeSteps(walkthrough.steps.map((item, at) => (at === index ? { ...item, via: via || undefined } : item)));
                        }}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <span className="ds-select-wrap">
          <select
            className="ds-select"
            value=""
            aria-label={f.addStep}
            onChange={(event) => {
              const route = event.target.value;
              if (route) changeSteps([...walkthrough.steps, { route }]);
            }}
          >
            <option value="" disabled>
              {f.addStep}
            </option>
            {screens.map((screen) => (
              <option key={screen.id} value={screen.id}>
                {screen.name}
              </option>
            ))}
          </select>
          <Icon name="chevron" size={14} />
        </span>
      </div>

      {copied && <CopyResult walkthrough={walkthrough} ok={copied.ok} />}

      <div className="ds-walkthrough-editor__footer">
        <button type="button" className="ds-btn ds-btn--primary" onClick={onFinish}>
          {f.done}
        </button>
        <button type="button" className="ds-btn" disabled={walkthrough.steps.length === 0} onClick={() => void copy(walkthrough)}>
          <Icon name="code" />
          <span>{f.copyCode}</span>
        </button>
      </div>
    </div>
  );
}
