// How the older journeys find a work on the board: its card, and the station of the column it sits in.
// A card is the smallest part of the page around a work's name that holds three words: its name, its kind
// and how it stands (working, waiting on someone, done, queued, or why it is stopped). Its station is the station name
// nearest, across the page, to the middle of the card, or the hold when the card is below the hold's name.
import type { Page } from '@playwright/test';

// Gives "<name> <station> <the words on the card>", in lower case, or '' when the work is not on the screen.
export async function cardNow(page: Page, name: string, stations: string[]): Promise<string> {
  return await page.evaluate(
    ({ name, stations }) => {
      const own = (e: Element) =>
        [...e.childNodes]
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent)
          .join('')
          .trim()
          .toLowerCase();
      const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
      const all = [...document.body.querySelectorAll('*')];
      const el = all.find((e) => own(e) === name);
      if (!el) return '';
      // The card is the smallest part around the name with three words on it: the name, the kind, and how it stands.
      const leaves = (e: Element) => [e, ...e.querySelectorAll('*')].filter((x) => x.children.length === 0 && flat(x.textContent || '') !== '').length;
      let card: Element | null = el;
      while (card && card !== document.body && leaves(card) < 3) {
        card = card.parentElement;
      }
      if (!card || card === document.body) return '';
      const r = card.getBoundingClientRect();
      const labels = stations
        .map((s) => {
          const l = all.find((e) => own(e) === s && e.children.length === 0);
          return l ? ([s, l.getBoundingClientRect()] as [string, DOMRect]) : null;
        })
        .filter((x): x is [string, DOMRect] => x !== null);
      const hold = labels.find(([s]) => s === 'hold');
      let station = '';
      if (hold && r.top >= hold[1].top - 2) {
        station = 'hold';
      } else {
        const mid = (r.left + r.right) / 2;
        const mids = labels
          .filter(([s]) => s !== 'hold')
          .map(([s, b]) => [s, Math.abs((b.left + b.right) / 2 - mid)] as [string, number])
          .sort((a, b) => a[1] - b[1]);
        station = mids.length ? mids[0][0] : '';
      }
      return `${name} ${station} ${flat(card.textContent || '')}`;
    },
    { name, stations },
  );
}
