import { AlertTriangle, ExternalLink, X } from 'lucide-react';
import { BrandMark } from './Brand';
import { Spinner } from './Feedback';
import { GAMES } from '../core/constants';
import { cx } from '../core/format';
import { buildLookupLinks, type LookupLink } from '../core/lookup';
import type { ParsedItem } from '../core/types';

interface LookupCardProps {
  item: ParsedItem | null;
  error: string | null;
  resolving?: boolean;
  hotkey?: string;
  onClose: () => void;
  onOpen: (url: string) => void;
}

function lookupIconSrc(link: Pick<LookupLink, 'kind' | 'game'>): string {
  if (link.kind === 'wiki') return link.game === 'poe2' ? '/lookup/poe2-wiki.png' : '/lookup/poe1-wiki.png';
  return link.game === 'poe2' ? '/lookup/poe2db.png' : '/lookup/poedb.png';
}

function KindIcon({ link }: { link: Pick<LookupLink, 'kind' | 'game' | 'shortLabel'> }) {
  return (
    <img className="lookup-option__logo" src={lookupIconSrc(link)} alt={`${link.shortLabel} logo`} draggable={false} />
  );
}

/**
 * Ctrl + Q chooser. Lists the community wiki page for a unique item's name or
 * the base type otherwise, plus the PoE2DB / PoEDB item page and - when the
 * class is known - the class modifiers page (e.g.
 * https://poe2db.tw/us/Daggers#ModifiersCalc).
 */
export function LookupCard({ item, error, resolving = false, hotkey, onClose, onOpen }: LookupCardProps) {
  const links = item && !resolving ? buildLookupLinks(item) : [];
  return (
    <div className="lookup-card" role="dialog" aria-label="Look up item type" aria-modal="true">
      <header className="lookup-card__head">
        <div className="lookup-card__brand">
          <BrandMark size={26} />
          <div>
            <div className="hud__title">POE MIRROR TRADER</div>
            <div className="hud__sub">Look up item type{hotkey ? ` · ${hotkey}` : ''}</div>
          </div>
        </div>
        <button type="button" className="icon-btn icon-btn--sm" onClick={onClose} title="Close lookup (Esc)">
          <X size={16} />
        </button>
      </header>

      {item ? (
        <>
          <div className="lookup-card__item">
            <span className={cx('pill', 'game-pill', item.game)}>
              <span className={cx('game-switch__pip', item.game)} />
              {GAMES[item.game].short}
            </span>
            <div className="lookup-card__item-text">
              <div className={cx('lookup-card__name', `rarity-text-${item.rarity}`)}>{item.name || item.baseType}</div>
              <div className="lookup-card__meta">
                {item.name ? `${item.baseType} · ` : ''}
                {item.itemClass ? `${item.itemClass} · ` : ''}
                {item.rarity}
              </div>
            </div>
          </div>

          {resolving ? (
            <div className="lookup-card__empty">
              <Spinner size={18} />
              <p>Resolving the Magic item&apos;s base type.</p>
            </div>
          ) : links.length > 0 ? (
            <div className="lookup-list">
              {links.map((link, index) => (
                <button
                  key={link.id}
                  type="button"
                  className="lookup-option"
                  onClick={() => onOpen(link.url)}
                  title={link.detail}
                >
                  <span className="lookup-option__key">{index + 1}</span>
                  <span className={cx('lookup-option__icon', `is-${link.kind}`, `is-${link.game}`)}>
                    <KindIcon link={link} />
                  </span>
                  <span className="lookup-option__body">
                    <strong className="lookup-option__label">{link.label}</strong>
                    <span className="lookup-option__detail">{link.detail}</span>
                    <span className="lookup-option__url">{link.url.replace(/^https?:\/\//, '')}</span>
                  </span>
                  <ExternalLink size={14} className="lookup-option__go" />
                </button>
              ))}
            </div>
          ) : (
            <div className="lookup-card__empty">
              <AlertTriangle size={18} />
              <p>No lookup pages could be built for this item.</p>
            </div>
          )}

          <footer className="lookup-card__foot">
            {!resolving && links.length > 0 && (
              <>
                Press <kbd>1</kbd>–<kbd>{links.length}</kbd> or click an option to open it in your browser ·{' '}
              </>
            )}
            <kbd>Esc</kbd> closes
          </footer>
        </>
      ) : (
        <div className="lookup-card__empty">
          <AlertTriangle size={20} />
          <strong>No item to look up</strong>
          <p>{error ?? 'Hover an item in-game and press your lookup hotkey.'}</p>
          <p className="lookup-card__tip">
            You can also copy an item with <kbd>Ctrl + C</kbd>, open the overlay and press{' '}
            <kbd>{hotkey ?? 'Ctrl + Q'}</kbd>.
          </p>
          <button type="button" className="btn btn--outline btn--sm" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
