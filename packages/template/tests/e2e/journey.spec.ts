import { expect, test, type Frame, type Page } from "@playwright/test";
import { FRAME_SELECTOR, pathFor } from "@brucesantos/design-space/testing";
// Importa o catálogo, não a `ProductDefinition`: o Playwright carrega os testes
// com esbuild puro, sem os plugins do Vite, e um `import.meta.env` na cadeia
// derruba a suíte antes do primeiro teste. Ver `src/app/catalog.ts`.
import { scenarios as catalogScenarios } from "../../src/app/catalog.js";

/**
 * Jornadas reais contra o preview.
 *
 * Desde a 0.8 a UI do produto roda num `<iframe>` dentro do chrome do motor.
 * Asserção sobre a UI do produto passa por `page.frameLocator(FRAME_SELECTOR)`;
 * asserção sobre o chrome (lista de telas, painel, URL) fica em `page`.
 */

const scenarios = catalogScenarios;

function urlFor(scenarioId: string, overrides: Parameters<typeof pathFor>[1] = {}): string {
  const scenario = scenarios.find((item) => item.id === scenarioId)!;
  return pathFor(scenario, overrides);
}

const app = (page: Page) => page.frameLocator(FRAME_SELECTOR);

async function frameOf(page: Page): Promise<Frame> {
  const handle = await page.locator(FRAME_SELECTOR).elementHandle();
  const frame = await handle?.contentFrame();
  if (!frame) throw new Error("Quadro do produto não encontrado.");
  return frame;
}

test.describe("deep link", () => {
  for (const scenario of scenarios) {
    test(`abre "${scenario.title}" direto pela URL`, async ({ page }) => {
      // Recarga direta em rota profunda é o que o rewrite de SPA do host
      // garante. Sem ele, este teste é o primeiro a falhar em preview.
      await page.goto(urlFor(scenario.id));
      await expect(app(page).locator("#conteudo")).toBeVisible();
    });
  }
});

test.describe("jornada: decidir uma solicitação", () => {
  test("da fila até a decisão, só por teclado", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    const ui = app(page);

    await expect(ui.getByRole("heading", { name: "Solicitações" })).toBeVisible();
    await expect(ui.getByRole("row")).toHaveCount(6); // cabeçalho + 5 solicitações

    // Foco no link da solicitação e Enter: a jornada inteira funciona sem mouse.
    const link = ui.getByRole("link", { name: "Licenças de software de design" });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(ui.getByRole("heading", { name: "Licenças de software de design" })).toBeVisible();
    // A navegação feita dentro do quadro vira a URL do chrome.
    await expect(page).toHaveURL(/\/requests\/REQ-2042\?/);
    await expect(page.locator(".ds-sidebar [aria-current='true'] .ds-item__title")).toHaveText(
      "Detalhe da solicitação",
    );

    const approve = ui.getByRole("button", { name: "Aprovar" });
    await expect(approve).toBeEnabled();
    await approve.focus();
    await page.keyboard.press("Enter");

    // O resultado da decisão aparece na região de status da tela.
    await expect(ui.getByRole("status")).toContainText("Solicitação aprovada");
  });

  test("aprovação bloqueada explica o motivo em vez de esconder a ação", async ({ page }) => {
    await page.goto(urlFor("requests.approve-blocked-by-rule"));
    const ui = app(page);

    const approve = ui.getByRole("button", { name: "Aprovar" });
    await expect(approve).toBeVisible();
    await expect(approve).toBeDisabled();
    await expect(ui.getByText(/anexar documento/)).toBeVisible();
  });

  test("perfil sem permissão lê a solicitação mas não decide", async ({ page }) => {
    await page.goto(urlFor("requests.approve-no-permission"));
    const ui = app(page);

    await expect(ui.getByRole("heading", { name: "Licenças de software de design" })).toBeVisible();
    await expect(ui.getByRole("button", { name: "Aprovar" })).toBeDisabled();
    await expect(ui.getByText(/não aprova solicitações/)).toBeVisible();
  });

  test("fila vazia explica o vazio", async ({ page }) => {
    await page.goto(urlFor("requests.queue-empty"));
    await expect(app(page).getByRole("heading", { name: "Nenhuma solicitação na fila" })).toBeVisible();
  });
});

