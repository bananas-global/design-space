/**
 * Lateral direita: Variações e Informações.
 *
 * Variações responde "em que situação esta tela está?" — no topo o contexto
 * (persona, rede, tema, idioma, fonte de dados), depois um bloco por grupo de
 * controles da tela e, por último, os cenários como atalhos para combinações.
 * Com um componente do catálogo aberto, o contexto é só tema e idioma, e o bloco
 * dele traz as fixtures e um campo por controle; se o componente agrupa
 * controles, cada grupo é um bloco próprio, embaixo. O campo é um select, ou um
 * toggle quando os valores do controle são `false` e `true`. Informações responde "o que eu
 * preciso saber para implementar?" — rota, intenção, comportamento esperado,
 * regras e de onde vem cada componente no sistema real, com o texto pronto para
 * o PR.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ANY_CONTROL_VALUE } from "../controls/params.js";
import {
  componentControlInitial,
  componentControlsOf,
  componentMatrixControlsOf,
  controlDefault,
  isComponentControlGroup,
  groupTagsOf,
  normalizeSearch,
  scenarioMatchesControls,
  type ComponentFixtureResolution,
  type Registry,
  type ScreenNode,
} from "../registry/index.js";
import {
  NETWORK_STATES,
  type ComponentPreview,
  type Control,
  type ControlsState,
  type NetworkState,
  type PanelTab,
  type Scenario,
} from "../types/index.js";
import { Icon, type IconName } from "./icons.js";
import { useLabels } from "./labels.js";
import { Resizer } from "./Resizer.js";
import { SearchField } from "./SearchField.js";
import { onTabListKeyDown } from "./tabs.js";
import { TIP_ATTRIBUTE, tip } from "./Tip.js";

export type PanelProps = {
  registry: Registry;
  controls: ControlsState;
  screen: ScreenNode | undefined;
  /** Cenário ativo quando ele é variação da tela aberta. */
  variation: Scenario | undefined;
  component: ComponentPreview | undefined;
  componentFixture: ComponentFixtureResolution;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onOpenScenario: (scenarioId: string) => void;
  onOpenComponent: (componentId: string) => void;
  /** Abre uma tela sem cenário, no `href` dela (com os exemplos de `route.params`). */
  onOpenScreen?: (screenId: string) => void;
  onChange: (patch: Partial<ControlsState>) => void;
  /** Fora do fluxo, por cima do centro: janela estreita. */
  floating?: boolean;
  /** Só vale com `floating`: o painel está à vista. */
  open?: boolean;
  /** Pede para aparecer: o atalho do filtro com o painel fechado. */
  onReveal?: () => void;
  width: number;
  onResize: (width: number) => void;
  onResizeStart: () => void;
  onResizeEnd: () => void;
};

