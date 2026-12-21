import { describe, expect, it } from "vitest";

import { componentControlsOf, componentMatrixControlsOf, createRegistry } from "../registry/index.js";
import { hasErrors, validateProduct } from "../registry/validate.js";
import { componentUrl } from "../deploy/index.js";
import type { ComponentPreview, Control, ProductDefinition, RouteDefinition } from "../types/index.js";
import { applyOverrides } from "./params.js";
import { navigationTarget, parseControls, serializeControls } from "./state.js";

const screen = (() => null) as unknown as RouteDefinition["screen"];
const preview = () => null;

/** Um botão com três dimensões de variação e um campo com outra, sem relação. */
const button: ComponentPreview = {
  id: "actions.button",
  name: "Botão",
  preview,
  fixtures: [
    { id: "default", label: "Padrão", data: { label: "Continuar" } },
    { id: "long", label: "Rótulo longo", data: { label: "Continuar para a próxima etapa" } },
  ],
  controls: [
    {
      id: "variant",
      label: "Variante",
      options: [
        { value: "primary", label: "Primária" },
        { value: "secondary", label: "Secundária" },
        { value: "danger", label: "Perigo" },
      ],
    },
    {
      id: "size",
      label: "Tamanho",
      default: "md",
      options: [
        { value: "sm", label: "Pequeno" },
        { value: "md", label: "Médio" },
        { value: "lg", label: "Grande" },
      ],
    },
    {
      id: "state",
      label: "Estado",
      options: [
        { value: "enabled", label: "Habilitado" },
        { value: "disabled", label: "Desabilitado" },
      ],
    },
  ],
};

function catalogProduct(overrides: Partial<ProductDefinition> = {}): ProductDefinition {
  return {
    id: "acme",
    name: "Acme",
    personas: [{ id: "analyst", name: "Analista", permissions: [] }],
    fixtures: [{ id: "orders", label: "Pedidos", data: {} }],
    components: [
      button,
      {
        id: "forms.field",
        name: "Campo",
        preview,
        // Só controles, sem fixture. `size` existe aqui com outras opções.
        controls: [
          {
            id: "size",
            label: "Tamanho",
            options: [
              { value: "compact", label: "Compacto" },
              { value: "regular", label: "Regular" },
            ],
          },
        ],
      },
      { id: "feedback.notice", name: "Aviso", preview },
    ],
    routes: [
      {
        path: "/orders",
        screen,
        name: "Lista de pedidos",
        controls: [
          {
            id: "table",
            title: "Tabela",
            controls: [
              {
                id: "rows",
                label: "Linhas",
                options: [
                  { value: "many", label: "Muitas" },
                  { value: "none", label: "Nenhuma" },
                ],
              },
            ],
          },
        ],
      },
    ],
    scenarios: [],
    ...overrides,
  };
}

const registry = createRegistry(catalogProduct());

describe("resolução dos controles de um componente", () => {
  it("padrão é `default` ou a primeira opção, na ordem declarada", () => {
    expect(registry.resolveComponentControls("actions.button")).toEqual({
      values: { variant: "primary", size: "md", state: "enabled" },
      invalid: [],
    });
  });

  it("a URL manda sobre o padrão", () => {
    expect(
      registry.resolveComponentControls("actions.button", { variant: "danger", size: "lg" }).values,
    ).toEqual({ variant: "danger", size: "lg", state: "enabled" });
  });

  it("valor inválido cai no padrão e é relatado; controle desconhecido também", () => {
    const { values, invalid } = registry.resolveComponentControls("actions.button", {
      size: "xl",
      ghost: "1",
    });
    expect(values.size).toBe("md");
    expect(invalid).toEqual([
      { id: "size", value: "xl", reason: "invalid-value", fallback: "md" },
      { id: "ghost", value: "1", reason: "unknown-control" },
    ]);
  });

  it("componente sem controles, ou inexistente, não tem valores", () => {
    expect(registry.resolveComponentControls("feedback.notice").values).toEqual({});
    expect(registry.resolveComponentControls("missing").values).toEqual({});
    expect(registry.resolveComponentControls(undefined).values).toEqual({});
  });
});

