import { expect, test, type Page } from "@playwright/test";

/**
 * Fluxos desenhados contra o preview: a aba Fluxos, o canvas de fluxos com as
 * setas, a gravação de um fluxo novo andando pelas telas e o código que ele
 * vira. O template declara dois fluxos em `product.ts`.
 */

const sidebar = (page: Page) => page.locator(".ds-sidebar");
const flowsTab = (page: Page) => sidebar(page).getByRole("tab", { name: "Flows" });
const item = (page: Page, id: string) => page.locator(`[data-ds-board-item="${id}"]`);
const ui = (page: Page, id: string) => page.frameLocator(`[data-ds-board-item="${id}"] iframe`);

test.describe("fluxos desenhados", () => {
  test("o canvas de fluxos mostra cada passo num quadro, com as setas e o que leva de um ao outro", async ({ page }) => {
    await page.goto("/?canvas=flows");
    await expect(page.locator(".ds-board")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(".ds-board__title-text")).toHaveText([
      "Aprovar uma solicitação",
      "Aprovação bloqueada por documento",
    ]);
    await expect(page.locator(".ds-board__item")).toHaveCount(5);
    await expect(page.locator(".ds-board__arrow")).toHaveCount(3);
    await expect(page.locator(".ds-board__via").first()).toHaveText("Abrir a solicitação");
    await expect(ui(page, "aprovar-uma-solicitacao:1").getByRole("button", { name: "Aprovar" })).toBeVisible();
    // A aba da navegação é a de Fluxos.
    await expect(flowsTab(page)).toHaveAttribute("aria-selected", "true");
  });

  test("abrir um passo pela aba leva a câmera a ele, e andar dentro do quadro segue para o passo seguinte", async ({ page }) => {
    await page.goto("/?canvas=flows");
    await expect(page.locator(".ds-board")).toHaveAttribute("data-ready", "true");
    await sidebar(page).getByRole("button", { name: /2\. Detalhe da solicitação/ }).first().click();
    await expect(page).toHaveURL(/flowId=aprovar-uma-solicitacao.*flowStep=2/);
    await expect(item(page, "aprovar-uma-solicitacao:1")).toHaveAttribute("data-selected", "true");

    // Entra no quadro e volta para a fila pela UI: o passo 3, não o 1.
    await item(page, "aprovar-uma-solicitacao:1").dblclick();
    await ui(page, "aprovar-uma-solicitacao:1").getByRole("button", { name: "Voltar para a fila" }).click();
    await expect(page).toHaveURL(/flowStep=3/);
    await expect(item(page, "aprovar-uma-solicitacao:2")).toHaveAttribute("data-selected", "true");
    await expect(item(page, "aprovar-uma-solicitacao:2")).toHaveAttribute("data-entered", "true");
  });

  test("Novo fluxo grava as telas abertas, e o rascunho vira código para colar no produto", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/requests?scenario=requests.queue");
    await flowsTab(page).click();
    await sidebar(page).getByRole("button", { name: "New flow" }).click();
    await expect(sidebar(page).locator(".ds-flow-recording")).toContainText('Recording "Untitled flow 1"');

    await sidebar(page).getByRole("tab", { name: "Screens" }).click();
    await sidebar(page).getByRole("button", { name: "Detalhe da solicitação" }).click();
    await sidebar(page).getByRole("button", { name: "Stop recording" }).click();
    await expect(sidebar(page).locator(".ds-flow-recording")).toHaveCount(0);

    await flowsTab(page).click();
    // O rascunho é o último: depois dos declarados. O nome muda no meio do teste.
    const draft = sidebar(page).locator(".ds-flow").last();
    await expect(draft.locator(".ds-group-section__title")).toHaveText("Untitled flow 1");
    await expect(draft.locator(".ds-flow__steps .ds-item__title")).toHaveText([
      "1. Fila de solicitações",
      "2. Detalhe da solicitação",
    ]);

    await draft.getByRole("button", { name: "Edit" }).click();
    await draft.getByLabel("Flow name").fill("Revisar a fila");
    await draft.getByLabel("What leads to step 2").fill("Abrir a primeira");
    await draft.getByRole("button", { name: "Done" }).click();
    await draft.getByRole("button", { name: "Copy code" }).click();
    await expect(draft.getByRole("status")).toHaveText(/Code copied/);
    const code = await page.evaluate(() => navigator.clipboard.readText());
    expect(code).toContain('id: "revisar-a-fila"');
    expect(code).toContain('{ route: "/requests", scenario: "requests.queue" }');
    expect(code).toContain('via: "Abrir a primeira"');

    // O rascunho sobrevive à recarga: fica no navegador.
    await page.reload();
    await flowsTab(page).click();
    await expect(sidebar(page).locator(".ds-flow").filter({ hasText: "Revisar a fila" })).toBeVisible();
  });
});
