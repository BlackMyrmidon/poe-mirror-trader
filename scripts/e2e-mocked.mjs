// Regression suite with all trade/economy API calls mocked (no network, no
// rate limits). Requires a production build (`npm run build`).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (
  !fs.existsSync(path.join(root, 'dist', 'index.html')) ||
  !fs.existsSync(path.join(root, 'dist-server', 'standalone.mjs'))
) {
  console.error('Run "npm run build" before the mocked E2E suite.');
  process.exit(1);
}

const SOUL_SKEWER = `Item Class: Daggers
Rarity: Rare
Soul Skewer
Ritual Dagger
--------
Quality: +20% (augmented)
Physical Damage: 121-286 (augmented)
Lightning Damage: 3-80 (lightning)
Chaos Damage: 19-29 (chaos)
Critical Hit Chance: 16.00%
Attacks per Second: 1.70
--------
Item Level: 80
--------
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
165(155-169)% increased Physical Damage`;

const MAGIC_ARCHON_CROWN = `Item Class: Helmets
Rarity: Magic
Hunter's Archon Crown of Convalescence
--------
Armour: 169
Energy Shield: 47
--------
Requires: Level 61, 48 Str, 48 Int
--------
Item Level: 80`;

const MAGIC_GATHERING_WINDS_COIN = `Item Class: Coin
Rarity: Magic
 Prospero's Coin - Gathering Winds
--------
Item Level: 79
--------
{ Prefix Modifier "" (Tier: 1) — Ailment }
22(14-25)% increased Duration of Damaging Ailments on Enemies
{ Suffix Modifier "- Gathering Winds" (Tier: 1) }
Gain 1 Tailwind when you enter Stealth
--------
Corrupted`;

const MAGIC_WILDWOOD_COIN = `Item Class: Coin
Rarity: Magic
 Prospero's Coin - Wildwood Persistence
--------
Item Level: 80
--------
{ Prefix Modifier "" (Tier: 1) — Damage, Ailment }
20(14-25)% increased Magnitude of Ailments you inflict
{ Suffix Modifier "- Wildwood Persistence" (Tier: 1) — Physical, Ailment }
Corrupted Blood cannot be inflicted on you — Unscalable Value
--------
Corrupted`;

const IMPLICIT_EXPLICIT_RING = `Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Item Level: 80
--------
{ Implicit Modifier - Resistance, Cold }
+22(20-30)% to Cold Resistance
--------
{ Prefix Modifier "Virile" (Tier: 5) - Life }
+98(90-99) to maximum Life`;

const DOEDRES_TENURE = `Item Class: Gloves
Rarity: Unique
Doedre's Tenure
Stitched Gloves
--------
Energy Shield: 45 (augmented)
--------
Requires: Level 16, 22 Int
--------
Item Level: 79
--------
{ Unique Modifier — Energy Shield }
+27(20-30) to maximum Energy Shield
{ Unique Modifier — Damage, Caster }
100% increased Spell Damage
{ Unique Modifier — Attribute }
+11(10-15) to Intelligence
{ Unique Modifier }
Spells have +0.1 seconds to Total Cast Time
--------
While Doedre lacked Maligaro's sense of style,
she surpassed her master in pure malevolence.`;

const LAVISH_WOMBGIFT = `Item Class: Wombgifts
Rarity: Currency
Lavish Wombgift
--------
Item Level: 78
Requires 327 Hiveblood
--------
Can grow into a Currency item on the Genesis Tree
--------
Place this item into the currency womb on the Genesis Tree. Right click to retrieve from the Genesis Tree.`;

const PERFECT_ESSENCE_OF_BATTLE = `Item Class: Stackable Currency
Rarity: Currency
Perfect Essence of Battle
--------
Stack Size: 1/10
--------
Removes a random modifier and augments a Rare item with a new guaranteed modifier
One Handed Melee Weapon or Bow: +2 to Level of all Attack Skills
Two Handed Melee Weapon, Trap or Crossbow: +3 to Level of all Attack Skills
--------
Right click this item then left click a Rare item to apply it.`;

const DIVINE_ORB = `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 1/10`;

const CHAOS_ORB = `Item Class: Stackable Currency
Rarity: Currency
Chaos Orb
--------
Stack Size: 20/20`;

const MAGIC_HEXED_BLADE = `Item Class: Daggers
Rarity: Magic
Tyrannical Hexed Blade of Assimilation
--------
Physical Damage: 54-113 (augmented)
Cold Damage: 6-14 (cold)
Critical Hit Chance: 17.50%
Attacks per Second: 1.80
--------
Requires: Level 67, 78 Dex, 57 Int
--------
Item Level: 82
--------
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
168(155-169)% increased Physical Damage
{ Suffix Modifier "of Assimilation" (Tier: 1) — Mana }
Gain 41(36-45) Mana per enemy killed`;

const STORM_DAGGER = `Item Class: Daggers
Rarity: Rare
Rapture Needle
Storm Dagger
--------
Quality: +20% (augmented)
Physical Damage: 119-368 (augmented)
Lightning Damage: 6-95 (lightning)
Critical Hit Chance: 15.00%
Attacks per Second: 1.70
--------
Requires: Level 77, 98 Dex, 78 Int
--------
Sockets: S
--------
Item Level: 80
--------
18% increased Physical Damage (rune)
--------
{ Implicit Modifier }
Impales inflicted with this Weapon are Electrified
--------
Grants Skill: Level 18 Impaling Blade
--------
{ Fractured Prefix Modifier "Arcing" (Tier: 5) — Damage, Elemental, Lightning, Attack }
Adds 2(1-4) to 70(63-82) Lightning Damage
{ Prefix Modifier "Cruel" (Tier: 3) — Damage, Physical, Attack }
149(135-154)% increased Physical Damage
{ Prefix Modifier "Flaring" (Tier: 1) — Damage, Physical, Attack }
Adds 27(26-39) to 55(44-66) Physical Damage
{ Fractured Suffix Modifier "of Blood" (Tier: 1) }
Trigger Impaling Blade when you Heavy Stun an enemy — Unscalable Value
{ Fractured Suffix Modifier "of the Remora" (Tier: 3) — Life, Physical, Attack }
Leeches 7.89(7-7.9)% of Physical Damage as Life
{ Suffix Modifier "of Siphoning" (Tier: 3) — Mana }
Gain 27(21-27) Mana per enemy killed
--------
Fractured Item`;

let passed = 0;
function assert(condition, message) {
  if (!condition) throw new Error(message);
  passed++;
  console.log(`  ok  ${message}`);
}

