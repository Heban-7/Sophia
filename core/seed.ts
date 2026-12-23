import { today } from "../shared/dates.ts";
import { BOOKS, FIELDS } from "../shared/foundation.ts";
import type { Prompt } from "../shared/types.ts";
import { newId, now, type Store } from "./db.ts";

/** Starter content only. Every row here can be edited or deleted in the app. */

const prompt = (id: string, label: string, hint = "", kind: Prompt["kind"] = "text", count = 1): Prompt => ({ id, label, hint, kind, count });

export const READING_PROMPTS: Prompt[] = [
  prompt("read", "What did I read?", "A few plain sentences, as if telling a friend."),
  prompt("ideas", "Three important ideas", "One idea per line. Each is kept in Ideas.", "idea", 3),
  prompt("stayed", "Which idea stayed with me?"),
  prompt("matters", "Why does it matter?"),
  prompt("think", "What do I think about it?", "Agree, disagree, or not sure yet."),
  prompt("connections", "Connections", "Other books, science, philosophy, history, faith, or something you have lived."),
  prompt("question", "One question I want to investigate", "", "question"),
  prompt("sentence", "One sentence worth remembering", "", "quote"),
];

export const REVIEW_PROMPTS: Prompt[] = [
  prompt("message", "What is the fundamental message of this book?"),
  prompt("ideas", "What are the five most important ideas?", "Each is kept in Ideas.", "idea", 5),
  prompt("beliefs", "Which beliefs did this book strengthen or challenge?"),
  prompt("disagree", "What do I disagree with?"),
  prompt("unanswered", "What questions remain unanswered?", "", "question", 2),
  prompt("world", "How does it connect to my broader understanding of the world?"),
  prompt("younger", "What would I tell my younger self about this book?"),
];

const QUESTIONS = [
  "How does what happens in the brain become a self?",
  "How do psychology and ancient wisdom approach happiness?",
  "Can science and faith answer the same question?",
  "Where do different authors agree or disagree?",
];

/**
 * Puts in the ten fields, Book Zero and their books. In a library that already has some of them, only what is missing
 * is added: a field you have renamed, described or answered is never overwritten.
 */
export function layFoundation(store: Store): { fields: number; books: number } {
  const at = now();
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const have = store.all<{ id: string; name: string; question: string; description: string }>("SELECT * FROM categories ORDER BY position");
  const ids = new Map<string, string>();
  let fields = 0;
  for (const { formerly, ...f } of FIELDS) {
    const mine = have.find((c) => same(c.name, f.name)) ?? have.find((c) => formerly && same(c.name, formerly) && !c.question);
    const id = mine?.id ?? newId();
    ids.set(f.name, id);
    if (mine?.question) continue;
    fields++;
    if (mine) store.update("categories", id, { name: f.name, question: f.question, description: f.description, connection: f.connection, figure: f.figure });
    else store.insert("categories", { id, ...f, position: 0 });
  }
  // The journey comes first and in its own order. Everything else keeps its place behind it.
  const order = [...ids.values(), ...have.map((c) => c.id).filter((id) => ![...ids.values()].includes(id))];
  order.forEach((id, position) => store.update("categories", id, { position }));

  const titles = store.all<{ id: string; title: string }>("SELECT id, title FROM books");
  let plan = store.get<{ id: string }>("SELECT id FROM collections WHERE name = 'The Human Foundation'")?.id;
  if (!plan) {
    plan = newId();
    store.insert("collections", { id: plan, name: "The Human Foundation", description: "A journey toward understanding ourselves, humanity, and the world.", position: 0 });
  }
  let books = 0;
  BOOKS.forEach(({ field, ...book }, position) => {
    const mine = titles.find((b) => same(b.title, book.title));
    const id = mine?.id ?? newId();
    if (!mine) { store.insert("books", { id, ...book, position, added_at: at, updated_at: at }); books++; }
    store.insert("book_categories", { book_id: id, category_id: ids.get(field) }, "INSERT OR IGNORE");
    store.insert("book_collections", { book_id: id, collection_id: plan, position }, "INSERT OR IGNORE");
  });
  return { fields, books };
}

export function seed(store: Store): void {
  const at = now();
  layFoundation(store);

  const schedule = newId();
  store.insert("schedules", { id: schedule, name: "My usual week", starts_on: today(), ends_on: null, created_at: at });
  const slot = (weekday: number, start_minute: number, minutes: number) =>
    store.insert("slots", { id: newId(), schedule_id: schedule, weekday, start_minute, minutes, label: "" });
  for (const weekday of [1, 3, 5]) slot(weekday, 17 * 60 + 30, 90);
  slot(6, 14 * 60 + 30, 150);
  slot(6, 20 * 60, 120);
  store.insert("goals", { id: newId(), metric: "sessions", period: "week", target: 5, position: 0 });

  store.insert("templates", { id: newId(), name: "Reading note", purpose: "reading", prompts: READING_PROMPTS, position: 0 });
  store.insert("templates", { id: newId(), name: "Book review", purpose: "review", prompts: REVIEW_PROMPTS, position: 1 });

  for (const text of QUESTIONS) {
    store.insert("ideas", { id: newId(), kind: "question", text, status: "open", created_at: at, updated_at: at });
  }
}