test.describe("determinismo", () => {
  test("a mesma URL produz a mesma situação", async ({ page }) => {
    const url = urlFor("requests.queue");

    await page.goto(url);
    const first = await app(page).locator("tbody").innerText();

    await page.goto("about:blank");
    await page.goto(url);
    const second = await app(page).locator("tbody").innerText();

    expect(second).toBe(first);
  });
});

test.describe("chrome", () => {
  test("a raiz abre a primeira tela na primeira variação", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/requests\?scenario=requests\.queue/);
    await expect(page.locator(".ds-topbar")).toContainText("Design Space");
    await expect(page.getByRole("tab", { name: /Screens/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Components/ })).toBeVisible();
    await expect(app(page).getByRole("heading", { name: "Solicitações" })).toBeVisible();
  });

  test("trocar de variação não recarrega o quadro", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    await expect(app(page).getByRole("row")).toHaveCount(6);
    const frame = await frameOf(page);
    await frame.evaluate(() => {
      (window as unknown as { __marker: number }).__marker = 1;
    });

    await page.locator(".ds-panel").getByRole("button", { name: /Fila vazia/ }).click();
    await expect(page).toHaveURL(/scenario=requests\.queue-empty/);
    await expect(app(page).getByRole("heading", { name: "Nenhuma solicitação na fila" })).toBeVisible();
    expect(await frame.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);

    // Estado de rede também chega por mensagem.
    await page.locator(".ds-panel").getByRole("combobox", { name: "Network state" }).selectOption("error");
    await expect(app(page).getByRole("alert")).toContainText("Não foi possível carregar");
    expect(await frame.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test("o viewport é a largura real da janela do produto: media queries funcionam", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    await page.getByRole("button", { name: "Mobile" }).click();
    await expect(page).toHaveURL(/viewport=mobile/);

    const frame = await frameOf(page);
    await expect.poll(() => frame.evaluate(() => window.innerWidth)).toBe(375);
    const header = app(page).locator("header").first();
    await expect(header).toHaveCSS("padding-left", "16px");

    await page.getByRole("button", { name: "Desktop" }).click();
    await expect.poll(() => frame.evaluate(() => window.innerWidth)).toBe(1280);
    await expect(header).toHaveCSS("padding-left", "32px");
  });

  test("o chrome fica íntegro com o CSS global do produto no mesmo bundle", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(urlFor("requests.queue"));

    const root = page.locator(".ds-root");
    await expect(root).toHaveAttribute("data-appearance", "light");
    await expect(root).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(root).toHaveCSS("color", "rgb(10, 10, 10)");
    await expect(root).toHaveCSS("font-size", "13px");
    await expect(page.locator(".ds-sidebar input")).toHaveCSS("border-top-width", "1px");

    // E o quadro não recebe nada do chrome: só o produto, com o fundo dele.
    const frame = await frameOf(page);
    expect(await frame.evaluate(() => document.querySelectorAll("[class*='ds-']").length)).toBe(0);
    expect(await frame.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      "rgb(248, 250, 252)",
    );
  });

  test("o tema do chrome segue o sistema e a troca é lembrada", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(urlFor("requests.queue"));
    const root = page.locator(".ds-root");
    await expect(root).toHaveAttribute("data-appearance", "dark");
    await expect(root).toHaveCSS("background-color", "rgb(10, 10, 10)");

    await page.getByRole("button", { name: "Light theme" }).click();
    await expect(root).toHaveAttribute("data-appearance", "light");
    await page.goto(urlFor("requests.queue"));
    await expect(root).toHaveAttribute("data-appearance", "light");
  });

  test("revisão limpa esconde o chrome com Shift+C e volta pelo botão", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    await page.keyboard.press("Shift+C");
    await expect(page.locator(".ds-topbar")).toHaveCount(0);
    await expect(page).toHaveURL(/chrome=0/);
    await expect(app(page).getByRole("heading", { name: "Solicitações" })).toBeVisible();

    await page.getByRole("button", { name: /Show chrome/ }).click();
    await expect(page.locator(".ds-topbar")).toBeVisible();
  });

  test("abrir em nova janela leva o quadro sozinho, onde o produto navegou", async ({ page, context }) => {
    await page.goto(`${urlFor("requests.queue")}&viewport=tablet&appearance=dark&zoom=75`);
    const ui = app(page);
    await ui.getByRole("link", { name: "Licenças de software de design" }).click();
    await expect(page).toHaveURL(/\/requests\/REQ-2042\?/);

    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      page.getByRole("button", { name: "Open in new window" }).click(),
    ]);
    await popup.waitForLoadState();

    const url = new URL(popup.url());
    expect(url.pathname).toBe("/requests/REQ-2042");
    expect(url.searchParams.get("ds-frame")).toBe("1");
    expect(url.searchParams.has("appearance")).toBe(false);
    expect(url.searchParams.has("zoom")).toBe(false);
    expect(url.searchParams.has("viewport")).toBe(false);
    // Sem janela pai, o documento é só a UI do produto: nada de chrome, nada de
    // iframe, e é isso que uma ferramenta de captura enxerga.
    await expect(popup.getByRole("heading", { name: "Licenças de software de design" })).toBeVisible();
    await expect(popup.locator(".ds-topbar")).toHaveCount(0);
    await expect(popup.locator("iframe")).toHaveCount(0);
  });

  test("busca sem acento acha o componente e as informações mostram a origem", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    await page.keyboard.press("ControlOrMeta+K");
    await page.keyboard.type("botoes");
    await page.getByRole("tab", { name: /Components/ }).click();
    await page.locator(".ds-sidebar").getByRole("button", { name: "Botões" }).click();

    await expect(page).toHaveURL(/component=actions\.buttons/);
    await expect(app(page).getByRole("button", { name: "Confirmar" })).toBeVisible();

    await page.getByRole("tab", { name: "Information" }).click();
    const panel = page.locator(".ds-panel");
    await expect(panel).toContainText("src/components/primitives.tsx → Button");
    await panel.getByRole("button", { name: "Detalhe da solicitação" }).click();
    await expect(page).toHaveURL(/\/requests\/REQ-2042\?scenario=requests\.approve-allowed/);
  });
});

