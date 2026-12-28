import type { ItemProperty, NormalizedTradeItem, ParsedItem, Rarity } from '../core/types';
import { cx } from '../core/format';

export interface TooltipSection {
  label?: string;
  lines: string[];
  tone: 'enchant' | 'rune' | 'implicit' | 'explicit' | 'crafted' | 'fractured' | 'desecrated' | 'flavour';
}

export interface TooltipData {
  name?: string;
  typeLine: string;
  rarity: Rarity | string;
  icon?: string;
  properties: ItemProperty[];
  requirements?: Array<{ label: string; value: string }>;
  sections: TooltipSection[];
  itemLevel?: number;
  stackSize?: { current: number; max: number };
  sockets?: string;
  corrupted?: boolean;
  mirrored?: boolean;
  unidentified?: boolean;
  split?: boolean;
  flavour?: string[];
  width?: number;
  height?: number;
  warning?: string;
}

const RARITY_CLASS: Record<string, string> = {
  normal: 'normal',
  magic: 'magic',
  rare: 'rare',
  unique: 'unique',
  currency: 'currency',
  gem: 'gem',
  divination: 'divination',
  quest: 'quest',
};

function toRarity(value: string): string {
  return RARITY_CLASS[value.toLowerCase()] ?? 'normal';
}

export function tooltipFromParsed(item: ParsedItem): TooltipData {
  const sections: TooltipSection[] = [];
  if (item.enchantMods.length) sections.push({ label: 'Enchanted', lines: item.enchantMods, tone: 'enchant' });
  if (item.runeMods.length) sections.push({ label: 'Runes / Augments', lines: item.runeMods, tone: 'rune' });
  if (item.implicitMods.length) sections.push({ label: 'Implicit', lines: item.implicitMods, tone: 'implicit' });
  if (item.explicitMods.length) sections.push({ lines: item.explicitMods, tone: 'explicit' });
  if (item.craftedMods.length) sections.push({ label: 'Crafted', lines: item.craftedMods, tone: 'crafted' });
  if (item.fracturedMods.length) sections.push({ label: 'Fractured', lines: item.fracturedMods, tone: 'fractured' });
  if (item.desecratedMods.length) sections.push({ label: 'Desecrated', lines: item.desecratedMods, tone: 'desecrated' });
  return {
    name: item.name,
    typeLine: item.typeLine,
    rarity: toRarity(item.rarity),
    properties: item.properties,
    requirements: item.requirements
      ? [
          ...(item.requirements.level != null ? [{ label: 'Level', value: String(item.requirements.level) }] : []),
          ...(item.requirements.str != null ? [{ label: 'Str', value: String(item.requirements.str) }] : []),
          ...(item.requirements.dex != null ? [{ label: 'Dex', value: String(item.requirements.dex) }] : []),
          ...(item.requirements.int != null ? [{ label: 'Int', value: String(item.requirements.int) }] : []),
        ]
      : undefined,
    sections,
    itemLevel: item.itemLevel,
    stackSize: item.stackSize,
    sockets: item.sockets,
    corrupted: item.isCorrupted,
    mirrored: item.isMirrored,
    unidentified: item.isUnidentified,
    split: item.isSplit,
    flavour: item.flavourText,
    warning: item.warning,
  };
}

export function tooltipFromTrade(item: NormalizedTradeItem, fallbackIcon?: string): TooltipData {
  const sections: TooltipSection[] = [];
  if (item.enchantMods.length) sections.push({ lines: item.enchantMods, tone: 'enchant' });
  if (item.runeMods.length) sections.push({ lines: item.runeMods, tone: 'rune' });
  if (item.implicitMods.length) sections.push({ lines: item.implicitMods, tone: 'implicit' });
  if (item.fracturedMods.length) sections.push({ lines: item.fracturedMods, tone: 'fractured' });
  if (item.explicitMods.length) sections.push({ lines: item.explicitMods, tone: 'explicit' });
  if (item.craftedMods.length) sections.push({ lines: item.craftedMods, tone: 'crafted' });
  if (item.desecratedMods.length) sections.push({ lines: item.desecratedMods, tone: 'desecrated' });
  if (item.mutatedMods?.length) sections.push({ lines: item.mutatedMods, tone: 'explicit' });
  return {
    name: item.name,
    typeLine: item.typeLine,
    rarity: toRarity(item.rarity),
    icon: item.icon ?? fallbackIcon,
    properties: item.properties,
    requirements: item.requirements.map((r) => ({ label: r.label, value: r.value })),
    sections,
    itemLevel: item.ilvl,
    stackSize: item.stackSize != null ? { current: item.stackSize, max: item.stackSize } : undefined,
    corrupted: item.corrupted,
    unidentified: item.identified === false,
    width: item.w,
    height: item.h,
  };
}

