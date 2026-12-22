import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

const RADIUS = 84;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The big progress ring on a class page. Fills from zero on mount. */
export function GradeRing({ pct, color, children }: { pct: number | undefined; color: string; children: ComponentChildren }) {
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFill(Math.max(0, Math.min(100, pct ?? 0))));
    return () => cancelAnimationFrame(frame);
  }, [pct]);
  return (
    <div class="ring" style={{ '--gc': color }}>
      <svg viewBox="0 0 196 196">
        <circle class="ring-track" cx="98" cy="98" r={RADIUS} fill="none" stroke-width="12" />
        <circle
          class="ring-fill"
          cx="98"
          cy="98"
          r={RADIUS}
          fill="none"
          stroke-width="12"
          stroke-linecap="round"
          stroke-dasharray={CIRCUMFERENCE}
          stroke-dashoffset={CIRCUMFERENCE * (1 - fill / 100)}
        />
      </svg>
      <div class="ring-center">{children}</div>
    </div>
  );
}
