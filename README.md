# Sophia

A personal reading space for your phone, built around ten questions about being human. You stand in a round Roman library where each question has a statue, and look up through the open roof to a sky where each has a planet. They grow lighter as you read, and are fully lit only once you have answered in your own words.

It is made for one reader, works offline, and keeps everything on the phone.

<p>
  <img src="docs/pictures/home-hall.webp" width="24%" alt="The home page in the hall: a tower whose walls are all books, a marble statue between two lamps on every landing, and a button to begin">
  <img src="docs/pictures/home-sky.webp" width="24%" alt="The home page in the sky: planets along the arm of a galaxy, joined by light">
  <img src="docs/pictures/hall.webp" width="24%" alt="Today in the library hall: someone on a ladder looks into a marble head with a lamp, above the question it stands for">
  <img src="docs/pictures/sky.webp" width="24%" alt="Today in the night sky: the sun inside a golden zodiac, with books as its moons">
</p>
<p>
  <img src="docs/pictures/notebooks.webp" width="24%" alt="The notebooks: one for each field, with its statue on the cover">
  <img src="docs/pictures/reading-room.webp" width="24%" alt="The reading room: a thinker beside an hourglass, coming into the light as the minutes pass">
  <img src="docs/pictures/moons.webp" width="24%" alt="The library in the sky: books as moons, lit as far as they have been read">
</p>

## What it does

**Home.** Sophia opens with one question, *What does it mean to be human?*, and says in five short parts what it is for. Behind the words the picture moves by itself: a climb up a round tower of old books, past every statue, to the open eye of its dome, or a flight along the arm of a galaxy from planet to planet. One button leads in.

**The journey.** Ten fields and Book Zero, each with one fundamental question, its books, and your answer so far. Answer again whenever you have learned more: the older answers stay, so you can see how your mind changed. Turn the hall with a finger, step up to a statue and move the lamp over it, or go up into the sky and turn the golden zodiac. Change the fields, or add your own.

**Library.** Shelves, covers or a list. Add books by searching [Open Library](https://openlibrary.org), by hand, or by pasting a whole reading list. A new book glows on its shelf, so you see where it went. A new category can be made in the same form, and books without one stand at the top until you give them a place. Group them by category, status, author, collection or topic. A spine is as thick as its book, and its colour rises as you read.

**Plan.** A weekly schedule you can change at any time: different schedules for different periods, one-off sessions, skips, moves and pauses. Changing the schedule never rewrites past weeks. Runs are counted in weeks, any reading counts, and pauses do not break them. Sophia can remind you before a session if you ask it to.

**Reading room.** A quiet, full-screen timer. A ribbon grows down the page as you read, and you can keep a thought without leaving. After a minute without a touch the room goes dark, which keeps the phone cool and saves its battery, and a touch brings the light back. The time keeps running if the phone closes the app.

**Notebooks.** One for each field, which gets thicker as you write. In it are reading notes with eight short questions, book reviews with seven deeper ones, and free writing, saved as you type. A page about a book goes into the notebook of its field by itself, and you can move it.

**Ideas.** The ideas, questions and quotes in your notes are collected for you. A question is a place where ideas from many books gather. Connect anything to anything, say why, and see it on a map, for one field or for all of them.

**Yours to change.** The hall, the sky or a simple look in six colours, three reading faces, the sections of the Today page, the categories, the questions in your notes, the goals and the clock. The fields, books and schedule it starts with are only a beginning. Edit or delete any of them.

The pictures show a sample library.

## Putting it on your phone

Sophia runs on Android 8 or newer with an up-to-date Android System WebView.

### To try it

Every push builds the app. Sign in to GitHub (it only gives these files to people who are signed in), open **Actions**, choose the newest **Check** with a green tick, and download **sophia-app** at the bottom. Unzip it on the phone and open the `.apk`. Android asks once whether your browser or file app may install apps.

A newer one installs over the older one and keeps your library. The key it is signed with is public, though, so save a copy of your library now and then. Android sees the app from the **Releases** page below as a different one, with a library of its own.

### To keep it

The real app needs a signing key, once. Android uses it to know that an update comes from you. Make it on a computer you trust, with a password you choose when asked (any [Java](https://adoptium.net) includes `keytool`):

```
keytool -genkeypair -keystore sophia.jks -alias sophia -keyalg RSA -keysize 4096 -validity 20000
```

Keep `sophia.jks` and its password somewhere safe, such as a password manager. **If you lose either one, the app on your phone can never be updated again.** Never put them in this project.

On GitHub, open **Settings, Secrets and variables, Actions** and add two repository secrets:

| Name | Value |
| --- | --- |
| `SOPHIA_KEY` | The file as text: `base64 -w0 sophia.jks`, or in PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\sophia.jks"))` |
| `SOPHIA_KEY_PASSWORD` | The password you chose |

Then tag a version. GitHub tests it, builds it, signs it and puts it on the **Releases** page, where you can open it from the phone. In a public repository anyone can download it. It contains the app and none of your notes.

```
git tag v1.7.2
git push origin v1.7.2
```

For the next version, change `version` in `package.json` and tag that number. It installs over the old one and keeps your library.

## Your library

Everything is on the phone, in one SQLite file, covers included.

- Sophia makes a backup each day you use it, and keeps the last 14 and one for each month.
- On Android 11 or newer it also leaves a daily copy in `Documents/Sophia`. Those stay even if you remove the app.
- A lost phone takes all of these with it. **Settings, Your data, Save a copy** hands you one file to put somewhere else, such as your own Drive. Sophia can read it back in, on this phone or another.
- The same page exports your notes as Markdown and your sessions as a spreadsheet, and restores backups and deleted items.

**Coming from Sophia on a computer?** Export everything there, move the file to the phone, and choose it under **Your data, Bring a library in**.

**Privacy.** There is no account, no tracking and no cloud. The one thing that leaves the phone is the text you type when you search for a book or a cover, which goes to Open Library.

## Working on it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```powershell
npm install
npm run dev            # the app in a browser, at http://localhost:5180
npm run check          # types, tests and build
npm run test:browser   # uses the app at phone size in Edge or Chrome, and checks every page and theme
npm run android        # builds the screens and puts them into the Android project
```

To build the Android app on your own computer, install [Android Studio](https://developer.android.com/studio), run `npm run android`, and open the `android` folder. `node tests/android.mjs` then uses the test version on a connected phone or emulator. GitHub does all of this for every push.

| Folder | What is in it |
| --- | --- |
| `app/` | The screens: React and TypeScript, with the hall and the sky in `app/src/scene` |
| `core/` | The library: SQLite, backups, import and export, running in its own thread |
| `shared/` | Dates, the planner, reminders and lists, used by both |
| `art/` | The script that prepares the pictures of the statues and the sky |
| `android/` | The Android app around them, made with [Capacitor](https://capacitorjs.com) |

The reasons behind the design are in [docs/PLAN.md](docs/PLAN.md). New work happens on `develop`. `main` holds finished, tested versions.

The statues, the planets, the zodiac and the Milky Way are the reader's own pictures. `art/images.mjs` prepares them for the phone.
