# PoE Mirror Trader — feature guide

This page describes what each part of PoE Mirror Trader does and where the deliberate boundaries are.

## Feature overview

| Capability | What PoE Mirror Trader 0.3 provides |
| --- | --- |
| PoE 1 & PoE 2 price checking | **Both games in one app**, with automatic game detection, standalone and Steam installs |
| Clipboard parser (advanced descriptions) | **Roll ranges, tiers, affix names, pseudo sums** |
| Pricing profiles | **Quick Price · Exact Match · Broad · Crafting Base** |
| Instant estimate | **Median of live listings + range + confidence + observed modifier factors** |
| Modifier impact | **Observed with/without listing comparison** |
| Trade-market live search | **Live Watch (15 s polling, chime + inline feed)** |
| Saved searches | **Per game + league** |
| Currency Exchange + 7-day trend | **Converter, market pulse and sparklines** |
| Official bulk exchange offers | **Live offers + whisper** |
| Unique / item price tables | **poe.ninja stash overviews for both games** |
| Trade tracker / whisper tools | **Pipeline + chat actions + profit ledger** |
| Stash tracker | **PoE 1 official API import; PoE 2 Price Check / manual tracking** |
| Campaign guide | **PoE 1 ten acts + PoE 2 six acts, checkable** |
| Map / waystone check + stash regex | **Profiles, custom rules and regex copy** |
| Stash regex presets | **Built-in presets + custom presets** |
| Macros / notepad / stopwatch | **Built-in `F5` hideout teleport, custom macros and overlay mini tools** |
| Magic items &amp; special classes | **Base-type resolution against the official item table, including PoE 2 `Coin` items such as `Prospero's Coin`** |
| Pseudo DPS / defence thresholds | **Grayed-out opt-in Physical DPS, Elemental DPS, Armour, Evasion Rating, Energy Shield and intrinsic Chance to Block filters derived from the item** |
| Seller modes | **In Person, Instant Buyout, Both and Any searches; Instant listings get Travel (with sign-in) or a Seller link to the seller's same-category/same-rarity listings** |
| In-game overlay | **Compact 4-tab HUD with editable affix ranges, quick 75-100% similar-item searches, `Ctrl + Q` Wiki/PoE2DB lookup and trade-site links** |
| Trade requests overlay | **Separate movable, lockable overlay for incoming and outgoing in-person requests with hideout travel, still-interested, thank-you, trade and completion actions plus independent opacity** |
| Ads / telemetry / upsells | **None** |
| Price-history charts | **7-day sparkline from poe.ninja; longer history not included** |
| OCR-based scanning (Well of Souls, Ritual, Logbooks) | **Not included (see limitations)** |
| Service Board | **Not included (see limitations)** |

## Price Check

1. Copy an item in-game (`Ctrl + C`, or `Ctrl + Alt + C` for advanced descriptions), press **Paste clipboard**, or press `Ctrl + D` in the desktop overlay. `Ctrl + D` and `Ctrl + Q` send the game's `Ctrl + Alt + C` advanced copy shortcut, so the item text includes tiers, affix names and roll ranges. You can also expand **Edit text** and paste manually.
   - **Craft of Exile export:** the **Craft of Exile** button in the item panel footer (and in the overlay action row) copies the advanced item text and opens `https://beta.craftofexile.com/?game=poe2` for PoE 2 (`https://www.craftofexile.com/?game=poe1` for PoE 1); paste into **Import an item**. If the current text looks like a plain Ctrl+C copy without modifier metadata or roll ranges, the app warns that Ctrl+D in-game gives a Craft of Exile-compatible copy.
   - After a search, the results header has **Open on PoE 1 / PoE 2 trade site** and **Copy link** buttons. They open the exact search URL for the current league and query (`pathofexile.com/trade/search/<league>/<id>` for PoE 1, `pathofexile.com/trade2/search/poe2/<league>/<id>` for PoE 2).
   - **Price history:** completed price checks from Price Check and the overlay are saved locally with estimate and search context (profile, seller mode, age filter, optional buyout price range). The **Price history** panel under the item panel supports text filtering, opening an entry (reloads it without adding a duplicate), **Re-check** to record a new snapshot, starring to pin the item and carry the star across all its snapshots, and clearing all history. Repeated searches for the same item within 2 minutes update the same entry; later checks or Re-check add a snapshot, and items with 2+ numeric snapshots show a small trend sparkline. History is capped at 300 entries; sample buttons and restoring an entry do not record history.
   - Under the item tooltip, **PoE Wiki / PoE2 Wiki**, **PoEDB / PoE2DB** and the class modifiers link (e.g. *Daggers mods*) open the matching item-type pages.
