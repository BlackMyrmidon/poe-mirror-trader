# PoE Mirror Trader

**Know what your loot is worth — a fast, local price checker and trade overlay for Path of Exile 1 & 2.**

PoE Mirror Trader is a free, local-first Windows companion for Path of Exile 1 and 2. Check prices in-game, compare live listings, track trades, value your stash and keep useful trade tools in one compact overlay. No ads, no telemetry, no popups.

> Unofficial fan project. Not affiliated with or endorsed by Grinding Gear Games.

---

## Download

Get the latest build from **[Releases](https://github.com/BlackMyrmidon/poe-mirror-trader/releases)**:

- **Portable `.exe`** — just run it, no installation.
- **Installer `.exe`** — Start Menu and desktop shortcuts.

Windows 10/11 is the main target. Live prices need an internet connection. Your settings and data stay on your PC.

---

## Quick start

1. **Open PoE Mirror Trader** and pick your game and league.
2. **Hover an item in Path of Exile and press `Ctrl + D`**. The overlay opens with the price check.
3. **Read the estimate and listings**. Use **Whisper** to message a seller, **Travel** for Instant Buyout (optional sign-in), or **Seller** to open the trade site.
4. **`Shift + Space`** toggles the overlay. Clicking back into the game hides it. Closing the dashboard keeps the app in the system tray.

> Use **Windowed Fullscreen** or **Windowed** in Path of Exile so the overlay can show over the game. If the game runs as administrator, run PoE Mirror Trader the same way.

---

## Features

- **Price Check:** four pricing profiles, live median estimate and range, seller/age/price filters, editable affix ranges, optional DPS/defence thresholds, Craft of Exile export, Wiki/PoEDB lookup and exact trade-site links. PoE 2 items search their general item class by default; implicits start unchecked.
- **Price History:** saved checks per item with stars, snapshots and quick re-checks.
- **Overlay HUD:** compact **Price / Alerts / Trades / Tools** tabs, keyboard listing navigation, opacity/scale controls and a pin button to keep it open.
- **Trade Requests Overlay:** separate movable overlay for incoming buyer whispers and outgoing seller requests. It opens without stealing game focus, collapses to a dot when idle, expands for active requests, remembers its position and supports custom message templates. The request list scrolls when many trades arrive.
- **Trade Tracker:** whisper pipeline from new → invited → trading → completed/declined, one-click actions, sales ledger with profit/margin, automatic switching when a whisper arrives from the other game or league, and sample whispers for testing.
- **Market & Live Watch:** search listings and save searches; Live Watch checks for new listings every 15 seconds.
- **Currency Exchange:** rates, 7-day trends, converter, gainers/losers, price tables and bulk exchange offers. Currency families like essences and runes load their own exchange data.
- **Stash Tracker:** value your holdings in league currency; import PoE 1 stash tabs or track PoE 2 items from Price Check.
- **Toolbox:** chat macros with optional hotkeys, stash regex presets, crafting cost calculator, notepad and stopwatch.
- **Campaign Guide & Map Check:** act routes and boss rewards for both games, plus map/waystone danger checks and stash regex copy.
- **Leagues:** updates automatically on launch, game switch and window focus; a newly launched challenge league is selected when detected.
- **Settings:** compact sections for pricing, account, overlay, messages and hotkeys. Optional pathofexile.com sign-in enables direct **Travel to Hideout**; otherwise use **Seller**.
- **Hotkeys:** `Shift + Space` overlay, `Ctrl + D` price check, `Ctrl + Q` lookup, `F5` hideout, `F9` exit macro. All editable in Settings.

---

## Tips

- **Overlay behind the game?** Switch Path of Exile to Windowed Fullscreen or Windowed.
- **Hotkeys not working?** Run PoE Mirror Trader with the same administrator level as the game.
- **Whispers missing?** Check **Settings → General → Overlay and Client.txt log** and confirm the game log path.
- **Need a clean slate?** **Settings → Data & about → Clear data…** resets local settings and saved data.

---

## Privacy

- **Local-first:** no ads, telemetry, analytics or forced auto-updaters.
- **No game memory reading or process injection:** only clipboard/chat actions and the game's log file.
- **Optional sign-in** is used only for Travel to Hideout and can be cleared by signing out.
- **Not affiliated with or endorsed by Grinding Gear Games.**

---

## More documentation

- **[Feature guide](docs/FEATURES.md)** — full walkthrough of every screen and feature.
- **[Development guide](docs/DEVELOPMENT.md)** — building, testing and technical details.
- **[Architecture notes](docs/ARCHITECTURE.md)** — implementation overview.
- **[Contributing](CONTRIBUTING.md)** and **[Releasing](docs/RELEASING.md)**.

MIT licensed — see [LICENSE](LICENSE). Third-party attributions are in [NOTICE](NOTICE).
