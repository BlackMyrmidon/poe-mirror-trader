# Exile Trader

**A fast, ad-free Path of Exile 1 & 2 trade companion and in-game overlay.**

Exile Trader is a local-first desktop companion for Path of Exile 1 and Path of Exile 2. It brings clipboard price checking, a live market and currency exchange, trade tracking, stash tracking, campaign guides and a compact in-game overlay together in one fast app — with no ads, popups or forced auto-updaters.

> Unofficial fan project. Not affiliated with or endorsed by Grinding Gear Games.

![Price Check](docs/screenshots/price-check.png)

---

## Highlights

| Area | What you get |
| --- | --- |
| **Price Check** | Paste any PoE 1 or PoE 2 item (or press `Ctrl + D` in the overlay). Automatic game detection, item parser with advanced-description support, Magic base-type resolution (including PoE 2 `Coin` items such as `Prospero's Coin`), pseudo filters, roll ranges, four pricing profiles and live listing estimates. Search **In Person**, **Instant Buyout**, **Both**, or **Any** sellers; in-person listings use **Whisper**, instant-buyout listings use a **Seller** button that opens that seller on the official trade site for **Travel to Hideout**. |
| **Instant estimate** | Median of live listings with outlier trimming, a typical low–high range, confidence rating, and a **“what moves the price”** breakdown observed across the fetched listings. |
| **Profiles** | `Quick Price`, `Exact Match`, `Broad`, and `Crafting Base` (PoE 1 non-unique bases; PoE 2 keeps current rarity). |
| **Market** | Name, base type, category, rarity, item level, quality and price filters. Saved searches per league and **Live Watch** that re-checks every 15 seconds and alerts on new listings. |
| **Currency Exchange** | Live exchange overview for both games, 7-day trends and sparklines, a currency converter, market pulse (gainers/losers), unique & item price tables, and **official bulk exchange offers** you can whisper directly. |
| **Trade Tracker** | Buyer whispers become a pipeline (`New → Invited → Trading → Completed/Declined`). One-click invite, hideout, trade and thank macros; optional cost basis; sales ledger with revenue, cost, profit and margin. On desktop, `Client.txt` is tailed automatically. |
| **Stash Tracker** | Track holdings and value them in league currency. PoE 1 can import a stash tab through the official API (account name + `POESESSID`). PoE 2 supports “Add to stash” from Price Check, manual entries and a sample stash. |
| **Campaign Guide** | Checkable routes and permanent-reward checklists for the PoE 1 ten-act campaign and the PoE 2 six-act full-release campaign. Progress is saved per game. |
| **Map & Waystone Check** | Locally evaluated danger/reward rules for PoE 1 maps and PoE 2 waystones, three profiles, custom regex rules, and a one-click stash search regex. |
| **Toolbox** | Editable chat macros with desktop hotkeys, stash regex presets, custom stash searches, a persistent notepad and a stopwatch. |
| **Overlay HUD** | Compact frameless overlay with **Price / Alerts / Trades / Tools** tabs. The Price tab includes an **Affix ranges** editor: every matched affix is listed with tick boxes and editable min/max boxes, plus one-click **Within 75% / 80% / 85% / 90% / 100%** buttons that re-run the similar-item search at that fraction of your rolls. A **Sellers** selector switches between In Person, Instant Buyout, Both and Any. The HUD has a visible **Open on trade site** link for the current search, and `Ctrl + Q` opens a lookup chooser with the PoE Wiki item-type page, PoE2DB/PoEDB item page and class modifiers page (`#ModifiersCalc`). Global hotkeys are only registered while a Path of Exile window is in the foreground, so they do not hijack your browser or other apps. |
| **No noise** | No ads, no telemetry, no “rate us” popups, no unsolicited auto-updates. Everything except live market data works from local storage. |

More detail, including what is intentionally out of scope, is in [docs/FEATURES.md](docs/FEATURES.md).

---

## Screenshots

