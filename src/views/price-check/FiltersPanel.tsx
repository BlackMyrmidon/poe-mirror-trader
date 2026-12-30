import { Fragment, useState } from 'react';
import { Check, ChevronRight, Info, RotateCcw, Search } from 'lucide-react';
import { AffixMeta } from '../../components/AffixMeta';
import { EmptyState, Spinner } from '../../components/Feedback';
import { KIND_LABEL, PROFILES } from '../../core/constants';
import { formatDerivedValue } from '../../core/equipmentFilters';
import { cx } from '../../core/format';
import { isImplicitSlotFilter } from '../../core/stats';
import type { ProfileId, StatFilter } from '../../core/types';
import type { usePriceCheck } from '../../state/PriceCheckContext';

export function FiltersPanel({
  filters,
  unmatched,
  profile,
  isDirty,
  busy,
  onUpdate,
  onSearch,
  onResetProfile,
}: {
  filters: StatFilter[];
  unmatched: ReturnType<typeof usePriceCheck>['unmatched'];
  profile: ProfileId;
  isDirty: boolean;
  busy: boolean;
  onUpdate: (key: string, patch: Partial<StatFilter>) => void;
  onSearch: () => void;
  onResetProfile: () => void;
}) {
  const enabledCount = filters.filter((f) => f.enabled).length;
  const profileMeta = PROFILES.find((p) => p.id === profile);

  return (
    <aside className="panel filters-panel">
      <div className="panel__head panel__head--tight">
        <div>
          <span className="eyebrow">Trade query</span>
          <h2>Modifiers</h2>
        </div>
        <span className="count-badge" title={`${enabledCount} of ${filters.length} modifiers enabled`}>
          {enabledCount}/{filters.length} on
        </span>
      </div>

      {isDirty && (
        <button type="button" className="btn btn--gold btn--block apply-btn" onClick={onSearch} disabled={busy}>
          {busy ? <Spinner size={14} /> : <Check size={15} />}
          {busy ? 'Searching…' : 'Apply changes & search'}
        </button>
      )}

      <div className="filters-toolbar">
        <button type="button" className="text-btn" onClick={onResetProfile} disabled={busy} title={profileMeta?.hint}>
          <RotateCcw size={12} /> Reset to {profileMeta?.label ?? profile}
        </button>
        {isDirty && <span className="unsaved-dot">unsaved</span>}
      </div>

      {profile === 'crafting' ? (
        <EmptyState
          className="empty-state--compact"
          icon={<Search size={20} />}
          title="Crafting base search"
          description="Modifiers are ignored in this profile. PoE Mirror Trader searches the base type only — non-unique bases in PoE 1, and the current rarity in PoE 2."
        />
      ) : filters.length === 0 ? (
        <EmptyState
          className="empty-state--compact"
          icon={<Search size={20} />}
          title="No modifier filters"
          description="No modifier could be matched to the official trade stat table. The search still uses the item name, base type/category, rarity and item level."
        />
      ) : (
        <div className="filter-list">
          {filters.map((filter, index) => {
            const prev = filters[index - 1];
            return (
              <Fragment key={filter.key}>
                {prev && isImplicitSlotFilter(prev) && !isImplicitSlotFilter(filter) && (
                  <div
                    className="filter-divider filter-divider--implicit"
                    role="separator"
                    aria-label="Implicit modifiers"
                  />
                )}
                {filter.openAffix && !prev?.openAffix && (
                  <div
                    className="filter-divider filter-divider--open"
                    role="separator"
                    aria-label="Open prefix and suffix filters"
                  />
                )}
                <FilterRow filter={filter} onUpdate={onUpdate} />
              </Fragment>
            );
          })}
        </div>
      )}

      {unmatched.length > 0 && profile !== 'crafting' && (
        <details className="unmatched">
          <summary>
            {unmatched.length} mod{unmatched.length === 1 ? '' : 's'} not available as a trade stat
          </summary>
          <ul>
            {unmatched.map((m, i) => (
              <li key={`${m.text}-${i}`}>
                <span className="tag">{KIND_LABEL[m.kind] ?? m.kind}</span>
                <span>{m.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="filters-footnote">
        <Info size={12} /> Pseudo filters sum similar modifiers (for example, all elemental resistances). Untick one to
        search for a specific modifier instead. Physical DPS / Elemental DPS, Armour / Evasion Rating / Energy Shield /
        Chance to Block, and the Empty Prefix / Empty Suffix Modifiers options at the bottom are off by default. Ticking
        a DPS/defence option fills the min box with its calculated value; ticking Empty Prefix/Suffix keeps the default
        minimum of 1 empty slot (edit min to 2 or 3 if needed). Both search immediately and update the trade-site link.
        Edit min/max freely then press Apply, or use the overlay tolerance chips to loosen roll thresholds.
      </div>
    </aside>
  );
}

function FilterRow({
  filter,
  onUpdate,
}: {
  filter: StatFilter;
  onUpdate: (key: string, patch: Partial<StatFilter>) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasValue = filter.value != null;
  const setNumber = (field: 'min' | 'max', raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      onUpdate(filter.key, { [field]: undefined });
      return;
    }
    const n = Number(trimmed);
    if (Number.isFinite(n)) onUpdate(filter.key, { [field]: n });
  };
  return (
    <div
      className={cx(
        'filter-row',
        filter.enabled && 'is-on',
        filter.pseudo && 'is-pseudo',
        filter.derived && 'is-derived',
        filter.openAffix && 'is-open-affix',
        filter.highValue && 'is-high-value',
        expanded && 'is-expanded',
      )}
    >
      <div className="filter-row__top">
        <input
          type="checkbox"
          className="checkbox"
          checked={filter.enabled}
          onChange={(e) => onUpdate(filter.key, { enabled: e.target.checked })}
          aria-label={`Enable ${filter.text}`}
          title={
            filter.derived
              ? filter.enabled
                ? 'Exclude this threshold and search again'
                : 'Include this threshold and search immediately'
              : filter.openAffix
                ? filter.enabled
                  ? 'Exclude this empty-slot filter and search again'
                  : 'Include this empty-slot filter and search immediately'
                : undefined
          }
        />
        <div className="filter-row__textwrap">
          <div
            className="filter-row__text"
            title={
              filter.derived
                ? `${filter.text} - ${filter.contributors?.join(' ') ?? 'calculated from item'}`
                : filter.openAffix
                  ? `${filter.text} - filters listings with at least ${filter.min ?? 1} empty ${filter.openAffix} modifier(s). Off by default; tick to include and search immediately.`
                  : filter.text
            }
          >
            {filter.pseudo && <span className="tag tag--pseudo">PSEUDO</span>}
            {filter.tier && !filter.pseudo && <span className="tag tag--tier">{filter.tier}</span>}
            {!filter.pseudo && filter.kind !== 'explicit' && (
              <span className="tag">{KIND_LABEL[filter.kind] ?? filter.kind}</span>
            )}
            <span>{filter.pseudo ? filter.text.split(':')[0] : filter.text}</span>
            {filter.derived && filter.value != null && (
              <span
                className="tag tag--calc"
                title="Calculated from the item's shown damage (quality and local modifiers already included) × attacks per second. The min box previews this exact value; ticking this row enables it and searches immediately."
              >
                = {formatDerivedValue(filter.value)}
              </span>
            )}
            <button
              type="button"
              className={cx('filter-row__expand', expanded && 'is-open')}
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={expanded}
              aria-label={`${expanded ? 'Hide' : 'Show'} metadata for ${filter.text}`}
              title={expanded ? 'Hide affix metadata' : 'Show affix metadata'}
            >
              <ChevronRight size={12} />
            </button>
          </div>
          {filter.pseudo && filter.contributors && (
            <div className="filter-row__contrib" title={filter.contributors.join(' + ')}>
              {filter.contributors.join(' + ')}
            </div>
          )}
        </div>
      </div>
      {hasValue && (
        <div className="filter-row__inputs">
          <label>
            <span>min</span>
            <input
              type="number"
              inputMode="decimal"
              value={filter.min ?? ''}
              placeholder="—"
              onChange={(e) => setNumber('min', e.target.value)}
              onFocus={(e) => e.target.select()}
              onContextMenu={(e) => {
                e.preventDefault();
                setNumber('min', '');
              }}
              title="Minimum value (right-click to clear)"
            />
          </label>
          <label>
            <span>max</span>
            <input
              type="number"
              inputMode="decimal"
              value={filter.max ?? ''}
              placeholder="—"
              onChange={(e) => setNumber('max', e.target.value)}
              onFocus={(e) => e.target.select()}
              onContextMenu={(e) => {
                e.preventDefault();
                setNumber('max', '');
              }}
              title="Maximum value (right-click to clear)"
            />
          </label>
          {!filter.derived && !filter.openAffix && (
            <span
              className="filter-row__weight"
              title={`Priority weight: ${Math.round(filter.weight)} (used to pick the default filters)`}
            >
              w{Math.round(filter.weight)}
            </span>
          )}
        </div>
      )}
      {expanded && (
        <div className="filter-row__meta">
          <AffixMeta filter={filter} />
        </div>
      )}
    </div>
  );
}
