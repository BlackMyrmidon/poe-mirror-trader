import { useEffect, useRef, useState } from 'react';
import {
  ClipboardCopy,
  Copy,
  Info,
  Keyboard,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import { copyText, sendToGame } from '../lib/clipboard';
import { STASH_SEARCH_PRESETS } from '../core/mapCheck';
import { cx, formatClock } from '../core/format';
import type { GameId, MacroItem, StashSearchEntry } from '../core/types';
import { defaultMacros } from '../core/whisper';
import { CraftCostPanel } from '../components/CraftCostPanel';
import { desktop } from '../lib/desktop';
import { usePersistentState } from '../lib/storage';
import { useApp } from '../state/AppContext';
import { useToast } from '../state/ToastContext';

const SUGGESTED_HOTKEYS = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'Ctrl+Shift+1', 'Ctrl+Shift+2'];

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function ToolboxView() {
  const app = useApp();
  const { game } = app;
  const { pushToast } = useToast();
  const bridge = desktop();

  // Macros
  const [macros, setMacros] = usePersistentState<MacroItem[]>('toolbox.macros', defaultMacros);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');
  const [newHotkey, setNewHotkey] = useState('');

  // Stash search customs
  const [customSearches, setCustomSearches] = usePersistentState<StashSearchEntry[]>('toolbox.stashSearch', []);
  const [searchLabel, setSearchLabel] = useState('');
  const [searchText, setSearchText] = useState('');

  // Notepad
  const [notepad, setNotepad] = usePersistentState<string>('toolbox.notepad', '');

  // Stopwatch
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAt = useRef<number>(0);
  const rafId = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    startedAt.current = performance.now() - elapsed;
    const tick = () => {
      setElapsed(performance.now() - startedAt.current);
      rafId.current = requestAnimationFrame(tick);
    };
    rafId.current = requestAnimationFrame(tick);
    return () => {
      if (rafId.current != null) cancelAnimationFrame(rafId.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Push macro hotkeys to the desktop shell so they work while the game is focused.
  useEffect(() => {
    if (!bridge) return;
    const payload = macros
      .filter((m) => m.hotkey && m.hotkey.trim())
      .map((m) => ({ id: m.id, hotkey: m.hotkey?.trim(), text: m.text }));
    void bridge.configure({ macros: payload }).catch(() => undefined);
  }, [macros, bridge]);

  function updateMacro(id: string, patch: Partial<MacroItem>) {
    setMacros((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }

  function addMacro() {
    const label = newLabel.trim();
    const text = newText.trim();
    if (!label || !text) {
      pushToast('Give the macro a name and chat text.', 'warning');
      return;
    }
    setMacros((prev) => [...prev, { id: uid('macro'), label, text, hotkey: newHotkey.trim(), send: true }]);
    setNewLabel('');
    setNewText('');
    setNewHotkey('');
    pushToast('Macro added.', 'success');
  }

  async function runMacro(macro: MacroItem) {
    const res = await sendToGame(macro.text);
    if (res === 'sent') pushToast(`Sent “${macro.text}” to game chat.`, 'success');
    else if (res === 'copied')
      pushToast(`Copied “${macro.text}” — the desktop app sends it straight to chat.`, 'info', 'Copied macro');
    else pushToast('Could not copy the macro.', 'error');
  }

  async function copyTextToClipboard(value: string, message: string) {
    const ok = await copyText(value);
    pushToast(ok ? message : 'Could not copy to clipboard.', ok ? 'success' : 'error');
  }

  function addCustomSearch() {
    const label = searchLabel.trim();
    const text = searchText.trim();
    if (!label || !text) {
      pushToast('Give the preset a name and search text.', 'warning');
      return;
    }
    setCustomSearches((prev) => [
      { id: uid('search'), label, text, group: 'My presets', game } as StashSearchEntry & { game: GameId },
      ...prev,
    ]);
    setSearchLabel('');
    setSearchText('');
    pushToast('Stash search saved.', 'success');
  }

  const presets = STASH_SEARCH_PRESETS[game];
  const groups = [...new Set(presets.map((p) => p.group))];
  const mySearches = customSearches.filter((s) => (s as StashSearchEntry & { game?: GameId }).game === game);

  function resetStopwatch() {
    setRunning(false);
    setElapsed(0);
    startedAt.current = 0;
  }

  return (
    <div className="toolbox-view">
      <div className="toolbox-grid">
        <div className="toolbox-col">
          <section className="panel macros-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">One press = one chat line</span>
                <h2>Chat macros</h2>
              </div>
              <span className="pill pill--soft">
                <Keyboard size={12} /> {bridge ? 'hotkeys active' : 'hotkeys in desktop app'}
              </span>
            </div>
            <p className="offers-intro">
              Click <strong>Send</strong> to run a macro. In the desktop app, macros with a hotkey fire while the game
              is focused. Use <code>@last</code> to target the latest whisper partner in chat.
            </p>

            <div className="macro-list">
              {macros.map((macro) => (
                <div className="macro-row" key={macro.id}>
                  <input
                    className="macro-row__label"
                    value={macro.label}
                    onChange={(e) => updateMacro(macro.id, { label: e.target.value })}
                    aria-label="Macro label"
                  />
                  <input
                    className="macro-row__text"
                    value={macro.text}
                    onChange={(e) => updateMacro(macro.id, { text: e.target.value })}
                    aria-label="Macro chat text"
                    spellCheck={false}
                  />
                  <input
                    className="macro-row__hotkey"
                    value={macro.hotkey ?? ''}
                    onChange={(e) => updateMacro(macro.id, { hotkey: e.target.value })}
                    placeholder="no hotkey"
                    aria-label="Macro hotkey"
                    list="macro-hotkeys"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void runMacro(macro)}
                    title={`Send “${macro.text}”`}
                  >
                    <Send size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void copyTextToClipboard(macro.text, `Copied “${macro.text}”.`)}
                    title="Copy chat text"
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setMacros((prev) => prev.filter((m) => m.id !== macro.id))}
                    title={`Delete ${macro.label}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <datalist id="macro-hotkeys">
              {SUGGESTED_HOTKEYS.map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>

            <div className="macro-add">
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Label (e.g. Hideout)"
                aria-label="New macro label"
              />
              <input
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder="Chat text (e.g. /hideout)"
                aria-label="New macro chat text"
                spellCheck={false}
              />
              <input
                value={newHotkey}
                onChange={(e) => setNewHotkey(e.target.value)}
                placeholder="Hotkey (optional)"
                aria-label="New macro hotkey"
                list="macro-hotkeys"
                spellCheck={false}
              />
              <button type="button" className="btn btn--outline btn--sm" onClick={addMacro}>
                <Plus size={14} /> Add macro
              </button>
            </div>
            <div className="panel-footnote">
              <Info size={12} /> Hotkey examples: F1–F10, Ctrl+Shift+1. Each press sends a single line. Do not chain
              commands into one hotkey — that is against the game’s third-party policy.
            </div>
          </section>

          <section className="panel stash-search-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">{game === 'poe1' ? 'Path of Exile' : 'Path of Exile 2'} · stash regex</span>
                <h2>Stash search presets</h2>
              </div>
              <span className="pill pill--soft">
                <ClipboardCopy size={12} /> click to copy
              </span>
            </div>
            <p className="offers-intro">
              Click a preset to copy the search string, then paste it into your stash or vendor search bar. Preset
              regexes work with PoE’s built-in regex search.
            </p>

            {groups.map((group) => (
              <div className="preset-group" key={group}>
                <div className="preset-group__label">{group}</div>
                <div className="preset-grid">
                  {presets
                    .filter((p) => p.group === group)
                    .map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        className="preset-btn"
                        onClick={() => void copyTextToClipboard(preset.text, `Copied “${preset.label}” search.`)}
                        title={preset.text}
                      >
                        <span className="preset-btn__label">{preset.label}</span>
                        <code>{preset.text}</code>
                      </button>
                    ))}
                </div>
              </div>
            ))}

            {mySearches.length > 0 && (
              <div className="preset-group">
                <div className="preset-group__label">My presets</div>
                <div className="preset-grid">
                  {mySearches.map((preset) => (
                    <div className="preset-btn preset-btn--custom" key={preset.id}>
                      <button
                        type="button"
                        className="preset-btn__main"
                        onClick={() => void copyTextToClipboard(preset.text, `Copied “${preset.label}” search.`)}
                        title={preset.text}
                      >
                        <span className="preset-btn__label">{preset.label}</span>
                        <code>{preset.text}</code>
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        onClick={() => setCustomSearches((prev) => prev.filter((s) => s.id !== preset.id))}
                        title={`Delete ${preset.label}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="stash-search-add">
              <input
                value={searchLabel}
                onChange={(e) => setSearchLabel(e.target.value)}
                placeholder="Preset name (e.g. My dump rares)"
                aria-label="New stash search label"
              />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder='Search text or regex, e.g. "fractured|six-link"'
                aria-label="New stash search text"
                spellCheck={false}
              />
              <button type="button" className="btn btn--outline btn--sm" onClick={addCustomSearch}>
                <Plus size={14} /> Save preset
              </button>
            </div>
          </section>
        </div>

        <div className="toolbox-col">
          <section className="panel stopwatch-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Session timer</span>
                <h2>Stopwatch</h2>
              </div>
              <Timer size={18} className="muted" />
            </div>
            <div className="stopwatch-display" aria-live="off">
              {formatClock(elapsed)}
            </div>
            <div className="stopwatch-actions">
              <button
                type="button"
                className={cx('btn', running ? 'btn--outline' : 'btn--gold')}
                onClick={() => setRunning((v) => !v)}
              >
                {running ? <Pause size={15} /> : <Play size={15} />}
                {running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setElapsed(0)}
                disabled={running || elapsed === 0}
                title="Reset timer (pause first)"
              >
                <Square size={14} /> Stop
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={resetStopwatch}
                disabled={elapsed === 0 && !running}
              >
                <RotateCcw size={14} /> Reset
              </button>
            </div>
            <p className="panel-footnote panel-footnote--center">Time a map, a boss attempt or a crafting session.</p>
          </section>

          <CraftCostPanel />

          <section className="panel notepad-panel">
            <div className="panel__head panel__head--tight">
              <div>
                <span className="eyebrow">Saved locally</span>
                <h2>Notepad</h2>
              </div>
              <div className="notepad-tools">
                <button
                  type="button"
                  className="icon-btn icon-btn--sm"
                  onClick={() => void copyTextToClipboard(notepad, 'Notepad copied.')}
                  disabled={!notepad}
                  title="Copy notepad"
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--sm"
                  onClick={() => setNotepad('')}
                  disabled={!notepad}
                  title="Clear notepad"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <textarea
              className="notepad-area"
              value={notepad}
              onChange={(e) => setNotepad(e.target.value)}
              placeholder="Crafting plans, trade notes, price checks you want to revisit…"
              rows={14}
              spellCheck={false}
            />
            <div className="notepad-foot">
              <NotebookPen size={12} /> {notepad.length.toLocaleString()} characters · saved in this browser/desktop app
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
