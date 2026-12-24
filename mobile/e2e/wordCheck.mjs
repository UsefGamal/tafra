// The word limits a page is held to (Dec 2026 page clean-up). Runs inside
// the page, like the other harness checks:
//   words  words over 60 on the first screen, above the tab bar
//   long   sentences over 12 words, anywhere on the page
// Numbers don't count as words. Reading pages have no limit, and neither
// does text the screen doesn't show: closed folds, screen reader text.
export const WORDS_MAX = 60;
export const LINE_MAX = 12;
/** Pages that are there to be read. */
export const READING = ['/settings/help', '/settings/privacy', '/settings/install'];

export function wordCounts({ wordsMax, lineMax, detail }) {
  const root = document.querySelector('#root');
  const bar = document.querySelector('.tabbar');
  const fold = bar ? bar.getBoundingClientRect().top : window.innerHeight;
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
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const lines = new Map(); // block element -> its text
  let first = 0;
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const el = node.parentElement;
    let block = el;
    while (block.parentElement && getComputedStyle(block).display === 'inline') block = block.parentElement;
    if (!node.textContent.trim()) { if (lines.has(block)) lines.set(block, `${lines.get(block)} `); continue; }
    if (isHidden(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    // Past the side edge: a swipe row's next cards.
    if (box.width < 2 || box.height < 2 || box.left >= window.innerWidth || box.right <= 0) continue;
    if (box.top < fold) first += count(node.textContent);
    lines.set(block, `${lines.get(block) || ''}${node.textContent}`);
  }
  const long = [...lines.values()].flatMap((s) => s.split(/[.!?:]\s+|\s·\s/)).filter((s) => count(s) > lineMax);
  return detail ? { first, long: long.map((s) => s.trim()) } : { words: Math.max(0, first - wordsMax), long: long.length };
}