| Exchange & bulk offers | Overlay preview |
| --- | --- |
| ![Exchange](docs/screenshots/exchange.png) | ![Overlay](docs/screenshots/overlay.png) |

| Trade Tracker | Map & Waystone Check |
| --- | --- |
| ![Trade Tracker](docs/screenshots/tracker.png) | ![Map Check](docs/screenshots/map-check.png) |

Path of Exile 1 uses the same workspace with its own league, rates and saved state:

![PoE 1 Price Check](docs/screenshots/price-check-poe1.png)

---

## Quick start

Requirements: **Node.js 20.19+ or 22.12+** (developed on Node 24) and npm. Windows 10/11 is the primary desktop target; the web app and server are cross-platform.

```bash
npm install

# Web app (browser preview) + local API on http://127.0.0.1:5173
npm run dev

# Desktop app with overlay, global hotkeys and Client.txt tracking
npm run electron:dev

# Type-check + production build (renderer, Electron shell, standalone server)
npm run build

# Serve the production build at http://127.0.0.1:4173
npm start

# Windows installer + portable exe in ./release
npm run package:win

# Unit tests (87 tests)
npm test

# Optional end-to-end browser smoke test (needs Edge or Chrome installed)
npm run smoke
```

> If your npm setup blocks Electron’s postinstall script, run `npx install-electron --no` once, or `npm approve-scripts electron` and reinstall. Everything else (web preview, server, tests) works without the Electron binary.

### Keyboard shortcuts (desktop)

| Shortcut | Action |
| --- | --- |
| `Shift + Space` | Show / hide the overlay HUD |
| `Ctrl + D` | Copy the item under the cursor and open it in the overlay |
| `Ctrl + Q` | Look up the hovered item type: PoE Wiki page, PoE2DB/PoEDB page and class modifiers page (e.g. `poe2db.tw/us/Daggers#ModifiersCalc`) |
| `F5` | Teleport to your hideout (sends `/hideout` in game chat) |
| `Esc` | Hide the overlay / close the preview |
| `F9` and other macros | Default chat macros (`/exit`, `/invite @last`, …) — editable in Toolbox |
| `Ctrl + Shift + 1…` | Example macro hotkeys; assign any in Toolbox |

Hotkeys are registered **only while a Path of Exile window is the foreground window** (real foreground-window detection on Windows), or while the overlay itself is open. You can change the overlay, price-check, lookup and hideout keys in Settings.

### Ctrl + Q lookups (Wiki / PoE2DB / PoEDB)

Hover any item in-game and press `Ctrl + Q`. Exile Trader copies the item (without starting a price check) and shows a compact chooser with keyboard shortcuts `1`–`3`:

1. **Wiki page for the item type** — e.g. `https://www.poe2wiki.net/wiki/Ornate_Knife` for PoE 2, or `https://www.poewiki.net/wiki/Sapphire_Ring` for PoE 1.
2. **Item page on PoE2DB / PoEDB** — e.g. `https://poe2db.tw/us/Ornate_Knife` (PoE 2) or `https://poedb.tw/us/Sapphire_Ring` (PoE 1).
3. **Class modifiers page** when the item class is known — e.g. `https://poe2db.tw/us/Daggers#ModifiersCalc` for daggers, or `https://poe2db.tw/us/Rings#ModifiersCalc` for rings. Pages without a modifier calculator (armour, jewels, flasks) are linked without the anchor; currency and gems get the wiki + item page only.

While the overlay HUD is already open, press `Ctrl + Q` (or click **Lookup** next to the item name) to look up the item currently on screen. The same links also appear in Price Check under the item tooltip. Click an option or press its number to open your browser; `Esc` closes the chooser.

### Opening the search on the official trade site

After any price check, Exile Trader builds the exact trade-site URL for the league and query:

- Price Check results header: **Open on PoE 1 / PoE 2 trade site** and **Copy link**.
- Overlay HUD: **Open on trade site** and **Copy link** below the listings.
- PoE 1 links open `https://www.pathofexile.com/trade/search/<league>/<queryId>`; PoE 2 links open `https://www.pathofexile.com/trade2/search/poe2/<league>/<queryId>`. The link always reflects the last executed search (including your edited affix ranges).

