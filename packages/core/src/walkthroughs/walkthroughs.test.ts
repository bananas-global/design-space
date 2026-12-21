import { describe, expect, it } from "vitest";
import { walkthroughArrow } from "../board/arrows.js";
import { createRegistry } from "../registry/index.js";
import type { WalkthroughDefinition, ProductDefinition } from "../types/index.js";
import {
  walkthroughItemId,
  walkthroughSlug,
  walkthroughToCode,
  newDraftId,
  nextStepOf,
  openStepOf,
  parseWalkthroughDrafts,
  parseWalkthroughItemId,
  sameStep,
  serializeWalkthroughDrafts,
  stepFromLocation,
  stepMatches,
} from "./index.js";

const Screen = () => null;

const product: ProductDefinition = {
  id: "reference",
  name: "Reference",
  personas: [{ id: "reviewer", name: "Reviewer", permissions: [] }],
  fixtures: [{ id: "base", label: "Base", data: {} }],
  routes: [
    { path: "/requests", screen: Screen, name: "Queue", group: "Requests" },
    { path: "/requests/:id", screen: Screen, name: "Detail", group: "Requests", params: { id: "REQ-1" } },
    { path: "/billing", screen: Screen, name: "Billing" },
  ],
  scenarios: [
    { id: "queue.full", title: "Full queue", route: "/requests", persona: "reviewer", fixture: "base" },
    { id: "detail.blocked", title: "Blocked", route: "/requests/REQ-7", persona: "reviewer", fixture: "base" },
  ],
};
const registry = createRegistry(product);
const at = (path: string, scenario?: string, controls: Record<string, string> = {}) => ({
  path,
  scenario,
  component: undefined,
  controls,
});

describe("o passo que o endereço aberto representa", () => {
  it("a tela, sem o que ela abriria sozinha", () => {
    expect(stepFromLocation(registry, at("/requests"))).toEqual({ route: "/requests" });
    // O exemplo da rota não vira parâmetro do passo.
    expect(stepFromLocation(registry, at("/requests/REQ-1"))).toEqual({ route: "/requests/:id" });
    expect(stepFromLocation(registry, at("/requests/REQ-9"))).toEqual({
      route: "/requests/:id",
      params: { id: "REQ-9" },
    });
  });

  it("o cenário só quando ele é da tela, e o caminho dele não vira parâmetro", () => {
    expect(stepFromLocation(registry, at("/requests/REQ-7", "detail.blocked"))).toEqual({
      route: "/requests/:id",
      scenario: "detail.blocked",
    });
    expect(stepFromLocation(registry, at("/billing", "queue.full"))).toEqual({ route: "/billing" });
  });

  it("os controles que a URL pede", () => {
    expect(stepFromLocation(registry, at("/requests", undefined, { rows: "empty" }))).toEqual({
      route: "/requests",
      controls: { rows: "empty" },
    });
  });

  it("componente aberto, ou caminho que não é tela, não é passo", () => {
    expect(stepFromLocation(registry, { ...at("/"), component: "actions.button" })).toBeUndefined();
    expect(stepFromLocation(registry, at("/nowhere"))).toBeUndefined();
  });

  it("dois passos iguais ignoram o rótulo da seta", () => {
    expect(sameStep({ route: "/requests", via: "a" }, { route: "/requests" })).toBe(true);
    expect(sameStep({ route: "/requests/:id", params: { id: "1" } }, { route: "/requests/:id" })).toBe(false);
    expect(sameStep({ route: "/requests", controls: { a: "1" } }, { route: "/requests", controls: { a: "2" } })).toBe(
      false,
    );
  });
});

