/**
 * As propriedades com que uma instância foi renderizada, no que dá para ler
 * numa dica: texto, número e booleano, na ordem em que foram passados.
 *
 * Fica de fora o conteúdo (`children`) e o que não tem valor legível — função,
 * elemento, objeto, lista. Valor padrão que o componente aplica por dentro
 * também não aparece: só o que quem usou o componente escreveu.
 */

export type PinnedProp = { name: string; value: string };

export function pinnedProps(props: unknown): PinnedProp[] {
  if (!props || typeof props !== "object") return [];
  const pinned: PinnedProp[] = [];
  for (const [name, value] of Object.entries(props)) {
    if (name === "children") continue;
    if (typeof value === "string") pinned.push({ name, value: value === "" ? '""' : value });
    else if (typeof value === "number" || typeof value === "boolean") pinned.push({ name, value: String(value) });
  }
  return pinned;
}
