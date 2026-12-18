import { describe, expect, it } from "vitest";

import { LEFT, MAIN_MIN, RIGHT, fitSides } from "./layout.js";

describe("fitSides", () => {
  it("com espaço, as laterais ficam com a largura escolhida", () => {
    expect(fitSides(1440, 290, 320)).toEqual({ left: 290, right: 320, floatLeft: false, floatRight: false });
    // No limite exato ainda cabe.
    expect(fitSides(290 + 320 + MAIN_MIN, 290, 320).right).toBe(320);
  });

  it("sem espaço, encolhem até o mínimo, a direita primeiro, e o centro não passa do mínimo", () => {
    const tight = fitSides(1000, 290, 320);
    expect(tight).toEqual({ left: 290, right: 1000 - MAIN_MIN - 290, floatLeft: false, floatRight: false });

    // A direita já no mínimo: a esquerda cede o resto.
    const tighter = fitSides(900, 290, 320);
    expect(tighter.right).toBe(RIGHT.min);
    expect(tighter.left).toBe(900 - MAIN_MIN - RIGHT.min);
    expect(tighter.left).toBeGreaterThanOrEqual(LEFT.min);
    expect(tighter.floatRight).toBe(false);
  });

  it("nem no mínimo cabem as duas: o painel sai do fluxo e a navegação fica", () => {
    const layout = fitSides(LEFT.min + RIGHT.min + MAIN_MIN - 1, 290, 320);
    expect(layout.floatRight).toBe(true);
    expect(layout.floatLeft).toBe(false);
    // Fora do fluxo, o painel volta à largura escolhida.
    expect(layout.right).toBe(320);
    expect(layout.left).toBeLessThanOrEqual(290);
    expect(layout.left).toBeGreaterThanOrEqual(LEFT.min);
  });

  it("nem só a navegação cabe: as duas saem do fluxo, sem passar da largura da janela", () => {
    const layout = fitSides(LEFT.min + MAIN_MIN - 1, 290, 320);
    expect(layout.floatLeft).toBe(true);
    expect(layout.floatRight).toBe(true);
    expect(layout.left).toBe(290);

    const phone = fitSides(320, 290, 320);
    expect(phone.left).toBeLessThan(320);
    expect(phone.right).toBeLessThan(320);
  });
});
