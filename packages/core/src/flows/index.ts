/**
 * Fluxos desenhados: uma sequência de telas, na ordem em que alguém passa por
 * elas, com o que leva de uma à outra. Funções puras — sem DOM nem React.
 *
 * Um fluxo nasce de dois jeitos. O produto declara em `ProductDefinition.flows`,
 * e aí ele é de todos. Ou alguém cria na aba Fluxos — gravando a navegação ou
 * montando à mão —, e ele fica no navegador como rascunho até virar código:
 * `flowToCode` escreve a declaração para colar no repositório do produto.
 */

import type { Registry } from "../registry/index.js";
import { matchPath } from "../router/index.js";
import type { FlowDefinition, FlowStep } from "../types/index.js";

/* ---------------------------------------------------------------- passos */

/**
 * O passo que o endereço aberto representa: a tela, os parâmetros que não são
 * os de exemplo, o cenário quando ele é da tela e os controles que a URL pede.
 * `undefined` quando o endereço não é uma tela (um componente, por exemplo).
 */
export function stepFromLocation(
  registry: Registry,
  input: { path: string; scenario: string | undefined; component: string | undefined; controls: Record<string, string> },
): FlowStep | undefined {
  if (input.component) return undefined;
  const screen = registry.screenForPath(input.path);
  if (!screen) return undefined;
  const scenario = registry.scenario(input.scenario);
  const ownScenario = scenario && registry.screenOf(scenario)?.id === screen.id ? scenario : undefined;

  const step: FlowStep = { route: screen.id };
  const actual = matchPath(screen.id, input.path) ?? {};
  // O que o passo abriria sem `params`: o caminho do cenário, ou os exemplos da rota.
  const base = ownScenario ? (matchPath(screen.id, ownScenario.route) ?? {}) : (screen.route.params ?? {});
  const params = Object.fromEntries(Object.entries(actual).filter(([name, value]) => base[name] !== value));
  if (Object.keys(params).length > 0) step.params = params;
  if (ownScenario) step.scenario = ownScenario.id;
  if (Object.keys(input.controls).length > 0) step.controls = { ...input.controls };
  return step;
}

/** Dois passos que abrem a mesma coisa. O rótulo da seta (`via`) não conta. */
export function sameStep(a: FlowStep, b: FlowStep): boolean {
  return (
    a.route === b.route &&
    (a.scenario ?? "") === (b.scenario ?? "") &&
    sameRecord(a.params, b.params) &&
    sameRecord(a.controls, b.controls)
  );
}

/**
 * Se o endereço aberto é este passo: a mesma tela, o cenário do passo (quando
 * ele fixa um) e os parâmetros que ele fixa. Controles não contam — mexer num
 * controle continua sendo estar no passo. `loose` não olha o cenário: é como se
 * segue quem anda pelo fluxo dentro da UI, que chega à tela sem cenário.
 */
export function stepMatches(
  registry: Registry,
  step: FlowStep,
  input: { path: string; scenario: string | undefined },
  loose = false,
): boolean {
  const screen = registry.screenForPath(input.path);
  if (!screen || screen.id !== step.route) return false;
  if (!loose && step.scenario && step.scenario !== input.scenario) return false;
  if (step.params) {
    const actual = matchPath(screen.id, input.path) ?? {};
    for (const [name, value] of Object.entries(step.params)) if (actual[name] !== value) return false;
  }
  return true;
}

/**
 * O passo aberto de um fluxo. `hint` é o passo que a URL diz (a partir de 0):
 * vale quando o endereço é a tela dele, mesmo noutro cenário, e é o que separa
 * duas passagens pela mesma tela. Sem ele, ou quando ele não é mais a tela
 * aberta, vale o primeiro passo que casa por inteiro.
 */
export function openStepOf(
  registry: Registry,
  flow: FlowDefinition,
  input: { path: string; scenario: string | undefined },
  hint?: number,
): number | undefined {
  const hinted = hint === undefined ? undefined : flow.steps[hint];
  if (hinted && stepMatches(registry, hinted, input, true)) return hint;
  const index = flow.steps.findIndex((step) => stepMatches(registry, step, input));
  return index === -1 ? undefined : index;
}

/**
 * Para qual passo foi quem, no passo `from`, navegou até o endereço: o
 * seguinte, se é aquela tela; senão o próximo depois dele que é; senão
 * qualquer um. O cenário não conta: a UI do produto não navega por cenário.
 */
