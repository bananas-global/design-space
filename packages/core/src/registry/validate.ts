/**
 * Validação em runtime do contrato de cenário (E2).
 *
 * Existe porque tipo de TypeScript desaparece no build: uma fixture inexistente
 * ou uma persona escrita errada só apareceria como tela vazia no preview, que é
 * exatamente o tipo de erro que corrói a confiança no ambiente. Aqui ela
 * aparece como problema nomeado, no painel e no CI.
 *
 * Sem dependência de schema externo de propósito: o contrato é pequeno, e o
 * motor precisa ficar pequeno e neutro (Princípio 6).
 */

import {
  NETWORK_STATES,
  type ComponentControlGroup,
  type Control,
  type ControlGroup,
  type ProductDefinition,
  type RouteDefinition,
  type Scenario,
} from "../types/index.js";
import { resolveRoute, screenHref } from "../router/index.js";
import { ANY_CONTROL_VALUE } from "../controls/params.js";

export type ValidationIssue = {
  level: "error" | "warning";
  /** Onde o problema está: `scenario:requests.approve-blocked`. */
  where: string;
  message: string;
};

const ID_PATTERN = /^[a-z0-9]+([.\-][a-z0-9]+)*$/;
/** Id de controle: vai para a URL como `c.<id>`, então sem espaço nem `=`/`&`. */
const CONTROL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Valida um cenário isolado: forma, não referências. Referências dependem do
 * produto inteiro e são checadas em {@link validateProduct}.
 */
export function validateScenario(scenario: Scenario, index?: number): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const where = isNonEmptyString(scenario?.id)
    ? `scenario:${scenario.id}`
    : `scenario[${index ?? "?"}]`;

  const err = (message: string) => issues.push({ level: "error", where, message });
  const warn = (message: string) => issues.push({ level: "warning", where, message });

  if (!isNonEmptyString(scenario?.id)) {
    err("`id` é obrigatório.");
  } else if (!ID_PATTERN.test(scenario.id)) {
    err(
      "`id` deve ser minúsculo, em kebab-case, com pontos opcionais: `requests.approve-blocked` ou `approve-blocked`.",
    );
  }

  if (!isNonEmptyString(scenario?.title)) {
    err("`title` é obrigatório e deve usar o vocabulário do negócio.");
  }

  if (!isNonEmptyString(scenario?.route)) {
    err("`route` é obrigatório.");
  } else if (!scenario.route.startsWith("/")) {
    err("`route` deve começar com `/`.");
  }

  if (scenario?.persona !== undefined && !isNonEmptyString(scenario.persona)) {
    err("`persona`, quando informada, deve ser o id de uma persona registrada.");
  }
  if (!isNonEmptyString(scenario?.fixture)) {
    err("`fixture` é obrigatório. O padrão do ambiente é dado sintético (D-05).");
  }

  if (scenario?.components !== undefined && !Array.isArray(scenario.components)) {
    err("`components`, quando informado, deve ser uma lista de ids de componente.");
  }

  if (scenario?.network && !NETWORK_STATES.includes(scenario.network)) {
    err(`\`network\` deve ser um de: ${NETWORK_STATES.join(", ")}.`);
  }

  if (!scenario?.expected?.length) {
    warn(
      "Sem `expected`, o cenário não vira caso verificável no handoff — é tela bonita sem critério (risco: prototype theater).",
    );
  }

  return issues;
}

/**
 * Valida o produto inteiro: forma de cada cenário mais integridade das
 * referências entre cenário, persona, fixture, regra e rota.
 */
