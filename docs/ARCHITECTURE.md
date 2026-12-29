# PoE Mirror Trader — architecture

PoE Mirror Trader is a single repository with four cooperating parts:

1. `src/core` — pure TypeScript domain logic (no React, no Node APIs).
2. `src/` — React renderer (dashboard + overlay HUD).
3. `server/` — local Node HTTP service, exposed under `/api/*`.
4. `electron/` — desktop shell that embeds the server, manages the overlay window, global hotkeys and `Client.txt`.

The web preview runs the same renderer and server through Vite middleware, so every feature can be developed and tested in a browser except native overlay/hotkey/log integration.

## Request flow

```
Renderer (browser or Electron)
   │  fetch('/api/...') or EventSource('/api/live/:id/events')
   ▼
server/api.ts ──► trade.ts / ninja.ts / live.ts / stash.ts
   │                    │
   │                    ├─► www.pathofexile.com/api/trade*   (search, fetch, exchange, stats, leagues)
   │                    └─► poe.ninja/poe{1,2}/api/economy/*  (exchange + stash item overviews)
   ▼
In-memory cache (TTL + stale-while-error + single-flight)
```

### Why a local Node service instead of calling upstream APIs from the browser?

- CORS: GGG and poe.ninja do not allow arbitrary browser origins.
- A single place for caching, request de-duplication, timeouts, retries and friendly error translation.
- Bot/Cloudflare protection: the Node `https` client sends stable browser-like headers and can be swapped for a cookie-backed client later without touching the UI.
- Desktop and web preview share exactly the same code path.

### HTTP client (`server/http.ts`)

- Uses Node’s `https` module (not `fetch`), IPv4 first with a fallback retry, 20 s default timeout, one automatic retry for transient network errors.
- Sends browser-like `User-Agent`, `Accept` and `Accept-Language` headers for GGG; a descriptive `PoEMirrorTrader/0.2` agent for poe.ninja (per their API guidelines).
- GGG non-2xx responses are translated: 429 becomes `Trade site rate limit: …`, 400 becomes `Trade search was rejected: …`, HTML/challenge pages become a bot-check hint. The original upstream status is preserved in `upstreamStatus`.
- `parseRateLimit()` parses `x-rate-limit-ip` and `x-rate-limit-ip-state` headers into up to two rules (`used / max / windowSeconds / retrySeconds`) for the UI badge.

### Caching (`server/cache.ts`)

| Key | TTL | Stale fallback |
| --- | --- | --- |
| Trade leagues | 10 min | — |
| Trade stat table per game | 24 h | 7 days |
| poe.ninja economy overview per game/league/category | 5 min | 30 min (marked `stale`) |
| Listing fetch chunk (`game:queryId:ids`) | 30 s | none |

`getOrSet` de-duplicates concurrent loads (single-flight), bounds the store to roughly 400 entries, and can return a stale value when the upstream loader fails. `force=1` (used by the Refresh buttons) bypasses the fresh-hit fast path.

### API routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Version, desktop flag, cache size, last rate-limit info |
| GET | `/api/leagues?game=` | Trade leagues, falling back to poe.ninja economy leagues |
| GET | `/api/ninja/economy?game=&league=&category=&force=1` | Normalized `exchange` or `items` overview |
| GET | `/api/trade/stats?game=` | Normalized trade stat table (`id`, `text`, `type`) |
| GET | `/api/trade/items?game=` | Official base-type catalog from GGG `/data/items` (flat list + groups such as `armour`, `weapon`, `gem`; 24 h cache, used for Magic item resolution) |
| POST | `/api/trade/search` | `{game, league, query}` → `{id, total, result, complexity, rateLimit}` |
| POST | `/api/trade/fetch` | `{game, ids, queryId}` → normalized listings (chunks of 10, max 30, partial results on later failures) |
| POST | `/api/trade/exchange` | `{game, league, have:[id], want:[id]}` → normalized bulk offers |
| POST | `/api/stash/poe1` | `{accountName, league, tabIndex, poesessid}` → normalized tab + item list |
| POST | `/api/live/start` | Starts a Live Watch; forces `status.option = "securable"` for the underlying search |
| GET | `/api/live/:id/events` | SSE stream: `hello`, `listings`, `error`, `stopped` |
| DELETE | `/api/live/:id` | Stops a watch |
| GET | `/api/live` | Lists active sessions |

Bodies are capped at 1 MiB. Inputs are validated (game, league length, category membership, currency lists capped to 5). Upstream URLs are never accepted from the client.

## Domain logic (`src/core`)

### Item parser (`itemParser.ts`)

