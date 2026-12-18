import { describe, expect, it } from "vitest";

import { pinnedProps } from "./props.js";

describe("pinnedProps", () => {
  it("fica com texto, número e booleano, na ordem em que foram passados", () => {
    expect(pinnedProps({ tone: "quiet", size: 2, disabled: false, loading: true })).toEqual([
      { name: "tone", value: "quiet" },
      { name: "size", value: "2" },
      { name: "disabled", value: "false" },
      { name: "loading", value: "true" },
    ]);
  });

  it("deixa de fora o conteúdo e o que não tem valor legível", () => {
    expect(
      pinnedProps({
        children: "Continue",
        onClick: () => {},
        icon: { type: "svg" },
        items: [1, 2],
        hint: undefined,
        ref: null,
        tone: "quiet",
      }),
    ).toEqual([{ name: "tone", value: "quiet" }]);
  });

  it("mostra o texto vazio como vazio, não como ausência", () => {
    expect(pinnedProps({ label: "" })).toEqual([{ name: "label", value: '""' }]);
  });

  it("aceita o que não é objeto", () => {
    expect(pinnedProps(undefined)).toEqual([]);
    expect(pinnedProps(null)).toEqual([]);
    expect(pinnedProps("text")).toEqual([]);
  });
});
