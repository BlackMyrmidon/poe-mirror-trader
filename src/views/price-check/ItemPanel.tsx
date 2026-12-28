import { AlertTriangle, Boxes, Check, ClipboardPaste, Copy, ExternalLink, Info, PencilLine, X } from 'lucide-react';
import { EmptyState } from '../../components/Feedback';
import { ItemTooltip, tooltipFromParsed } from '../../components/ItemTooltip';
import { GAMES } from '../../core/constants';
import { cx } from '../../core/format';
import { buildLookupLinks } from '../../core/lookup';
import { SAMPLE_ITEMS } from '../../core/sampleItems';
import type { ParsedItem } from '../../core/types';

export function ItemPanel({
  parsed,
  parseError,
  exchangeIcon,
  showInput,
  draft,
  busy,
  mismatch,
  justAdded,
  canAddToStash,
  currentGame,
  onToggleInput,
  onDraftChange,
  onSubmitDraft,
  onPaste,
  onSample,
  onClear,
  onAddToStash,
  onCopyForCraft,
  onSwitchGame,
}: {
  parsed: ParsedItem | null;
  parseError: string | null;
  exchangeIcon?: string;
  showInput: boolean;
  draft: string;
  busy: boolean;
  mismatch: boolean;
  justAdded: boolean;
  canAddToStash: boolean;
  currentGame: 'poe1' | 'poe2';
  onToggleInput: () => void;
  onDraftChange: (v: string) => void;
  onSubmitDraft: () => void;
  onPaste: () => void;
  onSample: (text: string) => void;
  onClear: () => void;
  onAddToStash: () => void;
  onCopyForCraft: () => void;
  onSwitchGame: () => void;
}) {
  const samples = SAMPLE_ITEMS[currentGame];
  const tooltip = parsed
    ? {
        ...tooltipFromParsed(parsed),
        icon: exchangeIcon ?? undefined,
      }
    : null;

  return (
    <div className="panel item-panel">
      <div className="panel__head">
        <div>
          <span className="eyebrow">Clipboard item</span>
          <h2>{parsed ? parsed.name || parsed.baseType : 'Nothing checked yet'}</h2>
        </div>
        {parsed && (
          <span className={cx('pill', 'game-pill', parsed.game)}>
            <span className={cx('game-switch__pip', parsed.game)} />
            {GAMES[parsed.game].short}
          </span>
        )}
      </div>

      <div className="item-panel__actions">
        <button type="button" className="btn btn--gold" onClick={onPaste} title="Read the clipboard and check the item">
          <ClipboardPaste size={15} /> Paste clipboard
        </button>
        <button type="button" className="btn btn--ghost" onClick={onToggleInput}>
          <PencilLine size={14} /> {showInput ? 'Close text' : 'Edit text'}
        </button>
        {parsed && (
          <button type="button" className="icon-btn" onClick={onClear} title="Clear current item">
            <X size={15} />
          </button>
        )}
      </div>

      {showInput && (
        <div className="paste-box">
          <textarea
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="Paste an item copied from Path of Exile 1 or 2, then press Check item."
            spellCheck={false}
            rows={8}
            autoFocus
          />
          <div className="paste-box__actions">
            <button
              type="button"
              className="btn btn--gold btn--sm"
              onClick={onSubmitDraft}
              disabled={!draft.trim() || busy}
            >
              <Check size={14} /> Check item
            </button>
            <span className="paste-box__hint">Ctrl + C in-game copies the item text.</span>
          </div>
        </div>
      )}

      {parseError && (
        <div className="notice notice--error">
          <AlertTriangle size={16} />
          <div>
            <strong>Could not read that item</strong>
            <p>{parseError}</p>
          </div>
        </div>
      )}

      {mismatch && parsed && (
        <div className="notice notice--warn">
          <Info size={16} />
          <div>
            <p>
              This is a <strong>{GAMES[parsed.game].short}</strong> item. Switch the workspace to {GAMES[parsed.game].short} for
              its league and exchange rates.
            </p>
            <button type="button" className="btn btn--sm btn--outline" onClick={onSwitchGame}>
              Switch to {GAMES[parsed.game].short}
            </button>
          </div>
        </div>
      )}

      {tooltip ? (
        <div className="item-panel__tooltip">
          <ItemTooltip data={tooltip} />
        </div>
      ) : (
        !parseError && (
          <EmptyState
            icon={<ClipboardPaste size={26} />}
            title="Check an item in under a second"
            description={
              <>
                Hover an item in-game and press <kbd>Ctrl + C</kbd>, then hit <strong>Paste clipboard</strong>. You can also
                press <kbd>Ctrl + D</kbd> in the desktop overlay or paste text manually.
              </>
            }
          />
        )
      )}

      <div className="sample-row">
        <span className="sample-row__label">Try a sample</span>
        <div className="sample-row__buttons">
          {samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="chip-btn"
              title={sample.hint}
              onClick={() => onSample(sample.text)}
              disabled={busy}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {parsed && (
        <div className="item-panel__footer">
          <div className="item-panel__footer-actions">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={onAddToStash}
              disabled={!canAddToStash}
              title={canAddToStash ? 'Save this item and its estimated value to your Stash Tracker' : 'Wait for an estimate first'}
            >
              <Boxes size={14} /> {justAdded ? 'Added to stash' : 'Add to stash'}
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={onCopyForCraft}
              title="Copy advanced item text (Ctrl+Alt+C) and open Craft of Exile — paste it into Import an item"
            >
              <Copy size={14} /> Craft of Exile
            </button>
          </div>
          <div className="item-panel__links">
            {buildLookupLinks(parsed).map((link) => (
              <a
                key={link.id}
                className="text-link"
                href={link.url}
                target="_blank"
                rel="noreferrer noopener"
                title={link.detail}
              >
                {link.kind === 'wiki'
                  ? parsed.game === 'poe2'
                    ? 'PoE2 Wiki'
                    : 'PoE Wiki'
                  : link.shortLabel}{' '}
                <ExternalLink size={11} />
              </a>
            ))}
          </div>
        </div>
      )}

      {parsed?.warning && !parseError && (
        <div className="item-panel__warning">
          <Info size={13} /> {parsed.warning}
        </div>
      )}
    </div>
  );
}
