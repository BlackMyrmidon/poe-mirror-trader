# PoE Mirror Trader

**A fast, ad-free Path of Exile 1 & 2 trade companion and in-game overlay.**

PoE Mirror Trader is a local-first desktop companion for Path of Exile 1 and Path of Exile 2. It brings clipboard price checking, a live market and currency exchange, trade tracking, stash tracking, campaign guides and a compact in-game overlay together in one fast app — with no ads, popups or forced auto-updaters.

> Unofficial fan project. Not affiliated with or endorsed by Grinding Gear Games.

![Price Check](docs/screenshots/price-check.png)

---

## Highlights

| Area | What you get |
| --- | --- |
| **Price Check** | Paste any PoE 1 or PoE 2 item (or press `Ctrl + D` in the overlay). Automatic game detection, item parser with advanced-description support, Magic base-type resolution (including PoE 2 `Coin` items such as `Prospero's Coin`), pseudo filters, roll ranges, grayed-out opt-in **Physical DPS / Elemental DPS** and **Armour / Evasion Rating / Energy Shield / Chance to Block** thresholds derived from the item, four pricing profiles and live listing estimates. Search **In Person**, **Instant Buyout**, **Both**, or **Any** sellers; in-person listings use **Whisper**, instant-buyout listings use **Travel** (with optional pathofexile.com sign-in) or a **Seller** button that opens that seller on the official trade site. The **Listed** age filter defaults to recent posts (**12h**) and offers `1h`, `3h`, `12h`, `1d`, `3d`, `7d` or **Any**. |
| **Price history** | Every completed Price Check (dashboard or overlay) is saved locally with its estimate and search context. Reopen an entry, star an item to pin it, **Re-check** to save a new snapshot (with a small trend sparkline once there are 2+ checks), filter by item or league, or clear all history. Capped at 300 entries in local storage; sample buttons and restores do not add entries. |
| **Instant estimate** | Median of live listings with outlier trimming, a typical low–high range, confidence rating, and a **“what moves the price”** breakdown observed across the fetched listings. |
| **Profiles** | `Quick Price`, `Exact Match`, `Broad`, and `Crafting Base` (PoE 1 non-unique bases; PoE 2 keeps current rarity). |
| **Market** | Name, base type, category, rarity, item level, quality and price filters. Saved searches per league and **Live Watch** that re-checks every 15 seconds and alerts on new listings. |
| **Currency Exchange** | Live exchange overview for both games, 7-day trends and sparklines, a currency converter, market pulse (gainers/losers), unique & item price tables, and **official bulk exchange offers** you can whisper directly. |
| **Trade Tracker** | Buyer whispers become a pipeline (`New → Invited → Trading → Completed/Declined`). One-click invite, hideout, trade and thank macros; optional cost basis; sales ledger with revenue, cost, profit and margin. On desktop, `Client.txt` is tailed automatically. |
| **Stash Tracker** | Track holdings and value them in league currency. PoE 1 can import a stash tab through the official API (account name + `POESESSID`). PoE 2 supports “Add to stash” from Price Check, manual entries and a sample stash. |
| **Campaign Guide** | Checkable routes and permanent-reward checklists for the PoE 1 ten-act campaign and the PoE 2 six-act full-release campaign. Progress is saved per game. |
| **Map & Waystone Check** | Locally evaluated danger/reward rules for PoE 1 maps and PoE 2 waystones, three profiles, custom regex rules, and a one-click stash search regex. |
| **Toolbox** | Editable chat macros with desktop hotkeys, stash regex presets, custom stash searches, a crafting cost & profit calculator using live exchange rates, a persistent notepad and a stopwatch. |
| **Overlay HUD** | Compact frameless overlay with **Price / Alerts / Trades / Tools** tabs. The Price tab includes an **Affix ranges** editor: every matched affix is listed with tick boxes and editable min/max boxes, plus one-click **Within 75% / 80% / 85% / 90% / 100%** buttons that re-run the similar-item search at that fraction of your rolls. **Sample** cycles through the built-in examples (Rare Ring, Unique Belt, Currency) instead of always loading the same ring. Listings support keyboard flow (`↑/↓` highlights, `Enter` triggers Whisper / Travel / Seller). The HUD header has collapse/expand and lock-open buttons; opacity, scale and start-collapsed behaviour are adjustable in Settings. Locking keeps the overlay visible when you click elsewhere while leaving it fully interactive; click the lock button again to unlock. A **Sellers** selector switches between In Person, Instant Buyout, Both and Any. The HUD has a visible **Open on trade site** link for the current search, and `Ctrl + Q` opens a lookup chooser with the PoE Wiki item-type page, PoE2DB/PoEDB item page and class modifiers page (`#ModifiersCalc`). Global hotkeys are only registered while a Path of Exile window is in the foreground, so they do not hijack your browser or other apps. |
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