export function Panel(props: PanelProps) {
  const { tab, onTab, width, onResize, onResizeStart, onResizeEnd, floating = false, open = true, onReveal } = props;
  const labels = useLabels().panel;
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const bodyId = `${id}-body`;
  const [empty, setEmpty] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const onToggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const filtering = query.trim().length > 0;

  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isFilterShortcut(event)) return;
      event.preventDefault();
      // Fechado, primeiro aparece; o foco vai para o filtro quando ele abre.
      onRevealRef.current?.();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Ao abrir por cima do centro, o foco entra no painel, pelo filtro.
  useEffect(() => {
    if (floating && open) searchRef.current?.focus();
  }, [floating, open]);

  // O filtro age sobre o que já está renderizado: cada linha filtrável some se
  // o texto dela não casa, e uma seção some quando todas as linhas somem.
  useLayoutEffect(() => {
    setEmpty(applyFilter(bodyRef.current, query));
  });

  return (
    <aside
      className="ds-panel"
      aria-label={labels.region}
      style={{ width }}
      data-floating={floating ? "true" : undefined}
      hidden={floating && !open}
    >
      <Resizer
        side="right"
        label={labels.resize}
        value={width}
        onChange={onResize}
        onStart={onResizeStart}
        onEnd={onResizeEnd}
      />
      <SearchField
        inputRef={searchRef}
        value={query}
        onChange={setQuery}
        placeholder={labels.searchPlaceholder}
        label={labels.searchLabel}
        shortcut={labels.searchShortcut}
        clearLabel={labels.searchClear}
      />
      <div className="ds-tabs" role="tablist" aria-label={labels.tabs} onKeyDown={onTabListKeyDown}>
        <button
          type="button"
          role="tab"
          id={`${id}-variations`}
          className="ds-tab"
          aria-selected={tab === "variations"}
          aria-controls={bodyId}
          tabIndex={tab === "variations" ? 0 : -1}
          {...{ [TIP_ATTRIBUTE]: tab === "variations" ? undefined : labels.variationsTab }}
          onClick={() => onTab("variations")}
        >
          <Icon name="variations" />
          <span className="ds-tab__label">{labels.variationsTab}</span>
        </button>
        <button
          type="button"
          role="tab"
          id={`${id}-info`}
          className="ds-tab"
          aria-selected={tab === "info"}
          aria-controls={bodyId}
          tabIndex={tab === "info" ? 0 : -1}
          {...{ [TIP_ATTRIBUTE]: tab === "info" ? undefined : labels.infoTab }}
          onClick={() => onTab("info")}
        >
          <Icon name="info" />
          <span className="ds-tab__label">{labels.infoTab}</span>
        </button>
      </div>
      <div
        className="ds-panel__body ds-scroll"
        role="tabpanel"
        id={bodyId}
        aria-labelledby={`${id}-${tab}`}
        ref={bodyRef}
      >
        {tab === "variations" ? (
          <Variations {...props} collapsed={collapsed} onToggle={onToggle} filtering={filtering} />
        ) : (
          <Info {...props} />
        )}
        {empty && <p className="ds-empty">{labels.noMatch(query)}</p>}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------ variações */

type BlockState = {
  collapsed: Set<string>;
  onToggle: (id: string) => void;
  filtering: boolean;
};

function Variations({
  registry,
  controls,
  screen,
  variation,
  component,
  componentFixture,
  onOpenScenario,
  onOpenComponent,
  onChange,
}: PanelProps & BlockState) {
  const labels = useLabels();
  const p = labels.panel;

  const product = registry.product;
  const modes = product.theme?.modes ?? [];
  const locales = product.theme?.locales ?? [];
  // Tema e idioma valem para tela e para componente; persona, rede e fonte de
  // dados são da situação de uma tela.
  const appearance = (
    <>
      {modes.length > 1 && (
        <Select
          label={p.theme}
          value={controls.themeMode ?? modes[0]!}
          options={modes.map((mode) => ({ value: mode, label: mode }))}
          onChange={(value) => onChange({ themeMode: value })}
        />
      )}
      {locales.length > 1 && (
        <Select
          label={p.locale}
          value={controls.locale ?? locales[0]!}
          options={locales.map((locale) => ({ value: locale, label: locale }))}
          onChange={(value) => onChange({ locale: value })}
        />
      )}
    </>
  );

  if (component) {
    const fixtures = component.fixtures ?? [];
    const own = componentControlsOf(component);
    const hasContext = modes.length > 1 || locales.length > 1;
    const hasVariations = fixtures.length > 0 || own.length > 0;
    if (!hasVariations && !hasContext) return <p className="ds-empty">{p.noComponentVariations}</p>;
    const current = componentFixture.fixture;
    // Todo controle de componente tem, além das opções dele, "todos os
    // valores". O que o preview mostra sai só dos campos: tudo em "todos" é a
    // matriz completa, alguns fixados é a matriz filtrada, todos fixados é uma
    // combinação só.
    const componentValues = Object.fromEntries(
      own.map((control) => [
        control.id,
        controls.componentControls?.[control.id] ?? componentControlInitial(control),
      ]),
    );
    // A ação da seção do componente solta os controles da matriz — os de fora
    // de grupo e os de grupo sem `matrix: false` — e fica desabilitada quando
    // eles já estão soltos. Os de um grupo fora da matriz ficam onde estão, e
    // ela não olha para eles.
    const inMatrix = componentMatrixControlsOf(component);
    const fullMatrix = inMatrix.every((control) => componentValues[control.id] === ANY_CONTROL_VALUE);
    // Um controle é um campo, na seção do componente ou na de um grupo.
    const field = (control: Control) => (
      <ControlField
        key={control.id}
        control={control}
        value={componentValues[control.id]!}
        allowAny
        onChange={(value) => onChange({ componentControls: { ...componentValues, [control.id]: value } })}
      />
    );
    // Fora de grupo, o controle fica na seção do componente, com as fixtures.
    // Cada grupo é uma seção própria, embaixo, na ordem declarada.
    const items = Array.isArray(component.controls) ? component.controls : [];
    const loose = items.filter((item): item is Control => Boolean(item) && !isComponentControlGroup(item));
    const groups = items.filter(isComponentControlGroup).filter((group) => group.controls.length > 0);
    return (
      <div className="ds-vcards">
        {componentFixture.didFallback && componentFixture.requestedId && current && (
          <p className="ds-notice">{p.fixtureFallback(componentFixture.requestedId, current.id)}</p>
        )}
        {hasContext && <Card title={p.context}>{appearance}</Card>}
        {hasVariations ? (
          <>
            <Card
              title={component.name}
              hint={current?.description}
              action={
                inMatrix.length > 0
                  ? {
                      icon: "grid",
                      label: p.matrix,
                      disabled: fullMatrix,
                      onClick: () =>
                        onChange({
                          componentControls: {
                            ...componentValues,
                            ...Object.fromEntries(inMatrix.map((control) => [control.id, ANY_CONTROL_VALUE])),
                          },
                        }),
                    }
                  : undefined
              }
            >
              {(fixtures.length > 0 || loose.length > 0) && (
                <>
                  {fixtures.length > 0 && (
                    <Select
                      label={p.componentVariations}
                      value={current?.id ?? ""}
                      options={fixtures.map((fixture) => ({ value: fixture.id, label: fixture.label }))}
                      onChange={(value) => onChange({ fixture: value })}
                    />
                  )}
                  {loose.map(field)}
                </>
              )}
            </Card>
            {groups.map((group) => (
              <Card key={group.id} title={group.title} hint={group.note}>
                {group.controls.map(field)}
              </Card>
            ))}
          </>
        ) : (
          <p className="ds-empty">{p.noComponentVariations}</p>
        )}
      </div>
    );
  }

  if (!screen) return <p className="ds-empty">{p.nothingSelected}</p>;

  const variations = screen.variations;
  const adapters = product.dataSources?.adapters ?? [];
  const values = controls.screenControls ?? {};
  // O atalho fica destacado enquanto a combinação atual ainda é a dele.
  const highlighted = variation && scenarioMatchesControls(variation, values) ? variation : undefined;
  const setControl = (id: string, value: string) =>
    onChange({ screenControls: { ...values, [id]: value } });

  return (
    <div className="ds-vcards">
      <Card title={p.context}>
        <Select
          label={p.persona}
          value={controls.persona ?? ""}
          options={[
            // Com persona padrão, "nenhuma" não é uma situação possível.
            ...(registry.defaultPersona ? [] : [{ value: "", label: p.none }]),
            ...product.personas.map((persona) => ({ value: persona.id, label: persona.name })),
          ]}
          onChange={(value) => onChange({ persona: value || undefined })}
        />
        <Select
          label={p.network}
          value={controls.network}
          options={NETWORK_STATES.map((state) => ({ value: state, label: labels.network[state] }))}
          onChange={(value) => onChange({ network: value as NetworkState })}
        />
        {appearance}
        {adapters.length > 0 && (
          <Select
            label={p.dataSource}
            value={controls.dataSource ?? "fixtures"}
            options={[
              { value: "fixtures", label: p.fixturesOption },
              ...adapters.map((adapter) => ({ value: adapter.id, label: adapter.label })),
            ]}
            onChange={(value) => onChange({ dataSource: value })}
          />
        )}
      </Card>

      {screen.controls.map((group) => {
        const linked = registry.component(group.component);
        return (
          <Card
            key={group.id}
            title={group.title}
            hint={group.note}
            link={linked ? { label: p.openComponent(linked.name), onOpen: () => onOpenComponent(linked.id) } : undefined}
          >
            {group.controls.map((control) => (
              <ControlField
                key={control.id}
                control={control}
                value={values[control.id] ?? controlDefault(control)}
                onChange={(value) => setControl(control.id, value)}
              />
            ))}
          </Card>
        );
      })}

      {variations.length > 0 && (
        <Card title={p.shortcuts}>
          <ul className="ds-items" aria-label={p.variationsList}>
            {variations.map((item) => (
              <li key={item.id} data-ds-filter>
                <button
                  type="button"
                  className="ds-item"
                  title={item.intent}
                  aria-current={highlighted?.id === item.id ? "true" : undefined}
                  onClick={() => onOpenScenario(item.id)}
                >
                  <span className="ds-item__title">{item.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/**
 * Seção do painel Variações (a classe ainda se chama cartão): o título numa
 * linha só e, embaixo, os campos. Sem moldura — a caixa aqui é o select. No
 * cabeçalho, à direita, cabem uma ação em texto, que age sobre os campos da
 * seção, e uma seta discreta para o componente no catálogo. A nota do grupo
 * fica no `title` do título — contexto sob demanda, sem ocupar o painel. Fica
 * no título, e não no cabeçalho inteiro, para não aparecer junto com a dica
 * dos botões ao lado. Sem campo nenhum, a seção é só o cabeçalho: é o caso do
 * componente que pôs todos os controles em grupos e não tem fixture.
 */
function Card({
  title,
  hint,
  link,
  action,
  children,
}: {
  title: string;
  hint?: string;
  link?: { label: string; onOpen: () => void };
  action?: { icon?: IconName; label: string; disabled?: boolean; onClick: () => void };
  /** Sem filhos, a seção é só o cabeçalho. */
  children?: ReactNode;
}) {
  return (
    <section className="ds-vcard" data-ds-filter-group>
      <header className="ds-vcard__head">
        <h3
          className="ds-vcard__title ds-section__title"
          data-ds-filter-title
          title={hint ? `${title} — ${hint}` : title}
        >
          {title}
        </h3>
        {action && (
          <button
            type="button"
            className="ds-btn ds-vcard__action"
            data-ds-filter
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.icon && <Icon name={action.icon} size={14} />}
            {action.label}
          </button>
        )}
        {link && (
          <button
            type="button"
            className="ds-btn ds-btn--icon ds-vcard__link"
            {...tip(link.label)}
            onClick={link.onOpen}
          >
            <Icon name="arrow-up-right" size={14} />
          </button>
        )}
      </header>
      {children ? <div className="ds-vcard__body">{children}</div> : null}
    </section>
  );
}

/**
 * Controle booleano: as opções são exatamente `false` e `true`, em qualquer
 * ordem. É a regra inteira do toggle — o produto não configura nada, e o rótulo
 * das opções não conta. Ver a decisão 0024.
 */
function isBooleanControl(control: Control): boolean {
  const values = (control.options ?? []).map((option) => option.value);
  return values.length === 2 && values.includes("false") && values.includes("true");
}

/** Um controle declarado pelo produto: toggle quando é booleano, senão select. */
function ControlField({
  control,
  value,
  allowAny = false,
  onChange,
}: {
  control: Control;
  value: string;
  /** Controle de componente: também pode estar em "todos os valores". */
  allowAny?: boolean;
  onChange: (value: string) => void;
}) {
  const p = useLabels().panel;
  if (isBooleanControl(control)) {
    return <Toggle control={control} value={value} allowAny={allowAny} onChange={onChange} />;
  }
  const options = control.options ?? [];
  return (
    <Select
      label={control.label}
      hint={control.description}
      value={value}
      options={allowAny ? [{ value: ANY_CONTROL_VALUE, label: p.matrixAny }, ...options] : options}
      onChange={onChange}
    />
  );
}

/**
 * Controle booleano numa linha só: o rótulo à esquerda e, à direita, o valor em
 * texto e o toggle. Em "todos os valores" o toggle fica no meio, com um traço.
 *
 * - É `checkbox`, e não `switch`: `switch` não tem estado misto, e o papel não
 *   pode mudar conforme o valor.
 * - Do meio, o clique liga (`true`), como numa caixa de seleção mista: quem
 *   clica quer ver o componente com a propriedade, e o próximo clique desliga.
 * - A volta para "todos os valores" é o próprio texto do valor. Ele é um botão
 *   ao lado do toggle, fora do `<label>`, com nome próprio. Como deixa de ser
 *   botão depois do clique, o foco passa para o toggle.
 */
function Toggle({
  control,
  value,
  allowAny,
  onChange,
}: {
  control: Control;
  value: string;
  allowAny: boolean;
  onChange: (value: string) => void;
}) {
  const p = useLabels().panel;
  const id = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { label, description, options } = control;
  const mixed = allowAny && value === ANY_CONTROL_VALUE;
  const text = mixed ? p.matrixAnyShort : (options.find((option) => option.value === value)?.label ?? value);
  // O select tem todas as opções no DOM, e o filtro as acha; aqui só o valor
  // atual está à vista, então as outras vão no texto do filtro.
  const filterText = [...(allowAny ? [p.matrixAny] : []), ...options.map((option) => option.label)].join(" ");
  return (
    <div className="ds-vcard__toggle" data-ds-filter data-ds-filter-text={filterText}>
      <label className="ds-field__label" htmlFor={id} title={description ? `${label} — ${description}` : label}>
        {label}
      </label>
      {allowAny && !mixed ? (
        <button
          type="button"
          className="ds-toggle__value ds-toggle__value--release"
          {...tip(p.matrixRelease(label, text))}
          onClick={() => {
            toggleRef.current?.focus();
            onChange(ANY_CONTROL_VALUE);
          }}
        >
          {text}
        </button>
      ) : (
        <span className="ds-toggle__value">{text}</span>
      )}
      <button
        ref={toggleRef}
        type="button"
        role="checkbox"
        id={id}
        className="ds-toggle"
        aria-checked={mixed ? "mixed" : value === "true"}
        onClick={() => onChange(value === "true" ? "false" : "true")}
      >
        <span className="ds-toggle__track" />
      </button>
    </div>
  );
}

/**
 * Select com o rótulo visível em cima dele: no Contexto, no cartão de um
 * componente do catálogo e nos cartões de grupo de uma tela. O
 * valor sozinho não diz de que é — "Sucesso", "md", "Todas" —, e dois selects
 * de um mesmo grupo podem ter opções parecidas. O rótulo também é o nome do
 * select para o leitor de tela, entra na dica com a `description` e é
 * alcançado pelo filtro do painel.
 *
 * A seta é o chevron do chrome, por cima do select sem a seta do navegador.
 */
function Select({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="ds-vcard__field" data-ds-filter title={hint ? `${label} — ${hint}` : label}>
      <span className="ds-field__label">{label}</span>
      <span className="ds-select-wrap">
        <select className="ds-select" value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevron" size={14} />
      </span>
    </label>
  );
}

/**
 * Mantido por compatibilidade com a 0.9.0: o painel não tem mais botões
 * segmentados. Controle é select, ou toggle quando é booleano.
 */
export function isSegmentedControl(control: Control): boolean {
  const options = control.options ?? [];
  const total = options.reduce((sum, option) => sum + option.label.length, 0);
  return options.length > 0 && options.length <= 4 && total <= 24;
}

/* --------------------------------------------------------- informações */

function Info({
  registry,
  controls,
  screen,
  variation,
  component,
  onOpenScenario,
  onOpenComponent,
  onOpenScreen,
}: PanelProps) {
  const labels = useLabels();
  const i = labels.info;

  if (component) {
    const usages = registry.usagesOf(component.id, { handoff: controls.handoff });
    const own = componentControlsOf(component);
    const groupTags = groupTagsOf(component);
    return (
      <div className="ds-info">
        <Section title={i.component}>
          <Definition term={i.name}>{component.name}</Definition>
          <Definition term={i.id}>
            <code>{component.id}</code>
          </Definition>
          {(component.group || groupTags.length > 0) && (
            <Definition term={i.group}>
              <span className="ds-tagged">
                {component.group}
                {groupTags.map((tag) => (
                  <span key={tag} className="ds-tag">
                    {tag}
                  </span>
                ))}
              </span>
            </Definition>
          )}
          {component.description && <Definition term={i.description}>{component.description}</Definition>}
          {component.source && (
            <Definition term={i.source}>
              <code>{component.source}</code>
            </Definition>
          )}
        </Section>
        {own.length > 0 && (
          <Section title={i.controls}>
            <ControlValues
              controls={own}
              values={controls.componentControls ?? {}}
              initial={componentControlInitial}
              any={labels.panel.matrixAny}
            />
          </Section>
        )}
        <Section title={i.usedIn}>
          {usages.length === 0 ? (
            <p className="ds-muted">{i.notUsed}</p>
          ) : (
            <ul className="ds-links">
              {usages.map((usage) => {
                const target =
                  usage.variations.find((item) => item.components?.includes(component.id)) ??
                  usage.variations[0];
                return (
                  <li key={usage.id} data-ds-filter>
                    <button
                      type="button"
                      className="ds-link"
                      onClick={() => (target ? onOpenScenario(target.id) : onOpenScreen?.(usage.id))}
                    >
                      {usage.name}
                    </button>
                    <code className="ds-muted">{usage.id}</code>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    );
  }

  if (!screen) return <p className="ds-empty">{labels.panel.nothingSelected}</p>;

  const components = variation
    ? registry.componentsOfScreen(screen, variation)
    : registry.componentsOfScreen(screen);
  const persona = registry.persona(controls.persona ?? variation?.persona);
  const rules = registry.rulesOf(variation);
  const values = controls.screenControls ?? {};
  const expected = variation?.expected?.length ? variation.expected : screen.route.expected;

  return (
    <div className="ds-info">
      <Section title={i.screen}>
        <Definition term={i.name}>{screen.name}</Definition>
        <Definition term={i.route}>
          <code>{screen.route.path}</code>
        </Definition>
        {screen.group && <Definition term={i.flow}>{screen.group}</Definition>}
        {screen.description && <Definition term={i.description}>{screen.description}</Definition>}
        <List term={i.expected} items={expected} />
      </Section>

      {screen.controls.length > 0 && (
        <Section title={i.controls}>
          {screen.controls.map((group) => (
            <ControlValues key={group.id} controls={group.controls} values={values} />
          ))}
        </Section>
      )}

      {variation && (
        <Section title={i.variation}>
          <Definition term={i.name}>{variation.title}</Definition>
          <Definition term={i.id}>
            <code>{variation.id}</code>
          </Definition>
          {persona && <Definition term={i.persona}>{persona.name}</Definition>}
          {variation.intent && <Definition term={i.intent}>{variation.intent}</Definition>}
          <List term={i.preconditions} items={variation.preconditions} />
          <List term={i.actions} items={variation.actions} />
          <List term={i.rules} items={rules.map((rule) => rule.statement)} />
          {variation.ticket && (
            <Definition term={i.ticket}>
              <code>{variation.ticket}</code>
            </Definition>
          )}
        </Section>
      )}

      {components.length > 0 && (
        <Section title={i.components}>
          <ul className="ds-links">
            {components.map((item) => (
              <li key={item.id} data-ds-filter>
                <button type="button" className="ds-link" onClick={() => onOpenComponent(item.id)}>
                  {item.name}
                </button>
                {item.source && <code className="ds-muted">{item.source}</code>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** Cada controle com o valor atual e o parâmetro de URL que o reproduz. */
function ControlValues({
  controls,
  values,
  initial = controlDefault,
  any,
}: {
  controls: Control[];
  values: Record<string, string>;
  /** Valor de um controle sem valor no estado. */
  initial?: (control: Control) => string;
  /** Texto de "todos os valores"; só os controles de componente têm. */
  any?: string;
}) {
  return (
    <>
      {controls.map((control) => {
        const value = values[control.id] ?? initial(control);
        const option = (control.options ?? []).find((item) => item.value === value);
        const text = any && value === ANY_CONTROL_VALUE ? any : (option?.label ?? value);
        return (
          <Definition key={control.id} term={control.label}>
            {text} <code>{`c.${control.id}=${value}`}</code>
          </Definition>
        );
      })}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="ds-section" data-ds-filter-group>
      <h2 className="ds-section__title">{title}</h2>
      <div className="ds-defs">{children}</div>
    </section>
  );
}

function Definition({ term, children }: { term: string; children: ReactNode }) {
  return (
    <dl className="ds-def" data-ds-filter>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </dl>
  );
}

function List({ term, items }: { term: string; items: string[] | undefined }) {
  if (!items?.length) return null;
  return (
    <dl className="ds-def" data-ds-filter>
      <dt>{term}</dt>
      <dd>
        <ul className="ds-list">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </dd>
    </dl>
  );
}

/** Cmd/Ctrl+F: o filtro do painel no lugar da busca do navegador. */
export function isFilterShortcut(
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): boolean {
  return (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f";
}

/**
 * Esconde as linhas do painel que não casam com o filtro, sem diferenciar
 * acento nem caixa. Além do texto à vista, conta o de `data-ds-filter-text`.
 * Devolve `true` quando o filtro não deixou nada visível.
 */
export function applyFilter(root: HTMLElement | null, query: string): boolean {
  if (!root) return false;
  const needle = normalizeSearch(query);
  const rows = [...root.querySelectorAll<HTMLElement>("[data-ds-filter]")];
  for (const row of rows) {
    const text = `${row.textContent ?? ""} ${row.dataset.dsFilterText ?? ""}`;
    row.hidden = needle.length > 0 && !normalizeSearch(text).includes(needle);
  }
  for (const group of root.querySelectorAll<HTMLElement>("[data-ds-filter-group]")) {
    const own = [...group.querySelectorAll<HTMLElement>("[data-ds-filter]")];
    const title = normalizeSearch(
      group.querySelector("[data-ds-filter-title], .ds-section__title")?.textContent ?? "",
    );
    if (needle.length > 0 && title.includes(needle)) {
      group.hidden = false;
      for (const row of own) row.hidden = false;
      continue;
    }
    group.hidden = needle.length > 0 && own.every((row) => row.hidden);
  }
  return needle.length > 0 && rows.length > 0 && rows.every((row) => row.hidden);
}
