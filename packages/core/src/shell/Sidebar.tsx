/**
 * Lateral esquerda: Telas, Componentes e Caminhos.
 *
 * Uma tela é uma rota, e as telas se agrupam por fluxo (`route.group`) como os
 * componentes se agrupam por `group`. Um componente é uma referência do
 * catálogo. A busca vale
 * para as duas abas ao mesmo tempo, sem diferenciar acento nem caixa, e durante
 * a busca cada aba mostra quantos itens casam — quem busca "botao" na aba Telas
 * vê que a resposta está em Componentes. Enter abre o primeiro resultado: o da
 * aba aberta e, se ela não tem nenhum, o da outra.
 */

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { groupScreens, groupTagsOf, type Registry, type ScreenNode } from "../registry/index.js";
import type { BoardKind, ComponentPreview, HandoffScope } from "../types/index.js";
import { WalkthroughsPanel, RecordingBar, type WalkthroughsTabProps } from "./WalkthroughsPanel.js";
import { Icon, type IconName } from "./icons.js";
import { useLabels } from "./labels.js";
import { Resizer } from "./Resizer.js";
import { SearchField } from "./SearchField.js";
import { onTabListKeyDown } from "./tabs.js";
import { TIP_ATTRIBUTE } from "./Tip.js";

/** As abas são as mesmas coisas que o canvas mostra. */
export type SidebarTab = BoardKind;

export type SidebarProps = {
  /**
   * A aba aberta, quando quem decide é o chrome: no canvas a aba diz o que ele
   * mostra, e vai na URL. Sem isto a aba é da própria lateral e segue o item
   * aberto.
   */
  tab?: SidebarTab;
  onTab?: (tab: SidebarTab) => void;
  registry: Registry;
  handoff: HandoffScope | undefined;
  activeScreen: string | undefined;
  activeComponent: string | undefined;
  onOpenScreen: (screenId: string) => void;
  onOpenComponent: (componentId: string) => void;
  /** A aba Caminhos: os caminhos, a gravação e os rascunhos. */
  walkthroughs?: WalkthroughsTabProps;
  /** Fora do fluxo, por cima do centro: janela estreita. */
  floating?: boolean;
  /** Só vale com `floating`: a navegação está à vista. */
  open?: boolean;
  /** Pede para aparecer: o atalho da busca com a navegação fechada. */
  onReveal?: () => void;
  width: number;
  onResize: (width: number) => void;
  onResizeStart: () => void;
  onResizeEnd: () => void;
};