# Unit tests (128 tests)
npm test

# Optional formatting check (Prettier)
npm run format:check

# Optional end-to-end browser smoke test (needs Edge or Chrome installed)
npm run smoke
```

> If your npm setup blocks Electron’s postinstall script, run `npx install-electron --no` once, or `npm approve-scripts electron` and reinstall. Everything else (web preview, server, tests) works without the Electron binary.

### Keyboard shortcuts (desktop)

| Shortcut | Action |
| --- | --- |
| `Shift + Space` | Show / hide the overlay HUD (default; editable) |
| `Ctrl + D` | Copy the item under the cursor with `Ctrl + Alt + C` and open it in the overlay |
| `Ctrl + Q` | Look up the hovered item type: PoE Wiki page, PoE2DB/PoEDB page and class modifiers page (e.g. `poe2db.tw/us/Daggers#ModifiersCalc`) |
| `F5` | Teleport to your hideout (sends `/hideout` in game chat; default, editable) |
| `Esc` | Close the lookup chooser first, otherwise hide the desktop overlay or close the preview |
| `Enter` | In the overlay affix editor, apply edited min / max boxes and search |
| `1` / `2` / `3` | In the `Ctrl + Q` lookup chooser: Wiki page, item page, class modifiers page |
| `Ctrl + Alt + C` | Path of Exile’s **Copy Item (Advanced Descriptions)** — sent automatically by the price-check and lookup hotkeys and the Craft of Exile button |
| `Ctrl + C` | Plain item copy for pasting into Price Check or Map Check (lacks tiers / roll ranges for Craft of Exile) |
| `F9` and other macros | Default chat macros (`/exit`, `/invite @last`, …) — editable in Toolbox |
| `Ctrl + Shift + 1…` | Example macro hotkeys; assign any in Toolbox |

**Settings → Hotkeys & shortcuts** is the single reference for every shortcut: it lists the desktop hotkeys, fixed overlay and lookup keys, in-game copy keys and every Toolbox macro hotkey that is currently assigned, each with a description of what it does.

- **Change the default hotkeys:** click one of the four desktop hotkey fields (Overlay toggle, Price check, Item lookup, Hideout teleport), press the new combination to record it, then press **Apply hotkeys**. `Esc` cancels recording.
- **Validation:** duplicate bindings, keys reserved for typing/clipboard/window actions (`Ctrl+C`, `Ctrl+V`, `Ctrl+A`, `Enter`, `Esc`, `Delete`, arrows, `Alt+F4`, …) and single non-function keys are rejected before saving.
- **Reset defaults:** restores `Shift + Space`, `Ctrl + D`, `Ctrl + Q` and `F5`.
- **Overlay appearance:** Settings → Overlay and Client.txt log has opacity (60–100%), scale (85–115%) and **Start overlay collapsed** controls; the overlay header also has collapse/expand and lock-open buttons. Locking keeps the overlay visible when you click elsewhere but you can still use it normally; click the lock button again to unlock (hiding the overlay also resets the lock). Settings has two tabs: **General** (Pricing & display + Path of Exile account in one column, Hotkeys & shortcuts + Overlay and Client.txt log in the other) and **Data & about** (local service/privacy + About).
- Macro hotkeys are edited in **Toolbox** (the Settings table has an **Edit macros in Toolbox** shortcut). If a macro reuses a built-in desktop hotkey, the built-in action wins.

