# PoE Mirror Trader

**Know what your loot is worth — a fast, local price checker and trade overlay for Path of Exile 1 & 2.**

PoE Mirror Trader is a free, local-first Windows companion for Path of Exile 1 and Path of Exile 2. Check item prices in-game, compare live listings, track your trades and stash, run currency exchange lookups and keep useful trade tools in one compact overlay. No ads, no telemetry, no popups.

> Unofficial fan project. Not affiliated with or endorsed by Grinding Gear Games.

---

## Download

Grab the latest build from **[Releases](https://github.com/BlackMyrmidon/poe-mirror-trader/releases)**:

- **`PoE-Mirror-Trader-<version>-portable.exe`** — portable, just run it. No installation.
- **`PoE-Mirror-Trader-<version>-x64.exe`** — Windows installer with Start Menu and desktop shortcuts.

Windows 10/11 is the primary desktop target. Live trade prices and exchange rates need an internet connection. Settings, history, stash and tracker data stay on your PC.

---

## Quick start

1. **Launch PoE Mirror Trader** and pick your game and league in the top bar.
2. **In Path of Exile**, hover an item and press **`Ctrl + D`**.
   - The overlay opens with the price check **without taking focus from the game**, so you can keep playing or Ctrl+click items (such as selling to an open vendor) on the first click. The next click or ordinary key press back in the game hides it again automatically, just like the old hide-on-blur behavior. Click the HUD when you want to interact with it, or press `Shift + Space` to toggle it. Or copy an item with `Ctrl + C` and paste it into **Price Check → Edit text**.
3. **Read the estimate and listings**. Press **Whisper** to message a seller, **Travel** to go to an Instant Buyout seller's hideout (optional sign-in), or **Seller** to open that seller on the official trade site.
4. **Keep the overlay handy**: `Shift + Space` toggles it. Closing the dashboard hides the app to the system tray.

> **In-game display:** use *Windowed Fullscreen* or *Windowed* in Path of Exile so the overlay can appear over the game. If the game runs as administrator, run PoE Mirror Trader as administrator too.

---

## Features

### Price Check

- Paste or type any PoE 1 or PoE 2 item. Advanced-description copies (`Ctrl + Alt + C`) give tiers, affix names and roll ranges.
- Four pricing profiles: **Quick Price**, **Exact Match**, **Broad** and **Crafting Base**.
- Live median estimate, typical range, confidence and “what moves the price” factors.
- **Sellers:** In Person (`Whisper`), Instant Buyout (`Travel` when signed in, otherwise `Seller`), **Both** (default) or **Any**.
- **Listed age:** show only recent posts - `1h`, `3h`, `12h` (default), `1d`, `3d`, `7d` or **Any**. Changing it re-runs the search immediately.
- **Buyout price range:** optional **min** and **max** fields with the official trade-site price currencies (Divine, Exalted, Chaos, Regal, Vaal, Mirror, etc., plus **Orb Equivalent**). Leave either bound blank for no floor/ceiling; press **Enter** or **Set** to apply, or **Clear** to remove the range.
- **League auto-selection:** the league dropdown refreshes on launch, game switch and when the window regains focus (no background polling). Each game remembers its last softcore challenge league, so a newly launched challenge league is auto-selected when detected; routine refreshes keep a manual Standard/Hardcore choice.
- **Broad item-class matching:** PoE 2 copies with an `Item Class:` line search that general class (for example a Storm Dagger searches all Rare **Daggers**, not only Storm Daggers). Implicit modifiers start unchecked so they don't narrow the initial search; tick the base-specific implicit to narrow it when wanted. Item quality is used only for displayed DPS/armour calculations and is never sent with the lookup or trade-site link.
- **Affix ranges:** tick or untick modifiers, edit min/max values, use **Within 75% / 80% / 85% / 90% / 100%** shortcuts, and click the small arrow on any affix to see its metadata (type, tier, affix name, roll range, pseudo contributors or derived formula).
- **Optional PSEUDO thresholds:** Physical DPS, Elemental DPS, Armour, Evasion Rating, Energy Shield, Runic Ward (PoE 2), Spirit (PoE 2) and Chance to Block. They start off; ticking one fills its calculated value into the min box and searches immediately.
- **Open prefix / open suffix:** optional **Empty Prefix Modifiers** and **Empty Suffix Modifiers** filters at the bottom of the modifier list, off by default. Tick one to search immediately for listings with at least `1` empty prefix/suffix slot; edit the min box to require `2` or `3`.
- **Craft of Exile:** copies the advanced item text and opens Craft of Exile for import.
- **Lookup (`Ctrl + Q`):** copies the hovered item and opens a chooser for its Wiki page, PoE2DB/PoEDB page or class modifiers page. Magic item display names are resolved to their real base type first (for example `Tyrannical Hexed Blade of Assimilation` links to `Hexed_Blade`, not the full magic name).
- **Open on trade site / Copy link:** opens the exact search on the official trade site.

### Price History

Every completed price check from Price Check or the overlay is saved locally in the **Price history** panel under the item panel:

- **Click an entry** to reopen that item without creating a duplicate.
- **Star** an item to pin it and keep its snapshots together.
- **Re-check** (refresh icon) runs the search again and saves a new snapshot. Items with 2+ checks show a small trend sparkline and a `N checks` count.
- **Filter** by item name or league; use the star button in the header to show starred items only.
- **Clear all** removes the history (with confirmation).

Repeated searches for the same item within 2 minutes update one entry; later checks or Re-check create snapshots. History is capped at 300 entries. Sample buttons and opening an entry don’t add entries; currency items aren’t recorded.

### Overlay HUD

Compact overlay with **Price / Alerts / Trades / Tools** tabs:

- **Price:** check clipboard, paste text, cycle through built-in **Sample** items, adjust Sellers/Listed age/buyout price range, edit Affix ranges, view listings.
- **Alerts:** manage Live Watches and see new listings when they appear.
- **Trades:** handle incoming buyer whispers from the overlay (Invite, Hideout, Trade, Sold, Decline).
- **Tools:** quick currency converter, stopwatch and macros.
- **Keyboard:** `↑` / `↓` highlight a listing, `Enter` triggers its primary action (Whisper / Travel / Seller).
- **Header controls:** collapse/expand the HUD and **lock** it open. Locking keeps the overlay visible when you click elsewhere, but you can still use it normally; click the lock again to unlock. Hiding the overlay resets the lock.
- **Appearance (Settings → General):** opacity (60–100%), scale (85–115%) and **Start overlay collapsed**.

### Trade Requests Overlay

A separate compact overlay for manual in-person trade requests, both incoming buyers and outgoing whispers to sellers. It automatically opens (without stealing game focus) when a new incoming or outgoing trade whisper is captured - including a direct whisper sent from the official trade site. You can also open it from **Trade Tracker → Trade overlay**, the main overlay's **Trades** tab, or the tray menu (**Toggle trade overlay**).

- **Dot mode:** when there are no active requests, the overlay sits as a small transparent light-green dot with a yellow center. Any active incoming or outgoing request automatically expands the full overlay; once it is completed, declined, dismissed, cleared or expired, the overlay returns to your saved toggle state (**Dot** or **Full**; **Auto** defaults to the dot when idle). Click the dot to expand manually, and use the header minimize button to return to the dot when idle.
- **Move and lock:** drag the header to move it anywhere; the overlay remembers its position. Click the lock button (or Settings → **Lock trade overlay position**) to pin it in place. It stays visible when it loses focus, so it keeps working over the game.
- **Independent transparency:** its own **Trade overlay opacity** slider (40–100%) in Settings, separate from the price-check overlay opacity.
- **Incoming seller requests:** Invite, My Hideout, Still interested?, Trade, Mark sold (records the sale in the ledger), Thank buyer once completed, Decline/Dismiss.
- **Outgoing buyer requests:** Seller Hideout (`/hideout seller`), **Still available?** (`@seller is the {item} still for sale?`), Whisper again, Trade, Mark bought, Thank seller once completed, Cancel/Dismiss.
- **Custom messages:** Settings → **Trade message templates** lets you edit the default chat line for Invite, My Hideout, Seller Hideout, Trade, Still interested?, Still available?, Thank buyer, Thank seller and Whisper again, using `{player}`, `{item}`, `{price}`, `{league}` and `{original}` placeholders.
- **Decline / Cancel** closes the request locally without sending or copying any message.
- **Opacity rules:** when unfocused with no requests the overlay fades very low (15% effective); non-latest requests older than 5 minutes fade to 30% opacity, and even the newest request fades to 30% after 10 minutes; any visible request older than 20 minutes is auto-dismissed.
- Completed requests stay visible with a one-time thank-you button until dismissed; old tracker history stays out of the overlay. Action confirmations appear below the overlay card (the window expands to fit them) so they never cover the Cancel/Decline buttons.

### Market & Live Watch

Search by name, base type, category, rarity, item level, quality and price. Save searches per league and start a **Live Watch** that checks every 15 seconds, chimes and collects new listings in the overlay **Alerts** tab.

### Currency Exchange

Live exchange overview for both games: 7-day trends and sparklines, currency converter, market gainers/losers, unique and item price tables, and official bulk exchange offers you can whisper. Price Check and the overlay also route non-orb stackable currency items to their matching poe.ninja exchange feed — for example `Perfect Essence of Battle` loads the **Essences** overview instead of showing "No exchange rate found". PoE 2 **Wombgifts** such as `Lavish Wombgift` use normal trade listings with the `wombgift` category since they are not on the exchange.

### Trade Tracker

Incoming buyer whispers become a pipeline: **New → Invited → Trading → Completed/Declined**. One-click Invite, Hideout, Trade and thank-you actions; optional cost basis; sales ledger with revenue, cost, profit and margin. On desktop, `Client.txt` is read automatically to capture whispers. A new whisper for the other game or league automatically switches the active game and league so the request appears in Trade Tracker and the trade overlay right away. **Simulate whisper** cycles through both incoming buyer requests and outgoing seller whispers; simulated requests are marked with a **SAMPLE** badge and faint diagonal watermark in Trade Tracker and the trade overlay so they are never confused with real requests.

### Stash Tracker

Track holdings and value them in league currency. PoE 1 can import a stash tab with your account name and `POESESSID`; PoE 2 supports **Add to stash** from Price Check, manual entries and a sample stash.

### Toolbox

- **Chat macros** with optional desktop hotkeys (`@last` targets the latest whisper partner).
- **Stash search presets** for both games, plus your own saved presets.
- **Crafting cost calculator:** add materials from live exchange rates, set expected attempts and a sale value to see cost per attempt, total expected cost, profit and margin.
- Persistent **notepad** and **stopwatch**.

### Campaign Guide

Checkable act routes, bosses and permanent rewards for the PoE 1 ten-act campaign and the PoE 2 six-act campaign. Progress is saved per game.

### Map & Waystone Check

Local danger/reward evaluation for PoE 1 maps and PoE 2 waystones, three profiles (XP / Balanced / Loot), custom regex rules and a one-click stash search regex.

---

## Keyboard shortcuts (desktop)

| Shortcut | Action |
| --- | --- |
| `Shift + Space` | Show / hide the overlay HUD (default; editable) |
| `Ctrl + D` | Copy the hovered item and open it in the overlay |
| `Ctrl + Q` | Look up the hovered item type (Wiki / PoE2DB / PoEDB chooser) |
| `F5` | Teleport to your hideout (sends `/hideout` in game chat; default; editable) |
| `Esc` | Close the lookup chooser, or hide the overlay / preview |
| `Enter` | Apply edited affix ranges in the overlay; trigger the highlighted listing action |
| `1` / `2` / `3` | In the `Ctrl + Q` chooser: Wiki, item page, class modifiers page |
| `F9` and other macros | Default chat macros (`/exit`, `/invite @last`, …) — editable in Toolbox |

Open **Settings → General → Hotkeys & shortcuts** to see every shortcut and what it does:

- Click one of the four editable desktop hotkey fields, press the new key combination, then click **Apply hotkeys**. `Esc` cancels recording.
- Duplicate bindings, reserved keys (`Ctrl+C`, `Ctrl+V`, `Enter`, `Esc`, `Delete`, arrows, `Alt+F4`, …) and single non-function keys are rejected.
- **Reset defaults** restores `Shift + Space`, `Ctrl + D`, `Ctrl + Q` and `F5`.
- Hotkeys only fire while Path of Exile or the overlay has focus, so they don’t hijack your browser or other apps.

---

## Settings

Settings has two top-level tabs:

- **General**, organized into compact section tabs (**Pricing & account**, **Overlay & messages**, **Hotkeys**) so no single long column needs to be scrolled. The Hotkeys tab keeps the editable bindings visible and puts the full reference list behind a collapsible **All hotkeys** summary.
  - **Pricing & display:** display currency per game, default profile, compact listings, live watch chime, reduce motion.
  - **Path of Exile account:** optional sign-in for direct **Travel to Hideout** on Instant Buyout listings, or stay signed out and use the **Seller** link.
  - **Hotkeys & shortcuts:** edit, validate and reset desktop hotkeys; reference table of all keys including Toolbox macros.
  - **Overlay and Client.txt log:** overlay opacity/scale, separate trade overlay opacity, **Trade overlay display** (Auto/Dot/Full), trade overlay position lock, start collapsed, hide-on-blur, optional manual Client.txt path, auto-detect log, desktop status/Apply.
  - **Trade message templates:** customize every message-sending trade overlay button with placeholders and reset to defaults.
- **Data & about**
  - Local service status, version, cache count, refresh buttons, privacy notes, **Reset local data**, and app information.

**Direct Travel to Hideout (optional):** sign in to pathofexile.com in **Settings → General → Path of Exile account**. PoE Mirror Trader opens the official login page in its own window and never sees your password. When signed in, eligible Instant Buyout listings show a gold **Travel** button; if the site says the item is in demand, it changes to **Travel anyway**. **Seller** remains available as a fallback.

---

## Tips & troubleshooting

- **Overlay hidden behind the game?** Switch the game to *Windowed Fullscreen* or *Windowed*. Exclusive fullscreen hides external overlays.
- **Hotkeys or copy not working in game?** If Path of Exile runs as administrator, run PoE Mirror Trader as administrator too.
- **Dashboard missing?** Closing it sends PoE Mirror Trader to the system tray. Click the tray icon or launch the app again; right-click the tray icon for Open / Toggle overlay / Toggle trade overlay / Quit.
- **Whispers not captured?** Automatic whisper capture needs `Client.txt`. Check **Settings → General → Overlay and Client.txt log** — it shows the log files being watched and lets you set a path manually.
- **Trade site asks for a bot check?** Open <https://www.pathofexile.com/trade> in your browser, complete the check, then try again.
- **Rate limits?** Trade API limits are shown in the UI; Live Watch is capped and stops when nobody is watching.
- **Want a clean slate?** **Settings → Data & about → Clear data…** removes local settings, history, searches, tracker, stash, notepad and campaign progress.

---

## Privacy & safety

- **Local-first:** no ads, no telemetry, no analytics, no remote logging, no forced auto-updaters. There is no PoE Mirror Trader server.
- **Clipboard & Client.txt only:** no game memory reading or process injection. One key press performs at most one clipboard read or one chat line.
- **Optional sign-in only for Travel to Hideout:** the session stays isolated in the desktop app and is cleared when you sign out.
- **Independent project:** not affiliated with or endorsed by Grinding Gear Games.

---

## More documentation

- **[Feature guide](docs/FEATURES.md)** — detailed walkthrough of every view and feature.
- **[Development & technical guide](docs/DEVELOPMENT.md)** — building from source, architecture, data sources, price-estimate math, testing, CI and the native window helper.
- **[Architecture notes](docs/ARCHITECTURE.md)** — implementation details of the server, desktop shell and renderer.
- **[Releasing](docs/RELEASING.md)** — versioning, GitHub releases and branch protection.
- **[Contributing](CONTRIBUTING.md)** — development workflow and pull request guidelines.

MIT licensed — see [LICENSE](LICENSE). Third-party attributions are in [NOTICE](NOTICE).
