import type { Day } from "./dates.ts";

export type BookStatus = "want" | "reading" | "paused" | "finished" | "set_aside";
export const STATUS_LABEL: Record<BookStatus, string> = {
  want: "Want to read",
  reading: "Reading",
  paused: "Paused",
  finished: "Finished",
  set_aside: "Set aside",
};

export interface Category {
  id: string; name: string; description: string; color: string; motif: string; position: number;
  /** With a question, a category is a field of the journey. */
  question: string; connection: string; figure: string;
}
/** What you thought about a field's question on a day. `field` is a category, or "whole" for the question behind them all. */
export interface FieldAnswer { id: string; field: string; question: string; text: string; date: Day; created_at: string; updated_at: string }
export interface Collection { id: string; name: string; description: string; position: number }

export interface Book {
  id: string; title: string; subtitle: string; author: string; description: string; genre: string;
  isbn: string; publisher: string; year: number | null; total_pages: number | null; current_page: number;
  status: BookStatus; rating: number | null; cover_id: string | null; cover_color: string | null;
  cover_motif: string | null; link: string; position: number; added_at: string; updated_at: string;
  started_on: Day | null; finished_on: Day | null;
  category_ids: string[]; collection_ids: string[]; topics: string[];
  minutes_read: number; note_count: number; idea_count: number;
}

export interface Reading { id: string; book_id: string; started_on: Day | null; finished_on: Day | null }

export interface Session {
  id: string; book_id: string | null; date: Day; start_minute: number | null; minutes: number;
  from_page: number | null; to_page: number | null; remark: string; planned_key: string | null; created_at: string;
}

export interface Slot {
  id: string; schedule_id: string; weekday: number; start_minute: number; minutes: number;
  label: string; valid_from: Day | null; valid_to: Day | null;
}
export interface Schedule { id: string; name: string; starts_on: Day; ends_on: Day | null; created_at: string; slots: Slot[] }
export interface SlotChange {
  id: string; slot_id: string; date: Day; action: "skip" | "move";
  new_date: Day | null; new_start: number | null; new_minutes: number | null;
}
export interface ExtraSlot { id: string; date: Day; start_minute: number; minutes: number; label: string }
export interface Pause { id: string; from_date: Day; to_date: Day | null; reason: string }

export type OccurrenceState = "upcoming" | "now" | "kept" | "passed" | "skipped" | "paused";
export interface Occurrence {
  key: string; slot_id: string | null; extra_id: string | null; date: Day; planned_date: Day;
  start_minute: number; minutes: number; label: string; moved: boolean;
  state: OccurrenceState; session_ids: string[]; read_minutes: number;
}

export type GoalMetric = "sessions" | "minutes" | "pages" | "books";
export type GoalPeriod = "week" | "month" | "year";
export interface Goal { id: string; metric: GoalMetric; period: GoalPeriod; target: number; position: number }
export interface GoalProgress extends Goal { value: number }

export type PromptKind = "text" | "idea" | "question" | "quote";
export interface Prompt { id: string; label: string; hint: string; kind: PromptKind; count: number }
export interface Template { id: string; name: string; purpose: "reading" | "review" | "other"; prompts: Prompt[]; position: number }
export interface Answer { id: string; label: string; hint: string; kind: PromptKind; values: string[] }

export type NoteKind = "reading" | "free" | "review";
export const RATING_KEYS = ["insight", "clarity", "importance", "enjoyment", "impact"] as const;
export type RatingKey = (typeof RATING_KEYS)[number];
export const RATING_LABEL: Record<RatingKey, string> = {
  insight: "Insight", clarity: "Clarity", importance: "Importance", enjoyment: "Enjoyment", impact: "Personal impact",
};
export interface Note {
  id: string; kind: NoteKind; book_id: string | null; /** The notebook it was put in. Without one it belongs to the fields of its book. */ category_id: string | null; template_id: string | null; title: string; body: string;
  answers: Answer[]; ratings: Partial<Record<RatingKey, number>>; from_page: number | null; to_page: number | null;
  pinned: boolean; date: Day; topics: string[]; created_at: string; updated_at: string;
}

export type IdeaKind = "idea" | "question" | "quote";
export type QuestionStatus = "open" | "exploring" | "settled";
export interface Idea {
  id: string; kind: IdeaKind; text: string; detail: string; book_id: string | null; category_id: string | null; note_id: string | null;
  slot: string | null; page: number | null; status: QuestionStatus; topics: string[];
  created_at: string; updated_at: string; link_count: number;
}