- Splits normalized clipboard text into `--------`-delimited sections.
- Header: optional `Item Class:`, `Rarity:`, name/base lines. Rarity mapping covers Normal, Magic, Rare, Unique, Currency, Gem, Divination Card, Quest Item.
- Section classifiers, in order:
  1. `Requires:` / `Requirements:` block → requirements.
  2. Flag-only blocks → corrupted, mirrored, split, unidentified, fractured, synthesised, foil, influences, sanctified.
  3. Property blocks → item level, quality, sockets/links, stack size, map/waystone tier, area level, gem level, etc.
  4. Currency/divination/quest blocks → flavour/usage text (never modifiers).
  5. Modifier blocks → lines with `{ … }` metadata, trailing annotations such as `(rune)`/`(implicit)`, and roll ranges like `79(70-79)` or `103(101-110)%`.
- Untagged modifier blocks fall back by section order (a plain copy with two blocks is implicit + explicit; with three blocks enchant + implicit + explicit; four or more → enchant, implicit, … crafted). Metadata and explicit tags always win.
- `ParsedMod` keeps cleaned text, raw line, kind, tier, affix, positive first value, all numbers and roll range × 2.
- Category inference combines `Item Class` with base-type heuristics for PoE 1.

### Stat canonicalization and matching (`stats.ts`)

- `canonicalStatText()` strips tags/ranges/parentheses/signs, converts numbers to `#`, lowercases and normalizes whitespace. Both trade stats and item lines go through it.
- `buildStatsIndex()` caches indexes per stats array (WeakMap).
- `resolveStat()` prefers the modifier domain matching the source (`implicit`, `explicit`, `crafted`, `fractured`, `rune`, `enchant`, `desecrated`, …), then other real domains, never `pseudo`. `(Local)` candidates are preferred on weapons and avoided elsewhere.
- Explicit-like kinds (`explicit`, `crafted`, `fractured`, `desecrated`) contribute to pseudo rules. Implicits and runes are not summed into pseudo thresholds because the trade site’s pseudo stats do not count them the same way.
- Pseudo rules: total elemental resistance, total resistance (when chaos is present and replaces total elemental), all elemental resistances, total chaos resistance, total life/mana/energy shield, total attributes, individual attributes, total strength/dexterity/intelligence.
- Weighting heuristics decide the **default enabled set**:
  - +levels to skills, total elemental resistance, life, movement speed, attack/cast speed, crit, added/increased damage, ES, spirit, mana etc.
  - `statWeight()` is heuristic: static pattern weights plus a small roll-value bonus (`min(roll,20)*0.05`) and a roll-tier bonus (T1 +10, T2 +7, T3 +4; genuinely low-impact T1 mods stay below threshold). For weapons, weighted style signals classify attack vs caster: attack weapons boost local physical/added damage (multiple elemental flat rolls get a further lift) and suppress spell/cast mods; caster weapons (`Wands`/`Sceptres`/`Staves`/`Rune Daggers`, or spell-skill-level/spell-damage/cast-speed/minion-heavy rolls) boost cast speed, spell damage, added spell damage and levels while capping attack-only mods at 22. Rune/augment modifiers are swappable customizations and are capped at weight 10 after all bonuses; they never auto-enable (including on Magic items) and the fallback prefers rolled affixes over them. Auto-enable threshold is weight ≥ 26; Quick enables up to 5 filters, Broad up to 2. Pseudo filters with weight ≥ 52 are enabled first and shadow their explicit contributors. Explicit filters with low weight remain available but do not over-constrain the query.
  - `Exact` enables every matched explicit filter at exact rolls and disables pseudo sums. `Crafting` returns no stat filters.
- Suggested minimums: 85% of roll for Quick, 65% for Broad, exact for Exact; small/discrete values (`≤ 3`, +levels, additional projectiles etc.) are not reduced. Pseudo sums use 90% / 72% / 100%.
- `toleranceMinimum(filter, percent)` and `applyTolerance(filters, percent)` power the overlay’s quick similar-item buttons. They clamp the requested percentage to 1–100, reuse the discrete-value rules for explicit rolls, scale pseudo sums directly, clear `max` bounds, and return new objects without mutating the previous filter list. At 100% every numeric filter uses its exact rolled value.

### Trade query builder (`tradeQuery.ts`)

