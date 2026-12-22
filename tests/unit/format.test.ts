import { describe, expect, it } from 'vitest';
import {
  compact,
  fixed,
  initials,
  parseScoreInput,
  pctColor,
  relativeDay,
  relativeDayInline,
  signed,
  timeAgo,
  withArticle,
} from '../../src/lib/format';

describe('numbers', () => {
  it('formats fixed and compact numbers with a dash for no value', () => {
    expect(fixed(93.456, 1)).toBe('93.5');
    expect(fixed(undefined)).toBe('\u2014');
    expect(compact(18.5)).toBe('18.5');
    expect(compact(18)).toBe('18');
  });

  it('signs changes with a true minus sign and a ± for none', () => {
    expect(signed(0.4213)).toBe('+0.42');
    expect(signed(-1.1)).toBe('\u22121.10');
    expect(signed(0.001)).toBe('\u00b10.00');
  });

  it('maps percents to grade colours at the rounded cutoffs', () => {
    expect(pctColor(89.5)).toBe('var(--g-a)');
    expect(pctColor(89.49)).toBe('var(--g-b)');
    expect(pctColor(undefined)).toBe('var(--g-none)');
  });
});

describe('dates', () => {
  const now = new Date(2026, 9, 14, 15, 0).getTime();
  const day = (offset: number) => new Date(2026, 9, 14 + offset, 9, 0).getTime();

  it('describes days relative to today', () => {
    expect(relativeDay(day(0), now)).toBe('Today');
    expect(relativeDay(day(1), now)).toBe('Tomorrow');
    expect(relativeDay(day(-1), now)).toBe('Yesterday');
    expect(relativeDay(day(3), now)).toBe('In 3 days');
    expect(relativeDay(day(-3), now)).toBe('3 days ago');
    expect(relativeDay(day(10), now)).toBe('Oct 24');
    expect(relativeDayInline(day(1), now)).toBe('tomorrow');
    expect(relativeDayInline(day(10), now)).toBe('Oct 24');
  });

  it('says how long ago something happened', () => {
    expect(timeAgo(now - 10_000, now)).toBe('just now');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 hr ago');
    expect(timeAgo(now - 24 * 3_600_000, now)).toBe('1 day ago');
  });
});

describe('text', () => {
  it('reads what-if score input', () => {
    expect(parseScoreInput('45', 50)).toEqual({ earned: 45 });
    expect(parseScoreInput('45/60', 50)).toEqual({ earned: 45, possible: 60 });
    expect(parseScoreInput('90%', 50)).toEqual({ earned: 45 });
    expect(parseScoreInput(' ', 50)).toEqual({ earned: undefined });
    expect(parseScoreInput('A+', 50)).toBeNull();
  });

  it('builds initials and articles', () => {
    expect(initials('Alex J Rivera')).toBe('AJ');
    expect(withArticle('A')).toBe('an A');
    expect(withArticle('F')).toBe('an F');
    expect(withArticle('B+')).toBe('a B+');
  });
});
