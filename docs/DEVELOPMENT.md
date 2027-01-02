# PoE Mirror Trader — development & technical guide

This is the technical companion to the user-facing [README](../README.md). It covers building, architecture, data sources, implementation details, testing and releases. See also [ARCHITECTURE.md](ARCHITECTURE.md), [FEATURES.md](FEATURES.md) and [RELEASING.md](RELEASING.md).

## Development setup

Requirements: **Node.js 20.19+ or 22.12+** (developed on Node 24) and npm. Windows 10/11 is the primary desktop target; the web app and server are cross-platform.

```bash
npm install

# Web app (browser preview) + local API on http://127.0.0.1:5173
npm run dev

# Desktop app with overlay, global hotkeys and Client.txt tracking
npm run electron:dev

# Type-check + production build (renderer, Electron shell, standalone server,
# and on Windows the tiny foreground-window helper)
npm run build

# Serve the production build at http://127.0.0.1:4173
npm start

# Windows installer + portable exe in ./release
npm run package:win

# Unit tests (224 tests)
npm test

# Optional formatting check (Prettier)
npm run format:check

# Optional end-to-end browser smoke test (needs Edge or Chrome installed)
npm run smoke
```

> If your npm setup blocks Electron’s postinstall script, run `npx install-electron --no` once, or `npm approve-scripts electron` and reinstall. Everything else (web preview, server, tests) works without the Electron binary.

## Electron shell and foreground-game helper

The Electron main process lives in `electron/`:

- `main.ts` — app lifecycle, embedded server startup, IPC wiring, config.
- `windows.ts` — dashboard window, transparent overlay window and system tray.
- `hotkeys.ts` — input simulation (`Ctrl+Alt+C`, chat text) and global shortcut registration.
- `tradeAuth.ts` — isolated pathofexile.com login window and session handling.
- `gameWatcher.ts` — foreground Path of Exile window detection launcher.
- `preload.ts` — `contextBridge` API (no Node access in renderer).
- `clientLog.ts` — `Client.txt` tailer with rotation handling.

### Native foreground-window helper

Global hotkeys must only fire while Path of Exile (or the overlay) is focused. On Windows the app launches a tiny compiled helper:

- Source: `native/GameWatcher.cs`
- Build: `scripts/build-game-watcher.mjs` compiles it with the .NET Framework `csc.exe` that ships with Windows 10/11 into `build/bin/poe-mirror-trader-watcher.exe` (~7 KB). It runs automatically during `npm run build`, `npm run build:electron` and `npm run electron:dev`; `build/bin/` is gitignored.
- Packaging: `electron-builder.yml` copies the helper into `extraResources`.
- Behaviour: tied to the Electron PID, it calls `user32!GetForegroundWindow` / `GetWindowText` plus `EnumWindows` every ~350 ms and writes one JSON line per sample. It exits when the parent process does.
- Memory: ~15 MB working set / ~12 MB private, versus ~135 MB working set / ~123 MB private for the old PowerShell helper (saving ~110 MB private). Steady-state CPU is about 0.5% of one core.
- **Fallback:** if the helper binary is missing, fails to spawn or exits before reporting, `gameWatcher.ts` automatically starts the built-in PowerShell helper (same JSON protocol, 850 ms polling). This also covers non-Windows builds (which keep hotkeys registered).
- Both helpers report the foreground game window and visible game windows matching a `PathOfExile*` process plus a “Path of Exile” title (so browser tabs with similar titles are ignored); `gameWatcher.ts` applies the same `IS_GAME_TITLE` / `IS_OUR_TITLE` filtering. They also support one-shot `--focus` (native) / PowerShell focus to bring the running game to the foreground before chat commands.

### Other desktop details

