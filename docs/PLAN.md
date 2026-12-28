# Sophia: product and architecture plan

Sophia is a personal reading space for one purpose: to understand the basics of being human. It holds a journey through ten questions, a library, a flexible reading plan, a notebook, and a map of how ideas connect. It is a phone app, built for one reader and meant to last for years.

## 1. The product idea

Most reading apps stop at "finished, 4 stars". Sophia treats finishing a book as the middle of the story. The whole app serves one loop:

1. **Plan** a time to read.
2. **Read** in a quiet room with a timer and a place to jot.
3. **Reflect** using a short set of prompts.
4. **Connect** what stayed with you to what you already know.

The step that makes it work is between 3 and 4. When you answer "Three important ideas", "One question I want to investigate" and "One sentence worth remembering" in a reading note, each answer also becomes its own idea, question or quote. You never re-enter anything. The knowledge base grows out of the notes you would write anyway.

### The journey

Ten fields, each with one fundamental question, and Book Zero before them. A field is a category that has a question, so it can be renamed, reordered, added or removed like any other. Each has its books, a reason for coming where it does, and **your answer so far**. Answering on a new day begins a new answer and keeps the old one, so you can watch your mind change.

One rule runs through everything you see: **light is understanding.** A field is dimmer until you read in it, though never too dark to see. Reading its books brings seven tenths of the light. The rest comes only when you answer its question in your own words.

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
| Home | The first thing each time: one question, what this is in five short parts, a picture that moves by itself, and one button. |
| Today | The journey: turn among the fields. Then the current book, next session, the shelf, this week, one line to remember, recent notes. Sections can be hidden and reordered. |
| Journey | All fields, how well lit each is, and the question behind them all. A page for each field: the question, your answers, its books, its notebook. |
| Library | Shelves, covers or a list. Group, filter, sort, search, or set your own order. Add by search, by hand, or by pasting a list. What has just been added is brought into view, wherever it stands. A shelf that is full goes on below, so no book is ever beside the screen. Books without a category come first. |
| Book page | Progress, sessions, notes, ideas, connections and the review. |
| Reading room | Full-screen timer with quick capture. The screen stays on. Survives the app being closed. |
| Plan | Week: planned and actual reading, schedules for different periods, pauses, one-off changes, goals. Progress: time, books finished, pace, weekly run. |
| Notebook | A notebook for each field. In each: its notes, saved as you type, and the questions, ideas and map that gathered from them. The same four views exist for all fields together. |
| The lamp | The round button in the middle. It starts everything you do with a book in your hand, and turns into the clock while you read. |
| Settings | Appearance and the two worlds, reminders, the Today page, shelves, note questions, copies and export. |
| The Maker | Who made this, as a marble bust, how to write to them, and the idea behind the reading plan: its purpose, its structure and its spirit, each opened with a touch. The signature on the home page leads there, and so does the last row of the settings. |

### Made for a hand, not a mouse

- Four places at the bottom, within reach of a thumb. Everything else opens on a sheet that slides up and can be pulled away.
- Back closes the newest sheet, then goes back a page, then home, then out of the app.
- Nothing needs a hover, a drag or a small target. The tests measure every button.
- The keyboard never covers what you are writing.
- A reminder before a planned session is offered, not assumed. It knows about skips, moves and pauses.

## 3. Architecture

```
Screens (React)  ──messages──>  Library (its own thread)  ──>  sophia.db (SQLite)
                                                          ──>  backups/
     shared/  pure logic used by both: dates, planner, reminders, statistics
     Android  ──>  Back, notifications, sharing, the safe copy
```

**Everything runs inside the app.** There is no server and no account. The library is a real SQLite database in the phone's private storage for the app, opened by SQLite compiled to WebAssembly. It runs in its own thread, so writing never makes the screen stutter.

**One SQLite file.** It is relational, so ideas, books and questions can be joined in any direction. Covers are stored inside it too, so one file is a complete copy, and any tool can open it in twenty years. Full-text search is built in.

