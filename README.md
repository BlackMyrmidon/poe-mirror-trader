# PoE Mirror Trader

**Know what your loot is worth — a fast, local price checker and trade overlay for Path of Exile 1 & 2.**

PoE Mirror Trader is a free Windows companion for Path of Exile 1 and 2. Check prices in-game, compare live listings, handle trade requests, track sales and keep useful tools in one overlay. No ads, no telemetry, no popups.

> Unofficial fan project. Not affiliated with or endorsed by Grinding Gear Games.

![PoE Mirror Trader Price Check dashboard](docs/screenshots/price-check.png)

---

## Download

Get the latest version from **[Releases](https://github.com/BlackMyrmidon/poe-mirror-trader/releases)**:

- **Portable `.exe`** — just run it, no installation.
- **Installer `.exe`** — Start Menu and desktop shortcuts.

Live prices need an internet connection. Your settings and data stay on your PC.

> These builds are currently unsigned, so Windows SmartScreen may show a warning on first launch. Choose **More info → Run anyway** if you downloaded the release from this repository.

---

## Quick start

1. **Open PoE Mirror Trader** and choose your game and league in the top bar. PoE 1 and PoE 2 switch automatically when you check an item from the other game.
2. **Hover an item in Path of Exile and press `Ctrl + D`**. The overlay opens with the price check.
   - You can also copy an item with `Ctrl + C` and click **Paste clipboard**, or paste text into **Price Check → Edit text**. Use **Preview overlay** in the top bar to explore without launching the game.
3. **Read the estimate and listings**. Use **Whisper** to message a seller, **Travel** for Instant Buyout (optional sign-in), or **Seller** to open the seller on the official trade site.
4. **`Shift + Space`** shows or hides the overlay. Clicking back into the game hides it. Use the lock icon to pin the HUD open, or close the dashboard to keep the app in the system tray.

> Use **Windowed Fullscreen** or **Windowed** in Path of Exile so the overlay can show over the game. If the game runs as administrator, run PoE Mirror Trader the same way.

---

## What you can do

- **Price Check:** paste or copy items, compare live listings, adjust seller/age/price filters and affix ranges, use optional DPS/defence filters, copy to Craft of Exile, look up Wiki/PoEDB pages and open trade searches. Copy text is accepted in English, German, Spanish, French, Japanese, Korean, Portuguese, Russian, Thai and Traditional Chinese for both games. **Pin current item** compares the next checked item side by side (price, DPS/defence deltas and shared affixes). Rare and Magic equipment searches its general item class by default in both games (for example any Rare Staff rather than one exact base type); uniques and crafting bases keep the exact item type. Implicits and PoE 1 enchantments start unticked so you choose whether to narrow the search.
- **Leagues:** updates automatically on launch, game switch and focus. A new challenge league is selected when it launches; manually chosen Standard/Hardcore/Ruthless stays selected.
- **Price History:** save past checks, star items, compare repeated checks and re-check with one click.
- **Overlay:** price check, live alerts, trade actions and tools in a compact HUD. Use arrow keys to highlight a listing and Enter for its main action. After stopping a live watch, **Clear alerts** removes its alerts and stopped watch. **Compare** pins an item and compares it with the next price check.
- **Trade Requests:** a separate movable overlay for buyer and seller whispers. It opens without pulling focus from the game, shrinks to a small dot when idle, expands for active trades and scrolls when many requests arrive. Decline/Cancel only clears the request locally; older requests fade and clear automatically. Customize messages in Settings.
- **Trade Tracker:** follow requests from new to completed, invite/trade in one click, and track sales, costs and profit. A whisper from your other game or league switches over automatically. When a buyer or seller joins/leaves your area or replies, the active request advances automatically (`New whisper` → `Invited` → `Trading`) and shows timestamps, while manual buttons still work.
- **Market & Exchange:** save searches, watch for new listings, view currency rates and trends, convert currencies and send bulk exchange offers.
- **Stash & Toolbox:** track stash value, use chat macros and stash regex presets, estimate crafting costs, and keep notes and a stopwatch.
- **Guides:** campaign routes and rewards for both games, plus map and waystone checks with stash regex copy.
- **Personal setup:** optional Path of Exile sign-in for direct hideout travel, compact settings sections and editable hotkeys.

---

## A closer look

### Overlay HUD

![PoE Mirror Trader overlay HUD](docs/screenshots/overlay.png)

Press `Ctrl + D` in game for a price check, or use the overlay tabs for **Price**, **Alerts**, **Trades** and **Tools**. Edit affix ranges, start a live watch, whisper sellers and pin the HUD open when you want it to stay visible.

### Trade requests overlay

<p align="center">
  <img src="docs/screenshots/trade-requests.png" alt="PoE Mirror Trader trade requests overlay" width="430">
</p>

When a buyer or seller whispers you, the trade requests overlay opens without taking focus from the game. Drag the header to move it and use the lock to pin its position. Each button sends the matching chat command; **Decline** and **Cancel** only clear the request locally.

### Trade Tracker

![PoE Mirror Trader Trade Tracker](docs/screenshots/tracker.png)

Track buyer and seller whispers from new to completed, invite or trade with one click, and log sales to see revenue, cost, profit and margin. Use **Simulate whisper** to try the flow with sample requests.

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
- **Ctrl+D not opening the overlay?** Make sure Path of Exile is focused and run PoE Mirror Trader with the same administrator level as the game. You can still click **Paste clipboard** or **Preview overlay**.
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