> **Display mode:** use *Windowed Fullscreen* (borderless) or *Windowed* in Path of Exile so the overlay can draw above the game. Exclusive fullscreen bypasses desktop compositing and will hide any external overlay. If the game runs as administrator, start Exile Trader as administrator too so it can read the clipboard and simulate hotkeys.

> **Taskbar & tray:** the dashboard shows in the Windows taskbar while open. Closing it hides Exile Trader to the **system tray** (notification-area icon) instead of leaving a headless process. Click the tray icon or launch Exile Trader again to reopen the dashboard; right-click the tray icon for **Open Exile Trader**, **Toggle overlay** and **Quit Exile Trader**.

### Seller modes: In Person, Instant Buyout, Both, Any

Every price check and the overlay HUD can search the seller statuses exposed by the official trade site:

| Mode | Trade API status | Listing button | How you get the item |
| --- | --- | --- | --- |
| **In Person** | `online` | **Whisper** | Message the online seller and trade in their hideout |
| **Instant** | `securable` | **Seller** | Instant Buyout — opens that seller's listings on the official trade site; use the site's **Travel to Hideout** there (requires being signed in on pathofexile.com) |
| **Both** (default) | `available` | Whisper or Seller per listing | Instant Buyout and In Person listings together |
| **Any** | `any` | Whisper or Seller per listing | Includes offline sellers and older trade notes |

- Instant Buyout listings are marked with an **instant · gold-fee** badge and a gold status dot; the card button is **Seller** instead of Whisper.
- The **Seller** button opens a seller-filtered search on the official trade site (`?q=` stateless query for that account), where the site's own **Travel to Hideout** action is available. Exile Trader does not store trade-site sessions or press Travel to Hideout for you.
- In Price Check the selector is in the bar above the results next to the pricing profiles; in the overlay HUD it is the **Sellers** dropdown next to **Check clipboard / Paste text / Sample**. Changing it re-runs the current search immediately. The default is **Both** so instant buyouts are included out of the box.

### Customizing the similar-item search from the Ctrl + D overlay

When an item opens in the overlay, the **Affix ranges** panel lists **all** modifiers that matched the official trade stats at once (enabled affixes first, with pseudo sums and tiers tagged) — the HUD expands to fit a six-affix item plus implicits and pseudo sums, so there is no inner list scrollbar:

- **Within 75% / 80% / 85% / 90% / 100%** sets every affix minimum to that percentage of your item’s roll and re-runs the search immediately. `100%` means exact rolled values. Discrete affixes such as `+1 to Level of all Skill Gems` are never reduced.
- **Min / Max boxes** are editable for each affix. Leave a box blank for no bound (for example, only a minimum, only a maximum, or neither). Right-click a box to clear it.
- **Tick boxes** include or exclude individual affixes (pseudo filters and individual modifiers) without retyping anything.
- **Apply & search** runs the query with your edited ranges and clears the “edited” state. Clicking a percentage chip afterwards overwrites the ranges with that tolerance.
- **Watch** uses the latest applied affix ranges. While ranges are edited but not applied, Watch is disabled so it cannot watch a stale query.
- The estimate, range, modifier-impact bars and top listings all refresh from the new search. Nothing is saved back to the item; the next `Ctrl + D` starts from the item’s rolls again.

---

## How it works

