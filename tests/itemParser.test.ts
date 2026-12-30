import { describe, expect, it } from 'vitest';
import { detectGame, parseItem } from '../src/core/itemParser';
import { SAMPLE_ITEMS, SAMPLE_MAPS } from '../src/core/sampleItems';

describe('detectGame', () => {
  it('distinguishes PoE 1 and PoE 2 copies even when both include Item Class', () => {
    const poe1WithClass = `Item Class: Rings\n${SAMPLE_ITEMS.poe1[0].text}`;
    expect(detectGame(SAMPLE_ITEMS.poe2[0].text)).toBe('poe2');
    expect(detectGame(poe1WithClass)).toBe('poe1');
    expect(detectGame(SAMPLE_ITEMS.poe1[0].text)).toBe('poe1');
    // Stackable currency headers are shared between both games; callers use
    // the current/foreground game as fallback when no marker is present.
    expect(detectGame(SAMPLE_ITEMS.poe2[2].text)).toBeNull();
    expect(detectGame('just some text')).toBeNull();
  });
});

describe('parseItem — Path of Exile 2', () => {
  it('parses a rare ring with implicits, explicit mods, tiers and requirements', () => {
    const item = parseItem(SAMPLE_ITEMS.poe2[0].text);
    expect(item.game).toBe('poe2');
    expect(item.itemClass).toBe('Rings');
    expect(item.rarity).toBe('rare');
    expect(item.name).toBe('Doom Loop');
    expect(item.baseType).toBe('Sapphire Ring');
    expect(item.category).toBe('accessory');
    expect(item.itemLevel).toBe(82);
    expect(item.requirements).toEqual({ level: 65 });
    expect(item.implicitMods).toEqual(['+22% to Cold Resistance']);
    expect(item.explicitMods).toHaveLength(6);
    expect(item.explicitMods).toContain('+98 to maximum Life');
    expect(item.mods.find((m) => m.text.includes('maximum Life'))?.value).toBe(98);
    expect(item.mods.find((m) => m.text.includes('maximum Life'))?.tier).toBe('T5');
    expect(item.mods.find((m) => m.text.includes('maximum Life'))?.rollRange).toEqual([90, 99]);
    // Requirements must never leak into modifiers.
    expect(item.mods.some((m) => /requirements|level:/i.test(m.text))).toBe(false);
    expect(item.warning).toBeUndefined();
  });

  it('parses a unique belt and keeps a single name/base pair', () => {
    const item = parseItem(SAMPLE_ITEMS.poe2[1].text);
    expect(item.rarity).toBe('unique');
    expect(item.name).toBe('Headhunter');
    expect(item.baseType).toBe('Heavy Belt');
    expect(item.explicitMods.length).toBe(5);
    expect(item.implicitMods.length).toBe(2);
    expect(item.isCorrupted).toBe(false);
  });

  it('parses a currency stack using the current game fallback', () => {
    const item = parseItem(SAMPLE_ITEMS.poe2[2].text, { game: 'poe2' });
    expect(item.game).toBe('poe2');
    expect(item.rarity).toBe('currency');
    expect(item.category).toBe('currency');
    expect(item.baseType).toBe('Divine Orb');
    expect(item.stackSize).toEqual({ current: 20, max: 20 });
    expect(item.mods).toHaveLength(0);
  });

  it('parses waystone tier and map properties', () => {
    const item = parseItem(SAMPLE_MAPS.poe2[0].text);
    expect(item.category).toBe('map');
    expect(item.mapTier).toBe(15);
    expect(item.properties.some((p) => p.label === 'Item Quantity' && p.value === '+38%')).toBe(true);
    expect(item.properties.some((p) => p.label === 'Monster Pack Size')).toBe(true);
    expect(item.explicitMods).toHaveLength(4);
    expect(item.implicitMods).toHaveLength(0);
  });
});

