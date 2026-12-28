import { parseItem } from './itemParser';
import type { GameId, ParsedItem } from './types';

export type MapProfile = 'xp' | 'currency' | 'safe';
export type MapRuleKind = 'danger' | 'xp' | 'currency';

export interface MapRuleDef {
  id: string;
  label: string;
  /** Regex source tested against each modifier line (case-insensitive). */
  pattern: string;
  severity: 1 | 2 | 3;
  kind: MapRuleKind;
  /** Short token for the stash regex. */
  stash: string;
  note?: string;
}

export interface CustomMapRule {
  id: string;
  label: string;
  pattern: string;
  severity: 1 | 2 | 3;
  stash?: string;
}

export interface MapModResult {
  text: string;
  matched: boolean;
  ruleId?: string;
  label?: string;
  kind?: MapRuleKind;
  severity?: 1 | 2 | 3;
  note?: string;
  fromProperty?: boolean;
}

export interface MapAnalysis {
  item: ParsedItem;
  results: MapModResult[];
  verdict: 'safe' | 'caution' | 'danger';
  dangerScore: number;
  rewardScore: number;
  deadlyCount: number;
  rewardCount: number;
  stashRegex: string;
  profile: MapProfile;
}

export const MAP_RULES: MapRuleDef[] = [
  // ─────────────── Path of Exile 1 ───────────────
  {
    id: 'poe1-reflect-phys',
    label: 'Physical Reflect',
    pattern: 'monsters reflect \\d+% of physical damage',
    severity: 3,
    kind: 'danger',
    stash: 'reflect.*Physical',
    note: 'Elemental hit builds can still run this; attack builds should reroll.',
  },
  {
    id: 'poe1-reflect-ele',
    label: 'Elemental Reflect',
    pattern: 'monsters reflect \\d+% of elemental damage',
    severity: 3,
    kind: 'danger',
    stash: 'reflect.*Elemental',
  },
  {
    id: 'poe1-no-regen',
    label: 'No Life / Mana / ES Regeneration',
    pattern: 'players cannot regenerate (life|mana|energy shield)',
    severity: 3,
    kind: 'danger',
    stash: 'cannot regenerate',
  },
  {
    id: 'poe1-reduced-recovery',
    label: 'Reduced Recovery Rate',
    pattern: 'players have \\d+% (reduced|less) recovery rate of life|players have \\d+% reduced effect of flasks',
    severity: 3,
    kind: 'danger',
    stash: 'recovery rate|effect of flasks',
  },
  {
    id: 'poe1-max-res',
    label: 'Reduced Maximum Resistances',
    pattern: '-\\d+% (to )?maximum (player )?resistances|\\d+% reduced maximum (player )?resistances',
    severity: 3,
    kind: 'danger',
    stash: 'maximum.*Resistances',
  },
  {
    id: 'poe1-extra-damage',
    label: 'Monsters Gain Extra Damage',
    pattern: 'monsters gain \\d+% of .* damage as extra|monsters deal \\d+% extra damage as',
    severity: 3,
    kind: 'danger',
    stash: 'as Extra.*Damage|extra Damage as',
  },
  {
    id: 'poe1-monster-crit',
    label: 'Monster Critical Strikes',
    pattern:
      'monsters have \\+?\\d+% increased critical strike chance|\\+\\d+% to monster critical strike multiplier|monsters have \\d+% increased critical hit chance',
    severity: 2,
    kind: 'danger',
    stash: 'Critical Strike Chance|Critical.*Multiplier|Critical Hit Chance',
  },
  {
    id: 'poe1-monster-speed',
    label: 'Monster Speed',
    pattern: 'monsters have \\d+% increased (attack|cast|movement) speed',
    severity: 2,
    kind: 'danger',
    stash: 'Monsters have.*increased (Attack|Cast|Movement) Speed',
  },
  {
    id: 'poe1-ailment-immunity',
    label: 'Monster Ailment Immunity / Avoidance',
    pattern:
      'monsters are immune to|monsters have \\d+% chance to avoid (elemental )?ailments|monsters have \\d+% reduced effect of (shock|chill|freeze|ignite)',
    severity: 2,
    kind: 'danger',
    stash: 'immune to|Avoid.*Ailments',
  },
  {
    id: 'poe1-ailment-on-hit',
    label: 'Ailments / Poison on Hit',
    pattern: 'monsters poison on hit|monsters have \\d+% chance to (poison|bleed) on hit|monsters inflict',
    severity: 2,
    kind: 'danger',
    stash: 'Poison on Hit|chance to Bleed|inflict',
  },
  {
    id: 'poe1-extra-proj',
    label: 'Additional Projectiles',
    pattern: 'monsters fire \\d+ additional projectiles|unique boss fires \\d+ additional projectiles',
    severity: 3,
    kind: 'danger',
    stash: 'additional Projectiles',
  },
  {
    id: 'poe1-ground',
    label: 'Damage Ground',
    pattern: 'area has patches of (burning|chilled|shocked|desecrated) ground',
    severity: 2,
    kind: 'danger',
    stash: 'patches of.*Ground',
  },
  {
    id: 'poe1-curses',
    label: 'Player Curses',
    pattern: 'players are cursed with|players have \\d+% reduced effect of non-curse auras',
    severity: 2,
    kind: 'danger',
    stash: 'cursed with|non-Curse Auras',
  },
  {
    id: 'poe1-area-of-effect',
    label: 'Increased Monster Area of Effect',
    pattern: 'monsters have \\d+% increased area of effect',
    severity: 1,
    kind: 'danger',
    stash: 'increased Area of Effect',
  },
  {
    id: 'poe1-monster-damage',
    label: 'Increased Monster Damage',
    pattern:
      'monsters have \\d+% increased damage|monsters deal \\d+% increased damage|unique boss deals \\d+% increased damage',
    severity: 1,
    kind: 'danger',
    stash: 'increased Damage|deals.*increased Damage',
  },
  {
    id: 'poe1-boss-speed',
    label: 'Faster / Tougher Boss',
    pattern: 'unique boss (has|deals|attacks|casts).*\\d+% (increased|faster)|unique boss has \\d+% increased',
    severity: 1,
    kind: 'danger',
    stash: 'Unique Boss',
  },
  {
    id: 'poe1-accuracy',
    label: 'Monster Accuracy',
    pattern: 'monsters have \\d+% increased accuracy rating',
    severity: 1,
    kind: 'danger',
    stash: 'Accuracy Rating',
  },
  {
    id: 'poe1-less-aura',
    label: 'Reduced Aura Effect',
    pattern: 'players have \\d+% reduced effect of non-curse auras|players have \\d+% less area of effect',
    severity: 1,
    kind: 'danger',
    stash: 'less Area of Effect|non-Curse Auras',
  },
  {
    id: 'poe1-totems',
    label: 'Monsters Cannot Be Taunted / Totem Resist',
    pattern:
      'monsters cannot be taunted|totems cannot be taunted|monsters take reduced extra damage from critical strikes',
    severity: 1,
    kind: 'danger',
    stash: 'cannot be Taunted|reduced extra Damage from Critical',
  },

  // ─────────────── Path of Exile 2 ───────────────
  {
    id: 'poe2-crit-chance',
    label: 'Monster Critical Hit Chance',
    pattern: 'monsters have \\d+% increased critical hit chance',
    severity: 3,
    kind: 'danger',
    stash: 'Critical Hit Chance',
  },
  {
    id: 'poe2-crit-damage',
    label: 'Monster Critical Damage',
    pattern: 'monsters have \\d+% increased critical damage bonus',
    severity: 3,
    kind: 'danger',
    stash: 'Critical Damage Bonus',
  },
  {
    id: 'poe2-penetrate',
    label: 'Monster Resistance Penetration',
    pattern: 'monsters penetrate \\d+% (elemental )?resistances',
    severity: 3,
    kind: 'danger',
    stash: 'Penetrate.*Resistances',
  },
  {
    id: 'poe2-extra-damage',
    label: 'Monsters Gain Extra Damage',
    pattern:
      'monsters gain \\d+% of .*damage as extra|monsters deal \\d+% increased damage|monsters deal \\d+% extra damage',
    severity: 2,
    kind: 'danger',
    stash: 'as Extra.*Damage|Monsters deal.*Damage',
  },
  {
    id: 'poe2-speed',
    label: 'Monster Speed',
    pattern: 'monsters have \\d+% increased (attack|cast|movement) speed',
    severity: 2,
    kind: 'danger',
    stash: 'Monsters have.*increased (Attack|Cast|Movement) Speed',
  },
  {
    id: 'poe2-stun',
    label: 'Increased Stun Buildup',
    pattern: 'monsters have \\d+% increased stun buildup',
    severity: 2,
    kind: 'danger',
    stash: 'Stun Buildup',
  },
  {
    id: 'poe2-ailments',
    label: 'Ailments on Hit',
    pattern: 'monsters have \\d+% chance to (poison|bleed|inflict)|monsters inflict|monsters poison on hit',
    severity: 2,
    kind: 'danger',
    stash: 'chance to Poison|chance to Bleed|inflict',
  },
  {
    id: 'poe2-aoe',
    label: 'Increased Monster Area of Effect',
    pattern: 'monsters have \\d+% increased area of effect',
    severity: 1,
    kind: 'danger',
    stash: 'increased Area of Effect',
  },
  {
    id: 'poe2-monster-res',
    label: 'Monster Resistances',
    pattern:
      'monsters have \\+?\\d+% (increased )?(to )?(all )?(elemental )?resistances|monsters have \\+\\d+% to elemental resistances',
    severity: 1,
    kind: 'danger',
    stash: 'Monster.*Resistances',
  },
  {
    id: 'poe2-life',
    label: 'Increased Monster Life',
    pattern: 'monsters have \\d+% increased maximum life|monsters have \\d+% increased life',
    severity: 1,
    kind: 'danger',
    stash: 'Monsters have.*increased.*Life',
  },
  {
    id: 'poe2-flask',
    label: 'Reduced Flask Charges / Recovery',
    pattern:
      'players (have|gain) \\d+% (reduced|less) (flask charges|flask charges gained|life recovery|recovery)|flasks? .*reduced',
    severity: 1,
    kind: 'danger',
    stash: 'Flask Charges|Flask.*Recovery',
  },
  {
    id: 'poe2-accuracy',
    label: 'Monster Accuracy',
    pattern: 'monsters have \\d+% increased accuracy rating',
    severity: 1,
    kind: 'danger',
    stash: 'Accuracy Rating',
  },

  // ─────────────── Rewards ───────────────
  {
    id: 'reward-rare-packs',
    label: 'Additional Rare Monsters',
    pattern: 'additional packs? of rare monsters|additional rare monster packs|\\d+ additional rare monsters',
    severity: 3,
    kind: 'currency',
    stash: 'Rare Monsters',
  },
  {
    id: 'reward-magic-packs',
    label: 'Additional Magic Monsters',
    pattern: 'additional packs? of magic monsters|\\d+ additional magic monsters',
    severity: 2,
    kind: 'xp',
    stash: 'Magic Monsters',
  },
  {
    id: 'reward-pack',
    label: 'Additional Monster Packs',
    pattern: 'area contains \\d+ additional packs|area contains an additional pack',
    severity: 2,
    kind: 'currency',
    stash: 'additional packs?',
  },
  {
    id: 'reward-essence',
    label: 'Contains Essences',
    pattern: 'area contains .*essence|contains an essence',
    severity: 2,
    kind: 'currency',
    stash: 'Essence',
  },
  {
    id: 'reward-league',
    label: 'League Mechanic',
    pattern:
      'area contains .*(breach|ritual|expedition|delirium|strongbox|shrine|abyss|legion|blight|incursion|harvest|ultimatum|heist)|area contains an? (breach|ritual|expedition|mirror of delirium)',
    severity: 2,
    kind: 'currency',
    stash: 'Breach|Ritual|Expedition|Delirium|Strongbox|Shrine|Abyss|Legion|Blight|Incursion|Harvest|Ultimatum',
  },
  {
    id: 'reward-unique',
    label: 'Unique Monster / Boss Reward',
    pattern: 'unique boss drops|area contains .*unique|unique monsters drop',
    severity: 1,
    kind: 'currency',
    stash: 'Unique',
  },
  {
    id: 'reward-xp',
    label: 'Experience Bonus',
    pattern: 'monsters grant \\d+% increased experience|area contains \\d+% increased experience|increased experience',
    severity: 2,
    kind: 'xp',
    stash: 'increased Experience',
  },
  {
    id: 'reward-shrine',
    label: 'Shrines',
    pattern: 'area contains .*shrine|contains \\d+ additional shrines',
    severity: 2,
    kind: 'xp',
    stash: 'Shrine',
  },
  {
    id: 'reward-totem',
    label: 'Additional Totems / Monsters',
    pattern: 'area contains .*totem|monsters have \\d+% increased pack size',
    severity: 1,
    kind: 'xp',
    stash: 'Totem|Pack Size',
  },
];

