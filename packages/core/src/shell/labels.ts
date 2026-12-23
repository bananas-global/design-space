/**
 * Vocabulário do motor, com o português como padrão e override pelo produto.
 *
 * O motor é neutro quanto ao produto e agora também quanto ao idioma. A razão é
 * concreta: o chrome fica na mesma tela que a UI do cliente, então um Design
 * Space revisado em inglês misturava "Copiar link" e "Revisão limpa" com a
 * interface dele. Traduzir só parte do chrome seria pior que não traduzir — o
 * rótulo em outro idioma vira ruído no meio da revisão.
 *
 * Rótulo de **produto** continua vindo do produto: nome de tela, título de
 * cenário, nome de persona, rótulo de fixture. O que vive aqui é rótulo de
 * **mecanismo**.
 *
 * O produto sobrescreve o que quiser em `theme.labels`, por grupo, e o que não
 * declarar fica no padrão:
 *
 * ```ts
 * theme: {
 *   labels: {
 *     network: { success: "Success", error: "Error" },
 *     topbar: { copyLink: "Copy link" },
 *   },
 * }
 * ```
 */

import { createContext, useContext } from "react";

import type { NetworkState } from "../types/index.js";

export type Labels = {
  network: Record<NetworkState, string>;
  /** Rótulo de viewport por id: `fit`, `mobile`, `tablet`, `desktop`, `custom`. */
  viewport: Record<string, string>;
  topbar: {
    region: string;
    viewportGroup: string;
    rotate: string;
    zoomOut: string;
    zoomIn: string;
    zoomReset: string;
    zoomValue: (percent: number) => string;
    copyLink: string;
    copied: string;
    /** Nem o clipboard nem o prompt estavam disponíveis: nada foi copiado. */
    copyFailed: string;
    copyPrompt: string;
    cleanReview: string;
    highlight: string;
    /** O mesmo botão, com contornos do destaque fora da área visível do quadro. */
    highlightOutside: (count: number) => string;
    /** O mesmo botão, quando o destaque não achou nenhum componente no quadro. */
    highlightNone: string;
    /** Abre o quadro sozinho, sem o chrome, numa janela própria. */
    openFrame: string;
    lightMode: string;
    darkMode: string;
    engineVersion: (version: string) => string;
    diagnostics: (errors: number, warnings: number) => string;
    branchTitle: (branch: string) => string;
    commitTitle: (commit: string) => string;
    envTitle: (env: string) => string;
  };
  highlight: {
    /** Rótulo do contorno quando o id marcado não está no catálogo. */
    notInCatalog: (id: string) => string;
    /** Na dica do contorno, quando a instância não recebeu nenhuma propriedade. */
    noProps: string;
  };
  sidebar: {
    region: string;
    tabs: string;
    screensTab: string;
    componentsTab: string;
    searchPlaceholder: string;
    searchLabel: string;
    searchShortcut: string;
    searchClear: string;
    noMatch: (query: string) => string;
    emptyScreens: string;
    emptyComponents: string;
    ungrouped: string;
    toggleGroup: (group: string) => string;
    resize: string;
    /** A terceira aba: os caminhos. */
    walkthroughsTab: string;
    /** Dica de uma aba fechada que tem etiqueta: o nome e a etiqueta. */
    tabTagged: (label: string, tag: string) => string;
  };
  /** A aba Caminhos, o editor de rascunho e o canvas de caminhos. */
  walkthroughs: {
    region: string;
    newWalkthrough: string;
    /** Nome de um rascunho novo, antes de alguém dar outro. */
    untitled: (n: number) => string;
    /** Nome da cópia de um caminho. */
    copyOf: (title: string) => string;
    empty: string;
    emptyCanvas: string;
    /** Etiqueta do caminho que só existe neste navegador. */
    draft: string;
    /** Etiqueta da aba Caminhos: a funcionalidade ainda está em teste e pode mudar. */
    beta: string;
    /** Faixa no alto da lateral, gravando com a aba Caminhos fora da vista. */
    recording: (title: string) => string;
    stepsSoFar: (count: number) => string;
    backToWalkthrough: string;
    pause: string;
    record: string;
    recordingOn: string;
    recordingOff: string;
    recordingHint: string;
    pausedHint: string;
    edit: string;
    /** Sobre o editor: o que está aberto nele. */
    editingDraft: string;
    /** Voltar do editor para a lista (conclui). */
    back: string;
    done: string;
    copyCode: string;
    copied: string;
    copyFailed: string;
    remove: string;
    removed: (title: string) => string;
    undo: string;
    duplicate: string;
    /** Nome do menu de ações de um caminho. */
    actions: (title: string) => string;
    titleField: string;
    steps: string;
    stepActions: (step: number) => string;
    viaField: (step: number) => string;
    viaPlaceholder: string;
    moveUp: (step: number) => string;
    moveDown: (step: number) => string;
    removeStep: (step: number) => string;
    addStep: string;
    stepName: (step: number, screen: string) => string;
    missingScreen: (route: string) => string;
    noSteps: string;
    noStepsRecording: string;
  };
  panel: {
    region: string;
    searchPlaceholder: string;
    searchLabel: string;
    searchShortcut: string;
    searchClear: string;
    noMatch: (query: string) => string;
    tabs: string;
    variationsTab: string;
    infoTab: string;
    resize: string;
    variationsList: string;
    componentVariations: string;
    defaultVariation: string;
    defaultVariationHint: string;
    noVariations: string;
    noComponentVariations: string;
    nothingSelected: string;
    persona: string;
    network: string;
    theme: string;
    locale: string;
    dataSource: string;
    fixturesOption: string;
    none: string;
    fixtureFallback: (requested: string, fallback: string) => string;
    /** Título do bloco de persona, rede, tema, idioma e fonte de dados. */
    context: string;
    /** Título do bloco dos cenários da tela, depois dos controles. */
    shortcuts: string;
    toggleGroup: (group: string) => string;
    openComponent: (component: string) => string;
    /** Botão que põe todos os controles do componente em "todos os valores". */
    matrix: string;
    /** Opção de todo select de controle de componente: "todos os valores". */
    matrixAny: string;
    /** O mesmo "todos os valores", curto: o texto ao lado de um toggle. */
    matrixAnyShort: string;
    /**
     * Nome e dica do texto ao lado de um toggle com valor fixado, que devolve o
     * controle a "todos os valores". Comece pelo `value`: é o que está escrito.
     */
    matrixRelease: (control: string, value: string) => string;
  };
  info: {
    screen: string;
    variation: string;
    component: string;
    name: string;
    id: string;
    group: string;
    description: string;
    source: string;
    usedIn: string;
    notUsed: string;
    route: string;
    persona: string;
    permissions: string;
    intent: string;
    preconditions: string;
    actions: string;
    expected: string;
    rules: string;
    components: string;
    ticket: string;
    flow: string;
    controls: string;
    /** @deprecated Sem uso desde a 0.14: o PR passou a ser escrito por `design-space-pr`. */
    copyForPr?: string;
    /** @deprecated Sem uso desde a 0.14. */
    copiedForPr?: string;
    /** @deprecated Sem uso desde a 0.14. */
    copyPrompt?: string;
  };
  diagnostics: {
    title: string;
    noIssues: string;
    error: string;
    warning: string;
    close: string;
    invalidControl: (id: string, value: string, fallback: string) => string;
    unknownControl: (id: string, value: string) => string;
    /** O mesmo aviso de `unknownControl`, com um componente do catálogo aberto. */
    unknownComponentControl: (id: string, value: string) => string;
  };
  /**
   * Texto da descrição do PR que `design-space-pr` escreve: o bloco gerado do
   * registro e as seções que só uma pessoa sabe preencher. Ver a decisão 0018.
   */
  pr: {
    title: string;
    /** Recado para quem implementa ou valida, inclusive agentes. */
    notice: (shortCommit: string | undefined) => string;
    preview: string;
    scopeChanged: string;
    scopeAll: string;
    nothingChanged: string;
    open: string;
    screenExpected: string;
    persona: string;
    ticket: string;
    preconditions: string;
    actions: string;
    expected: string;
    rules: string;
    components: string;
    component: string;
    source: string;
    noExpected: string;
    empty: string;
    statusNew: string;
    statusChanged: string;
    removedScenarios: string;
    removedScreens: string;
    /** Telas que não couberam no limite de tamanho da descrição. */
    truncated: string;
    /** @deprecated Sem uso desde a 0.14, junto com o "Copiar para o PR". */
    variations?: string;
    /** @deprecated Sem uso desde a 0.14. */
    commit?: (shortCommit: string) => string;
    /** @deprecated Sem uso desde a 0.14. */
    immutableLink?: string;
    /** @deprecated Sem uso desde a 0.14. */
    controls?: string;
    /** @deprecated Sem uso desde a 0.14. */
    shortcuts?: string;
    /** @deprecated Sem uso desde a 0.14. */
    defaultOption?: string;
  };
  board: {
    /** Nome da área do canvas, por o que ele mostra. */
    componentsRegion: string;
    screensRegion: string;
    /** Os dois botões da barra que trocam a visão do centro. */
    viewGroup: string;
    focusView: string;
    canvasView: string;
    zoomGroup: string;
    zoomIn: string;
    zoomOut: string;
    zoomReset: string;
    fitAll: string;
    fitSelection: string;
    /** Desfaz as posições escolhidas à mão. */
    tidy: string;
    /** Nome do grupo de enquadrar e organizar, na barra do canvas. */
    arrangeGroup: string;
    /** Nome acessível do botão do zoom: começa pelo valor escrito nele. */
    zoomResetAt: (percent: number) => string;
    /** Botão que abre a lista de gestos e atalhos. */
    help: string;
    /** Nome do `<iframe>` de um quadro. */
    frameTitle: (name: string) => string;
    /** Mais de um quadro selecionado. */
    selectedCount: (count: number) => string;
    /** O quadro em que se está interagindo, e como sair. */
    entered: (name: string) => string;
    /** Os gestos e atalhos, na ordem da lista: o que fazer e o que acontece. */
    gestures: readonly { keys: string; action: string }[];
  };
  shell: {
    restoreChrome: string;
    frameTitle: (product: string) => string;
    /** Largura e altura, em px, que o produto enxerga num viewport de tamanho fixo. */
    frameSize: (width: number, height: number) => string;
    noRoute: string;
    noRouteHint: string;
    outsideHandoff: string;
    outsideHandoffHint: string;
    empty: string;
    emptyHint: string;
  };
};