export function validateProduct(product: ProductDefinition): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (level: ValidationIssue["level"], where: string, message: string) =>
    issues.push({ level, where, message });

  const personaIds = new Set(product.personas?.map((p) => p.id) ?? []);
  const fixtureIds = new Set(product.fixtures?.map((f) => f.id) ?? []);
  const ruleIds = new Set(product.rules?.map((r) => r.id) ?? []);
  const scenarioIds = new Set<string>();

  if (!isNonEmptyString(product.id)) push("error", "product", "`id` é obrigatório.");
  if (!isNonEmptyString(product.name)) push("error", "product", "`name` é obrigatório.");
  // Um produto que é só catálogo de componentes e layouts não precisa de rota:
  // o preview de componente renderiza sem roteamento. Sem rota, o problema só
  // existe quando há cenário que precisa abrir uma tela.
  if (!product.routes?.length && product.scenarios?.length) {
    push("error", "product", "`routes` está vazio: nenhum cenário conseguirá renderizar.");
  }

  if (product.defaultPersona !== undefined && !personaIds.has(product.defaultPersona)) {
    push(
      "error",
      "product",
      `\`defaultPersona\` aponta para persona não registrada: \`${product.defaultPersona}\`.`,
    );
  }

  if ("modules" in (product as object)) {
    push(
      "warning",
      "product",
      "`modules` foi removido na 0.8.0 e é ignorado: cada rota é uma tela, e os cenários da rota são as variações dela.",
    );
  }

  const routePaths = new Set<string>();
  for (const [index, route] of (product.routes ?? []).entries()) {
    const where = `route:${route?.path ?? index}`;
    if (!isNonEmptyString(route?.path)) {
      push("error", where, "`path` é obrigatório.");
      continue;
    }
    if (!route.path.startsWith("/")) push("error", where, "`path` deve começar com `/`.");
    if (routePaths.has(route.path)) {
      push("error", where, `\`path\` duplicado: ${route.path}. Cada rota é uma tela.`);
    }
    routePaths.add(route.path);
    if (typeof route.screen !== "function" && typeof route.screen !== "object") {
      push("error", where, "`screen` é obrigatório.");
    }
    if (route.name !== undefined && !isNonEmptyString(route.name)) {
      push("warning", where, "`name` vazio: a tela aparece com o título do primeiro cenário.");
    }
    if (route.group !== undefined && !isNonEmptyString(route.group)) {
      push("warning", where, "`group` vazio: a tela aparece fora de qualquer fluxo.");
    }
    if (route.expected !== undefined && !Array.isArray(route.expected)) {
      push("error", where, "`expected`, quando informado, deve ser uma lista de frases.");
    }
    if (route.components !== undefined && !Array.isArray(route.components)) {
      push("error", where, "`components`, quando informado, deve ser uma lista de ids de componente.");
    }
    if (route.controls !== undefined) {
      if (!Array.isArray(route.controls)) {
        push("error", where, "`controls`, quando informado, deve ser uma lista de grupos de controles.");
      } else {
        validateControlGroups(route.controls, where, push);
      }
    }
  }

  const componentIds = new Set<string>();
  for (const [index, component] of (product.components ?? []).entries()) {
    const where = `component:${component?.id ?? index}`;
    if (!isNonEmptyString(component?.id)) {
      push("error", where, "`id` é obrigatório.");
    } else if (!ID_PATTERN.test(component.id)) {
      push("error", where, "`id` deve ser minúsculo em kebab-case ou usar pontos para agrupamento.");
    } else if (componentIds.has(component.id)) {
      push("error", where, `\`id\` duplicado: ${component.id}.`);
    } else {
      componentIds.add(component.id);
    }
    if (!isNonEmptyString(component?.name)) push("error", where, "`name` é obrigatório.");
    if (typeof component?.preview !== "function" && typeof component?.preview !== "object") {
      push("error", where, "`preview` é obrigatório.");
    }
    if (component?.groupTags !== undefined) {
      if (!Array.isArray(component.groupTags) || !component.groupTags.every(isNonEmptyString)) {
        push("error", where, "`groupTags`, quando informado, deve ser uma lista de textos não vazios.");
      }
    }
    if (component?.source !== undefined && typeof component.source !== "string") {
      push("error", where, "`source`, quando informado, é texto livre.");
    }
    if (component?.implementation !== undefined) {
      const references = Array.isArray(component.implementation)
        ? component.implementation
        : [component.implementation];
      if (references.some((reference) => typeof reference !== "function" && (typeof reference !== "object" || reference === null))) {
        push(
          "error",
          where,
          "`implementation`, quando informado, é o componente React real (ou uma lista deles), não o nome.",
        );
      }
    }

    const componentFixtureIds = new Set<string>();
    for (const [fixtureIndex, fixture] of (component?.fixtures ?? []).entries()) {
      const fixtureWhere = `${where}/fixture:${fixture?.id ?? fixtureIndex}`;
      if (!isNonEmptyString(fixture?.id)) {
        push("error", fixtureWhere, "`id` da fixture do componente é obrigatório.");
      } else if (!ID_PATTERN.test(fixture.id)) {
        push(
          "error",
          fixtureWhere,
          `Id de fixture do componente inválido: \`${fixture.id}\`. Use minúsculas em kebab-case.`,
        );
      } else if (componentFixtureIds.has(fixture.id)) {
        push("error", fixtureWhere, `Id de fixture do componente duplicado: \`${fixture.id}\`.`);
      } else {
        componentFixtureIds.add(fixture.id);
      }
      if (!isNonEmptyString(fixture?.label)) {
        push("error", fixtureWhere, "`label` da fixture do componente é obrigatório.");
      }
      if (!fixture || !("data" in fixture)) {
        push("error", fixtureWhere, "`data` da fixture do componente é obrigatório.");
      }
    }
    if (component?.defaultFixture && !componentFixtureIds.has(component.defaultFixture)) {
      push(
        "error",
        where,
        `\`defaultFixture\` aponta para fixture inexistente: \`${component.defaultFixture}\`.`,
      );
    }
    if (component?.controls !== undefined) {
      if (!Array.isArray(component.controls)) {
        push("error", where, "`controls`, quando informado, deve ser uma lista de controles.");
      } else {
        validateComponentControls(component.controls, where, push);
      }
    }
  }

  // Referências das rotas ao catálogo: só aviso, como em `Scenario.components`.
  for (const route of product.routes ?? []) {
    if (!isNonEmptyString(route?.path)) continue;
    const where = `route:${route.path}`;
    validateRouteParams(product, route, where, push);
    for (const component of Array.isArray(route.components) ? route.components : []) {
      if (!componentIds.has(component)) {
        push(
          "warning",
          where,
          `Componente não registrado: \`${component}\`. Ele não aparece em "Componentes usados".`,
        );
      }
    }
    for (const group of Array.isArray(route.controls) ? route.controls : []) {
      if (group?.component !== undefined && !componentIds.has(group.component)) {
        push(
          "warning",
          `${where}/group:${group.id}`,
          `Componente não registrado: \`${group.component}\`. O grupo aparece sem link para o catálogo.`,
        );
      }
    }
  }

  for (const [index, scenario] of (product.scenarios ?? []).entries()) {
    issues.push(...validateScenario(scenario, index));

    const where = `scenario:${scenario?.id ?? index}`;

    if (scenario?.id) {
      if (scenarioIds.has(scenario.id)) {
        push("error", where, `\`id\` duplicado: ${scenario.id}.`);
      }
      scenarioIds.add(scenario.id);
    }

    if (scenario?.persona && !personaIds.has(scenario.persona)) {
      push("error", where, `Persona não registrada: \`${scenario.persona}\`.`);
    }
    if (scenario?.fixture && !fixtureIds.has(scenario.fixture)) {
      push("error", where, `Fixture não registrada: \`${scenario.fixture}\`.`);
    }
    for (const rule of scenario?.rules ?? []) {
      if (!ruleIds.has(rule)) {
        push("error", where, `Regra não registrada: \`${rule}\`.`);
      }
    }
    for (const component of Array.isArray(scenario?.components) ? scenario.components : []) {
      if (!componentIds.has(component)) {
        push(
          "warning",
          where,
          `Componente não registrado: \`${component}\`. Ele não aparece em "Componentes usados".`,
        );
      }
    }
    if (scenario?.controls !== undefined) {
      if (!scenario.controls || typeof scenario.controls !== "object" || Array.isArray(scenario.controls)) {
        push("error", where, "`controls`, quando informado, é um objeto de id do controle → valor.");
      } else if (scenario.route) {
        const match = resolveRoute(product.routes ?? [], scenario.route.split("?")[0] ?? scenario.route);
        const groups = Array.isArray(match?.definition.controls) ? match!.definition.controls : [];
        const controls = new Map(
          groups.flatMap((group) => (Array.isArray(group?.controls) ? group.controls : [])).map((control) => [
            control?.id,
            control,
          ]),
        );
        for (const [id, value] of Object.entries(scenario.controls)) {
          const control = controls.get(id);
          if (!control) {
            push(
              "error",
              where,
              `Controle \`${id}\` não existe na tela \`${match?.definition.path ?? scenario.route}\`.`,
            );
          } else if (!(control.options ?? []).some((option) => option?.value === value)) {
            push(
              "error",
              where,
              `Valor \`${value}\` não é opção do controle \`${id}\`. Opções: ${(control.options ?? [])
                .map((option) => `\`${option?.value}\``)
                .join(", ")}.`,
            );
          }
        }
      }
    }
    if (scenario?.route && !matchesAnyRoute(scenario.route, product)) {
      push(
        "error",
        where,
        `Rota \`${scenario.route}\` não casa com nenhuma rota declarada. O deep link abriria a tela de rota inexistente.`,
      );
    }
  }

  const defaultSource = product.dataSources?.default;
  if (defaultSource && defaultSource !== "fixtures") {
    const adapterIds = new Set(product.dataSources?.adapters?.map((a) => a.id) ?? []);
    if (!adapterIds.has(defaultSource)) {
      push("error", "product", `\`dataSources.default\` aponta para adapter inexistente: \`${defaultSource}\`.`);
    }
    push(
      "warning",
      "product",
      "A fonte padrão não é `fixtures`. O padrão do ambiente é dado sintético e determinístico (D-05); API real entra como adapter opcional, com justificativa.",
    );
  }

  issues.push(...validateWalkthroughs(product));

  return issues;
}

