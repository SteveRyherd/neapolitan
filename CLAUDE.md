# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Neapolitan is a Manifest V3 browser extension that switches the active tab between development / staging / production for a configured site, preserving path, query, and hash. Plain HTML/CSS/JS — no bundler, no transpiler, no npm dependencies. Runs in Chrome and (via Safari Web Extension Converter) Safari.

## Build & run

There is no `npm` step. Tests for the matcher, URL rewriter, host parsing, and service-worker cold start use Node's built-in runner — run them after touching any of those:

```sh
node --test tests/*.test.mjs
```

The repo has two shell builders that produce a clean copy of the extension under `build/`:

```sh
./build-chrome.sh   # → build/chrome/ + build/neapolitan-<version>.zip
./build-safari.sh   # → build/safari/  (then run xcrun safari-web-extension-converter; the script prints the command)
```

For day-to-day development, **do not** build first — load `extension/` directly via `chrome://extensions` → "Load unpacked". The build scripts only copy files; running them is purely for producing a release zip.

## Architecture

### Three-surface extension

- **`extension/src/background.js`** — MV3 service worker. Owns the canonical `state` object (current tab's matching server, environments list, settings), listens on `chrome.tabs.onUpdated` to detect environment matches, drives icon/tooltip updates, and handles `chrome.commands.onCommand` for the keyboard shortcuts that perform the actual URL rewrite. It is also the message broker — both UI surfaces send `chrome.runtime.sendMessage({ action: ... })` to read/write state.
- **`extension/src/popup/`** — toolbar popup (`switcher.html` / `switcher.js`). Asks the worker for current state on open, renders environment buttons.
- **`extension/src/options/`** — full options page (`options.html` / `options.js`) opened in a tab. Edits the environments list and settings and persists via `chrome.storage.local`; the worker picks changes up through `chrome.storage.onChanged`.

Persistent state lives in `chrome.storage.local` under two keys: `environments` (array) and `appSettings` (object). The worker re-hydrates from storage on each cold start (`background/state.js`).

**Every worker handler must `await ready`** (exported from `background/state.js`) before reading `state`. The worker is restarted by the very event it then handles, and that event arrives before the storage read finishes — without the await, shortcuts and the popup see an empty environments list. For the same reason the options page reads `chrome.storage` directly instead of asking the worker: it writes the whole list back on save, so starting from an empty list would erase the user's configuration.

### Settings and themes

`extension/src/shared/settings.js` is the single source of truth for the settings shape, defaults, and migrations; the worker, popup, and options page all go through it. `shared/theme-manager.js` layers DOM theming on top and can't be imported by the service worker (no DOM).

### Environment matching

`getEnvironmentServer(host, environments)` in `background/matcher.js` is the matcher. Pass it the tab's `URL.host` (port included), not `hostname`. It ignores a leading `www.` and picks the **most specific** match rather than the first: same host and port → same host where the server has no port → subdomain of the server's host (longest wins) → same host on a different port. A match carries the `index` of its environment; use `getServersAt(index, …)` rather than looking environments up by name, since names aren't unique.

### Stored servers and host input

A server is `{ type, host, protocol?, label? }`: `host` is a lowercase `hostname[:port]`, `protocol` is set only when the user typed a scheme, and `label` is an optional display name. An environment holds **any number** of servers, in the order the user arranged them, and several may share a `type`. `type` is one of the three flavours (development / staging / production) and decides colour, icon, and which shortcut reaches the server — it is not a unique key, so identify a server by its position (`serverIndex` in a match), never by type. Data from 1.0.x (at most one server per type, no labels) is already valid in this shape; there is no migration. Display names and shortcut targets come from `serverLabel()` and `pickShortcutTarget()` in `shared/servers.js`. The options page cleans input through `parseServerInput()` in `shared/hosts.js` on save (accepts a pasted URL, drops the path, lowercases). Data saved by 1.0.x holds the raw typed string in `host`, so the matcher and rewriter also run every stored host through `parseServerInput()` — don't compare `server.host` directly. Paths are not part of matching.

The default environments list lives in `background/defaultEnvironments.js`.

### Per-environment icons (do not "clean up")

`extension/icons/environments/<set>/<type>-<size>.png` is loaded at runtime via `chrome.action.setIcon()` using a template-string path. Static reference scans will report these as orphaned — they're not. See `extension/icons/environments/README.md` for the contract. To add a new icon set, drop a sibling folder with the six required PNGs and set `appSettings.iconSet` to its name; no JS changes needed.

### Keyboard shortcut commands

`manifest.json` only declares three commands (`switch-to-development` / `staging` / `production` plus `_execute_action`), but `background.js`'s `onCommand` handler also accepts older/alternate names (`switch-to-environment-1..3`, `alt-d-development`, `alt-c-development`, `alt-v-production`, `alt-p-production`) for the four shortcut schemes documented in `.github/KEYBOARD_SHORTCUTS.md`. Users bind whichever they want at `chrome://extensions/shortcuts` — the manifest only suggests defaults.

A shortcut targets a *type*: it goes to the first server of that type in the environment, and if the tab is already on a server of that type it moves to the next one, so repeating it cycles through them.

## Repo layout gotchas

- `extension/` — what gets loaded as the extension. Everything browser-facing must live here.
- `docs/` — static landing page for neapolitan.page, deployed via Cloudflare Pages from `main` (see `docs/DEPLOY.md`). Unrelated to the extension; changes here don't ship to users.
- **Design sources are not in this repo.** PSDs, the icon-generation pipeline, and other source art live in iCloud at `~/Library/Mobile Documents/com~apple~CloudDocs/Design/neapolitan/`. A local `design/` symlink may point there as a convenience, but it is gitignored — do not commit anything under `design/`, do not reference `design/...` paths in code or docs, and do not assume any contributor has it. Icons are regenerated outside the repo; finished PNGs get dropped into `extension/icons/environments/default/` manually.
- `build/` — gitignored; output of the build scripts.
- `_trash/` — gitignored staging area for files pending review.

## URL rewrite contract

`buildSwitchURL(currentUrl, server)` in `shared/rewrite.js` builds `${protocol}://${host}${pathname}${search}${hash}`. The protocol is the one the server was configured with; when none was given it is `http://`, letting the server redirect to HTTPS as needed (local dev servers often have no valid cert). Preserve both halves of this when touching the navigation path; users rely on path/query/hash carrying across environments.
