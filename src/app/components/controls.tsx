/** A small numeric input that reports `null` when cleared. */
export function NumberField({
  value,
  label,
  onChange,
  step = '0.01',
}: {
  value: number | null | undefined;
  label: string;
  onChange: (value: number | null) => void;
  step?: string;
}) {
  return (
    <input
      class="input num"
      type="number"
      step={step}
      min="0"
      aria-label={label}
      style={{ width: '100%', maxWidth: '96px' }}
      value={value ?? ''}
      onInput={(e) => {
        const raw = e.currentTarget.value;
        const n = parseFloat(raw);
        onChange(raw.trim() === '' ? null : Number.isFinite(n) ? n : null);
      }}
    />
  );
}

/** An on/off switch backed by a real checkbox, so it works with keyboards and screen readers. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label class="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} aria-label={label} />
      <span class="track" />
    </label>
  );
}
