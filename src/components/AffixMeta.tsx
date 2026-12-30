import { KIND_LABEL } from '../core/constants';
import { formatDerivedValue } from '../core/equipmentFilters';
import type { StatFilter } from '../core/types';

/**
 * Optional details panel shown when an affix row is expanded. It only uses
 * metadata already parsed from the item clipboard / advanced item copy.
 */
export function AffixMeta({ filter }: { filter: StatFilter }) {
  const typeLabel = filter.openAffix
    ? 'Crafting slots'
    : filter.derived
      ? 'Derived threshold'
      : filter.pseudo
        ? 'Pseudo sum'
        : (KIND_LABEL[filter.kind] ?? filter.kind);
  const rows: Array<{ label: string; value: string }> = [{ label: 'Type', value: typeLabel }];
  if (filter.openAffix) {
    rows.push({
      label: 'Filter',
      value: `At least ${filter.min ?? 1} empty ${filter.openAffix} modifier${(filter.min ?? 1) === 1 ? '' : 's'}`,
    });
  } else if (!filter.pseudo) {
    if (filter.tier) rows.push({ label: 'Tier', value: filter.tier });
    if (filter.affix) rows.push({ label: 'Affix', value: filter.affix });
    if (filter.value != null) {
      const range = filter.rollRange ? ` (${filter.rollRange[0]}–${filter.rollRange[1]})` : '';
      rows.push({
        label: filter.averaged ? 'Average' : 'Roll',
        value: `${formatDerivedValue(filter.value)}${range}`,
      });
    }
  } else if (filter.derived) {
    if (filter.value != null) rows.push({ label: 'Calculated', value: formatDerivedValue(filter.value) });
  } else if (filter.value != null) {
    rows.push({ label: 'Rolled sum', value: formatDerivedValue(filter.value) });
  }
  if (filter.reducedAsNegative) {
    rows.push({ label: 'Trade stat', value: 'Mapped to increased stat (negative = reduced)' });
  }

  const contributors = (filter.contributors ?? []).map((text) => text.trim()).filter(Boolean);

  return (
    <div className="affix-meta">
      <div className="affix-meta__grid">
        {rows.map((row) => (
          <div className="affix-meta__item" key={row.label}>
            <span>{row.label}</span>
            <strong>{row.value}</strong>
          </div>
        ))}
      </div>
      {contributors.length > 0 &&
        (filter.derived ? (
          <div className="affix-meta__contrib">
            <span>Formula</span>
            <div className="affix-meta__formula">
              {contributors.map((text, index) => (
                <p key={`${text}-${index}`}>{text}</p>
              ))}
            </div>
          </div>
        ) : (
          <div className="affix-meta__contrib">
            <span>Sum of</span>
            <div className="affix-meta__chips">
              {contributors.map((text, index) => (
                <em key={`${text}-${index}`}>{text}</em>
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}
