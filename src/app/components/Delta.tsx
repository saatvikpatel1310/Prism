import { cx, signed } from '../../lib/format';
import { IconArrowDown, IconArrowUp } from './icons';

/** A grade change with an arrow: ↗ 0.42, ↘ 1.10, ±0.00. */
export function Delta({
  value,
  decimals = 2,
  suffix = '',
  title,
}: {
  value: number | undefined;
  decimals?: number;
  suffix?: string;
  title?: string;
}) {
  if (value === undefined) return null;
  const direction = Math.abs(value) < 0.5 * Math.pow(10, -decimals) ? 'flat' : value > 0 ? 'up' : 'down';
  return (
    <span class={cx('delta', direction)} title={title}>
      {direction === 'up' && <IconArrowUp />}
      {direction === 'down' && <IconArrowDown />}
      {signed(value, decimals).replace(/^[+−±]/, direction === 'flat' ? '±' : '')}
      {suffix}
    </span>
  );
}