- **Single instance:** a second launch shows/focuses the dashboard.
- **Dashboard & tray:** closing the dashboard hides it to the tray instead of destroying it; the overlay window keeps the process alive. The tray exposes **Open PoE Mirror Trader**, **Toggle overlay**, **Toggle trade overlay** and **Quit PoE Mirror Trader**. `before-quit` sets `quitting = true`, destroys the tray and allows the window to close.
- **Overlay window:** frameless, transparent, skip-taskbar, always-on-top (`screen-saver`), visible on all workspaces, positioned as a 620 px strip on the right side of the display under the cursor. The HUD itself is 570 px wide and supports 85-115% scale via CSS `zoom`, 60-100% opacity, collapse/expand and a pin-open state (lock icon). Pinning bypasses the hide-on-blur handler while leaving the HUD fully interactive.
- **Trade requests overlay window:** a second frameless, transparent, always-on-top window (`/?tradeOverlay=1`) for manual in-person requests. It is movable (drag header; `-webkit-app-region: drag`), locks dragging via the header lock button / `tradeOverlayLocked` setting (`BrowserWindow.setMovable(false)`), remembers its x/y position in `host-config.json`, and auto-sizes its height to the card content (392 px wide, max 680 px, `trade-overlay:resize`). It does not hide on blur and has its own `tradeOverlayOpacity` setting (`--trade-overlay-opacity`, 40-100%) independent of the price overlay. Chat actions temporarily hide the window so input can reach the game when it is running, then restore it with `showInactive()`. It is opened/toggled from Trade Tracker, the overlay Trades tab, the tray menu or the desktop bridge.
- **Config / profile migration:** host keys/macros/log settings and `tradeOverlayBounds` are mirrored to `userData/host-config.json`. On first launch after the Exile Trader → PoE Mirror Trader rename, `migrateLegacyUserData()` copies the old `exile-trader` profile folder into the new empty `userData` folder; custom `--user-data-dir` profiles (tests) are never migrated. Legacy `exileTrader.v1.*` localStorage keys are retained so saved data keeps working.
- **Shutdown:** clears global shortcuts, timers, `uiohook`, log watchers and closes the embedded HTTP server.

## How it works

```
 ┌──────────────────────────── Electron main ────────────────────────────┐
 │  embedded HTTP server (API + built renderer)      global hotkeys      │
 │  Overlay BrowserWindow (transparent, right strip)  uiohook key taps   │
 │  Client.txt tailer  ──► log:whisper ──► dashboard + overlay renderers │
 │  native game watcher ──► register shortcuts only while PoE is active  │
 └───────────────▲───────────────────────────────────────────┬───────────┘
                 │ IPC (contextBridge, no nodeIntegration)    │
 ┌───────────────┴───────────────────────────────────────────▼───────────┐
 │                         React renderer (Vue-free)                     │
 │  Price Check · Price History · Market · Exchange · Trade Tracker      │
 │  Stash · Campaign · Map Check · Toolbox · Settings · Overlay HUD      │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 │ /api/* (same origin)
 ┌───────────────────────────────▼───────────────────────────────────────┐
 │                    Local Node service (server/)                        │
 │  trade.ts  search / fetch / bulk exchange / stats   + rate headers     │
 │  tradeSession.ts  optional session, hideout tokens, Travel to Hideout  │
 │  live.ts   Live Watch: search every 15 s, dedupe, fetch only new       │
 │  ninja.ts  poe.ninja economy overviews (5 min cache, ETag-friendly)    │
 │  stash.ts  official PoE 1 character-window import (POESESSID only fwd) │
 │  MemoryCache · single-flight · stale fallback · friendly errors        │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 ▼
        www.pathofexile.com/api/trade*        poe.ninja/poe{1,2}/api/economy
```

- The **same local API** powers the Vite dev server, the Vite preview server and the embedded Electron server. There is no separate cloud backend.
- Renderer talks to `fetch('/api/...')`; in Electron the HUD and dashboard are two windows from the same local origin sharing localStorage.
- Full architecture notes: [ARCHITECTURE.md](ARCHITECTURE.md).

## Price-check history and storage

- `src/lib/history.ts` stores compact entries in localStorage under `exileTrader.v1.priceCheck.history`, capped at 300 entries (oldest unstarred trimmed first).
- Signature = `game + league + hash(rawText)`. Rapid searches for the same item within 2 minutes consolidate into the latest entry; later checks, explicit **Re-check**, or forced snapshots append new entries.
- Starring applies to every snapshot of that signature and carries into future checks. Dashboard and overlay stay in sync through a custom window event plus the cross-window `storage` event.
- Price Check computes/records history from `PriceCheckContext`; the overlay records from `OverlayView`. Sample buttons and history restores do not record entries; currency items are skipped.
- Settings live in `localStorage` under `exileTrader.v1.settings`; AppProvider listens for `storage` events so overlay opacity/scale/start-collapsed changes apply live in the open overlay window.
- Crafting cost math lives in `src/core/craftCost.ts` and uses the live `ExchangeOverview` in the primary currency; results display in the user's display currency.