export function nextStepOf(
  registry: Registry,
  flow: FlowDefinition,
  from: number,
  input: { path: string; scenario: string | undefined },
): number | undefined {
  const matches = (index: number) => {
    const step = flow.steps[index];
    return step !== undefined && stepMatches(registry, step, input, true);
  };
  for (let index = from + 1; index < flow.steps.length; index += 1) if (matches(index)) return index;
  for (let index = 0; index <= from; index += 1) if (matches(index)) return index;
  return undefined;
}

/* ------------------------------------------------------------ quadros */

/** Id do quadro de um passo no canvas de fluxos. */
export function flowItemId(flowId: string, index: number): string {
  return `${flowId}:${index}`;
}

/** O fluxo e o passo de um id de quadro. */
export function parseFlowItemId(id: string): { flow: string; index: number } | undefined {
  const at = id.lastIndexOf(":");
  if (at <= 0) return undefined;
  const index = Number(id.slice(at + 1));
  if (!Number.isInteger(index) || index < 0) return undefined;
  return { flow: id.slice(0, at), index };
}

/* ---------------------------------------------------------- rascunhos */

/** Prefixo do id de um fluxo que só existe no navegador. */
export const DRAFT_PREFIX = "draft-";

export function isDraft(flow: Pick<FlowDefinition, "id">): boolean {
  return flow.id.startsWith(DRAFT_PREFIX);
}

/** Chave dos rascunhos de um produto no `localStorage`. */
export function flowDraftsKey(productId: string): string {
  return `ds:flows:${productId}`;
}

/** Um id de rascunho que ainda não existe. */
export function newDraftId(existing: readonly string[]): string {
  const taken = new Set(existing);
  for (let n = 1; ; n += 1) {
    const id = `${DRAFT_PREFIX}${n}`;
    if (!taken.has(id)) return id;
  }
}

/** Os rascunhos guardados, descartando o que não tem a forma de um fluxo. */
export function parseFlowDrafts(raw: string | undefined): FlowDefinition[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const drafts: FlowDefinition[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const { id, title, steps } = item as Record<string, unknown>;
    if (typeof id !== "string" || !id.startsWith(DRAFT_PREFIX) || typeof title !== "string") continue;
    if (!Array.isArray(steps)) continue;
    drafts.push({ id, title, steps: steps.flatMap((step) => parseStep(step)) });
  }
  return drafts;
}

export function serializeFlowDrafts(drafts: readonly FlowDefinition[]): string {
  return JSON.stringify(drafts);
}

function parseStep(value: unknown): FlowStep[] {
  if (!value || typeof value !== "object") return [];
  const { route, params, scenario, controls, via } = value as Record<string, unknown>;
  if (typeof route !== "string" || route.length === 0) return [];
  const step: FlowStep = { route };
  const ownParams = stringRecord(params);
  const ownControls = stringRecord(controls);
  if (ownParams) step.params = ownParams;
  if (typeof scenario === "string" && scenario) step.scenario = scenario;
  if (ownControls) step.controls = ownControls;
  if (typeof via === "string" && via.trim()) step.via = via;
  return [step];
}

/* --------------------------------------------------------- para o código */

/**
 * A declaração do fluxo, para colar em `ProductDefinition.flows`. O id sai do
 * título: o de rascunho é só do navegador.
 */
export function flowToCode(flow: FlowDefinition): string {
  const lines = ["{", `  id: ${JSON.stringify(flowSlug(flow.title))},`, `  title: ${JSON.stringify(flow.title)},`];
  if (flow.description) lines.push(`  description: ${JSON.stringify(flow.description)},`);
  lines.push("  steps: [");
  for (const step of flow.steps) {
    const parts = [`route: ${JSON.stringify(step.route)}`];
    if (step.params) parts.push(`params: ${recordToCode(step.params)}`);
    if (step.scenario) parts.push(`scenario: ${JSON.stringify(step.scenario)}`);
    if (step.controls) parts.push(`controls: ${recordToCode(step.controls)}`);
    if (step.via) parts.push(`via: ${JSON.stringify(step.via)}`);
    lines.push(`    { ${parts.join(", ")} },`);
  }
  lines.push("  ],", "},");
  return lines.join("\n");
}

/** Um id estável a partir do título: minúsculo, sem acento, com hífens. */
export function flowSlug(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "fluxo";
}

function recordToCode(record: Record<string, string>): string {
  const entries = Object.entries(record).map(
    ([key, value]) => `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${JSON.stringify(value)}`,
  );
  return `{ ${entries.join(", ")} }`;
}

function stringRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function sameRecord(a: Record<string, string> | undefined, b: Record<string, string> | undefined): boolean {
  const left = Object.entries(a ?? {});
  const right = b ?? {};
  return left.length === Object.keys(right).length && left.every(([key, value]) => right[key] === value);
}
