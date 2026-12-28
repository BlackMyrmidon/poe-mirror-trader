import { RefreshCw } from 'lucide-react';
import { LISTING_TYPES, PROFILES } from '../../core/constants';
import { cx } from '../../core/format';
import type { ProfileId } from '../../core/types';
import type { ListingType } from '../../state/PriceCheckContext';

export function ProfileBar({
  profile,
  listingType,
  busy,
  isDirty,
  onProfile,
  onListingType,
  onRefresh,
}: {
  profile: ProfileId;
  listingType: ListingType;
  busy: boolean;
  isDirty: boolean;
  onProfile: (profile: ProfileId) => void;
  onListingType: (type: ListingType) => void;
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
