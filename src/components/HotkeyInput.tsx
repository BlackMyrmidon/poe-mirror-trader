import { useRef, useState, type KeyboardEvent } from 'react';
import { hotkeyFromKeyboardEvent } from '../core/hotkeys';
import { cx } from '../core/format';

/**
 * Read-only shortcut recorder: click (or tab into) the field, then press the
 * key combination you want. Esc cancels recording without changing the value
 * and Tab keeps normal keyboard navigation.
 */
export function HotkeyInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
}) {
  const [recording, setRecording] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!recording) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setRecording(false);
      inputRef.current?.blur();
      return;
    }
    if (event.key === 'Tab') return;
    const combo = hotkeyFromKeyboardEvent(event);
    if (!combo) {
      // Swallow bare modifier presses so they do not trigger page behaviour.
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) event.preventDefault();
      return;
    }
    event.preventDefault();
    onChange(combo);
    setRecording(false);
    inputRef.current?.blur();
  }

  return (
    <span className={cx('hotkey-recorder', recording && 'is-recording')}>
      <input
        ref={inputRef}
        className="hotkey-recorder__input"
        value={value}
        placeholder={placeholder}
        readOnly
        spellCheck={false}
        aria-label={ariaLabel}
        onFocus={() => setRecording(true)}
        onBlur={() => setRecording(false)}
        onKeyDown={onKeyDown}
      />
      <span className="hotkey-recorder__state" aria-live="polite">
        {recording ? 'Press keys · Esc cancels' : 'Click to record'}
      </span>
    </span>
  );
}
