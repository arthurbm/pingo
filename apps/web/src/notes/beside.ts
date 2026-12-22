/**
 * What the cursor goes to when `id` leaves a list: the next one that is still
 * there, or the one before it at the end.
 */
export const besideIn = (
  order: readonly string[],
  id: string,
  isThere: (id: string) => boolean
): string | undefined => {
  const at = order.indexOf(id);
  return (
    order.slice(at + 1).find(isThere) ??
    order.slice(0, Math.max(0, at)).findLast(isThere)
  );
};