test.describe("fluxos e controles", () => {
  test("a aba Telas agrupa as telas do fluxo", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    const flow = page.locator(".ds-sidebar .ds-group-section").filter({ hasText: "Solicitações" });
    await expect(flow.locator(".ds-group-section__head")).toHaveText(/Solicitações\s*2/);
    await expect(flow.getByRole("button", { name: "Fila de solicitações" })).toBeVisible();
    await expect(flow.getByRole("button", { name: "Detalhe da solicitação" })).toBeVisible();
  });

  test("o painel abre com o contexto, depois os controles e os atalhos", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    await expect(page.locator(".ds-panel [data-ds-filter-title]")).toHaveText([
      "Context",
      "Tabela de solicitações",
      "Aviso da fila · Status",
      "Shortcuts",
    ]);
  });

  test("controles se combinam na URL e chegam ao quadro sem recarregar", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    const ui = app(page);
    await expect(ui.getByRole("row")).toHaveCount(6);
    const frame = await frameOf(page);
    await frame.evaluate(() => {
      (window as unknown as { __marker: number }).__marker = 1;
    });

    const panel = page.locator(".ds-panel");
    await panel.getByRole("combobox", { name: "Situação" }).selectOption("in-review");
    await expect(page).toHaveURL(/c\.status=in-review/);
    await expect(ui.getByRole("row")).toHaveCount(4); // cabeçalho + 3 em análise

    await panel.getByRole("combobox", { name: "Linhas" }).selectOption("one");
    await expect(page).toHaveURL(/c\.rows=one/);
    await expect(ui.getByRole("row")).toHaveCount(2);
    expect(await frame.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);

    // O link copiado reabre a mesma combinação.
    await page.goto(page.url());
    await expect(app(page).getByRole("row")).toHaveCount(2);
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Linhas" })).toHaveValue("one");
  });

  test("o atalho aplica a combinação e perde o destaque quando ela muda", async ({ page }) => {
    await page.goto(urlFor("requests.queue"));
    const panel = page.locator(".ds-panel");
    const shortcut = panel.getByRole("button", { name: "Fila vazia" });
    await shortcut.click();
    await expect(page).toHaveURL(/scenario=requests\.queue-empty/);
    await expect(shortcut).toHaveAttribute("aria-current", "true");
    await expect(panel.getByRole("combobox", { name: "Linhas" })).toHaveValue("none");
    await expect(app(page).getByRole("heading", { name: "Nenhuma solicitação na fila" })).toBeVisible();

    await panel.getByRole("combobox", { name: "Linhas" }).selectOption("all");
    await expect(page).toHaveURL(/scenario=requests\.queue-empty.*c\.rows=all/);
    await expect(shortcut).not.toHaveAttribute("aria-current", "true");
    await expect(app(page).getByRole("row")).toHaveCount(6);
  });

  test("a UI do produto muda um controle pelo `setControl`", async ({ page }) => {
    await page.goto(urlFor("requests.queue", { screenControls: { notice: "overdue" } }));
    const ui = app(page);
    await expect(ui.getByText("perto do prazo de decisão")).toBeVisible();
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Aviso" })).toHaveValue("overdue");

    await ui.getByRole("button", { name: "Dispensar" }).click();
    await expect(ui.getByText("perto do prazo de decisão")).toHaveCount(0);
    await expect(page).not.toHaveURL(/c\.notice/);
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Aviso" })).toHaveValue("none");
  });

  test("navegar com controles abre a fila filtrada e mantém persona e viewport", async ({ page }) => {
    await page.goto(urlFor("requests.approve-no-permission", { viewport: "mobile" }));
    const ui = app(page);
    await ui.getByRole("button", { name: "Ver a fila nesta situação" }).click();

    await expect(page).toHaveURL(/\/requests\?/);
    const params = new URL(page.url()).searchParams;
    expect(params.get("c.status")).toBe("in-review");
    expect(params.get("persona")).toBe("requester");
    expect(params.get("viewport")).toBe("mobile");
    expect(params.has("scenario")).toBe(false);
    expect(params.has("fixture")).toBe(false);

    await expect(ui.getByRole("row")).toHaveCount(4); // cabeçalho + 3 em análise
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Situação" })).toHaveValue("in-review");
    const frame = await frameOf(page);
    await expect.poll(() => frame.evaluate(() => window.innerWidth)).toBe(375);
  });

  test("duas chamadas de `setControl` no mesmo clique se acumulam", async ({ page }) => {
    await page.goto(urlFor("requests.queue", { screenControls: { rows: "none", status: "approved" } }));
    const ui = app(page);
    await expect(ui.getByRole("heading", { name: "Nenhuma solicitação na fila" })).toBeVisible();

    await ui.getByRole("button", { name: "Mostrar a fila inteira" }).click();
    await expect(ui.getByRole("row")).toHaveCount(6);
    await expect(page).not.toHaveURL(/c\.rows/);
    await expect(page).not.toHaveURL(/c\.status/);
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Linhas" })).toHaveValue("all");
  });

  test("tela sem cenário abre com a persona padrão do produto", async ({ page }) => {
    await page.goto("/requests?c.status=approved");
    await expect(app(page).getByRole("row")).toHaveCount(2); // cabeçalho + 1 aprovada
    const persona = page.locator(".ds-panel").getByRole("combobox", { name: "Persona" });
    await expect(persona).toHaveValue("approver");
    await expect(persona.locator("option")).toHaveText(["Solicitante", "Aprovador"]);
    await expect(page).not.toHaveURL(/persona=/);
  });

  test("valor inválido na URL cai no padrão e aparece no diagnóstico", async ({ page }) => {
    await page.goto(urlFor("requests.queue", { screenControls: { rows: "todas" } }));
    await expect(app(page).getByRole("row")).toHaveCount(6);
    await page.locator(".ds-diagnostics__trigger").click();
    await expect(page.locator(".ds-diagnostics__popover")).toContainText("Control `rows` has no option `todas`");
  });
});