export function ItemTooltip({ data, className }: { data: TooltipData; className?: string }) {
  const isStack = data.stackSize != null && data.typeLine !== '';
  const hasItemLevelProp = data.properties.some((p) => /^item level$/i.test(p.label));
  const hasStackProp = data.properties.some((p) => /^stack size$/i.test(p.label));
  const showMetaLevel = data.itemLevel != null && !hasItemLevelProp;
  const showMetaStack = data.stackSize != null && !hasStackProp;
  return (
    <div className={cx('item-tooltip', `rarity-${data.rarity}`, className)}>
      <div className="item-tooltip__head">
        {data.icon && (
          <div className="item-tooltip__icon">
            <img src={data.icon} alt="" loading="lazy" draggable={false} />
          </div>
        )}
        <div className="item-tooltip__title">
          {data.name && <div className="item-tooltip__name">{data.name}</div>}
          <div className="item-tooltip__type">{data.typeLine}</div>
        </div>
      </div>

      {data.properties.length > 0 && (
        <div className="item-tooltip__section">
          {data.properties.map((p, i) => (
            <div className="item-tooltip__prop" key={`${p.label}-${i}`}>
              {p.label ? (
                <>
                  <span className="item-tooltip__prop-label">{p.label}: </span>
                  <span className="item-tooltip__prop-value">{p.value}</span>
                </>
              ) : (
                <span className="item-tooltip__prop-value">{p.value}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {data.requirements && data.requirements.some((r) => r.value) && (
        <div className="item-tooltip__section">
          <div className="item-tooltip__prop item-tooltip__req">
            <span className="item-tooltip__prop-label">Requires: </span>
            <span className="item-tooltip__prop-muted">
              {data.requirements
                .filter((r) => r.value)
                .map((r) => `${r.label} ${r.value}`)
                .join(', ')}
            </span>
          </div>
        </div>
      )}

      {sectionsWithContent(data.sections).map((section, i) => (
        <div className={`item-tooltip__section item-tooltip__mods tone-${section.tone}`} key={i}>
          {section.lines.map((line, j) => (
            <div className="item-tooltip__mod" key={j}>
              {line}
            </div>
          ))}
        </div>
      ))}

      {data.flavour && data.flavour.length > 0 && (
        <div className="item-tooltip__section item-tooltip__flavour">
          {data.flavour.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      {(showMetaLevel || showMetaStack || data.sockets) && (
        <div className="item-tooltip__section item-tooltip__meta">
          {showMetaLevel && <div>Item Level: {data.itemLevel}</div>}
          {data.sockets && !data.properties.some((p) => /^sockets$/i.test(p.label)) && <div>Sockets: {data.sockets}</div>}
          {showMetaStack && data.stackSize && (
            <div>
              Stack Size: {data.stackSize.current}/{data.stackSize.max}
            </div>
          )}
        </div>
      )}

      {(data.corrupted || data.mirrored || data.unidentified || data.split) && (
        <div className="item-tooltip__section item-tooltip__flags">
          {data.unidentified && <div className="flag-unidentified">Unidentified</div>}
          {data.split && <div className="flag-split">Split</div>}
          {data.mirrored && <div className="flag-mirrored">Mirrored</div>}
          {data.corrupted && <div className="flag-corrupted">Corrupted</div>}
        </div>
      )}
    </div>
  );
}

function sectionsWithContent(sections: TooltipSection[]): TooltipSection[] {
  return sections.filter((s) => s.lines.length > 0);
}