export function Sidebar({
  tab: controlledTab,
  onTab,
  registry,
  handoff,
  activeScreen,
  activeComponent,
  onOpenScreen,
  onOpenComponent,
  walkthroughs: walkthroughsTab,
  floating = false,
  open = true,
  onReveal,
  width,
  onResize,
  onResizeStart,
  onResizeEnd,
}: SidebarProps) {
  const labels = useLabels();
  const s = labels.sidebar;
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const tabId = (name: SidebarTab) => `${id}-${name}`;
  const listId = `${id}-list`;

  const allScreens = registry.screensFor({ handoff });
  const allComponents = registry.componentsFor(handoff);
  const hasScreens = allScreens.length > 0;
  const hasComponents = allComponents.length > 0;

  const [tab, setTab] = useState<SidebarTab>(() =>
    activeComponent || !hasScreens ? "components" : "screens",
  );

  // A aba segue o item aberto: um link de componente abre em Componentes. As
  // duas abas aparecem sempre, mesmo vazias — a aba vazia diz onde as telas
  // entram.
  // Um passo de caminho aberto fica na aba Caminhos. Com um rascunho no editor, a
  // aba não muda sozinha: gravar é abrir telas, e cada uma tiraria o editor da
  // vista.
  // Lido por ref: abrir e fechar o editor não é motivo para trocar de aba.
  const activeWalkthrough = walkthroughsTab?.activeWalkthrough;
  const editingWalkthrough = useRef(walkthroughsTab?.editing);
  editingWalkthrough.current = walkthroughsTab?.editing;
  useEffect(() => {
    if (editingWalkthrough.current) return;
    if (activeComponent && hasComponents) setTab("components");
    else if (activeWalkthrough && activeScreen) setTab("walkthroughs");
    else if (activeScreen && hasScreens) setTab("screens");
  }, [activeComponent, activeWalkthrough, activeScreen, hasComponents, hasScreens]);
  const currentTab = controlledTab ?? tab;
  // Trocar de aba pelo clique: com a aba do chrome, é ele que troca.
  const selectTab = (next: SidebarTab) => {
    if (controlledTab !== undefined) onTab?.(next);
    else setTab(next);
  };

  const hidden = floating && !open;
  // Gravando com a aba Caminhos fora da vista: a faixa diz e leva de volta.
  const recordingWalkthrough =
    walkthroughsTab?.recording && currentTab !== "walkthroughs"
      ? walkthroughsTab.walkthroughs.find((walkthrough) => walkthrough.id === walkthroughsTab.editing)
      : undefined;
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event)) return;
      event.preventDefault();
      // Fechada, primeiro aparece; o foco vai para a busca quando ela abre.
      onRevealRef.current?.();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Ao abrir por cima do centro, o foco entra na navegação, pela busca.
  useEffect(() => {
    if (floating && open) searchRef.current?.focus();
  }, [floating, open]);

  const screens = useMemo(
    () => registry.searchScreens(query, { handoff }),
    [handoff, query, registry],
  );
  const components = useMemo(
    () => registry.searchComponents(query, handoff),
    [handoff, query, registry],
  );
  const groups = useMemo(() => groupComponents(components, s.ungrouped), [components, s.ungrouped]);
  const screenGroups = useMemo(() => groupScreens(screens), [screens]);
  const searching = query.trim().length > 0;

  // O item aberto fica à vista: um link direto para um item longe na lista
  // chegava com a navegação parada no topo. Durante a busca a lista é do que se
  // digita, e ao limpá-la ela volta para onde o item aberto está.
  useEffect(() => {
    if (searching || hidden) return;
    listRef.current
      ?.querySelector<HTMLElement>('.ds-item[aria-current="true"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeComponent, activeScreen, currentTab, hidden, searching]);

  // O que Enter abre na busca. Fica marcado na lista enquanto o foco está no
  // campo, para dar para ver antes de apertar.
  const candidate = useMemo((): { tab: SidebarTab; id: string } | undefined => {
    if (!searching) return undefined;
    const screen = screenGroups[0]?.screens[0];
    const component = groups[0]?.items[0];
    const found: { tab: SidebarTab; id: string }[] = [];
    if (screen) found.push({ tab: "screens", id: screen.id });
    if (component) found.push({ tab: "components", id: component.id });
    // A busca não olha os caminhos: da aba Caminhos, Enter abre o primeiro resultado das outras.
    return found.find((item) => item.tab === currentTab) ?? found[0];
  }, [currentTab, screenGroups, groups, searching]);
  const openCandidate = () => {
    if (!candidate) return;
    setTab(candidate.tab);
    if (candidate.tab === "screens") onOpenScreen(candidate.id);
    else onOpenComponent(candidate.id);
  };
  const isCandidate = (tabName: SidebarTab, itemId: string) =>
    candidate?.tab === tabName && candidate.id === itemId;

  const toggleGroup = (group: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  return (
    <nav
      className="ds-sidebar"
      aria-label={s.region}
      style={{ width }}
      data-floating={floating ? "true" : undefined}
      hidden={hidden}
    >
      <SearchField
        inputRef={searchRef}
        value={query}
        onChange={setQuery}
        placeholder={s.searchPlaceholder}
        label={s.searchLabel}
        shortcut={s.searchShortcut}
        clearLabel={s.searchClear}
        onEnter={openCandidate}
      />

      {recordingWalkthrough && walkthroughsTab && (
        <RecordingBar
          walkthrough={recordingWalkthrough}
          onBack={() => selectTab("walkthroughs")}
          onPause={() => walkthroughsTab.onRecord(false)}
        />
      )}

      <div className="ds-tabs" role="tablist" aria-label={s.tabs} onKeyDown={onTabListKeyDown}>
        <TabButton
          id={tabId("screens")}
          controls={listId}
          icon="screens"
          selected={currentTab === "screens"}
          label={s.screensTab}
          count={searching ? screens.length : undefined}
          onSelect={() => selectTab("screens")}
        />
        <TabButton
          id={tabId("components")}
          controls={listId}
          icon="components"
          selected={currentTab === "components"}
          label={s.componentsTab}
          count={searching ? components.length : undefined}
          onSelect={() => selectTab("components")}
        />
        {walkthroughsTab && (
          <TabButton
            id={tabId("walkthroughs")}
            controls={listId}
            icon="walkthroughs"
            selected={currentTab === "walkthroughs"}
            label={s.walkthroughsTab}
            tag={labels.walkthroughs.beta}
            onSelect={() => selectTab("walkthroughs")}
          />
        )}
      </div>

      {/* `data-searching`: durante a busca a lista muda a cada tecla, e o CSS não a anima. */}
      <div
        ref={listRef}
        id={listId}
        className="ds-sidebar__list ds-scroll"
        role="tabpanel"
        aria-labelledby={tabId(currentTab)}
        data-searching={searching ? "true" : undefined}
      >
        {currentTab === "walkthroughs" && walkthroughsTab ? (
          <WalkthroughsPanel registry={registry} handoff={handoff} {...walkthroughsTab} />
        ) : currentTab === "screens" || currentTab === "walkthroughs" ? (
          !hasScreens ? (
            <p className="ds-empty">{s.emptyScreens}</p>
          ) : screens.length === 0 ? (
            <p className="ds-empty">{s.noMatch(query)}</p>
          ) : (
            screenGroups.map((group) => {
              const list = (
                <ul className="ds-items">
                  {group.screens.map((screen) => (
                    <ScreenItem
                      key={screen.id}
                      screen={screen}
                      active={screen.id === activeScreen && !activeComponent}
                      candidate={isCandidate("screens", screen.id)}
                      onOpen={onOpenScreen}
                    />
                  ))}
                </ul>
              );
              // Telas sem fluxo: no topo, sem título.
              if (group.name === undefined) return <div key="" className="ds-group-section">{list}</div>;
              const key = `screens:${group.name}`;
              const isCollapsed = collapsed.has(key) && !searching;
              return (
                <section key={key} className="ds-group-section">
                  <GroupHead
                    name={group.name}
                    count={group.screens.length}
                    expanded={!isCollapsed}
                    label={s.toggleGroup(group.name)}
                    onToggle={() => toggleGroup(key)}
                  />
                  {!isCollapsed && list}
                </section>
              );
            })
          )
        ) : !hasComponents ? (
          <p className="ds-empty">{s.emptyComponents}</p>
        ) : components.length === 0 ? (
          <p className="ds-empty">{s.noMatch(query)}</p>
        ) : (
          groups.map(({ key, group, tags, items }) => {
            const isCollapsed = collapsed.has(key) && !searching;
            return (
              <section key={key} className="ds-group-section">
                <GroupHead
                  name={group}
                  tags={tags}
                  count={items.length}
                  expanded={!isCollapsed}
                  label={s.toggleGroup([group, ...tags].join(", "))}
                  onToggle={() => toggleGroup(key)}
                />
                {!isCollapsed && (
                  <ul className="ds-items">
                    {items.map((component) => (
                      <li key={component.id}>
                        <button
                          type="button"
                          className="ds-item"
                          aria-current={component.id === activeComponent ? "true" : undefined}
                          data-candidate={isCandidate("components", component.id) ? "" : undefined}
                          onClick={() => onOpenComponent(component.id)}
                        >
                          <span className="ds-item__title">{component.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })
        )}
      </div>

      <Resizer
        side="left"
        label={s.resize}
        value={width}
        onChange={onResize}
        onStart={onResizeStart}
        onEnd={onResizeEnd}
      />
    </nav>
  );
}

/**
 * Cabeçalho de um grupo — fluxo de telas ou grupo de componentes. A linha
 * inteira é o botão do acordeão: seta, nome numa linha só, as etiquetas do
 * grupo quando ele declara e, no fim, a contagem numa etiqueta. Fica preso no topo da lista enquanto o grupo rola, para dar
 * para recolher um grupo longo sem voltar ao começo dele.
 */
function GroupHead({
  name,
  tags = [],
  count,
  expanded,
  label,
  onToggle,
}: {
  name: string;
  tags?: string[];
  count: number;
  expanded: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="ds-group-section__head"
      aria-expanded={expanded}
      aria-label={label}
      title={[name, ...tags].join(", ")}
      onClick={onToggle}
    >
      <Icon name="chevron" size={12} />
      <span className="ds-group-section__title">{name}</span>
      {tags.map((tag) => (
        <span key={tag} className="ds-tag">
          {tag}
        </span>
      ))}
      <span className="ds-count ds-tag">{count}</span>
    </button>
  );
}

/**
 * Aba com ícone. O rótulo só é visível na aba aberta; na outra fica o ícone,
 * com o rótulo no nome acessível e na dica. Só a aberta entra na ordem de
 * tabulação; as setas levam à outra (`onTabListKeyDown`).
 */
function TabButton({
  id,
  controls,
  icon,
  selected,
  label,
  tag,
  count,
  onSelect,
}: {
  id: string;
  /** Id do painel que a aba controla. */
  controls: string;
  icon: IconName;
  selected: boolean;
  label: string;
  /** Etiqueta ao lado do rótulo, na aba aberta; na fechada, vai na dica. */
  tag?: string;
  /** Só durante a busca: diz em qual aba estão os resultados. */
  count?: number;
  onSelect: () => void;
}) {
  const labels = useLabels();
  const tipText = tag ? labels.sidebar.tabTagged(label, tag) : label;
  return (
    <button
      type="button"
      role="tab"
      id={id}
      className="ds-tab"
      aria-selected={selected}
      aria-controls={controls}
      tabIndex={selected ? 0 : -1}
      // Com etiqueta, o nome diz as duas com separação ("Caminhos (beta)"), em vez
      // do texto colado dos dois.
      aria-label={tag ? tipText : undefined}
      {...{ [TIP_ATTRIBUTE]: selected ? undefined : tipText }}
      onClick={onSelect}
    >
      <Icon name={icon} />
      <span className="ds-tab__label">{label}</span>
      {/* Só na aba aberta; o nome acessível já a leva (`aria-label`). */}
      {tag && <span className="ds-tag ds-tab__tag">{tag}</span>}
      {count !== undefined && <span className="ds-count">{count}</span>}
    </button>
  );
}

function ScreenItem({
  screen,
  active,
  candidate,
  onOpen,
}: {
  screen: ScreenNode;
  active: boolean;
  /** É o que Enter abre na busca. */
  candidate: boolean;
  onOpen: (screenId: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        className="ds-item"
        aria-current={active ? "true" : undefined}
        data-candidate={candidate ? "" : undefined}
        onClick={() => onOpen(screen.id)}
      >
        <span className="ds-item__title">{screen.name}</span>
        {screen.variations.length > 1 && <span className="ds-count">{screen.variations.length}</span>}
      </button>
    </li>
  );
}

/**
 * Componentes agrupados por `group` e `groupTags`, na ordem em que cada grupo
 * aparece. As etiquetas fazem parte da identidade: mesmo nome com etiquetas
 * diferentes são seções diferentes. `key` é essa identidade, para o React e
 * para lembrar o que está recolhido; sem etiquetas, é o próprio nome.
 */
export function groupComponents(
  components: ComponentPreview[],
  ungrouped: string,
): { key: string; group: string; tags: string[]; items: ComponentPreview[] }[] {
  const groups = new Map<string, { group: string; tags: string[]; items: ComponentPreview[] }>();
  for (const component of components) {
    const group = component.group?.trim() || ungrouped;
    const tags = groupTagsOf(component);
    const key = [group, ...tags].join("\u0000");
    const entry = groups.get(key) ?? { group, tags, items: [] };
    entry.items.push(component);
    groups.set(key, entry);
  }
  return [...groups].map(([key, entry]) => ({ key, ...entry }));
}


/** Command/Ctrl + K, sem outros modificadores. */
export function isSearchShortcut(
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): boolean {
  return (
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === "k"
  );
}