## Pseudo DPS and defence thresholds (opt-in)

Price Check and the overlay affix editor append extra **PSEUDO** threshold rows derived from the item's clipboard properties:

| Item properties found | Opt-in threshold row | Trade filter used |
| --- | --- | --- |
| `Physical Damage` + `Attacks per Second` | **Physical DPS** = average physical damage × attacks per second | `pdps` |
| `Elemental Damage` (or Fire/Cold/Lightning Damage) + `Attacks per Second` | **Elemental DPS** = combined average elemental damage × attacks per second | `edps` |
| `Chaos Damage` or mixed Physical + Elemental + `Attacks per Second` | **Total DPS** = (physical + elemental + chaos average) × attacks per second; shown when chaos is present or physical/elemental are mixed | `dps` |
| `Armour` | **Armour** | `ar` |
| `Evasion Rating` | **Evasion Rating** | `ev` |
| `Energy Shield` | **Energy Shield** | `es` |
| `Runic Ward` (PoE 2 only) | **Runic Ward** | `ward` |
| `Spirit` (PoE 2 only) | **Spirit** | `spirit` |
| `Chance to Block` (shields, targes, bucklers, foci, etc.) | **Chance to Block** (intrinsic block) | `block` |

- Rows are grayed out and off by default in every profile (including Exact Match) and are never auto-enabled. While off, the min box previews the exact calculated value (e.g. `345.95` for Physical DPS, matching the `= 345.95` badge). Ticking puts that value into the min box and immediately re-runs the search, sending it as the official equipment/weapon/armour filter and updating the trade-site link. Unticking excludes it and searches again. Manual min/max edits use **Apply changes & search** / **Apply & search**; the 75–100% chips also search immediately.
- **DPS calculation:** uses the clipboard's already fully modified hit damage (`Physical Damage`, `Elemental Damage`, separate `Fire/Cold/Lightning Damage` lines, and `Chaos Damage` for Total DPS) × displayed `Attacks Per Second`. In Path of Exile 2, local `% increased Physical Damage` and flat `Adds X to Y Physical Damage` are applied to the weapon's base hit damage, and 20% weapon quality is a separate 20% more Physical multiplier (1% more per quality for martial weapons). All of that is already reflected in the shown `Physical Damage: 121-286` line, so multiplying it by `1.70` APS includes every factor exactly once. Local attack-speed modifiers are already in the shown APS. **Total DPS** combines physical, elemental and chaos hit damage; it is skipped for pure physical or pure elemental weapons where it would duplicate the only DPS row.

### Worked example — `Soul Skewer` Ritual Dagger

| Step | Physical | Notes |
| --- | --- | --- |
| Base Ritual Dagger | 20–53 | 1.70 APS base |
| Add local flat physical (`Adds 18 to 37`) | 38–90 | base + flat |
| Apply `165% increased Physical Damage` | 100.7–238.5 | × 2.65 (additive with itself, not global stats) |
| Apply 20% quality | 120.84–286.2 | × 1.20 more Physical → shown as **121–286** |
| Multiply by `Attacks per Second: 1.70` | avg `203.5 × 1.70` = **345.95 PDPS** | shown as `= 345.95`; ticking searches immediately with `345.95` |
| Lightning `Adds 3 to 80` | avg `41.5 × 1.70` = **70.55 EDPS** | no increased lightning or quality multiplier |
| Chaos `19–29` | not in PDPS/EDPS; avg `24 × 1.70` = **40.8** | Included in **Total DPS**: `345.95 + 70.55 + 40.8 = 457.3 DPS` |

- DPS keeps up to 2 decimals; Armour, Evasion, Energy Shield, Runic Ward, Spirit and Chance to Block are whole numbers. Each derived row displays its raw value as a gold `= value` badge and in the contributor line. The 75/80/85/90/100% tolerance chips scale these thresholds like other numeric filters (e.g. 25% block at 80% becomes 20; 345.95 PDPS at 85% becomes 294). Deflection and Stun Threshold are not official trade filters and are not derived.
- Query routing: PoE 2 sends `equipment_filters.filters.{dps,pdps,edps,ar,ev,es,ward,spirit,block}`; PoE 1 sends `weapon_filters.filters.{dps,pdps,edps}` and `armour_filters.filters.{ar,ev,es,block}`. They are not mixed into `stats`.

## Craft of Exile export