Hotkeys are registered **only while a Path of Exile window is the foreground window** (real foreground-window detection on Windows), or while the overlay itself is open, so they never hijack your browser or other apps.

### Ctrl + Q lookups (Wiki / PoE2DB / PoEDB)

Hover any item in-game and press `Ctrl + Q`. PoE Mirror Trader copies the item (without starting a price check) and shows a compact chooser with keyboard shortcuts `1`–`3`:

1. **Wiki page for the item type** — e.g. `https://www.poe2wiki.net/wiki/Ornate_Knife` for PoE 2, or `https://www.poewiki.net/wiki/Sapphire_Ring` for PoE 1.
2. **Item page on PoE2DB / PoEDB** — e.g. `https://poe2db.tw/us/Ornate_Knife` (PoE 2) or `https://poedb.tw/us/Sapphire_Ring` (PoE 1).
3. **Class modifiers page** when the item class is known — e.g. `https://poe2db.tw/us/Daggers#ModifiersCalc` for daggers, or `https://poe2db.tw/us/Rings#ModifiersCalc` for rings. Pages without a modifier calculator (armour, jewels, flasks) are linked without the anchor; currency and gems get the wiki + item page only.

While the overlay HUD is already open, press `Ctrl + Q` (or click **Lookup** next to the item name) to look up the item currently on screen. The same links also appear in Price Check under the item tooltip. Click an option or press its number to open your browser; `Esc` closes the chooser.

### Opening the search on the official trade site

After any price check, PoE Mirror Trader builds the exact trade-site URL for the league and query:

- Price Check results header: **Open on PoE 1 / PoE 2 trade site** and **Copy link**.
- Overlay HUD: **Open on trade site** and **Copy link** below the listings.
- PoE 1 links open `https://www.pathofexile.com/trade/search/<league>/<queryId>`; PoE 2 links open `https://www.pathofexile.com/trade2/search/poe2/<league>/<queryId>`. The link always reflects the last executed search (including your edited affix ranges).

> **Display mode:** use *Windowed Fullscreen* (borderless) or *Windowed* in Path of Exile so the overlay can draw above the game. Exclusive fullscreen bypasses desktop compositing and will hide any external overlay. If the game runs as administrator, start PoE Mirror Trader as administrator too so it can read the clipboard and simulate hotkeys.

> **Taskbar & tray:** the dashboard shows in the Windows taskbar while open. Closing it hides PoE Mirror Trader to the **system tray** (notification-area icon) instead of leaving a headless process. Click the tray icon or launch PoE Mirror Trader again to reopen the dashboard; right-click the tray icon for **Open PoE Mirror Trader**, **Toggle overlay** and **Quit PoE Mirror Trader**.

### Seller modes: In Person, Instant Buyout, Both, Any

Every price check and the overlay HUD can search the seller statuses exposed by the official trade site:

| Mode | Trade API status | Listing button | How you get the item |
| --- | --- | --- | --- |
| **In Person** | `online` | **Whisper** | Message the online seller and trade in their hideout |
| **Instant** | `securable` | **Travel** when signed in, otherwise **Seller** | Instant Buyout — travel directly to the seller's hideout with **Travel**, or open the seller on the official trade site with **Seller** as a fallback |
| **Both** (default) | `available` | Whisper, Travel or Seller per listing | Instant Buyout and In Person listings together |
| **Any** | `any` | Whisper, Travel or Seller per listing | Includes offline sellers and older trade notes |

- Instant Buyout listings are marked with an **instant · gold-fee** badge and a gold status dot; they never show Whisper. Expanding the listing shows the full gold fee total, and every listing card shows its posted age with the exact date and time on hover.
- After signing in to pathofexile.com in **Settings → Path of Exile account**, newly fetched Instant Buyout listings get a gold **Travel** button that asks the official trade site to teleport your character to the seller's hideout (same request as the site's own **Travel to Hideout**). A small **Seller** link icon remains beside it as a fallback. If the site reports the item is in demand, the button changes to **Travel anyway** for the confirmation click.
- Without sign-in (or for listings fetched before signing in), the card shows **Seller**, which opens a seller-filtered search on the official trade site (`?q=` stateless query for that account) where the site's own **Travel to Hideout** action is available.
- In Price Check the selector is in the bar above the results next to the pricing profiles; in the overlay HUD it is the **Sellers** dropdown next to **Check clipboard / Paste text / Sample**. Changing it re-runs the current search immediately. The default is **Both** so instant buyouts are included out of the box.