- `buildTradeQuery(item, filters, opts)`:
  - Unique → `name` + `type`, rarity `unique` (`uniquefoil` for PoE 2 foil).
  - Rare/magic/normal → `type` + current rarity. Crafting base → `nonunique` for PoE 1, current rarity for PoE 2.
  - Currency/card/gem/map etc. → `type` + trade category option.
  - Quick/Broad: no item-level constraint. Exact/Crafting: `ilvl.min = item.itemLevel`.
  - Quality ≥ N for gems (and equipment in Exact / Quick when ≥ 15%). Gem level `min` for gems.
  - Exact: `corrupted = true|false`; never sets other hidden filters.
  - Enabled stat filters become one `{type:"and", filters:[{id, value:{min,max}}]}` group; other filters are not sent.
  - Price currency/range written to `trade_filters.filters.price`.
- `buildMarketQuery(form)` is a separate, straightforward mapper for the Market view.

### Pricing (`pricing.ts`)

- `priceListings()` converts each listing to primary and display currency.
- `estimateFromListings()`:
  - Drops lowest 10% (n ≥ 8) and highest max(1, 5%) (n ≥ 10).
  - Median = estimate; 20th/80th percentile = range; IQR/median + sample size → reliability (`high`/`medium`/`low`) and a 0–100 confidence score.
  - Modifier impact: for each candidate filter, split valid listings by presence of that canonical modifier in explicit/fractured/crafted lines and require at least 3 on each side, compute median ratio, clamp to 0.05–20, sort by |log factor|, keep 6. Pseudo filters match any of their contributing canonicals.
- `estimateFromExchange()` multiplies the live exchange `primaryValue` by stack size with a ±7% spread range and reliability derived from 24 h volume.
- `format.ts` owns conversion through league rates and exchange items, aliases, formatting and currency labels.

### Whisper parsing (`whisper.ts`)

- Standard trade whisper, bulk exchange whisper (`@From`), outgoing (`@To`), generic whisper and plain chat fallback.
- Builds offers with league, buyer, item, amount, currency, raw message, status and source.
- `fillBulkWhisper(template, getAmount, getWhisper, payAmount, payWhisper)` mirrors the trade API placeholder convention (`{0}` = item you buy, `{1}` = item you pay with).
- `defaultMacros()` provides the macro set used by Toolbox and the overlay.

### Map rules (`mapCheck.ts`)

- `MAP_RULES` is a data array of regex source strings, labels, severities, kinds (`danger`, `xp`, `currency`) and stash tokens. IDs for PoE 1 rules start with `poe1-`, PoE 2 rules with `poe2-`; the analyzer excludes the other game’s rules.
- Profiles filter reward kinds; danger rules are always active. Property-based rewards (quantity/rarity/pack size) are evaluated from parsed properties.
- The analyzer returns per-mod results, verdict, counts, and a stash regex. Custom rules are appended as `danger`.

### Campaign data (`campaign.ts`)

Plain data for ten PoE 1 acts and six PoE 2 acts. Steps carry optional boss, reward, optional and note fields. PoE 2 acts 1–6 reflect the 1.0 full-release campaign (levels 1–64, Ziggurat Refuge after the Beast). PoE 1 acts follow the classic 1–70 route. This is planning content and can be edited without touching UI code.

## Renderer state

- **`AppContext`** — active view, game, per-game league, leagues fetch, currency overview (exchange rates), settings, toasts, overlay preview state, exchange focus.
  - Settings are persisted in `localStorage` under `exileTrader.v1.*`; stored settings merge with defaults so new fields never break old configs. Nested `displayCurrency` and `tradeMessageTemplates` objects are merged key-by-key in both reads and updates so partial/older stored settings keep defaults.
  - **Price-check history** (`src/lib/history.ts`) is persisted under `exileTrader.v1.priceCheck.history` with optional `priceMin`/`priceMax`/`priceCurrency` context (opening an entry restores the range; old entries without these fields still load), capped at 300 entries (oldest unstarred trimmed first). Rapid searches for the same item signature (game + league + raw text hash) within 2 minutes consolidate into one entry; older checks, explicit Re-check or forced snapshots append new entries. Starring applies to every snapshot of that signature and carries into future checks. Dashboard and overlay windows stay in sync via a custom window event plus the cross-window `storage` event.
  - Overview reloads when game or league changes; results are tagged with game/league so stale data is never converted with another league’s rates.