function profileShows(kind: MapRuleKind, profile: MapProfile): boolean {
  if (kind === 'danger') return true;
  if (profile === 'safe') return false;
  if (profile === 'xp') return kind === 'xp' || kind === 'currency';
  return true; // currency profile shows all rewards
}

function ruleRegex(rule: { pattern: string }): RegExp | null {
  try {
    return new RegExp(rule.pattern, 'i');
  } catch {
    return null;
  }
}

function severityForProfile(base: 1 | 2 | 3, kind: MapRuleKind, profile: MapProfile): 1 | 2 | 3 {
  if (kind === 'danger') return base;
  if (profile === 'xp' && kind === 'currency') return base === 3 ? 2 : 1;
  if (profile === 'currency' && kind === 'xp') return base === 3 ? 2 : 1;
  return base;
}

export function analyzeMap(
  rawText: string,
  profile: MapProfile,
  opts?: { customRules?: CustomMapRule[]; game?: GameId },
): MapAnalysis {
  const item = parseItem(rawText, { game: opts?.game });
  const custom = (opts?.customRules ?? []).map((r) => ({
    id: r.id,
    label: r.label,
    pattern: r.pattern,
    severity: r.severity,
    kind: 'danger' as MapRuleKind,
    stash: r.stash || r.label,
    note: 'Custom rule',
  }));
  const rules = [...MAP_RULES, ...custom].map((r) => ({ ...r, regex: ruleRegex(r) }));
  // Game-specific rules only apply to their own game (e.g. PoE 2 has its own
  // higher-tier critical hit rule instead of the PoE 1 one).
  const otherGamePrefix = item.game === 'poe1' ? 'poe2-' : 'poe1-';
  const activeRules = rules.filter(
    (r) => r.regex && !r.id.startsWith(otherGamePrefix) && profileShows(r.kind, profile),
  );

  const results: MapModResult[] = [];
  const stashTokens: string[] = [];

  for (const mod of item.mods) {
    const match = activeRules.find((rule) => rule.regex!.test(mod.text));
    const base: MapModResult = { text: mod.text, matched: false };
    if (match) {
      const severity = severityForProfile(match.severity, match.kind, profile);
      results.push({
        ...base,
        matched: true,
        ruleId: match.id,
        label: match.label,
        kind: match.kind,
        severity,
        note: match.note,
      });
      if (!stashTokens.includes(match.stash)) stashTokens.push(match.stash);
    } else {
      results.push(base);
    }
  }

  // Item property rewards: quantity / rarity / pack size / explicit map bonuses.
  const propertyRules: Array<{ label: string; regex: RegExp; kind: MapRuleKind; min: number; stash: string }> = [
    { label: 'High Item Quantity', regex: /^item quantity$/i, kind: 'currency', min: 30, stash: 'Item Quantity' },
    { label: 'Increased Item Rarity', regex: /^item rarity$/i, kind: 'currency', min: 25, stash: 'Item Rarity' },
    {
      label: 'Increased Pack Size',
      regex: /^(monster pack size|monsters have \d+% increased pack size)$/i,
      kind: 'currency',
      min: 12,
      stash: 'Pack Size',
    },
  ];
  if (profile !== 'safe') {
    for (const prop of item.properties) {
      for (const pr of propertyRules) {
        if (!pr.regex.test(prop.label)) continue;
        const num = Number((prop.value.match(/[+-]?\d+/) ?? ['0'])[0]);
        if (Number.isFinite(num) && num >= pr.min) {
          results.push({
            text: `${prop.label}: ${prop.value}`,
            matched: true,
            ruleId: `prop:${pr.label}`,
            label: pr.label,
            kind: pr.kind,
            severity: profile === 'xp' && pr.kind === 'currency' ? 1 : num >= pr.min * 1.8 ? 3 : 2,
            fromProperty: true,
          });
          if (!stashTokens.includes(pr.stash)) stashTokens.push(pr.stash);
        }
      }
    }
  }

  const dangerous = results.filter((r) => r.matched && r.kind === 'danger');
  const rewards = results.filter((r) => r.matched && r.kind !== 'danger');
  const dangerScore = dangerous.reduce((a, r) => a + (r.severity ?? 0), 0);
  const rewardScore = rewards.reduce((a, r) => a + (r.severity ?? 0), 0);
  const deadlyCount = dangerous.filter((r) => r.severity === 3).length;

  let verdict: MapAnalysis['verdict'] = 'safe';
  if (deadlyCount > 0) verdict = 'danger';
  else if (dangerScore >= 3) verdict = 'danger';
  else if (dangerScore >= 1) verdict = 'caution';

  const stashRegex = stashTokens.join('|').slice(0, 240);

  return {
    item,
    results,
    verdict,
    dangerScore,
    rewardScore,
    deadlyCount,
    rewardCount: rewards.length,
    stashRegex,
    profile,
  };
}