2. PoE Mirror Trader detects the game from the text (`Item Class:` → PoE 2, otherwise PoE 1). If the workspace is on the other game, it offers a one-click switch so the right league and exchange rates load.
   - **Magic item base types** are resolved against the official trade base-type table (`/api/trade/items`), restricted to the item’s own class/category (armour, weapon, accessory, jewel, flask, etc.), so prefixes/suffixes are not sent as part of the base type and suffix names cannot be mistaken for another item type. For example, `Hunter's Archon Crown of Convalescence` searches as `Archon Crown` with Magic rarity (not the gem base `Convalescence`), `Frosted Amethyst Ring of the Salamander` searches as `Amethyst Ring` with Magic rarity, and `Prospero's Coin - Intricate Sigils` (PoE 2 `Coin` class) searches as `Prospero's Coin` with Magic rarity and its matched modifiers such as `+1 Charm Slot`. Coin items link to their wiki, PoE2DB item page and Coin class page in `Ctrl + Q` lookups.
3. Modifiers are matched to the official trade stat table. Local defence and offence rolls on weapons/armour use the trade site's `(Local)` stat variants (for example `+# to maximum Energy Shield` on gloves uses `# to maximum Energy Shield (Local)`, while the same line on a ring uses the global stat). Advanced-description metadata such as `{ Prefix Modifier "Virulent" (Tier: 5) — Life }` supplies tier, affix and roll range; plain copies still work using section order.
4. **Pseudo filters** sum explicit-like modifiers into trade-site pseudo stats: total elemental resistance, total resistance, total life/mana/energy shield, total attributes. Implicits stay separate so they never inflate a pseudo threshold. Optional **Empty Prefix Modifiers** (`pseudo.pseudo_number_of_empty_prefix_mods`) and **Empty Suffix Modifiers** (`pseudo.pseudo_number_of_empty_suffix_mods`) rows are appended off by default for non-unique equipment/maps; ticking one searches immediately with `min: 1`, and you can edit the min box to require 2 or 3 open slots.
5. **Default filters** select every matched rolled prefix/suffix except implicits, which stay available but unchecked so the initial search stays broad; rune/augment customisations stay off/manual and pseudo sums remain available. High-value affixes (weight ≥ 26) are highlighted with a light transparent gold border/overlay instead of being the only ones selected. Weight only controls this highlight and the ordering-independent heuristic priority; Magic Coin affixes such as Tailwind/Stealth remain high-value. PoE 2 items with an `Item Class:` line search that general trade category instead of the exact base type (a Storm Dagger searches all Rare Daggers via `weapon.dagger`; ticking the Storm Dagger implicit narrows it to Storm Daggers).
6. Edit any `min`/`max` value directly; right-click a box to clear it. The **Apply changes & search** button appears when edits are pending.
7. **Profiles**
   - *Quick Price* — high-impact mods at ~85% of their rolls; no item-level constraint; uses pseudo sums.
   - *Exact Match* - every matched mod at its exact roll, item level and corruption state. Item quality is left out of every trade query/trade-site link; it is only used for displayed DPS/armour calculations.
   - *Broad* — top two mods at ~65%; ignores item level.
   - *Crafting Base* — base type only. PoE 1 searches `nonunique` bases with item level; PoE 2 keeps the item’s current rarity (normal/magic/rare) and item level.