test.describe("controles de componente", () => {
  const primary = (page: Page) => app(page).getByRole("button", { name: "Confirmar" });

  test("o cartão do componente traz as fixtures e um campo por controle", async ({ page }) => {
    await page.goto("/?component=actions.buttons");
    const panel = page.locator(".ds-panel");
    // A seção do componente e, depois dela, uma por grupo de controles.
    await expect(panel.locator("[data-ds-filter-title]")).toHaveText(["Botões", "Visualização"]);
    await expect(panel.getByRole("combobox", { name: "Component variations" })).toHaveValue("default");
    await expect(panel.getByRole("combobox", { name: "Variante" })).toHaveValue("primary");
    await expect(panel.getByRole("combobox", { name: "Tamanho" })).toHaveValue("md");
    await expect(panel.getByRole("checkbox", { name: "Fundo tingido" })).not.toBeChecked();
    // Cada campo tem o rótulo visível: os da seção do componente e o do grupo.
    const labels = panel.locator(".ds-vcard .ds-field__label");
    await expect(labels).toHaveText(["Component variations", "Variante", "Tamanho", "Fundo tingido"]);
    for (const label of await labels.all()) await expect(label).toBeVisible();
  });

  test("escolher Perigo e Grande muda o preview, vai para a URL e não recarrega o quadro", async ({ page }) => {
    await page.goto("/?component=actions.buttons");
    await expect(primary(page)).toHaveCSS("background-color", "rgb(67, 56, 202)"); // brand-600
    await expect(primary(page)).toHaveCSS("font-size", "14px");
    const frame = await frameOf(page);
    await frame.evaluate(() => {
      (window as unknown as { __marker: number }).__marker = 1;
    });

    const panel = page.locator(".ds-panel");
    await panel.getByRole("combobox", { name: "Variante" }).selectOption("danger");
    await expect(page).toHaveURL(/c\.variant=danger/);
    await expect(primary(page)).toHaveCSS("background-color", "rgb(185, 28, 28)"); // err-600

    await panel.getByRole("combobox", { name: "Tamanho" }).selectOption("lg");
    await expect(page).toHaveURL(/c\.variant=danger&c\.size=lg/);
    await expect(primary(page)).toHaveCSS("font-size", "16px");
    expect(await frame.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);

    // A fixture troca o conteúdo e mantém as propriedades escolhidas.
    await panel.getByRole("combobox", { name: "Component variations" }).selectOption("disabled");
    await expect(page).toHaveURL(/fixture=disabled&c\.variant=danger&c\.size=lg/);
    await expect(primary(page)).toBeDisabled();
    await expect(primary(page)).toHaveCSS("background-color", "rgb(185, 28, 28)");

    // O link reabre a mesma combinação.
    await page.goto(page.url());
    await expect(primary(page)).toHaveCSS("font-size", "16px");
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Variante" })).toHaveValue("danger");

    // Voltar ao padrão tira o parâmetro.
    await page.locator(".ds-panel").getByRole("combobox", { name: "Tamanho" }).selectOption("md");
    await expect(page).not.toHaveURL(/c\.size/);
  });

  test("escolha feita antes de o quadro carregar não se perde", async ({ page }) => {
    // Segura o documento do quadro até a escolha estar feita.
    let release = () => {};
    const chosen = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/[?&]ds-frame=1/, async (route) => {
      await chosen;
      await route.continue();
    });
    await page.goto("/?component=actions.buttons", { waitUntil: "commit" });
    const variant = page.locator(".ds-panel").getByRole("combobox", { name: "Variante" });
    await variant.selectOption("danger");
    await expect(page).toHaveURL(/c\.variant=danger/);
    release();

    // O quadro mostra a escolha, e o chrome concorda com ele depois disso.
    await expect(primary(page)).toHaveCSS("background-color", "rgb(185, 28, 28)"); // err-600
    await expect(page).toHaveURL(/c\.variant=danger/);
    await expect(variant).toHaveValue("danger");
  });

  test("trocar de componente deixa os controles do anterior para trás", async ({ page }) => {
    await page.goto("/?component=actions.buttons&c.variant=danger&c.size=lg");
    await page.locator(".ds-sidebar").getByRole("button", { name: "Status" }).click();
    await expect(page).toHaveURL(/component=feedback\.status/);
    await expect(page).not.toHaveURL(/c\./);
    await expect(app(page).getByRole("heading", { name: "Status" })).toBeVisible();
  });

  test("abrir em nova janela leva a combinação para o quadro sozinho", async ({ page, context }) => {
    await page.goto("/?component=actions.buttons&c.variant=danger&c.size=lg&zoom=75");
    await expect(primary(page)).toBeVisible();
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      page.getByRole("button", { name: "Open in new window" }).click(),
    ]);
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    expect(url.searchParams.get("c.variant")).toBe("danger");
    expect(url.searchParams.get("c.size")).toBe("lg");
    expect(url.searchParams.has("zoom")).toBe(false);
    await expect(popup.getByRole("button", { name: "Confirmar" })).toHaveCSS("background-color", "rgb(185, 28, 28)");
  });

  test("valor inválido na URL cai no padrão e aparece no diagnóstico", async ({ page }) => {
    await page.goto("/?component=actions.buttons&c.size=xl");
    await expect(primary(page)).toHaveCSS("font-size", "14px");
    await expect(page.locator(".ds-panel").getByRole("combobox", { name: "Tamanho" })).toHaveValue("md");
    await page.locator(".ds-diagnostics__trigger").click();
    await expect(page.locator(".ds-diagnostics__popover")).toContainText("Control `size` has no option `xl`");
  });

  test("Informações do componente listam os controles com o valor atual", async ({ page }) => {
    await page.goto("/?component=actions.buttons&c.variant=danger&tab=info");
    const panel = page.locator(".ds-panel");
    await expect(panel).toContainText("Perigo");
    await expect(panel).toContainText("c.variant=danger");
    await expect(panel).toContainText("c.size=md");
  });
});

