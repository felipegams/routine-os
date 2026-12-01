# Routine OS

A small routine and habit tracker that runs entirely in the browser. No account, no server, no build step.

## Features (stage 1)

- Create routines with a name and a frequency:
  - every day,
  - on chosen weekdays,
  - every N days from a start date.
- A row of seven days at the top shows three days before today, today, and three days after it. Mark each due item as ✓ **Done**, ✕ **Not done** or ↷ **Skip**. Tap the same mark again to clear it.
- Only today and yesterday can be marked, in case you forgot before midnight. Older and future days are shown but read-only, and a note under the heading says why. The **Routines** button in the header toggles between the days and the routines view, where Backup also lives.
- A banner shows how many due items are still open. It updates when you come back to the tab and when the date changes.
- Edit or archive routines. Archived routines keep their history and can be deleted permanently from the Archived list.
- Export a JSON backup and import it later.
- Pick a colour theme: System, Light, Dark, Solarized Light or Solarized Dark. The choice is kept under `routine-os:theme`.
- Pick a language with the globe button in the header. The choice is kept under `routine-os:lang`. Neither key is part of the backup.

Solarized colours by Ethan Schoonover, MIT licence, https://ethanschoonover.com/solarized/

## Languages

Brazilian Portuguese (pt-BR) is the default. English is also available. The language choice does not change your data or the date format (`YYYY-MM-DD`).

To add a language:

1. Add `js/i18n/<locale>.js` that calls `RoutineOS.i18n.register('<locale>', { ... })` with every key from `js/i18n/pt-BR.js`.
2. Add a `<script>` tag for it in `index.html` (and `tests.html`), after `js/i18n/pt-BR.js`.
3. Add the locale to the language panel in `index.html` (a radio input named `lang`).

## Running it

Either option works:

- Open `index.html` directly in your browser.
- Or run a tiny local server from this folder:

  ```sh
  python3 -m http.server 8000
  ```

  Then visit `http://localhost:8000`.

To check the logic, open `tests.html`. Every test should show PASS.

## Publishing to GitHub Pages

1. Push this folder to a GitHub repository, on the `main` branch.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and the `/ (root)` folder, then save.
4. After a minute or two, the site is available at `https://<your-user>.github.io/<repository>/`.

## Important: where your data lives

Routines are stored in **this browser only**, under the key `routine-os:v1`. Data does not sync between devices, and it can be lost if you clear site data or use a private window. Export a backup from the Backup section regularly.

The app keeps three keys in the browser's localStorage:

| Key | What it holds | Part of the backup? |
|---|---|---|
| `routine-os:v1` | Routines, their frequency and history (schema version 1) | Yes, this is the whole backup |
| `routine-os:theme` | The chosen colour theme | No |
| `routine-os:lang` | The chosen language (pt-BR by default) | No |

For developers: any change to the shape of `routine-os:v1` needs a migration in `js/storage.js` and an updated backup validator. Test migrations against an exported v1 file before release. Changing `routine-os:theme` or `routine-os:lang` needs no migration.

## Project layout

```
index.html        page structure
tests.html        logic tests, open in a browser
css/styles.css    styles (mobile-first, dark mode via prefers-color-scheme)
js/i18n.js        language module: t(), plural(), choice storage
js/i18n/          one dictionary file per language (pt-BR.js, en.js)
js/dates.js       date helpers (local "YYYY-MM-DD" strings)
js/schedule.js    frequency rules and validation
js/storage.js     localStorage load/save, migration, backup validation
js/app.js         UI controller
ROADMAP.md        planned stages
```

The scripts are plain classic `<script>` tags sharing one namespace, `window.RoutineOS`. They do not use ES modules, so the app also works when opened from disk.

## Contributing

There is no build tool and no dependencies. Keep it that way for now. Before a change, run `tests.html` and check the page at a phone width (360px).

## License

Not decided yet.