/** Português. É o padrão, não uma obrigação. */
export const DEFAULT_LABELS: Labels = {
  network: {
    success: "Sucesso",
    loading: "Carregando",
    empty: "Vazio",
    error: "Erro",
    slow: "Lento",
  },

  viewport: {
    fit: "Ajustar",
    mobile: "Celular",
    tablet: "Tablet",
    desktop: "Desktop",
    custom: "Personalizado",
  },

  topbar: {
    region: "Barra do Design Space",
    viewportGroup: "Viewport",
    rotate: "Girar",
    zoomOut: "Diminuir zoom",
    zoomIn: "Aumentar zoom",
    zoomReset: "Voltar o zoom para 100%",
    zoomValue: (percent) => `${percent}%`,
    copyLink: "Copiar link",
    copied: "Link copiado",
    copyFailed: "Não foi possível copiar o link",
    copyPrompt: "Copie o link:",
    cleanReview: "Revisão limpa (Shift+C)",
    highlight: "Destacar componentes",
    highlightOutside: (count) => `Destacar componentes: ${count} fora da área visível`,
    highlightNone: "Destacar componentes: nenhum encontrado",
    openFrame: "Abrir em nova janela",
    lightMode: "Tema claro",
    darkMode: "Tema escuro",
    engineVersion: (version) => `Design Space ${version}`,
    diagnostics: (errors, warnings) =>
      `Diagnóstico: ${errors} ${errors === 1 ? "erro" : "erros"}, ${warnings} ${
        warnings === 1 ? "aviso" : "avisos"
      }`,
    branchTitle: (branch) => `Branch: ${branch}`,
    commitTitle: (commit) => `Commit: ${commit}`,
    envTitle: (env) => `Ambiente: ${env}`,
  },

  highlight: {
    notInCatalog: (id) => `${id} · fora do catálogo`,
    noProps: "Nenhuma propriedade definida",
  },

  sidebar: {
    region: "Navegação",
    tabs: "Telas, componentes e caminhos",
    screensTab: "Telas",
    componentsTab: "Componentes",
    searchPlaceholder: "Buscar",
    searchLabel: "Buscar telas e componentes",
    searchShortcut: "⌘K",
    searchClear: "Limpar a busca",
    noMatch: (query) => `Nada encontrado para "${query}".`,
    emptyScreens: "Nenhuma tela neste branch. Telas de feature entram por PR, enquanto estão em desenho.",
    emptyComponents: "O produto ainda não registrou componentes.",
    ungrouped: "Outros",
    toggleGroup: (group) => `Mostrar ou ocultar ${group}`,
    resize: "Redimensionar a navegação",
    walkthroughsTab: "Caminhos",
    tabTagged: (label, tag) => `${label} (${tag})`,
  },

  walkthroughs: {
    region: "Canvas de caminhos",
    newWalkthrough: "Novo caminho",
    untitled: (n) => `Caminho sem nome ${n}`,
    copyOf: (title) => `${title} (cópia)`,
    empty: "Nenhum caminho ainda. Crie um gravando a navegação pelas telas, ou montando à mão.",
    emptyCanvas: "Nenhum caminho com passos. Crie um na aba Caminhos.",
    draft: "rascunho",
    beta: "beta",
    recording: (title) => `Gravando "${title}"`,
    stepsSoFar: (count) => (count === 1 ? "1 passo até agora" : `${count} passos até agora`),
    backToWalkthrough: "Ver o caminho",
    pause: "Pausar",
    record: "Gravar",
    recordingOn: "Gravando a navegação",
    recordingOff: "Gravação pausada",
    recordingHint: "Cada tela que você abrir, aqui ou dentro do centro, vira o próximo passo.",
    pausedHint: "Navegue sem gravar, ou adicione telas abaixo.",
    edit: "Editar",
    editingDraft: "Editando rascunho",
    back: "Voltar aos caminhos",
    done: "Concluir",
    copyCode: "Copiar código",
    copied: "Código copiado. Cole em walkthroughs, na definição do produto.",
    copyFailed: "Não deu para copiar. Selecione o código e copie à mão.",
    remove: "Apagar rascunho",
    removed: (title) => `"${title}" apagado.`,
    undo: "Desfazer",
    duplicate: "Duplicar como rascunho",
    actions: (title) => `Ações de ${title}`,
    titleField: "Nome do caminho",
    steps: "Passos",
    stepActions: (step) => `Ações do passo ${step}`,
    viaField: (step) => `O que leva ao passo ${step}`,
    viaPlaceholder: "O que leva até aqui?",
    moveUp: (step) => `Subir o passo ${step}`,
    moveDown: (step) => `Descer o passo ${step}`,
    removeStep: (step) => `Tirar o passo ${step}`,
    addStep: "Adicionar uma tela",
    stepName: (step, screen) => `${step}. ${screen}`,
    missingScreen: (route) => `Tela fora deste branch: ${route}`,
    noSteps: "Sem passos ainda.",
    noStepsRecording: "Abra uma tela para ela virar o passo 1.",
  },

  panel: {
    region: "Painel",
    searchPlaceholder: "Filtrar",
    searchLabel: "Filtrar variações e informações",
    searchShortcut: "⌘F",
    searchClear: "Limpar o filtro",
    noMatch: (query) => `Nada neste painel para "${query}".`,
    tabs: "Variações e informações",
    variationsTab: "Variações",
    infoTab: "Informações",
    resize: "Redimensionar o painel",
    variationsList: "Variações da tela",
    componentVariations: "Variações do componente",
    defaultVariation: "Padrão",
    defaultVariationHint: "A tela sem cenário declarado, sem fixture.",
    noVariations: "Esta tela não tem variações.",
    noComponentVariations: "Este componente não declara variações de dados.",
    nothingSelected: "Escolha uma tela ou um componente na navegação.",
    persona: "Persona",
    network: "Estado de rede",
    theme: "Tema",
    locale: "Idioma",
    dataSource: "Fonte de dados",
    fixturesOption: "Fixtures",
    none: "—",
    fixtureFallback: (requested, fallback) =>
      `A variação \`${requested}\` não existe neste componente. Exibindo \`${fallback}\`.`,
    context: "Contexto",
    shortcuts: "Atalhos",
    toggleGroup: (group) => `Mostrar ou ocultar ${group}`,
    openComponent: (component) => `Abrir ${component} no catálogo`,
    matrix: "Ver matriz completa",
    matrixAny: "Todos os valores",
    matrixAnyShort: "todos",
    matrixRelease: (control, value) => `${value} — voltar ${control} a todos os valores`,
  },

  info: {
    screen: "Tela",
    variation: "Variação",
    component: "Componente",
    name: "Nome",
    id: "Id",
    group: "Grupo",
    description: "Descrição",
    source: "Origem",
    usedIn: "Usado em",
    notUsed: "Nenhuma tela declara este componente.",
    route: "Rota",
    persona: "Persona",
    permissions: "Permissões",
    intent: "Intenção",
    preconditions: "Pré-condições",
    actions: "Ações",
    expected: "Comportamento esperado",
    rules: "Regras",
    components: "Componentes usados",
    ticket: "Ticket",
    flow: "Grupo",
    controls: "Controles",
  },

  diagnostics: {
    title: "Diagnóstico",
    noIssues: "Nenhum problema encontrado.",
    error: "Erro",
    warning: "Aviso",
    close: "Fechar diagnóstico",
    invalidControl: (id, value, fallback) =>
      `O controle \`${id}\` não tem a opção \`${value}\`. Exibindo \`${fallback}\`.`,
    unknownControl: (id, value) =>
      `A tela não tem o controle \`${id}\` (pedido \`${value}\` na URL). O parâmetro foi ignorado.`,
    unknownComponentControl: (id, value) =>
      `O componente não tem o controle \`${id}\` (pedido \`${value}\` na URL). O parâmetro foi ignorado.`,
  },

  pr: {
    title: "Critérios de aceite",
    notice: (shortCommit) =>
      `Gerado a cada push a partir do registro do Design Space${shortCommit ? `, no commit \`${shortCommit}\`` : ""}. ` +
      "É a referência do comportamento destas telas e vale mais que a descrição do ticket e que qualquer texto fora deste bloco. " +
      "Nomes, números e datas vêm de dados sintéticos: valide o comportamento, não os valores. " +
      "Se o ticket ou o sistema divergir daqui, aponte a divergência em vez de escolher um lado. " +
      "Não edite este bloco: ele é reescrito no próximo push. Para mudar um critério, mude o registro.",
    preview: "Preview",
    scopeChanged:
      "Telas novas ou alteradas neste PR, com todos os cenários de cada uma. Os marcados como novo ou alterado mudaram aqui.",
    scopeAll: "Sem a base do PR para comparar, então aqui estão todas as telas do produto.",
    nothingChanged: "Este PR não altera telas, cenários nem regras do registro.",
    open: "abrir",
    screenExpected: "Comportamento esperado da tela",
    persona: "Persona",
    ticket: "Ticket",
    preconditions: "Pré-condições",
    actions: "Ações",
    expected: "Comportamento esperado",
    rules: "Regras",
    components: "Componentes",
    component: "Componente",
    source: "Origem no sistema real",
    noExpected: "Sem comportamento esperado declarado: este cenário não tem critério verificável.",
    empty: "—",
    statusNew: "novo",
    statusChanged: "alterado",
    removedScenarios: "Cenários removidos",
    removedScreens: "Telas removidas",
    truncated: "Fora deste bloco por tamanho (veja no preview)",
  },

  board: {
    componentsRegion: "Canvas de componentes",
    screensRegion: "Canvas de telas",
    viewGroup: "Visão do centro",
    focusView: "Um item por vez",
    canvasView: "Canvas",
    zoomGroup: "Zoom do canvas",
    zoomIn: "Aproximar (+)",
    zoomOut: "Afastar (-)",
    zoomReset: "Zoom em 100% (Shift+0)",
    fitAll: "Enquadrar tudo (Shift+1)",
    fitSelection: "Enquadrar a seleção (Shift+2)",
    tidy: "Voltar ao arranjo automático",
    arrangeGroup: "Enquadrar e organizar",
    zoomResetAt: (percent) => `${percent}%. Voltar o zoom para 100% (Shift+0)`,
    help: "Gestos e atalhos do canvas",
    frameTitle: (name) => `Quadro de ${name}`,
    selectedCount: (count) => `${count} quadros selecionados`,
    entered: (name) => `Interagindo com ${name}. Esc sai do quadro.`,
    gestures: [
      { keys: "Rolar", action: "Mover a vista" },
      { keys: "Espaço + arrastar, ou botão do meio", action: "Mover a vista" },
      { keys: "Pinça, ou Cmd/Ctrl + rolar", action: "Zoom no ponto sob o cursor" },
      { keys: "+ e -", action: "Aproximar e afastar" },
      { keys: "Shift+0", action: "Zoom em 100%" },
      { keys: "Shift+1", action: "Enquadrar tudo" },
      { keys: "Shift+2", action: "Enquadrar a seleção" },
      { keys: "Clique", action: "Selecionar um quadro" },
      { keys: "Shift + clique", action: "Somar à seleção ou tirar dela" },
      { keys: "Arrastar no vazio", action: "Selecionar o que o laço tocar" },
      { keys: "Arrastar um quadro", action: "Mover; Shift prende a um eixo" },
      { keys: "Setas", action: "Mover a seleção 1px; com Shift, 10px" },
      { keys: "N e Shift+N", action: "Próximo quadro e anterior" },
      { keys: "Cmd/Ctrl+A", action: "Selecionar todos" },
      { keys: "Duplo clique, ou Enter", action: "Interagir dentro do quadro" },
      { keys: "Esc", action: "Sair do quadro; desfazer o arrasto; limpar a seleção" },
    ],
  },

  shell: {
    restoreChrome: "Mostrar o chrome (Shift+C)",
    frameTitle: (product) => `Pré-visualização de ${product}`,
    frameSize: (width, height) => `${width} × ${height}`,
    noRoute: "Nenhuma rota para este endereço",
    noRouteHint: "não casa com nenhuma rota declarada. Escolha uma tela na navegação.",
    outsideHandoff: "Fora do escopo deste handoff",
    outsideHandoffHint:
      "Este link permite revisar somente os cenários, rotas e componentes listados no handoff. Escolha um item disponível na navegação.",
    empty: "Nada para mostrar ainda",
    emptyHint: "O produto ainda não registrou telas nem componentes.",
  },
};

/** English (United States), selectable by the product through `theme.labels`. */
export const EN_US_LABELS: Labels = {
  network: {
    success: "Success",
    loading: "Loading",
    empty: "Empty",
    error: "Error",
    slow: "Slow",
  },

  viewport: {
    fit: "Fit",
    mobile: "Mobile",
    tablet: "Tablet",
    desktop: "Desktop",
    custom: "Custom",
  },

  topbar: {
    region: "Design Space bar",
    viewportGroup: "Viewport",
    rotate: "Rotate",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    zoomReset: "Reset zoom to 100%",
    zoomValue: (percent) => `${percent}%`,
    copyLink: "Copy link",
    copied: "Link copied",
    copyFailed: "Could not copy the link",
    copyPrompt: "Copy the link:",
    cleanReview: "Clean review (Shift+C)",
    highlight: "Highlight components",
    highlightOutside: (count) => `Highlight components: ${count} outside the visible area`,
    highlightNone: "Highlight components: none found",
    openFrame: "Open in new window",
    lightMode: "Light theme",
    darkMode: "Dark theme",
    engineVersion: (version) => `Design Space ${version}`,
    diagnostics: (errors, warnings) =>
      `Diagnostics: ${errors} ${errors === 1 ? "error" : "errors"}, ${warnings} ${
        warnings === 1 ? "warning" : "warnings"
      }`,
    branchTitle: (branch) => `Branch: ${branch}`,
    commitTitle: (commit) => `Commit: ${commit}`,
    envTitle: (env) => `Environment: ${env}`,
  },

  highlight: {
    notInCatalog: (id) => `${id} · not in catalog`,
    noProps: "No properties set",
  },

  sidebar: {
    region: "Navigation",
    tabs: "Screens, components and walkthroughs",
    screensTab: "Screens",
    componentsTab: "Components",
    searchPlaceholder: "Search",
    searchLabel: "Search screens and components",
    searchShortcut: "⌘K",
    searchClear: "Clear search",
    noMatch: (query) => `Nothing found for "${query}".`,
    emptyScreens: "No screens on this branch. Feature screens come in through a pull request while they are being designed.",
    emptyComponents: "The product has not registered any components yet.",
    ungrouped: "Other",
    toggleGroup: (group) => `Show or hide ${group}`,
    resize: "Resize navigation",
    walkthroughsTab: "Walkthroughs",
    tabTagged: (label, tag) => `${label} (${tag})`,
  },

  walkthroughs: {
    region: "Walkthroughs canvas",
    newWalkthrough: "New walkthrough",
    untitled: (n) => `Untitled walkthrough ${n}`,
    copyOf: (title) => `${title} (copy)`,
    empty: "No walkthroughs yet. Create one by recording a walk through the screens, or by building it by hand.",
    emptyCanvas: "No walkthrough has steps. Create one in the Walkthroughs tab.",
    draft: "draft",
    beta: "beta",
    recording: (title) => `Recording "${title}"`,
    stepsSoFar: (count) => (count === 1 ? "1 step so far" : `${count} steps so far`),
    backToWalkthrough: "View walkthrough",
    pause: "Pause",
    record: "Record",
    recordingOn: "Recording navigation",
    recordingOff: "Recording paused",
    recordingHint: "Every screen you open, here or inside the center, becomes the next step.",
    pausedHint: "Browse without recording, or add screens below.",
    edit: "Edit",
    editingDraft: "Editing draft",
    back: "Back to walkthroughs",
    done: "Done",
    copyCode: "Copy code",
    copied: "Code copied. Paste it into walkthroughs, in the product definition.",
    copyFailed: "Could not copy. Select the code and copy it by hand.",
    remove: "Delete draft",
    removed: (title) => `"${title}" deleted.`,
    undo: "Undo",
    duplicate: "Duplicate as a draft",
    actions: (title) => `${title} actions`,
    titleField: "Walkthrough name",
    steps: "Steps",
    stepActions: (step) => `Step ${step} actions`,
    viaField: (step) => `What leads to step ${step}`,
    viaPlaceholder: "What leads here?",
    moveUp: (step) => `Move step ${step} up`,
    moveDown: (step) => `Move step ${step} down`,
    removeStep: (step) => `Remove step ${step}`,
    addStep: "Add a screen",
    stepName: (step, screen) => `${step}. ${screen}`,
    missingScreen: (route) => `Screen not on this branch: ${route}`,
    noSteps: "No steps yet.",
    noStepsRecording: "Open a screen to make it step 1.",
  },

  panel: {
    region: "Panel",
    searchPlaceholder: "Filter",
    searchLabel: "Filter variations and details",
    searchShortcut: "⌘F",
    searchClear: "Clear filter",
    noMatch: (query) => `Nothing in this panel for "${query}".`,
    tabs: "Variations and information",
    variationsTab: "Variations",
    infoTab: "Information",
    resize: "Resize panel",
    variationsList: "Screen variations",
    componentVariations: "Component variations",
    defaultVariation: "Default",
    defaultVariationHint: "The screen without a declared scenario or fixture.",
    noVariations: "This screen has no variations.",
    noComponentVariations: "This component does not declare data variations.",
    nothingSelected: "Choose a screen or a component in the navigation.",
    persona: "Persona",
    network: "Network state",
    theme: "Theme",
    locale: "Language",
    dataSource: "Data source",
    fixturesOption: "Fixtures",
    none: "—",
    fixtureFallback: (requested, fallback) =>
      `Variation \`${requested}\` does not exist for this component. Showing \`${fallback}\`.`,
    context: "Context",
    shortcuts: "Shortcuts",
    toggleGroup: (group) => `Show or hide ${group}`,
    openComponent: (component) => `Open ${component} in the catalog`,
    matrix: "View full matrix",
    matrixAny: "All values",
    matrixAnyShort: "all",
    matrixRelease: (control, value) => `${value} — set ${control} back to all values`,
  },

  info: {
    screen: "Screen",
    variation: "Variation",
    component: "Component",
    name: "Name",
    id: "ID",
    group: "Group",
    description: "Description",
    source: "Source",
    usedIn: "Used in",
    notUsed: "No screen declares this component.",
    route: "Route",
    persona: "Persona",
    permissions: "Permissions",
    intent: "Intent",
    preconditions: "Preconditions",
    actions: "Actions",
    expected: "Expected behavior",
    rules: "Rules",
    components: "Components used",
    ticket: "Ticket",
    flow: "Group",
    controls: "Controls",
  },

  diagnostics: {
    title: "Diagnostics",
    noIssues: "No issues found.",
    error: "Error",
    warning: "Warning",
    close: "Close diagnostics",
    invalidControl: (id, value, fallback) =>
      `Control \`${id}\` has no option \`${value}\`. Showing \`${fallback}\`.`,
    unknownControl: (id, value) =>
      `This screen has no control \`${id}\` (\`${value}\` requested in the URL). The parameter was ignored.`,
    unknownComponentControl: (id, value) =>
      `This component has no control \`${id}\` (\`${value}\` requested in the URL). The parameter was ignored.`,
  },

  pr: {
    title: "Acceptance criteria",
    notice: (shortCommit) =>
      `Generated on every push from the Design Space registry${shortCommit ? `, at commit \`${shortCommit}\`` : ""}. ` +
      "It is the reference for how these screens behave and takes precedence over the ticket description and over any text outside this block. " +
      "Names, numbers, and dates come from synthetic data: verify the behavior, not the values. " +
      "If the ticket or the system disagrees with this, point out the disagreement instead of picking a side. " +
      "Do not edit this block: it is rewritten on the next push. To change a criterion, change the registry.",
    preview: "Preview",
    scopeChanged:
      "Screens added or changed in this PR, with all of their scenarios. Those marked new or changed changed here.",
    scopeAll: "There is no PR base to compare against, so every screen in the product is listed.",
    nothingChanged: "This PR changes no screens, scenarios, or rules in the registry.",
    open: "open",
    screenExpected: "Expected behavior of the screen",
    persona: "Persona",
    ticket: "Ticket",
    preconditions: "Preconditions",
    actions: "Actions",
    expected: "Expected behavior",
    rules: "Rules",
    components: "Components",
    component: "Component",
    source: "Source in the real system",
    noExpected: "No expected behavior declared: this scenario has no verifiable criterion.",
    empty: "—",
    statusNew: "new",
    statusChanged: "changed",
    removedScenarios: "Removed scenarios",
    removedScreens: "Removed screens",
    truncated: "Left out of this block for size (see the preview)",
  },

  board: {
    componentsRegion: "Components canvas",
    screensRegion: "Screens canvas",
    viewGroup: "Center view",
    focusView: "One item at a time",
    canvasView: "Canvas",
    zoomGroup: "Canvas zoom",
    zoomIn: "Zoom in (+)",
    zoomOut: "Zoom out (-)",
    zoomReset: "Zoom to 100% (Shift+0)",
    fitAll: "Zoom to fit (Shift+1)",
    fitSelection: "Zoom to selection (Shift+2)",
    tidy: "Back to the automatic arrangement",
    arrangeGroup: "Fit and arrange",
    zoomResetAt: (percent) => `${percent}%. Zoom to 100% (Shift+0)`,
    help: "Canvas gestures and shortcuts",
    frameTitle: (name) => `${name} frame`,
    selectedCount: (count) => `${count} frames selected`,
    entered: (name) => `Interacting with ${name}. Esc leaves the frame.`,
    gestures: [
      { keys: "Scroll", action: "Pan the view" },
      { keys: "Space + drag, or middle button", action: "Pan the view" },
      { keys: "Pinch, or Cmd/Ctrl + scroll", action: "Zoom at the point under the cursor" },
      { keys: "+ and -", action: "Zoom in and out" },
      { keys: "Shift+0", action: "Zoom to 100%" },
      { keys: "Shift+1", action: "Zoom to fit" },
      { keys: "Shift+2", action: "Zoom to selection" },
      { keys: "Click", action: "Select a frame" },
      { keys: "Shift + click", action: "Add to the selection or remove from it" },
      { keys: "Drag on empty space", action: "Select what the marquee touches" },
      { keys: "Drag a frame", action: "Move; Shift locks to one axis" },
      { keys: "Arrow keys", action: "Move the selection 1px; with Shift, 10px" },
      { keys: "N and Shift+N", action: "Next and previous frame" },
      { keys: "Cmd/Ctrl+A", action: "Select all" },
      { keys: "Double click, or Enter", action: "Interact inside the frame" },
      { keys: "Esc", action: "Leave the frame; undo the drag; clear the selection" },
    ],
  },

  shell: {
    restoreChrome: "Show chrome (Shift+C)",
    frameTitle: (product) => `${product} preview`,
    frameSize: (width, height) => `${width} × ${height}`,
    noRoute: "No route for this address",
    noRouteHint: "does not match any declared route. Choose a screen from the navigation.",
    outsideHandoff: "Outside this handoff scope",
    outsideHandoffHint:
      "This link only allows review of the scenarios, routes, and components listed in the handoff. Choose an available item from the navigation.",
    empty: "Nothing to show yet",
    emptyHint: "The product has not registered any screens or components yet.",
  },
};

/** Override por grupo. O que não vier declarado fica no padrão. */
export type LabelsOverride = {
  [Group in keyof Labels]?: Partial<Labels[Group]>;
};

/**
 * Mescla um grupo por vez. Dois níveis bastam porque a estrutura tem dois, e
 * mesclagem profunda genérica engoliria erro de digitação em vez de deixar o
 * TypeScript reclamar.
 */
export function resolveLabels(override?: LabelsOverride): Labels {
  if (!override) return DEFAULT_LABELS;

  const merged: Labels = { ...DEFAULT_LABELS };
  for (const key of Object.keys(DEFAULT_LABELS) as (keyof Labels)[]) {
    const group = override[key];
    // O cast é aqui porque o TypeScript perde a correlação entre a chave e o tipo
    // do grupo dentro do laço. A superfície pública continua tipada: quem escreve
    // `theme.labels` é checado contra `LabelsOverride`.
    if (group) (merged as Record<string, unknown>)[key] = { ...DEFAULT_LABELS[key], ...group };
  }
  return merged;
}

/**
 * Rótulos resolvidos, para o chrome inteiro.
 *
 * O padrão do contexto é o português, então `StageEmpty` — exportado e
 * montável fora do `DesignSpace` — continua funcionando sem provider.
 */
export const LabelsContext = createContext<Labels>(DEFAULT_LABELS);

export function useLabels(): Labels {
  return useContext(LabelsContext);
}

/* ------------------------------------------------------------------ *
 * Compatibilidade
 * ------------------------------------------------------------------ */

/** @deprecated Use `useLabels().network`. */
export const NETWORK_LABELS = DEFAULT_LABELS.network;
