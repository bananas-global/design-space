/**
 * A aba Fluxos da lateral: os fluxos desenhados — os que o produto declara e os
 * rascunhos deste navegador.
 *
 * Duas vistas, cada uma com um trabalho só:
 *
 * - **A lista** é para ler e abrir: cada fluxo com os passos, e clicar num passo
 *   abre a tela nele. As ações de um fluxo ficam num menu com texto ("⋯"), não
 *   numa fileira de ícones.
 * - **O editor** é para montar um rascunho: nome, gravação, passos com o que
 *   leva a cada um, ordem, tirar e pôr telas. "Novo fluxo" abre o editor já
 *   gravando — a tela aberta é o passo 1, e cada tela aberta depois vira o
 *   próximo, na navegação ou dentro do centro. "Concluir" volta à lista.
 *
 * Os declarados não se editam: são do repositório. Duplicar faz um rascunho, e
 * "Copiar código" leva um rascunho para `ProductDefinition.flows`.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { FlowDefinition, FlowStep, HandoffScope } from "../types/index.js";
import type { Registry } from "../registry/index.js";
import { flowToCode, isDraft } from "../flows/index.js";
import { Icon, type IconName } from "./icons.js";
import { useLabels } from "./labels.js";
import { tip } from "./Tip.js";

/** Quanto tempo um aviso (código copiado, rascunho apagado) fica à vista, em ms. */
const NOTICE_MS = 6000;

export type FlowsTabProps = {
  /** Declarados primeiro, rascunhos depois. */
  flows: FlowDefinition[];
  activeFlow: string | undefined;
  /** O passo aberto do fluxo ativo, a partir de 0. */
  activeStep: number | undefined;
  /** O rascunho aberto no editor. */
  editing: string | undefined;
  /** Se o editor está gravando a navegação. */
  recording: boolean;
  onNew: () => void;
  onEdit: (flowId: string) => void;
  onFinish: () => void;
  onRecord: (on: boolean) => void;
  onOpenStep: (flowId: string, index: number) => void;
  /** Só rascunhos mudam. */
  onChange: (flow: FlowDefinition) => void;
  onRemove: (flowId: string) => void;
  /** Desfaz o apagar. */
  onRestore: (flow: FlowDefinition) => void;
  onDuplicate: (flowId: string) => void;
};

/**
 * Faixa no alto da lateral enquanto o editor grava e a aba Fluxos não está à
 * vista: diz que cada tela aberta vira passo, e leva de volta ao editor.
 */
export function RecordingBar({
  flow,
  onBack,
  onPause,
}: {
  flow: FlowDefinition;
  onBack: () => void;
  onPause: () => void;
}) {
  const f = useLabels().flows;
  return (
    <div className="ds-flow-recording" role="status">
      <span className="ds-flow-recording__dot" aria-hidden="true" />
      <span className="ds-flow-recording__text">
        <span className="ds-flow-recording__title">{f.recording(flow.title)}</span>
        <span className="ds-item__hint">{f.stepsSoFar(flow.steps.length)}</span>
      </span>
      <button type="button" className="ds-btn ds-btn--small" onClick={onBack}>
        {f.backToFlow}
      </button>
      <button type="button" className="ds-btn ds-btn--icon ds-btn--small" {...tip(f.pause)} onClick={onPause}>
        <Icon name="pause" />
      </button>
    </div>
  );
}

export function FlowsPanel({
  registry,
  handoff,
  ...props
}: FlowsTabProps & { registry: Registry; handoff: HandoffScope | undefined }) {
  const editing = props.editing ? props.flows.find((flow) => flow.id === props.editing) : undefined;
  if (editing) return <FlowEditor registry={registry} handoff={handoff} flow={editing} {...props} />;
  return <FlowList registry={registry} handoff={handoff} {...props} />;
}

/* ------------------------------------------------------------- copiar */

