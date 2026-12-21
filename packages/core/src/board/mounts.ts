/**
 * Quais quadros do canvas têm o `<iframe>` montado.
 *
 * Cada quadro é um documento inteiro do produto. Montar todos de uma vez custa
 * memória e trava a página enquanto carregam, então o canvas monta o que está
 * à vista e perto dela, aos poucos, e desmonta o que ficou longe quando passa
 * do teto. Quadro sem `<iframe>` continua no lugar, com o nome e o tamanho.
 *
 * Função pura: recebe a vista e devolve a lista em ordem de prioridade — o que
 * precisa ficar, o que está mais perto do centro, o que falta medir e, por
 * último, o que já estava montado. Passado o teto, sai o fim da lista.
 */

import { rectsIntersect, type Rect } from "./camera.js";

export type MountPlanInput = {
  rects: Record<string, Rect>;
  /** O retângulo do plano que a área mostra. */
  view: Rect;
  zoom: number;
  /** Montados agora, na ordem da última lista que esta função devolveu. */
  mounted: readonly string[];
  /** Ficam montados de qualquer jeito: o item aberto e o quadro em uso. */
  keep: readonly string[];
  /** Ainda sem tamanho medido: entram alguns por vez, mesmo fora da vista. */
  unmeasured: readonly string[];
  /** Quantos quadros novos podem começar a carregar agora. */
  budget: number;
};

/** Teto de `<iframe>` montados ao mesmo tempo. */
export const MOUNT_LIMIT = 64;
/** Quadros carregando ao mesmo tempo. */
export const MOUNT_CONCURRENCY = 4;
/** Abaixo deste tamanho na tela, em px, o quadro não é montado. */
export const MOUNT_MIN_SCREEN = 24;
/** Margem em volta da vista, como fração dela, que já conta como perto. */
const VIEW_MARGIN = 0.5;

export function planMounts(input: MountPlanInput): string[] {
  const { rects, view, zoom, mounted, keep, unmeasured } = input;
  const near: Rect = {
    x: view.x - view.width * VIEW_MARGIN,
    y: view.y - view.height * VIEW_MARGIN,
    width: view.width * (1 + VIEW_MARGIN * 2),
    height: view.height * (1 + VIEW_MARGIN * 2),
  };
  const centerX = view.x + view.width / 2;
  const centerY = view.y + view.height / 2;
  const distance = (id: string) => {
    const rect = rects[id]!;
    return Math.hypot(rect.x + rect.width / 2 - centerX, rect.y + rect.height / 2 - centerY);
  };

  const wanted = Object.keys(rects)
    .filter((id) => {
      const rect = rects[id]!;
      if (!rectsIntersect(rect, near)) return false;
      return Math.max(rect.width, rect.height) * zoom >= MOUNT_MIN_SCREEN;
    })
    .sort((a, b) => distance(a) - distance(b));

  const already = new Set(mounted);
  const next: string[] = [];
  const seen = new Set<string>();
  let budget = Math.max(0, input.budget);
  const add = (id: string, free: boolean) => {
    if (seen.has(id) || !rects[id] || next.length >= MOUNT_LIMIT) return;
    if (!already.has(id)) {
      if (!free && budget <= 0) return;
      if (!free) budget -= 1;
    }
    seen.add(id);
    next.push(id);
  };

  // Enquanto houver quadro sem medida, algumas vagas ficam para eles: sem isso,
  // um catálogo maior que o teto encheria as vagas com o que está à vista e
  // nunca mediria o resto.
  const reserve = Math.min(MOUNT_CONCURRENCY, unmeasured.length);

  for (const id of keep) add(id, true);
  for (const id of wanted) {
    if (next.length >= MOUNT_LIMIT - reserve) break;
    add(id, false);
  }
  // A medida de quem ainda não tem tamanho: é o que deixa o arranjo parar de
  // mudar depois da primeira visita.
  for (const id of unmeasured) add(id, false);
  for (const id of wanted) add(id, false);
  // O que já estava montado fica enquanto couber: voltar a um lugar não
  // recarrega o que acabou de sair da vista.
  for (const id of mounted) add(id, true);
  return next;
}