### Listing age filter (recent posts)

Price Check and the overlay HUD hide stale posts by default. The **Listed** selector sends the official trade API `trade_filters.filters.indexed.option` filter so old listings are excluded from results, totals and estimates:

| Option | Trade API value | Shows listings posted within |
| --- | --- | --- |
| `1h` | `1hour` | the last hour |
| `3h` | `3hours` | the last 3 hours |
| `12h` (default) | `12hours` | the last 12 hours |
| `1d` | `1day` | the last day |
| `3d` | `3days` | the last 3 days |
| `7d` | `1week` | the last 7 days |
| `Any` | omitted | any age, including older posts |

Changing **Listed** re-runs the current search immediately (and updates the **Open on trade site** link). Every price check starts at **12h**; select **Any** to ignore posting time.

### Pseudo DPS and defence thresholds (opt-in)

Price Check and the overlay affix editor append extra **PSEUDO** threshold rows derived from the item's clipboard properties:

| Item properties found | Opt-in threshold row | Trade filter used |
| --- | --- | --- |
| `Physical Damage` + `Attacks per Second` | **Physical DPS** = average physical damage × attacks per second | `pdps` |
| `Elemental Damage` (or Fire/Cold/Lightning Damage) + `Attacks per Second` | **Elemental DPS** = combined average elemental damage × attacks per second | `edps` |
| `Armour` | **Armour** | `ar` |
| `Evasion Rating` | **Evasion Rating** | `ev` |
| `Energy Shield` | **Energy Shield** | `es` |
| `Runic Ward` (PoE 2 only) | **Runic Ward** | `ward` |
| `Spirit` (PoE 2 only) | **Spirit** | `spirit` |
| `Chance to Block` (shields, targes, bucklers, foci, etc.) | **Chance to Block** (intrinsic block) | `block` |

- The rows are **grayed out and ticked off by default** in every profile (including Exact Match) — they are never auto-enabled. While off, the min box previews the row's **exact calculated value** (for example `345.95` for Physical DPS, matching the `= 345.95` badge). **Ticking one puts that value into the min box and immediately re-runs the search**, sending it as the official equipment/weapon/armour filter and updating the **Open on trade site** link to the new query — no typing or extra Apply click needed. Unticking one excludes it and searches again. Manual min/max edits afterwards still use **Apply changes & search** / **Apply & search** (the 75–100% chips also search immediately).
- **Accuracy / quality / increased / flat damage / attack speed:** DPS is calculated from the clipboard's already **fully modified hit damage** (`Physical Damage`, `Elemental Damage`, or the separate `Fire/Cold/Lightning Damage` lines) multiplied by the displayed `Attacks Per Second`. In Path of Exile 2, local `% increased Physical Damage` and flat `Adds X to Y Physical Damage` are applied to the weapon's base hit damage, and 20% weapon quality is a separate **20% more Physical Damage** multiplier (1% more per quality for martial weapons). All of that is already reflected in the shown `Physical Damage: 121-286` line, so multiplying it by `1.70` APS includes every one of those factors exactly once. A 20% quality weapon's shown hit damage already includes the quality bonus, so it is counted exactly once, not doubled; local attack-speed modifiers are already in the shown attacks-per-second value. For example, `177-289` physical at `1.20` APS → **279.6 Physical DPS**, and `39-75` cold at `1.20` APS → **68.4 Elemental DPS**.

#### Worked example — `Soul Skewer` Ritual Dagger

