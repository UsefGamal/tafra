// The word limits a page is held to (Dec 2026 page clean-up). Runs inside
// the page, like the other harness checks:
//   words  words over 60 on the first screen, above the tab bar
//   long   sentences over 12 words, anywhere on the page
// Run on the harness ROUTES at 360 px, not on sheets or STATES. Chart labels
// count as words, not as sentences. Numbers don't count as words. Reading pages have no limit, and neither
// does text the screen doesn't show: closed folds, screen reader text.
export const WORDS_MAX = 60;
export const LINE_MAX = 12;
/** Pages that are there to be read. */
export const READING = ['/settings/help', '/settings/privacy', '/settings/install'];

export function wordCounts({ lineMax }) {
  const root = document.querySelector('#root');
  const bar = document.querySelector('.tabbar');
  // Its height, not where it is now: the bar slides away on scroll.
  const fold = window.innerHeight - (bar?.offsetHeight || 0);
  const count = (s) => (s.match(/\p{L}[\p{L}\p{N}'’-]*/gu) || []).length;
  const hidden = new Map();
  const isHidden = (el) => {
    if (!el || el === document.body) return false;
    if (!hidden.has(el)) {
      const s = getComputedStyle(el);
      const closed = el.parentElement?.matches('details:not([open])') && el.tagName !== 'SUMMARY';
      hidden.set(el, closed || s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' || el.matches('.sr-only, .tabbar, option') || isHidden(el.parentElement));
    }
    return hidden.get(el);
  };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const blockOf = (el) => {
    let block = el;
    while (block.parentElement && getComputedStyle(block).display === 'inline') block = block.parentElement;
    return block;
  };
  const lines = new Map(); // block element -> its text
  let first = 0;
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const el = node.parentElement;
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'BR' && lines.has(blockOf(el))) lines.set(blockOf(el), `${lines.get(blockOf(el))}\n`);
      continue;
    }
    const block = blockOf(el);
    if (!node.textContent.trim()) { if (lines.has(block)) lines.set(block, `${lines.get(block)} `); continue; }
    if (isHidden(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    // Past the side edge: a swipe row's next cards.
    if (box.width < 2 || box.height < 2 || box.left >= window.innerWidth || box.right <= 0) continue;
    if (box.top < fold) first += count(node.textContent);
    if (!el.closest('svg')) lines.set(block, `${lines.get(block) || ''}${node.textContent.replace(/\n/g, ' ')}`);
  }
  const long = [...lines.values()].flatMap((s) => s.split(/[.!?:]\s+|\s·\s|\n/)).filter((s) => count(s) > lineMax);
  return { first, long: long.map((s) => s.trim()) };
}
