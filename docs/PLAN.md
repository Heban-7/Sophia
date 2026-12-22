# Sophia: product and architecture plan

Sophia is a personal reading space. It holds a library, a flexible reading plan, a notebook, and a map of how ideas connect. It is built for one reader and meant to last for years.

## 1. The product idea

Most reading apps stop at "finished, 4 stars". Sophia treats finishing a book as the middle of the story. The whole app serves one loop:

1. **Plan** a time to read.
2. **Read** in a quiet room with a timer and a place to jot.
3. **Reflect** using a short set of prompts.
4. **Connect** what stayed with you to what you already know.

The step that makes it work is between 3 and 4. When you answer "Three important ideas", "One question I want to investigate" and "One sentence worth remembering" in a reading note, each answer also becomes its own idea, question or quote. You never re-enter anything. The knowledge base grows out of the notes you would write anyway.

### Decisions that shape the experience

| Decision | Why |
| --- | --- |
| Any reading counts as keeping a session | Ten minutes on a tired evening is still showing up. |
| Runs are counted in weeks, not days | The plan has free days on purpose. A daily streak would punish them. |
| Paused weeks and skipped sessions never break a run | Life gets busy. The app adapts. |
| A missed session is shown quietly, never in red | Progress should encourage, not scold. |
| Questions are places, not just notes | "How does neuroscience connect with philosophy?" gets a page where ideas from many books gather. |
| Every connection can say why | A line between two ideas is worth little without the sentence that explains it. |
| Starter content is ordinary data | Categories, schedule, prompts and goals can all be renamed, changed or deleted. |

## 2. What is in it

| Place | What it does |
| --- | --- |
| Home | Current book, next session, the shelf, this week, one line to remember, recent notes. Sections can be hidden and reordered. |
| Library | Shelves, covers or list. Group, filter, sort, search, or drag into your own order. Add by search, by hand, or by pasting a list. |
| Book page | Progress, sessions, notes, ideas, connections and the review. |
| Reading room | Full-screen timer with quick capture. Survives a refresh or a restart. |
| Plan | Week view of planned and actual reading, date-ranged schedules, pauses, one-off changes, goals. |
| Notebook | Structured reading notes, free notes and reviews. Autosaves. |
| Ideas | Map, list and open questions, plus the bridges between fields. |
| Progress | Time planned and read, books finished, pace, weekly run. |
| Settings | Themes, type, home layout, categories, collections, prompts, backup and export. |

## 3. Architecture

```
Browser (React)  ──HTTP──>  Local server (Hono)  ──>  sophia.db (SQLite)
                                                 ──>  backups/
          shared/  pure logic used by both: dates, planner, statistics
```

**Local first.** Everything lives in one folder on your computer, `~/Sophia` by default. Browser storage was ruled out because a browser may clear it. A cloud database was ruled out because this is a private notebook and should work offline and without an account.

**One SQLite file.** It is relational, so ideas, books and questions can be joined in any direction. Covers are stored inside it too, so one file is a complete copy, and any tool can open it in twenty years. Full-text search is built in.

**The folder is outside the code.** Deleting or re-cloning the project never touches your notes.

**Room to grow.** The browser only talks to the HTTP API, so hosting Sophia later means moving the server and adding sign-in, not rewriting the app. Schema changes run as numbered migrations, each after an automatic backup.

### Data model

- `books`, with many-to-many `categories`, `collections` and `topics`. `readings` records each time through a book, so re-reading keeps its history.
- `sessions` is what actually happened. `progress_log` records every page change.
- `schedules` hold weekly `slots` for a date range. `slot_changes` move or skip one date, `extra_slots` add one, `pauses` cover a break. Editing a slot closes the old version and opens a new one from today, so past weeks still show what was planned then.
- `notes` store their prompts and answers together, so changing a template never alters an old note.
- `ideas` are ideas, questions and quotes, linked to the note and book they came from.
- `links` connect any book, note or idea to any other, with a relation and a reason.
- `trash` keeps deleted items restorable.

### Looking after the data

- Automatic backup once a day when Sophia is used. The last 14 days are kept, plus one for each month.
- A backup is also made before every migration, import or restore.
- Export everything as JSON (can be imported again), as a folder of Markdown files, or sessions as CSV.
- The server listens on this computer only and refuses requests that come from other sites.

## 4. Design

**Subject.** A reading room: book cloth, ribbons, lamplight.

**The memorable thing: a shelf that colours in as you read.** Books stand as spines. A thicker spine is a longer book. An unread book is undyed cloth, and its colour rises from the foot of the spine as you turn pages. The library becomes a picture of a reading life without a single chart.

**The ribbon means "you are here".** One ribbon colour marks the current page, the current place in the menu, and today in the plan. It is used for nothing else.

**Only things are boxed.** Books, notes and quotes are objects and have edges. Everything else is type and space.

| Token | Morning (day) | Lamplight (night) |
| --- | --- | --- |
| Room | `#E9EEEA` | `#14211D` |
| Paper | `#FBFCFA` | `#1C2C27` |
| Ink | `#17231F` | `#E9E6D9` |
| Lamp (actions) | `#1D5B4A` | `#E2B45F` |
| Ribbon | `#A32A3A` | `#E8747C` |

Type is Alegreya for books, titles and writing, a face drawn for literature, with Alegreya Sans for the interface. Both are bundled, so they work offline. Literata and Atkinson Hyperlegible are offered as reading faces.

Motion only answers an action: a spine pulls out from the shelf, colour rises after a session. It is off when the system asks for reduced motion.

## 5. Milestones

1. Foundation: database, migrations, API, backups, tests.
2. Library: shelf, covers, book pages, adding and importing.
3. Reading and planning: planner, reading room, progress.
4. Thinking: notebook, reviews, ideas, map.
5. Home, personalisation, data tools, polish.

Work happens on `develop`. `main` only receives finished, tested milestones.

## 6. Later, if it earns its place

EPUB and PDF reading with highlights, AI discussion of a book, semantic search across notes, calendar sync, access from a phone. The model already has a place for each: highlights are quotes with a page, semantic search is one more index on the same rows, and phone access is the same API behind sign-in.