| Step | Physical | Notes |
| --- | --- | --- |
| Base Ritual Dagger | 20–53 | 1.70 APS base |
| Add local flat physical (`Adds 18 to 37`) | 38–90 | base + flat |
| Apply `165% increased Physical Damage` | 100.7–238.5 | × 2.65 (local increased is additive with itself, not with global stats) |
| Apply 20% quality | 120.84–286.2 | × 1.20 **more** Physical (PoE 2 martial weapon quality) → shown as **121–286** |
| Multiply by `Attacks per Second: 1.70` | avg `203.5 × 1.70` = **345.95 PDPS** | shown as `= 345.95`; the min box previews `345.95` and ticking searches immediately |
| Lightning `Adds 3 to 80` | avg `41.5 × 1.70` = **70.55 EDPS** | no increased lightning or quality multiplier on elemental |
| Chaos `19–29` | not in PDPS/EDPS | Chaos is neither Physical nor Elemental DPS |

The clipboard's `Physical Damage` property is the game's final displayed value (base + local flat + local increased + quality). That is why there is no separate "multiply by 1.2 quality" step in the app: doing that again would double-count quality. The row's contributor line now reads e.g. `121–286 phys (quality & mods incl.) × 1.7 APS = 345.95 DPS`.
- DPS keeps up to 2 decimals (e.g. `279.6`); Armour, Evasion, Energy Shield, Runic Ward, Spirit and Chance to Block are whole numbers. Each derived row displays its **raw calculated value** as a gold `= value` badge and in the contributor line (for example `121–286 physical damage × 1.7 attacks per second = 345.95 DPS`). While the row is still off, its grayed-out min box previews that **same exact calculated value** (`345.95`). **Ticking it enables the row and searches immediately with that value**; edit min/max freely afterwards. The **75/80/85/90/100%** tolerance chips scale these thresholds like other numeric filters when you choose to loosen them (for example 25% block at 80% becomes min 20, 345.95 PDPS at 85% becomes 294, and 100% stays full value). Deflection and Stun Threshold are not available as official trade filters, so they are not derived.
- Query routing follows the official trade API: PoE 2 sends `equipment_filters.filters.{pdps,edps,ar,ev,es,ward,spirit,block}`; PoE 1 sends `weapon_filters.filters.{pdps,edps}` and `armour_filters.filters.{ar,ev,es,block}`. They are not mixed into `stats`.

### Craft of Exile export

The **Craft of Exile** button in the Price Check item panel footer and in the overlay action row:

1. Copies the item's **advanced** text (modifier tiers, affix names and roll ranges) to the clipboard.
2. Opens **https://beta.craftofexile.com/?game=poe2** for PoE 2 (PoE 1 opens `https://www.craftofexile.com/?game=poe1`). Paste into **Import an item**.

`Ctrl + D` (price check) and `Ctrl + Q` (lookup) now copy the hovered item using the game's **Ctrl + Alt + C** advanced-description shortcut instead of plain Ctrl+C, so the captured item text is directly compatible with Craft of Exile and the parser has tier/roll metadata. If an item was pasted from a plain Ctrl+C copy, the button still copies what it has but shows a warning suggesting Ctrl+D in game for a Craft of Exile-compatible copy.

### Direct Travel to Hideout (optional sign-in)

In the desktop app, open **Settings → Path of Exile account** and press **Sign in**. PoE Mirror Trader opens the official `pathofexile.com/login` page in its own window; after you sign in there, the window closes and the app confirms the session against `/api/profile`.

- The session lives in an isolated Electron profile (`persist:poe-trade`) and is never exposed to the renderer, written to app settings/localStorage or logged. Your password is only entered on the official page and is never seen by PoE Mirror Trader.
- While signed in, listing fetches include the session so the official API returns a `hideout_token` for each Instant Buyout listing; the token stays in the main process, keyed by listing and scoped to the session.
- Pressing **Travel** on a card sends one official `POST /api/trade2/whisper` (or `/api/trade/whisper` for PoE 1) with that token — the same request as the trade site's button. It is never retried automatically. One click does one action.
- If the trade site says the item is in demand, the card switches to **Travel anyway**; pressing it again sends the confirmation. The character must be logged in and in the same league as the search, otherwise the site's error is shown in a toast.
- **Sign out** clears the isolated session cookies and all remembered tokens immediately. Existing cards fall back to the **Seller** link.
- The login window title contains “PoE Mirror Trader” so the game-window watcher never mistakes it for Path of Exile. Sign-in is desktop-only; in browser preview the **Seller** fallback remains available.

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
 │  tradeSession.ts  optional session, hideout tokens, Travel to Hideout  │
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
| **Later-launched clients / second install source** | Logs are re-scanned about every 4.5 seconds, so starting the Steam client when the standalone log already exists (or vice versa) adds the new log without restarting PoE Mirror Trader. New logs are read from the end, so old history is not imported. |

