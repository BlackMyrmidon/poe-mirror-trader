import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock3, MonitorUp, Pause, Play, RefreshCw, RotateCcw, Send, Wrench } from 'lucide-react';
import { convertCurrency, cx, formatAmount, formatClock, normalizeCurrencyId, shortCurrency } from '../../core/format';
import { defaultMacros } from '../../core/whisper';
import { sendToGame } from '../../lib/clipboard';
import { readStored } from '../../lib/storage';
import { useApp } from '../../state/AppContext';
import { useToast } from '../../state/ToastContext';

/** Quick Convert opens on 1 Div → Chaos for both games. */
const DEFAULT_CONVERT = { from: 'divine', to: 'chaos' };

interface OverlayToolsProps {
  onOpenApp: () => void;
  stopwatchElapsed: number;
  stopwatchRunning: boolean;
  onToggleStopwatch: () => void;
  onResetStopwatch: () => void;
}

export function OverlayTools({
  onOpenApp,
  stopwatchElapsed: elapsed,
  stopwatchRunning: running,
  onToggleStopwatch,
  onResetStopwatch,
}: OverlayToolsProps) {
  const app = useApp();
  const { pushToast } = useToast();
  const { overview, game } = app;
  const [from, setFrom] = useState(DEFAULT_CONVERT.from);
  const [to, setTo] = useState(DEFAULT_CONVERT.to);
  const [amountText, setAmountText] = useState('1');
  const [macroTick, setMacroTick] = useState(0);

  useEffect(() => {
    setFrom(DEFAULT_CONVERT.from);
    setTo(DEFAULT_CONVERT.to);
  }, [game]);

  // Refresh macros when the Tools tab mounts.
  useEffect(() => {
    setMacroTick((v) => v + 1);
  }, []);

  const items = useMemo(() => {
    const list = overview ? overview.items.filter((i) => i.primaryValue > 0) : [];
    // Quick Convert lists Chaos first, Divine second, Mirror third, then every
    // other currency alphabetically.
    const priority = (id: string) => {
      const normalized = normalizeCurrencyId(id);
      return normalized === 'chaos' ? 0 : normalized === 'divine' ? 1 : normalized === 'mirror' ? 2 : 3;
    };
    return list.slice().sort((a, b) => {
      const rank = priority(a.id) - priority(b.id);
      if (rank !== 0) return rank;
      return (
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id, undefined, { sensitivity: 'base' })
      );
    });
  }, [overview]);
  const ids = new Set(items.map((i) => i.id));
  const activeFrom = ids.has(from) ? from : (items[0]?.id ?? '');
  const activeTo = ids.has(to) && to !== activeFrom ? to : (items.find((i) => i.id !== activeFrom)?.id ?? '');
  const amount = Number(amountText);
  const result =
    overview && activeFrom && activeTo && Number.isFinite(amount)
      ? convertCurrency(Math.max(0, amount), activeFrom, activeTo, overview)
      : null;
  const macros = useMemo(() => readStored('toolbox.macros', defaultMacros()).slice(0, 6), [macroTick]);

  return (
    <div className="hud-pane hud-tools">
      <div className="hud-tool-card">
        <div className="hud-tool-card__title">
          <ArrowLeftRight size={14} /> Quick convert
        </div>
        {overview ? (
          <>
            <div className="hud-convert">
              <input
                type="number"
                min={0}
                step="any"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                onFocus={(e) => e.target.select()}
                aria-label="Amount"
              />
              <select value={activeFrom} onChange={(e) => setFrom(e.target.value)} aria-label="From currency">
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
              <span className="hud-convert__to">TO</span>
              <select value={activeTo} onChange={(e) => setTo(e.target.value)} aria-label="To currency">
                {items
                  .filter((i) => i.id !== activeFrom)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="hud-convert__result">
              {result != null ? `${formatAmount(result)} ${shortCurrency(activeTo)}` : '—'}
              {overview && (
                <span className="muted">
                  1 {shortCurrency(activeFrom)} ={' '}
                  {formatAmount(convertCurrency(1, activeFrom, activeTo, overview) ?? 0)} {shortCurrency(activeTo)}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="hud-muted">Loading exchange rates…</div>
        )}
      </div>

      <div className="hud-tool-card">
        <div className="hud-tool-card__title">
          <Clock3 size={14} /> Stopwatch
          <span className="hud-stopwatch">{formatClock(elapsed)}</span>
        </div>
        <div className="hud-stopwatch-actions">
          <button
            type="button"
            className={cx('btn', 'btn--sm', running ? 'btn--outline' : 'btn--gold')}
            onClick={onToggleStopwatch}
          >
            {running ? <Pause size={13} /> : <Play size={13} />}
            {running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onResetStopwatch}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      <div className="hud-tool-card">
        <div className="hud-tool-card__title">
          <Wrench size={14} /> Quick macros
        </div>
        <div className="hud-macro-grid">
          {macros.map((macro) => (
            <button
              key={macro.id}
              type="button"
              className="hud-macro"
              title={macro.hotkey ? `${macro.text} · hotkey ${macro.hotkey}` : macro.text}
              onClick={() =>
                void sendToGame(macro.text).then((res) =>
                  pushToast(
                    res === 'sent'
                      ? `Sent ${macro.text}`
                      : res === 'copied'
                        ? `Copied ${macro.text}`
                        : 'Could not copy macro',
                    res === 'failed' ? 'error' : 'success',
                  ),
                )
              }
            >
              <Send size={12} /> {macro.label}
            </button>
          ))}
        </div>
        <div className="hud-footnote">
          <RefreshCw size={11} /> Manage macros, stash regexes and notes in the Toolbox.
        </div>
      </div>

      <button type="button" className="btn btn--outline btn--block" onClick={onOpenApp}>
        <MonitorUp size={14} /> Open the full app
      </button>
    </div>
  );
}
