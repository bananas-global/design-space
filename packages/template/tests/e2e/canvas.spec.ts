import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * O canvas contra o preview, com mouse, roda e teclado de verdade.
 *
 * O canvas é a segunda visão do centro: todos os componentes — ou todas as
 * telas — de uma vez, cada um num quadro com a UI viva do produto. Aqui ficam
 * os gestos que só um navegador prova: rolagem que não rola a página, zoom que
 * entra onde o cursor está, arrasto com captura de ponteiro, o quadro que
 * recebe o clique só depois de alguém entrar nele, e o histórico do navegador
 * com vários quadros na página.
 */

const board = (page: Page) => page.locator(".ds-board");
const item = (page: Page, id: string) => page.locator(`[data-ds-board-item="${id}"]`);
const ui = (page: Page, id: string) => page.frameLocator(`[data-ds-board-item="${id}"] iframe`);
const selected = (page: Page) =>
  page
    .locator('.ds-board__item[data-selected="true"]')
    .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset.dsBoardItem));

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  if (!value) throw new Error("Elemento sem caixa.");
  return value;
}

/** Zoom atual do canvas, como escala. */
const zoomOf = (page: Page) =>
  board(page).evaluate((element) => Number((element as HTMLElement).style.getPropertyValue("--ds-board-zoom")));