```
 ┌──────────────────────────── Electron main ────────────────────────────┐
 │  embedded HTTP server (API + built renderer)      global hotkeys      │
 │  Overlay BrowserWindow (transparent, right strip)  uiohook key taps   │
 │  Client.txt tailer  ──► log:whisper ──► dashboard + overlay renderers │
 │  foreground game helper ──► register shortcuts only while PoE is active│
 └───────────────▲───────────────────────────────────────────┬───────────┘
                 │ IPC (contextBridge, no nodeIntegration)    │
 ┌───────────────┴───────────────────────────────────────────▼───────────┐
 │                         React renderer (Vue-free)                     │
 │  Price Check · Market · Exchange · Trade Tracker · Stash · Campaign   │
 │  Map Check · Toolbox · Settings · Overlay HUD                          │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 │ /api/* (same origin)
 ┌───────────────────────────────▼───────────────────────────────────────┐
 │                    Local Node service (server/)                        │
 │  trade.ts  search / fetch / bulk exchange / stats   + rate headers     │
 │  live.ts   Live Watch: search every 15 s, dedupe, fetch only new       │
 │  ninja.ts  poe.ninja economy overviews (5 min cache, ETag-friendly)    │
 │  stash.ts  official PoE 1 character-window import (POESESSID only fwd) │
 │  MemoryCache · single-flight · stale fallback · friendly errors        │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 ▼
        www.pathofexile.com/api/trade*        poe.ninja/poe{1,2}/api/economy
```

- The **same local API** powers the Vite dev server, the Vite preview server and the embedded Electron server. There is no separate cloud backend to deploy or trust.
- The renderer talks to `fetch('/api/...')`; in Electron the HUD and dashboard are simply two windows from the same local origin and share localStorage (settings, tracker, stash, saved searches).
- Full architecture notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Game & install detection — PoE 1 / PoE 2, standalone or Steam

Yes: both games are supported whether they were installed from the Grinding Gear Games standalone installer or through Steam.

| What is detected | How it works |
| --- | --- |
| **Which game an item belongs to** | Clipboard text: PoE 2 copies begin with `Item Class:`; PoE 1 copies start with `Rarity:`. The workspace switches game/league automatically. |
| **Overlay and hotkeys (`Shift + Space`, `Ctrl + D`, `Ctrl + Q`, `F5`, macros)** | Foreground window title: `Path of Exile` or `Path of Exile 2`. Steam and standalone launches use the same window titles, so both work. Hotkeys are only registered while the game is foreground. |
| **Automatic whisper capture (`Client.txt`)** | Every existing `logs\Client.txt` for **both games and both install sources** is tailed at once — standalone defaults (`Program Files (x86)\Grinding Gear Games\...`, `Program Files`, local programs folder, drive roots) and Steam libraries. Custom Steam library folders are discovered by reading `steamapps\libraryfolders.vdf` from the default Steam install. |
| **Later-launched clients / second install source** | Logs are re-scanned about every 4.5 seconds, so starting the Steam client when the standalone log already exists (or vice versa) adds the new log without restarting Exile Trader. New logs are read from the end, so old history is not imported. |

On this PC, detection finds four logs and watches all of them simultaneously:

- `C:\Program Files (x86)\Grinding Gear Games\Path of Exile 2\logs\Client.txt` (standalone PoE 2)
- `E:\SteamLibrary\steamapps\common\Path of Exile 2\logs\Client.txt` (Steam PoE 2)
- `C:\Program Files (x86)\Grinding Gear Games\Path of Exile\logs\Client.txt` (standalone PoE 1)
- `D:\SteamLibrary\steamapps\common\Path of Exile\logs\Client.txt` (Steam PoE 1)

**Notes and limits**

- `Client.txt` is only required for automatic whisper capture in Trade Tracker. Price checks, the overlay, hotkeys, Market, Exchange, Campaign and Map Check do not depend on it.
- A custom standalone install path that is not under a scanned folder can be set manually in **Settings → Client.txt path**. Setting a custom path replaces auto-detection with that single file.
- PC realms only (no console realms). GeForce Now and other cloud clients do not forward clipboard/log access.
- Display mode must be *Windowed Fullscreen* or *Windowed* for the overlay to draw over the game. If the game runs as administrator, run Exile Trader as administrator too.
- Settings shows exactly which log files are currently being watched.

### Data sources

