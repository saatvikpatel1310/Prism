import { useEffect, useRef, useState } from 'preact/hooks';
import { compact, parseScoreInput } from '../../../lib/format';

const show = (n: number | undefined) => (n === undefined ? '' : compact(n));

/**
 * A what-if score field. Accepts "45", "45/50" or "90%", commits on every
 * valid keystroke so the grade updates live, and flags anything it can't read.
 * While focused it keeps what the student typed; on blur it shows the value.
 */
export function ScoreInput({
  value,
  possible,
  label,
  onCommit,
}: {
  value: number | undefined;
  possible: number;
  label: string;
  onCommit: (earned: number | undefined, possible: number | undefined) => void;
}) {
  const [text, setText] = useState(show(value));
  const [invalid, setInvalid] = useState(false);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);

  return (
    <input
      class="input num"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid}
      placeholder="—"
      value={text}
      style={invalid ? { borderColor: 'var(--g-f)' } : undefined}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onBlur={() => {
        focused.current = false;
        setText(show(value));
        setInvalid(false);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onInput={(e) => {
        const typed = e.currentTarget.value;
        setText(typed);
        const parsed = parseScoreInput(typed, possible);
        setInvalid(parsed === null);
        if (parsed) onCommit(parsed.earned, parsed.possible);
      }}
    />
  );
}

/** A what-if "points possible" field. */
export function PossibleInput({
  value,
  label,
  onCommit,
}: {
  value: number;
  label: string;
  onCommit: (possible: number) => void;
}) {
  const [text, setText] = useState(compact(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(compact(value));
  }, [value]);

  return (
    <input
      class="input num"
      inputMode="decimal"
      aria-label={label}
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onBlur={() => {
        focused.current = false;
        setText(compact(value));
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onInput={(e) => {
        const typed = e.currentTarget.value;
        setText(typed);
        const n = parseFloat(typed);
        if (Number.isFinite(n) && n >= 0) onCommit(n);
      }}
    />
  );
}