/** Abre o canvas e espera os quadros carregarem e o arranjo assentar. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(board(page)).toHaveAttribute("data-ready", "true");
  await expect(page.locator(".ds-board__iframe").first()).toBeAttached();
}

test.describe("canvas de componentes", () => {
  test("mostra um quadro por componente, com a UI viva e do tamanho do conteúdo", async ({ page }) => {
    await open(page, "/?canvas=components");
    await expect(page.locator(".ds-board__item")).toHaveCount(2);
    await expect(page.locator(".ds-board__title-text")).toHaveText(["Ações", "Feedback"]);
    await expect(ui(page, "actions.buttons").getByRole("button", { name: "Confirmar" })).toBeVisible();
    await expect(ui(page, "feedback.status").getByText("Aprovada")).toBeVisible();

    // O quadro tem o tamanho do que o preview desenha, não o da janela inteira.
    await expect
      .poll(async () => (await box(item(page, "actions.buttons"))).width / (await zoomOf(page)))
      .toBeLessThan(700);
    // Nada aberto: o painel diz isso, e a raiz não redireciona.
    await expect(page).toHaveURL(/\/\?canvas=components/);
    await expect(page.locator(".ds-panel")).toContainText("Choose a screen or a component");
  });

  test("a rolagem move a vista nos dois eixos e a página não rola", async ({ page }) => {
    await open(page, "/?canvas=components");
    const before = await box(item(page, "actions.buttons"));
    const area = await box(board(page));
    await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
    await page.mouse.wheel(60, 140);
    await expect.poll(async () => (await box(item(page, "actions.buttons"))).y).toBeCloseTo(before.y - 140, 0);
    expect((await box(item(page, "actions.buttons"))).x).toBeCloseTo(before.x - 60, 0);
    expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
  });

  test("Ctrl + rolagem amplia no ponto do cursor, e o navegador não dá zoom na página", async ({ page }) => {
    await open(page, "/?canvas=components");
    const frame = item(page, "feedback.status");
    const before = await box(frame);
    const zoom = await zoomOf(page);
    // O cursor a um quarto da largura do quadro: esse ponto tem de ficar parado.
    const cursor = { x: before.x + before.width / 4, y: before.y + before.height / 2 };
    await page.mouse.move(cursor.x, cursor.y);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");

    await expect.poll(() => zoomOf(page)).toBeGreaterThan(zoom);
    const after = await box(frame);
    expect(after.width).toBeGreaterThan(before.width);
    expect(Math.abs(after.x + after.width / 4 - cursor.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.y + after.height / 2 - cursor.y)).toBeLessThanOrEqual(2);
    // O zoom é do canvas: a página continua a 100%.
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    expect(await page.evaluate(() => window.devicePixelRatio)).toBe(1);
  });

  test("a câmera vai para a URL, e o link abre no mesmo lugar", async ({ page }) => {
    await open(page, "/?canvas=components");
    // A câmera do enquadramento automático também vai para a URL: espera ela assentar.
    await expect(ui(page, "feedback.status").getByText("Aprovada")).toBeVisible();
    await expect(page).toHaveURL(/cam=-?\d+_-?\d+_\d+/);
    // Em 100%, a câmera da URL é exata; noutro zoom ela arredonda para 1%.
    await page.keyboard.press("Shift+Digit0");
    await expect(page).toHaveURL(/cam=-?\d+_-?\d+_100/);
    const fitted = new URL(page.url()).searchParams.get("cam");

    const area = await box(board(page));
    await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
    await page.mouse.wheel(0, 90);
    await expect.poll(() => new URL(page.url()).searchParams.get("cam")).not.toBe(fitted);
    const url = page.url();
    const before = await box(item(page, "actions.buttons"));

    await page.goto("about:blank");
    await open(page, url);
    const after = await box(item(page, "actions.buttons"));
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2);
  });

  test("clicar num quadro abre o item na lista e no painel; Esc fecha", async ({ page }) => {
    await open(page, "/?canvas=components");
    await item(page, "actions.buttons").click();
    await expect(page).toHaveURL(/component=actions\.buttons/);
    await expect(page).toHaveURL(/canvas=components/);
    await expect(page.locator(".ds-sidebar [aria-current='true'] .ds-item__title")).toHaveText("Botões");
    await expect(page.locator(".ds-panel")).toContainText("Variante");
    expect(await selected(page)).toEqual(["actions.buttons"]);
    // Um clique só seleciona: o botão do produto ainda não recebeu nada.
    await expect(item(page, "actions.buttons")).not.toHaveAttribute("data-entered", "true");

    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/component=/);
    expect(await selected(page)).toEqual([]);
  });

  test("um controle do painel muda só o quadro aberto, sem recarregar", async ({ page }) => {
    await open(page, "/?canvas=components&component=actions.buttons");
    const confirm = ui(page, "actions.buttons").getByRole("button", { name: "Confirmar" });
    await expect(confirm).toBeVisible();
    const before = (await box(item(page, "actions.buttons"))).width;
    await page.locator(".ds-panel label", { hasText: "Tamanho" }).locator("select").selectOption("lg");
    await expect(page).toHaveURL(/c\.size=lg/);
    // O botão cresceu, e o quadro com ele.
    await expect.poll(async () => (await box(item(page, "actions.buttons"))).width).toBeGreaterThan(before);
  });

  test("clicar na lista leva a câmera ao quadro", async ({ page }) => {
    // Começa longe dos quadros, bem ampliado.
    await open(page, "/?canvas=components&cam=9000_9000_400");
    await expect(item(page, "feedback.status")).not.toBeInViewport();
    await page.locator(".ds-sidebar .ds-item", { hasText: "Status" }).click();
    await expect(item(page, "feedback.status")).toBeInViewport();
    expect(await selected(page)).toEqual(["feedback.status"]);
    // Enquadrar não amplia além de 100%.
    await expect.poll(() => zoomOf(page)).toBeLessThanOrEqual(1);
  });

  test("Shift + clique e o laço selecionam vários", async ({ page }) => {
    await open(page, "/?canvas=components");
    await item(page, "actions.buttons").click();
    await item(page, "feedback.status").click({ modifiers: ["Shift"] });
    expect(await selected(page)).toEqual(["actions.buttons", "feedback.status"]);
    await expect(page.locator(".ds-board__status")).toHaveText("2 frames selected");

    await page.keyboard.press("Escape");
    expect(await selected(page)).toEqual([]);

    // Laço do vazio à esquerda de cima até dentro do segundo quadro.
    const first = await box(item(page, "actions.buttons"));
    const second = await box(item(page, "feedback.status"));
    await page.mouse.move(first.x - 30, first.y + 10);
    await page.mouse.down();
    await page.mouse.move(second.x + 40, second.y + 40, { steps: 6 });
    await expect(page.locator(".ds-board__marquee")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator(".ds-board__marquee")).toHaveCount(0);
    expect(await selected(page)).toEqual(["actions.buttons", "feedback.status"]);
  });

  test("arrastar move o quadro, a posição sobrevive a recarregar, e o arranjo automático volta", async ({ page }) => {
    await open(page, "/?canvas=components");
    const frame = item(page, "feedback.status");
    const start = await box(frame);
    const other = await box(item(page, "actions.buttons"));
    await page.mouse.move(start.x + 30, start.y + 30);
    await page.mouse.down();
    await page.mouse.move(start.x + 230, start.y - 50, { steps: 8 });
    await page.mouse.up();

    const moved = await box(frame);
    expect(Math.abs(moved.x - (start.x + 200))).toBeLessThanOrEqual(2);
    expect(Math.abs(moved.y - (start.y - 80))).toBeLessThanOrEqual(2);
    // O vizinho não saiu do lugar.
    expect((await box(item(page, "actions.buttons"))).x).toBeCloseTo(other.x, 0);

    // Sem esperar: o que o canvas ainda não guardou vai na saída da página.
    await page.reload();
    await expect(board(page)).toHaveAttribute("data-ready", "true");
    const again = await box(frame);
    expect(Math.abs(again.x - moved.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(again.y - moved.y)).toBeLessThanOrEqual(2);

    await page.getByRole("button", { name: "Back to the automatic arrangement" }).click();
    const back = await box(frame);
    expect(Math.abs(back.x - start.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(back.y - start.y)).toBeLessThanOrEqual(2);
  });

  test("espaço + arrastar e o botão do meio movem a vista sem mexer nos quadros", async ({ page }) => {
    await open(page, "/?canvas=components");
    const frame = item(page, "actions.buttons");
    const start = await box(frame);

    await board(page).focus();
    await page.keyboard.down("Space");
    await expect(board(page)).toHaveCSS("cursor", "grab");
    await page.mouse.move(start.x + 20, start.y + 20);
    await page.mouse.down();
    await expect(board(page)).toHaveCSS("cursor", "grabbing");
    await page.mouse.move(start.x + 80, start.y + 60, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.up("Space");
    const afterSpace = await box(frame);
    expect(afterSpace.x).toBeCloseTo(start.x + 60, 0);
    expect(afterSpace.y).toBeCloseTo(start.y + 40, 0);
    expect(await selected(page)).toEqual([]);

    await page.mouse.down({ button: "middle" });
    await page.mouse.move(start.x + 20, start.y + 100, { steps: 4 });
    await page.mouse.up({ button: "middle" });
    const afterMiddle = await box(frame);
    expect(afterMiddle.x).toBeCloseTo(afterSpace.x - 60, 0);
    expect(afterMiddle.y).toBeCloseTo(afterSpace.y + 40, 0);

    // Era a vista que andava: nenhum quadro foi movido.
    await expect(page.getByRole("button", { name: "Back to the automatic arrangement" })).toBeDisabled();
  });

  test("duplo clique entra no quadro e a UI do produto responde; Esc sai", async ({ page }) => {
    await open(page, "/?canvas=components");
    const frame = item(page, "actions.buttons");
    const confirm = ui(page, "actions.buttons").getByRole("button", { name: "Confirmar" });

    await frame.dblclick({ position: { x: 5, y: 5 } });
    await expect(frame).toHaveAttribute("data-entered", "true");
    await expect(page.locator(".ds-board__status")).toContainText("Interacting with Botões");

    // Agora o clique é do produto: o botão recebe o foco.
    await confirm.click();
    await expect(confirm).toBeFocused();
    // E o quadro não foi arrastado nem a seleção mudou.
    await expect(page.getByRole("button", { name: "Back to the automatic arrangement" })).toBeDisabled();

    // Esc com o foco dentro do quadro: quem ouve é o documento do produto, e ele avisa o canvas.
    await page.keyboard.press("Escape");
    await expect(frame).not.toHaveAttribute("data-entered", "true");
    expect(await selected(page)).toEqual(["actions.buttons"]);
    await expect(board(page)).toBeFocused();
  });

  test("atalhos: enquadrar tudo, 100%, aproximar e afastar", async ({ page }) => {
    await open(page, "/?canvas=components&cam=9000_9000_400");
    await expect(item(page, "actions.buttons")).not.toBeInViewport();
    await page.keyboard.press("Shift+Digit1");
    await expect(item(page, "actions.buttons")).toBeInViewport();
    await expect(item(page, "feedback.status")).toBeInViewport();

    await page.keyboard.press("Shift+Digit0");
    await expect.poll(() => zoomOf(page)).toBe(1);
    await page.keyboard.press("Minus");
    await expect.poll(() => zoomOf(page)).toBe(0.5);
    await page.keyboard.press("Equal");
    await expect.poll(() => zoomOf(page)).toBe(1);
    await expect(page.locator(".ds-board__bar .ds-btn--zoom")).toHaveText("100%");
  });

  test("a barra troca entre o canvas e a visão de um item, mantendo o que está aberto", async ({ page }) => {
    await page.goto("/?component=feedback.status");
    await expect(board(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Canvas", exact: true }).click();
    await expect(page).toHaveURL(/canvas=components/);
    await expect(board(page)).toHaveAttribute("data-ready", "true");
    expect(await selected(page)).toEqual(["feedback.status"]);

    await page.getByRole("button", { name: "One item at a time" }).click();
    await expect(page).not.toHaveURL(/canvas=/);
    await expect(page).toHaveURL(/component=feedback\.status/);
    await expect(board(page)).toHaveCount(0);
  });
});

test.describe("canvas de telas", () => {
  test("um quadro por tela, com a janela do tamanho do viewport escolhido", async ({ page }) => {
    await open(page, "/?canvas=screens&viewport=mobile");
    await expect(page.locator(".ds-board__item")).toHaveCount(2);
    await expect(page.locator(".ds-board__title-text")).toHaveText(["Solicitações"]);
    await expect(ui(page, "/requests").getByRole("heading", { name: "Solicitações" })).toBeVisible();
    await expect(ui(page, "/requests/:id").getByRole("heading", { name: "Licenças de software de design" })).toBeVisible();

    // A janela que a tela enxerga é a do preset: as media queries do produto valem.
    const inner = await page
      .locator('[data-ds-board-item="/requests"] iframe')
      .evaluate((element) => (element as HTMLIFrameElement).contentWindow!.innerWidth);
    expect(inner).toBe(375);
    // As duas telas do fluxo na mesma linha, na ordem do fluxo.
    const queue = await box(item(page, "/requests"));
    const detail = await box(item(page, "/requests/:id"));
    expect(detail.y).toBeCloseTo(queue.y, 0);
    expect(detail.x).toBeGreaterThan(queue.x + queue.width);
  });

  test("a aba da navegação troca o que o canvas mostra", async ({ page }) => {
    await open(page, "/?canvas=screens");
    await page.locator(".ds-sidebar [role='tab']").nth(1).click();
    await expect(page).toHaveURL(/canvas=components/);
    await expect(item(page, "actions.buttons")).toBeVisible();
    await page.locator(".ds-sidebar [role='tab']").nth(0).click();
    await expect(page).toHaveURL(/canvas=screens/);
    await expect(item(page, "/requests")).toBeVisible();
  });

  test("navegar dentro de um quadro leva a seleção à outra tela, e o voltar do navegador desfaz", async ({ page }) => {
    await open(page, "/?canvas=screens");
    const queue = item(page, "/requests");
    const detail = item(page, "/requests/:id");

    await queue.dblclick({ position: { x: 8, y: 8 } });
    await expect(queue).toHaveAttribute("data-entered", "true");
    await expect(page).toHaveURL(/\/requests\?scenario=requests\.queue/);

    await ui(page, "/requests").getByRole("link", { name: "Licenças de software de design" }).click();
    await expect(page).toHaveURL(/\/requests\/REQ-2042\?/);
    await expect(page).toHaveURL(/canvas=screens/);
    expect(await selected(page)).toEqual(["/requests/:id"]);
    // Quem estava usando o quadro continua usando, agora o da outra tela.
    await expect(detail).toHaveAttribute("data-entered", "true");
    await expect(detail).toBeInViewport();
    // O quadro de origem volta a ser a fila.
    await expect(ui(page, "/requests").getByRole("heading", { name: "Solicitações" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/requests\?scenario=requests\.queue/);
    await expect.poll(() => selected(page)).toEqual(["/requests"]);
    await expect(ui(page, "/requests").getByRole("heading", { name: "Solicitações" })).toBeVisible();
    // E fica lá: o navegador não devolve o quadro à tela seguinte.
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/requests\?scenario=requests\.queue/);

    await page.goForward();
    await expect(page).toHaveURL(/\/requests\/REQ-2042\?/);
    await expect.poll(() => selected(page)).toEqual(["/requests/:id"]);
  });
});

test.describe("canvas: acesso", () => {
  test("pelo teclado: foco no canvas, N anda pelos quadros, Enter entra, Esc sai", async ({ page }) => {
    await open(page, "/?canvas=components");
    await board(page).focus();
    await expect(board(page)).toHaveAttribute("role", "application");
    await expect(board(page)).toHaveAttribute("aria-label", "Components canvas");

    await page.keyboard.press("n");
    await expect(page).toHaveURL(/component=actions\.buttons/);
    await expect(board(page)).toHaveAttribute("aria-activedescendant", (await item(page, "actions.buttons").getAttribute("id"))!);
    await page.keyboard.press("n");
    await expect(page).toHaveURL(/component=feedback\.status/);

    await page.keyboard.press("Enter");
    await expect(item(page, "feedback.status")).toHaveAttribute("data-entered", "true");
    await page.keyboard.press("Escape");
    await expect(item(page, "feedback.status")).not.toHaveAttribute("data-entered", "true");
    await expect(board(page)).toBeFocused();
  });

  test("fora de uso, o Tab não entra nos quadros: passa do canvas para a barra dele", async ({ page }) => {
    await open(page, "/?canvas=components");
    await expect(ui(page, "actions.buttons").getByRole("button", { name: "Confirmar" })).toBeVisible();
    await board(page).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Zoom out (-)" })).toBeFocused();
  });

  test("com `prefers-reduced-motion`, a câmera chega sem animar", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/?canvas=components&cam=9000_9000_400");
    await page.keyboard.press("Shift+Digit1");
    // Sem animação, o quadro já está no lugar no mesmo instante.
    expect(await item(page, "actions.buttons").evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight;
    })).toBe(true);
  });

  test("a lista de gestos e atalhos abre pela barra do canvas", async ({ page }) => {
    await open(page, "/?canvas=components");
    await page.getByRole("button", { name: "Canvas gestures and shortcuts" }).click();
    const help = page.getByRole("dialog", { name: "Canvas gestures and shortcuts" });
    await expect(help).toBeVisible();
    await expect(help.locator("dt").first()).toBeVisible();
  });
});
