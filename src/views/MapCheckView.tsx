import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Info,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { EmptyState } from '../components/Feedback';
import { GAMES } from '../core/constants';
import { copyText, readClipboardText } from '../lib/clipboard';
import { cx } from '../core/format';
import {
  analyzeMap,
  MAP_RULES,
  type CustomMapRule,
  type MapAnalysis,
  type MapModResult,
  type MapProfile,
} from '../core/mapCheck';
import { SAMPLE_MAPS } from '../core/sampleItems';
import { usePersistentState } from '../lib/storage';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

const PROFILES: Array<{ id: MapProfile; label: string; hint: string }> = [
  { id: 'xp', label: 'XP / Leveling', hint: 'Danger mods + density and experience rewards' },
  { id: 'currency', label: 'Currency', hint: 'Danger mods + quantity, rarity, pack size and league rewards' },
  { id: 'safe', label: 'Safe run', hint: 'Only highlight dangerous modifiers' },
];

const VERDICT: Record<MapAnalysis['verdict'], { label: string; sub: string }> = {
  danger: {
    label: 'Risky — reroll or build around it',
    sub: 'At least one deadly modifier or a heavy stack of dangerous ones.',
  },
  caution: { label: 'Playable with care', sub: 'Some dangerous modifiers are present. Check them against your build.' },
  safe: { label: 'Looks safe to run', sub: 'No dangerous modifiers matched the current profile.' },
};

function severityClass(severity?: number, kind?: string): string {
  if (kind && kind !== 'danger') return 'reward';
  if (severity === 3) return 'sev3';
  if (severity === 2) return 'sev2';
  if (severity === 1) return 'sev1';
  return 'none';
}