- **Official Path of Exile trade API** – leagues, stat and item tables, search, fetch, bulk exchange (`/api/trade` for PoE 1, `/api/trade2` for PoE 2).
- **poe.ninja documented economy API** – exchange overviews with 7-day sparklines, and stash-based item/unique overviews (`/poe1/api/economy/...`, `/poe2/api/economy/...`). Responses are cached five minutes; poe.ninja itself refreshing every 15–60 minutes.
- **Clipboard** – copied item text from the game.
- **`Client.txt`** – appended whisper lines only, read locally, never uploaded.

### Price estimates

Exile Trader does not pretend to have a proprietary ML model. An estimate is computed live from the listings your search returns:

1. Convert each listing price to the league’s primary reference currency (`chaos` in PoE 1, `divine` in PoE 2) using live exchange rates from poe.ninja.
2. Sort ascending, drop the cheapest 10% and most expensive 5% (once there are enough listings) to remove troll and placeholder prices.
3. Report the median as the estimate, the 20th–80th percentile as the typical range, and a confidence score based on sample size and price spread.
4. For each matched modifier, compare the median price of listings **with** the modifier against those **without** it. The resulting factors are shown as “what moves the price”, with sample counts.

Currency items skip the trade search entirely and use the live Currency Exchange rate, multiplied by stack size. Estimates are guidance, not guaranteed sale prices — always compare listings before trading.

### Readable currency denominations

Item estimates and listing prices start from your selected **Display currency** in Settings. If an amount is below 1 of that currency, it steps down automatically instead of showing a long fractional decimal:

| Game | Ladder (starts at your display currency) | Examples (display set to `divine` for PoE 2) |
| --- | --- | --- |
| **PoE 2** | `divine → chaos → exalted → regal` | `0.054 div` → **1.07 chaos** · `0.014 div` → **4.9 exalted** · `0.0028 div` → **1.12 regal** |
| **PoE 1** | `chaos → exalted → alch` (or `divine → chaos → …` when divine is selected) | `0.5 chaos` → **2.78 alch** · `300 chaos` with divine selected → **1.5 div** |

Amounts that are at least 1 of the selected currency stay in that currency (for example `2.5 div`). Listing cards use the same ladder, and the primary reference value is still shown underneath (for example `≈ 0.014 div`). The typical low–high range uses the same currency as the main estimate so the bounds are directly comparable.

---

## Project layout

```
src/
  core/          pure logic shared by UI and server: parser, stat matching, pricing, map rules, whispers, campaign data
  state/         React contexts: app settings/leagues/rates, persistent price-check session
  components/    layout, listing cards, tooltips, sparkline, toasts, feedback
  views/         Price Check, Market, Exchange, Tracker, Stash, Campaign, Map Check, Toolbox, Settings, Overlay
  lib/           API client, clipboard, local storage helpers, tracker & stash stores, desktop bridge types
  styles/        hand-written CSS design system (no Tailwind runtime)
server/
  http.ts        Node https client (browser-like headers, retries, timeouts) + GGG rate-limit header parser
  trade.ts       trade API calls + normalization of fetch/bulk responses
  ninja.ts       poe.ninja economy normalization
  live.ts        Live Watch polling manager + SSE bridge
  stash.ts       PoE 1 stash import
  api.ts         /api/* router
  standalone.ts  static + API HTTP server used by Electron and `npm start`
electron/
  main.ts        windows, embedded server, overlay lifecycle, hotkeys, IPC, game-window detection
  preload.ts     contextBridge API (no Node access in renderer)
  clientLog.ts   Client.txt tailer with rotation handling
tests/           Vitest suites for parser, stat matching, pricing, query building, map rules, whispers
scripts/         esbuild scripts, dev Electron launcher, icon generator
```

For a deeper dive see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Privacy & safety

