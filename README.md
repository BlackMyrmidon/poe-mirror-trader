# PoE Mirror Trader

**Know what your loot is worth — a fast, local price checker and trade overlay for Path of Exile 1 & 2.**

PoE Mirror Trader is a free Windows companion for Path of Exile 1 and 2. Check prices in-game, compare live listings, handle trade requests, track sales and keep useful tools in one overlay. No ads, no telemetry, no popups.

> Unofficial fan project. Not affiliated with or endorsed by Grinding Gear Games.

---

## Download

Get the latest version from **[Releases](https://github.com/BlackMyrmidon/poe-mirror-trader/releases)**:

- **Portable `.exe`** — just run it, no installation.
- **Installer `.exe`** — Start Menu and desktop shortcuts.

Live prices need an internet connection. Your settings and data stay on your PC.

> These builds are currently unsigned, so Windows SmartScreen may show a warning on first launch. Choose **More info → Run anyway** if you downloaded the release from this repository.

---

## Quick start

1. **Open PoE Mirror Trader** and choose your game and league.
2. **Hover an item in Path of Exile and press `Ctrl + D`**.
3. **Read the price estimate and listings**. Use **Whisper** to message a seller, **Travel** for Instant Buyout (optional sign-in), or **Seller** to open the trade site.
4. **`Shift + Space`** shows or hides the overlay. Closing the dashboard keeps the app in the system tray.

> Use **Windowed Fullscreen** or **Windowed** in Path of Exile so the overlay can show over the game. If the game runs as administrator, run PoE Mirror Trader the same way.

---

## What you can do

- **Price Check:** paste or copy items, compare live listings, adjust seller/age/price filters and affix ranges, use optional DPS/defence filters, copy to Craft of Exile, look up Wiki/PoEDB pages and open trade searches. PoE 2 items search their general item class by default, and implicits start unticked so you choose whether to narrow the search.
- **Leagues:** updates automatically on launch, game switch and focus. A new challenge league is selected when it launches; manually chosen Standard/Hardcore/Ruthless stays selected.
- **Price History:** save past checks, star items, compare repeated checks and re-check with one click.
- **Overlay:** price check, live alerts, trade actions and tools in a compact HUD. Use arrow keys to highlight a listing and Enter for its main action. The lock icon pins the HUD open when you click away; hiding the overlay resets the pin. After stopping a live watch, **Clear alerts** removes its alerts and stopped watch.
- **Trade Requests:** a separate movable overlay for buyer and seller whispers. It opens without pulling focus from the game, shrinks to a small dot when idle, expands for active trades and scrolls when many requests arrive. Drag the header to move it and use the lock to pin its position. Decline/Cancel only clears the request locally; older requests fade and clear automatically. Customize messages in Settings.
- **Trade Tracker:** follow requests from new to completed, invite/trade in one click, and track sales, costs and profit. A whisper from your other game or league switches over automatically.
- **Market & Exchange:** save searches, watch for new listings, view currency rates and trends, convert currencies and send bulk exchange offers.
- **Stash & Toolbox:** track stash value, use chat macros and stash regex presets, estimate crafting costs, and keep notes and a stopwatch.
- **Guides:** campaign routes and rewards for both games, plus map and waystone checks with stash regex copy.
- **Personal setup:** optional Path of Exile sign-in for direct hideout travel, compact settings sections and editable hotkeys.

---

## Hotkeys

These are the default desktop shortcuts:

| Shortcut | Action |
| --- | --- |
| `Shift + Space` | Show or hide the overlay |
| `Ctrl + D` | Price-check the hovered item |
| `Ctrl + Q` | Open Wiki / PoEDB lookup |
| `F5` | Travel to your hideout |
| `F9` | Exit to login (default macro) |

### Customizing hotkeys

1. Open **Settings → General → Hotkeys**.
2. Click the hotkey field you want to change (**Overlay toggle**, **Price check**, **Item lookup** or **Hideout teleport**).
3. Press the key combination you want — `Esc` cancels recording.
4. Click **Apply hotkeys**. **Reset defaults** restores the original bindings.

Duplicate bindings and reserved keys (`Ctrl+C`, `Ctrl+V`, `Enter`, `Esc`, arrows, `Alt+F4`, etc.) are rejected. Macro hotkeys are edited in **Toolbox**. The lookup chooser and overlay listing navigation also use number keys, arrow keys and `Enter`.

---

## Tips

- **Overlay behind the game?** Switch Path of Exile to Windowed Fullscreen or Windowed.
- **Hotkeys not working?** Run PoE Mirror Trader with the same administrator level as the game.
- **Trade whispers not appearing?** Check the game log path in **Settings → General → Overlay and Client.txt log**.
- **Need a fresh start?** **Settings → Data & about → Clear data…** resets local settings and saved data.

---

## Privacy

- No ads, telemetry, analytics or forced auto-updaters.
- Only uses your clipboard, game chat and the game's log file — no game memory reading or process injection.
- Optional sign-in is used only for Travel to Hideout and can be cleared by signing out.

---

## More information

- **[Feature guide](docs/FEATURES.md)** — full walkthrough of every screen.
- **Building from source or contributing?** See [Development](docs/DEVELOPMENT.md), [Architecture](docs/ARCHITECTURE.md) and [Contributing](CONTRIBUTING.md).

MIT licensed — see [LICENSE](LICENSE). Third-party attributions are in [NOTICE](NOTICE).