describe("controles de componente na URL (`c.<id>`)", () => {
  it("parse aplica os padrões e o que a URL pede", () => {
    expect(parseControls("?component=actions.button", registry).componentControls).toEqual({
      variant: "primary",
      size: "md",
      state: "enabled",
    });
    const combined = parseControls("?component=actions.button&c.variant=danger&c.size=lg", registry);
    expect(combined.componentControls).toEqual({ variant: "danger", size: "lg", state: "enabled" });
    // Os `c.*` de um componente não viram controles de tela, e vice-versa.
    expect(combined.screenControls).toBeUndefined();
    expect(parseControls("?c.rows=none", registry, "/orders").componentControls).toBeUndefined();
  });

  it("valor inválido na URL cai no padrão", () => {
    expect(
      parseControls("?component=actions.button&c.size=xl", registry).componentControls?.size,
    ).toBe("md");
  });

  it("componente sem controles não carrega o campo, e a URL dele continua a de antes", () => {
    const plain = parseControls("?component=feedback.notice&c.variant=danger", registry);
    expect(plain.componentControls).toBeUndefined();
    expect(serializeControls(plain, registry)).toBe("?component=feedback.notice");
  });

  it("serializa só o que difere do padrão, depois da fixture e na ordem declarada", () => {
    const plain = parseControls("?component=actions.button", registry);
    expect(serializeControls(plain, registry)).toBe("?component=actions.button&fixture=default");
    expect(
      serializeControls(
        { ...plain, componentControls: { ...plain.componentControls!, size: "lg", variant: "danger" } },
        registry,
      ),
    ).toBe("?component=actions.button&fixture=default&c.variant=danger&c.size=lg");
  });

  it("ida e volta pela URL preserva a combinação, com fixture e ambiente", () => {
    const search = "?component=actions.button&fixture=long&c.variant=danger&c.state=disabled&viewport=mobile";
    expect(serializeControls(parseControls(search, registry), registry)).toBe(search);
    // Componente só com controles, sem fixture.
    const field = "?component=forms.field&c.size=regular";
    expect(serializeControls(parseControls(field, registry), registry)).toBe(field);
  });

  it("voltar ao padrão tira o parâmetro", () => {
    const state = parseControls("?component=actions.button&c.size=lg", registry);
    expect(
      serializeControls(
        { ...state, componentControls: { ...state.componentControls!, size: "md" } },
        registry,
      ),
    ).toBe("?component=actions.button&fixture=default");
  });

  it("trocar de componente não leva um `c.*` que não é dele", () => {
    const state = parseControls("?component=actions.button&c.variant=danger&c.size=lg", registry);
    // O mesmo estado, apontado para outro componente: `variant` não existe lá, e
    // `lg` não é opção do `size` de lá.
    expect(serializeControls({ ...state, component: "forms.field", fixture: undefined }, registry)).toBe(
      "?component=forms.field",
    );
    expect(serializeControls({ ...state, component: "feedback.notice", fixture: undefined }, registry)).toBe(
      "?component=feedback.notice",
    );
    // E um link colado com `c.*` de outro componente cai no padrão.
    const pasted = parseControls("?component=forms.field&c.variant=danger&c.size=lg", registry);
    expect(pasted.componentControls).toEqual({ size: "compact" });
    expect(serializeControls(pasted, registry)).toBe("?component=forms.field");
  });

  it("abrir uma tela a partir de um componente deixa os controles dele para trás", () => {
    const state = parseControls("?component=actions.button&c.variant=danger", registry);
    expect(
      serializeControls({ ...state, component: undefined, fixture: undefined }, registry, "/orders"),
    ).toBe("");
  });

  it("`applyOverrides` e `componentUrl` escrevem `componentControls` como `c.*`", () => {
    const params = new URLSearchParams();
    applyOverrides(params, { componentControls: { variant: "danger" } });
    expect(params.toString()).toBe("c.variant=danger");

    const url = componentUrl(button, {
      origin: "https://acme.example",
      overrides: { componentControls: { variant: "danger", size: "lg" } },
    });
    expect(url).toBe("https://acme.example/?component=actions.button&fixture=default&c.variant=danger&c.size=lg");
  });
});

