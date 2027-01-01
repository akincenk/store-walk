# store-walk

[![CI](https://github.com/akincenk/store-walk/actions/workflows/ci.yml/badge.svg)](https://github.com/akincenk/store-walk/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/akincenk/store-walk/badge)](https://scorecard.dev/viewer/?uri=github.com/akincenk/store-walk)

Store opening and closing checklists that run in the browser on a phone and keep working without a connection. Each item is answered Yes, No or N/A with an optional note, or with a number that is checked against an allowed range. A walk cannot be finished while a required item is open or a No answer has no note. Finished walks download as a CSV audit trail.

## Who it is for

Shift leads and managers in small shops who walk the store at opening and closing and today use a paper sheet or a shared spreadsheet. The back room often has weak signal, so the app saves every answer on the device and needs the network only to load the first time.

## What it does

- Two built-in checklists, Store opening (13 items) and Store closing (10 items), in `src/templates/`.
- Your own checklists, written in the app or imported from a JSON file. A built-in checklist can be copied and changed.
- Every answer is saved to IndexedDB as soon as it is made. Closing the tab or reloading keeps the walk, even right after a tap. A walk open in two tabs keeps the answers of both. The open walk is part of the address (`#walk/<id>`), so a reload keeps it open and the browser or phone Back button returns to the walk list.
- Finishing is blocked, with a list of links to the items, when a required item is unanswered or a No answer or a reading out of range has no note.
- A finished walk is read-only. It keeps its own copy of the checklist, so later checklist changes do not alter it.
- Finished walks can be filtered by store, checklist and finish date, and the CSV download then holds only the walks shown.
- CSV export with one row per item: walk, store, who, start and finish time, section, item, answer, note, when it was answered, and for a reading the number with its unit and allowed range (`value`, `unit`, `min`, `max`). For a reading the answer is `yes` inside the range and `no` outside it. Times are local with a UTC offset (`2026-11-18T06:05:09-08:00`). Text that a spreadsheet would run as a formula is written with a leading apostrophe. The file is UTF-8 with a byte order mark, which Excel needs to read accents and °C; a script should read it as such (`utf-8-sig` in Python).
- Backup of all walks and your checklists as one JSON file, and restore on another device. Restoring only adds: a walk or checklist whose id is already on the device is skipped, never overwritten, and a file with a damaged entry is refused as a whole.
- Finished walks older than a number of days you choose can be deleted in one step, but only those already written to a CSV or backup file.
- Starting a walk asks the browser for persistent storage. The home screen warns, with a link to the backup, when the browser has not granted it or storage is nearly full.
- English and French (Canada). The app follows the browser language and has a switch at the bottom of the home screen. A walk keeps the language it was started in; CSV headers and answer codes are always English. Messages about the format of a checklist file are English only.
- Installable as a web app. On the first online visit a service worker caches every built file, so the app opens without a connection from then on. When a new version is deployed, a bar says "A new version is ready" and the update waits until you press Reload, so a walk is never reloaded in the middle of an answer.

There is no server and no account. Data stays in the browser that recorded it until it is exported. `examples/sample-opening-walk.csv` shows the export format (fictional store).

## Stack

TypeScript, React 19, Vite, IndexedDB through [idb](https://github.com/jakearchibald/idb), a hand-written service worker (`public/sw.js`). A small Vite plugin (`build/precache.ts`) writes the list of built files and a cache name based on their contents into `dist/sw.js`. Tests use Vitest, Testing Library and fake-indexeddb.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # development server, http://localhost:5173
npm test           # unit and UI tests
npm run test:e2e   # Playwright test of the built app; first run: npx playwright install chromium --only-shell
npm run lint       # Oxlint and Prettier check
npm run build      # type-check and build into dist/
npm run preview    # serve the build; the service worker is only active in the build
```

`npm run dev -- --host` and `npm run preview -- --host` make it reachable from a phone on the same network. Browsers only run service workers on `https://` or `localhost`, so offline mode on a phone needs the build served over HTTPS.

## Checklists

A checklist is a JSON file with sections and items. Item ids must be unique inside the checklist.

```json
{
  "id": "opening",
  "name": "Store opening",
  "sections": [
    {
      "title": "Cash and systems",
      "items": [{ "id": "open-float", "text": "Till floats counted and match the opening amount", "required": true }]
    }
  ]
}
```

An item with `number` takes a reading instead of Yes or No, for example `{ "id": "fridge", "text": "Milk fridge", "required": true, "number": { "min": 0, "max": 4, "unit": "°C" } }`. Set `min`, `max` or both; `unit` is optional.

A checklist can carry its texts in other languages. Anything left out is shown in the main text:

```json
"translations": {
  "fr": {
    "name": "Ouverture du magasin",
    "sections": ["Caisse et systèmes"],
    "items": { "open-float": "Fonds de caisse comptés et conformes au montant d’ouverture" }
  }
}
```

Under "Your checklists" on the home screen, New checklist opens an editor to add, rename, reorder and remove sections and items and to mark items required. Copy starts from an existing checklist, including the built-in ones, which cannot be edited themselves. Unsaved changes survive a reload in the same tab until you save or cancel.

A checklist can also be written as a JSON file and imported there. `examples/deli-closing-checklist.json` is a made-up example. The file is checked before it is saved: every section needs a title and at least one item, every item an id and text, `required` must be `true` or `false`, a `number` range must have a `min` that is not larger than its `max`, and the checklist id and name must not match one already on the device (including the two built-in ones). Fields the app does not know are dropped. Your checklists are stored in the browser next to the walks. Editing or removing one does not change walks already started with it, because each walk keeps its own copy.

## Plans

See [ROADMAP.md](ROADMAP.md). Each item has a GitHub issue.

## License

MIT, see [LICENSE](LICENSE).