/**
 * Forma dos grupos de controles de uma rota. Ids de grupo e de controle são
 * únicos na tela — o id do controle vira `c.<id>` na URL, e dois controles com o
 * mesmo id disputariam o mesmo parâmetro.
 */
function validateControlGroups(
  groups: ControlGroup[],
  routeWhere: string,
  push: (level: ValidationIssue["level"], where: string, message: string) => void,
): void {
  const groupIds = new Set<string>();
  const controlIds = new Set<string>();
  for (const [index, group] of groups.entries()) {
    const where = `${routeWhere}/group:${group?.id ?? index}`;
    if (!isNonEmptyString(group?.id)) {
      push("error", where, "`id` do grupo de controles é obrigatório.");
    } else if (groupIds.has(group.id)) {
      push("error", where, `\`id\` de grupo duplicado na tela: \`${group.id}\`.`);
    } else {
      groupIds.add(group.id);
    }
    if (!isNonEmptyString(group?.title)) push("error", where, "`title` do grupo é obrigatório.");
    if (!Array.isArray(group?.controls)) {
      push("error", where, "`controls` do grupo deve ser uma lista.");
      continue;
    }
    validateControls(group.controls, where, controlIds, "na tela", push);
  }
}

/**
 * Forma dos controles de um componente do catálogo: controles soltos e grupos,
 * na mesma lista. O id de grupo é único entre os grupos do componente; o id de
 * controle, no componente inteiro, dentro ou fora de grupo — é ele que vira
 * `c.<id>` na URL. Um grupo não contém outro.
 */