describe('parseItem — Path of Exile 1', () => {
  it('parses a rare Sapphire Ring with advanced modifier descriptions', () => {
    const item = parseItem(SAMPLE_ITEMS.poe1[0].text);
    expect(item.game).toBe('poe1');
    expect(item.rarity).toBe('rare');
    expect(item.name).toBe('Doom Loop');
    expect(item.baseType).toBe('Sapphire Ring');
    expect(item.category).toBe('accessory');
    expect(item.itemLevel).toBe(85);
    expect(item.requirements).toEqual({ level: 64 });
    expect(item.implicitMods).toEqual(['+22% to Cold Resistance']);
    expect(item.explicitMods).toHaveLength(5);
    expect(item.explicitMods).toContain('+48 to maximum Mana');
    expect(item.mods.find((m) => m.text.includes('maximum Life'))?.value).toBe(64);
    expect(item.mods.find((m) => m.text.includes('maximum Life'))?.rollRange).toEqual([60, 69]);
  });

  it('parses current PoE 1 copies that include an Item Class line', () => {
    const item = parseItem(`Item Class: Rings\n${SAMPLE_ITEMS.poe1[0].text}`);
    expect(item.game).toBe('poe1');
    expect(item.itemClass).toBe('Rings');
    expect(item.name).toBe('Doom Loop');
    expect(item.baseType).toBe('Sapphire Ring');
    expect(item.explicitMods).toHaveLength(5);
  });

  it('uses the foreground game hint for copies without a format marker', () => {
    const ambiguous = `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 1/10
--------
Right click this item then left click on a magic or rare item to apply it.`;
    expect(parseItem(ambiguous, { foregroundGame: 'poe1' }).game).toBe('poe1');
    expect(parseItem(ambiguous, { foregroundGame: 'poe2' }).game).toBe('poe2');
  });

  it('parses a PoE 1 currency stack', () => {
    const item = parseItem(SAMPLE_ITEMS.poe1[2].text);
    expect(item.rarity).toBe('currency');
    expect(item.baseType).toBe('Divine Orb');
    expect(item.stackSize).toEqual({ current: 12, max: 20 });
  });

  it('parses a PoE 1 map with map properties', () => {
    const item = parseItem(SAMPLE_MAPS.poe1[0].text);
    expect(item.category).toBe('map');
    expect(item.mapTier).toBe(16);
    expect(item.properties.find((p) => p.label === 'Item Quantity')?.value).toBe('+92%');
    expect(item.explicitMods.length).toBe(5);
  });

  it('parses single-line Requires text as requirements, not as a modifier', () => {
    const item = parseItem(`Item Class: Daggers
Rarity: Rare
Havoc Sever
Ritual Dagger
--------
Requires: Level 78, 100 Dex, 80 Int
--------
Item Level: 83
--------
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
162(155-169)% increased Physical Damage`);
    expect(item.requirements).toEqual({ level: 78, dex: 100, int: 80 });
    expect(item.mods.map((m) => m.text)).toEqual(['162% increased Physical Damage']);
  });

  it('keeps explicit affixes like "Runed" explicit while marking real Rune Modifiers as rune', () => {
    const item = parseItem(`Item Class: Wands
Rarity: Rare
Doom Bane
Withered Wand
--------
{ Prefix Modifier "Runed" (Tier: 1) — Gem }
+2 to Level of all Spell Skills
--------
{ Rune Modifier }
+5 to Strength (rune)`);
    expect(item.mods[0]).toMatchObject({ text: '+2 to Level of all Spell Skills', kind: 'explicit', affix: 'Runed' });
    expect(item.mods[1]).toMatchObject({ text: '+5 to Strength', kind: 'rune' });
  });

  it('parses annotated Int requirements and carries affix metadata to hybrid continuation lines', () => {
    const item = parseItem(`Item Class: Staves
Rarity: Rare
Rage Chant
Reaping Staff
--------
Requires: Level 38, 51 (augmented) Int
--------
Item Level: 78
--------
{ Prefix Modifier "Warlock's" (Tier: 4) }
24(22-25)% more Spell Damage
+64(57-66) to maximum Mana`);
    expect(item.requirements).toEqual({ level: 38, int: 51 });
    expect(item.mods).toHaveLength(2);
    expect(item.mods[0]).toMatchObject({ text: '24% more Spell Damage', tier: 'T4', affix: "Warlock's" });
    expect(item.mods[1]).toMatchObject({ text: '+64 to maximum Mana', tier: 'T4', affix: "Warlock's" });
  });

  it('strips the PoE 2 Unscalable Value display annotation from modifier text', () => {
    const item = parseItem(`Item Class: Coin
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
Corrupted`);
    expect(item.mods.map((m) => m.text)).toEqual([
      '20% increased Magnitude of Ailments you inflict',
      'Corrupted Blood cannot be inflicted on you',
    ]);
    expect(item.mods[1].tier).toBe('T1');
    expect(item.mods[1].affix).toBe('- Wildwood Persistence');
  });

  it('flags corrupted and mirrored items and strips annotations', () => {
    const text = `Item Class: Body Armours
Rarity: Rare
Doom Shell
Vaunted Plate
--------
Armour: 1000 (augmented)
--------
Item Level: 86
--------
+120(100-120) to maximum Life
+35% to Fire Resistance (implicit)
--------
Corrupted
`;
    const item = parseItem(text);
    expect(item.isCorrupted).toBe(true);
    expect(item.implicitMods).toEqual(['+35% to Fire Resistance']);
    expect(item.explicitMods).toEqual(['+120 to maximum Life']);
    expect(item.mods.find((m) => m.text.includes('Life'))?.rollRange).toEqual([100, 120]);
    expect(item.mods.find((m) => m.text.includes('Life'))?.value).toBe(120);
  });

  it('handles plain copies without annotations using section order', () => {
    const text = `Rarity: Rare
Doom Loop
Opal Ring
--------
Item Level: 80
--------
+20% to Cold Resistance
--------
+70 to maximum Life
+40% to Fire Resistance
`;
    const item = parseItem(text);
    expect(item.implicitMods).toEqual(['+20% to Cold Resistance']);
    expect(item.explicitMods).toEqual(['+70 to maximum Life', '+40% to Fire Resistance']);
  });

  it('rejects non-item text', () => {
    expect(() => parseItem('')).toThrow(/empty/i);
    expect(() => parseItem('hello world')).toThrow(/Rarity/);
  });

  it('warns when an equipment item has no modifiers', () => {
    const text = `Rarity: Rare
Doom Loop
Opal Ring
--------
Item Level: 80
`;
    const item = parseItem(text);
    expect(item.warning).toMatch(/Advanced Descriptions/);
  });
});
