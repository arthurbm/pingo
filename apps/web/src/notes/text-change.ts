/**
 * Where a position in `before` lands in `after`, taking everything between
 * their common start and end as the one stretch that changed.
 */
export const moveOffset = (
  before: string,
  after: string,
  offset: number
): number => {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) {
    start += 1;
  }
  let end = 0;
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) {
    end += 1;
  }
  if (offset <= start) {
    return offset;
  }
  if (offset >= before.length - end) {
    return offset + after.length - before.length;
  }
  return Math.min(offset, after.length - end);
};