function validateComponentControls(
  items: (Control | ComponentControlGroup)[],
  componentWhere: string,
  push: (level: ValidationIssue["level"], where: string, message: string) => void,
): void {
  const groupIds = new Set<string>();
  const controlIds = new Set<string>();
  for (const [index, item] of items.entries()) {
    if (!looksLikeControlGroup(item)) {
      validateControls([item as Control], componentWhere, controlIds, "no componente", push, index);
      continue;
    }
    const group = item as ComponentControlGroup;
    const where = `${componentWhere}/group:${isNonEmptyString(group.id) ? group.id : index}`;
    if ("options" in group) {
      push(
        "error",
        where,
        "O item tem `options` e `controls`: ou é um controle, ou é um grupo de controles.",
      );
      continue;
    }
    if (!isNonEmptyString(group.id)) {
      push("error", where, "`id` do grupo de controles é obrigatório.");
    } else if (groupIds.has(group.id)) {
      push("error", where, `\`id\` de grupo duplicado no componente: \`${group.id}\`.`);
    } else {
      groupIds.add(group.id);
    }
    if (!isNonEmptyString(group.title)) push("error", where, "`title` do grupo é obrigatório.");
    if (group.matrix !== undefined && typeof group.matrix !== "boolean") {
      push("error", where, "`matrix`, quando informado, é `true` ou `false`.");
    }
    if (!Array.isArray(group.controls)) {
      push("error", where, "`controls` do grupo deve ser uma lista.");
      continue;
    }
    if (group.controls.length === 0) {
      push("warning", where, "Grupo sem controles: ele não aparece no painel.");
      continue;
    }
    for (const [controlIndex, control] of group.controls.entries()) {
      if (looksLikeControlGroup(control)) {
        push(
          "error",
          `${where}/control:${(control as { id?: string })?.id ?? controlIndex}`,
          "Um grupo de controles não contém outro grupo.",
        );
        continue;
      }
      validateControls([control], where, controlIds, "no componente", push, controlIndex);
    }
  }
}

