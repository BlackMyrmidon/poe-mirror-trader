import { Fragment, useState } from 'react';
import { ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { KIND_LABEL } from '../../core/constants';
import { formatDerivedValue } from '../../core/equipmentFilters';
import { cx } from '../../core/format';
import { isImplicitSlotFilter } from '../../core/stats';
import type { StatFilter } from '../../core/types';
import { AffixMeta } from '../AffixMeta';
import { Spinner } from '../Feedback';

export const TOLERANCE_OPTIONS = [75, 80, 85, 90, 100] as const;

function parseBound(raw: string): number | undefined | null {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function HudAffixRanges({
  filters,
  tolerance,
  isDirty,
  busy,
  onTolerance,
  onUpdate,
  onClear,
  onApply,
}: {
  filters: StatFilter[];
  tolerance: number | null;
  isDirty: boolean;
  busy: boolean;
  onTolerance: (percent: number) => void;
  onUpdate: (key: string, patch: Partial<StatFilter>) => void;
  onClear: () => void;
  onApply: () => void;
}) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const enabledCount = filters.filter((f) => f.enabled).length;
  const hasFilters = filters.length > 0;
  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section className={cx('hud-affixes', !hasFilters && 'hud-affixes--empty')} aria-label="Affix ranges">
      <div className="hud-affixes__head">
        <div className="hud-affixes__title">
          <SlidersHorizontal size={13} />
          <strong>Affix ranges</strong>
          {hasFilters && (
            <span
              className="hud-affixes__count"
              title={`${enabledCount} of ${filters.length} affixes included in the search`}
            >
              {enabledCount}/{filters.length} on
            </span>
          )}
        </div>
        <div className="hud-affixes__quick" role="group" aria-label="Quick range tolerance">
          <span className="hud-affixes__quick-label">Within</span>
          {TOLERANCE_OPTIONS.map((pct) => (
            <button
              key={pct}
              type="button"
              className={cx('tol-chip', tolerance === pct && 'is-active')}
              disabled={busy || !hasFilters}
              onClick={() => onTolerance(pct)}
              aria-pressed={tolerance === pct}
              title={
                pct === 100
                  ? 'Exact rolls: set every affix minimum to 100% of your item’s roll and search again'
                  : `Set every affix minimum to ${pct}% of your item’s roll and search again`
              }
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      {!hasFilters ? (
        <div className="hud-affixes__empty">
          No trade affixes matched this item. The search uses its name, base type and rarity only.
        </div>
      ) : (
        <>
          <div className="hud-affixes__list">
            {filters.map((filter, index) => {
              const label = filter.pseudo ? filter.text.split(':')[0] : filter.text;
              const tag = filter.pseudo
                ? 'PSEUDO'
                : (filter.tier ?? (filter.kind !== 'explicit' ? (KIND_LABEL[filter.kind] ?? filter.kind) : null));
              const noValue = filter.value == null;
              const rolled = filter.openAffix
                ? `at least ${filter.min ?? 1} empty ${filter.openAffix} modifier(s)`
                : filter.value == null
                  ? 'no numeric roll'
                  : filter.pseudo
                    ? `rolled sum ${filter.value}`
                    : `rolled ${filter.value}`;
              const title = filter.derived
                ? `${filter.text} - calculated ${filter.value != null ? formatDerivedValue(filter.value) : '-'} from ${filter.contributors?.join(' ') ?? 'item properties'}. The min box previews the exact calculated value; ticking this row searches with it immediately. Edit min / max or use the Within chips to adjust. ${
                    filter.enabled ? 'Included' : 'Excluded'
                  }.`
                : filter.openAffix
                  ? `${filter.text} - ${rolled}. Off by default; ticking this option searches immediately. Edit min / max to require more empty slots. ${
                      filter.enabled ? 'Included' : 'Excluded'
                    }.`
                  : `${filter.text} - ${rolled}. ${
                      filter.enabled ? 'Included' : 'Excluded'
                    }; edit min / max, leave a box blank for no limit.`;
              const setBound = (field: 'min' | 'max', raw: string) => {
                const parsed = parseBound(raw);
                if (parsed !== null) onUpdate(filter.key, { [field]: parsed });
              };
              const expanded = expandedKeys.has(filter.key);
              const prev = filters[index - 1];
              return (
                <Fragment key={filter.key}>
                  {prev && isImplicitSlotFilter(prev) && !isImplicitSlotFilter(filter) && (
                    <div
                      className="hud-affixes__divider hud-affixes__divider--implicit"
                      role="separator"
                      aria-label="Implicit modifiers"
                    />
                  )}
                  {filter.openAffix && !prev?.openAffix && (
                    <div
                      className="hud-affixes__divider hud-affixes__divider--open"
                      role="separator"
                      aria-label="Open prefix and suffix filters"
                    />
                  )}
                  <div
                    className={cx(
                      'hud-affix',
                      filter.enabled && 'is-on',
                      filter.pseudo && 'is-pseudo',
                      filter.derived && 'is-derived',
                      filter.openAffix && 'is-open-affix',
                      filter.highValue && 'is-high-value',
                      expanded && 'is-expanded',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="checkbox hud-affix__check"
                      checked={filter.enabled}
                      disabled={busy}
                      onChange={(e) => onUpdate(filter.key, { enabled: e.target.checked })}
                      aria-label={`Include ${label}`}
                      title={filter.enabled ? 'Exclude this affix from the search' : 'Include this affix in the search'}
                    />
                    <div className="hud-affix__label" title={title}>
                      <span className="hud-affix__name">{label}</span>
                      {filter.derived && filter.value != null && (
                        <span
                          className="hud-affix__calc"
                          title="Calculated from the item's shown damage (quality and local modifiers already included) × attacks per second, before tolerance scaling"
                        >
                          = {formatDerivedValue(filter.value)}
                        </span>
                      )}
                      {tag && (
                        <span
                          className={cx(
                            'hud-affix__tag',
                            filter.pseudo && 'is-pseudo',
                            filter.tier && !filter.pseudo && 'is-tier',
                          )}
                        >
                          {tag}
                        </span>
                      )}
                      <button
                        type="button"
                        className={cx('hud-affix__expand', expanded && 'is-open')}
                        onClick={() => toggleExpanded(filter.key)}
                        aria-expanded={expanded}
                        aria-label={`${expanded ? 'Hide' : 'Show'} metadata for ${label}`}
                        title={expanded ? 'Hide affix metadata' : 'Show affix metadata'}
                      >
                        <ChevronRight size={11} />
                      </button>
                    </div>
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      className="hud-affix__num"
                      value={filter.min ?? ''}
                      placeholder={noValue ? 'flag' : 'min'}
                      disabled={busy || noValue}
                      onChange={(e) => setBound('min', e.target.value)}
                      onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && isDirty && !busy) {
                          e.preventDefault();
                          onApply();
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onUpdate(filter.key, { min: undefined });
                      }}
                      aria-label={`${label} minimum`}
                      title={`Minimum ${label} (blank = no minimum, right-click to clear)`}
                    />
                    <span className="hud-affix__dash" aria-hidden="true">
                      –
                    </span>
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      className="hud-affix__num"
                      value={filter.max ?? ''}
                      placeholder={noValue ? '—' : 'max'}
                      disabled={busy || noValue}
                      onChange={(e) => setBound('max', e.target.value)}
                      onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && isDirty && !busy) {
                          e.preventDefault();
                          onApply();
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onUpdate(filter.key, { max: undefined });
                      }}
                      aria-label={`${label} maximum`}
                      title={`Maximum ${label} (blank = no maximum, right-click to clear)`}
                    />
                    {expanded && (
                      <div className="hud-affix__meta">
                        <AffixMeta filter={filter} />
                      </div>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </div>
          <div className="hud-affixes__foot">
            <span className="hud-affixes__hint">
              {isDirty ? (
                <>
                  <span className="unsaved-dot">Ranges edited</span> — apply to refresh listings.
                </>
              ) : tolerance === 100 ? (
                'Exact rolled minimums (100%) are active.'
              ) : tolerance != null ? (
                `Minimums set to ${tolerance}% of each roll. Leave a box blank for no limit.`
              ) : (
                'Edit min / max, tick affixes to include them. Blank means any value.'
              )}
            </span>
            <div className="hud-affixes__actions">
              <button
                type="button"
                className="btn btn--gray btn--sm hud-affixes__clear"
                onClick={onClear}
                disabled={enabledCount === 0 || busy}
                title="Unselect every affix; click Apply & search to run the search without affix filters"
              >
                <X size={13} />
                Clear
              </button>
              <button
                type="button"
                className="btn btn--gold btn--sm hud-affixes__apply"
                onClick={onApply}
                disabled={!isDirty || busy}
                title="Run the search again with the edited affix ranges"
              >
                {busy ? <Spinner size={12} /> : <Search size={13} />}
                Apply &amp; search
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
