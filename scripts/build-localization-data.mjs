// Regenerates the compact localization packs bundled with the local server.
//
// Sources (all MIT licensed, game strings originate from Grinding Gear Games):
// - pob-redux locale packs: https://github.com/pobredux/pob-redux (locales/*.json
//   manifests and art.pobredux.com locale exports)
// - Exiled Exchange 2 client strings: https://github.com/Kvan7/Exiled-Exchange-2
//
// Run with: node scripts/build-localization-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('server/localization/data');
const PACK_LOCALES = {
  de: 'de',
  es: 'es',
  fr: 'fr',
  ja: 'ja',
  ko: 'ko',
  pt: 'pt-BR',
  ru: 'ru',
  th: 'th',
  'zh-Hant': 'zh-TW',
};
const GAMES = ['poe1', 'poe2'];

// English item-copy labels/flags that the parser understands. R2 clientLabels
// is keyed by the English game string, so extracting these keeps the bundle
// small while covering every property, flag, rarity and requirement word.
const LABEL_CANDIDATES = [
  'Rarity',
  'Item Class',
  'Requirements',
  'Requires',
  'Normal',
  'Magic',
  'Rare',
  'Unique',
  'Gem',
  'Currency',
  'Divination Card',
  'Quest',
  'Quality',
  'Physical Damage',
  'Elemental Damage',
  'Fire Damage',
  'Cold Damage',
  'Lightning Damage',
  'Chaos Damage',
  'Critical Hit Chance',
  'Attacks per Second',
  'Weapon Range',
  'Armour',
  'Evasion Rating',
  'Energy Shield',
  'Ward',
  'Runic Ward',
  'Block chance',
  'Chance to Block',
  'Sockets',
  'Spirit',
  'Item Level',
  'Stack Size',
  'Map Tier',
  'Waystone Tier',
  'Area Level',
  'Level',
  'Next Level',
  'Experience',
  'Item Quantity',
  'Item Rarity',
  'Monster Pack Size',
  'Monster Rarity',
  'Revives',
  'Revives Available',
  'Limited To',
  'Radius',
  'Reservation',
  'Cooldown Time',
  'Cast Time',
  'Reload Time',
  'Attack Speed',
  'Critical Strike Chance',
  'Physical Damage Reduction',
  'Stun Threshold',
  'Charm Slots',
  'Rune Sockets',
  'Augment Sockets',
  'Required Level',
  'Monster Level',
  'Magic Monsters',
  'Rare Monsters',
  'Waystone Drop Chance',
  'Monster Effectiveness',
  'Pack Size',
  'Wings Revealed',
  'Heist Target',
  'Open Rooms',
  'Obstructed Rooms',
  'Corpse Level',
  'Talisman Tier',
  'Number of Trials',
  'Charge',
  'Note',
  'Corrupted',
  'Mirrored',
  'Split',
  'Unidentified',
  'Fractured Item',
  'Synthesised Item',
  'Foil Unique',
  'Foil',
  'Crucible Item',
  'Mutated Item',
  'Sanctified',
  'Twice Corrupted',
  'Veiled Prefix',
  'Veiled Suffix',
  'Abyssal',
  'Shaper Item',
  'Elder Item',
  'Crusader Item',
  'Hunter Item',
  'Redeemer Item',
  'Warlord Item',
  'Strength',
  'Dexterity',
  'Intelligence',
  'Str',
  'Dex',
  'Int',
  'Prefix Modifier',
  'Suffix Modifier',
  'Implicit Modifier',
  'Enhancement',
  'Corruption Enhancement',
  'Crafted',
  'Fractured',
  'Desecrated',
  'Unique Modifier',
  'Vaal Unique Modifier',
  'Desecrated Prefix',
  'Desecrated Suffix',
  'Enchanted Armaments',
  "Thieves' Trinkets or Currency",
  'Unusual Gems',
  'Replicas or Experimented Items',
];

function normalizeLabel(value) {
  return value
    .trim()
    .replace(/\s*:\s*$/, '')
    .trim();
}

