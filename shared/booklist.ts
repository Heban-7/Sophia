export interface ListedBook { title: string; author: string; year: number | null; category: string | null }

/**
 * Reads a pasted reading list, one book per line:
 *   # Philosophy              a category heading (also "Philosophy:")
 *   1. Meditations by Marcus Aurelius
 *   - The Republic - Plato (375)
 * A list written "Title, Author" throughout is read that way too. One such line on its own is left alone,
 * because titles have commas of their own.
 */
const COMMA = /^(.+),\s+(\p{Lu}[\p{L}.'’-]*(?:\s+(?:de|van|von|of|al|ibn|\p{Lu}[\p{L}.'’-]*)){0,3})$/u;

export function parseBookList(input: string): ListedBook[] {
  const out: ListedBook[] = [];
  let category: string | null = null;
  for (const raw of input.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    const heading = /^#+\s*(.+?):?$/.exec(line) ?? /^\**([^*]+?)\**\s*:\s*\**$/.exec(line) ?? /^\*\*([^*]+)\*\*$/.exec(line);
    if (heading) {
      category = heading[1].replace(/^\d+[.)]\s*/, "").replace(/\*/g, "").trim();
      continue;
    }
    line = line.replace(/^(?:[-*•–]\s*|\[[ xX]?\]\s*|\d+[.)]\s+)+/, "").replace(/\*\*?|__/g, "").trim();
    let year: number | null = null;
    const y = /[\s,]*\((\d{3,4})\)\s*$/.exec(line);
    if (y) {
      year = Number(y[1]);
      line = line.slice(0, y.index).trim();
    }
    const by = /^(.+?)\s+by\s+([^a-z\s].*)$/.exec(line) ?? /^(.+)\s+[-–—]\s+(.+)$/.exec(line) ?? /^(.+?)\t+(.+)$/.exec(line);
    const title = (by ? by[1] : line).replace(/^["“”']+|["“”',]+$/g, "").trim();
    if (title) out.push({ title, author: by ? by[2].trim() : "", year, category });
  }
  const pairs = out.map((b) => (b.author ? null : COMMA.exec(b.title)));
  if (out.length > 1 && out.every((b) => !b.author) && pairs.filter(Boolean).length >= out.length * 0.7) {
    out.forEach((b, i) => { if (pairs[i]) [b.title, b.author] = [pairs[i][1], pairs[i][2]]; });
  }
  return out;
}
