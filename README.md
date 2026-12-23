# Sophia

A personal reading space for your phone: a library, a reading plan, a notebook, and a map of how ideas connect. It is made for one reader, works offline, and keeps everything on the phone.

<p>
  <img src="docs/pictures/today.png" width="24%" alt="Today: the current book, the next session, and a shelf that colours in as you read">
  <img src="docs/pictures/reading-room.png" width="24%" alt="The reading room: a quiet timer and a ribbon that grows as you read">
  <img src="docs/pictures/plan.png" width="24%" alt="The plan: a week of planned and actual reading, at night">
  <img src="docs/pictures/map.png" width="24%" alt="The map of books, ideas, questions and quotes">
</p>

## What it does

**Library.** Shelves, covers or a list. Add books by searching [Open Library](https://openlibrary.org), by hand, or by pasting a whole reading list. Group them by category, status, author, collection or topic. A spine is as thick as its book, and its colour rises as you read.

**Plan.** A weekly schedule you can change at any time: different schedules for different periods, one-off sessions, skips, moves and pauses. Changing the schedule never rewrites past weeks. Runs are counted in weeks, any reading counts, and pauses do not break them. Sophia can remind you before a session if you ask it to.

**Reading room.** A quiet, full-screen timer. A ribbon grows down the page as you read, and you can keep a thought without leaving. The time keeps running if the phone closes the app.

**Notebook.** Reading notes with eight short questions, book reviews with seven deeper ones, and free writing. It saves as you type.

**Ideas.** The ideas, questions and quotes in your notes are collected for you. A question is a place where ideas from many books gather. Connect anything to anything, say why, and see it on a map.

**Yours to change.** Six themes, three reading faces, the sections of the Today page, the categories, the questions in your notes, the goals and the clock. The books, categories and schedule it starts with are only a beginning. Edit or delete any of them.

The pictures show a sample library.

## Putting it on your phone

Sophia runs on Android 8 or newer with an up-to-date Android System WebView.

### To try it

Every push builds a test version. Sign in to GitHub (it only gives these files to people who are signed in), open **Actions**, choose the newest **Check** with a green tick, and download **sophia-test-app** at the bottom. Unzip it on the phone and open the `.apk`. Android asks once whether your browser or file app may install apps.

It is called **Sophia test** and has its own library. Each test version is signed with a new key, so Android will not install a newer one over it. Use it to look around, not to keep your notes in.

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
git tag v1.0.0
git push origin v1.0.0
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
| `app/` | The screens: React and TypeScript |
| `core/` | The library: SQLite, backups, import and export, running in its own thread |
| `shared/` | Dates, the planner, reminders and lists, used by both |
| `android/` | The Android app around them, made with [Capacitor](https://capacitorjs.com) |

The reasons behind the design are in [docs/PLAN.md](docs/PLAN.md). New work happens on `develop`. `main` holds finished, tested versions.
