import { describe, expect, it } from 'vitest';
import { parseItem } from '../src/core/itemParser';
import { localizeItemText } from '../server/localization';

const GERMAN_POE2_CURRENCY = `Gegenstandsklasse: Stapelbare Währung
Seltenheit: Währung
Göttliche Sphäre
--------
Stapelgröße: 20/20
--------
Kann bei der Währungsbörse gegen andere Währungen eingetauscht werden.`;

const GERMAN_POE1_RARE = `Gegenstandsklasse: Ringe
Seltenheit: Selten
Doom Loop
Saphirring
--------
Anforderungen:
Stufe: 64
Stärke: 20
Geschick: 30
Intelligenz: 40
--------
Gegenstandsstufe: 85`;

const GERMAN_MAGIC_RING = `Seltenheit: Magisch
Funkelnder Amethystring des Funkensprudelns`;

const KOREAN_POE2_RARE_RING = `아이템 종류: 반지
아이템 희귀도: 희귀
Doom Loop
사파이어 반지
--------
요구 사항: 레벨 65
--------
아이템 레벨: 82
--------
{ 고정 속성 부여 }
냉기 저항 +22(20-30)%
--------
{ 접두어 속성 부여 "Virile" (등급: 5) - 생명력 }
생명력 최대치 +98(90-99)
{ 접두어 속성 부여 "Burning" (등급: 4) - 저항 }
화염 저항 +38(36-40)%
{ 접두어 속성 부여 "Azure" (등급: 3) - 마나 }
마나 최대치 +85(80-99)
{ 접미어 속성 부여 "of the Prism" (등급: 3) - 저항 }
번개 저항 +41(38-42)%
{ 접미어 속성 부여 "of the Virtuoso" (등급: 4) - 능력치 }
지능 +28(25-30)
{ 접미어 속성 부여 "of the Lynx" (등급: 4) - 능력치 }
민첩 +31(25-32)`;

const KOREAN_POE1_HEADHUNTER = `아이템 종류: 허리띠
아이템 희귀도: 고유
헤드헌터
가죽 허리띠
--------
요구사항:
레벨: 40
--------
아이템 레벨: 80
--------
{ 고정 속성 부여 - 생명력 }
생명력 최대치 +38(25-40)
--------
{ 고유 속성 부여 }
힘 +52(40-55)
민첩 +47(40-55)
생명력 최대치 +57(50-60)
희귀 몬스터 명중 시 피해 21% 증가
희귀 몬스터를 처치 시 60초 동안 해당 몬스터의 속성 획득`;

describe('localizeItemText', () => {
  it('leaves English item copies untouched', async () => {
    const text = `Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring`;
    const result = await localizeItemText(text, { game: 'poe2' });
    expect(result.language).toBe('en');
    expect(result.translated).toBe(false);
    expect(result.text).toBe(text);
  });

  it('translates a German PoE 2 currency copy without touching descriptions', async () => {
    const result = await localizeItemText(GERMAN_POE2_CURRENCY, { game: 'poe2' });
    expect(result.language).toBe('de');
    expect(result.game).toBe('poe2');
    expect(result.translated).toBe(true);
    const item = parseItem(result.text, { game: 'poe2' });
    expect(item.itemClass).toBe('Stackable Currency');
    expect(item.rarity).toBe('currency');
    expect(item.baseType).toBe('Divine Orb');
    expect(item.stackSize).toEqual({ current: 20, max: 20 });
    expect(result.text).toContain('Kann bei der Währungsbörse');
  });

  it('translates German PoE 1 classes, base types, requirements and properties', async () => {
    const result = await localizeItemText(GERMAN_POE1_RARE, { game: 'poe1' });
    expect(result.language).toBe('de');
    expect(result.text).toContain('Item Class: Rings');
    expect(result.text).toContain('Rarity: Rare');
    expect(result.text).toContain('Sapphire Ring');
    expect(result.text).toContain('Requirements:');
    expect(result.text).toContain('Level: 64');
    expect(result.text).toContain('Str: 20');
    expect(result.text).toContain('Dex: 30');
    expect(result.text).toContain('Int: 40');
    const item = parseItem(result.text, { game: 'poe1' });
    expect(item.game).toBe('poe1');
    expect(item.itemClass).toBe('Rings');
    expect(item.rarity).toBe('rare');
    expect(item.name).toBe('Doom Loop');
    expect(item.baseType).toBe('Sapphire Ring');
    expect(item.itemLevel).toBe(85);
    expect(item.requirements).toEqual({ level: 64, str: 20, dex: 30, int: 40 });
  });

  it('replaces the localized base type inside a Magic item name', async () => {
    const result = await localizeItemText(GERMAN_MAGIC_RING, { game: 'poe1' });
    expect(result.text).toContain('Rarity: Magic');
    expect(result.text).toContain('Amethyst Ring');
    const item = parseItem(result.text, { game: 'poe1' });
    expect(item.rarity).toBe('magic');
    expect(item.baseType).toContain('Amethyst Ring');
  });

  it('translates Korean PoE 2 modifier templates from the bundled data (no network)', async () => {
    const result = await localizeItemText(KOREAN_POE2_RARE_RING, { game: 'poe2' });
    expect(result.language).toBe('ko');
    expect(result.game).toBe('poe2');
    const item = parseItem(result.text, { game: 'poe2' });
    expect(item.game).toBe('poe2');
    expect(item.itemClass).toBe('Rings');
    expect(item.rarity).toBe('rare');
    expect(item.name).toBe('Doom Loop');
    expect(item.baseType).toBe('Sapphire Ring');
    expect(item.itemLevel).toBe(82);
    expect(item.requirements).toEqual({ level: 65 });
    expect(item.implicitMods).toEqual(['+22% to Cold Resistance']);
    expect(item.explicitMods).toEqual([
      '+98 to maximum Life',
      '+38% to Fire Resistance',
      '+85 to maximum Mana',
      '+41% to Lightning Resistance',
      '+28 to Intelligence',
      '+31 to Dexterity',
    ]);
    expect(result.text).toContain('+98(90-99) to maximum Life');
    const life = item.mods.find((mod) => mod.text.includes('maximum Life'));
    expect(life).toMatchObject({ kind: 'explicit', tier: 'T5', value: 98, rollRange: [90, 99] });
    expect(item.mods.find((mod) => mod.text.includes('Cold Resistance'))?.kind).toBe('implicit');
  });

  it('translates a Korean PoE 1 unique with metadata and exact modifier templates', async () => {
    const result = await localizeItemText(KOREAN_POE1_HEADHUNTER, { game: 'poe1' });
    expect(result.language).toBe('ko');
    const item = parseItem(result.text, { game: 'poe1' });
    expect(item.game).toBe('poe1');
    expect(item.itemClass).toBe('Belts');
    expect(item.rarity).toBe('unique');
    expect(item.name).toBe('Headhunter');
    expect(item.baseType).toBe('Leather Belt');
    expect(item.itemLevel).toBe(80);
    expect(item.requirements).toEqual({ level: 40 });
    expect(item.implicitMods).toEqual(['+38 to maximum Life']);
    expect(item.explicitMods).toEqual([
      '+52 to Strength',
      '+47 to Dexterity',
      '+57 to maximum Life',
      '21% increased Damage with Hits against Rare monsters',
      'When you Kill a Rare monster, you gain its Modifiers for 60 seconds',
    ]);
    expect(result.text).toContain('+57(50-60) to maximum Life');
    expect(item.mods.every((mod) => mod.kind === 'explicit' || mod.kind === 'implicit')).toBe(true);
  });
});
