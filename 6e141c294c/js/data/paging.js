// The counterpart of data/Paging.kt.

export const PAGE_SIZE = 20;

/**
 * The page at index `requested`, or the closest one if the list has become shorter: { index, count }.
 * `index` starts at 0 and is always a page that exists.
 */
export function pageOf(itemCount, requested) {
  const count = Math.max(1, Math.ceil(itemCount / PAGE_SIZE));
  return { index: Math.min(Math.max(requested, 0), count - 1), count };
}

export const itemsOn = (items, page) => items.slice(page.index * PAGE_SIZE, (page.index + 1) * PAGE_SIZE);

/** Pages go through everyone who is ranked first, and then through the others. */
export function rankingOn({ ranked, unranked }, page) {
  const before = page.index * PAGE_SIZE;
  const rankedHere = itemsOn(ranked, page);
  const skipped = Math.max(0, before - ranked.length);
  return {
    ranked: rankedHere,
    unranked: unranked.slice(skipped, skipped + PAGE_SIZE - rankedHere.length),
    rankedBefore: Math.min(before, ranked.length),
  };
}
