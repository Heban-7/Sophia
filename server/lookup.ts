import type { LookupResult } from "../shared/types.ts";
import { Invalid } from "./books.ts";

/** Open Library is only asked when the reader searches for a book or picks a cover. Nothing else leaves the computer. */
const HEADERS = { "User-Agent": "Sophia personal reading app" };
const FIELDS = "title,subtitle,author_name,first_publish_year,number_of_pages_median,isbn,publisher,cover_i,subject";
const OFFLINE = "Open Library could not be reached. Check the connection, or fill in the book by hand.";

export async function lookupBooks(query: string): Promise<LookupResult[]> {
  let data: { docs?: Record<string, unknown>[] };
  try {
    const url = `https://openlibrary.org/search.json?${new URLSearchParams({ q: query, fields: FIELDS, limit: "10" })}`;
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error(String(res.status));
    data = (await res.json()) as typeof data;
  } catch {
    throw new Invalid(OFFLINE);
  }
  const first = (v: unknown) => (Array.isArray(v) && typeof v[0] === "string" ? v[0] : "");
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  return (data.docs ?? []).map((d) => ({
    title: String(d.title ?? ""), subtitle: String(d.subtitle ?? ""),
    author: Array.isArray(d.author_name) ? d.author_name.slice(0, 3).join(", ") : "",
    year: num(d.first_publish_year), pages: num(d.number_of_pages_median),
    isbn: Array.isArray(d.isbn) ? String(d.isbn.find((i) => String(i).length === 13) ?? d.isbn[0] ?? "") : "",
    publisher: first(d.publisher), cover_ref: num(d.cover_i),
    subjects: Array.isArray(d.subject) ? d.subject.slice(0, 5).map(String) : [],
  }));
}

export async function fetchCover(ref: number): Promise<Buffer> {
  try {
    const res = await fetch(`https://covers.openlibrary.org/b/id/${ref}-L.jpg?default=false`, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(String(res.status));
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > 8_000_000) throw new Error("too large");
    return data;
  } catch {
    throw new Invalid("That cover could not be downloaded. Try another one, or add a picture from your computer.");
  }
}