describe("validação dos controles de componente", () => {
  const withButton = (controls: unknown) =>
    catalogProduct({ components: [{ ...button, controls: controls as ComponentPreview["controls"] }] });

  it("o produto de referência é válido e sem aviso", () => {
    expect(validateProduct(catalogProduct())).toEqual([]);
  });

  it("id de controle é único no componente, e dois componentes podem repetir o id", () => {
    const option = [{ value: "1", label: "1" }];
    const issues = validateProduct(
      withButton([
        { id: "x", label: "X", options: option },
        { id: "x", label: "Y", options: option },
      ]),
    );
    expect(issues.map((issue) => `${issue.where}: ${issue.message}`)).toEqual([
      "component:actions.button/control:x: `id` de controle duplicado no componente: `x`.",
    ]);
    // `size` aparece em `actions.button` e em `forms.field` no produto de referência.
    expect(hasErrors(validateProduct(catalogProduct()))).toBe(false);
  });

  it("`default` precisa estar nas opções, opção precisa existir e o id vai para a URL", () => {
    const issues = validateProduct(
      withButton([
        { id: "x", label: "X", default: "3", options: [{ value: "1", label: "1" }] },
        { id: "y", label: "Y", options: [] },
        { id: "com espaço", label: "Z", options: [{ value: "1", label: "1" }] },
        { id: "w", label: "", options: [{ value: "1", label: "" }, { value: "1", label: "Um" }] },
      ]),
    );
    expect(hasErrors(issues)).toBe(true);
    const messages = issues.map((issue) => `${issue.where} ${issue.message}`).join("\n");
    expect(messages).toContain("component:actions.button/control:x `default` não é uma das opções: `3`");
    expect(messages).toContain("control:y `options` precisa de ao menos uma opção.");
    expect(messages).toContain("Id de controle inválido: `com espaço`");
    expect(messages).toContain("control:w `label` do controle é obrigatório.");
    expect(messages).toContain("control:w Opção duplicada: `1`.");
  });

  it("`controls` que não é lista é erro, sem quebrar a validação", () => {
    const issues = validateProduct(withButton({ variant: "danger" }));
    expect(issues.map((issue) => `${issue.where}: ${issue.message}`)).toEqual([
      "component:actions.button: `controls`, quando informado, deve ser uma lista de controles.",
    ]);
  });
});