export function MapCheckView() {
  const app = useApp();
  const { game } = app;
  const { pushToast } = useToast();
  const [text, setText] = useState('');
  const [draft, setDraft] = useState('');
  const [profile, setProfile] = usePersistentState<MapProfile>('map.profile', 'xp');
  const [customRules, setCustomRules] = usePersistentState<Record<string, CustomMapRule[]>>('map.customRules', {
    poe1: [],
    poe2: [],
  });
  const [analysis, setAnalysis] = useState<MapAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [newPattern, setNewPattern] = useState('');
  const [newSeverity, setNewSeverity] = useState<'1' | '2' | '3'>('2');
  const [showRules, setShowRules] = useState(false);

  const rulesForGame = customRules[game] ?? [];
  const prevGame = useRefGame(game);
  function useRefGame(value: typeof game) {
    const [ref] = useState(() => ({ current: value }));
    return ref;
  }

  const runAnalysis = (raw: string, profileArg: MapProfile = profile, rulesArg: CustomMapRule[] = rulesForGame) => {
    setError(null);
    if (!raw.trim()) {
      setAnalysis(null);
      setError('Paste a map or waystone first.');
      return;
    }
    try {
      const result = analyzeMap(raw, profileArg, { customRules: rulesArg, game });
      setText(raw);
      setDraft(raw);
      setAnalysis(result);
    } catch (err) {
      setAnalysis(null);
      setError(err instanceof Error ? err.message : 'Could not read that map or waystone.');
    }
  };

  // Initialize and reset when switching games.
  useEffect(() => {
    if (prevGame.current === game) return;
    prevGame.current = game;
    const sample = SAMPLE_MAPS[game][0];
    setText(sample.text);
    setDraft(sample.text);
    setAnalysis(null);
    setError(null);
    try {
      setAnalysis(analyzeMap(sample.text, profile, { customRules: customRules[game] ?? [], game }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the sample.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  useEffect(() => {
    if (analysis) return;
    const sample = SAMPLE_MAPS[game][0];
    setText(sample.text);
    setDraft(sample.text);
    try {
      setAnalysis(analyzeMap(sample.text, profile, { customRules: customRules[game] ?? [], game }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the sample.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectProfile(next: MapProfile) {
    setProfile(next);
    if (text.trim()) runAnalysis(text, next, rulesForGame);
  }

  function chooseSample(sampleText: string) {
    runAnalysis(sampleText);
  }

  async function pasteClipboard() {
    const clip = await readClipboardText();
    if (!clip.trim()) {
      pushToast('Clipboard is empty. Copy a map or waystone in-game first.', 'warning');
      return;
    }
    runAnalysis(clip);
  }

  async function copyRegex(value: string, label = 'Stash regex copied.') {
    const ok = await copyText(value);
    pushToast(ok ? label : 'Could not copy.', ok ? 'success' : 'error');
  }

  function addCustomRule() {
    const label = newLabel.trim();
    const pattern = newPattern.trim();
    if (!label || !pattern) {
      pushToast('Give the rule a name and a regex pattern.', 'warning');
      return;
    }
    try {
      new RegExp(pattern, 'i');
    } catch (err) {
      pushToast(`Invalid regex: ${(err as Error).message}`, 'error');
      return;
    }
    const rule: CustomMapRule = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      pattern,
      severity: Number(newSeverity) as 1 | 2 | 3,
      stash: label,
    };
    const nextRules = [...rulesForGame, rule];
    setCustomRules({ ...customRules, [game]: nextRules });
    setNewLabel('');
    setNewPattern('');
    pushToast(`Custom rule “${label}” added.`, 'success');
    if (text.trim()) runAnalysis(text, profile, nextRules);
  }

  function deleteCustomRule(id: string) {
    const nextRules = rulesForGame.filter((r) => r.id !== id);
    setCustomRules({ ...customRules, [game]: nextRules });
    if (text.trim()) runAnalysis(text, profile, nextRules);
  }

  const sortedResults = useMemo(() => {
    if (!analysis) return [];
    const list = [...analysis.results];
    list.sort((a, b) => {
      const am = a.matched ? 1 : 0;
      const bm = b.matched ? 1 : 0;
      if (am !== bm) return bm - am;
      const aDanger = a.kind === 'danger' ? 1 : 0;
      const bDanger = b.kind === 'danger' ? 1 : 0;
      if (aDanger !== bDanger) return bDanger - aDanger;
      return (b.severity ?? 0) - (a.severity ?? 0);
    });
    return list;
  }, [analysis]);

  const builtinForGame = MAP_RULES.filter((r) => r.id.startsWith(game));

  return (
    <div className="map-view">
      <div className="map-grid">
        <section className="panel map-input-panel">
          <div className="panel__head panel__head--tight">
            <div>
              <span className="eyebrow">Clipboard check</span>
              <h2>Paste a map or waystone</h2>
            </div>
            <button type="button" className="btn btn--gold btn--sm" onClick={() => void pasteClipboard()}>
              <ClipboardPaste size={14} /> Paste clipboard
            </button>
          </div>

          <div className="profile-tabs profile-tabs--map" role="tablist" aria-label="Map check profile">
            {PROFILES.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={profile === p.id}
                className={cx('profile-tab', profile === p.id && 'is-active')}
                onClick={() => selectProfile(p.id)}
                title={p.hint}
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            className="map-textarea"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            rows={13}
            placeholder="Copy a map or waystone with Ctrl+C in-game, then paste it here (or press Paste clipboard)."
          />
          <div className="map-input-panel__actions">
            <button type="button" className="btn btn--gold" onClick={() => runAnalysis(draft)} disabled={!draft.trim()}>
              <ShieldAlert size={15} /> Analyse modifiers
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                const sample = SAMPLE_MAPS[game][0];
                runAnalysis(sample.text);
              }}
            >
              <RotateCcw size={14} /> Load sample
            </button>
          </div>

          <div className="sample-row">
            <span className="sample-row__label">{GAMES[game].short} samples</span>
            <div className="sample-row__buttons">
              {SAMPLE_MAPS[game].map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className="chip-btn"
                  title={sample.hint}
                  onClick={() => chooseSample(sample.text)}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="notice notice--error">
              <AlertTriangle size={15} />
              <div>
                <p>{error}</p>
              </div>
            </div>
          )}

          <p className="panel-footnote">
            <Info size={12} /> Mods are matched locally with readable rules — nothing is uploaded. Use the generated
            regex in your stash search bar to highlight maps with the same dangers.
          </p>
        </section>

        <div className="map-main">
          {!analysis ? (
            <section className="panel map-analysis-panel">
              <EmptyState
                icon={<ShieldAlert size={28} />}
                title="No map analysed yet"
                description="Paste a map or waystone and press Analyse modifiers, or load the sample to see how danger tiers work."
              />
            </section>
          ) : (
            <>
              <section className={cx('panel map-analysis-panel', `verdict-${analysis.verdict}`)}>
                <div className="map-verdict">
                  <div className="map-verdict__icon">
                    {analysis.verdict === 'danger' ? (
                      <XCircle size={24} />
                    ) : analysis.verdict === 'caution' ? (
                      <AlertTriangle size={24} />
                    ) : (
                      <ShieldCheck size={24} />
                    )}
                  </div>
                  <div className="map-verdict__text">
                    <span className="eyebrow">
                      {GAMES[game].short} ·{' '}
                      {profile === 'xp' ? 'XP / Leveling' : profile === 'currency' ? 'Currency' : 'Safe run'} profile
                    </span>
                    <h2>{VERDICT[analysis.verdict].label}</h2>
                    <p>{VERDICT[analysis.verdict].sub}</p>
                  </div>
                  <div className="map-verdict__meta">
                    <div className="map-tier-badge">
                      <span>Tier</span>
                      <strong>{analysis.item.mapTier ?? '?'}</strong>
                    </div>
                    <div className="map-counts">
                      <span className="danger-count">
                        {analysis.results.filter((r) => r.matched && r.kind === 'danger').length} danger
                      </span>
                      <span className="reward-count">
                        {analysis.rewardCount} reward{analysis.rewardCount === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="map-item-line">
                  <strong>{analysis.item.name || analysis.item.baseType}</strong>
                  {analysis.item.name && <span>{analysis.item.baseType}</span>}
                  {analysis.item.itemLevel != null && <span>ilvl {analysis.item.itemLevel}</span>}
                  {analysis.item.isCorrupted && <span className="flag-corrupted">Corrupted</span>}
                </div>

                <div className="map-mods">
                  {sortedResults.map((result, idx) => (
                    <MapModRow key={`${result.text}-${idx}`} result={result} />
                  ))}
                </div>

                {(analysis.stashRegex || analysis.dangerScore > 0) && (
                  <div className="map-stash-regex">
                    <div className="map-stash-regex__head">
                      <div>
                        <span className="eyebrow">Stash search</span>
                        <strong>Highlight maps like this in your stash</strong>
                      </div>
                      <button
                        type="button"
                        className="btn btn--gold btn--sm"
                        onClick={() =>
                          void copyRegex(analysis.stashRegex, 'Stash regex copied — paste it into your stash search.')
                        }
                        disabled={!analysis.stashRegex}
                      >
                        <Copy size={14} /> Copy stash regex
                      </button>
                    </div>
                    <code className="map-stash-regex__code">
                      {analysis.stashRegex || 'No dangerous mods matched — nothing to search.'}
                    </code>
                  </div>
                )}
              </section>

              <div className="map-secondary-grid">
                <section className="panel map-custom-panel">
                  <div className="panel__head panel__head--tight">
                    <div>
                      <span className="eyebrow">Build-specific checks</span>
                      <h2>Custom rules</h2>
                    </div>
                    <span className="count-badge">{rulesForGame.length}</span>
                  </div>
                  {rulesForGame.length === 0 ? (
                    <p className="panel-note">
                      Add rules for modifiers that counter your build, for example <code>cannot leech</code> or{' '}
                      <code>reduced aura effect</code>. Rules are saved separately for PoE 1 and PoE 2.
                    </p>
                  ) : (
                    <div className="custom-rule-list">
                      {rulesForGame.map((rule) => (
                        <div className="custom-rule" key={rule.id}>
                          <span className={cx('sev-pill', `sev-pill--${rule.severity}`)}>T{rule.severity}</span>
                          <div className="custom-rule__body">
                            <strong>{rule.label}</strong>
                            <code>{rule.pattern}</code>
                          </div>
                          <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            onClick={() => deleteCustomRule(rule.id)}
                            title={`Delete ${rule.label}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="custom-rule-form">
                    <div className="form-grid form-grid--rule">
                      <label className="field">
                        <span>Name</span>
                        <input
                          value={newLabel}
                          onChange={(e) => setNewLabel(e.target.value)}
                          placeholder="e.g. Cannot leech"
                        />
                      </label>
                      <label className="field">
                        <span>Tier</span>
                        <select value={newSeverity} onChange={(e) => setNewSeverity(e.target.value as '1' | '2' | '3')}>
                          <option value="1">1 · annoying</option>
                          <option value="2">2 · dangerous</option>
                          <option value="3">3 · deadly</option>
                        </select>
                      </label>
                      <label className="field field--span2">
                        <span>Regex (case-insensitive, matched against each mod line)</span>
                        <input
                          value={newPattern}
                          onChange={(e) => setNewPattern(e.target.value)}
                          placeholder="cannot leech|reduced aura effect"
                        />
                      </label>
                    </div>
                    <button type="button" className="btn btn--outline btn--sm" onClick={addCustomRule}>
                      <Plus size={14} /> Add rule
                    </button>
                  </div>
                </section>

                <section className="panel map-rules-panel">
                  <div className="panel__head panel__head--tight">
                    <div>
                      <span className="eyebrow">Transparency</span>
                      <h2>Built-in rules for {GAMES[game].short}</h2>
                    </div>
                    <button type="button" className="text-btn" onClick={() => setShowRules((v) => !v)}>
                      {showRules ? 'Hide' : `Show ${builtinForGame.length + 11}`}
                    </button>
                  </div>
                  {showRules ? (
                    <div className="rule-reference">
                      {builtinForGame.map((rule) => (
                        <div className="rule-ref-row" key={rule.id}>
                          <span
                            className={cx(
                              'sev-pill',
                              `sev-pill--${rule.severity}`,
                              rule.kind !== 'danger' && 'sev-pill--reward',
                            )}
                          >
                            {rule.kind === 'danger' ? `T${rule.severity}` : '★'}
                          </span>
                          <div>
                            <strong>{rule.label}</strong>
                            <code>{rule.pattern}</code>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ul className="tip-list">
                      <li>
                        <span className="sev-pill sev-pill--3">T3</span> Deadly: reroll unless your build ignores it.
                      </li>
                      <li>
                        <span className="sev-pill sev-pill--2">T2</span> Dangerous: extra damage, speed, ailments or
                        crits.
                      </li>
                      <li>
                        <span className="sev-pill sev-pill--1">T1</span> Annoying: slows the run or pressures flask
                        uptime.
                      </li>
                      <li>
                        <span className="sev-pill sev-pill--reward">★</span> Reward: density, rarity or league mechanics
                        worth running for.
                      </li>
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MapModRow({ result }: { result: MapModResult }) {
  const cls = result.matched ? severityClass(result.severity, result.kind) : 'none';
  return (
    <div className={cx('map-mod-row', `map-mod-row--${cls}`, !result.matched && 'is-unmatched')}>
      <div className="map-mod-row__badge">
        {result.matched ? (
          result.kind === 'danger' ? (
            result.severity === 3 ? (
              <XCircle size={15} />
            ) : (
              <AlertTriangle size={15} />
            )
          ) : (
            <Sparkles size={15} />
          )
        ) : (
          <CheckCircle2 size={15} />
        )}
      </div>
      <div className="map-mod-row__body">
        <div className="map-mod-row__text">{result.text}</div>
        {result.matched ? (
          <div className="map-mod-row__meta">
            <span className={cx('sev-pill', `sev-pill--${result.kind === 'danger' ? result.severity : 'reward'}`)}>
              {result.kind === 'danger' ? `Tier ${result.severity}` : 'Reward'}
            </span>
            <span className="map-mod-row__label">{result.label}</span>
            {result.fromProperty && <span className="mini-badge">property</span>}
            {result.note && <span className="map-mod-row__note">{result.note}</span>}
          </div>
        ) : (
          <div className="map-mod-row__meta">
            <span className="mini-badge">no rule</span>
            <span className="map-mod-row__label">No danger or reward rule matched this line</span>
          </div>
        )}
      </div>
    </div>
  );
}