**A web app in a native shell.** [Capacitor](https://capacitorjs.com) wraps the screens as an Android app and gives them the phone's own abilities. The same code can become an iPhone app, which needs a Mac to build.

**Room to grow.** The screens only talk to the library through a small set of requests, so syncing between devices later means moving that boundary, not rewriting the app. Schema changes run as numbered migrations, each after an automatic backup.

### Three things that must never change

- The app's id, `io.github.heban7.sophia`. Android sees another id as another app.
- The signing key. Android refuses an update signed with a different one.
- The address the screens are served from inside the app, `https://localhost`. The library is tied to it.

### Data model

- `books`, with many-to-many `categories`, `collections` and `topics`. `readings` records each time through a book, so re-reading keeps its history.
- `sessions` is what actually happened. `progress_log` records every page change.
- `schedules` hold weekly `slots` for a date range. `slot_changes` move or skip one date, `extra_slots` add one, `pauses` cover a break. Editing a slot closes the old version and opens a new one from today, so past weeks still show what was planned then.
- `notes` store their prompts and answers together, so changing a template never alters an old note.
- `ideas` are ideas, questions and quotes, linked to the note and book they came from.
- A note or an idea belongs to the notebook in its `category_id`. Without one it belongs to the fields of its book, so most pages file themselves.
- `links` connect any book, note or idea to any other, with a relation and a reason.
- `categories` with a `question` are the fields of the journey. `field_answers` keeps one answer for each field and day.
- `trash` keeps deleted items restorable.

### Looking after the data

- Automatic backup once a day when Sophia is used. The last 14 days are kept, plus one for each month. One is also made before every migration, import or restore.
- A safe copy of the whole library is written to the app's own files each time you leave the app. If the phone ever clears the app's web storage, Sophia opens the copy instead.
- On Android 11 and newer, one copy a day goes to `Documents/Sophia`, where any file app can reach it. The last seven are kept, and they stay if Sophia is removed.
- When you set up a new phone from the old one, the safe copy goes along. Nothing is sent to a cloud backup.
- Save everything as one file, or as JSON, a folder of Markdown files, or a spreadsheet of sessions.
- Two copies of the app can never open the library at once, and a library that cannot be opened is never deleted or replaced by an empty one.

## 4. Design

Sophia has two worlds that are really one, after the Pantheon in Rome: a round hall with statues in niches, and an open eye in the dome through which you see the sky. You go up through it and come down again. The same fields stand in both.

The home page stands before all of it, like the cover of a book. It says what this is, for anyone who opens it, and nobody has to touch it. The picture and the words go along one timeline, so that each part is said while you see what it speaks of:

- **The tower of books**, in the hall. A stair winds up a round tower whose wall is all books, with some scrolls among them, as in Alexandria. Every field has a landing, and its statue stands there between two lamps. You begin on the floor with Book Zero, and each field lifts you a little higher, until you look up through the eye of the dome: at the morning, or at the stars.
- **The spiral**, in the sky. The fields lie along the arm of a galaxy, from the middle outwards, and light runs from each to the next. Past the last one the arm goes on: a starting point, not a boundary.

After three rounds it rests, so that it does not empty the battery. The fields themselves are the opposite: they turn only when you turn them.

| | The library hall | The night sky |
| --- | --- | --- |
| A field | A marble scene in a niche | A planet, the sun, or a star, inside a golden zodiac |
| Not begun | Quiet light | One side a little dimmer |
| Understood | Full light, and a glow behind it | Full light, and a wider glow |
| A finished book | A burning lamp at its feet | A bright moon round it |
| A book on a page | A leather spine, dyed as far as you have read | A moon, lit as far as you have read |
| Reading room | The figure comes into the lamplight | The planet brightens |
| A swipe | Turns the hall | Turns the zodiac like a dial; planets rise and set |
| Material | Marble, porphyry, giallo antico, thin slabs, square corners | Lapis and brass, circles |
| Letters | Marcellus, after Roman inscriptions | Jost, after Futura, the face on the plaque left on the Moon |

Each statue acts out its question: a scout who has set down the shield, a rider who thinks he leads the elephant, Aeneas carrying his father and leading his son. The pictures are the reader's own.

**How it moves.** The pictures are still, so their life is drawn on the phone by shaders. In the hall a lamp moves over the marble, using a map of how it bulges that `art/images.mjs` works out from each picture. In the sky, clouds stream, storms turn, the sun boils and the moon rocks. A swipe is a spring that settles in a second. When you stop touching it, everything slows down over a few seconds and rests, and then nothing is drawn. The phone's motion sensor is not used: it is never quite still, and made the view tremble.

The canvas shows nothing that the page does not also say in words. A phone that cannot draw it shows the picture itself.

**The simple look** is the first design, without pictures:

**Subject.** A reading room: book cloth, ribbons, lamplight.

**The memorable thing: a shelf that colours in as you read.** Books stand as spines. A thicker spine is a longer book. An unread book is undyed cloth, and its colour rises from the foot of the spine as you turn pages. The library becomes a picture of a reading life without a single chart.

**The ribbon means "you are here".** One ribbon colour marks the current page, the current place at the bottom of the screen, and today in the plan. It is used for nothing else.

**Only things are boxed.** Books, notes and quotes are objects and have edges. Everything else is type and space.

| Token | Morning (day) | Lamplight (night) |
| --- | --- | --- |
| Room | `#E9EEEA` | `#14211D` |
| Paper | `#FBFCFA` | `#1C2C27` |
| Ink | `#17231F` | `#E9E6D9` |
| Lamp (actions) | `#1D5B4A` | `#E2B45F` |
| Ribbon | `#A32A3A` | `#E8747C` |

Type is Alegreya for books, titles and writing, a face drawn for literature, with Alegreya Sans for the interface. Both are bundled, so they work offline. Literata and Atkinson Hyperlegible are offered as reading faces.

Motion only answers an action: a sheet slides up, colour rises after a session. It is off when the system asks for reduced motion.

### Opening quickly

What a reader sees comes first, and work that nobody is waiting for comes later:

1. The coin of Android's opening lies over the page on a dark ground until the page has been painted, for two and a half seconds at most. `first.js` gives the page the same dark ground. Then the words are there in a soft light with the colours of the scene (`node art/worlds.mjs`), and the scene rises out of it. It is drawn unseen until its pictures come evenly, so it is already moving when it is seen. There is no still picture that would have to be exchanged for the moving one.
2. The words of the home page do not wait for the library.
3. Pictures are unpacked beside the page, scenes are prepared for the graphics chip in the background, and the stones of the hall come ready made (`node art/stones.mjs`).
4. As soon as the library is open, the other places' things are fetched, so that a touch is answered at once. A page shows its top first, then the rest, then the moving scene.
5. Backups, the safe copy and reminders wait some seconds, or until the app is left.

### Staying cool

A phone gets warm from drawing and from its bright screen, so both rest whenever they can:

1. However fast the glass is, slow movement gets about 60 pictures a second, and dust, candlelight and planets about 30 (`Rhythm` in `app/src/scene/draw.ts`).
2. The home page rests after two rounds, the hall and the sky 15 seconds after the last touch.
3. The reading room goes dark after a minute without a touch, with the screen turned down and nothing drawn. A touch brings the light back.
4. When Android says that the phone is hot, nothing moves by itself until it has cooled down.
5. A phone that cannot keep up gets fewer points to draw, and remembers that for the next time.

## 5. Milestones

1. Foundation: database, migrations, requests, backups, tests.
2. Library: shelf, covers, book pages, adding and importing.
3. Reading and planning: planner, reading room, progress.
4. Thinking: notebook, reviews, ideas, map.
5. The phone app: the library inside the app, screens for touch, reminders, safe copies, Android.
6. The journey: ten questions with answers, the hall and the sky.
7. The reader's own statues and planets, and a sky that moves.

Work happens on `develop`. `main` only receives finished, tested milestones.

## 6. Later, if it earns its place

EPUB and PDF reading with highlights, AI discussion of a book, semantic search across notes, calendar sync, an iPhone version, a home-screen widget. The model already has a place for them: highlights are quotes with a page, and semantic search is one more index on the same rows.
