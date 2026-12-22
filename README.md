# Sophia

A personal reading space: a library, a reading plan, a notebook, and a map of how ideas connect. It is made for one reader and keeps everything on your own computer.

![Home: the current book, the next session, and a shelf that colours in as you read](docs/pictures/home.png)

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer, once.

```powershell
npm install
npm run sophia
```

Sophia opens in its own window at http://localhost:4747 and keeps running quietly in the background. On Windows, this adds a shortcut to the Desktop and the Start menu, so you never need the terminal again:

```powershell
npm run shortcut
```

`npm run stop` stops it. After you update the code, open Sophia again and it rebuilds itself.

## What it does

**Library.** Shelves, covers or a list. Add books by searching [Open Library](https://openlibrary.org), by hand, or by pasting a whole reading list. Group them by category, status, author, collection or topic. Drag spines to set your own order. A spine is as thick as its book, and its colour rises as you read.

![Library shelves by category](docs/pictures/library.png)

**Plan.** A weekly schedule you can change at any time: different schedules for different periods, one-off sessions, skips, moves and pauses. Changing the schedule never rewrites past weeks. Runs are counted in weeks, any reading counts, and pauses do not break them.

**Reading room.** A quiet, full-screen timer. A ribbon grows down the page as you read, and you can keep a thought without leaving. The time survives a refresh or a restart.

![The reading room](docs/pictures/reading-room.png)

**Notebook.** Reading notes with eight short questions, book reviews with seven deeper ones, and free writing. It saves as you type. If Sophia is not running, your words wait in the browser until it is.

**Ideas.** The ideas, questions and quotes in your notes are collected for you. A question is a place where ideas from many books gather. Connect anything to anything, say why, and see it on a map.

![The map of ideas](docs/pictures/map.png)

**Yours to change.** Six themes, three reading faces, the sections of the home page, the categories, the questions in your notes, the goals and the clock. The books, categories and schedule it starts with are only a beginning. Edit or delete any of them.

The pictures show a sample library.

## Your library

Everything is in one folder, `Sophia` in your home folder. It is separate from this code, so updating or deleting the project never touches it.

| File | What it is |
| --- | --- |
| `sophia.db` | The whole library in one SQLite file, covers included |
| `backups/` | A copy made each day you use Sophia: the last 14, and one for each month before that |
| `sophia.log` | What the server last said, if something goes wrong |

Settings, then **Your data**, exports everything as one file that Sophia can read back in, your notes as Markdown, and your sessions as a spreadsheet. It also restores backups and deleted items.

The backups are on the same disk as the library. Export a copy to another drive now and then.

**Privacy.** Sophia answers only this computer and has no account and no tracking. The one thing that leaves it is the text you type when you search for a book or a cover, which goes to Open Library.

To keep the library somewhere else, set `SOPHIA_DATA` to a folder. To use another port, set `SOPHIA_PORT`.

## Working on it

```powershell
npm run dev            # http://localhost:5180, with its own library in ./data
npm run check          # types, tests and build
npm run test:browser   # uses Sophia in Edge or Chrome and checks every page and theme for accessibility
```

React and TypeScript in `web/`, a small Hono server with SQLite in `server/`, and the date, planner and list logic that both use in `shared/`. The reasons behind the design are in [docs/PLAN.md](docs/PLAN.md).

New work happens on `develop`. `main` holds finished, tested versions.