/** Copia o código de um fluxo e diz como foi; sem permissão, mostra o código. */
function useCopyCode() {
  const [copied, setCopied] = useState<{ id: string; ok: boolean }>();
  useEffect(() => {
    if (!copied?.ok) return;
    const timer = window.setTimeout(() => setCopied(undefined), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async (flow: FlowDefinition) => {
    try {
      await navigator.clipboard.writeText(flowToCode(flow));
      setCopied({ id: flow.id, ok: true });
    } catch {
      // Sem acesso à área de transferência: o código aparece para copiar à mão.
      setCopied({ id: flow.id, ok: false });
    }
  };
  return { copied, copy };
}

function CopyResult({ flow, ok }: { flow: FlowDefinition; ok: boolean }) {
  const f = useLabels().flows;
  return (
    <>
      <p className="ds-field__hint ds-flow__notice" role="status">
        {ok ? f.copied : f.copyFailed}
      </p>
      {!ok && (
        <textarea
          className="ds-input ds-flow__code"
          readOnly
          aria-label={f.copyCode}
          value={flowToCode(flow)}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------- lista */

function FlowList({
  registry,
  handoff,
  flows,
  activeFlow,
  activeStep,
  onNew,
  onEdit,
  onOpenStep,
  onRemove,
  onRestore,
  onDuplicate,
}: FlowsTabProps & { registry: Registry; handoff: HandoffScope | undefined }) {
  const labels = useLabels();
  const f = labels.flows;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [removed, setRemoved] = useState<FlowDefinition>();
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
    <div className="ds-flows">
      <button type="button" className="ds-btn ds-btn--block ds-flows__new" onClick={onNew}>
        <Icon name="plus" />
        <span>{f.newFlow}</span>
      </button>

      {removed && (
        <p className="ds-flow__undo" role="status">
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

      {flows.length === 0 && <p className="ds-empty">{f.empty}</p>}

      {flows.map((flow) => {
        const draft = isDraft(flow);
        const isCollapsed = collapsed.has(flow.id);
        const actions: MenuAction[] = draft
          ? [
              { icon: "edit", label: f.edit, run: () => onEdit(flow.id) },
              {
                icon: "code",
                label: f.copyCode,
                disabled: flow.steps.length === 0,
                run: () => void copy(flow),
              },
              { icon: "copy", label: f.duplicate, run: () => onDuplicate(flow.id) },
              {
                icon: "trash",
                label: f.remove,
                run: () => {
                  onRemove(flow.id);
                  setRemoved(flow);
                },
              },
            ]
          : [
              { icon: "copy", label: f.duplicate, run: () => onDuplicate(flow.id) },
              { icon: "code", label: f.copyCode, run: () => void copy(flow) },
            ];
        return (
          <section key={flow.id} className="ds-group-section ds-flow">
            <ActionsMenu label={f.actions(flow.title)} actions={actions} />
            <button
              type="button"
              className="ds-group-section__head ds-flow__toggle"
              aria-expanded={!isCollapsed}
              aria-label={labels.sidebar.toggleGroup(flow.title)}
              onClick={() => toggle(flow.id)}
            >
              <Icon name="chevron" size={12} />
              <span className="ds-group-section__title">{flow.title}</span>
              {draft && <span className="ds-tag">{f.draft}</span>}
              <span className="ds-count ds-tag">{flow.steps.length}</span>
            </button>

            {!isCollapsed &&
              (flow.steps.length === 0 ? (
                <p className="ds-empty">{f.noSteps}</p>
              ) : (
                <ol className="ds-items ds-flow__steps">
                  {flow.steps.map((step, index) => {
                    const name = screenName(step.route);
                    return (
                      <li key={index}>
                        <button
                          type="button"
                          className="ds-item ds-item--stacked"
                          aria-current={flow.id === activeFlow && index === activeStep ? "true" : undefined}
                          disabled={!name}
                          onClick={() => onOpenStep(flow.id, index)}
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

            {copied?.id === flow.id && <CopyResult flow={flow} ok={copied.ok} />}
          </section>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- menu */

type MenuAction = { icon: IconName; label: string; run: () => void; disabled?: boolean };

/**
 * O menu de ações de um fluxo: um botão "⋯" e uma lista de ações com texto.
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

function FlowEditor({
  registry,
  handoff,
  flow,
  recording,
  onFinish,
  onRecord,
  onChange,
}: FlowsTabProps & { registry: Registry; handoff: HandoffScope | undefined; flow: FlowDefinition }) {
  const f = useLabels().flows;
  const { copied, copy } = useCopyCode();
  const screens = registry.screensFor({ handoff });
  const screenName = (route: string) => screens.find((screen) => screen.id === route)?.name;
  const nameRef = useRef<HTMLInputElement>(null);

  // Ao abrir, o foco vai para o nome, selecionado: digitar já troca o nome
  // provisório.
  useEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [flow.id]);

  const changeSteps = (steps: FlowStep[]) => onChange({ ...flow, steps });
  const move = (index: number, by: -1 | 1) => {
    const steps = [...flow.steps];
    const [step] = steps.splice(index, 1);
    if (!step) return;
    steps.splice(index + by, 0, step);
    changeSteps(steps);
  };

  return (
    <div
      className="ds-flow-editor"
      onKeyDown={(event) => {
        // Esc fora de um campo conclui, como o botão de voltar.
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if ((event.target as HTMLElement).closest("input, textarea, select")) return;
        event.preventDefault();
        onFinish();
      }}
    >
      <div className="ds-flow-editor__top">
        <button type="button" className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet" {...tip(f.back)} onClick={onFinish}>
          <Icon name="back" />
        </button>
        <span className="ds-flow-editor__kicker">{f.editingDraft}</span>
      </div>

      <label className="ds-field">
        <span className="ds-field__label">{f.titleField}</span>
        <input
          ref={nameRef}
          className="ds-input"
          value={flow.title}
          onChange={(event) => onChange({ ...flow, title: event.target.value })}
        />
      </label>

      <div className="ds-flow-rec" data-on={recording ? "true" : undefined}>
        <div className="ds-flow-rec__line">
          <span className="ds-flow-recording__dot" aria-hidden="true" />
          <span className="ds-flow-recording__title" role="status">
            {recording ? f.recordingOn : f.recordingOff}
          </span>
          <button type="button" className="ds-btn ds-btn--small" aria-pressed={recording} onClick={() => onRecord(!recording)}>
            <Icon name={recording ? "pause" : "record"} />
            <span>{recording ? f.pause : f.record}</span>
          </button>
        </div>
        <p className="ds-flow-rec__hint">{recording ? f.recordingHint : f.pausedHint}</p>
      </div>

      <div className="ds-flow-editor__section">
        <span className="ds-field__label">{f.steps}</span>
        {flow.steps.length === 0 ? (
          <p className="ds-empty ds-flow-editor__empty">{recording ? f.noStepsRecording : f.noSteps}</p>
        ) : (
          <ol className="ds-flow-steps">
            {flow.steps.map((step, index) => {
              const name = screenName(step.route);
              // O cenário diz em que estado a tela abre; igual ao nome da tela, não diz nada.
              const scenarioTitle = step.scenario ? registry.scenario(step.scenario)?.title : undefined;
              const scenario = scenarioTitle !== name ? scenarioTitle : undefined;
              const number = index + 1;
              return (
                <li key={index} className="ds-flow-step">
                  <span className="ds-flow-step__n" aria-hidden="true">
                    {number}
                  </span>
                  <div className="ds-flow-step__main">
                    <div className="ds-flow-step__line">
                      {/* O número está na bolinha e na ordem da lista: o nome vai sem ele. */}
                      <span className="ds-flow-step__name">{name ?? f.missingScreen(step.route)}</span>
                      <span className="ds-flow-step__tools" role="group" aria-label={f.stepActions(number)}>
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
                          disabled={index === flow.steps.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <Icon name="down" />
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn--icon ds-btn--small ds-btn--quiet"
                          {...tip(f.removeStep(number))}
                          onClick={() => changeSteps(flow.steps.filter((_, at) => at !== index))}
                        >
                          <Icon name="close" />
                        </button>
                      </span>
                    </div>
                    {scenario && <span className="ds-item__hint">{scenario}</span>}
                    {index > 0 && (
                      <input
                        className="ds-input ds-flow-step__via"
                        value={step.via ?? ""}
                        placeholder={f.viaPlaceholder}
                        aria-label={f.viaField(number)}
                        onChange={(event) => {
                          const via = event.target.value;
                          changeSteps(flow.steps.map((item, at) => (at === index ? { ...item, via: via || undefined } : item)));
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
              if (route) changeSteps([...flow.steps, { route }]);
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

      {copied && <CopyResult flow={flow} ok={copied.ok} />}

      <div className="ds-flow-editor__footer">
        <button type="button" className="ds-btn ds-btn--primary" onClick={onFinish}>
          {f.done}
        </button>
        <button type="button" className="ds-btn" disabled={flow.steps.length === 0} onClick={() => void copy(flow)}>
          <Icon name="code" />
          <span>{f.copyCode}</span>
        </button>
      </div>
    </div>
  );
}