/**
 * Um item de `ComponentPreview.controls` que se declara grupo: traz `controls`,
 * ou traz `title` sem `options`. Mais largo que o teste do registro de
 * propósito, para o grupo malformado receber a mensagem de grupo.
 */
function looksLikeControlGroup(item: unknown): boolean {
  if (!item || typeof item !== "object") return false;
  return "controls" in item || ("title" in item && !("options" in item));
}

/**
 * Forma de uma lista de controles — os de um grupo da tela ou os de um
 * componente do catálogo. `controlIds` acumula os ids já vistos no mesmo escopo
 * (a tela inteira, ou o componente), e `scope` diz qual é ele na mensagem.
 * `firstIndex` é a posição do primeiro controle na lista de quem chama, para a
 * mensagem de um controle sem id apontar o lugar certo.
 */
function validateControls(
  controls: Control[],
  where: string,
  controlIds: Set<string>,
  scope: "na tela" | "no componente",
  push: (level: ValidationIssue["level"], where: string, message: string) => void,
  firstIndex = 0,
): void {
  for (const [offset, control] of controls.entries()) {
    const controlIndex = firstIndex + offset;
    const controlWhere = `${where}/control:${control?.id ?? controlIndex}`;
    if (!isNonEmptyString(control?.id)) {
      push("error", controlWhere, "`id` do controle é obrigatório.");
    } else if (!CONTROL_ID_PATTERN.test(control.id)) {
      push(
        "error",
        controlWhere,
        `Id de controle inválido: \`${control.id}\`. Use letras, números, \`-\`, \`_\` ou \`.\`, sem espaço: ele vira \`c.<id>\` na URL.`,
      );
    } else if (controlIds.has(control.id)) {
      push("error", controlWhere, `\`id\` de controle duplicado ${scope}: \`${control.id}\`.`);
    } else {
      controlIds.add(control.id);
    }
    if (!isNonEmptyString(control?.label)) push("error", controlWhere, "`label` do controle é obrigatório.");
    const options = Array.isArray(control?.options) ? control.options : [];
    if (options.length === 0) {
      push("error", controlWhere, "`options` precisa de ao menos uma opção.");
      continue;
    }
    const values = new Set<string>();
    for (const option of options) {
      if (!isNonEmptyString(option?.value)) {
        push("error", controlWhere, "Toda opção precisa de `value`.");
      } else if (scope === "no componente" && option.value === ANY_CONTROL_VALUE) {
        push(
          "error",
          controlWhere,
          `\`${ANY_CONTROL_VALUE}\` é reservado: na URL, \`c.<id>=${ANY_CONTROL_VALUE}\` é "todos os valores" do controle. Use outro \`value\` na opção.`,
        );
      } else if (values.has(option.value)) {
        push("error", controlWhere, `Opção duplicada: \`${option.value}\`.`);
      } else {
        values.add(option.value);
      }
      if (!isNonEmptyString(option?.label)) {
        push("error", controlWhere, `A opção \`${option?.value ?? "?"}\` precisa de \`label\`.`);
      }
    }
    // Num componente, `default: "*"` é válido: o controle abre em "todos os valores".
    const opensOnAny = scope === "no componente" && control.default === ANY_CONTROL_VALUE;
    if (control.default !== undefined && !opensOnAny && !values.has(control.default)) {
      push(
        "error",
        controlWhere,
        `\`default\` não é uma das opções: \`${control.default}\`. Opções: ${[...values]
          .map((value) => `\`${value}\``)
          .join(", ")}.`,
      );
    }
  }
}

/**
 * Exemplos de parâmetro de uma rota. O motor abre a tela sem cenário no `href`
 * montado com eles; sem exemplo e sem cenário que cubra a rota, a tela abriria
 * no caminho literal (`/requests/:id`), e isso é aviso.
 */
function validateRouteParams(
  product: ProductDefinition,
  route: RouteDefinition,
  where: string,
  push: (level: ValidationIssue["level"], where: string, message: string) => void,
): void {
  const names = route.path
    .split("/")
    .filter((segment) => segment.startsWith(":") || segment === "*")
    .map((segment) => (segment === "*" ? "*" : segment.slice(1)));
  const params = route.params;
  if (params !== undefined && (!params || typeof params !== "object" || Array.isArray(params))) {
    push("error", where, "`params`, quando informado, é um objeto de nome do parâmetro → valor de exemplo.");
    return;
  }
  const examples = params ?? {};
  for (const [name, value] of Object.entries(examples)) {
    if (!names.includes(name)) {
      push("warning", where, `\`params.${name}\` não é parâmetro de \`${route.path}\` e é ignorado.`);
    } else if (!isNonEmptyString(value)) {
      push("warning", where, `\`params.${name}\` vazio: a tela abre com \`:${name}\` literal.`);
    }
  }

  const missing = names.filter((name) => name !== "*" && !isNonEmptyString(examples[name]));
  if (missing.length > 0) {
    const covered = (product.scenarios ?? []).some(
      (scenario) =>
        isNonEmptyString(scenario?.route) &&
        resolveRoute(product.routes ?? [], scenario.route.split("?")[0] ?? scenario.route)?.definition.path ===
          route.path,
    );
    if (!covered) {
      push(
        "warning",
        where,
        `Sem exemplo para ${missing.map((name) => `\`:${name}\``).join(", ")} e sem cenário na rota: a tela abre no caminho literal \`${route.path}\`. Declare \`params: { ${missing.map((name) => `${name}: "…"`).join(", ")} }\`.`,
      );
    }
    return;
  }

  // Com todos os exemplos, o caminho montado precisa cair nesta mesma rota — um
  // exemplo igual a um segmento literal de outra rota abriria a outra tela.
  if (names.length > 0) {
    const href = screenHref(route.path, examples);
    const match = resolveRoute(product.routes ?? [], href);
    if (match && match.definition.path !== route.path) {
      push(
        "warning",
        where,
        `Os exemplos de \`params\` montam \`${href}\`, que abre a rota \`${match.definition.path}\`, não esta.`,
      );
    }
  }
}