The **Craft of Exile** button in the Price Check item panel footer and in the overlay action row copies the item's **advanced** text (tiers, affix names, roll ranges) and opens `https://beta.craftofexile.com/?game=poe2` for PoE 2 (`https://www.craftofexile.com/?game=poe1` for PoE 1). `Ctrl + D` and `Ctrl + Q` copy the hovered item using the game's **Ctrl + Alt + C** advanced-description shortcut; plain Ctrl+C copies get a warning because they lack tier/roll metadata.

## Direct Travel to Hideout (optional sign-in)

In the desktop app, **Settings → Path of Exile account → Sign in** opens `https://www.pathofexile.com/login` in its own window with the isolated persistent partition `persist:poe-trade`. On close, the main process reads `POESESSID`, confirms it with `/api/profile`, then hands it to `server/tradeSession.ts`; the cookie never enters the renderer. Authenticated `/fetch` requests attach the cookie and use a session-generation cache key; `rememberHideoutTokens()` stores Instant Buyout `hideout_token`s in main-process memory (capped at 2000, cleared on session change/sign-out). `travelToHideout()` sends one non-retried `POST /api/trade{,2}/whisper` and `interpretTravelResponse()` maps success / in-demand `continue` / error codes. Sign out clears cookies and tokens.

## Overlay affix ranges

- **Within 75% / 80% / 85% / 90% / 100%** sets every affix minimum to that percentage of the item's roll and re-runs immediately; `100%` is exact. Discrete affixes (`+1 to Level of all Skill Gems`) never shrink.
- **Min / Max** boxes can be edited; blank means no bound; right-click clears. Tick boxes include/exclude affixes. **Apply & search** runs edited ranges; **Watch** is disabled while ranges are dirty.
- Each affix has a chevron that expands a flyout with parsed metadata: type (Explicit, Implicit, Enchanted, Crafted, Fractured, Rune / Augment, etc.), tier, affix name, roll + roll range, pseudo contributor sums and derived formulas.
- The overlay header has collapse/expand and pin-open (lock icon) buttons; Settings → General → Overlay and Client.txt log has opacity (60–100%), scale (85–115%) and **Start overlay collapsed**. Pinning keeps the overlay visible when clicking away while leaving it interactive; click again (or hide the overlay) to unpin.
- Listings support `↑`/`↓` selection and `Enter` for the primary action (Whisper / Travel / Seller).

## Game & install detection — PoE 1 / PoE 2, standalone or Steam

| What is detected | How it works |
| --- | --- |
| **Which game an item belongs to** | Foreground game window (`Path of Exile` vs `Path of Exile 2`) passed with the hotkey event, plus clipboard format markers: `Requires: Level …` vs `Requirements:`/`Level:`/`Str:` lines, game-only item classes, PoE 1 R/G/B/W vs PoE 2 S sockets and `Map Tier` vs `Waystone Tier`. Current PoE 1 copies also include `Item Class:`; the workspace switches game/league automatically. |
| **Overlay and hotkeys (`Shift + Space`, `Ctrl + D`, `Ctrl + Q`, `F5`, macros)** | Foreground `PathOfExile*` game window with title `Path of Exile` or `Path of Exile 2` via the native helper (PowerShell fallback). Hotkeys only register while the game is foreground (or overlay open). Chat buttons from the dashboard/overlays can focus the running game before sending, falling back to clipboard copy. |
| **Automatic whisper capture (`Client.txt`)** | Every existing `logs\Client.txt` for both games/install sources is tailed: standalone defaults (`Program Files (x86)\Grinding Gear Games\...`, `Program Files`, local programs, drive roots) and Steam libraries (`steamapps\libraryfolders.vdf`). |
| **Later-launched clients / second install source** | Logs are re-scanned about every 4.5 seconds; new logs are read from the end, so old history is not imported. |

On the reference PC, detection finds four logs and watches all of them simultaneously:

- `C:\Program Files (x86)\Grinding Gear Games\Path of Exile 2\logs\Client.txt` (standalone PoE 2)
- `E:\SteamLibrary\steamapps\common\Path of Exile 2\logs\Client.txt` (Steam PoE 2)
- `C:\Program Files (x86)\Grinding Gear Games\Path of Exile\logs\Client.txt` (standalone PoE 1)
- `D:\SteamLibrary\steamapps\common\Path of Exile\logs\Client.txt` (Steam PoE 1)

Notes and limits:

