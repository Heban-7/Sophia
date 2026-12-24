import type { Book, Category, FieldAnswer } from "./types.ts";

/** The fields of the journey, in order. A category becomes one when it has a question. */
export const fieldsOf = (categories: Category[]): Category[] => categories.filter((c) => c.question.trim());

/** The newest answer to a field's question. Earlier ones stay, so you can see how your mind changed. */
export const answersTo = (field: string, answers: FieldAnswer[]): FieldAnswer[] =>
  answers.filter((a) => a.field === field && a.text.trim()).sort((a, b) => b.date.localeCompare(a.date));

/** Whose notebook a page or a thought belongs in: the field it was put in, or else the fields of its book. */
export const notebooksOf = (x: { category_id: string | null; book_id: string | null }, books: Pick<Book, "id" | "category_ids">[]): string[] =>
  x.category_id ? [x.category_id] : (books.find((b) => b.id === x.book_id)?.category_ids ?? []);
/** `all` is everything together, and `loose` what belongs to no field. */
export const inNotebook = (x: { category_id: string | null; book_id: string | null }, field: string, books: Pick<Book, "id" | "category_ids">[]): boolean =>
  field === "all" || (field === "loose" ? !notebooksOf(x, books).length : notebooksOf(x, books).includes(field));

const read = (b: Book): number => (b.status === "finished" ? 1 : b.total_pages ? Math.min(1, b.current_page / b.total_pages) : 0);

/**
 * How well lit a field is, from 0 to 1. Reading its books brings most of the light. The rest comes only when you
 * answer its question in your own words, because the journey is about understanding and not about pages.
 */
export const BOOKS_SHARE = 0.7;
export function light(field: Category, books: Book[], answers: FieldAnswer[]): number {
  const mine = books.filter((b) => b.category_ids.includes(field.id) && b.status !== "set_aside");
  const pages = mine.length ? mine.reduce((n, b) => n + read(b), 0) / mine.length : 0;
  return pages * BOOKS_SHARE + (answersTo(field.id, answers).length ? 1 - BOOKS_SHARE : 0);
}

const NUMERALS: [number, string][] = [[50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
/** Romans had no zero. The book before the first is marked N, for nulla, as their successors did. */
export function roman(n: number): string {
  if (n <= 0) return "N";
  let out = "";
  for (const [v, s] of NUMERALS) while (n >= v) { out += s; n -= v; }
  return out;
}