describe("qual passo está aberto", () => {
  const walkthrough: WalkthroughDefinition = {
    id: "decide",
    title: "Decide",
    steps: [
      { route: "/requests" },
      { route: "/requests/:id", params: { id: "REQ-9" } },
      { route: "/requests/:id", scenario: "detail.blocked" },
    ],
  };

  it("casa tela, parâmetro fixado e cenário fixado", () => {
    expect(stepMatches(registry, walkthrough.steps[1]!, at("/requests/REQ-9"))).toBe(true);
    expect(stepMatches(registry, walkthrough.steps[1]!, at("/requests/REQ-1"))).toBe(false);
    expect(stepMatches(registry, walkthrough.steps[2]!, at("/requests/REQ-7", "detail.blocked"))).toBe(true);
    expect(stepMatches(registry, walkthrough.steps[2]!, at("/requests/REQ-7"))).toBe(false);
  });

  it("o primeiro passo que casa", () => {
    expect(openStepOf(registry, walkthrough, at("/requests"))).toBe(0);
    expect(openStepOf(registry, walkthrough, at("/requests/REQ-7", "detail.blocked"))).toBe(2);
    expect(openStepOf(registry, walkthrough, at("/billing"))).toBeUndefined();
  });

  it("a mesma tela duas vezes: o passo da URL desempata, se ainda casa", () => {
    const loop: WalkthroughDefinition = {
      id: "loop",
      title: "Ida e volta",
      steps: [{ route: "/requests" }, { route: "/requests/:id" }, { route: "/requests" }],
    };
    expect(openStepOf(registry, loop, at("/requests"), 2)).toBe(2);
    expect(openStepOf(registry, loop, at("/requests"))).toBe(0);
    // O passo da URL ficou para trás: vale o primeiro que casa.
    expect(openStepOf(registry, loop, at("/requests"), 1)).toBe(0);
    // Quem estava no passo 2 e voltou à fila foi ao 3, não ao 1.
    expect(nextStepOf(registry, loop, 1, at("/requests"))).toBe(2);
    expect(nextStepOf(registry, loop, 2, at("/requests/REQ-1"))).toBe(1);
    expect(nextStepOf(registry, loop, 0, at("/billing"))).toBeUndefined();
  });

  it("andando pela UI, a tela basta: o cenário do passo não precisa vir junto", () => {
    // O passo 3 fixa o cenário da tela; quem chega navegando chega sem ele.
    expect(nextStepOf(registry, walkthrough, 1, at("/requests/REQ-7"))).toBe(2);
    expect(openStepOf(registry, walkthrough, at("/requests/REQ-7"), 2)).toBe(2);
    // Sem o passo na URL, só o casamento inteiro vale: o 2 fixa outro id e o 3, o cenário.
    expect(openStepOf(registry, walkthrough, at("/requests/REQ-7"))).toBeUndefined();
  });

  it("id do quadro de um passo, ida e volta", () => {
    expect(parseWalkthroughItemId(walkthroughItemId("draft-2", 3))).toEqual({ walkthrough: "draft-2", index: 3 });
    expect(parseWalkthroughItemId(walkthroughItemId("a:b", 0))).toEqual({ walkthrough: "a:b", index: 0 });
    expect(parseWalkthroughItemId("nope")).toBeUndefined();
  });
});

describe("rascunhos no navegador", () => {
  it("ida e volta, descartando o que não tem forma de caminho", () => {
    const drafts: WalkthroughDefinition[] = [
      { id: "draft-1", title: "Um", steps: [{ route: "/requests", via: "Entrar" }, { route: "/billing" }] },
    ];
    expect(parseWalkthroughDrafts(serializeWalkthroughDrafts(drafts))).toEqual(drafts);
    expect(parseWalkthroughDrafts("{")).toEqual([]);
    expect(parseWalkthroughDrafts(JSON.stringify({ id: "draft-1" }))).toEqual([]);
    // Só rascunho: um caminho declarado não mora no navegador.
    expect(parseWalkthroughDrafts(JSON.stringify([{ id: "decide", title: "x", steps: [] }]))).toEqual([]);
    expect(
      parseWalkthroughDrafts(JSON.stringify([{ id: "draft-3", title: "x", steps: [{ route: 4 }, { route: "/billing", params: [1] }] }])),
    ).toEqual([{ id: "draft-3", title: "x", steps: [{ route: "/billing" }] }]);
  });

  it("um id novo não repete os que existem", () => {
    expect(newDraftId([])).toBe("draft-1");
    expect(newDraftId(["draft-1", "draft-3"])).toBe("draft-2");
  });
});

