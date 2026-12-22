import { useEffect, useRef, useState } from 'preact/hooks';
import { $settings } from '../state';

/** Last value shown per id, so a number re-mounting on another page doesn't replay its count-up. */
const lastShown = new Map<string, number>();

const prefersReducedMotion = () =>
  $settings.value.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that counts to its new value with an ease-out curve. */
export function AnimatedNumber({
  value,
  decimals = 2,
  duration = 900,
  id,
}: {
  value: number | undefined;
  decimals?: number;
  duration?: number;
  id?: string;
}) {
  const remembered = id !== undefined ? lastShown.get(id) : undefined;
  const [shown, setShown] = useState(remembered ?? value);
  const from = useRef(remembered);

  useEffect(() => {
    if (value === undefined || !Number.isFinite(value)) {
      setShown(value);
      return;
    }
    // First paint counts up from just below, so it reads as motion, not a jump.
    const start = from.current ?? value * 0.94;
    if (prefersReducedMotion() || Math.abs(start - value) < Math.pow(10, -decimals)) {
      setShown(value);
      from.current = value;
      if (id !== undefined) lastShown.set(id, value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setShown(start + (value - start) * eased);
      if (t < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    frame = requestAnimationFrame(step);
    if (id !== undefined) lastShown.set(id, value);
    return () => {
      cancelAnimationFrame(frame);
      from.current = value;
    };
  }, [value, decimals]);

  return <>{shown === undefined || !Number.isFinite(shown) ? '\u2014' : shown.toFixed(decimals)}</>;
}
