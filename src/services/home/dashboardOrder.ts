/**
 * The widget order after moving `id` one place up (-1) or down (1). Returns the
 * same array when the move is not possible (first widget up, last widget down,
 * or an id that is not in the list), so callers can skip saving.
 */
export function moveInOrder<T>(order: readonly T[], id: T, step: -1 | 1): readonly T[] {
  const from = order.indexOf(id);
  const to = from + step;

  if (from < 0 || to < 0 || to >= order.length) return order;

  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];

  return next;
}