describe("\"todos os valores\" de um controle (`c.<id>=*`)", () => {
  const openOnAny = (ids: string[]) =>
    createRegistry(
      catalogProduct({
        components: [
          {
            ...button,
            controls: button.controls!.map((control) =>
              ids.includes(control.id) ? { ...control, default: "*" } : control,
            ),
          },
        ],
      }),
    );

  it("`*` é um valor válido de todo controle de componente, e fica no estado", () => {
    const state = parseControls("?component=actions.button&c.variant=*&c.size=lg", registry);
    expect(state.componentControls).toEqual({ variant: "*", size: "lg", state: "enabled" });
    expect(registry.resolveComponentControls("actions.button", { variant: "*" })).toEqual({
      values: { variant: "*", size: "md", state: "enabled" },
      invalid: [],
    });
  });

  it("sem nada na URL, cada controle abre no padrão dele — nenhum em `*`", () => {
    const state = parseControls("?component=actions.button", registry);
    expect(state.componentControls).toEqual({ variant: "primary", size: "md", state: "enabled" });
  });

  it("serializa `c.<id>=*` sem escapar, na ordem declarada, e a ida e volta preserva", () => {
    const search = "?component=actions.button&fixture=long&c.variant=*&c.size=lg&c.state=*&viewport=mobile";
    expect(serializeControls(parseControls(search, registry), registry)).toBe(search);
    // A matriz completa: todo controle em `*`.
    const all = parseControls("?component=actions.button&c.variant=*&c.size=*&c.state=*", registry);
    expect(all.componentControls).toEqual({ variant: "*", size: "*", state: "*" });
    expect(serializeControls(all, registry)).toBe(
      "?component=actions.button&fixture=default&c.variant=*&c.size=*&c.state=*",
    );
  });

  it("fixar no padrão tira o parâmetro: a ausência é o valor inicial do controle", () => {
    const state = parseControls("?component=actions.button&c.variant=*&c.size=*", registry);
    const next = { ...state, componentControls: { ...state.componentControls, size: "md" } };
    expect(serializeControls(next, registry)).toBe("?component=actions.button&fixture=default&c.variant=*");
  });

  it("valor inválido cai no valor inicial, com `*` continuando válido nos outros", () => {
    const resolution = registry.resolveComponentControls("actions.button", { size: "xl", state: "*" });
    expect(resolution.values).toEqual({ variant: "primary", size: "md", state: "*" });
    expect(resolution.invalid).toEqual([{ id: "size", value: "xl", reason: "invalid-value", fallback: "md" }]);
  });

  it("`*` não atravessa a troca de componente nem vale em controle de tela", () => {
    const state = parseControls("?component=actions.button&c.size=*", registry);
    const other = { ...state, component: "feedback.notice", fixture: undefined };
    expect(serializeControls(other, registry)).toBe("?component=feedback.notice");
    // Numa tela, `*` não é opção: cai no padrão, como qualquer valor inválido.
    const onScreen = registry.resolveControls(registry.screenForPath("/orders"), { requested: { rows: "*" } });
    expect(onScreen.values).toEqual({ rows: "many" });
    expect(onScreen.invalid).toEqual([{ id: "rows", value: "*", reason: "invalid-value", fallback: "many" }]);
  });

  it("`default: \"*\"` faz o controle abrir em todos os valores; aí quem vai para a URL é o valor fixado", () => {
    const open = openOnAny(["variant", "size"]);
    const initial = parseControls("?component=actions.button", open);
    expect(initial.componentControls).toEqual({ variant: "*", size: "*", state: "enabled" });
    expect(serializeControls(initial, open)).toBe("?component=actions.button&fixture=default");

    // Fixar escreve o valor, mesmo o que seria o padrão sem `default: "*"`.
    const pinned = parseControls("?component=actions.button&c.variant=primary&c.size=lg", open);
    expect(pinned.componentControls).toEqual({ variant: "primary", size: "lg", state: "enabled" });
    expect(serializeControls(pinned, open)).toBe(
      "?component=actions.button&fixture=default&c.variant=primary&c.size=lg",
    );
    // Valor inválido volta para "todos", que é o valor inicial dele.
    expect(open.resolveComponentControls("actions.button", { size: "xl" }).invalid).toEqual([
      { id: "size", value: "xl", reason: "invalid-value", fallback: "*" },
    ]);
  });

  it("`applyOverrides` e `componentUrl` escrevem `c.<id>=*`", () => {
    const url = componentUrl(button, {
      origin: "https://acme.example",
      overrides: { componentControls: { variant: "*", size: "lg" } },
    });
    expect(url).toBe("https://acme.example/?component=actions.button&fixture=default&c.variant=*&c.size=lg");
  });

  it("a navegação com query própria não leva o `*` do componente", () => {
    const target = navigationTarget(
      "/orders?aba=resumo",
      { path: "/", search: "?component=actions.button&c.variant=*&viewport=mobile" },
      registry,
    );
    expect(target).toEqual({ path: "/orders", search: "?viewport=mobile&aba=resumo" });
  });

  it("validação: `*` é reservado como `value` de opção, e aceito como `default`, só em componente", () => {
    const option = [{ value: "a", label: "A" }];
    const reserved = validateProduct(
      catalogProduct({
        components: [
          { ...button, controls: [{ id: "x", label: "X", options: [...option, { value: "*", label: "Tudo" }] }] },
        ],
      }),
    );
    expect(reserved.map((issue) => `${issue.level} ${issue.where}`)).toEqual([
      "error component:actions.button/control:x",
    ]);
    expect(reserved[0]!.message).toContain("`*` é reservado");

    expect(
      validateProduct(
        catalogProduct({
          components: [{ ...button, controls: [{ id: "x", label: "X", default: "*", options: option }] }],
        }),
      ),
    ).toEqual([]);

    // Na tela nada muda: `*` é um valor como outro, e `default` precisa ser opção.
    const onScreen = (control: object) =>
      validateProduct(
        catalogProduct({
          routes: [
            {
              path: "/orders",
              screen,
              name: "Lista de pedidos",
              controls: [{ id: "table", title: "Tabela", controls: [control as never] }],
            },
          ],
        }),
      );
    expect(onScreen({ id: "rows", label: "Linhas", options: [...option, { value: "*", label: "Tudo" }] })).toEqual([]);
    expect(hasErrors(onScreen({ id: "rows", label: "Linhas", default: "*", options: option }))).toBe(true);
  });
});