export type ItemType = "book" | "note" | "idea";
export const RELATIONS = [
  { id: "relates", out: "relates to", in: "relates to" },
  { id: "supports", out: "agrees with", in: "is supported by" },
  { id: "challenges", out: "disagrees with", in: "is challenged by" },
  { id: "builds", out: "builds on", in: "is developed by" },
  { id: "example", out: "is an example of", in: "is illustrated by" },
  { id: "answers", out: "helps answer", in: "is helped by" },
] as const;
export type RelationId = (typeof RELATIONS)[number]["id"];
export interface Link {
  id: string; from_type: ItemType; from_id: string; to_type: ItemType; to_id: string;
  relation: RelationId; why: string; created_at: string;
}
/** A link seen from one end. */
export interface LinkedItem {
  link_id: string; relation: RelationId; direction: "out" | "in"; why: string;
  type: ItemType; id: string; label: string; kind: string; book_id: string | null;
}

export interface GraphNode {
  key: string; type: ItemType; id: string; kind: string; label: string; book_id: string | null;
  category_ids: string[]; degree: number;
}
export interface GraphEdge { source: string; target: string; relation: RelationId | "from"; why: string }
export interface Graph { nodes: GraphNode[]; edges: GraphEdge[] }

export interface Timer {
  book_id: string | null; started_at: number; paused_at: number | null; paused_ms: number;
  planned_key: string | null; from_page: number | null;
}

export type World = "hall" | "sky" | "plain";
export type HomeSection = "current" | "shelf" | "week" | "goals" | "line" | "notes" | "waiting" | "recent" | "questions";
export interface Settings {
  reader_name: string;
  /** The library hall with its statues, the night sky with its planets, or neither. */
  world: World;
  /** Which first page each world opens with. */
  front: { hall: "gathering" | "walk"; sky: "human" | "spiral" };
  mode: "auto" | "day" | "night";
  day_theme: "morning" | "vellum" | "plain";
  night_theme: "lamplight" | "bluehour" | "ink";
  ribbon: "madder" | "indigo" | "saffron" | "moss" | "heather";
  reading_face: "alegreya" | "literata" | "atkinson";
  text_size: number;
  line_width: "narrow" | "medium" | "wide";
  motion: boolean;
  week_start: 0 | 1;
  clock: "12" | "24";
  home: { id: HomeSection; on: boolean }[];
  library_view: "shelves" | "covers" | "list";
  library_group: "category" | "status" | "author" | "collection" | "topic" | "none";
  library_sort: "plan" | "title" | "author" | "added" | "progress" | "rating" | "pages";
  /** A word from the phone some minutes before each planned session. */
  reminders: { on: boolean; before: number };
}
export const DEFAULT_SETTINGS: Settings = {
  reader_name: "", world: "hall", front: { hall: "gathering", sky: "human" }, mode: "auto", day_theme: "morning", night_theme: "lamplight", ribbon: "madder",
  reading_face: "alegreya", text_size: 18, line_width: "medium", motion: true, week_start: 1, clock: "12",
  home: [
    { id: "current", on: true }, { id: "shelf", on: true }, { id: "week", on: true }, { id: "line", on: true },
    { id: "notes", on: true }, { id: "waiting", on: true }, { id: "questions", on: true },
    { id: "goals", on: false }, { id: "recent", on: false },
  ],
  library_view: "shelves", library_group: "category", library_sort: "plan", reminders: { on: false, before: 10 },
};

export interface WeekStat { week: Day; planned: number; read: number; pages: number; paused: boolean }
export interface Stats {
  weeks: WeekStat[]; week_run: number; kept: number; due: number;
  total_minutes: number; total_pages: number; minutes_this_month: number; pages_this_month: number;
  minutes_this_year: number; pages_this_year: number; finished_this_year: number;
  finished: { book_id: string; finished_on: Day }[]; minutes_per_page: number | null; average_session: number | null;
  goals: GoalProgress[];
}

export interface Bootstrap {
  settings: Settings; categories: Category[]; collections: Collection[]; topics: string[]; templates: Template[];
  answers: FieldAnswer[]; timer: Timer | null;
}
export interface TrashItem { id: string; type: string; label: string; deleted_at: string }
export interface BackupFile { name: string; size: number; made_at: string }
export interface SearchHit { type: ItemType; id: string; kind: string; label: string; snippet: string; book_id: string | null }
export interface LookupResult {
  title: string; subtitle: string; author: string; year: number | null; pages: number | null;
  isbn: string; publisher: string; cover_ref: number | null; subjects: string[];
}
