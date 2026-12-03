/**
 * Split a flat list into column buckets (round-robin) for Pinterest-style
 * waterfall layout — each column stacks independently without row gaps.
 * Author: Mike
 */
export function splitIntoMasonryColumns<T>(items: readonly T[], columnCount: number): T[][] {
  const count = Math.max(1, Math.floor(columnCount));
  const columns = Array.from({ length: count }, () => [] as T[]);

  for (let index = 0; index < items.length; index += 1) {
    columns[index % count]!.push(items[index]!);
  }

  return columns;
}