test.describe("matriz de um componente", () => {
  const cells = (page: Page) => app(page).getByRole("list", { name: "Matriz de combinações" }).getByRole("listitem");

  test("a ação da seção abre a matriz completa, e fixar uma propriedade a filtra", async ({ page }) => {
    await page.goto("/?component=actions.buttons");
    await expect(app(page).getByRole("button", { name: "Confirmar" })).toHaveCount(1);
    const frame = await frameOf(page);
    await frame.evaluate(() => {
      (window as unknown as { __marker: number }).__marker = 1;
    });

    // No cabeçalho da seção do componente, ao lado do nome dele.
    const panel = page.locator(".ds-panel");
    const full = panel.getByRole("button", { name: "View full matrix" });
    await expect(
      panel.locator(".ds-vcard__head").filter({ has: page.getByRole("button", { name: "View full matrix" }) }),
    ).toHaveCount(1);
    await expect(full).toBeEnabled();
    await full.click();
    await expect(full).toBeDisabled();
    await expect(page).toHaveURL(/c\.variant=\*&c\.size=\*/);
    await expect(cells(page)).toHaveCount(12); // 4 variantes × 3 tamanhos
    await expect(cells(page).first()).toContainText("Primária · Pequeno");
    expect(await frame.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);

    // Fixar a variante deixa só os tamanhos, e reabilita o botão.
    const variant = panel.getByRole("combobox", { name: "Variante" });
    await expect(variant.locator("option").first()).toHaveText("All values");
    await expect(variant).toHaveValue("*");
    await variant.selectOption("danger");
    await expect(page).toHaveURL(/c\.variant=danger&c\.size=\*/);
    await expect(full).toBeEnabled();
    await expect(cells(page)).toHaveCount(3);
    await expect(cells(page).getByRole("button").first()).toHaveCSS("background-color", "rgb(185, 28, 28)");

    // O link reabre a mesma visão.
    await page.goto(page.url());
    await expect(cells(page)).toHaveCount(3);

    // Fixar a outra também volta a uma combinação só.
    await page.locator(".ds-panel").getByRole("combobox", { name: "Tamanho" }).selectOption("lg");
    await expect(app(page).getByRole("list", { name: "Matriz de combinações" })).toHaveCount(0);
    await expect(app(page).getByRole("button", { name: "Confirmar" })).toHaveCount(1);
    await expect(page).toHaveURL(/c\.variant=danger&c\.size=lg/);
  });

  test("o grupo fora da matriz tem seção própria, e o botão o deixa onde está", async ({ page }) => {
    await page.goto("/?component=actions.buttons");
    const panel = page.locator(".ds-panel");
    // Uma seção por grupo, depois da do componente, com o título dele.
    const view = panel.locator(".ds-vcard").filter({ has: page.getByRole("heading", { name: "Visualização" }) });
    await expect(view).toHaveCount(1);
    const tinted = view.getByRole("checkbox", { name: "Fundo tingido" });
    await expect(tinted).not.toBeChecked();
    await tinted.click();
    await expect(tinted).toBeChecked();
    await expect(page).toHaveURL(/c\.tinted=true/);
    await expect(app(page).getByRole("button", { name: "Confirmar" }).locator("xpath=../..")).toHaveCSS(
      "background-color",
      "rgb(229, 231, 235)",
    );

    // A matriz completa são as propriedades: o fundo fica no valor escolhido.
    const full = panel.getByRole("button", { name: "View full matrix" });
    await full.click();
    await expect(page).toHaveURL(/c\.variant=\*&c\.size=\*&c\.tinted=true/);
    await expect(cells(page)).toHaveCount(12);
    await expect(full).toBeDisabled();
    // Mexer no grupo de fora não reabilita o botão.
    await tinted.click();
    await expect(page).not.toHaveURL(/c\.tinted/);
    await expect(full).toBeDisabled();
    // O texto ao lado do toggle ainda leva a "todos os valores", para quem quiser à mão.
    await view.getByRole("button", { name: /Fundo tingido/ }).click();
    await expect(cells(page)).toHaveCount(24);
    await expect(full).toBeDisabled();
  });

  test("toggle só pelo teclado: Espaço e Enter alternam, e o texto volta a \"todos\"", async ({ page }) => {
    await page.goto("/?component=actions.buttons&c.tinted=*");
    await expect(cells(page)).toHaveCount(2);
    const panel = page.locator(".ds-panel");
    const tinted = panel.getByRole("checkbox", { name: "Fundo tingido", exact: true });
    await expect(tinted).toHaveAttribute("aria-checked", "mixed");

    // O Tab chega nele a partir do select anterior, e o anel aparece no trilho.
    await panel.getByRole("combobox", { name: "Tamanho" }).focus();
    await page.keyboard.press("Tab");
    await expect(tinted).toBeFocused();
    await expect(tinted.locator(".ds-toggle__track")).toHaveCSS("outline-style", "solid");

    // Do meio, liga; depois alterna.
    await page.keyboard.press("Space");
    await expect(tinted).toHaveAttribute("aria-checked", "true");
    await expect(page).toHaveURL(/c\.tinted=true/);
    await page.keyboard.press("Enter");
    await expect(tinted).toHaveAttribute("aria-checked", "false");
    await expect(page).not.toHaveURL(/c\.tinted/);

    // O texto do valor vem antes do toggle; usado, devolve o foco a ele.
    await page.keyboard.press("Shift+Tab");
    await expect(panel.getByRole("button", { name: /Fundo tingido/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/c\.tinted=\*/);
    await expect(tinted).toHaveAttribute("aria-checked", "mixed");
    await expect(tinted).toBeFocused();
  });

  test("trocar de componente não leva a matriz", async ({ page }) => {
    await page.goto("/?component=actions.buttons&c.variant=*&c.size=*");
    await expect(cells(page)).toHaveCount(12);
    await page.locator(".ds-sidebar").getByRole("button", { name: "Status" }).click();
    await expect(page).toHaveURL(/component=feedback\.status/);
    await expect(page).not.toHaveURL(/c\./);
  });
});
