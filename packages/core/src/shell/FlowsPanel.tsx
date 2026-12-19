/**
 * A aba Fluxos da lateral: os fluxos desenhados — os que o produto declara e os
 * rascunhos deste navegador — com os passos de cada um.
 *
 * Um fluxo novo nasce gravando: "Novo fluxo" cria um rascunho e cada tela que
 * se abre depois disso vira um passo, até parar. Um rascunho também se monta à
 * mão — nome, o que leva de um passo ao outro, a ordem, tirar e pôr telas — e
 * vira código com "Copiar código", para colar em `ProductDefinition.flows`. Os
 * declarados não se editam aqui: são do repositório; duplicar faz um rascunho.
 */

import { useEffect, useState } from "react";
import type { FlowDefinition, FlowStep, HandoffScope } from "../types/index.js";
import type { Registry } from "../registry/index.js";
import { flowToCode, isDraft } from "../flows/index.js";
import { Icon } from "./icons.js";
import { useLabels } from "./labels.js";
import { tip } from "./Tip.js";

/** Quanto tempo o aviso de código copiado fica à vista, em ms. */
const COPIED_MS = 4000;

export type FlowsTabProps = {
  /** Declarados primeiro, rascunhos depois. */
  flows: FlowDefinition[];
  activeFlow: string | undefined;
  /** O passo aberto do fluxo ativo, a partir de 0. */
  activeStep: number | undefined;
  /** O rascunho que está sendo gravado. */
  recording: string | undefined;
  onNew: () => void;
  onRecord: (flowId: string) => void;
  onStop: () => void;
  onOpenStep: (flowId: string, index: number) => void;
  /** Só rascunhos mudam. */
  onChange: (flow: FlowDefinition) => void;
  onRemove: (flowId: string) => void;
  onDuplicate: (flowId: string) => void;
};

/** Faixa no alto da lateral enquanto um fluxo grava: vale em qualquer aba. */
export function RecordingBar({ flow, onStop }: { flow: FlowDefinition; onStop: () => void }) {
  const f = useLabels().flows;
  return (
    <div className="ds-flow-recording" role="status">
      <span className="ds-flow-recording__dot" aria-hidden="true" />
      <span className="ds-flow-recording__text">
        <span className="ds-flow-recording__title">{f.recording(flow.title)}</span>
        <span className="ds-item__hint">{f.recordingHint}</span>
      </span>
      <button type="button" className="ds-btn ds-btn--icon" {...tip(f.stop)} onClick={onStop}>
        <Icon name="stop" />
      </button>
    </div>
  );
}