On this PC, detection finds four logs and watches all of them simultaneously:

- `C:\Program Files (x86)\Grinding Gear Games\Path of Exile 2\logs\Client.txt` (standalone PoE 2)
- `E:\SteamLibrary\steamapps\common\Path of Exile 2\logs\Client.txt` (Steam PoE 2)
- `C:\Program Files (x86)\Grinding Gear Games\Path of Exile\logs\Client.txt` (standalone PoE 1)
- `D:\SteamLibrary\steamapps\common\Path of Exile\logs\Client.txt` (Steam PoE 1)

**Notes and limits**

- `Client.txt` is only required for automatic whisper capture in Trade Tracker. Price checks, the overlay, hotkeys, Market, Exchange, Campaign and Map Check do not depend on it.
- A custom standalone install path that is not under a scanned folder can be set manually in **Settings → Client.txt path**. Setting a custom path replaces auto-detection with that single file.
- PC realms only (no console realms). GeForce Now and other cloud clients do not forward clipboard/log access.
- Display mode must be *Windowed Fullscreen* or *Windowed* for the overlay to draw over the game. If the game runs as administrator, run PoE Mirror Trader as administrator too.
- Settings shows exactly which log files are currently being watched.

### Data sources

- **Official Path of Exile trade API** – leagues, stat and item tables, search, fetch, bulk exchange (`/api/trade` for PoE 1, `/api/trade2` for PoE 2).
- **poe.ninja documented economy API** – exchange overviews with 7-day sparklines, and stash-based item/unique overviews (`/poe1/api/economy/...`, `/poe2/api/economy/...`). Responses are cached five minutes; poe.ninja itself refreshing every 15–60 minutes.
- **Clipboard** – copied item text from the game.
- **`Client.txt`** – appended whisper lines only, read locally, never uploaded.

### Price estimates

PoE Mirror Trader does not pretend to have a proprietary ML model. An estimate is computed live from the listings your search returns:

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
  core/          pure logic shared by UI and server: parser, stat matching, pricing, map rules, whispers, hotkey helpers, campaign data
  state/         React contexts: app settings/leagues/rates, toast, trade auth, persistent price-check session
  components/    layout, listing cards, tooltips, sparkline, toasts, hotkey recorder, feedback
  components/overlay/  overlay HUD pieces: affix ranges, tools, alerts pane, trades pane, backdrop
  views/         Price Check, Market, Exchange, Tracker, Stash, Campaign, Map Check, Toolbox, Settings, Overlay
  views/price-check/   Price Check panels: item, profile bar, estimate, filters, results
  lib/           API client, clipboard, local storage helpers, tracker & stash stores, desktop bridge types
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
  gameWatcher.ts foreground Path of Exile window detection helper
  preload.ts     contextBridge API (no Node access in renderer)
  clientLog.ts   Client.txt tailer with rotation handling