/** Regex presets for the Toolbox stash search widget. */
export const STASH_SEARCH_PRESETS: Record<GameId, Array<{ group: string; label: string; text: string }>> = {
  poe1: [
    { group: 'Dump tab', label: 'Currency', text: '"currency"' },
    { group: 'Dump tab', label: 'Divination Cards', text: '"divination card"' },
    { group: 'Dump tab', label: 'Maps', text: '"map"' },
    { group: 'Dump tab', label: 'Scarabs', text: '"scarab"' },
    { group: 'Dump tab', label: 'Essences', text: '"essence"' },
    { group: 'Dump tab', label: 'Gems', text: '"gem"' },
    {
      group: 'Dump tab',
      label: 'Rares (good bases)',
      text: '"opal ring|steel ring|vermilion ring|ametrine|spiked gloves|two-toned|stygian vise|abyss"',
    },
    { group: 'Dump tab', label: '6-links', text: '"6 linked"' },
    { group: 'Map rolling', label: 'Reflect', text: '"reflect"' },
    { group: 'Map rolling', label: 'No regen', text: '"cannot regenerate"' },
    {
      group: 'Map rolling',
      label: 'Dangerous mods (combined)',
      text: '"reflect|cannot regenerate|maximum resistances|extra damage as|critical strike chance|additional projectiles"',
    },
    {
      group: 'Map rolling',
      label: 'High quantity',
      text: '"item quantity: \\+[5-9][0-9]|item quantity: \\+1[0-9][0-9]"',
    },
  ],
  poe2: [
    { group: 'Dump tab', label: 'Currency', text: '"currency"' },
    { group: 'Dump tab', label: 'Waystones', text: '"waystone"' },
    { group: 'Dump tab', label: 'Tablets', text: '"tablet"' },
    { group: 'Dump tab', label: 'Runes', text: '"rune"' },
    { group: 'Dump tab', label: 'Essences', text: '"essence"' },
    { group: 'Dump tab', label: 'Gems', text: '"gem"' },
    { group: 'Dump tab', label: 'Uncut gems', text: '"uncut"' },
    { group: 'Dump tab', label: 'Charms / Flasks', text: '"charm|flask"' },
    { group: 'Waystone rolling', label: 'Critical Hit Chance', text: '"critical hit chance"' },
    { group: 'Waystone rolling', label: 'Monster damage', text: '"monsters deal"' },
    { group: 'Waystone rolling', label: 'Stun buildup', text: '"stun buildup"' },
    {
      group: 'Waystone rolling',
      label: 'Dangerous mods (combined)',
      text: '"critical|penetrate|extra.*damage|stun buildup|chance to (poison|bleed|inflict)"',
    },
  ],
};
