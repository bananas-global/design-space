import { expect, test, type Page } from "@playwright/test";
import { FRAME_SELECTOR } from "@brucesantos/design-space/testing";

/**
 * Caminhos contra o preview: a aba Caminhos, o canvas de caminhos com as
 * setas, a gravação de um caminho novo andando pelas telas e o código que ele
 * vira. O template declara dois caminhos em `product.ts`.
 */

const sidebar = (page: Page) => page.locator(".ds-sidebar");
const walkthroughsTab = (page: Page) => sidebar(page).getByRole("tab", { name: "Walkthroughs" });
const item = (page: Page, id: string) => page.locator(`[data-ds-board-item="${id}"]`);
const ui = (page: Page, id: string) => page.frameLocator(`[data-ds-board-item="${id}"] iframe`);

test.describe("caminhos", () => {
  test("o canvas de caminhos mostra cada passo num quadro, com as setas e o que leva de um ao outro", async ({ page }) => {
    await page.goto("/?canvas=walkthroughs");
    await expect(page.locator(".ds-board")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(".ds-board__title-text")).toHaveText([
      "Aprovar uma solicitação",
      "Aprovação bloqueada por documento",
    ]);
    await expect(page.locator(".ds-board__item")).toHaveCount(5);
    await expect(page.locator(".ds-board__arrow")).toHaveCount(3);
    await expect(page.locator(".ds-board__via").first()).toHaveText("Abrir a solicitação");
    await expect(ui(page, "aprovar-uma-solicitacao:1").getByRole("button", { name: "Aprovar" })).toBeVisible();
    // A aba da navegação é a de Caminhos.
    await expect(walkthroughsTab(page)).toHaveAttribute("aria-selected", "true");
  });

  test("abrir um passo pela aba leva a câmera a ele, e andar dentro do quadro segue para o passo seguinte", async ({ page }) => {
    await page.goto("/?canvas=walkthroughs");
    await expect(page.locator(".ds-board")).toHaveAttribute("data-ready", "true");
    await sidebar(page).getByRole("button", { name: /2\. Detalhe da solicitação/ }).first().click();
    await expect(page).toHaveURL(/walkthroughId=aprovar-uma-solicitacao.*walkthroughStep=2/);
    await expect(item(page, "aprovar-uma-solicitacao:1")).toHaveAttribute("data-selected", "true");

    // Entra no quadro e volta para a fila pela UI: o passo 3, não o 1.
    await item(page, "aprovar-uma-solicitacao:1").dblclick();
    await ui(page, "aprovar-uma-solicitacao:1").getByRole("button", { name: "Voltar para a fila" }).click();
    await expect(page).toHaveURL(/walkthroughStep=3/);
    await expect(item(page, "aprovar-uma-solicitacao:2")).toHaveAttribute("data-selected", "true");
    await expect(item(page, "aprovar-uma-solicitacao:2")).toHaveAttribute("data-entered", "true");
  });

  test("Novo caminho abre o editor gravando, e o rascunho vira código para colar no produto", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/requests?scenario=requests.queue");
    await walkthroughsTab(page).click();
    await sidebar(page).getByRole("button", { name: "New walkthrough" }).click();

    // O editor: nome em foco, gravando, e a tela aberta já é o passo 1.
    const editor = sidebar(page).locator(".ds-walkthrough-editor");
    await expect(editor.getByLabel("Walkthrough name")).toBeFocused();
    await expect(editor.locator(".ds-walkthrough-rec")).toHaveAttribute("data-on", "true");
    await editor.getByLabel("Walkthrough name").fill("Revisar a fila");

    // Andar dentro da UI do produto grava, sem tirar o editor da vista.
    await page.frameLocator(FRAME_SELECTOR).locator("a[href^=\"/requests/\"]").first().click();
    await expect(editor.locator(".ds-walkthrough-step__name")).toHaveText([
      "Fila de solicitações",
      "Detalhe da solicitação",
    ]);
    await editor.getByRole("button", { name: "Pause" }).click();
    await editor.getByLabel("What leads to step 2").fill("Abrir a primeira");

    await editor.getByRole("button", { name: "Copy code" }).click();
    await expect(editor.locator(".ds-walkthrough__notice")).toHaveText(/Code copied/);
    const code = await page.evaluate(() => navigator.clipboard.readText());
    expect(code).toContain('id: "revisar-a-fila"');
    expect(code).toContain('{ route: "/requests", scenario: "requests.queue" }');
    expect(code).toContain('via: "Abrir a primeira"');

    await editor.getByRole("button", { name: "Done" }).click();
    const draft = sidebar(page).locator(".ds-walkthrough").last();
    await expect(draft.locator(".ds-group-section__title")).toHaveText("Revisar a fila");
    await expect(draft.getByRole("button", { name: "Revisar a fila actions" })).toBeVisible();

    // O rascunho sobrevive à recarga: fica no navegador.
    await page.reload();
    await walkthroughsTab(page).click();
    await expect(sidebar(page).locator(".ds-walkthrough").filter({ hasText: "Revisar a fila" })).toBeVisible();
  });
});
