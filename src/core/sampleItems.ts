import type { GameId } from './types';

export interface SampleItem {
  id: string;
  label: string;
  hint: string;
  text: string;
}

export const SAMPLE_ITEMS: Record<GameId, SampleItem[]> = {
  poe1: [
    {
      id: 'poe1-rare-ring',
      label: 'Rare Ring',
      hint: 'Pseudo resistances + life',
      text: `Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requirements:
Level: 64
--------
Item Level: 85
--------
{ Implicit Modifier — Resistance, Cold }
+22(20-30)% to Cold Resistance
--------
{ Prefix Modifier "Flaring" (Tier: 3) — Life }
+64(60-69) to maximum Life
{ Prefix Modifier "Undiluted" (Tier: 3) — Resistance }
+31(28-32)% to Fire Resistance
{ Suffix Modifier "of the Lightning" (Tier: 3) — Resistance, Lightning }
+34(33-36)% to Lightning Resistance
{ Suffix Modifier "of the Virtuoso" (Tier: 3) — Attribute }
+24(22-25) to Intelligence
{ Suffix Modifier "of the Storm" (Tier: 3) — Mana }
+48(45-50) to maximum Mana`,
    },
    {
      id: 'poe1-unique-belt',
      label: 'Unique Belt',
      hint: 'Headhunter — unique search',
      text: `Rarity: Unique
Headhunter
Leather Belt
--------
Requirements:
Level: 40
--------
Item Level: 80
--------
{ Implicit Modifier — Life }
+38(25-40) to maximum Life
--------
{ Unique Modifier }
+52(40-55) to Strength
{ Unique Modifier }
+47(40-55) to Dexterity
{ Unique Modifier }
+57(50-60) to maximum Life
{ Unique Modifier }
21% increased Damage with Hits against Rare monsters
{ Unique Modifier }
When you Kill a Rare monster, you gain its Modifiers for 60 seconds`,
    },
    {
      id: 'poe1-currency',
      label: 'Currency',
      hint: 'Divine Orb stack — exchange rate',
      text: `Rarity: Currency
Divine Orb
--------
Stack Size: 12/20
--------
Right click this item then left click on a magic or rare item to apply it.`,
    },
  ],
  poe2: [
    {
      id: 'poe2-rare-ring',
      label: 'Rare Ring',
      hint: 'Pseudo resistances + life',
      text: `Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requirements:
Level: 65
--------
Item Level: 82
--------
{ Implicit Modifier }
+22(20-30)% to Cold Resistance
--------
{ Prefix Modifier "Virile" (Tier: 5) — Life }
+98(90-99) to maximum Life
{ Prefix Modifier "Burning" (Tier: 4) — Resistance }
+38(36-40)% to Fire Resistance
{ Prefix Modifier "Azure" (Tier: 3) — Mana }
+85(80-99) to maximum Mana
{ Suffix Modifier "of the Prism" (Tier: 3) — Resistance }
+41(38-42)% to Lightning Resistance
{ Suffix Modifier "of the Virtuoso" (Tier: 4) — Attribute }
+28(25-30) to Intelligence
{ Suffix Modifier "of the Lynx" (Tier: 4) — Attribute }
+31(25-32) to Dexterity`,
    },
    {
      id: 'poe2-unique-belt',
      label: 'Unique Belt',
      hint: 'Headhunter — unique search',
      text: `Item Class: Belts
Rarity: Unique
Headhunter
Heavy Belt
--------
Requirements:
Level: 50
--------
Item Level: 79
--------
{ Implicit Modifier }
Has 2 Charm Slots
{ Implicit Modifier }
22(20-30)% increased Stun Threshold
--------
{ Unique Modifier }
+59(40-60) to maximum Life
{ Unique Modifier }
+10(10-20) to Strength
{ Unique Modifier }
+19(10-20) to Dexterity
{ Unique Modifier }
22% increased Damage with Hits against Rare Monsters
{ Unique Modifier }
When you Kill a Rare Monster, you gain its Modifiers for 60 seconds`,
    },
    {
      id: 'poe2-currency',
      label: 'Currency',
      hint: 'Divine Orb stack — exchange rate',
      text: `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 20/20
--------
Can be exchanged for other Currency at the Currency Exchange.`,
    },
  ],
};

export const SAMPLE_MAPS: Record<GameId, SampleItem[]> = {
  poe1: [
    {
      id: 'poe1-map',
      label: 'Rare Strand Map',
      hint: 'Tier 16 — several rippy mods',
      text: `Rarity: Rare
Doom Strand
Strand Map
--------
Map Tier: 16
Item Quantity: +92% (augmented)
Item Rarity: +49% (augmented)
Monster Pack Size: +31% (augmented)
--------
Monsters reflect 18% of Elemental Damage
Players cannot Regenerate Life, Mana or Energy Shield
Monsters have 45% increased Critical Strike Chance
Monsters gain 30% of Physical Damage as Extra Fire Damage
Area has patches of Burning Ground`,
    },
  ],
  poe2: [
    {
      id: 'poe2-waystone',
      label: 'Rare Waystone',
      hint: 'Tier 15 — critical + stun mods',
      text: `Item Class: Waystones
Rarity: Rare
Frenzied Waystone
Waystone (Tier 15)
--------
Waystone Tier: 15
Item Quantity: +38% (augmented)
Item Rarity: +22% (augmented)
Monster Pack Size: +15% (augmented)
--------
Monsters have 30% increased Critical Hit Chance
Monsters have 25% increased Stun Buildup
Area contains 2 additional Rare Monster packs
Monsters deal 20% increased Damage`,
    },
  ],
};
