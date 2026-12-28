import { RefreshCw } from 'lucide-react';
import { PriceRangeFilter } from '../../components/PriceRangeFilter';
import { LISTING_AGES, LISTING_TYPES, PROFILES } from '../../core/constants';
import { cx } from '../../core/format';
import type { GameId, ListingAge, ProfileId } from '../../core/types';
import type { ListingType } from '../../state/PriceCheckContext';

export function ProfileBar({
  game,
  profile,
  listingType,
  listingAge,
  priceMin,
  priceMax,
  priceCurrency,
  busy,
  isDirty,
  onProfile,
  onListingType,
  onListingAge,
  onPriceRange,
  onRefresh,
}: {
  game: GameId;
  profile: ProfileId;
  listingType: ListingType;
  listingAge: ListingAge;
  priceMin?: number;
  priceMax?: number;
  priceCurrency: string;
  busy: boolean;
  isDirty: boolean;
  onProfile: (profile: ProfileId) => void;
  onListingType: (type: ListingType) => void;
  onListingAge: (age: ListingAge) => void;
  onPriceRange: (min: number | undefined, max: number | undefined, currency: string) => void;
  onRefresh: () => void;
}) {
  const activeProfile = PROFILES.find((p) => p.id === profile);
  return (
    <div className="profile-bar">
      <div className="profile-tabs" role="tablist" aria-label="Pricing profile">
        {PROFILES.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={profile === p.id}
            className={cx('profile-tab', profile === p.id && 'is-active')}
            onClick={() => onProfile(p.id)}
            disabled={busy}
            title={p.hint}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="profile-bar__right">
        {isDirty && <span className="unsaved-dot">unsaved edits</span>}
        <div className="segmented" role="group" aria-label="Seller listing type">
          {LISTING_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={cx('segmented__btn', listingType === t.id && 'is-active')}
              onClick={() => onListingType(t.id)}
              disabled={busy}
              title={t.hint}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="inline-select profile-bar__age" title="Hide listings older than the selected age">
          <span>Listed</span>
          <select
            value={listingAge}
            onChange={(e) => onListingAge(e.target.value as ListingAge)}
            disabled={busy}
            aria-label="Listing age"
          >
            {LISTING_AGES.map((age) => (
              <option key={age.id} value={age.id} title={age.hint}>
                {age.label}
              </option>
            ))}
          </select>
        </label>
        <PriceRangeFilter
          game={game}
          min={priceMin}
          max={priceMax}
          currency={priceCurrency}
          disabled={busy}
          onApply={onPriceRange}
        />
        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          disabled={busy}
          title={`Re-run search (${activeProfile?.hint ?? ''})`}
        >
          <RefreshCw size={15} className={cx(busy && 'spin')} />
        </button>
      </div>
    </div>
  );
}