function loadExiledClientStrings() {
  const src = fs.readFileSync('src/core/localization/clientStrings.ts', 'utf8');
  const marker = 'CLIENT_STRINGS: Record<ClientLanguage, ClientStringPack> = ';
  const index = src.indexOf(marker);
  if (index < 0) throw new Error('clientStrings.ts marker not found');
  return JSON.parse(src.slice(index + marker.length).replace(/;\s*$/, ''));
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> HTTP ${res.status}`);
  return res.json();
}

async function fetchZstdJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  return JSON.parse(zlib.zstdDecompressSync(buffer).toString('utf8'));
}

function reverseNameMap(enToLocalized, skip = (en) => false) {
  const candidates = new Map();
  for (const [en, localized] of Object.entries(enToLocalized ?? {})) {
    if (typeof en !== 'string' || typeof localized !== 'string') continue;
    const enName = en.trim();
    const locName = localized.trim();
    if (!enName || !locName) continue;
    if (skip(enName) || /^\[DNT/i.test(locName) || locName === 'WIP' || locName === 'DNT') continue;
    const bucket = candidates.get(locName);
    if (bucket) bucket.add(enName);
    else candidates.set(locName, new Set([enName]));
  }
  const out = {};
  for (const [locName, set] of candidates) {
    // Ambiguous localized names (mostly legacy/variant duplicates): prefer the
    // shortest English name so the common base type wins.
    const best = [...set].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
    out[locName] = best;
  }
  return out;
}

function extractRequirementWords(lang, pack, exiled) {
  const labels = pack.labels;
  const pick = (en) => labels[en] ?? null;
  const result = {
    level: new Set([pick('Level'), normalizeLabel(exiled.texts.GEM_LEVEL ?? '')].filter((v) => v && v !== 'Level')),
    str: new Set([pick('Strength'), pick('Str')].filter((v) => v && v !== 'Strength' && v !== 'Str')),
    dex: new Set([pick('Dexterity'), pick('Dex')].filter((v) => v && v !== 'Dexterity' && v !== 'Dex')),
    int: new Set([pick('Intelligence'), pick('Int')].filter((v) => v && v !== 'Intelligence' && v !== 'Int')),
  };
  const pattern = exiled.patterns?.REQUIRES_LINE ?? '';
  const extractGroupWords = (group) => {
    const re = new RegExp(`\\(\\?<${group}>\\\\d\\+\\)\\[\\^\\\\d,\\]\\*\\(([^)]+)\\)`);
    const match = pattern.match(re);
    if (!match) return [];
    return match[1]
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean);
  };
  for (const word of extractGroupWords('str')) result.str.add(word);
  for (const word of extractGroupWords('dex')) result.dex.add(word);
  for (const word of extractGroupWords('int')) result.int.add(word);
  return Object.fromEntries(Object.entries(result).map(([k, set]) => [k, [...set]]));
}

function buildLabels(pack, exiled) {
  const labels = {};
  // Reverse R2 clientLabels for whitelisted item-copy strings. Keys can be
  // stored with or without a trailing colon.
  const byEnglish = new Map();
  const addEnglish = (key, value) => {
    if (typeof key !== 'string' || typeof value !== 'string') return;
    const k = normalizeLabel(key);
    const v = normalizeLabel(value);
    if (!k || !v) return;
    if (!byEnglish.has(k)) byEnglish.set(k, new Set());
    byEnglish.get(k).add(v);
  };
  for (const [key, value] of Object.entries(pack.clientLabels ?? {})) addEnglish(key, value);
  for (const [key, value] of Object.entries(exiled.texts ?? {})) addEnglish(value, value);
  // Add dynamic metadata-style labels as well.
  for (const key of Object.keys(pack.clientLabels ?? {})) {
    if (
      /^(?:Prefix|Suffix|Implicit|Enchant|Crafted|Fractured|Desecrated|Unique|Vaal|Corruption).*Modifier/i.test(key)
    ) {
      addEnglish(key, pack.clientLabels[key]);
    }
  }
  const wanted = new Set(LABEL_CANDIDATES.map((v) => normalizeLabel(v).toLowerCase()));
  for (const [en, values] of byEnglish) {
    if (!wanted.has(en.toLowerCase())) continue;
    for (const loc of values) {
      if (loc.toLowerCase() === en.toLowerCase()) continue;
      if (!labels[loc]) labels[loc] = en;
    }
  }
  // Exiled strings are the source for modifier metadata names (PoE 2 uses the
  // same labels for Advanced Descriptions in both games).
  const metadataKeys = [
    'RARITY_NORMAL',
    'RARITY_MAGIC',
    'RARITY_RARE',
    'RARITY_UNIQUE',
    'RARITY_GEM',
    'RARITY_CURRENCY',
    'RARITY_DIVCARD',
    'RARITY_QUEST',
    'PREFIX_MODIFIER',
    'SUFFIX_MODIFIER',
    'IMPLICIT_MODIFIER',
    'ENCHANT_MODIFIER',
    'CORRUPTED_MODIFIER',
    'CRAFTED_MODIFIER',
    'FRACTURED_MODIFIER',
    'DESECRATED_MODIFIER',
    'UNIQUE_MODIFIER',
    'VAAL_UNIQUE_MODIFIER',
    'VEILED_PREFIX',
    'VEILED_SUFFIX',
  ];
  for (const key of metadataKeys) {
    const en = normalizeLabel(exiled.texts?.[key] ?? '');
    const loc = normalizeLabel(exiled.texts?.[key] ?? '');
    if (!en || !loc || en.toLowerCase() === loc.toLowerCase()) continue;
    if (!labels[loc]) labels[loc] = en;
  }
  // Explicitly translate metadata values from the localized Exiled pack.
  return labels;
}

function reverseExiledTexts(exiled) {
  const labels = {};
  for (const [key, locRaw] of Object.entries(exiled.texts ?? {})) {
    const enRaw = EXILED_EN.texts?.[key];
    if (typeof enRaw !== 'string' || typeof locRaw !== 'string') continue;
    const en = normalizeLabel(enRaw);
    const loc = normalizeLabel(locRaw);
    if (!en || !loc || en.toLowerCase() === loc.toLowerCase()) continue;
    if (!labels[loc]) labels[loc] = en;
  }
  return labels;
}

const exiledAll = loadExiledClientStrings();
const EXILED_EN = exiledAll.en;

const manifests = {};
for (const game of GAMES) {
  const url = `https://raw.githubusercontent.com/pobredux/pob-redux/main/locales/${game}.json`;
  manifests[game] = await fetchJson(url);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const koStats = { poe1: { templates: [], exact: [] }, poe2: { templates: [], exact: [] } };