/**
 * O mesmo botão, com os controles separados em blocos: duas propriedades que
 * mudam juntas num grupo, uma solta, e um grupo que não é propriedade do
 * componente — é de como vê-lo — e fica fora da matriz completa.
 */
const groupedButton: ComponentPreview = {
  ...button,
  controls: [
    {
      id: "look",
      title: "Aparência",
      note: "Mudam juntas.",
      controls: [button.controls![0] as Control, button.controls![2] as Control],
    },
    button.controls![1] as Control,
    {
      id: "view",
      title: "Visualização",
      matrix: false,
      controls: [
        {
          id: "surface",
          label: "Fundo",
          options: [
            { value: "plain", label: "Liso" },
            { value: "raised", label: "Elevado" },
          ],
        },
      ],
    },
  ],
};

describe("grupos de controles num componente", () => {
  const grouped = createRegistry(catalogProduct({ components: [groupedButton] }));

  it("a lista plana segue a ordem declarada, entrando em cada grupo", () => {
    expect(componentControlsOf(groupedButton).map((control) => control.id)).toEqual([
      "variant",
      "state",
      "size",
      "surface",
    ]);
    // Sem grupo, nada muda.
    expect(componentControlsOf(button).map((control) => control.id)).toEqual(["variant", "size", "state"]);
  });

  it("o grupo não aparece na resolução nem na URL: o parâmetro continua `c.<id>` do controle", () => {
    expect(grouped.resolveComponentControls("actions.button")).toEqual({
      values: { variant: "primary", state: "enabled", size: "md", surface: "plain" },
      invalid: [],
    });
    const search = "?component=actions.button&fixture=default&c.variant=*&c.state=disabled&c.size=lg&c.surface=raised";
    const state = parseControls(search, grouped);
    expect(state.componentControls).toEqual({ variant: "*", state: "disabled", size: "lg", surface: "raised" });
    expect(serializeControls(state, grouped)).toBe(search);
    // O id do grupo não é controle: pedido na URL, vira aviso como qualquer `c.*` desconhecido.
    expect(grouped.resolveComponentControls("actions.button", { look: "x" }).invalid).toEqual([
      { id: "look", value: "x", reason: "unknown-control" },
    ]);
  });

  it("a matriz completa são os controles de fora de grupo e os de grupo sem `matrix: false`", () => {
    expect(componentMatrixControlsOf(groupedButton).map((control) => control.id)).toEqual([
      "variant",
      "state",
      "size",
    ]);
    expect(componentMatrixControlsOf(button).map((control) => control.id)).toEqual(["variant", "size", "state"]);
    expect(componentMatrixControlsOf(undefined)).toEqual([]);
  });

  it("o controle de um grupo fora da matriz continua aceitando `*`, na URL e como `default`", () => {
    expect(grouped.resolveComponentControls("actions.button", { surface: "*" })).toEqual({
      values: { variant: "primary", state: "enabled", size: "md", surface: "*" },
      invalid: [],
    });
  });

  describe("validação", () => {
    const issuesOf = (controls: unknown) =>
      validateProduct(catalogProduct({ components: [{ ...button, controls: controls as never }] })).map(
        (issue) => `${issue.level} ${issue.where}: ${issue.message}`,
      );
    const option = [{ value: "a", label: "A" }];
    const control = (id: string) => ({ id, label: id, options: option });

    it("o componente agrupado do exemplo é válido", () => {
      expect(validateProduct(catalogProduct({ components: [groupedButton] }))).toEqual([]);
    });

    it("grupo precisa de `id`, `title` e uma lista de controles", () => {
      expect(issuesOf([{ controls: [control("x")] }])).toEqual([
        "error component:actions.button/group:0: `id` do grupo de controles é obrigatório.",
        "error component:actions.button/group:0: `title` do grupo é obrigatório.",
      ]);
      // Sem controle nenhum, o grupo é um título sem nada embaixo: aviso, e o painel não o desenha.
      expect(issuesOf([{ id: "g", title: "G", controls: [] }])).toEqual([
        "warning component:actions.button/group:g: Grupo sem controles: ele não aparece no painel.",
      ]);
    });

    it("id de grupo é único no componente; id de controle, no componente inteiro", () => {
      expect(
        issuesOf([
          { id: "g", title: "G", controls: [control("x")] },
          { id: "g", title: "Outro", controls: [control("y")] },
        ]),
      ).toEqual(["error component:actions.button/group:g: `id` de grupo duplicado no componente: `g`."]);
      expect(
        issuesOf([
          control("x"),
          { id: "g", title: "G", controls: [control("x")] },
          { id: "h", title: "H", controls: [control("y"), control("y")] },
        ]),
      ).toEqual([
        "error component:actions.button/group:g/control:x: `id` de controle duplicado no componente: `x`.",
        "error component:actions.button/group:h/control:y: `id` de controle duplicado no componente: `y`.",
      ]);
    });

    it("`matrix`, quando informado, é booleano", () => {
      expect(issuesOf([{ id: "g", title: "G", matrix: "no", controls: [control("x")] }])).toEqual([
        "error component:actions.button/group:g: `matrix`, quando informado, é `true` ou `false`.",
      ]);
      expect(issuesOf([{ id: "g", title: "G", matrix: true, controls: [control("x")] }])).toEqual([]);
    });

    it("não há grupo dentro de grupo, nem item que seja grupo e controle ao mesmo tempo", () => {
      expect(
        issuesOf([{ id: "g", title: "G", controls: [{ id: "h", title: "H", controls: [control("x")] }] }]),
      ).toEqual([
        "error component:actions.button/group:g/control:h: Um grupo de controles não contém outro grupo.",
      ]);
      expect(issuesOf([{ id: "g", title: "G", label: "G", options: option, controls: [control("x")] }])).toEqual([
        "error component:actions.button/group:g: O item tem `options` e `controls`: ou é um controle, ou é um grupo de controles.",
      ]);
    });

    it("dentro do grupo valem as regras de controle de componente: `*` reservado na opção, aceito no `default`", () => {
      expect(
        issuesOf([
          { id: "g", title: "G", controls: [{ id: "x", label: "X", options: [...option, { value: "*", label: "Tudo" }] }] },
        ])[0],
      ).toContain("`*` é reservado");
      expect(
        issuesOf([{ id: "g", title: "G", matrix: false, controls: [{ id: "x", label: "X", default: "*", options: option }] }]),
      ).toEqual([]);
    });
  });
});