export function FlowsPanel({
  registry,
  handoff,
  flows,
  activeFlow,
  activeStep,
  recording,
  onNew,
  onRecord,
  onStop,
  onOpenStep,
  onChange,
  onRemove,
  onDuplicate,
}: FlowsTabProps & { registry: Registry; handoff: HandoffScope | undefined }) {
  const labels = useLabels();
  const f = labels.flows;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [editing, setEditing] = useState<string>();
  const [copied, setCopied] = useState<{ id: string; ok: boolean }>();
  const screens = registry.screensFor({ handoff });
  const screenName = (route: string) => screens.find((screen) => screen.id === route)?.name;

  useEffect(() => {
    if (!copied?.ok) return;
    const timer = window.setTimeout(() => setCopied(undefined), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (flow: FlowDefinition) => {
    try {
      await navigator.clipboard.writeText(flowToCode(flow));
      setCopied({ id: flow.id, ok: true });
    } catch {
      // Sem permissão para a área de transferência: o código aparece para
      // copiar à mão.
      setCopied({ id: flow.id, ok: false });
    }
  };

  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const changeSteps = (flow: FlowDefinition, steps: FlowStep[]) => onChange({ ...flow, steps });
  const move = (flow: FlowDefinition, index: number, by: -1 | 1) => {
    const steps = [...flow.steps];
    const [step] = steps.splice(index, 1);
    if (!step) return;
    steps.splice(index + by, 0, step);
    changeSteps(flow, steps);
  };

  return (
    <div className="ds-flows">
      <button
        type="button"
        className="ds-btn ds-btn--block ds-flows__new"
        disabled={recording !== undefined}
        onClick={onNew}
      >
        <Icon name="record" />
        <span>{f.newFlow}</span>
      </button>

      {flows.length === 0 && <p className="ds-empty">{f.empty}</p>}

      {flows.map((flow) => {
        const draft = isDraft(flow);
        const isCollapsed = collapsed.has(flow.id);
        const isEditing = draft && editing === flow.id;
        const isRecording = recording === flow.id;
        return (
          <section key={flow.id} className="ds-group-section ds-flow" data-recording={isRecording ? "true" : undefined}>
            <button
              type="button"
              className="ds-group-section__head"
              aria-expanded={!isCollapsed}
              aria-label={labels.sidebar.toggleGroup(flow.title)}
              onClick={() => toggle(flow.id)}
            >
              <Icon name="chevron" size={12} />
              <span className="ds-group-section__title">{flow.title}</span>
              {draft && <span className="ds-tag">{f.draft}</span>}
              <span className="ds-count ds-tag">{flow.steps.length}</span>
            </button>

            {!isCollapsed && (
              <div className="ds-flow__body">
                <div className="ds-flow__actions" role="group" aria-label={f.actions(flow.title)}>
                  {draft ? (
                    <>
                      <button
                        type="button"
                        className="ds-btn ds-btn--icon"
                        aria-pressed={isEditing}
                        {...tip(isEditing ? f.done : f.edit)}
                        onClick={() => setEditing(isEditing ? undefined : flow.id)}
                      >
                        <Icon name={isEditing ? "check" : "edit"} />
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn--icon"
                        {...tip(isRecording ? f.stop : f.recordMore)}
                        disabled={recording !== undefined && !isRecording}
                        onClick={() => (isRecording ? onStop() : onRecord(flow.id))}
                      >
                        <Icon name={isRecording ? "stop" : "record"} />
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn--icon"
                        {...tip(f.copyCode)}
                        disabled={flow.steps.length === 0}
                        onClick={() => void copy(flow)}
                      >
                        <Icon name="code" />
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn--icon"
                        {...tip(f.remove)}
                        onClick={() => onRemove(flow.id)}
                      >
                        <Icon name="trash" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="ds-btn ds-btn--icon"
                      {...tip(f.duplicate)}
                      onClick={() => onDuplicate(flow.id)}
                    >
                      <Icon name="copy" />
                    </button>
                  )}
                </div>

                {copied?.id === flow.id && (
                  <p className="ds-field__hint" role="status">
                    {copied.ok ? f.copied : f.copyFailed}
                  </p>
                )}
                {copied?.id === flow.id && !copied.ok && (
                  <textarea
                    className="ds-input ds-flow__code"
                    readOnly
                    aria-label={f.copyCode}
                    value={flowToCode(flow)}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                )}

                {isEditing && (
                  <label className="ds-field ds-flow__title-field">
                    <span className="ds-field__label">{f.titleField}</span>
                    <input
                      className="ds-input"
                      value={flow.title}
                      onChange={(event) => onChange({ ...flow, title: event.target.value })}
                    />
                  </label>
                )}

                {flow.steps.length === 0 ? (
                  <p className="ds-empty">{f.noSteps}</p>
                ) : (
                  <ol className="ds-items ds-flow__steps">
                    {flow.steps.map((step, index) => {
                      const name = screenName(step.route);
                      const label = name ? f.stepName(index + 1, name) : f.missingScreen(step.route);
                      if (isEditing) {
                        return (
                          <li key={index} className="ds-flow__edit">
                            <span className="ds-item__title">{label}</span>
                            {index > 0 && (
                              <input
                                className="ds-input"
                                value={step.via ?? ""}
                                placeholder={f.viaPlaceholder}
                                aria-label={f.viaField(index + 1)}
                                onChange={(event) => {
                                  const via = event.target.value;
                                  changeSteps(
                                    flow,
                                    flow.steps.map((item, at) => (at === index ? { ...item, via: via || undefined } : item)),
                                  );
                                }}
                              />
                            )}
                            <span className="ds-group" role="group" aria-label={label}>
                              <button
                                type="button"
                                className="ds-btn ds-btn--icon"
                                {...tip(f.moveUp(index + 1))}
                                disabled={index === 0}
                                onClick={() => move(flow, index, -1)}
                              >
                                <Icon name="up" />
                              </button>
                              <button
                                type="button"
                                className="ds-btn ds-btn--icon"
                                {...tip(f.moveDown(index + 1))}
                                disabled={index === flow.steps.length - 1}
                                onClick={() => move(flow, index, 1)}
                              >
                                <Icon name="down" />
                              </button>
                              <button
                                type="button"
                                className="ds-btn ds-btn--icon"
                                {...tip(f.removeStep(index + 1))}
                                onClick={() => changeSteps(flow, flow.steps.filter((_, at) => at !== index))}
                              >
                                <Icon name="close" />
                              </button>
                            </span>
                          </li>
                        );
                      }
                      return (
                        <li key={index}>
                          <button
                            type="button"
                            className="ds-item ds-item--stacked"
                            aria-current={flow.id === activeFlow && index === activeStep ? "true" : undefined}
                            disabled={!name}
                            onClick={() => onOpenStep(flow.id, index)}
                          >
                            <span className="ds-item__title">{label}</span>
                            {step.via && <span className="ds-item__hint">{step.via}</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {isEditing && (
                  <label className="ds-field ds-flow__add">
                    <span className="ds-field__label">{f.addStep}</span>
                    <span className="ds-select-wrap">
                      <select
                        className="ds-select"
                        value=""
                        onChange={(event) => {
                          const route = event.target.value;
                          if (route) changeSteps(flow, [...flow.steps, { route }]);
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
                  </label>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