tests/           Vitest suites for parser, stat matching, pricing, query building, map rules, whispers, hotkey recording/validation
scripts/         esbuild scripts, dev Electron launcher, icon generator, mocked browser & Electron E2E suites
```

For a deeper dive see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Privacy & safety

- **No ads, no telemetry, no analytics, no remote logging.** There is no PoE Mirror Trader server; your data stays on the machine running the app.
- **GGG third-party policy friendly:** one key press produces at most one clipboard read or one chat line. PoE Mirror Trader never reads game memory, injects into the game process, automates gameplay or chains commands into one hotkey.
- **Clipboard & `Client.txt` only.** `Ctrl + D` and `Ctrl + Q` simulate a single `Ctrl + Alt + C` (advanced item copy) on the hovered item, read the clipboard, then open the overlay. `F5` enters the single chat command `/hideout` (one key press, one chat line) only while the game is focused.
- **Optional pathofexile.com sign-in for Travel to Hideout:** the official login page runs in a dedicated Electron window using an isolated persistent profile (`persist:poe-trade`). PoE Mirror Trader never sees your password. The session cookie never enters the renderer, settings, localStorage, logs or cache keys; it is handed to the local trade module only after `/api/profile` confirms the login, attached only to authenticated listing fetches and travel requests, and cleared by **Sign out**. Hideout tokens stay in main-process memory and are scoped to the signed-in session.
- **`POESESSID` for stash import** (optional, PoE 1 stash import only) is typed by you, held in component state, forwarded only to `www.pathofexile.com` through the local backend for that request, and never written to disk, cache or logs.
- **Renderer isolation:** Electron runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; only the explicit bridge in `electron/preload.ts` is exposed.
- **Local data reset:** Settings → *Reset local data* clears settings, saved searches, tracker, stash, notes and campaign progress.

If the trade site shows a bot-check page, open <https://www.pathofexile.com/trade> in your normal browser, complete the check, then retry in PoE Mirror Trader. Trade API rate limits are surfaced in the UI; Live Watch is capped (three sessions in Market, two in the overlay) and stops automatically when nobody is watching.

---

## Testing

```bash
npm test          # 128 unit tests, no network required
npm run typecheck
npm run format:check
```

The suites cover item parsing (both games, advanced descriptions, corrupt/flags, bundle/map properties), Magic base-type resolution (including `Prospero's Coin` and appended affix names), adaptive price denominations (divine/chaos/exalted/regal ladders), seller status modes and Instant Buyout normalization, listed-age filtering (default 12h, every window and Any), seller-page trade URLs, Travel to Hideout response handling (success, in-demand confirmation, stale/expired session), pseudo DPS / defence / block threshold derivation and query routing (including quality-adjusted hit damage, attack speed, element lines and decimal scaling), Craft of Exile copy helpers, hotkey recording / normalization / reserved-key and duplicate validation, stat canonicalization and matching, enabling derived pseudo thresholds (min auto-filled with the calculated value), pseudo-filter construction, profile behavior, tolerance ranges for similar-item searches (75–100%), lookup URL generation (Wiki / PoE2DB / PoEDB / `#ModifiersCalc`) and trade-site links, listing statistics and outlier trimming, modifier impact, currency conversion, trade query building, map/waystone rules, whisper parsing/templates, Steam `libraryfolders.vdf` parsing, trade API fetch/bulk normalization and GGG rate-limit header parsing.

An optional end-to-end browser smoke test is included: `npm run smoke` (Playwright + installed Edge/Chrome). It starts its own Vite server, exercises every view and prints page/console errors; it needs network access for live market steps.

### Mocked E2E and CI

The regression suite runs without network or trade-API rate limits:

```bash
npm run build            # required first: the suites run the built app
npm run test:e2e         # browser UI: price check, price history (record/star/re-check/snapshots/filter/clear), derived DPS, seller modes, listed-age filter, Craft of Exile, overlay, keyboard navigation, collapse/expand, sample cycling, Settings tabs, Toolbox crafting cost (64 assertions)
npm run test:e2e:electron # desktop shell: signed-out state, Settings account & hotkeys panels, hotkey recording/registration, lock button pinned-open/unlock flow, safe login window title, travel rejection (20 assertions)
npm run test:e2e:all     # both suites
npm run ci               # format check + typecheck + 128 unit tests + build + mocked browser E2E
```