8. The **estimate panel** shows the trimmed median, a 20th–80th percentile range, confidence, sample count and *what moves the price*. A factor above 1 means listings with that modifier were more expensive among the fetched listings; it is an observed association, not a guarantee.
   - **Adaptive currency display:** the main estimate and listing prices start from the selected Display currency and step down while the amount is below 1 — PoE 2: `divine → chaos → exalted → regal`; PoE 1: `chaos → exalted → alch` (starting from divine when divine is selected). For example, with PoE 2 display set to divine, `0.054 div` shows as **1.07 chaos**, `0.014 div` as **4.9 exalted**, and `0.0028 div` as **1.12 regal**. The low–high range uses the same currency as the main estimate, and the primary reference value (for example `≈ 0.014 div`) stays visible underneath.
   - **Seller modes:** the segmented control beside the pricing profiles switches between **In Person** (`online`), **Instant** (`securable`), **Both** (`available`, default) and **Any** (`any`). Both/Any searches can return a mix of listing types; each card shows **Whisper** for In Person and **Travel** (when signed in, else **Seller**) for Instant Buyout. Changing the mode re-runs the current search immediately. The overlay HUD has the same choice in its **Sellers** dropdown.
   - **Buyout price range:** the optional **Price** min/max fields beside **Listed** filter by `trade_filters.filters.price` (`option`, `min`, `max`), using the official trade-site currency options for the active game (Divine/Exalted/Chaos/Regal/Vaal/Alchemy/Mirror/etc. in PoE 2; Chaos/Divine/Exalted/Mirror/Alteration/Chance/Fusing/Scouring/GCP/Chromatic/Blessed/etc. in PoE 1) plus **Orb Equivalent** (the trade site's cross-currency equivalent option). Leave min or max blank for an open-ended range; press **Enter** or **Set** to apply, and **Clear** removes both bounds. Min above max or a negative value disables Apply with an inline message. The range is included in the trade-site link and saved in Price history with the profile/age/seller mode.
   - **Pseudo DPS / defence thresholds:** items with the relevant properties get extra **PSEUDO** rows at the bottom of the modifier list, grayed out and off by default: **Physical DPS** and **Elemental DPS** for weapons (combined average elemental damage × attacks per second), **Armour**, **Evasion Rating**, **Energy Shield**, **Runic Ward** and **Spirit** (the last two for PoE 2 only), and **Chance to Block** for shields/off-hands with intrinsic block. Hit damage is read from the clipboard's already fully modified `Physical Damage` / `Elemental Damage` / `Fire Damage` / `Cold Damage` / `Lightning Damage` values and multiplied by the displayed `Attacks Per Second`. In PoE 2 the shown physical damage already includes base + local flat physical + local % increased physical + the separate 20% more Physical from 20% weapon quality (1% more per quality for martial weapons); for example a Ritual Dagger (20–53 base, +18–37 flat, 165% increased, 20% quality) displays 121–286, giving avg 203.5 × 1.70 APS = 345.95 Physical DPS — quality is counted once, not doubled. Added elemental lines (3–80 lightning) give avg 41.5 × 1.70 = 70.55 Elemental DPS; Chaos Damage is excluded from both thresholds. Contributor lines read e.g. `121–286 phys (quality & mods incl.) × 1.7 APS = 345.95 DPS`. DPS keeps two decimals; Defence and block thresholds stay whole numbers and are floored so 100% still includes the item. The raw calculated value is shown in a gold `= value` badge and in the contributor formula (`= 345.95 DPS`), and the disabled row's min box previews that **same exact value** (`345.95`) rather than a profile-scaled number. Ticking a derived row fills that value into the min box (via `applyFilterUpdate()`) and immediately re-runs the search with the calculated threshold; unticking also re-runs the search without it. The 75–100% quick-range chips can loosen the threshold like other filters (85% gives 294 for 345.95) and 100% restores the full calculated value. The query uses `equipment_filters` on PoE 2 (`pdps`, `edps`, `ar`, `ev`, `es`, `ward`, `spirit`, `block`) and `weapon_filters` / `armour_filters` on PoE 1 instead of `stats`, and the **Open on trade site** link updates to the new query ID so the official site opens the same filtered search. Manual min/max edits still use Apply. Deflection and Stun Threshold have no official trade filter and are not derived.
9. **Listings** show converted prices, raw currency when it differs, seller status, age, item level, key modifiers and badges. Hover (wide screens) or use the chevron to inspect the full item tooltip. **Whisper** copies the official trade whisper in the browser, or sends it straight to game chat on desktop. Outgoing whispers are recorded in Trade Tracker. Instant Buyout listings show an **instant · gold-fee** badge and never show Whisper:
   - Signed in to pathofexile.com (Settings → Path of Exile account) and fetched while signed in: a gold **Travel** button sends the trade site's **Travel to Hideout** request for that listing; if the item is in demand it changes to **Travel anyway** for confirmation. A small **Seller** link icon opens the seller's same-category/same-rarity listings as a fallback.
   - Not signed in, or listings fetched before signing in: a **Seller** button opens that seller's listings filtered to the same item category and rarity on the official trade site (for example a blue One-Handed Sword shows their other Magic One-Handed Swords; a rare Dagger shows their other Rare Daggers), where the site's own **Travel to Hideout** action is available. Search again (or press Refresh) after signing in to fetch travel tokens for existing items.
10. Rate-limit headers from GGG are displayed as a compact budget chip. Search results are fetched in batches of 20; **Load more** adds the next 20 with a 30-second fetch cache.

### Currency items

Currency and stackable exchange items skip trade search. The estimate shows the live exchange value multiplied by stack size, the 7-day change, a sparkline, direct conversions (e.g. `1 div = 21.18 chaos`) and an **Open in Exchange** shortcut. The core Currency feed is checked first, then non-orb families are routed to their poe.ninja exchange category - for example `Perfect Essence of Battle` loads the PoE 2 **Essences** feed, while Runes, Fragments, Omens, Soul Cores, Uncut Gems, Lineage Gems and the other Exchange categories are searched too before reporting no rate found. PoE 2 **Wombgifts** (for example `Lavish Wombgift`) have Currency rarity but no poe.ninja exchange feed, so they are priced from normal trade listings using their exact type (`Lavish Wombgift`) and the `wombgift` trade category instead of showing an exchange-rate error. If an obscure currency is not on the exchange, the panel says so instead of showing a misleading trade search.

## Market

- **Name** matches unique and currency names (`Headhunter`, `Divine Orb`). **Base type** matches rare/magic/normal bases (`Sapphire Ring`, `Waystone`). Use category / rarity / item level / quality / price range to refine; the Price currency dropdown uses the same official trade-site Buyout Price options (including Orb Equivalent) as Price Check and the overlay.
- **Saved searches** are scoped to the current game + league and stored locally. Loading one restores the form and immediately runs it.
- **Live Watch** starts a server-side session that re-runs the search every 15 seconds, remembers seen result IDs, fetches only unseen listings (up to 10 per tick) and streams them to the UI over Server-Sent Events. New hits appear in the live feed with a `NEW` badge and an optional chime. Up to three watches can run at once; sessions stop automatically when no client is connected for 20 seconds, and are cleaned up on page/game/league changes.
- Polling was chosen over the private trade-site WebSocket because it works without trade-site cookies or browser sessions and stays comfortably inside search limits. One watch uses 4 searches/minute.
- Recent search results are kept in memory for the session so switching views does not lose context.

## Currency Exchange

- **Converter** uses the live Currency overview and supports any listed currency (including cross-rates through the league primary). Quick amount chips: 1, 10, 100, 1000.
- **Market pulse** lists the three best and three worst 7-day movers in the current category, with minimum liquidity filters.
- **Tables** show primary and converted prices, 24-hour volume, sparkline, 7-day change, filtering and sorting. Categories include Currency, Fragments, Essences, Runes, Oils, Scarabs, Divination Cards and more (game-specific lists come from `NINJA_CATEGORIES`). Unique and stash-priced item categories use the stash overview endpoint.
- **Bulk offers** call the official bulk exchange with one `have` and one `want` currency. Offers are ranked by rate; enter how much you want to give to see the effective amount received, including stock limits. **Whisper** uses the seller-specific whisper returned by GGG, filled in with the offer amounts.

## Trade Tracker

- On desktop, appended `Client.txt` lines containing `@From` / `@To` are parsed. Standard trade whispers and bulk exchange whispers are supported; ordinary chat is ignored. Only newly appended lines after launch are read.
- **Standalone and Steam, both games at once:** every existing `logs\Client.txt` for Path of Exile 1 and Path of Exile 2 is watched simultaneously — standalone defaults, Steam’s default library and any custom Steam library listed in `libraryfolders.vdf`. On a machine with both standalone and Steam installations, all four logs are tailed, so whispers are captured no matter which client launched. Logs created later are picked up within ~5 seconds. A custom path in Settings replaces auto-detection with that single file.
- Browser preview: use **Simulate whisper**, **Paste whisper**, or send a whisper from a listing to populate the tracker. **Simulate whisper** cycles through both incoming buyer whispers (`@From`) and outgoing seller requests (`@To`); generated offers carry `sample: true` and display a **SAMPLE** badge plus a faint diagonal watermark in Trade Tracker and the trade overlay so test requests are distinguishable from real whispers.
- **Automatic workspace switch:** when a new trade whisper arrives for the other game or league (for example a PoE 1 buyer while the workspace is on PoE 2), the active game and that game's league switch to the offer's game/league so the Trade Tracker and its trade overlay show the request immediately. The dashboard, HUD overlay and standalone trade overlay stay in sync through shared storage events.
- Pipeline actions send exactly one chat command per click/keypress:
  - `New` → **Invite** (`/invite buyer`) or **Hideout** (`/hideout buyer`)
  - `Invited` → **Trade** (`/tradewith buyer`) or **Hideout**
  - `Trading` → **Mark sold**
  - **Sold** skips the remaining steps and records the sale immediately
- **Cost basis** is optional and entered in the display currency. Marking an incoming buyer as sold writes a ledger entry (`revenue − cost = profit`, margin). Outgoing purchases can be marked bought without touching the sales ledger.
- **Log sale** records manual sales with quantity, revenue and cost in any supported currency.

## Trade Requests Overlay

A separate always-on-top overlay window handles manual in-person trade requests while you play. A new incoming or outgoing trade whisper (including direct whispers from the official trade site captured through `Client.txt`) automatically opens the overlay without taking focus from the game; new offers added by the app also open it. You can also toggle it from **Trade Tracker -> Trade overlay**, the main overlay's **Trades** tab, or the tray menu (**Toggle trade overlay**).

- **Incoming requests (you are the seller):** **Invite** (`/invite buyer`), **My Hideout** (`/hideout`), **Still interested?** (`@buyer are you still interested?`), **Trade** (`/tradewith buyer`), **Mark sold** (completes the request and records the sale in the ledger), **Thank buyer** (`@buyer ty`, once, after completion) and **Decline/Dismiss**. Completed requests remain visible for the thank-you until dismissed.
- **Outgoing requests (you whispered a seller):** **Seller Hideout** (`/hideout seller`), **Still available?** (`@seller is the {item} still for sale?`), **Whisper again** (resends your original trade whisper unless a custom template is set), **Trade**, **Mark bought**, **Thank seller** after completion and **Cancel/Dismiss**.
- **Custom message templates:** Settings -> **Trade message templates** edits the chat line for every message-sending action: Invite buyer, My Hideout, Seller Hideout, Trade with player, Still interested? (incoming), Still available? (outgoing), Thank buyer, Thank seller and Whisper again. Supports `{player}`, `{item}`, `{price}`, `{league}` and `{original}`; blank fields fall back to defaults, blank Whisper again resends the original whisper, and **Reset messages** restores all defaults. Templates are stored in the shared settings and apply immediately in the overlay.
- **Moving and locking:** drag the header to move the window; its position is saved in the desktop host config and restored next launch. The lock button pins it in place (the window cannot be dragged and the header stops acting as a drag handle) without hiding it on blur. Settings has a matching **Lock trade overlay position** toggle.
- **Dot / full display:** when there are no active requests, the window shrinks to a compact, transparent light-green dot with a yellow concentric center. Active incoming or outgoing requests (`new`, `invited`, `trading`) automatically expand the full overlay; once none remain (completed, declined, dismissed, cleared or expired) it returns to your saved toggle state (`tradeOverlayDisplay`: `dot` / `auto` -> dot when idle, `full` -> always full). Click the dot to expand manually; the header minimize button returns to the dot when idle and is disabled while active requests keep the overlay expanded. The native window resizes between the 42x42 dot and the 392 px full card.
- **Independent transparency:** Settings -> **Trade overlay opacity** (40-100%) affects only this overlay and is stored separately from the main price-check overlay opacity. When the manually expanded full overlay is unfocused and empty, its effective opacity drops very low (15%); the dot keeps its own translucent green/yellow look at 25% opacity (55% on hover). Non-latest requests older than 5 minutes fade to 30% opacity; the newest request stays full until 10 minutes, then fades to 30% as well. Any visible request older than 20 minutes is auto-dismissed by a 15-second ticker. The window auto-sizes to its request list.
- **Decline / Cancel** closes the request locally (sets status declined) without sending or copying any chat message; Dismiss only hides a completed request from the overlay.
- Sending a chat command from this overlay briefly hides it so focus returns to the game, sends the command, then restores the overlay without stealing focus back. When the game is not running/focused, the command is copied to the clipboard as a safe fallback.
- Only active requests plus newly completed ones (`completedAt` set) are shown; older Trade Tracker history, declined requests and dismissed completed requests stay out of the overlay while remaining in Trade Tracker.
- Action confirmations (declined, cancelled, dismissed, sold, message sent/copied) appear **below the overlay card** instead of floating over its buttons. The native trade overlay window expands and shrinks automatically to keep the card and toast notification area visible.

## Stash Tracker

- Summary cards: estimated value in display and primary currency, total item count, top holding and share of stash.
- **Load sample stash** populates a realistic set for either game.
- **PoE 1 official import:** enter account name, paste `POESESSID`, choose a tab and import. The backend calls the official `character-window/get-stash-items` endpoint, then values currency, divination cards, scarabs, essences, fragments, omens, fossils and uniques using cached poe.ninja category overviews. Rare/magic rolls and gems are skipped (the public API doesn’t expose their mods), and the UI reports how many items were valued vs skipped. Importing the same tab replaces its previous snapshot.
- **PoE 2:** no public stash API exists. Add items from Price Check (**Add to stash**), enter them manually, or keep the sample. Currency rates refresh automatically.
- Credentials: `POESESSID` stays in the form’s React state, is forwarded only to pathofexile.com via the local backend for that one request, and is never persisted or logged. Account name is remembered locally for convenience.

## Campaign Guide

- PoE 1: all ten acts with hub, level band, act boss, summary, 7–13 checkable steps and permanent reward checklist.
- PoE 2: all six acts of the 1.0 full-release campaign (area levels 1–64, act bosses, Spirit skulls, resistance rewards, Weapon Set points, optional steps) plus a permanent rewards table.
- Progress is stored per game. Each act has **Mark act complete** / **Unmark act** and a progress ring; **Reset progress** clears the current game only.

## Map & Waystone Check

- Rules are readable regular expressions grouped as danger tiers (`T1` annoying, `T2` dangerous, `T3` deadly) or `Reward`. PoE 1 and PoE 2 rules are kept separate so e.g. PoE 2 waystone critical hits get their own T3 rule.
- Profiles:
  - **XP / Leveling** — all dangers plus density/XP/reward highlights.
  - **Currency** — all dangers plus quantity, rarity, pack size, rare packs and league mechanics.
  - **Safe run** — only dangerous modifiers.
- Properties such as `Item Quantity`, `Item Rarity` and `Monster Pack Size` are evaluated separately from modifier lines.
- **Stash regex** joins the matched stash tokens with `|` (capped at 240 chars) and copies with one click.
- **Custom rules** let you flag build-specific lines (`cannot leech`, `reduced aura effect`, …) with your own tier. Invalid regexes are rejected with an explanatory toast and are not saved.

## Toolbox

- **Chat macros:** label, chat text and optional global hotkey. Default macros include `/hideout` (F5), `/exit` (F9), `@last ty`, `/invite @last`, `/tradewith @last`, `/hideout @last` and `/kick @last`. Hotkeys are registered through the desktop shell and are active only while the game is focused. `@last` is replaced by the last whisper partner when typing into chat.
- **`F5` hideout teleport** is also built into the desktop shell (Settings → *Hideout teleport*), independent of saved Toolbox macros. Pressing it while the game is focused sends `/hideout` once in chat; when the overlay is open over the game it hides first and restores focus before typing. If the overlay was opened from the dashboard or a browser, it only copies `/hideout` and never injects keys into another window.
- **Stash search presets:** dump-tab and map/waystone-rolling regexes per game, click to copy, plus user-saved presets.
- **Notepad:** persistent local text with copy/clear.
- **Crafting cost calculator:** add materials from the current league's live exchange overview, set expected attempts and an optional sale value; shows cost per attempt, expected total cost, expected profit and margin in your display currency.
- **Stopwatch:** start, pause, reset; also available in the overlay Tools tab.

## Overlay HUD

- **Overlay controls:** the HUD header has a collapse/expand button (Settings can also enable **Start overlay collapsed**) and, in the desktop app, a lock-open button. Locking keeps the overlay visible even when you click the game or another window (it ignores the hide-on-blur setting) while leaving the whole HUD fully interactive; click the lock button again to unlock. Clicking the overlay still works normally, and hiding the overlay also unlocks it. Settings → Overlay and Client.txt log has opacity (60–100%) and scale (85–115%) sliders that apply live, plus a separate **Trade overlay opacity** slider and lock toggle for the trade requests overlay. Settings is split into **General** and **Data & about** tabs; General has compact **Pricing & account**, **Overlay & messages** and **Hotkeys** section tabs to keep each page short, and the Hotkeys section tucks the full reference table behind a collapsible **All hotkeys** summary.
- **Price:** check the clipboard, paste text, cycle through the built-in **Sample** items (Rare Ring, Unique Belt, Currency), use **Craft of Exile** to copy the advanced item text and open `beta.craftofexile.com`, view the compact estimate (range, reliability, up to two modifier factors) and the three cheapest listings with their action buttons. Listings support keyboard selection with Up/Down and Enter for the primary action, plus a posted-age tooltip and an expanded Instant Buyout gold-fee line. The **Sellers** dropdown in the action row switches between **In Person**, **Instant**, **Both** (default) and **Any** and re-runs the search immediately. The **Listed** dropdown hides listings older than `1h`, `3h`, `12h` (default), `1d`, `3d`, `7d` or ignores age with **Any**. The compact **Price** min/max fields with the official price-currency dropdown apply an optional buyout floor/ceiling (`Enter` or **Set**; **Clear** removes it) using the same trade-site price filter as Price Check. In Person listings show **Whisper**; Instant Buyout listings show a gold **instant** badge and either **Travel** (when signed in and token-ready) with a small **Seller** fallback icon, or **Seller** (opens that seller's same-category and same-rarity listings on the official trade site for **Travel to Hideout**). Estimates and listings use the adaptive currency ladder (for example PoE 2: `divine → chaos → exalted → regal`), so a small price shows as `1.07 chaos` or `4.9 exalted` instead of `0.054 div`; the primary value is shown below. **Watch** starts a 15-second Live Watch for the checked item; new listings chime and populate **Alerts**. Below the listings, **Open on trade site** opens the exact search on the official PoE 1 or PoE 2 trade site and **Copy link** copies it.
- **`Ctrl + Q` lookup chooser:** pressing `Ctrl + Q` while playing copies the hovered item and opens a compact chooser instead of a price check. Magic item display names are first resolved against the trade base-type catalog within their item class (for example `Tyrannical Hexed Blade of Assimilation` -> `Hexed Blade`), while the chooser shows a short resolving state. It lists the **community wiki page for the item type** (`poe2wiki.net/wiki/<Base_Type>` for PoE 2, `poewiki.net/wiki/<Base_Type>` for PoE 1), the **item page on PoE2DB / PoEDB** (`poe2db.tw/us/<Base_Type>`, `poedb.tw/us/<Base_Type>`) and — when the item class is known — the **class modifiers page** (`poe2db.tw/us/Daggers#ModifiersCalc` for daggers, `poedb.tw/us/Rings#ModifiersCalc` for rings, etc.). PoE2DB pages without a modifier calculator (body armours, helmets, gloves, boots, shields, jewels, flasks, waystones, tablets) are linked without the anchor; currency and gems show the wiki and item pages only. Press `1`–`3` or click an option to open your browser; `Esc` closes the chooser. With the HUD already open, `Ctrl + Q` or the **Lookup** button next to the item name looks up the item on screen. The same links are listed under the tooltip in Price Check.
- **Affix ranges (similar-item search tuning):** every modifier matched to a trade stat appears under the item, enabled filters first, with tier / `PSEUDO` / `IMPLICIT` tags. Each row has a tick box and two numeric boxes (`min` – `max`). Implicit modifiers stay grouped at the **top** of the list with a divider before explicit/pseudo filters, but start **unchecked** by default. In Price Check and the overlay, filters appear in the same order as the clipboard. Matched modifiers otherwise follow the **same order as the clipboard/item tooltip** (weights only decide which checkboxes start enabled, not row order), with pseudo sums after the item’s modifiers. Derived DPS / defence / Chance to Block rows and the optional **Empty Prefix Modifiers** / **Empty Suffix Modifiers** rows appear at the bottom grayed out with a dashed border and off by default, separated from the other modifiers by a divider; tick one to activate it and search immediately. The 75–100% chips scale DPS/defence minimums like other numeric filters but leave open-slot minimums untouched. All matched affixes are shown at once — there is no inner list scrollbar, and the HUD grows to fit a full six-affix item plus its implicit and pseudo sums and the opt-in thresholds (only the whole HUD scrolls if the monitor’s work area is unusually short).
  - Editing any box clears the active percentage chip and marks the panel as edited; **Apply & search** (or pressing Enter in a box) re-runs the query with those bounds. Blank min means no lower bound; blank max means no upper bound. Right-click a box to clear it.
  - Quick buttons **Within 75% / 80% / 85% / 90% / 100%** set every numeric affix minimum to that percentage of the item’s rolled value (pseudo sums use a straight percentage; discrete values such as `+1 to Level of all Skill Gems` stay exact) and immediately search again. `100%` means exact rolled values.
  - Ticking a previously excluded affix fills a minimum from the active/current tolerance (85% fallback) if its boxes are empty; pseudo sums restore their rolled value and derived pseudo thresholds restore their calculated value; pseudo filters can be included or excluded like explicit mods.
  - **Watch** is disabled while edits are unapplied, so a live search always reflects the ranges shown. Retrying a failed search keeps the edited ranges instead of resetting them.
  - Overlay searches always use an affix-capable profile: if the default profile in Settings is *Crafting Base*, the overlay falls back to *Quick Price* so the range editor is available.
- **Alerts:** active overlay watches and their feed.
- **Trades:** active whispers for the current league with Invite / Hideout / Trade / Sold / Decline actions. Overlay and dashboard tracker state stay in sync via localStorage events.
- **Tools:** quick currency converter, stopwatch, quick macro buttons, and a shortcut to open the matching full-app view.
- The overlay is a separate transparent, frameless, always-on-top window positioned along the right edge of the display under the cursor. It hides when it loses focus (configurable). The renderer never receives Node access.
- In the browser, **Preview overlay** renders the same HUD over a simulated game scene so you can explore it without launching Electron.

### Taskbar, tray and restarting

- The dashboard is a normal taskbar window with the PoE Mirror Trader icon. **Closing it hides it to the system tray** (notification area) instead of leaving a hidden process with no icon.
- **Click the tray icon** (or launch PoE Mirror Trader again) to reopen the dashboard. Right-click for **Open PoE Mirror Trader**, **Toggle overlay**, **Toggle trade overlay** and **Quit PoE Mirror Trader**.
- A second launch never starts a duplicate: it restores the already-running dashboard.
- If the tray icon cannot be created (for example, on a stripped-down desktop session without a system tray), the app falls back to quitting when its windows close.
- To fully exit, use **Quit PoE Mirror Trader** in the tray menu (or end the process from Task Manager if the tray is unavailable).

## Settings

- Per-game display currency, default pricing profile, compact listings, live-watch chime, reduced motion.
- Overlay toggle key, price-check key, item lookup key (`Ctrl+Q`), hideout teleport key (`F5`), optional manual `Client.txt` path, auto-detection toggle, hide-on-blur toggle, separate trade overlay opacity (40-100%), trade overlay display (Auto / Dot / Full), trade overlay position lock and editable trade overlay message templates.
- **Path of Exile account (desktop):** Sign in opens the official `pathofexile.com/login` page in a dedicated window; after sign-in the account name is shown, with Refresh and Sign out. The isolated session is used only for Instant Buyout hideout tokens and Travel requests, never exposed to the renderer, and cleared on sign-out.
- Desktop shell status, log detection status, cache entry count, refresh exchange rates, open overlay, and a two-step **Reset local data**.
- About section with data sources, credits and version.

### Direct Travel to Hideout

- Requires the desktop app and a signed-in pathofexile.com account in **Settings → Path of Exile account** (email/password entered only on the official login page; the app never sees your password).
- Listing fetches made while signed in include the session so GGG returns a `hideout_token` for each Instant Buyout entry (`hideoutReady` on the card, token kept in main-process memory only). Cached fetches are namespaced per sign-in generation and tokens are cleared on sign-out or account switch.
- **Travel** sends one `POST /api/trade2/whisper` (or `/api/trade/whisper`) with `{ token }` and the session cookie — the same request as the trade site's **Travel to Hideout**. It is never retried automatically. In-demand replies return a `continue` confirmation token, which the next click sends as **Travel anyway**.
- Typical errors shown in a toast: character must be online / in the league, listing or seller gone, expired token or session (sign in again and refresh), trade-site rate limit, or no answer in time (check in game before clicking again).
- The game client must be running and logged in; the Seller fallback link is always available on Instant Buyout cards.

## Deliberate boundaries & limitations in 0.4

| Topic | PoE Mirror Trader 0.4 | Why / what would be needed |
| --- | --- | --- |
| Instant rare pricing | Live-listing median + observed modifier factors | No public historical-sale dataset; the UI shows its evidence instead of hiding it behind an opaque model. |
| OCR / screenshot scanning | Not included | Needs robust capture + per-patch icon models; this is a separate image-recognition feature. |
| Service Board | Not included | Needs a moderated backend, provider accounts and reputation. |
| Live search transport | 15 s polling + SSE | Reliable without trade-site cookies; below the rate-limit budget; WebSocket could be an opt-in later. |
| PoE 2 stash import | Manual / Price Check tracking | GGG does not expose a public PoE 2 stash API. |
| Multi-language parsing | English only | The parser is text-pattern based and can be extended with per-language section labels and stat tables. |
| Price history beyond 7 days | 7-day sparkline | poe.ninja overview endpoints expose the 7-day sparkline; longer history needs a local snapshot recorder. |
| Login-required features | Not included | Private leagues can still be queried when the league ID is entered/selected; trade-site login cookies are intentionally not handled. |