- **No ads, no telemetry, no analytics, no remote logging.** There is no Exile Trader server; your data stays on the machine running the app.
- **GGG third-party policy friendly:** one key press produces at most one clipboard read or one chat line. Exile Trader never reads game memory, injects into the game process, automates gameplay or chains commands into one hotkey.
- **Clipboard & `Client.txt` only.** `Ctrl + D` and `Ctrl + Q` simulate a single `Ctrl + C` on the hovered item, read the clipboard, then open the overlay. `F5` enters the single chat command `/hideout` (one key press, one chat line) only while the game is focused.
- **`POESESSID`** (optional, PoE 1 stash import only) is typed by you, held in component state, forwarded only to `www.pathofexile.com` through the local backend for that request, and never written to disk, cache or logs.
- **Renderer isolation:** Electron runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; only the explicit bridge in `electron/preload.ts` is exposed.
- **Local data reset:** Settings → *Reset local data* clears settings, saved searches, tracker, stash, notes and campaign progress.

If the trade site shows a bot-check page, open <https://www.pathofexile.com/trade> in your normal browser, complete the check, then retry in Exile Trader. Trade API rate limits are surfaced in the UI; Live Watch is capped (three sessions in Market, two in the overlay) and stops automatically when nobody is watching.

---

## Testing

```bash
npm test          # 87 unit tests, no network required
npm run typecheck
```

The suites cover item parsing (both games, advanced descriptions, corrupt/flags, bundle/map properties), Magic base-type resolution (including `Prospero's Coin` and appended affix names), adaptive price denominations (divine/chaos/exalted/regal ladders), seller status modes and Instant Buyout normalization, seller-page trade URLs, stat canonicalization and matching, pseudo-filter construction, profile behavior, tolerance ranges for similar-item searches (75–100%), lookup URL generation (Wiki / PoE2DB / PoEDB / `#ModifiersCalc`) and trade-site links, listing statistics and outlier trimming, modifier impact, currency conversion, trade query building, map/waystone rules, whisper parsing/templates, Steam `libraryfolders.vdf` parsing, trade API fetch/bulk normalization and GGG rate-limit header parsing.

An optional end-to-end browser smoke test is included: `npm run smoke` (Playwright + installed Edge/Chrome). It starts its own Vite server, exercises every view and prints page/console errors; it needs network access for live market steps.

---

## Status & roadmap

Version **0.3.3** implements the full main workflow, including In Person / Instant Buyout seller modes with seller-page links for instant listings, editable overlay affix ranges with quick 75/80/85/90/100% similar-item searches, Magic item base-type resolution, adaptive currency denominations for estimates and listings, a system tray icon with close-to-tray dashboard behaviour, simultaneous standalone + Steam `Client.txt` detection for both games, `Ctrl + Q` Wiki / PoE2DB lookup links, a built-in `F5` hideout teleport and visible trade-site links. Honest notes on scope:

- **Instant estimates are live-listing based**, not a trained sale-history model. There is no public sale-history API for rare items, so Exile Trader shows the evidence (listings, range, modifier factors) instead of hiding it behind a single opaque number.
- **No OCR / image recognition.** PoE 2 Well of Souls, Expedition Logbooks and Ritual Favours scanning are not included; they need reliable screenshot capture and per-patch image models.
- **Service Board** is not included; it requires a moderated backend and provider reputation data.
- **Live Watch uses polling every 15 seconds** rather than the private trade-site WebSocket. It is deliberately rate-limit friendly and works without cookies.
- **PoE 2 has no public stash API**, so Stash Tracker for PoE 2 relies on Price Check / manual entries rather than automatic tab imports.
- **Localization** is English-only in 0.3.3.
- Planned: multi-language item parser (the parser is string-based and ready for translations), saved-search folders, per-item notes/history, PoE 1 beast/heist helpers, optional account login for private leagues, and a signed release pipeline.

---

## Credits & license

MIT licensed — see [LICENSE](LICENSE). Third-party attributions are in [NOTICE](NOTICE).

Built with and grateful for:

- [libuiohook](https://github.com/kwhat/libuiohook) / `uiohook-napi` for key simulation.
- [poe.ninja](https://poe.ninja/) for documented economy endpoints.
- Grinding Gear Games for the official trade API and the Path of Exile games.
- The Path of Exile community for trade API knowledge and item-text documentation.

Exile Trader is an independent implementation. It is not affiliated with, endorsed by, or associated with Grinding Gear Games.