- `Client.txt` is only required for automatic whisper capture in Trade Tracker; Price Check, overlay, hotkeys, Market, Exchange, Campaign and Map Check do not depend on it.
- A custom standalone path can be set in **Settings → General → Overlay and Client.txt log**; a custom path replaces auto-detection.
- PC realms only (no console realms); GeForce Now and cloud clients do not forward clipboard/log access.
- Display mode must be *Windowed Fullscreen* or *Windowed* for the overlay to draw over the game. If the game runs as administrator, run PoE Mirror Trader as administrator too.

## Data sources

- **Official Path of Exile trade API** – leagues, stat and item tables, search, fetch, bulk exchange (`/api/trade` for PoE 1, `/api/trade2` for PoE 2).
- **poe.ninja documented economy API** – exchange overviews with 7-day sparklines and stash-based item/unique overviews (`/poe1/api/economy/...`, `/poe2/api/economy/...`). Cached five minutes.
- **Clipboard** – copied item text from the game.
- **`Client.txt`** – appended whisper lines only, read locally, never uploaded.

## Price estimates

An estimate is computed live from listings returned by your search:

1. Convert each listing price to the league's primary reference currency (`chaos` in PoE 1, `divine` in PoE 2) using live poe.ninja exchange rates.
2. Sort ascending; drop the cheapest 10% and most expensive 5% once there are enough listings to remove troll/placeholder prices.
3. Report the median as the estimate, the 20th–80th percentile as the typical range, and a confidence score from sample size and price spread.
4. For each matched modifier compare the median price with vs. without it; factors appear as “what moves the price” with sample counts.

Currency items skip trade search and use the live Currency Exchange rate × stack size. Estimates are guidance, not guarantees.

### Readable currency denominations

Estimates/listings start from your **Display currency**. Below 1 unit they step down automatically:

| Game | Ladder | Examples (PoE 2 display = divine) |
| --- | --- | --- |
| **PoE 2** | `divine → chaos → exalted → regal → transmute` | `0.054 div` → **1.07 chaos** · `0.014 div` → **4.9 exalted** · `0.0028 div` → **1.12 regal** · sub-regal → **whole Orbs of Transmutation** |
| **PoE 1** | `chaos → exalted → alch` (or `divine → chaos → …` when divine is selected) | `0.5 chaos` → **2.78 alch** · `300 chaos` with divine selected → **1.5 div** |

Listing cards use the same ladder; primary reference value stays visible underneath.

## Project layout

```
src/
  core/          pure logic shared by UI and server: parser, stat matching, pricing, map rules, whispers, hotkeys, crafting cost, campaign data
  state/         React contexts: app settings/leagues/rates, toast, trade auth, persistent price-check session
  components/    layout, listing cards, tooltips, sparkline, toasts, hotkey recorder, crafting calculator, feedback
  components/overlay/  overlay HUD pieces: affix ranges, tools, alerts pane, trades pane, backdrop
  views/         Price Check, Market, Exchange, Tracker, Stash, Campaign, Map Check, Toolbox, Settings, Overlay
  views/price-check/   Price Check panels: item, profile bar, estimate, filters, results, price history
  lib/           API client, clipboard, history, local storage helpers, tracker & stash stores, desktop bridge types
  styles/        hand-written CSS design system (no Tailwind runtime)
server/
  http.ts        Node https client (browser-like headers, retries, timeouts) + GGG rate-limit header parser
  trade.ts       trade API calls + normalization of fetch/bulk responses
  tradeSession.ts  optional pathofexile.com session, hideout tokens, login verification, Travel to Hideout
  ninja.ts       poe.ninja economy normalization
  live.ts        Live Watch polling manager + SSE bridge
  stash.ts       PoE 1 stash import
  api.ts         /api/* router
  standalone.ts  static + API HTTP server used by Electron and `npm start`
electron/
  main.ts        app lifecycle, embedded server startup, IPC wiring, config
  windows.ts     dashboard window, transparent overlay window and system tray
  hotkeys.ts     input simulation (Ctrl+Alt+C, chat text) and global shortcut registration
  tradeAuth.ts   isolated pathofexile.com login window and session handling
  gameWatcher.ts foreground Path of Exile window detection launcher (native helper, PowerShell fallback)
  preload.ts     contextBridge API (no Node access in renderer)
  clientLog.ts   Client.txt tailer with rotation handling
native/
  GameWatcher.cs tiny Windows foreground-window helper (~7 KB exe, ~15 MB working set)
tests/           Vitest suites for parser, stat matching, pricing, query building, map rules, whispers, hotkey validation, history, crafting cost
scripts/         esbuild scripts, native helper build, dev Electron launcher, icon generator, mocked browser & Electron E2E suites
```