function matchesAnyRoute(route: string, product: ProductDefinition): boolean {
  const path = route.split("?")[0] ?? route;
  return (product.routes ?? []).some((definition) => matchPathShape(definition.path, path));
}

/**
 * Casamento de forma de rota, usado pela validação. O casamento com extração de
 * parâmetros vive em `router/`; aqui só interessa "existe rota compatível".
 */
function matchPathShape(pattern: string, path: string): boolean {
  const patternSegments = pattern.split("/").filter(Boolean);
  const pathSegments = path.split("/").filter(Boolean);

  for (const [index, segment] of patternSegments.entries()) {
    if (segment === "*") return true;
    const actual = pathSegments[index];
    if (actual === undefined) return false;
    if (segment.startsWith(":")) continue;
    if (segment !== actual) return false;
  }

  return patternSegments.length === pathSegments.length;
}

/**
 * Caminhos (`product.walkthroughs`): id único, título, ao menos um passo, e
 * cada passo numa rota declarada, com cenário que é variação dela.
 */
function validateWalkthroughs(product: ProductDefinition): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (product.walkthroughs === undefined) return issues;
  if (!Array.isArray(product.walkthroughs)) {
    issues.push({ level: "error", where: "product", message: "`walkthroughs` precisa ser uma lista." });
    return issues;
  }
  const routes = new Set((product.routes ?? []).map((route) => route.path));
  const scenarios = new Map((product.scenarios ?? []).map((scenario) => [scenario.id, scenario]));
  const ids = new Set<string>();
  for (const [index, walkthrough] of product.walkthroughs.entries()) {
    const where = `walkthrough:${walkthrough?.id ?? index}`;
    const err = (message: string) => issues.push({ level: "error", where, message });
    if (!isNonEmptyString(walkthrough?.id)) err("`id` é obrigatório.");
    else if (ids.has(walkthrough.id)) err(`\`id\` duplicado: ${walkthrough.id}.`);
    else ids.add(walkthrough.id);
    if (!isNonEmptyString(walkthrough?.title)) err("`title` é obrigatório.");
    if (!Array.isArray(walkthrough?.steps) || walkthrough.steps.length === 0) {
      issues.push({ level: "warning", where, message: "Caminho sem passos: não aparece no canvas." });
      continue;
    }
    for (const [stepIndex, step] of walkthrough.steps.entries()) {
      const at = `${where}/step:${stepIndex + 1}`;
      if (!isNonEmptyString(step?.route) || !routes.has(step.route)) {
        issues.push({ level: "error", where: at, message: `Rota não declarada: \`${String(step?.route)}\`.` });
        continue;
      }
      if (step.scenario !== undefined) {
        const scenario = scenarios.get(step.scenario);
        const path = scenario?.route.split("?")[0] ?? "";
        if (!scenario) {
          issues.push({ level: "error", where: at, message: `Cenário não registrado: \`${step.scenario}\`.` });
        } else if (resolveRoute(product.routes ?? [], path)?.definition.path !== step.route) {
          issues.push({
            level: "error",
            where: at,
            message: `O cenário \`${step.scenario}\` não é uma variação de \`${step.route}\`.`,
          });
        }
      }
    }
  }
  return issues;
}

/** `true` quando existe pelo menos uma violação de nível `error`. */
export function hasErrors(issues: ValidationIssue[]): boolean {
  return issues.some((issue) => issue.level === "error");
}

/** Formata as violações para saída de terminal, usada no CI e em testes. */
export function formatIssues(issues: ValidationIssue[]): string {
  if (issues.length === 0) return "Nenhum problema encontrado.";
  return issues
    .map((issue) => `${issue.level === "error" ? "✖" : "▲"} ${issue.where}\n  ${issue.message}`)
    .join("\n");
}