- `scripts/e2e-mocked.mjs` mocks every `/api/*` trade/economy response via Playwright routes, so it is deterministic and offline-safe. It uses Edge/Chrome locally or falls back to Playwright Chromium (`PLAYWRIGHT_CHANNEL` overrides).
- `scripts/e2e-electron.mjs` launches the built Electron app with a temporary profile and checks the desktop-only account/login-window and hotkey-recorder behaviour with no real credentials.
- GitHub Actions (`.github/workflows/ci.yml`) runs format check, typecheck, unit tests, build and the mocked browser E2E on Ubuntu, plus the Electron shell E2E on Windows for every pull request to `master`, push to `master` and manual run.
- The **Release** workflow (`.github/workflows/release.yml`) runs the same validation for tags matching `v*` (or a manual run with an existing tag), checks that the tag matches `package.json`, packages the Windows installer and portable exe, and publishes a downloadable GitHub Release with auto-generated notes. See [docs/RELEASING.md](docs/RELEASING.md).
- **Contributing & PR rules:** see [CONTRIBUTING.md](CONTRIBUTING.md) and [the pull request template](.github/pull_request_template.md). Once the repository is public (or GitHub Pro is enabled), `npm run protect:main` enables branch protection on `master` requiring a pull request and both CI checks before merging.

---

## Status & roadmap

Version **0.6.0-rc.1** builds on 0.5.4 with a **Listed** age filter (default 12h; 1h / 3h / 12h / 1d / 3d / 7d / Any), a **Settings → Hotkeys & shortcuts** reference with editable desktop bindings, recording, validation and reset defaults, and derived pseudo thresholds that fill their calculated value into the min box and search immediately when enabled. It implements the full main workflow, including accurate opt-in pseudo **Physical DPS / Elemental DPS**, **Armour / Evasion Rating / Energy Shield** and **Chance to Block** thresholds that auto-search and update the trade-site link when ticked, one-click **Craft of Exile** copy/open with advanced `Ctrl+Alt+C` item text, optional pathofexile.com sign-in with direct **Travel to Hideout** on Instant Buyout listings, In Person / Instant Buyout seller modes with seller-page fallback links, editable overlay affix ranges with quick 75/80/85/90/100% similar-item searches, Magic item base-type resolution, adaptive currency denominations for estimates and listings, a system tray icon with close-to-tray dashboard behaviour, simultaneous standalone + Steam `Client.txt` detection for both games, `Ctrl + Q` Wiki / PoE2DB lookup links, a built-in `F5` hideout teleport and visible trade-site links. Honest notes on scope:

- **Instant estimates are live-listing based**, not a trained sale-history model. There is no public sale-history API for rare items, so PoE Mirror Trader shows the evidence (listings, range, modifier factors) instead of hiding it behind a single opaque number.
- **No OCR / image recognition.** PoE 2 Well of Souls, Expedition Logbooks and Ritual Favours scanning are not included; they need reliable screenshot capture and per-patch image models.
- **Service Board** is not included; it requires a moderated backend and provider reputation data.
- **Live Watch uses polling every 15 seconds** rather than the private trade-site WebSocket. It is deliberately rate-limit friendly and works without cookies.
- **PoE 2 has no public stash API**, so Stash Tracker for PoE 2 relies on Price Check / manual entries rather than automatic tab imports.
- **Localization** is English-only in 0.6.0-rc.1.
- Planned: multi-language item parser (the parser is string-based and ready for translations), saved-search folders, per-item notes/history, PoE 1 beast/heist helpers, optional account login for private leagues, and code-signed release binaries.

---

## Credits & license

MIT licensed — see [LICENSE](LICENSE). Third-party attributions are in [NOTICE](NOTICE). Contribution guidelines are in [CONTRIBUTING.md](CONTRIBUTING.md) and release steps are in [docs/RELEASING.md](docs/RELEASING.md).

Built with and grateful for:

- [libuiohook](https://github.com/kwhat/libuiohook) / `uiohook-napi` for key simulation.
- [poe.ninja](https://poe.ninja/) for documented economy endpoints.
- Grinding Gear Games for the official trade API and the Path of Exile games.
- The Path of Exile community for trade API knowledge and item-text documentation.

PoE Mirror Trader is an independent implementation. It is not affiliated with, endorsed by, or associated with Grinding Gear Games.