describe("para o código", () => {
  it("a declaração para colar no produto, com o id tirado do título", () => {
    const code = walkthroughToCode({
      id: "draft-4",
      title: "Aprovar uma solicitação",
      steps: [
        { route: "/requests", scenario: "queue.full" },
        { route: "/requests/:id", params: { id: "REQ-9" }, controls: { "has-docs": "no" }, via: "Abrir \"REQ-9\"" },
      ],
    });
    expect(code).toBe(
      [
        "{",
        '  id: "aprovar-uma-solicitacao",',
        '  title: "Aprovar uma solicitação",',
        "  steps: [",
        '    { route: "/requests", scenario: "queue.full" },',
        '    { route: "/requests/:id", params: { id: "REQ-9" }, controls: { "has-docs": "no" }, via: "Abrir \\"REQ-9\\"" },',
        "  ],",
        "},",
      ].join("\n"),
    );
  });

  it("o id sai do título mesmo sem letra nenhuma", () => {
    expect(walkthroughSlug("  Revisão — 2ª etapa! ")).toBe("revisao-2-etapa");
    expect(walkthroughSlug("!!!")).toBe("caminho");
  });
});

describe("a seta entre dois quadros", () => {
  const box = (x: number, y: number) => ({ x, y, width: 100, height: 60 });

  it("lado a lado: do lado direito de um ao esquerdo do outro, reta", () => {
    const arrow = walkthroughArrow(box(0, 0), box(200, 0));
    expect(arrow.d).toBe("M 100 30 C 150 30, 150 30, 200 30");
    expect(arrow.end).toEqual({ x: 200, y: 30 });
    expect(arrow.angle).toBe(0);
    expect(arrow.middle).toEqual({ x: 150, y: 30 });
  });

  it("para trás: sai pela esquerda e aponta para a esquerda", () => {
    const arrow = walkthroughArrow(box(400, 0), box(0, 0));
    expect(arrow.d.startsWith("M 400 30")).toBe(true);
    expect(arrow.end).toEqual({ x: 100, y: 30 });
    expect(arrow.angle).toBe(180);
  });

  it("um embaixo do outro: de baixo para cima", () => {
    const arrow = walkthroughArrow(box(0, 0), box(0, 300));
    expect(arrow.end).toEqual({ x: 50, y: 300 });
    expect(arrow.angle).toBe(90);
  });

  it("quadros encostados: a curva ainda sai reta de cada lado", () => {
    const arrow = walkthroughArrow(box(0, 0), box(100, 0));
    expect(arrow.d).toBe("M 100 30 C 140 30, 60 30, 100 30");
  });
});

describe("validação dos caminhos declarados", () => {
  const issues = (walkthroughs: unknown) =>
    createRegistry({ ...product, walkthroughs } as ProductDefinition).issues.filter((issue) => issue.where.startsWith("walkthrough:") || issue.message.includes("`walkthroughs`"));

  it("caminho bem declarado não tem aviso", () => {
    expect(issues([{ id: "decide", title: "Decide", steps: [{ route: "/requests" }, { route: "/requests/:id", scenario: "detail.blocked" }] }])).toEqual([]);
  });

  it("rota que não existe, cenário de outra tela, id repetido e caminho vazio", () => {
    const found = issues([
      { id: "a", title: "A", steps: [{ route: "/nowhere" }, { route: "/billing", scenario: "queue.full" }, { route: "/billing", scenario: "missing" }] },
      { id: "a", title: "", steps: [] },
    ]);
    expect(found.map((issue) => `${issue.level} ${issue.where}`)).toEqual([
      "error walkthrough:a/step:1",
      "error walkthrough:a/step:2",
      "error walkthrough:a/step:3",
      "error walkthrough:a",
      "error walkthrough:a",
      "warning walkthrough:a",
    ]);
  });
});