- **`PriceCheckContext`** — persists the current price-check session across view switches: raw text, parsed item, profile, listing type, optional buyout price range (`min`, `max`, official trade currency or `equivalent`), filters, unmatched mods, raw listings, query ID, total, rate limit, dirty flag. Derived values (`priced`, `estimate`, currency match) are recomputed from the live overview/display currency, so changing display currency or waiting for rates updates everything automatically without another request.
  - Stats and the base-type catalog are cached per game in module maps with single-flight. Before building a query, Magic items are passed through `withResolvedBaseType()` (`core/baseTypes.ts`): candidates are restricted to the API item group matching the clipboard `Item Class` (PoE 1 copies without a class line search all magic-capable equipment groups, excluding gems, currency and cards), then the longest official base type in the Magic display line wins (`Frosted Amethyst Ring of the Salamander` → `Amethyst Ring`, `Prospero's Coin - Intricate Sigils` → `Prospero's Coin`, `Hunter's Archon Crown of Convalescence` → `Archon Crown` in the `armour` group, ignoring the longer gem base `Convalescence`). If the grouped catalog is unavailable, a flat list still falls back to longest-match resolution. The parser also normalizes any PoE 2 `Coin` item to `Prospero's Coin` immediately, so it works even if the base-type fetch is unavailable. The overlay path uses the same helper and loader.
  - Every async run uses a token to ignore out-of-order responses.
  - The first sample loads only when the Price Check view is actually opened (and not while the preview overlay is active).
