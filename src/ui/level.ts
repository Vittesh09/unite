/**
 * An item in a row has two blocks: what it is, close together from the top, and then when or where.
 * The second block starts at one height all along the row, under the tallest first block, so a short name leaves its room between the two.
 * Pushing it to the bottom in CSS isn't enough, because a date can take one line or two, and older phones don't know subgrid.
 */
const SECOND = '.is-second, .bortle-tag';

function level(row: HTMLElement) {
  if (!row.clientWidth) return;
  const blocks = [...row.children].flatMap((item) => {
    const block = item.querySelector<HTMLElement>(SECOND);
    return block ? [{ item, block }] : [];
  });
  // With animations off every change still takes a moment, and measuring in that moment would never come to rest.
  blocks.forEach(({ block }) => { block.style.transition = 'none'; block.style.marginTop = ''; });
  const tops = blocks.map(({ item, block }) => block.getBoundingClientRect().top - item.getBoundingClientRect().top);
  const lowest = Math.max(...tops);
  const margins = blocks.map(({ block }, i) => (lowest - tops[i] < 0.5 ? null : parseFloat(getComputedStyle(block).marginTop) + lowest - tops[i]));
  margins.forEach((margin, i) => { if (margin != null) blocks[i].block.style.marginTop = `${margin}px`; });
}

/** From now on this row stays level: when it is filled, first shown, or changes size. */
export function keepLevel<T extends HTMLElement>(row: T): T {
  new MutationObserver(() => level(row)).observe(row, { childList: true });
  new ResizeObserver(() => level(row)).observe(row);
  return row;
}