async function startServer() {
  const child = spawn(process.execPath, [path.join(root, 'dist-server', 'standalone.mjs')], {
    cwd: root,
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = await new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`Server did not start. Output: ${out}`)), 15000);
    const onData = (chunk) => {
      out += String(chunk);
      const m = out.match(/running at (http:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (chunk) => {
      out += String(chunk);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early (${code}). Output: ${out}`));
    });
  });
  return { child, url };
}

async function launchBrowser() {
  if (process.env.PLAYWRIGHT_CHANNEL) {
    return chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
  }
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // try next installed browser
    }
  }
  return chromium.launch({ headless: true });
}

function mockListing(instant) {
  return {
    id: 'listing-1',
    price: { amount: 100, currency: 'exalted' },
    account: instant
      ? { name: 'InstantSeller#4072', status: 'offline' }
      : { name: 'PersonSeller#3152', ign: 'PersonSeller', status: 'online', league: 'Conquerors of Wraeclast' },
    indexed: new Date().toISOString(),
    whisper: instant ? undefined : '@PersonSeller Hi, I would like to buy your Soul Skewer listed for 100 exalted',
    instant: instant || undefined,
    fee: instant ? 4235 : undefined,
    item: {
      name: 'Soul Skewer',
      typeLine: 'Ritual Dagger',
      baseType: 'Ritual Dagger',
      rarity: 'Rare',
      ilvl: 80,
      explicitMods: ['165% increased Physical Damage'],
      implicitMods: [],
      fracturedMods: [],
      craftedMods: [],
      desecratedMods: [],
      enchantMods: [],
      runeMods: [],
      pseudoMods: [],
      properties: [],
      requirements: [],
    },
  };
}

const server = await startServer();
const browser = await launchBrowser();
const context = await browser.newContext({
  viewport: { width: 1500, height: 1080 },
  deviceScaleFactor: 1,
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await context.newPage();
const pageErrors = [];
const cspViolations = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (msg) => {
  const text = msg.text();
  if (/violates the following Content Security Policy|Refused to (?:load|execute|apply|connect|frame)/i.test(text)) {
    cspViolations.push(text);
  }
});

const searches = [];
let seq = 0;
let lastStatus = 'available';
let lastListing = mockListing(true);

await context.route('https://beta.craftofexile.com/**', (route) =>
  route.fulfill({ status: 200, contentType: 'text/html', body: 'Craft of Exile mock' }),
);
await page.route('**/api/trade/stats*', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      stats: [
        { id: 'explicit.stat_physical_damage', text: '#% increased Physical Damage', type: 'explicit' },
        {
          id: 'explicit.stat_1829102168',
          text: '#% increased Duration of Damaging Ailments on Enemies',
          type: 'explicit',
        },
        { id: 'explicit.stat_3863309166', text: 'Gain # Tailwind when you enter Stealth', type: 'explicit' },
        { id: 'explicit.stat_1303248024', text: '#% increased Magnitude of Ailments you inflict', type: 'explicit' },
        { id: 'explicit.stat_1658498488', text: 'Corrupted Blood cannot be inflicted on you', type: 'explicit' },
        { id: 'implicit.stat_cold_res', text: '+#% to Cold Resistance', type: 'implicit' },
        {
          id: 'implicit.stat_impale_electrified',
          text: 'Impales inflicted with this Weapon are Electrified',
          type: 'implicit',
        },
        { id: 'explicit.stat_life', text: '+# to maximum Life', type: 'explicit' },
        { id: 'explicit.stat_energy_shield', text: '# to maximum Energy Shield', type: 'explicit' },
        { id: 'explicit.stat_energy_shield_local', text: '# to maximum Energy Shield (Local)', type: 'explicit' },
        { id: 'pseudo.pseudo_number_of_empty_prefix_mods', text: '# Empty Prefix Modifiers', type: 'pseudo' },
        { id: 'pseudo.pseudo_number_of_empty_suffix_mods', text: '# Empty Suffix Modifiers', type: 'pseudo' },
      ],
    }),
  }),
);
await page.route('**/api/trade/items*', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      baseTypes: ['Archon Crown', 'Piercing Crossbow', 'Convalescence'],
      baseTypesByGroup: {
        armour: ['Archon Crown'],
        weapon: ['Piercing Crossbow', 'Hexed Blade'],
        accessory: ["Prospero's Coin"],
        gem: ['Convalescence'],
      },
    }),
  }),
);
let mockLeagues = [
  { id: 'Conquerors of Wraeclast', text: 'Conquerors of Wraeclast' },
  { id: 'HC Conquerors of Wraeclast', text: 'HC Conquerors of Wraeclast' },
  { id: 'Standard', text: 'Standard' },
  { id: 'Hardcore', text: 'Hardcore' },
];
let leagueRequests = 0;
await page.route('**/api/leagues*', (route) => {
  leagueRequests++;
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ leagues: mockLeagues, source: 'mock' }),
  });
});
const economyCategories = [];
await page.route('**/api/ninja/economy*', (route) => {
  const category = new URL(route.request().url()).searchParams.get('category') || 'Currency';
  economyCategories.push(category);
  const baseItems = [
    { id: 'divine', name: 'Divine Orb', primaryValue: 1, volumePrimaryValue: 0, sparkline: [], changePercent: 0 },
    { id: 'chaos', name: 'Chaos Orb', primaryValue: 0.05, volumePrimaryValue: 0, sparkline: [], changePercent: 0 },
    {
      id: 'exalted',
      name: 'Exalted Orb',
      primaryValue: 1 / 350,
      volumePrimaryValue: 0,
      sparkline: [],
      changePercent: 0,
    },
    {
      id: 'mirror',
      name: 'Mirror of Kalandra',
      primaryValue: 3400,
      volumePrimaryValue: 0,
      sparkline: [],
      changePercent: 0,
    },
  ];
  const items =
    category === 'Essences'
      ? [
          ...baseItems,
          {
            id: 'perfect-essence-of-battle',
            name: 'Perfect Essence of Battle',
            detailsId: 'perfect-essence-of-battle',
            category: 'Essences',
            primaryValue: 0.1073,
            volumePrimaryValue: 0.5,
            sparkline: [],
            changePercent: -5,
          },
        ]
      : baseItems;
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      kind: 'exchange',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      primary: 'divine',
      secondary: 'chaos',
      rates: { chaos: 20, exalted: 350 },
      items,
      fetchedAt: Date.now(),
    }),
  });
});
await page.route('**/api/trade/search', async (route) => {
  const body = JSON.parse(route.request().postData() || '{}');
  seq++;
  const id = `mockquery${seq}`;
  lastStatus = body?.query?.query?.status?.option ?? 'available';
  lastListing = mockListing(lastStatus === 'securable' || lastStatus === 'available');
  searches.push({ id, body });
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id, total: 1, result: ['listing-1'] }),
  });
});
await page.route('**/api/trade/fetch', async (route) => {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ listings: [lastListing] }),
  });
});
const liveWatch = { stopped: 0 };
await page.route('**/api/live/**', async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === '/api/live/start') {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'live_test',
        game: 'poe2',
        league: 'Conquerors of Wraeclast',
        total: 2,
        queryId: 'live-query',
        createdAt: Date.now(),
        status: 'watching',
      }),
    });
  }
  if (url.pathname === '/api/live/live_test/events') {
    const listing = { ...mockListing(false), id: 'live-listing-1' };
    return route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
      body:
        `event: hello\ndata: ${JSON.stringify({ type: 'hello', sessionId: 'live_test', message: 'Live watch ready.' })}\n\n` +
        `event: listings\ndata: ${JSON.stringify({ type: 'listings', sessionId: 'live_test', listings: [listing], total: 2 })}\n\n`,
    });
  }
  if (url.pathname === '/api/live/live_test') {
    liveWatch.stopped += 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  }
  return route.continue();
});

try {
  console.log('Price Check: pseudo DPS auto-search and trade link');
  await page.goto(`${server.url}/?view=price-check`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const productionCsp = await page.evaluate(async () => (await fetch('/')).headers.get('content-security-policy'));
  assert(
    Boolean(
      productionCsp &&
      productionCsp.includes("script-src 'self'") &&
      productionCsp.includes("object-src 'none'") &&
      productionCsp.includes("frame-ancestors 'none'"),
    ),
    'production server sends the hardened Content Security Policy header',
  );
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(SOUL_SKEWER);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForSelector('.filter-row.is-derived');
  await page.waitForTimeout(250);
  const derived = await page.evaluate(() =>
    [...document.querySelectorAll('.filter-row.is-derived')].map((row) => ({
      text: row.querySelector('.filter-row__text')?.textContent?.replace(/\s+/g, ' ').trim(),
      contrib: row.querySelector('.filter-row__contrib')?.textContent?.trim(),
      min: row.querySelector('input[type=number]')?.value,
      checked: row.querySelector('input[type=checkbox]')?.checked,
      opacity: getComputedStyle(row).opacity,
    })),
  );
  assert(derived.length === 3, 'weapon shows Physical DPS, Elemental DPS and Total DPS rows');
  assert(
    derived[0].text?.includes('= 345.95') && derived[0].min === '345.95',
    'Physical DPS previews the exact calculated value 345.95 in the min box',
  );
  assert(
    /quality & mods incl/.test(derived[0].contrib || ''),
    'Physical DPS contributor explains quality/modifiers are included',
  );
  assert(
    derived[1].text?.includes('= 70.55') && derived[1].min === '70.55',
    'Elemental DPS previews the exact calculated value 70.55 in the min box',
  );
  assert(
    derived[2].text?.includes('Total DPS') &&
      derived[2].text?.includes('= 457.3') &&
      derived[2].min === '457.3' &&
      /chaos/.test(derived[2].contrib || ''),
    'Total DPS includes chaos damage (121-286 phys + 3-80 lightning + 19-29 chaos = 457.3 DPS)',
  );
  assert(
    derived.every((row) => row.checked === false && row.opacity === '0.55'),
    'derived rows start off and grayed out',
  );
  assert(
    (await page.locator('.estimate-main').innerText()).includes('chaos'),
    'adaptive currency shows small estimate in chaos',
  );

  console.log('Open prefix/suffix filters');
  const openAffixRows = await page.locator('.filter-row.is-open-affix').evaluateAll((rows) =>
    rows.map((row) => ({
      text: row.querySelector('.filter-row__text')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      checked: Boolean(row.querySelector('input[type=checkbox]')?.checked),
      min: row.querySelector('input[type=number]')?.value,
    })),
  );
  assert(
    openAffixRows.length === 2 &&
      openAffixRows.every((row) => !row.checked && row.min === '1') &&
      openAffixRows[0].text.includes('Empty Prefix Modifiers') &&
      openAffixRows[1].text.includes('Empty Suffix Modifiers'),
    'open prefix and suffix filters are listed at the bottom, off by default with min 1',
  );
  assert(
    (await page.locator('.filter-divider').count()) === 1,
    'a divider separates the open prefix/suffix filters from the other modifiers',
  );
  const openPrefixRow = page.locator('.filter-row.is-open-affix').filter({ hasText: 'Empty Prefix Modifiers' });
  const searchesBeforeOpen = searches.length;
  await openPrefixRow.locator('input[type=checkbox]').check();
  await page.waitForTimeout(500);
  const openPrefixSearch = searches
    .at(-1)
    ?.body?.query?.query?.stats?.[0]?.filters?.find((f) => f.id === 'pseudo.pseudo_number_of_empty_prefix_mods');
  assert(
    searches.length === searchesBeforeOpen + 1 && openPrefixSearch?.value?.min === 1,
    'ticking Empty Prefix Modifiers immediately searches for at least 1 open prefix',
  );
  await openPrefixRow.locator('input[type=checkbox]').uncheck();
  await page.waitForTimeout(500);
  assert(
    !(searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters || []).some(
      (f) => f.id === 'pseudo.pseudo_number_of_empty_prefix_mods',
    ),
    'unticking Empty Prefix Modifiers removes it from the search immediately',
  );

  console.log('Affix metadata flyout');
  const readMetaItems = (locator) =>
    locator
      .locator('.affix-meta')
      .evaluate((el) =>
        [...el.querySelectorAll('.affix-meta__item')].map(
          (item) => `${item.querySelector('span')?.textContent}: ${item.querySelector('strong')?.textContent}`,
        ),
      );
  const explicitRow = page.locator('.filter-row').filter({ hasText: 'increased Physical Damage' });
  assert(
    await explicitRow.evaluate((row) => row.classList.contains('is-high-value')),
    'high-value rolled affix gets the transparent gold highlight',
  );
  const explicitExpand = explicitRow.locator('.filter-row__expand');
  await explicitExpand.click();
  await page.waitForTimeout(150);
  const explicitMeta = await readMetaItems(explicitRow);
  assert(
    ['Type: Explicit', 'Tier: T2', 'Affix: Tyrannical', 'Roll: 165 (155–169)'].every((line) =>
      explicitMeta.includes(line),
    ),
    'affix arrow expands parsed type, tier, affix name and roll range',
  );
  await explicitExpand.click();
  await page.waitForTimeout(100);
  assert((await explicitRow.locator('.affix-meta').count()) === 0, 'affix arrow collapses the metadata flyout');

  const beforeToggle = searches.length;
  await page.locator('.filter-row.is-derived').first().locator('input[type=checkbox]').check();
  await page.waitForTimeout(500);
  const afterToggle = searches.length;
  const pdpsSearch = searches.at(-1)?.body?.query?.query?.filters?.equipment_filters?.filters?.pdps;
  assert(afterToggle === beforeToggle + 1, 'ticking Physical DPS immediately runs one search');
  assert(pdpsSearch?.min === 345.95, 'search request uses the calculated pdps.min = 345.95');
  const pdpsMinAfterEnable = await page
    .locator('.filter-row.is-derived')
    .first()
    .locator('input[type=number]')
    .first()
    .inputValue();
  assert(pdpsMinAfterEnable === '345.95', 'enabling Physical DPS fills the calculated value into the min box');
  assert((await page.locator('.apply-btn').count()) === 0, 'no Apply click is needed for the derived toggle');
  const tradeHref = await page.locator('a.trade-link-btn').getAttribute('href');
  assert(
    Boolean(tradeHref && tradeHref.endsWith(`/${searches.at(-1).id}`)),
    'Open on trade site link uses the new query id',
  );
  assert(
    (await page.locator('.listing-card__amount').first().innerText()).includes('chaos'),
    'listing card uses adaptive currency (chaos)',
  );
  assert(
    (await page.locator('.listing-card__actions .btn').first().innerText()).includes('Seller'),
    'instant listing shows Seller button',
  );

  console.log('Seller modes: In Person and Instant Buyout');
  await page.locator('[aria-label="Seller listing type"] button', { hasText: /^Instant$/ }).click();
  await page.waitForTimeout(500);
  assert(searches.at(-1)?.body?.query?.query?.status?.option === 'securable', 'Instant mode sends status securable');
  assert(
    (await page.locator('.listing-card__actions .btn').first().innerText()).includes('Seller'),
    'Instant listing card shows Seller',
  );
  assert((await page.locator('.mini-badge--instant').count()) === 1, 'Instant listing card shows instant fee badge');
  const ageTitle = await page.locator('.listing-card__age').first().getAttribute('title');
  assert(
    Boolean(ageTitle && ageTitle.startsWith('Listed ')),
    'listing age exposes the exact posted timestamp on hover',
  );
  await page.locator('.listing-card').first().getByTitle('Show item details').click();
  await page.waitForTimeout(100);
  assert(
    (await page.locator('.listing-expanded').first().innerText()).includes('Instant Buyout gold fee: 4,235 gold'),
    'expanded Instant Buyout listing shows its total gold fee',
  );
  await page.locator('.listing-card').first().getByTitle('Hide item details').click();
  await page.locator('[aria-label="Seller listing type"] button', { hasText: /^In Person$/ }).click();
  await page.waitForTimeout(500);
  assert(searches.at(-1)?.body?.query?.query?.status?.option === 'online', 'In Person mode sends status online');
  assert(
    (await page.locator('.listing-card__actions .btn').first().innerText()).includes('Whisper'),
    'In Person listing card shows Whisper',
  );
  await page.locator('[aria-label="Seller listing type"] button', { hasText: /^Both$/ }).click();
  await page.waitForTimeout(500);
  assert(searches.at(-1)?.body?.query?.query?.status?.option === 'available', 'Both mode sends status available');

  console.log('Listed age filter');
  const ageSelect = page.getByLabel('Listing age');
  const ageOptions = await ageSelect.locator('option').allTextContents();
  assert(ageOptions.join(',') === '1h,3h,12h,1d,3d,7d,Any', 'listed age offers 1h, 3h, 12h, 1d, 3d, 7d and Any');
  assert(
    (await ageSelect.inputValue()) === '12hours' &&
      searches.every((s) => s.body?.query?.query?.filters?.trade_filters?.filters?.indexed?.option === '12hours'),
    'price check searches default to listings no older than 12h',
  );
  await ageSelect.selectOption('1hour');
  await page.waitForTimeout(500);
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.indexed?.option === '1hour',
    'selecting 1h re-runs the search with a 1hour index filter',
  );
  await ageSelect.selectOption('1week');
  await page.waitForTimeout(500);
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.indexed?.option === '1week',
    'selecting 7d sends the 1week index filter',
  );
  await ageSelect.selectOption('any');
  await page.waitForTimeout(500);
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.indexed === undefined,
    'selecting Any ignores listing age',
  );

  console.log('Buyout price range filter');
  const priceFilter = page.locator('.profile-bar .price-filter');
  await priceFilter.getByLabel('Minimum price').fill('20');
  await priceFilter.getByLabel('Maximum price').fill('10');
  assert(
    await priceFilter.getByRole('button', { name: 'Apply price range' }).isDisabled(),
    'min price above max price disables Apply',
  );
  await priceFilter.getByLabel('Minimum price').fill('2');
  await priceFilter.getByLabel('Maximum price').fill('10');
  await priceFilter.getByLabel('Price currency').selectOption('divine');
  await priceFilter.getByRole('button', { name: 'Apply price range' }).click();
  await page.waitForTimeout(500);
  assert(
    JSON.stringify(searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.price) ===
      JSON.stringify({ option: 'divine', min: 2, max: 10 }),
    'price range sends price option divine with min 2 and max 10',
  );
  await priceFilter.getByRole('button', { name: 'Clear price range' }).click();
  await page.waitForTimeout(500);
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.price === undefined,
    'clearing the price range removes the trade price filter',
  );

  console.log('Craft of Exile copy button');
  const popupPromise = context.waitForEvent('page', { timeout: 5000 });
  await page.getByRole('button', { name: /Craft of Exile/ }).click();
  const popup = await popupPromise;
  assert(
    popup.url().startsWith('https://beta.craftofexile.com/?game=poe2'),
    'Craft of Exile opens the PoE 2 beta site',
  );
  await popup.close().catch(() => undefined);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert(
    clip.includes('Rarity: Rare') && /\{[^}\n]*Modifier/.test(clip),
    'Craft of Exile copies advanced item text with modifier metadata',
  );

  console.log('Price Check history');
  await page.locator('.history-panel').scrollIntoViewIfNeeded();
  assert((await page.locator('.history-item').count()) === 1, 'manual price check is recorded once in local history');
  assert(
    (await page.locator('.history-item__name').first().innerText()).includes('Soul Skewer'),
    'history shows the checked item name',
  );
  const historyNameRarity = await page.locator('.history-item__name').first().getAttribute('class');
  assert(Boolean(historyNameRarity?.includes('rarity-text-rare')), 'price history item names use their rarity color');
  const historyPrice = (await page.locator('.history-item__price').first().innerText()).trim();
  assert(
    /div|chaos|exalted/i.test(historyPrice) && !/No estimate/i.test(historyPrice),
    'history row shows the saved estimate',
  );
  await page.getByRole('button', { name: 'Star Soul Skewer' }).click();
  await page.waitForTimeout(150);
  assert((await page.locator('.history-item.is-starred').count()) === 1, 'starring pins the history entry');
  await page.getByRole('button', { name: 'Re-check Soul Skewer' }).click();
  await page.waitForTimeout(800);
  assert((await page.locator('.history-item').count()) === 2, 'Re-check saves a new history snapshot');
  assert(
    (await page.locator('.history-item.is-starred').count()) === 2 &&
      (await page.locator('.history-item__meta').first().innerText()).includes('2 checks') &&
      (await page.locator('.history-item__top svg[role="img"]').count()) >= 1,
    'star carries over to the new snapshot and the history shows a trend sparkline',
  );
  await page.getByLabel('Filter price history').fill('no-such-item');
  await page.waitForTimeout(120);
  assert(
    (await page.locator('.history-item').count()) === 0 &&
      (await page.locator('.history-empty').innerText()).includes('No history entries match'),
    'history filter hides non-matching entries',
  );
  await page.getByLabel('Filter price history').fill('');
  await page.waitForTimeout(120);
  await page.locator('.history-item__main').first().click();
  await page.waitForTimeout(800);
  assert((await page.locator('.history-item').count()) === 2, 'opening a history entry does not create a duplicate');
  await page.getByRole('button', { name: 'Clear price history' }).click();
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.history-item').count()) === 0 && (await page.locator('.history-empty').count()) === 1,
    'Clear all empties the price history',
  );

  console.log('Magic item base type resolution');
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(MAGIC_ARCHON_CROWN);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(800);
  const archonQuery = searches.at(-1)?.body?.query?.query;
  const archonFilters = archonQuery?.filters?.type_filters?.filters;
  assert(
    archonQuery?.type === undefined &&
      archonQuery?.name === undefined &&
      archonFilters?.category?.option === 'armour.helmet' &&
      archonFilters?.rarity?.option === 'magic',
    'magic helmet searches the general Helmets category with Magic rarity instead of only Archon Crown or the gem suffix Convalescence',
  );
  assert(
    archonQuery?.filters?.type_filters?.filters?.category?.option === 'armour.helmet',
    'magic helmet lookup sends the general Item Class category',
  );
  const archonSellerHref = await page.locator('.results-panel .listing-card__seller-link').first().getAttribute('href');
  const archonSellerQuery = archonSellerHref
    ? JSON.parse(decodeURIComponent(archonSellerHref.split('?q=')[1])).query
    : null;
  assert(
    archonSellerQuery?.type === undefined &&
      archonSellerQuery?.filters?.type_filters?.filters?.category?.option === 'armour.helmet' &&
      archonSellerQuery?.filters?.type_filters?.filters?.rarity?.option === 'magic' &&
      archonSellerQuery?.filters?.trade_filters?.filters?.account?.input === 'InstantSeller#4072' &&
      archonSellerQuery?.stats?.[0]?.filters?.length === 0,
    'Instant Buyout Seller link shows the seller’s Magic helmets (category + rarity) rather than their whole shop',
  );

  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(MAGIC_HEXED_BLADE);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(800);
  const hexedLookupLinks = await page
    .locator('.item-panel__links a')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  assert(
    hexedLookupLinks.includes('https://www.poe2wiki.net/wiki/Hexed_Blade') &&
      hexedLookupLinks.includes('https://poe2db.tw/us/Hexed_Blade') &&
      !hexedLookupLinks.some((href) => href?.includes('Tyrannical')),
    'Magic item lookup links resolve Tyrannical Hexed Blade of Assimilation to Hexed Blade',
  );

  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(PERFECT_ESSENCE_OF_BATTLE);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const essenceEstimateText = await page.locator('.estimate-panel').innerText();
  const essenceResultsText = await page.locator('.results-panel').innerText();
  assert(
    economyCategories.includes('Essences') &&
      /Currency Exchange rate/.test(essenceEstimateText) &&
      /9\s*×\s*Perfect Essence of Battle\s*≈\s*1\s+div/i.test(essenceEstimateText) &&
      /Whole-number trade/i.test(essenceResultsText) &&
      /9\s+Perfect Essence of Battle\s+≈\s+1\s+div/i.test(essenceResultsText) &&
      !/Not on the Currency Exchange/.test(essenceEstimateText),
    'Perfect Essence of Battle loads a lookup-first whole-number divine trade from the Essences exchange category',
  );

  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(DIVINE_ORB);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const divineEstimateText = await page.locator('.estimate-panel').innerText();
  const divineResultsText = await page.locator('.results-panel').innerText();
  assert(
    /Currency Exchange rate/.test(divineEstimateText) &&
      /1\s+div\s+=\s+20\s+chaos/i.test(divineEstimateText) &&
      /1\s+div\s+=\s+350\s+exalted/i.test(divineEstimateText) &&
      /1\s+div\s+=\s+20\s+chaos/i.test(divineResultsText) &&
      !/20\s+chaos\s+=\s+1\s+div/i.test(divineResultsText),
    'Divine Orb lookup shows the looked-up div first as the cost of 1 div (1 div = 20 chaos)',
  );

  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(CHAOS_ORB);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const chaosEstimateText = await page.locator('.estimate-panel').innerText();
  assert(
    /20\s+chaos\s+=\s+1\s+div/i.test(chaosEstimateText) && /1\s+chaos\s+≈\s+18\s+exalted/i.test(chaosEstimateText),
    'Chaos Orb lookup shows the looked-up chaos first (20 chaos = 1 div) and keeps other conversions lookup-first',
  );

  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(LAVISH_WOMBGIFT);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const wombQuery = searches.at(-1)?.body?.query?.query;
  const wombTypeFilters = wombQuery?.filters?.type_filters?.filters;
  assert(
    wombQuery?.type === 'Lavish Wombgift' &&
      wombTypeFilters?.category?.option === 'wombgift' &&
      wombTypeFilters?.category?.option !== 'currency' &&
      !/Not on the Currency Exchange/.test(await page.locator('.estimate-panel').innerText()),
    'Lavish Wombgift is priced from trade listings (category wombgift) instead of showing an exchange-rate error',
  );

  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(DOEDRES_TENURE);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const doedreStats = searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.map((f) => f.id) || [];
  assert(
    doedreStats.includes('explicit.stat_energy_shield_local') && !doedreStats.includes('explicit.stat_energy_shield'),
    'unique armour +maximum Energy Shield uses the local trade stat instead of the global one',
  );

  console.log('General item class lookup and unchecked implicits');
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(STORM_DAGGER);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const stormQuery = searches.at(-1)?.body?.query?.query;
  const stormFilters = stormQuery?.filters?.type_filters?.filters;
  assert(
    stormQuery?.type === undefined &&
      stormFilters?.category?.option === 'weapon.dagger' &&
      stormFilters?.rarity?.option === 'rare' &&
      stormFilters?.quality === undefined,
    'Storm Dagger lookup searches all Rare Daggers through the general Daggers Item Class and leaves quality out of the query',
  );
  const stormImplicitRow = page
    .locator('.filter-row')
    .filter({ hasText: 'Impales inflicted with this Weapon are Electrified' });
  assert(
    (await stormImplicitRow.count()) === 1 && !(await stormImplicitRow.locator('input[type=checkbox]').isChecked()),
    'Storm Dagger implicit appears as an available filter but starts unchecked',
  );
  const stormStatIds = stormQuery?.stats?.[0]?.filters?.map((f) => f.id) || [];
  assert(
    !stormStatIds.includes('implicit.stat_impale_electrified'),
    'Storm Dagger initial search does not include the unchecked implicit stat',
  );

  console.log('Magic Coin auto-selected suffix');
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(MAGIC_GATHERING_WINDS_COIN);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(800);
  const coinRows = await page.evaluate(() =>
    [...document.querySelectorAll('.filter-row')].map((row) => ({
      text: row.querySelector('.filter-row__text')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      checked: Boolean(row.querySelector('input[type=checkbox]')?.checked),
    })),
  );
  const coinPrefix = coinRows.find((row) => row.text.includes('Duration of Damaging Ailments'));
  const coinSuffix = coinRows.find((row) => row.text.includes('Tailwind when you enter Stealth'));
  assert(
    Boolean(coinPrefix?.checked && coinSuffix?.checked),
    'Magic Prospero’s Coin selects both its prefix and Tailwind suffix on first lookup',
  );
  const coinQueryStats = searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.map((f) => f.id) || [];
  assert(
    coinQueryStats.includes('explicit.stat_1829102168') && coinQueryStats.includes('explicit.stat_3863309166'),
    'Magic Coin initial search sends both prefix and suffix stat filters',
  );

  console.log('Magic Coin Unscalable Value suffix');
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(MAGIC_WILDWOOD_COIN);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(800);
  const wildwoodRows = await page.evaluate(() =>
    [...document.querySelectorAll('.filter-row')].map((row) => ({
      text: row.querySelector('.filter-row__text')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      checked: Boolean(row.querySelector('input[type=checkbox]')?.checked),
    })),
  );
  const wildwoodPrefix = wildwoodRows.find((row) => row.text.includes('Magnitude of Ailments'));
  const wildwoodSuffix = wildwoodRows.find((row) => row.text.includes('Corrupted Blood cannot be inflicted'));
  assert(
    Boolean(wildwoodPrefix?.checked && wildwoodSuffix?.checked),
    'Wildwood Persistence Coin lists and selects the Corrupted Blood suffix without the display annotation',
  );
  assert(
    !wildwoodSuffix?.text.includes('Unscalable Value'),
    'Unscalable Value annotation is stripped from the filter row',
  );
  const wildwoodStats = searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.map((f) => f.id) || [];
  assert(
    wildwoodStats.includes('explicit.stat_1303248024') && wildwoodStats.includes('explicit.stat_1658498488'),
    'Wildwood Coin initial search sends both prefix and Corrupted Blood suffix stat filters',
  );

  console.log('Implicit and explicit divider');
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(IMPLICIT_EXPLICIT_RING);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(800);
  const filterOrder = await page.evaluate(() =>
    [...document.querySelectorAll('.filter-list > *')].map((el) => {
      if (el.classList.contains('filter-divider--implicit')) return '__implicit_divider__';
      if (el.classList.contains('filter-divider--open')) return '__open_divider__';
      return el.querySelector('.filter-row__text')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    }),
  );
  const coldIndex = filterOrder.findIndex((entry) => entry.includes('Cold Resistance'));
  const lifeIndex = filterOrder.findIndex((entry) => entry.includes('maximum Life'));
  const implicitDividerIndex = filterOrder.indexOf('__implicit_divider__');
  assert(
    coldIndex >= 0 && lifeIndex > coldIndex && implicitDividerIndex === coldIndex + 1,
    'implicit modifiers stay on top and a divider separates them from explicit modifiers',
  );
  const ringImplicitRow = page.locator('.filter-row').filter({ hasText: 'Cold Resistance' });
  assert(
    !(await ringImplicitRow.locator('input[type=checkbox]').isChecked()),
    'implicit modifier starts unchecked by default',
  );
  const ringQuery = searches.at(-1)?.body?.query?.query;
  const ringFilters = ringQuery?.filters?.type_filters?.filters;
  assert(
    ringQuery?.type === undefined && ringFilters?.category?.option === 'accessory.ring',
    'PoE 2 rare ring lookup sends the general Rings category instead of the Sapphire Ring base type',
  );
  const ringStatIds = ringQuery?.stats?.[0]?.filters?.map((f) => f.id) || [];
  assert(!ringStatIds.includes('implicit.stat_cold_res'), 'initial ring search omits the unchecked implicit stat');
  console.log('Price Check item comparison panel');
  await page.getByRole('button', { name: 'Pin current item' }).click();
  await page.waitForTimeout(150);
  const dashboardPinText = await page.locator('.pc-compare').innerText();
  assert(
    /pinned/i.test(dashboardPinText) && dashboardPinText.includes('Doom Loop'),
    'dashboard Compare pins the current item',
  );
  assert(
    dashboardPinText.includes('Pinned item - check another item'),
    'dashboard Compare prompts for the next item after pinning',
  );
  await page.locator('.pc-compare__clear').click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.pc-compare').innerText()).includes('Pin this item'),
    'dashboard Compare can be unpinned',
  );
  await page.getByRole('button', { name: 'Clear price history' }).click();
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.waitForTimeout(150);

  console.log('Overlay preview: derived DPS auto-search');
  await page.goto(`${server.url}/?view=campaign`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Preview overlay/ }).click();
  await page.waitForTimeout(500);
  await page.locator('.hud-actions button', { hasText: 'Paste text' }).click();
  await page.locator('.hud-paste textarea').fill(PERFECT_ESSENCE_OF_BATTLE);
  await page.locator('.hud-paste button', { hasText: 'Check item' }).click();
  await page.waitForTimeout(1000);
  const hudEssenceText = await page.locator('.hud').innerText();
  assert(
    /Currency Exchange/i.test(hudEssenceText) &&
      /9\s+Perfect Essence of Battle\s+≈\s+1\s+div/i.test(hudEssenceText) &&
      !/No exchange rate found/.test(hudEssenceText),
    'overlay shows Perfect Essence of Battle as a lookup-first whole-number divine trade from the Essences exchange feed',
  );
  await page.locator('.hud-actions button', { hasText: 'Paste text' }).click();
  await page.locator('.hud-paste textarea').fill(SOUL_SKEWER);
  await page.locator('.hud-paste button', { hasText: 'Check item' }).click();
  await page.waitForSelector('.hud-affix.is-derived');
  await page.waitForTimeout(300);
  const overlayHistory = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.priceCheck.history') || '[]'),
  );
  assert(
    overlayHistory.length === 1 && overlayHistory[0].name === 'Soul Skewer',
    'overlay price checks are saved to local history',
  );
  const hudBefore = await page.locator('.hud-tradelink a').getAttribute('href');
  const hudSellerHref = await page.locator('.hud-listings .listing-card__seller-link').first().getAttribute('href');
  const hudSellerQuery = hudSellerHref ? JSON.parse(decodeURIComponent(hudSellerHref.split('?q=')[1])).query : null;
  assert(
    hudSellerQuery?.type === undefined &&
      hudSellerQuery?.filters?.type_filters?.filters?.category?.option === 'weapon.dagger' &&
      hudSellerQuery?.filters?.type_filters?.filters?.rarity?.option === 'rare' &&
      hudSellerQuery?.filters?.trade_filters?.filters?.account?.input === 'InstantSeller#4072' &&
      hudSellerQuery?.stats?.[0]?.filters?.length === 0,
    'overlay Seller link filters the seller to rare daggers (category + rarity), not all items',
  );
  const overlaySearchCount = searches.length;
  await page.locator('.hud-affix.is-derived').first().locator('input[type=checkbox]').check();
  await page.waitForTimeout(500);
  const hudAfter = await page.locator('.hud-tradelink a').getAttribute('href');
  assert(searches.length === overlaySearchCount + 1, 'overlay derived toggle runs one immediate search');
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.equipment_filters?.filters?.pdps?.min === 345.95,
    'overlay search uses the calculated pdps.min = 345.95',
  );
  const hudMinAfterEnable = await page
    .locator('.hud-affix.is-derived')
    .first()
    .locator('input[type=number]')
    .first()
    .inputValue();
  assert(hudMinAfterEnable === '345.95', 'overlay fills the calculated value into the min box on enable');
  assert(
    Boolean(hudBefore && hudAfter && hudBefore !== hudAfter && hudAfter.endsWith(`/${searches.at(-1).id}`)),
    'overlay trade link updates to the new query',
  );
  const hudRow = await page
    .locator('.hud-affix.is-derived')
    .first()
    .evaluate((row) => ({
      on: row.classList.contains('is-on'),
      calc: row.querySelector('.hud-affix__calc')?.textContent?.trim(),
    }));
  assert(hudRow.on && hudRow.calc === '= 345.95', 'overlay derived row is on and shows raw calculated value');
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.indexed?.option === '12hours',
    'overlay searches default to listings no older than 12h',
  );
  const overlayAgeSelect = page.getByLabel('Listing age');
  await overlayAgeSelect.selectOption('3days');
  await page.waitForTimeout(500);
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.indexed?.option === '3days',
    'overlay listed age filter re-runs the search with 3days',
  );
  await overlayAgeSelect.selectOption('any');
  await page.waitForTimeout(500);
  assert(
    searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.indexed === undefined,
    'overlay listed age Any ignores listing age',
  );
  console.log('Overlay item comparison pin');
  const overlaySampleButton = page.locator('.hud-actions button', { hasText: 'Sample' });
  await overlaySampleButton.click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.waitForTimeout(200);
  const pinnedCompareText = await page.locator('.hud-compare').innerText();
  assert(
    /pinned/i.test(pinnedCompareText) &&
      pinnedCompareText.includes('Doom Loop') &&
      pinnedCompareText.includes('Pinned item - check another item'),
    'overlay Compare pins the checked item and prompts for the next one',
  );
  // Two more Sample clicks complete the 3-item cycle (back to Rare Ring) while
  // checking different items, so later Sample cycling starts from the same spot.
  await overlaySampleButton.click();
  await page.waitForTimeout(600);
  await overlaySampleButton.click();
  await page.waitForTimeout(600);
  const currentCompareText = await page.locator('.hud-compare').innerText();
  assert(
    /pinned/i.test(currentCompareText) &&
      /current/i.test(currentCompareText) &&
      currentCompareText.includes('Divine Orb') &&
      !currentCompareText.includes('Pinned item - check another item'),
    'overlay Compare shows pinned vs current item',
  );
  assert(
    currentCompareText.includes('No matching affixes'),
    'overlay Compare reports when the two items share no affixes',
  );
  await page.locator('.hud-compare__head button[aria-label="Unpin comparison"]').click();
  await page.waitForTimeout(200);
  assert((await page.locator('.hud-compare').count()) === 0, 'unpinning closes the overlay comparison panel');
  await page.locator('.hud-actions button', { hasText: 'Paste text' }).click();
  await page.locator('.hud-paste textarea').fill(SOUL_SKEWER);
  await page.locator('.hud-paste button', { hasText: 'Check item' }).click();
  await page.waitForTimeout(800);
  const overlayPriceFilter = page.locator('.hud-actions .price-filter');
  await overlayPriceFilter.getByLabel('Minimum price').fill('1');
  await overlayPriceFilter.getByLabel('Maximum price').fill('5');
  await overlayPriceFilter.getByLabel('Price currency').selectOption('chaos');
  await overlayPriceFilter.getByRole('button', { name: 'Apply price range' }).click();
  await page.waitForTimeout(500);
  assert(
    JSON.stringify(searches.at(-1)?.body?.query?.query?.filters?.trade_filters?.filters?.price) ===
      JSON.stringify({ option: 'chaos', min: 1, max: 5 }),
    'overlay price range sends price option chaos with min 1 and max 5',
  );
  await overlayPriceFilter.getByRole('button', { name: 'Clear price range' }).click();
  await page.waitForTimeout(500);
  const hudOpenSuffix = page.locator('.hud-affix.is-open-affix').filter({ hasText: 'Empty Suffix Modifiers' });
  await hudOpenSuffix.locator('input[type=checkbox]').check();
  await page.waitForTimeout(500);
  const hudOpenSuffixStat = searches
    .at(-1)
    ?.body?.query?.query?.stats?.[0]?.filters?.find((f) => f.id === 'pseudo.pseudo_number_of_empty_suffix_mods');
  assert(
    hudOpenSuffixStat?.value?.min === 1,
    'overlay Empty Suffix Modifiers toggle immediately searches for at least 1 open suffix',
  );
  assert(
    (await page.locator('.hud-affixes__divider').count()) === 1,
    'overlay divider separates the open prefix/suffix filters from the other modifiers',
  );
  await hudOpenSuffix.locator('input[type=checkbox]').uncheck();
  await page.waitForTimeout(500);

  console.log('Overlay Within tolerance chips');
  const quickGroup = page.locator('.hud-affixes__quick');
  const within80 = quickGroup.getByRole('button', { name: '80%', exact: true });
  const within90 = quickGroup.getByRole('button', { name: '90%', exact: true });
  const searchesBeforeTolerance = searches.length;
  await within80.click();
  await page.waitForTimeout(500);
  const activeWithin = async (button) =>
    button.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        active: el.classList.contains('is-active'),
        pressed: el.getAttribute('aria-pressed'),
        backgroundImage: style.backgroundImage,
        boxShadow: style.boxShadow,
        opacity: style.opacity,
      };
    });
  const within80State = await activeWithin(within80);
  assert(
    searches.length === searchesBeforeTolerance + 1 &&
      searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.find((f) => f.id === 'explicit.stat_physical_damage')
        ?.value?.min === 132,
    'clicking Within 80% immediately searches with 80% affix minimums',
  );
  assert(
    within80State.active &&
      within80State.pressed === 'true' &&
      within80State.backgroundImage.includes('linear-gradient') &&
      within80State.boxShadow !== 'none',
    'selected Within chip stays visibly highlighted (gold) while hovered and after searching',
  );
  assert(
    (await page.locator('.hud-affixes__hint').innerText()).includes('Minimums set to 80% of each roll'),
    'selected Within percentage is shown in the affix ranges footer',
  );

  // A fresh lookup keeps the chosen Within percentage and highlights it again.
  await page.locator('.hud-actions button', { hasText: 'Paste text' }).click();
  await page.locator('.hud-paste textarea').fill(SOUL_SKEWER);
  await page.locator('.hud-paste button', { hasText: 'Check item' }).click();
  await page.waitForTimeout(800);
  assert(
    searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.find((f) => f.id === 'explicit.stat_physical_damage')
      ?.value?.min === 132,
    'subsequent overlay lookups carry the selected Within percentage',
  );
  const within80AfterLookup = await activeWithin(within80);
  assert(
    within80AfterLookup.active && within80AfterLookup.pressed === 'true',
    'selected Within chip remains highlighted after a subsequent lookup',
  );

  await within90.click();
  await page.waitForTimeout(500);
  const within90State = await activeWithin(within90);
  const within80AfterChange = await activeWithin(within80);
  assert(
    within90State.active &&
      within90State.pressed === 'true' &&
      !within80AfterChange.active &&
      within80AfterChange.pressed === 'false',
    'changing the Within percentage moves the highlight to the newly selected chip',
  );
  assert(
    searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.find((f) => f.id === 'explicit.stat_physical_damage')
      ?.value?.min === 148,
    'changing Within to 90% recalculates minimums from the rolled values (148)',
  );

  // Manually editing a box clears the quick tolerance selection.
  const hudPhysicalMin = page
    .locator('.hud-affix')
    .filter({ hasText: 'increased Physical Damage' })
    .locator('input[type=number]')
    .first();
  await hudPhysicalMin.fill('150');
  await page.waitForTimeout(150);
  const withinAfterManualEdit = await quickGroup.evaluate((group) =>
    [...group.querySelectorAll('.tol-chip')].some(
      (chip) => chip.classList.contains('is-active') || chip.getAttribute('aria-pressed') === 'true',
    ),
  );
  assert(
    !withinAfterManualEdit && (await page.locator('.hud-affixes__hint').innerText()).includes('Ranges edited'),
    'manual range edits clear the Within chip highlight and mark ranges dirty',
  );

  console.log('Overlay Clear affixes');
  const clearAffixes = page.locator('.hud-affixes__clear');
  const applyAffixes = page.locator('.hud-affixes__apply');
  const clearState = await clearAffixes.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      text: el.textContent?.replace(/\s+/g, ' ').trim(),
      backgroundImage: style.backgroundImage,
      color: style.color,
      inWithinRow: Boolean(el.closest('.hud-affixes__quick')),
      afterWithinChips: Boolean(el.previousElementSibling?.classList.contains('tol-chip')),
      height: el.getBoundingClientRect().height,
      withinHeight: document.querySelector('.tol-chip')?.getBoundingClientRect().height ?? 0,
      disabled: el.disabled,
    };
  });
  assert(
    clearState.text === 'Clear' &&
      !clearState.disabled &&
      clearState.inWithinRow &&
      clearState.afterWithinChips &&
      clearState.height < clearState.withinHeight &&
      clearState.backgroundImage.includes('linear-gradient') &&
      clearState.color === 'rgb(20, 22, 26)',
    'Clear is a slim gray, black-text pill at the end of the Within row',
  );
  const searchesBeforeClear = searches.length;
  await clearAffixes.click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.hud-affix input[type=checkbox]:checked').count()) === 0 &&
      (await page.locator('.hud-affixes__count').innerText()).startsWith('0/'),
    'Clear unselects every selected affix',
  );
  assert(
    searches.length === searchesBeforeClear &&
      (await page.locator('.hud-affixes__hint').innerText()).includes('Ranges edited') &&
      !(await applyAffixes.isDisabled()) &&
      (await clearAffixes.isDisabled()),
    'Clear only unselects affixes (marks ranges dirty, leaves Apply & search enabled, disables Clear)',
  );
  await applyAffixes.click();
  await page.waitForTimeout(500);
  assert(
    searches.length === searchesBeforeClear + 1 &&
      searches.at(-1)?.body?.query?.query?.stats?.[0]?.filters?.length === 0 &&
      !(await page.locator('.hud-affixes__hint').innerText()).includes('Ranges edited'),
    'Apply & search after Clear runs the search using only base type and rarity',
  );

  console.log('Overlay affix metadata flyout');
  const arrowCounts = await page.evaluate(() => ({
    rows: document.querySelectorAll('.hud-affix').length,
    arrows: document.querySelectorAll('.hud-affix__expand').length,
  }));
  assert(
    arrowCounts.rows > 0 && arrowCounts.arrows === arrowCounts.rows,
    'every overlay affix row has a metadata arrow',
  );
  const hudExplicit = page.locator('.hud-affix').filter({ hasText: 'increased Physical Damage' });
  await hudExplicit.locator('.hud-affix__expand').click();
  await page.waitForTimeout(150);
  const hudExplicitMeta = await readMetaItems(hudExplicit);
  assert(
    ['Type: Explicit', 'Tier: T2', 'Affix: Tyrannical', 'Roll: 165 (155–169)'].every((line) =>
      hudExplicitMeta.includes(line),
    ),
    'overlay flyout shows the parsed type, tier, affix name and roll range',
  );
  const hudDerived = page.locator('.hud-affix.is-derived').first();
  await hudDerived.locator('.hud-affix__expand').click();
  await page.waitForTimeout(150);
  const hudDerivedMetaText = await hudDerived.locator('.affix-meta').innerText();
  assert(
    /derived threshold/i.test(hudDerivedMetaText) &&
      /345\.95/.test(hudDerivedMetaText) &&
      /formula/i.test(hudDerivedMetaText),
    'overlay derived row flyout shows the calculated value and formula',
  );

  console.log('Overlay listing keyboard navigation');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.hud-listings .listing-wrap.is-hotkey').count()) === 1 &&
      (await page.locator('.hud-listings__hint').count()) === 1,
    'ArrowDown highlights a listing and shows the keyboard hint',
  );

  console.log('Overlay lookup key-repeat guard');
  await page.evaluate(() => {
    window.__openedLookups = 0;
    window.__originalOpen = window.open;
    window.open = () => {
      window.__openedLookups += 1;
      return null;
    };
  });
  await page
    .locator('.hud-item__actions')
    .getByRole('button', { name: /Lookup/ })
    .click();
  await page.waitForTimeout(150);
  const lookupLogoSources = await page.evaluate(() =>
    [...document.querySelectorAll('.lookup-option__logo')].map((img) => img.getAttribute('src')),
  );
  assert(
    lookupLogoSources.join('|') === '/lookup/poe2-wiki.png|/lookup/poe2db.png|/lookup/poe2db.png',
    'Ctrl+Q lookup rows use PoE2 Wiki and PoE2DB logos for PoE 2 items',
  );
  await page.evaluate(() => {
    const repeated = new KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true });
    Object.defineProperty(repeated, 'repeat', { value: true });
    window.dispatchEvent(repeated);
  });
  await page.waitForTimeout(120);
  const afterRepeatedLookupKey = await page.evaluate(() => window.__openedLookups);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(120);
  const lookupRepeatState = await page.evaluate(() => ({
    opened: window.__openedLookups,
    stillOpen: Boolean(document.querySelector('.lookup-card')),
  }));
  await page.evaluate(() => {
    window.open = window.__originalOpen;
  });
  assert(
    afterRepeatedLookupKey === 0 && lookupRepeatState.opened === 1 && lookupRepeatState.stillOpen,
    'held lookup number keys do not repeatedly launch browser tabs while the chooser stays open',
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);

  console.log('Overlay Alerts clear');
  await page
    .locator('.hud-item__actions')
    .getByRole('button', { name: /^Watch$/ })
    .click();
  await page.waitForTimeout(700);
  const alertsPopulated = await page.evaluate(() => ({
    hits: document.querySelectorAll('.hud-hit').length,
    watches: [...document.querySelectorAll('.hud-watch')].map(
      (el) => el.textContent?.replace(/\s+/g, ' ').trim() || '',
    ),
  }));
  assert(
    alertsPopulated.hits === 1 && alertsPopulated.watches.some((text) => /1 new/.test(text)),
    'starting a live watch populates the Alerts tab with new listings',
  );
  await page.locator('.hud-watch button[title="Stop watching"]').click();
  await page.waitForTimeout(350);
  const stoppedAlerts = await page.evaluate(() => ({
    stopped: [...document.querySelectorAll('.hud-watch')].some((el) => /stopped/i.test(el.textContent || '')),
    hits: document.querySelectorAll('.hud-hit').length,
    clearVisible: Boolean(document.querySelector('.hud-alerts-toolbar__clear')),
  }));
  assert(
    stoppedAlerts.stopped && stoppedAlerts.hits === 1 && stoppedAlerts.clearVisible && liveWatch.stopped === 1,
    'stopping a watch keeps its alerts visible with a small Clear alerts button',
  );
  await page.getByRole('button', { name: /Clear alerts/ }).click();
  await page.waitForTimeout(200);
  const clearedAlerts = await page.evaluate(() => ({
    hits: document.querySelectorAll('.hud-hit').length,
    watches: document.querySelectorAll('.hud-watch').length,
    clearButton: Boolean(document.querySelector('.hud-alerts-toolbar__clear')),
    empty: Boolean(document.querySelector('.empty-state')),
  }));
  assert(
    clearedAlerts.hits === 0 && clearedAlerts.watches === 0 && !clearedAlerts.clearButton && clearedAlerts.empty,
    'Clear alerts removes hit listings and stopped watches, returning Alerts to its empty state',
  );
  await page.locator('.hud__tab').filter({ hasText: 'Price' }).click();
  await page.waitForTimeout(120);

  console.log('Overlay collapse and expand');
  await page.getByRole('button', { name: 'Collapse overlay' }).click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.hud--collapsed').count()) === 1 && (await page.locator('.hud__tabs').count()) === 0,
    'overlay collapses to its compact header strip',
  );
  await page.getByRole('button', { name: 'Expand overlay' }).click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.hud--collapsed').count()) === 0 && (await page.locator('.hud__tabs').count()) === 1,
    'Expand restores the overlay tabs',
  );

  console.log('Overlay sample cycling');
  const overlaySample = page.locator('.hud-actions button', { hasText: 'Sample' });
  const sampleNames = [];
  for (let i = 0; i < 4; i++) {
    await overlaySample.click();
    await page.waitForTimeout(600);
    sampleNames.push(await page.locator('.hud-item__name').innerText());
  }
  assert(
    sampleNames.join(',') === 'Doom Loop,Headhunter,Divine Orb,Doom Loop',
    'overlay Sample cycles through Rare Ring, Unique Belt, Currency and back',
  );
  const historyAfterSamples = await page.evaluate(
    () => JSON.parse(localStorage.getItem('exileTrader.v1.priceCheck.history') || '[]').length,
  );
  assert(historyAfterSamples === 1, 'overlay Sample buttons do not add history entries');

  console.log('Overlay recent checks and clear item');
  const overlayRecent = page.locator('.hud-recent__item');
  const checkedLabel = await page.locator('.hud-item__checked').innerText();
  assert(
    (await overlayRecent.count()) > 0 && /checked\s+(?:just now|\d+[mhd]\s+ago)/i.test(checkedLabel),
    'overlay labels the last checked time and shows the recent history strip',
  );
  const overlayRecentNameClass = await overlayRecent.first().locator('.hud-recent__name').getAttribute('class');
  assert(
    Boolean(overlayRecentNameClass?.includes('rarity-text-rare')),
    'overlay recent item names use their rarity color',
  );
  await page.getByRole('button', { name: 'Clear last checked item' }).click();
  await page.waitForTimeout(180);
  assert(
    (await page.locator('.hud-idle').count()) === 1 &&
      (await page.locator('.hud-item__name').count()) === 0 &&
      (await overlayRecent.count()) > 0,
    'Clear last checked item returns the HUD to idle while keeping recent checks',
  );
  await overlayRecent.first().click();
  await page.waitForTimeout(700);
  const reopenedRecent = await page.evaluate(() => ({
    name: document.querySelector('.hud-item__name')?.textContent?.trim() || '',
    checked: document.querySelector('.hud-item__checked')?.textContent?.trim() || '',
  }));
  assert(
    Boolean(reopenedRecent.name) && /checked\s+(?:just now|\d+[mhd]\s+ago)/i.test(reopenedRecent.checked),
    'clicking a recent history entry reloads and re-checks that item',
  );

  console.log('Overlay Tools: quick convert and stopwatch');
  await page.locator('.hud__tab').filter({ hasText: 'Tools' }).click();
  await page.waitForTimeout(150);
  const convertState = await page.evaluate(() => {
    const from = document.querySelector('select[aria-label="From currency"]');
    const to = document.querySelector('select[aria-label="To currency"]');
    const amount = document.querySelector('.hud-convert input');
    const marker = document.querySelector('.hud-convert__to');
    return {
      from: from ? from.value : '',
      to: to ? to.value : '',
      amount: amount ? amount.value : '',
      marker: marker?.textContent?.trim() || '',
      fromWidth: from ? from.getBoundingClientRect().width : 0,
      toWidth: to ? to.getBoundingClientRect().width : 0,
      fromOptions: from ? [...from.options].map((option) => option.textContent?.trim() || '') : [],
      toOptions: to ? [...to.options].map((option) => option.textContent?.trim() || '') : [],
      result: document.querySelector('.hud-convert__result')?.textContent?.replace(/\s+/g, ' ').trim() || '',
    };
  });
  assert(
    convertState.from === 'divine' &&
      convertState.to === 'chaos' &&
      convertState.amount === '1' &&
      convertState.marker === 'TO' &&
      convertState.toWidth >= 150 &&
      Math.abs(convertState.toWidth - convertState.fromWidth) <= 2 &&
      convertState.fromOptions[0] === 'Chaos Orb' &&
      convertState.fromOptions[1] === 'Divine Orb' &&
      convertState.fromOptions[2] === 'Mirror of Kalandra' &&
      convertState.fromOptions[3] === 'Exalted Orb' &&
      convertState.toOptions[0] === 'Chaos Orb' &&
      convertState.toOptions[1] === 'Mirror of Kalandra' &&
      convertState.toOptions[2] === 'Exalted Orb' &&
      /20\s+chaos/i.test(convertState.result),
    'Quick convert defaults to 1 Div -> Chaos with a TO label, wide target dropdown, and Chaos/Divine/Mirror-first alphabetical options',
  );
  await page.locator('.hud-stopwatch-actions button').first().click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Collapse overlay' }).click();
  await page.waitForTimeout(150);
  const collapsedClock = async () => {
    const text = await page.locator('.hud-collapsed-stopwatch').innerText();
    const match = text.match(/(\d{2}):(\d{2})\.(\d)/);
    return {
      text,
      ticks: match ? Number(match[1]) * 600 + Number(match[2]) * 10 + Number(match[3]) : -1,
    };
  };
  const collapsedWatchFirst = await collapsedClock();
  await page.waitForTimeout(700);
  const collapsedWatchSecond = await collapsedClock();
  assert(
    (await page.locator('.hud--collapsed .hud-collapsed-stopwatch').count()) === 1 &&
      collapsedWatchFirst.text.includes('Stopwatch') &&
      collapsedWatchFirst.ticks >= 0 &&
      collapsedWatchSecond.ticks > collapsedWatchFirst.ticks,
    'a running stopwatch stays visible and keeps ticking under the collapsed overlay',
  );
  await page.getByRole('button', { name: 'Expand overlay' }).click();
  await page.waitForTimeout(200);
  const resumedWatchState = await page.evaluate(() => ({
    button: document.querySelector('.hud-stopwatch-actions button')?.textContent?.replace(/\s+/g, ' ').trim() || '',
    time: document.querySelector('.hud-stopwatch')?.textContent?.trim() || '',
    toolTab: document.querySelector('.hud__tab.is-active')?.textContent?.replace(/\s+/g, ' ').trim() || '',
  }));
  assert(
    /Pause/.test(resumedWatchState.button) &&
      /Tools/.test(resumedWatchState.toolTab) &&
      resumedWatchState.time !== '00:00.0',
    'expanding the overlay returns to Tools with the stopwatch still running',
  );
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /Preview overlay/ }).click();
  await page.waitForTimeout(500);
  await page.locator('.hud__tab').filter({ hasText: 'Tools' }).click();
  await page.waitForTimeout(150);
  const resetWatchState = await page.evaluate(() => ({
    button: document.querySelector('.hud-stopwatch-actions button')?.textContent?.replace(/\s+/g, ' ').trim() || '',
    time: document.querySelector('.hud-stopwatch')?.textContent?.trim() || '',
    collapsedWatch: document.querySelectorAll('.hud-collapsed-stopwatch').length,
  }));
  assert(
    /Start/.test(resetWatchState.button) && resetWatchState.time === '00:00.0' && resetWatchState.collapsedWatch === 0,
    'closing the overlay stops and resets the stopwatch',
  );

  console.log('Settings: hotkeys reference and recorder');
  await page.goto(`${server.url}/?view=settings`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  await page.getByRole('tab', { name: /^Hotkeys$/ }).click();
  await page.waitForTimeout(150);
  assert(
    (await page.getByRole('tab', { name: /^Hotkeys$/ }).getAttribute('aria-selected')) === 'true' &&
      !(await page.getByLabel('Overlay opacity', { exact: true }).isVisible()),
    'General settings uses compact section tabs instead of one long column',
  );
  const hotkeyPanelText = (await page.locator('.hotkeys-panel').textContent()) || '';
  assert(
    /Hotkeys & shortcuts/.test(hotkeyPanelText) &&
      /Show \/ hide the overlay HUD/.test(hotkeyPanelText) &&
      /Copy Item \(Advanced Descriptions\)/.test(hotkeyPanelText) &&
      /Toolbox macro/.test(hotkeyPanelText),
    'Settings lists global, fixed and macro hotkeys with descriptions',
  );
  const overlayHotkeyInput = page.getByLabel('Overlay toggle hotkey');
  await overlayHotkeyInput.click();
  await page.keyboard.press('Control+Shift+F8');
  await page.waitForTimeout(100);
  assert(
    (await overlayHotkeyInput.inputValue()) === 'Ctrl+Shift+F8',
    'hotkey recorder captures a new overlay combination',
  );
  await page.getByRole('button', { name: /Apply hotkeys/ }).click();
  await page.waitForTimeout(200);
  const savedSettings = await page.evaluate(() => JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}'));
  assert(
    savedSettings.overlayKey === 'Ctrl+Shift+F8',
    'Apply hotkeys persists the custom overlay hotkey in browser preview',
  );
  await page.getByRole('tab', { name: /Overlay & messages/ }).click();
  await page.waitForTimeout(150);
  const opacitySlider = page.getByLabel('Overlay opacity', { exact: true });
  await opacitySlider.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const savedWithOpacity = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}'),
  );
  assert(savedWithOpacity.overlayOpacity === 0.75, 'overlay opacity slider persists the chosen opacity');
  const tradeOpacitySlider = page.getByLabel('Trade overlay opacity', { exact: true });
  await tradeOpacitySlider.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const savedWithTradeOpacity = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}'),
  );
  assert(
    savedWithTradeOpacity.tradeOverlayOpacity === 0.5 && savedWithTradeOpacity.overlayOpacity === 0.75,
    'trade overlay opacity is stored separately from the price-check overlay opacity',
  );
  await page.getByLabel('Lock trade overlay position').check();
  await page.waitForTimeout(150);
  const savedWithTradeLock = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}'),
  );
  assert(savedWithTradeLock.tradeOverlayLocked === true, 'Lock trade overlay position persists in settings');
  assert(
    (await page.getByLabel('Trade overlay display').inputValue()) === 'auto',
    'trade overlay display setting defaults to auto (dot when empty)',
  );
  await page.getByLabel('Still available message template').fill('@{player} is {item} still for sale in {league}?');
  await page.getByLabel('Thank buyer message template').fill('@{player} thank you for buying {item}!');
  await page.getByLabel('Thank seller message template').fill('@{player} thanks for the trade!');
  await page.waitForTimeout(180);
  const savedTemplates = await page.evaluate(() => JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}'));
  assert(
    savedTemplates.tradeMessageTemplates?.stillAvailable === '@{player} is {item} still for sale in {league}?' &&
      savedTemplates.tradeMessageTemplates?.thankBuyer === '@{player} thank you for buying {item}!' &&
      savedTemplates.tradeMessageTemplates?.thankSeller === '@{player} thanks for the trade!',
    'trade overlay message templates persist in settings',
  );
  const scaleSlider = page.getByLabel('Overlay scale');
  await scaleSlider.focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.getByLabel('Start overlay collapsed').check();
  await page.waitForTimeout(150);
  const savedWithScale = await page.evaluate(() => JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}'));
  assert(
    savedWithScale.overlayScale === 1.1 && savedWithScale.overlayStartCollapsed === true,
    'overlay scale and start-collapsed settings persist',
  );
  await page.getByRole('tab', { name: /Data & about/ }).click();
  await page.waitForTimeout(150);
  const dataTabText = await page.locator('.settings-grid').innerText();
  assert(
    /Data, cache & privacy/.test(dataTabText) && /PoE Mirror Trader/.test(dataTabText),
    'Data & about tab shows the privacy and about panels',
  );
  const releasesLink = page.locator('.about-releases a');
  assert(
    (await releasesLink.getAttribute('href')) === 'https://github.com/BlackMyrmidon/poe-mirror-trader/releases' &&
      (await releasesLink.innerText()).includes('View releases on GitHub'),
    'About panel links to the GitHub Releases page for manual updates',
  );

  console.log('Separate trade requests overlay');
  await page.goto(`${server.url}/?tradeOverlay=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(350);
  await page.evaluate(() => localStorage.setItem('exileTrader.v1.tracker.offers', '[]'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(650);
  const dotState = await page.evaluate(() => {
    const root = document.querySelector('.trade-overlay-root');
    const dot = document.querySelector('.trade-overlay__dot');
    const core = document.querySelector('.trade-overlay__dot-core');
    if (!dot || !core) return null;
    const dotStyle = getComputedStyle(dot);
    const coreStyle = getComputedStyle(core);
    return {
      isDot: Boolean(root?.classList.contains('is-dot')),
      hasCard: Boolean(document.querySelector('.trade-overlay__card')),
      dotBackground: dotStyle.backgroundImage,
      dotBorder: dotStyle.borderTopColor,
      coreBackground: coreStyle.backgroundImage,
      dotSize: Math.round(dot.getBoundingClientRect().width),
      dotOpacity: dotStyle.opacity,
    };
  });
  assert(
    Boolean(dotState) &&
      dotState.isDot &&
      !dotState.hasCard &&
      dotState.dotBackground.includes('radial-gradient') &&
      dotState.dotBorder.includes('132, 238, 178') &&
      dotState.coreBackground.includes('radial-gradient') &&
      dotState.dotSize === 30 &&
      dotState.dotOpacity === '0.25',
    'empty trade overlay defaults to a compact transparent green dot with a yellow center at 25% opacity',
  );
  await page.locator('.trade-overlay__dot').click();
  await page.waitForTimeout(180);
  const expandedFromDot = await page.evaluate(() => {
    const card = document.querySelector('.trade-overlay__card');
    return {
      hasCard: Boolean(card),
      display: JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}').tradeOverlayDisplay,
      opacity: card ? getComputedStyle(card).opacity : '',
    };
  });
  assert(
    expandedFromDot.hasCard && expandedFromDot.opacity === '0.5' && expandedFromDot.display === 'full',
    'clicking the dot expands the full overlay and keeps the full display setting until switched',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(150);
  const emptyBlurredOpacity = await page.locator('.trade-overlay__card').evaluate((el) => getComputedStyle(el).opacity);
  assert(
    emptyBlurredOpacity === '0.15' && (await page.locator('.trade-overlay-root.is-blurred.is-empty').count()) === 1,
    'manually expanded empty trade overlay fades very low when the window loses focus',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForTimeout(120);
  await page.getByRole('button', { name: 'Minimize trade overlay to dot' }).click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.trade-overlay__dot').count()) === 1 &&
      (await page.locator('.trade-overlay__card').count()) === 0 &&
      (await page.evaluate(
        () => JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}').tradeOverlayDisplay,
      )) === 'dot',
    'minimizing returns to the dot and keeps dot display until switched',
  );
  await page.locator('.trade-overlay__dot').click();
  await page.waitForTimeout(150);

  const tradeNow = Date.now();
  const tradeOffersSeed = [
    {
      id: 'in-new',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'BuyerOne',
      item: 'Doom Loop Sapphire Ring',
      priceAmount: 12,
      priceCurrency: 'divine',
      message:
        '@From BuyerOne: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine in Conquerors of Wraeclast',
      receivedAt: tradeNow - 60_000,
      status: 'new',
      source: 'log',
    },
    {
      id: 'out-inv',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'out',
      buyer: 'SellerTwo',
      item: 'Headhunter Heavy Belt',
      priceAmount: 280,
      priceCurrency: 'divine',
      message:
        '@To SellerTwo Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast',
      receivedAt: tradeNow - 120_000,
      status: 'invited',
      source: 'log',
    },
    {
      id: 'in-done',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'BuyerDone',
      item: 'Divine Orb',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@From BuyerDone: Hi, I would like to buy your Divine Orb listed for 1 divine',
      receivedAt: tradeNow - 180_000,
      status: 'completed',
      completedAt: tradeNow - 30_000,
      source: 'log',
    },
    {
      id: 'in-decline',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'BuyerDecline',
      item: 'Chaos Orb',
      priceAmount: 1,
      priceCurrency: 'chaos',
      message: '@From BuyerDecline: Hi, I would like to buy your Chaos Orb listed for 1 chaos',
      receivedAt: tradeNow - 30_000,
      status: 'new',
      source: 'log',
    },
    {
      id: 'old-done',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'OldHistory',
      item: 'Old Item',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@From OldHistory: old completed offer without completedAt',
      receivedAt: tradeNow - 500_000,
      status: 'completed',
      source: 'log',
    },
  ];
  await page.evaluate((offers) => {
    localStorage.setItem('exileTrader.v1.tracker.offers', JSON.stringify(offers));
  }, tradeOffersSeed);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);

  const tradeOverlayState = await page.evaluate(() => {
    const root = document.querySelector('.trade-overlay-root');
    const card = document.querySelector('.trade-overlay__card');
    return {
      rootLocked: Boolean(root?.classList.contains('is-locked')),
      rootDraggable: Boolean(root?.querySelector('.trade-overlay__head.is-draggable')),
      opacity: card ? getComputedStyle(card).opacity : '',
      cards: [...document.querySelectorAll('.trade-request')].map((cardEl) =>
        cardEl.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    };
  });
  assert(
    tradeOverlayState.rootLocked &&
      !tradeOverlayState.rootDraggable &&
      tradeOverlayState.opacity === '0.5' &&
      tradeOverlayState.cards.length === 4 &&
      !tradeOverlayState.cards.some((text) => text?.includes('OldHistory')),
    'trade overlay uses its own opacity and lock settings, stays full after reload, and hides old completed history',
  );
  assert(
    tradeOverlayState.cards.some((text) => /Buyer\s*BuyerOne/.test(text || '')) &&
      tradeOverlayState.cards.some((text) => /You whispered\s*SellerTwo/.test(text || '')),
    'trade overlay shows both incoming and outgoing in-person requests',
  );
  const coherentActionLayout = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.trade-request')];
    const measure = (buyer, label) => {
      const card = cards.find((el) => el.textContent?.includes(buyer));
      if (!card) return null;
      const button = [...card.querySelectorAll('.trade-request__actions .btn')].find(
        (el) => el.textContent?.trim() === label,
      );
      if (!button) return null;
      const cr = card.getBoundingClientRect();
      const br = button.getBoundingClientRect();
      return { height: Math.round(cr.height), offset: Math.round(br.top - cr.top) };
    };
    return { incoming: measure('BuyerOne', 'Decline'), outgoing: measure('SellerTwo', 'Cancel') };
  });
  assert(
    Boolean(
      coherentActionLayout?.incoming &&
      coherentActionLayout.outgoing &&
      coherentActionLayout.incoming.height === coherentActionLayout.outgoing.height &&
      Math.abs(coherentActionLayout.incoming.offset - coherentActionLayout.outgoing.offset) <= 1,
    ),
    'buyer and seller request cards share the taller height and align Decline/Cancel vertically',
  );
  await page.getByRole('button', { name: 'Unlock trade overlay position' }).click();
  await page.waitForTimeout(150);
  assert(
    (await page.locator('.trade-overlay__head.is-draggable').count()) === 1 &&
      (await page.evaluate(
        () => JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}').tradeOverlayLocked,
      )) === false,
    'trade overlay lock button unlocks dragging and updates the shared setting',
  );

  const tradeCard = (buyer) => page.locator('.trade-request').filter({ hasText: buyer });
  const inNewCard = tradeCard('BuyerOne');
  const outInvCard = tradeCard('SellerTwo');
  const inDoneCard = tradeCard('BuyerDone');
  const clipboardText = () => page.evaluate(() => navigator.clipboard.readText());
  const storedOffer = (id) =>
    page.evaluate((offerId) => {
      const offers = JSON.parse(localStorage.getItem('exileTrader.v1.tracker.offers') || '[]');
      return offers.find((offer) => offer.id === offerId);
    }, id);

  const incomingLabels = (await inNewCard.locator('button').allInnerTexts()).map((t) => t.trim());
  const outgoingLabels = (await outInvCard.locator('button').allInnerTexts()).map((t) => t.trim());
  assert(
    ['Invite', 'My Hideout', 'Still interested?', 'Decline'].every((label) => incomingLabels.includes(label)) &&
      !incomingLabels.includes('Seller Hideout') &&
      !incomingLabels.includes('Thank buyer'),
    'incoming seller actions include Invite, My Hideout, Still interested? and Decline',
  );
  assert(
    ['Seller Hideout', 'Still available?', 'Whisper again', 'Trade', 'Mark bought', 'Cancel'].every((label) =>
      outgoingLabels.includes(label),
    ) && !outgoingLabels.includes('Still interested?'),
    'outgoing buyer actions include Seller Hideout, Still available?, Whisper again, Trade and Mark bought',
  );

  await inNewCard.getByRole('button', { name: /Still interested\?/ }).click();
  await page.waitForTimeout(200);
  assert(
    (await clipboardText()) === '@BuyerOne are you still interested in Doom Loop Sapphire Ring for 12 divine?' &&
      typeof (await storedOffer('in-new')).stillInterestedAt === 'number' &&
      (await inNewCard.innerText()).includes('asked if still interested in Doom Loop Sapphire Ring for 12 div'),
    'Still interested? sends item/price follow-up and shows the asked state',
  );
  await inNewCard.getByRole('button', { name: /My Hideout/ }).click();
  await page.waitForTimeout(200);
  assert((await clipboardText()) === '/hideout', 'My Hideout uses your own /hideout command');
  await inNewCard.getByRole('button', { name: /^Invite$/ }).click();
  await page.waitForTimeout(250);
  assert(
    (await clipboardText()) === '/invite BuyerOne' && (await storedOffer('in-new')).status === 'invited',
    'Invite sends /invite and advances the incoming request to invited',
  );
  assert(
    (await inNewCard.getByRole('button', { name: /^Trade$/ }).count()) === 1,
    'invited incoming request shows the Trade action',
  );
  await inNewCard.getByRole('button', { name: /^Trade$/ }).click();
  await page.waitForTimeout(250);
  assert(
    (await clipboardText()) === '/tradewith BuyerOne' &&
      (await storedOffer('in-new')).status === 'trading' &&
      (await inNewCard.getByRole('button', { name: /Mark sold/ }).count()) === 1,
    'Trade sends /tradewith and advances the request to trading with Mark sold',
  );
  await inNewCard.getByRole('button', { name: /Mark sold/ }).click();
  await page.waitForTimeout(350);
  const saleEntries = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.tracker.sales') || '[]'),
  );
  assert(
    (await storedOffer('in-new')).status === 'completed' &&
      typeof (await storedOffer('in-new')).completedAt === 'number' &&
      saleEntries.some((sale) => sale.item === 'Doom Loop Sapphire Ring' && sale.revenuePrimary > 0) &&
      (await inNewCard.getByRole('button', { name: /Thank buyer/ }).count()) === 1,
    'Mark sold records the sale, completes the request and offers Thank buyer',
  );

  await outInvCard.getByRole('button', { name: /Seller Hideout/ }).click();
  await page.waitForTimeout(200);
  assert((await clipboardText()) === '/hideout SellerTwo', 'Seller Hideout sends /hideout to the seller');
  await outInvCard.getByRole('button', { name: /Still available\?/ }).click();
  await page.waitForTimeout(200);
  assert(
    (await clipboardText()) === '@SellerTwo is Headhunter Heavy Belt still for sale in Conquerors of Wraeclast?' &&
      (await outInvCard.innerText()).includes('asked if Headhunter Heavy Belt for 280 div is still available'),
    'Still available? asks the seller with the customized template and shows the asked state',
  );
  await outInvCard.getByRole('button', { name: /Whisper again/ }).click();
  await page.waitForTimeout(200);
  assert(
    (await clipboardText()) === tradeOffersSeed[1].message,
    'Whisper again resends the original outgoing trade whisper',
  );
  await outInvCard.getByRole('button', { name: /^Trade$/ }).click();
  await page.waitForTimeout(250);
  assert(
    (await outInvCard.getByRole('button', { name: /^Mark bought$/ }).count()) === 1 &&
      (await outInvCard.getByRole('button', { name: /^Cancel$/ }).count()) === 1 &&
      (await storedOffer('out-inv')).status === 'trading',
    'outgoing Trade advances to trading with Mark bought and Cancel',
  );
  await outInvCard.getByRole('button', { name: /^Mark bought$/ }).click();
  await page.waitForTimeout(350);
  const boughtOffer = await storedOffer('out-inv');
  assert(
    boughtOffer.status === 'completed' &&
      typeof boughtOffer.completedAt === 'number' &&
      boughtOffer.thankedAt == null &&
      (await clipboardText()) === '@SellerTwo thanks for the trade!' &&
      (await outInvCard.getByRole('button', { name: /Thank seller/ }).count()) === 1 &&
      !(await outInvCard.getByRole('button', { name: /Thank seller/ }).isDisabled()) &&
      (await outInvCard.getByRole('button', { name: /Dismiss/ }).count()) === 1,
    'Mark bought sends the customized Thank seller message and leaves the Completed buttons manually usable',
  );
  await outInvCard.getByRole('button', { name: /Thank seller/ }).click();
  await page.waitForTimeout(250);
  assert(
    (await clipboardText()) === '@SellerTwo thanks for the trade!' &&
      typeof (await storedOffer('out-inv')).thankedAt === 'number' &&
      (await outInvCard.getByRole('button', { name: /Thanks sent/ }).isDisabled()),
    'completed outgoing request can still manually send a thank-you once',
  );

  await inDoneCard.getByRole('button', { name: /Thank buyer/ }).click();
  await page.waitForTimeout(250);
  assert(
    (await clipboardText()) === '@BuyerDone thank you for buying Divine Orb!' &&
      typeof (await storedOffer('in-done')).thankedAt === 'number' &&
      (await inDoneCard.getByRole('button', { name: /Thanks sent/ }).isDisabled()),
    'completed purchase from a buyer sends the customized Thank buyer template and disables the button',
  );
  await inDoneCard.getByRole('button', { name: /Dismiss/ }).click();
  await page.waitForTimeout(200);
  assert(
    (await tradeCard('BuyerDone').count()) === 0 &&
      typeof (await storedOffer('in-done')).overlayDismissedAt === 'number',
    'Dismiss hides a completed request without deleting tracker history',
  );

  const declineCard = tradeCard('BuyerDecline');
  const declineSentinel = 'decline-does-not-send-a-message';
  await page.evaluate((text) => navigator.clipboard.writeText(text), declineSentinel);
  await declineCard.getByRole('button', { name: /^Decline$/ }).click();
  await page.waitForTimeout(250);
  assert(
    (await storedOffer('in-decline')).status === 'declined' &&
      (await tradeCard('BuyerDecline').count()) === 0 &&
      (await clipboardText()) === declineSentinel,
    'Decline closes the request locally without sending or copying any message',
  );
  const toastPlacement = await page.evaluate(() => {
    const card = document.querySelector('.trade-overlay__card')?.getBoundingClientRect();
    const host = document.querySelector('.trade-overlay__stack > .toast-host')?.getBoundingClientRect();
    if (!card || !host) return null;
    return {
      cardBottom: card.bottom,
      cardLeft: card.left,
      cardWidth: card.width,
      hostTop: host.top,
      hostLeft: host.left,
      hostWidth: host.width,
      toasts: document.querySelectorAll('.trade-overlay__stack > .toast-host .toast').length,
    };
  });
  assert(
    Boolean(toastPlacement) &&
      toastPlacement.toasts > 0 &&
      toastPlacement.hostTop >= toastPlacement.cardBottom &&
      Math.abs(toastPlacement.hostLeft - toastPlacement.cardLeft) < 2 &&
      Math.abs(toastPlacement.hostWidth - toastPlacement.cardWidth) < 2,
    'trade action notifications sit directly below the overlay card instead of covering its buttons',
  );

  console.log('Trade overlay many requests scroll');
  const manyNow = Date.now();
  const manyOffers = Array.from({ length: 7 }, (_, index) => ({
    id: `many-${index + 1}`,
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    direction: index % 2 === 0 ? 'in' : 'out',
    buyer: `ManyBuyer${index + 1}`,
    item: `Stacked Request Item ${index + 1}`,
    priceAmount: index + 1,
    priceCurrency: 'divine',
    message: `@From ManyBuyer${index + 1}: Hi, I would like to buy your Stacked Request Item ${index + 1} listed for ${index + 1} divine in Conquerors of Wraeclast`,
    receivedAt: manyNow - index * 1000,
    status: 'new',
    source: 'log',
  }));
  await page.evaluate((offers) => {
    localStorage.setItem('exileTrader.v1.tracker.offers', JSON.stringify(offers));
  }, manyOffers);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const manyBeforeScroll = await page.evaluate(() => {
    const list = document.querySelector('.trade-overlay__list');
    if (!list) return null;
    const cards = [...list.querySelectorAll('.trade-request')].map((el) => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, height: rect.height };
    });
    return {
      count: cards.length,
      cards,
      overflowY: getComputedStyle(list).overflowY,
      scrollHeight: list.scrollHeight,
      clientHeight: list.clientHeight,
    };
  });
  await page.evaluate(() => {
    const list = document.querySelector('.trade-overlay__list');
    if (list) list.scrollTop = list.scrollHeight;
  });
  await page.waitForTimeout(150);
  const manyAfterScroll = await page.evaluate(() => {
    const list = document.querySelector('.trade-overlay__list');
    if (!list) return null;
    const last = list.querySelector('.trade-request:last-child');
    const listRect = list.getBoundingClientRect();
    const lastRect = last?.getBoundingClientRect();
    const actionsRect = last?.querySelector('.trade-request__actions')?.getBoundingClientRect();
    return {
      scrollTop: list.scrollTop,
      atBottom: list.scrollTop + list.clientHeight >= list.scrollHeight - 2,
      lastBottom: lastRect?.bottom ?? Infinity,
      actionsBottom: actionsRect?.bottom ?? Infinity,
      listBottom: listRect.bottom,
    };
  });
  assert(
    manyBeforeScroll?.count === 7 &&
      manyBeforeScroll.overflowY === 'auto' &&
      manyBeforeScroll.scrollHeight > manyBeforeScroll.clientHeight &&
      manyBeforeScroll.cards.every(
        (card, index) => index === 0 || card.top >= manyBeforeScroll.cards[index - 1].bottom,
      ) &&
      manyAfterScroll?.atBottom &&
      manyAfterScroll.lastBottom <= manyAfterScroll.listBottom &&
      manyAfterScroll.actionsBottom <= manyAfterScroll.lastBottom,
    'trade overlay keeps full request cards and scrolls the list when many requests are shown',
  );

  console.log('Trade overlay stale requests and auto-dismiss');
  const timedNow = Date.now();
  const timedOffers = [
    {
      id: 'timed-latest',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'LatestOld',
      item: 'Latest Old Ring',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@From LatestOld: latest old request',
      receivedAt: timedNow - 30_000,
      status: 'new',
      source: 'log',
    },
    {
      id: 'timed-older',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'OlderEight',
      item: 'Eight Minute Ring',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@From OlderEight: eight minute old request',
      receivedAt: timedNow - 8 * 60_000,
      status: 'new',
      source: 'log',
    },
    {
      id: 'timed-expired',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'ExpiredOld',
      item: 'Expired Ring',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@From ExpiredOld: expired old request',
      receivedAt: timedNow - 21 * 60_000,
      status: 'new',
      source: 'log',
    },
    {
      id: 'timed-out-recent-done',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'out',
      buyer: 'RecentBought',
      item: 'Recently Bought Ring',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@To RecentBought: recent completed purchase',
      receivedAt: timedNow - 2 * 60_000,
      status: 'completed',
      completedAt: timedNow - 60_000,
      source: 'log',
    },
    {
      id: 'timed-out-old-done',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'out',
      buyer: 'OldBought',
      item: 'Old Bought Ring',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@To OldBought: old completed purchase',
      receivedAt: timedNow - 4 * 60_000,
      status: 'completed',
      completedAt: timedNow - 3 * 60_000,
      source: 'log',
    },
    {
      id: 'timed-in-recent-done',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      direction: 'in',
      buyer: 'IncomingDone',
      item: 'Completed Sale Ring',
      priceAmount: 1,
      priceCurrency: 'divine',
      message: '@From IncomingDone: completed incoming sale',
      receivedAt: timedNow - 3 * 60_000,
      status: 'completed',
      completedAt: timedNow - 3 * 60_000,
      source: 'log',
    },
  ];
  await page.evaluate((offers) => {
    localStorage.setItem('exileTrader.v1.tracker.offers', JSON.stringify(offers));
  }, timedOffers);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const timedState = await page.evaluate(() => ({
    cards: [...document.querySelectorAll('.trade-request')].map((el) => ({
      text: el.textContent?.replace(/\s+/g, ' ').trim() || '',
      stale: el.classList.contains('is-stale'),
      opacity: getComputedStyle(el).opacity,
    })),
    offers: JSON.parse(localStorage.getItem('exileTrader.v1.tracker.offers') || '[]'),
  }));
  const latestOldCard = timedState.cards.find((card) => card.text.includes('LatestOld'));
  const olderSixCard = timedState.cards.find((card) => card.text.includes('OlderEight'));
  const expiredStored = timedState.offers.find((offer) => offer.id === 'timed-expired');
  const recentBoughtStored = timedState.offers.find((offer) => offer.id === 'timed-out-recent-done');
  const oldBoughtStored = timedState.offers.find((offer) => offer.id === 'timed-out-old-done');
  const incomingDoneStored = timedState.offers.find((offer) => offer.id === 'timed-in-recent-done');
  assert(
    Boolean(latestOldCard) && !latestOldCard.stale && latestOldCard.opacity === '1',
    'latest request stays fully visible before the 10 minute threshold',
  );
  assert(
    Boolean(olderSixCard) && olderSixCard.stale && olderSixCard.opacity === '0.3',
    'non-latest requests older than 5 minutes fade to 30% opacity',
  );
  assert(
    !timedState.cards.some((card) => card.text.includes('ExpiredOld')) &&
      expiredStored?.status === 'declined' &&
      typeof expiredStored?.overlayDismissedAt === 'number',
    'requests older than 20 minutes are automatically dismissed without sending a message',
  );
  assert(
    timedState.cards.some((card) => card.text.includes('RecentBought')) &&
      typeof recentBoughtStored?.completedAt === 'number' &&
      recentBoughtStored.overlayDismissedAt == null &&
      !timedState.cards.some((card) => card.text.includes('OldBought')) &&
      typeof oldBoughtStored?.overlayDismissedAt === 'number' &&
      timedState.cards.some((card) => card.text.includes('IncomingDone')),
    'completed outgoing purchases auto-dismiss after 2 minutes while completed incoming sales stay visible',
  );
  await page.evaluate((offer) => {
    localStorage.setItem(
      'exileTrader.v1.tracker.offers',
      JSON.stringify([{ ...offer, id: 'timed-latest-old', receivedAt: Date.now() - 11 * 60_000 }]),
    );
  }, timedOffers[0]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(750);
  const latestOldAfterTen = await page
    .locator('.trade-request')
    .first()
    .evaluate((el) => ({ stale: el.classList.contains('is-stale'), opacity: getComputedStyle(el).opacity }));
  assert(
    latestOldAfterTen.stale && latestOldAfterTen.opacity === '0.3',
    'the newest request also fades to 30% opacity after 10 minutes',
  );

  console.log('Trade overlay active auto-expand and return to toggle');
  await page.evaluate((offer) => {
    const settings = JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}');
    settings.tradeOverlayDisplay = 'dot';
    localStorage.setItem('exileTrader.v1.settings', JSON.stringify(settings));
    localStorage.setItem('exileTrader.v1.tracker.offers', JSON.stringify([offer]));
  }, tradeOffersSeed[0]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(750);
  assert(
    (await page.locator('.trade-overlay__card').count()) === 1 &&
      (await page.locator('.trade-overlay__dot').count()) === 0,
    'active trade request expands to full overlay even when the saved toggle state is Dot',
  );
  await page.evaluate(() => localStorage.setItem('exileTrader.v1.tracker.offers', '[]'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(650);
  assert(
    (await page.locator('.trade-overlay__dot').count()) === 1 &&
      (await page.locator('.trade-overlay__card').count()) === 0,
    'clearing active requests returns the overlay to the saved Dot toggle state',
  );

  console.log('Trade Tracker simulated whispers include outgoing requests');
  await page.goto(`${server.url}/?view=tracker`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => localStorage.removeItem('exileTrader.v1.tracker.offers'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem(
      'exileTrader.v1.tracker.offers',
      JSON.stringify([
        {
          id: 'real-active-sample-block',
          game: 'poe2',
          league: 'Conquerors of Wraeclast',
          direction: 'in',
          buyer: 'PMT_RealBuyer_User',
          item: 'Real Active Ring',
          priceAmount: 1,
          priceCurrency: 'divine',
          message: '@From PMT_RealBuyer_User: hi',
          receivedAt: now,
          status: 'new',
          source: 'log',
        },
      ]),
    );
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  assert(
    await page
      .getByRole('button', { name: /Simulate whisper/ })
      .first()
      .isDisabled(),
    'Simulate whisper is disabled while real active trade requests exist',
  );
  await page.evaluate(() => localStorage.removeItem('exileTrader.v1.tracker.offers'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const simulateWhisper = page.getByRole('button', { name: /Simulate whisper/ }).first();
  for (let i = 0; i < 5; i++) {
    await simulateWhisper.click();
    await page.waitForTimeout(120);
  }
  const simulatedOffers = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.tracker.offers') || '[]'),
  );
  assert(
    simulatedOffers.some((offer) => offer.direction === 'in') &&
      simulatedOffers.some((offer) => offer.direction === 'out') &&
      simulatedOffers.every((offer) => offer.sample === true) &&
      (await page.locator('.offer-card.is-sample .sample-badge').count()) > 0,
    'Simulate whisper cycles through incoming and outgoing trade requests marked as SAMPLE',
  );
  for (let i = 0; i < 2; i++) {
    await simulateWhisper.click();
    await page.waitForTimeout(120);
  }
  const simulatedWithCompleted = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.tracker.offers') || '[]'),
  );
  assert(
    simulatedWithCompleted.some(
      (offer) => offer.sample === true && offer.status === 'completed' && typeof offer.completedAt === 'number',
    ),
    'Simulate whisper also adds completed sale samples marked as SAMPLE',
  );
  for (let i = 0; i < 5 && !(await simulateWhisper.isDisabled()); i++) {
    await simulateWhisper.click();
    await page.waitForTimeout(80);
  }
  const finalSampleOffers = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('exileTrader.v1.tracker.offers') || '[]').filter((offer) => offer.sample),
  );
  assert(
    (await simulateWhisper.isDisabled()) && finalSampleOffers.length === 8,
    'Simulate whisper disables after all 8 unique PoE 2 sample messages are generated',
  );
  await page.goto(`${server.url}/?tradeOverlay=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const sampleWatermark = await page
    .locator('.trade-request--sample')
    .first()
    .evaluate((el) => getComputedStyle(el, '::after').content);
  assert(
    (await page.locator('.trade-request--sample .sample-badge').count()) > 0 && /SAMPLE/.test(sampleWatermark),
    'sample trade requests show a SAMPLE badge and watermark in the trade overlay',
  );

  console.log('Toolbox: crafting cost calculator');
  await page.goto(`${server.url}/?view=toolbox`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.getByLabel('Material 1 quantity').fill('100');
  await page.getByLabel('Expected attempts').fill('2');
  await page.getByLabel('Sale value').fill('12');
  await page.getByLabel('Sale currency').selectOption('divine');
  await page.waitForTimeout(200);
  const craftResults = (await page.locator('.craft-cost-results').innerText()).replace(/\s+/g, ' ');
  assert(
    /Expected total cost/i.test(craftResults) &&
      /10 div/.test(craftResults) &&
      /\+2 div/.test(craftResults) &&
      /\+16\.7%/.test(craftResults),
    'crafting cost calculator computes cost and profit from live exchange rates',
  );

  console.log('League rollout auto-selection');
  const activeGame = await page.evaluate(() => JSON.parse(localStorage.getItem('exileTrader.v1.game') || '"poe2"'));
  const leagueSelect = page.locator('.league-select select');
  await leagueSelect.selectOption('Standard');
  await page.waitForTimeout(150);
  const requestsBeforeRoutineRefresh = leagueRequests;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForTimeout(600);
  const routineRefresh = await page.evaluate((game) => {
    const stored = JSON.parse(localStorage.getItem('exileTrader.v1.leagueByGame') || '{}');
    return { selected: document.querySelector('.league-select select')?.value, stored: stored[game] };
  }, activeGame);
  assert(
    routineRefresh.selected === 'Standard' &&
      routineRefresh.stored === 'Standard' &&
      leagueRequests > requestsBeforeRoutineRefresh,
    'a routine league refresh preserves a manually selected league',
  );

  mockLeagues = [
    { id: 'Dawn of the Hunt', text: 'Dawn of the Hunt' },
    { id: 'HC Dawn of the Hunt', text: 'HC Dawn of the Hunt' },
    { id: 'Standard', text: 'Standard' },
    { id: 'Hardcore', text: 'Hardcore' },
  ];
  const requestsBeforeRollout = leagueRequests;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForTimeout(700);
  const rollout = await page.evaluate((game) => {
    const stored = JSON.parse(localStorage.getItem('exileTrader.v1.leagueByGame') || '{}');
    const known = JSON.parse(localStorage.getItem('exileTrader.v1.challengeLeagueByGame') || '{}');
    return {
      selected: document.querySelector('.league-select select')?.value,
      options: [...document.querySelectorAll('.league-select select option')].map((option) => option.value),
      stored: stored[game],
      known: known[game],
    };
  }, activeGame);
  assert(
    rollout.selected === 'Dawn of the Hunt' &&
      rollout.options.includes('Dawn of the Hunt') &&
      rollout.stored === 'Dawn of the Hunt' &&
      rollout.known === 'Dawn of the Hunt' &&
      leagueRequests > requestsBeforeRollout,
    'a league refresh detects a new challenge league and auto-selects it',
  );

  console.log('PoE 1 copy with Item Class auto-switches game');
  await page.goto(`${server.url}/?view=price-check`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('exileTrader.v1.game', JSON.stringify('poe2')));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Edit text/ }).click();
  await page.locator('.paste-box textarea').fill(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requirements:
Level: 64
--------
Item Level: 85
--------
{ Implicit Modifier - Resistance, Cold }
+22(20-30)% to Cold Resistance
--------
{ Prefix Modifier "Flaring" (Tier: 3) - Life }
+64(60-69) to maximum Life`);
  await page.getByRole('button', { name: /^Check item$/ }).click();
  await page.waitForTimeout(900);
  const poe1Switch = await page.evaluate(() => ({
    selected: [...document.querySelectorAll('.game-switch__btn')]
      .find((button) => button.getAttribute('aria-selected') === 'true')
      ?.textContent?.trim(),
    stored: JSON.parse(localStorage.getItem('exileTrader.v1.game') || 'null'),
  }));
  const poe1Search = searches.at(-1)?.body;
  const poe1Query = poe1Search?.query?.query;
  assert(
    poe1Switch.selected === 'PoE 1' &&
      poe1Switch.stored === 'poe1' &&
      poe1Search?.game === 'poe1' &&
      poe1Query?.type === undefined &&
      poe1Query?.filters?.type_filters?.filters?.category?.option === 'accessory.ring',
    'a PoE 1 copy with an Item Class line auto-switches to PoE 1 and searches the general Rings category',
  );

  assert(
    cspViolations.length === 0,
    `no Content Security Policy violations${cspViolations.length ? `: ${cspViolations.join(' | ')}` : ''}`,
  );
  assert(pageErrors.length === 0, 'no uncaught page errors');
  console.log(`\nMocked E2E: ${passed} assertions passed.`);
} catch (error) {
  console.error('\nMocked E2E failed:', error instanceof Error ? error.message : error);
  if (pageErrors.length) console.error('Page errors:', pageErrors);
  process.exitCode = 1;
} finally {
  await context.close().catch(() => undefined);
  await browser.close().catch(() => undefined);
  server.child.kill();
}