const languagePacks = Object.fromEntries(
  Object.keys(PACK_LOCALES).map((lang) => [
    lang,
    {
      items: {
        poe1: { bases: {}, gems: {}, uniques: {} },
        poe2: { bases: {}, gems: {}, uniques: {} },
      },
      classes: { poe1: {}, poe2: {} },
      labels: {},
      requirements: {},
    },
  ]),
);

const tasks = [];
for (const game of GAMES) {
  for (const [lang, packLocale] of Object.entries(PACK_LOCALES)) {
    tasks.push({ game, lang, packLocale });
  }
}

let cursor = 0;
async function worker() {
  while (cursor < tasks.length) {
    const task = tasks[cursor++];
    const meta = manifests[task.game].files?.[task.packLocale];
    if (!meta) throw new Error(`Missing locale ${task.packLocale} for ${task.game}`);
    const pack = await fetchZstdJson(`https://art.pobredux.com/locales/${meta.hash}.json.zst`);
    const out = languagePacks[task.lang];
    out.items[task.game].bases = reverseNameMap(pack.bases, (en) => en === 'WIP');
    out.items[task.game].gems = reverseNameMap(pack.gems, (en) => en === 'WIP');
    out.items[task.game].uniques = reverseNameMap(pack.uniques, (en) => en === 'WIP');
    out.classes[task.game] = reverseNameMap(pack.itemClasses, (en) => en === 'WIP');
    const exiled = exiledAll[task.lang];
    const labelsFromPack = buildLabels(pack, exiled);
    // The label map is shared across games; add missing entries from each pack.
    for (const [loc, en] of Object.entries(labelsFromPack)) {
      if (!out.labels[loc]) out.labels[loc] = en;
    }
    for (const [loc, en] of Object.entries(reverseExiledTexts(exiled))) {
      if (!out.labels[loc]) out.labels[loc] = en;
    }
    out.requirements = extractRequirementWords(task.lang, { labels: { ...out.labels } }, exiled);

    if (task.lang === 'ko') {
      const templates = [];
      for (const [en, loc] of Object.entries(pack.statTemplates ?? {})) {
        if (typeof en !== 'string' || typeof loc !== 'string') continue;
        if (en === loc || !loc.includes('{')) continue;
        if (en.includes('\n') || loc.includes('\n')) continue;
        templates.push([loc.trim(), en.trim()]);
      }
      koStats[task.game].templates = templates;
      const exact = [];
      for (const [en, loc] of Object.entries(pack.statExact ?? {})) {
        if (typeof en !== 'string' || typeof loc !== 'string') continue;
        if (en === loc || en.includes('@') || en.includes('\n') || loc.includes('\n')) continue;
        exact.push([loc.trim(), en.trim()]);
      }
      koStats[task.game].exact = exact;
    }
    process.stdout.write(`fetched ${task.game}/${task.lang}\n`);
  }
}

await Promise.all(Array.from({ length: 4 }, () => worker()));

// Derive the requirement level word from the localized GEM_LEVEL string too.
for (const lang of Object.keys(PACK_LOCALES)) {
  const out = languagePacks[lang];
  const exiled = exiledAll[lang];
  const labels = { ...out.labels };
  // Make sure the reverse Exiled rarity strings are present for rarity values.
  for (const key of Object.keys(EXILED_EN.texts ?? {})) {
    const enRaw = EXILED_EN.texts[key];
    const locRaw = exiled.texts?.[key];
    if (typeof enRaw !== 'string' || typeof locRaw !== 'string') continue;
    const en = normalizeLabel(enRaw);
    const loc = normalizeLabel(locRaw);
    if (en && loc && en.toLowerCase() !== loc.toLowerCase() && !labels[loc]) labels[loc] = en;
  }
  out.labels = labels;
  out.requirements = extractRequirementWords(lang, { labels }, exiled);
}

for (const [lang, out] of Object.entries(languagePacks)) {
  const file = path.join(OUT_DIR, `${lang}.json`);
  fs.writeFileSync(file, JSON.stringify(out), 'utf8');
  console.log(`wrote ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
}
const koFile = path.join(OUT_DIR, 'ko-stats.json');
fs.writeFileSync(koFile, JSON.stringify(koStats), 'utf8');
console.log(`wrote ${koFile} (${(fs.statSync(koFile).size / 1024).toFixed(0)} KB)`);
