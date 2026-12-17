import { afterEach, describe, expect, it } from "vitest";
import { ageInYears, daysBetween, parseIsoDate } from "./date.js";

describe("parseIsoDate", () => {
  it("lê data sem horário como local, não como UTC", () => {
    const date = parseIsoDate("2026-07-30");
    // O bug original: com parse UTC, em fuso negativo `getDate()` devolvia 29.
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(6);
    expect(date.getDate()).toBe(30);
  });

  it("preserva o instante quando o horário e o deslocamento vêm na string", () => {
    expect(parseIsoDate("2026-07-30T12:00:00Z").toISOString()).toBe("2026-07-30T12:00:00.000Z");
  });
});

describe("ageInYears", () => {
  it("conta apenas anos completos", () => {
    expect(ageInYears("1988-04-12", "2026-07-30")).toBe(38);
    expect(ageInYears("1988-08-12", "2026-07-30")).toBe(37);
  });

  it("acerta a fronteira do aniversário", () => {
    expect(ageInYears("2008-07-30", "2026-07-30")).toBe(18);
    expect(ageInYears("2008-07-31", "2026-07-30")).toBe(17);
  });

  it("não desloca por causa do fuso", () => {
    // Nascimento em 08/09: com parse UTC, o dia virava 07 e a fronteira do
    // aniversário andava um dia.
    expect(ageInYears("2011-09-08", "2026-09-08")).toBe(15);
    expect(ageInYears("2011-09-08", "2026-09-07")).toBe(14);
  });
});

describe("daysBetween", () => {
  it("conta dias completos", () => {
    expect(daysBetween("2026-06-13", "2026-07-30")).toBe(47);
    expect(daysBetween("2026-07-30", "2026-07-30")).toBe(0);
  });

  it("é negativo quando a ordem inverte", () => {
    expect(daysBetween("2026-07-30", "2026-07-18")).toBe(-12);
  });

  it("preserva o tempo decorrido quando a string traz horário", () => {
    expect(daysBetween("2026-07-30T00:00:00Z", "2026-07-31T23:59:59Z")).toBe(1);
    expect(daysBetween("2026-07-30T12:00:00Z", "2026-07-30T11:00:00Z")).toBe(-1);
  });

  describe("através de uma mudança de horário", () => {
    // O CI roda em UTC, onde nenhum dia tem 23 horas. O fuso é trocado aqui
    // para o erro aparecer em qualquer máquina.
    const original = process.env.TZ;

    afterEach(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });

    it("conta o dia de 23 horas como um dia", () => {
      process.env.TZ = "Europe/Lisbon";
      // O relógio adianta em 29/03/2026: de meia-noite a meia-noite são 23 horas.
      expect(daysBetween("2026-03-29", "2026-03-30")).toBe(1);
      expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
      expect(daysBetween("2026-04-01", "2026-03-01")).toBe(-31);
    });

    it("conta o dia de 25 horas como um dia", () => {
      process.env.TZ = "Europe/Lisbon";
      // O relógio atrasa em 25/10/2026.
      expect(daysBetween("2026-10-25", "2026-10-26")).toBe(1);
      expect(daysBetween("2026-10-26", "2026-10-25")).toBe(-1);
    });

    it("conta a partir de um dia em que a meia-noite local não existiu", () => {
      process.env.TZ = "America/Sao_Paulo";
      // Em 04/11/2018 o relógio pulou de 00:00 para 01:00.
      expect(daysBetween("2018-11-04", "2018-11-05")).toBe(1);
      expect(daysBetween("2018-11-03", "2018-11-05")).toBe(2);
    });
  });
});
