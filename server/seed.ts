import { today } from "../shared/dates.ts";
import type { Prompt } from "../shared/types.ts";
import { newId, now, type Store } from "./db.ts";

/** Starter content only. Every row here can be edited or deleted in the app. */

const CATEGORIES: [name: string, description: string, color: string, motif: string][] = [
  ["Starter", "Books about how to think, before what to think.", "#C1962B", "rays"],
  ["Neuroscience", "The brain, perception, and how a self is made.", "#2F7F78", "arcs"],
  ["Psychology", "Why people feel, choose and behave as they do.", "#A63A3A", "circles"],
  ["Philosophy", "Knowledge, meaning, and how to live.", "#2E4A86", "flutes"],
  ["Ancient Wisdom", "Old answers that still hold up.", "#B5602F", "waves"],
  ["Science and Reality", "Physics, life and the universe as we find it.", "#3E6A8F", "stars"],
  ["History", "How the world came to be this way.", "#6E4A31", "strata"],
  ["Faith", "Belief, scripture and the inner life.", "#7D5A8C", "window"],
  ["People and Society", "Culture, ethics and living together.", "#5F7539", "weave"],
  ["Side Reading", "Lighter books to keep beside the main one.", "#54606B", "grid"],
];

const BOOKS = [
  {
    title: "The Scout Mindset", subtitle: "Why Some People See Things Clearly and Others Don't", author: "Julia Galef",
    publisher: "Portfolio", year: 2021, total_pages: 296, category: "Starter",
    description: "On wanting to see what is true rather than defending what you already believe, and the habits that make it easier.",
  },
  {
    title: "The Brain", subtitle: "The Story of You", author: "David Eagleman",
    publisher: "Pantheon", year: 2015, total_pages: 259, category: "Neuroscience",
    description: "How a brain that never touches the world builds the reality, the decisions and the person you call yourself.",
  },
  {
    title: "The Happiness Hypothesis", subtitle: "Putting Ancient Wisdom to the Test of Modern Science", author: "Jonathan Haidt",
    publisher: "Random House", year: 2007, total_pages: 315, category: "Psychology",
    description: "Ten old ideas about living well, each checked against what psychology has since found out.",
  },
  {
    title: "Stillness Is the Key", subtitle: "", author: "Ryan Holiday",
    publisher: "Portfolio", year: 2019, total_pages: 215, category: "Side Reading",
    description: "Stoic, Buddhist and historical examples of keeping a steady mind while everything moves.",
  },
];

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
  "How does neuroscience connect with philosophy?",
  "How do psychology and ancient wisdom approach happiness?",
  "How do scientific discoveries influence our understanding of reality?",
  "Where do different authors agree or disagree?",
];

export function seed(store: Store): void {
  const at = now();
  const categoryId = new Map<string, string>();
  CATEGORIES.forEach(([name, description, color, motif], position) => {
    const id = newId();
    categoryId.set(name, id);
    store.insert("categories", { id, name, description, color, motif, position });
  });

  const plan = newId();
  store.insert("collections", {
    id: plan, name: "The Ground Reading Plan", description: "Where it starts: a starter, two foundations, and one on the side.", position: 0,
  });
  BOOKS.forEach(({ category, ...book }, position) => {
    const id = newId();
    store.insert("books", { id, ...book, position, added_at: at, updated_at: at });
    store.insert("book_categories", { book_id: id, category_id: categoryId.get(category) });
    store.insert("book_collections", { book_id: id, collection_id: plan, position });
  });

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