## Testing & CI

```bash
npm test          # 224 unit tests, no network required
npm run typecheck
npm run format:check

npm run build            # required first: E2E suites run the built app
npm run test:e2e         # mocked browser UI (182 assertions)
npm run test:e2e:electron # desktop shell (32 assertions)
npm run test:e2e:all     # both suites
npm run ci               # format check + typecheck + 224 unit tests + build + mocked browser E2E
```

- `scripts/e2e-mocked.mjs` mocks every `/api/*` trade/economy response via Playwright routes; deterministic and offline-safe. Uses Edge/Chrome locally or Playwright Chromium (`PLAYWRIGHT_CHANNEL` overrides).
- `scripts/e2e-electron.mjs` launches the built Electron app with a temporary profile and checks desktop-only account/login-window, hotkeys and pin-open behaviour.
- GitHub Actions `.github/workflows/ci.yml` runs format/typecheck/tests/build/mocked E2E on Ubuntu plus Electron E2E on Windows for PRs to `master`, pushes to `master` and manual runs.
- `.github/workflows/release.yml` validates a `v*` tag with the same CI, verifies it matches `package.json`, packages Windows artifacts and publishes/updates the GitHub Release. See [RELEASING.md](RELEASING.md).

## Status & roadmap

Version **1.0.0** is the first stable release. It includes PoE 1 & PoE 2 price checking, **Price history**, the **Listed** age filter (default 12h; 1h / 3h / 12h / 1d / 3d / 7d / Any), Settings **Hotkeys & shortcuts** with editable bindings/validation, overlay **opacity/scale/collapse and pin-open**, compact **General / Data & about** settings tabs, **affix metadata flyouts**, **crafting cost calculator**, derived **DPS / defence / Spirit / Runic Ward** thresholds, local `(Local)` trade-stat matching, keyboard listing navigation, automatic challenge-league selection, currency-family exchange routing (Essences, Runes, Fragments, Omens, Soul Cores, Uncut Gems) with Wombgifts priced from trade listings, the native foreground-window helper with PowerShell fallback, and the separate movable **trade requests overlay** (incoming/outgoing in-person actions, dot mode, custom message templates, saved position, position lock, independent opacity, scrolling queue, post-sale thank-you flow and toast area below the card).

Honest scope notes:

- **Instant estimates are live-listing based**, not a trained sale-history model.
- **No OCR / image recognition.** Well of Souls, Expedition Logbooks and Ritual Favours scanning are not included.
- **Service Board** is not included.
- **Live Watch uses 15-second polling** rather than the private trade-site WebSocket.
- **PoE 2 has no public stash API**, so Stash Tracker relies on Price Check / manual entries / sample stash.
- **Localization:** the app UI stays English, while incoming/outgoing trade whispers and item copies are parsed in all supported PoE client languages (English, German, French, Spanish, Portuguese, Russian, Thai, Traditional/Simplified Chinese, Korean or Japanese). Localized copies are normalized by `server/localization.ts` (`/api/localize-item`): item classes, rarity, names, requirements, properties, metadata and stat lines are translated to English before `parseItem`; Korean stat templates are bundled, while other languages pair localized and English GGG trade stat catalogs by ID (cached 24h). Bundled localization data is regenerated with `node scripts/build-localization-data.mjs` from MIT-licensed pob-redux locale packs and Exiled Exchange 2 client strings (see `NOTICE`).
- **Automatic trade status:** `Client.txt` area join/leave events and partner replies flow through `log:game-event`/`log:whisper` to advance active Trade Tracker offers (`New whisper -> Invited -> Trading`) and record in-area/left-area/replied timestamps without removing manual pipeline buttons.
- **Item comparison:** Price Check and the overlay share a pinned-item comparison snapshot (`overlay.comparePin`) with price estimate, derived DPS/defence metrics and shared affixes (`src/core/compare.ts`).
- **Windows builds are currently unsigned**; Windows SmartScreen may warn on first launch.
- Planned: saved-search folders, per-item notes/history, PoE 1 beast/heist helpers, optional private-league account features, OCR/screenshot scanners, Map Check localization.