- **Listing types / seller modes:** `ListingType` is `online` (In Person), `securable` (Instant Buyout), `available` (both) or `any`, passed straight through to `TradeQuery.query.status.option`. Price Check defaults to `available` and exposes the modes in its profile bar; the overlay defaults to `available` and has a **Sellers** selector that re-runs the current search with the same filters. `normalizeFetchEntry()` marks Instant Buyout entries with `instant: true`, keeps their gold `fee`, and sets `hideoutReady: true` when an authenticated fetch supplied a `hideout_token` (never exposing the token itself). `ListingCard` renders **Whisper** for in-person entries and for instant entries either **Travel** (when signed in and token-ready) with a small **Seller** fallback icon, or a **Seller** link. `tradeSellerUrl(game, league, account, category, rarity)` builds a stateless official trade-site `?q=` search filtered by `trade_filters.filters.account.input`, `type_filters.filters.category.option` (e.g. `weapon.onesword`, `weapon.dagger`) and `type_filters.filters.rarity.option` (when applicable), so the page shows the seller's same-category/same-rarity items instead of their entire shop. `tradeCategoryOption()` in `core/tradeCategory.ts` maps clipboard `Item Class` values (with base-type/category fallbacks for PoE 1 copies without a class line) to the official category ids; `tradeRarityOption()` maps normal/magic/rare/unique (including PoE 2 foil uniques).
- **Optional pathofexile.com session (desktop):** Settings → Path of Exile account opens `https://www.pathofexile.com/login` in a dedicated `BrowserWindow` using the isolated persistent partition `persist:poe-trade` (title forced to contain “PoE Mirror Trader” via `page-title-updated` so the game-window watcher ignores it). On close, the main process reads `POESESSID` from that partition, confirms it with `GET /api/profile`, and only then calls `setTradeSessionCookie(cookie)` in `server/trade.ts`; the cookie is never sent to the renderer. Authenticated `/fetch` requests attach `Cookie: POESESSID=…` and use a session-generation cache key; `rememberHideoutTokens()` stores each Instant Buyout `hideout_token` in main-process memory (capped at 2000, cleared on session change/sign-out). `travelToHideout(game, listingId)` sends one non-retried `POST /api/trade{,2}/whisper` (`X-Requested-With: XMLHttpRequest`, body `{ token, continue? }`) and `interpretTravelResponse()` maps success / in-demand `continue` / error codes to UI states. Sign out clears the partition cookies and tokens. Renderer gets only `TradeAuthState` (`loggedIn`, `accountName`, `error`) and `TravelResult` via IPC (`trade:auth`, `trade:refresh-auth`, `trade:login`, `trade:logout`, `trade:travel`, plus `trade-auth` events).
- **Default selection & highlight:** Quick/Broad now select every matched rolled modifier (implicit, explicit, crafted, fractured, desecrated; rune/augment stays off) while pseudo sums remain enabled where applicable. Weight only drives the `highValue` flag (weight ≥ 26), rendered as a light transparent gold border/overlay in Price Check and the overlay — it never hides or reorders rolled affixes.
- **Reduced modifiers:** when `resolveStat()` cannot find a direct `reduced X` trade stat, it falls back to `increased X` (for example `#% increased Attribute Requirements`) and marks the filter `reducedAsNegative`, using `max: -N` instead of `min` (25% reduced -> max -21 in Quick, -16 Broad, -25 Exact). Duplicate stat ids are merged in `buildTradeQuery()` keeping the tightest bounds, and `searchTrade()` retries once on transient GGG 5xx responses.
- **Filter ordering:** weights never affect display order. buildStatFilters() keeps real implicit modifiers (`kind === 'implicit'`, not pseudo/open-slot options) grouped first in both Price Check and the overlay (with a divider before the remaining filters), then the matched item modifiers in their original clipboard order (the parser no longer reorders mods by kind), then derived pseudo sums, DPS/defence thresholds and open prefix/suffix options.
- **Open prefix/suffix options:** `buildStatFilters()` appends two opt-in pseudo rows (`openAffix: 'prefix' | 'suffix'`) using the official `pseudo.pseudo_number_of_empty_prefix_mods` / `pseudo.pseudo_number_of_empty_suffix_mods` stats for non-unique equipment/maps. Both start disabled with `value: 1`, `min: 1`; ticking one triggers an immediate search (in both Price Check and the overlay) and the query carries the pseudo stat with the chosen min/max. `applyTolerance()` leaves open-slot rows untouched, `applyFilterUpdate()` restores the default min of 1 if both boxes were cleared, and price-impact analysis ignores them.
- **Derived equipment thresholds:** `deriveEquipmentFilters()` in `core/equipmentFilters.ts` reads parsed item properties (`Physical Damage` / `Elemental Damage` or Fire/Cold/Lightning lines plus `Attacks per Second`; `Armour`, `Evasion Rating`, `Energy Shield`, `Chance to Block` / PoE 2 `Block chance`) and appends `StatFilter` rows marked `derived: true, pseudo: true` with `tradeGroup` + `tradeFilterId`. Clipboard hit damage is the game's final displayed damage: it already includes base damage, local flat added damage, local % increased damage and — for physical — PoE 2's separate 20% more Physical from 20% quality (martial weapons gain 1% more Physical per quality). `Attacks per Second` already includes local attack speed. So DPS = average displayed damage × displayed APS, with no extra quality multiplier (doing so would double-count it). Chaos damage is excluded from PDPS/EDPS. DPS values keep up to 2 decimals; Defence/block values are floored whole numbers. Derived rows carry the raw `value`, which is also their initial `min` so the disabled row's min box previews the exact calculated value (e.g. 345.95). The UI also renders a `= value` badge plus the formula/result in `contributors`. `buildStatFilters()` always appends them disabled (never auto-enabled, even in Exact); `applyTolerance()` scales them (e.g. 85% -> 294) when the user picks a tolerance chip. `buildTradeQuery()` routes enabled derived rows into `query.filters[group].filters[id]` (`equipment_filters` on PoE 2; `weapon_filters` / `armour_filters` on PoE 1) instead of `query.stats`, and impact analysis ignores them. In both `PriceCheckContext.updateFilter()` and the overlay's `updateQuickFilter()`, `applyFilterUpdate()` fills a derived row's calculated value into `min` when it is switched on (and restores a cleared pseudo sum's rolled value), and ticking a derived row immediately calls the search function with the updated filter list (rather than waiting for Apply), so the calculated threshold is in the search request and the new `queryId` updates the trade-site link; manual min/max edits still mark the filters dirty for Apply.
- **Craft of Exile:** `lib/craft.ts` provides `craftOfExileUrl()` (`https://beta.craftofexile.com/?game=poe2`, `https://www.craftofexile.com/?game=poe1`), `looksLikeAdvancedItemText()` (modifier metadata or roll ranges) and `copyItemForCraftOfExile()` (clipboard write + external open). Price Check and the overlay expose a **Craft of Exile** button that copies the item's `rawText` and warns when it appears to be a plain Ctrl+C copy. `electron/main.ts` simulates `Ctrl+Alt+C` (advanced item copy) for the hovered-item hotkeys so captured text is Craft-of-Exile compatible.
- **Adaptive prices** are computed at render time by `adaptivePrice()` / `priceInCurrency()` in `core/format.ts`: starting at the selected display currency, each ladder entry is tried top-down and the first with at least 1 unit wins (PoE 2: mirror → divine → chaos → exalted → regal; PoE 1: mirror → divine → chaos → exalted → alch). If none reaches 1, the lowest convertible unit is shown fractionally. Estimates, overlay range bounds and listing cards all use this helper; underlying `amountPrimary` / `displayValue` data remains unchanged.
- **Local stores** (`lib/tracker.ts`, `lib/stash.ts`) use `localStorage` and emit `CustomEvent`s plus rely on the `storage` event for cross-window sync. They merge price-check items with identical value, dedupe whispers within 15 s, and cap history sizes.
- **No global state library**: React context + `usePersistentState` keeps the bundle small.
- **Overlay quick check** keeps its own `QuickState` (`parsed`, `filters`, `profile`, `tolerance`, `isDirty`, listings, query, rate limit). `checkItem()` parses, loads stats and builds the default filters, while `searchItemInternal()` can be re-invoked with edited filters without re-parsing or reloading stats. Quick tolerance buttons call `applyTolerance()` and immediately re-search; the selected percentage is tracked in a ref so subsequent overlay lookups apply the same tolerance and keep its gold chip highlighted until another chip is chosen or a manual box edit clears it. Manual box/tick edits mark `isDirty` and wait for **Apply & search**. The slim gray **Clear** pill at the end of the Within row unselects every affix (and clears any active Within tolerance), marks the ranges dirty, and leaves **Apply & search** to run the search using only the item's base type and rarity. Every async run carries a token so out-of-order responses are ignored. Overlay Watch is only enabled for the latest applied query.
- **Trade requests overlay:** `TradeOverlayView` renders at `/?tradeOverlay=1` in its own transparent window and reads the shared `TradeOffer` store (`tracker.offers`), refreshing on its custom change event and cross-window `storage` events. `addOffer()` in `lib/tracker.ts` calls `desktop()?.showTradeOverlayInactive()` for every genuinely new offer, so both `Client.txt` whispers (including outgoing direct whispers sent from the official trade site) and whispers initiated inside the app pop the trade overlay open without stealing game focus; `TradeOverlayView` also subscribes to `log:whisper` as a fallback input path. `core/tradeActions.ts` is the pure action matrix: `tradeRequestActions(offer)` returns direction/status-specific buttons (outgoing follow-up is labelled **Still available?**), `tradeActionCommand(offer, action, templates)` builds chat lines from `tradeMessageTemplates` (`invite`, `myHideout`, `sellerHideout`, `trade`, `stillInterested`, `stillAvailable`, `thankBuyer`, `thankSeller`, `whisperAgain`) with placeholders `{player}`, `{item}`, `{price}`, `{league}` and `{original}`; defaults live in `DEFAULT_TRADE_MESSAGE_TEMPLATES`, with outgoing follow-up `@seller is the {item} still for sale?`, and blank Whisper again falls back to the original whisper. `tradeActionPatch()` produces status/timestamp updates. New optional `TradeOffer` fields track `stillInterestedAt`, `thankedAt`, `completedAt` and `overlayDismissedAt`; `offerVisibleInTradeOverlay()` shows active requests plus newly completed ones awaiting thank-you/dismissal, while old tracker history, declined requests and dismissed completions stay hidden. Incoming Mark sold records a ledger sale (fetching the offer's game/league economy overview if the active one differs), completed requests offer a one-time Thank buyer/seller action, and Dismiss only hides the completed request from the overlay. The card auto-resizes the native window via `resizeTradeOverlay(width, height)`, uses its own `tradeOverlayOpacity` setting (`--trade-overlay-opacity`, 40-100%) and `tradeOverlayLocked` setting; unlocking adds the CSS `-webkit-app-region: drag` header while locking removes it and calls the native `setMovable(false)`. `tradeOverlayDisplay` (`auto` default, `dot`, `full`) controls the dot/full toggle: in dot mode the renderer shows only a 30 px translucent light-green circular button with a yellow concentric core and asks the native window to resize to 42x42; clicking the dot stores `full`, and the header minimize button stores `dot` (both persist until switched). `auto` resolves to dot only when no visible requests exist and expands to full when a request is present. Window focus is tracked from `trade-overlay:focus` (with DOM focus/blur fallback): when unfocused and there are no visible requests, effective opacity drops to `min(configured, 0.15)`. Requests older than 5 minutes get the `is-stale` opacity treatment except the newest visible request (`isStaleTradeOffer`), and a 15-second ticker auto-dismisses any visible request older than 20 minutes (`isExpiredTradeOffer`): active ones become `declined` with `overlayDismissedAt`, completed ones get `overlayDismissedAt` only. Decline/Cancel actions are local-only status updates — `tradeActionCommand()` returns null so no whisper or chat message is sent or copied.
- **Sending chat from the trade overlay:** `electron/hotkeys.ts` `sendChatText()` checks `isTradeOverlayVisible()` first. When the game is running, it hides the trade overlay just long enough for focus to return to the game, waits for foreground confirmation, injects the chat line, then calls `showTradeOverlayInactive()` so the overlay reappears without stealing game focus. If focus cannot be confirmed (or the game is not running), it copies the command to the clipboard and restores the overlay.

## Electron shell

- Single-instance lock; a second launch shows/focuses the dashboard.
- Dashboard window (native frame, preload bridge, app icon). Closing it hides it to the **tray** rather than destroying it; the overlay window keeps the process alive, so without a tray the app would become headless. The tray icon (from `icon.png`, shipped as an extra resource) exposes **Open PoE Mirror Trader**, **Toggle overlay**, **Toggle trade overlay** and **Quit PoE Mirror Trader**; left-clicking the tray icon reopens the dashboard. `before-quit` sets `quitting = true`, destroys the tray and allows the window to close. If tray creation fails, `window-all-closed` falls back to quitting normally. Overlay window: frameless, transparent, skip-taskbar, always-on-top (`screen-saver`), visible on all workspaces, positioned on the right side of the display under the cursor, 620 px wide strip. It is hidden until toggled. The separate trade requests window is created hidden at startup with the same transparent/frameless/skip-taskbar/always-on-top flags but is movable (`movable: true` when unlocked), fixed-width 392 px in full mode, auto-height up to 680 px, resizable down to the 42x42 dot via `trade-overlay:resize(width, height)` (position clamped to the display work area), and never hides on blur; focus/blur are broadcast as `trade-overlay:focus` so the renderer can fade an empty unfocused full overlay. Its saved x/y position lives in `host-config.json` as `tradeOverlayBounds` and is restored (clamped to a visible display) at launch; moving it updates that config. Closing it hides it unless quitting. The dashboard **Trade overlay** button, the overlay Trades tab button and the tray item toggle it through `trade-overlay:show/hide/toggle`; locking goes through `trade-overlay:lock` -> `BrowserWindow.setMovable(!locked)`.
- Context isolation is on, Node integration off, sandbox on. The preload exposes a narrow promise-based API: app info, overlay show/hide, trade overlay show/hide/toggle/lock/resize, dashboard show, copy/read clipboard, open external URL (http/https only), send chat, configure, log, and event subscriptions for overlay visibility, clipboard items, lookup chooser requests, whispers, macro triggers and view requests.
- **Hotkey registration** uses `globalShortcut`. Registration is synchronized to `gameActive || overlayVisible`. On Windows, the app launches a tiny native helper (`poe-mirror-trader-watcher.exe`, source `native/GameWatcher.cs`, compiled by `scripts/build-game-watcher.mjs` with the built-in .NET Framework `csc.exe` and packaged in `extraResources`). Tied to the Electron PID, it calls `user32!GetForegroundWindow`/`GetWindowText` plus `EnumWindows` every ~350 ms and writes one JSON line per sample; it uses ~15 MB working set instead of the old PowerShell helper’s ~135 MB. If the native helper is missing or exits before reporting, `electron/gameWatcher.ts` automatically falls back to the built-in long-lived PowerShell helper (850 ms polling). Both report the foreground title and visible windows whose titles match “Path of Exile”, giving true foreground detection: hotkeys stay dormant while you browse or work in other apps, even if the game is running in the background. On non-Windows, hotkeys remain registered.
- **`Ctrl + D`:** while the game is focused, the main process taps `Ctrl+Alt+C` via `uiohook` (the game's advanced item copy, so tiers, ranges and Craft-of-Exile-compatible text are captured), waits 180 ms, reads the clipboard, shows/focuses the overlay and sends `overlay:clipboard-item`. If the game is not active, it skips the simulated copy and sends the current clipboard.
- **`Ctrl + Q`:** uses the same hovered-item `Ctrl+Alt+C` copy, but sends `overlay:lookup-item` (`text`, `fromGame`, `overlayWasVisible`) instead of starting a search. The overlay renderer builds the links with `buildLookupLinks()` in `src/core/lookup.ts`: the game-appropriate wiki base-type page, the PoE2DB/PoEDB item page, and — for known classes — the class page with `#ModifiersCalc` only when that page actually exposes it (mapped and verified per class; PoE 1 has no `Item Class:` line, so classes are inferred from base-type suffixes such as Ring, Dagger, Bow, Belt). When the overlay was already open, the chooser looks up the item currently displayed; when opened fresh from the game it replaces the HUD as a focused chooser and closes with `Esc`. Number keys `1`–`9` open an option via `shell:open-external` (restricted to http/https).
- **`F5` hideout:** a built-in host shortcut (`hideoutKey`, default `F5`) routes to `sendChatText('/hideout')`. It uses the same conservative key-injection rules as macros, so it types only when the game is focused or the overlay sits over the game, and copies `/hideout` otherwise. Toolbox macros with the same accelerator are de-duplicated (the built-in wins).
- **Trade-site links:** `tradeWebUrl(game, league, queryId)` in `core/constants.ts` produces the official search URL. Price Check shows it in the results header; the overlay derives the same URL from its last executed `quick.queryId` and shows **Open on trade site** / **Copy link**.
- **`sendChat`:** key injection is deliberately conservative. It types when (a) a macro hotkey fired while the game was the foreground window, (b) the price overlay was opened *on top of the foreground game* - in which case the overlay is hidden and the app waits (up to 1.2 s) for foreground detection to confirm the game regained focus, or (c) the trade overlay is visible while the game is running - in which case the trade overlay is temporarily hidden, focus is confirmed, and the overlay is restored inactive (`showInactive`) afterward. In every other case (dashboard button, browser preview, overlay opened while another app was active, game not running) the text is only copied to the clipboard and `"copied"` is returned, so keys are never injected into a browser or unrelated window. When allowed, it enters chat, pastes from the clipboard, presses Enter and serializes through a promise queue. Modifier keys from macro hotkeys are released first.
- **`Client.txt` watcher:** `autoDetectLogs()` collects **every** existing log for both games instead of stopping at the first one: standalone defaults (`Program Files (x86)\Grinding Gear Games\…`, `Program Files`, local programs, drive roots) and Steam libraries. `steamRoots()` reads `steamapps/libraryfolders.vdf` from each default Steam root and parses every `"path"` entry with `parseSteamLibraryFolders()`, so custom Steam libraries are included. On a PC with both standalone and Steam installs, all resulting logs are tracked simultaneously. The watcher tails appended bytes from each file’s current size (no historic import), handles rotation/truncation, splits lines, keeps partial lines, and emits lines containing `@From`/`@To` with the game inferred from the log folder. Every 900 ms it polls all files, and roughly every 4.5 s it reconciles the tracked-file set so logs from the other game or install source are added when they appear and missing files are dropped. A custom path bypasses auto-detection. `app:info` returns `logPaths` so Settings lists every watched file. Overlay/hotkey detection is independent of install source and uses foreground window titles (`Path of Exile` / `Path of Exile 2`).
- **Config:** host keys/macros/log settings and the trade overlay's saved position are mirrored to `userData/host-config.json`, so hotkeys and log watching work before the dashboard finishes loading. The dashboard also pushes settings after loading and whenever hotkeys/log settings change. On first launch after the PoE Mirror Trader rename, `migrateLegacyUserData()` copies the old `exile-trader` profile folder (host config, localStorage and Chromium data) into the new `userData` folder when the new one is still empty, so existing settings, hotkeys and tracking data carry over.
- **Shutdown:** clears global shortcuts, timers, `uiohook`, log watchers and closes the embedded HTTP server.

## Testing strategy

- Unit suites run in Vitest (Node environment) with no network. Fixtures are realistic clipboard texts covering both games, including the 75–100% tolerance math used by the overlay’s affix range editor, lookup URL generation (wiki, item pages, class `#ModifiersCalc` rules, trade-site and seller URLs), Steam `libraryfolders.vdf` parsing, Instant Buyout normalization and Travel to Hideout response interpretation (success, in-demand confirmation, stale/expired session, rate limit).
- Mocked browser E2E (`scripts/e2e-mocked.mjs`, `npm run test:e2e`) starts the built standalone server on a random port and intercepts every `/api/*` trade/economy route with Playwright. It asserts adaptive currency, derived DPS/defence rows and auto-search query/link updates, seller modes, Instant Buyout badges/buttons, Craft of Exile copy/open, overlay auto-search, and no page errors — deterministic and offline.
- Electron E2E (`scripts/e2e-electron.mjs`, `npm run test:e2e:electron`) launches the built app under Playwright’s `_electron` launcher with a temporary user profile and verifies signed-out travel rejection, the Settings account panel, the Sign in window title safety and clean auth reset after closing it.
- The optional live smoke script `scripts/smoke.mjs` still exercises every view against real services when network access is available.
- GitHub Actions `.github/workflows/ci.yml` runs typecheck, Vitest, build and mocked browser E2E on Ubuntu plus Electron E2E on Windows; `npm run ci` runs the local non-Electron subset.

## Security notes and trade-offs

- No remote code execution, eval, or dynamic HTML injection; React escapes all displayed item/user text.
- Markdown/markup in trade item lines is reduced to visible text; images load from GGG/poe.ninja CDNs.
- `POESESSID` is only accepted by `POST /api/stash/poe1`, validated for length and header-breaking characters, used in one HTTPS request, and never cached or echoed.
- Content Security Policy is not yet set in the Vite HTML (development HMR and external item icons make that a separate hardening step); it is on the roadmap before signing release builds.
- The overlay strip can intercept clicks over its 620 px region while visible; losing focus hides it when “Hide overlay when the game loses focus” is enabled (default). Set the option off only if you keep the overlay on a second monitor.
