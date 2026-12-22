import { describe, expect, it } from 'vitest';
import { parseRoute, routeHash } from '../../src/app/route';
import { smoothPath } from '../../src/lib/chart';
import { fuzzyScore } from '../../src/lib/fuzzy';
import { loginUrl, portalBase, readStudent, sortByPeriod, studentKey } from '../../src/studentvue/portal';
import { course } from './helpers';

describe('routes', () => {
  it('round-trips every route through the hash', () => {
    for (const hash of ['#/', '#/focus', '#/gpa', '#/settings', '#/course/41%20001']) {
      expect(routeHash(parseRoute(hash))).toBe(hash);
    }
    expect(parseRoute('#/course/41%20001')).toEqual({ name: 'course', id: '41 001' });
    expect(parseRoute('#/nowhere')).toEqual({ name: 'overview' });
    expect(parseRoute('')).toEqual({ name: 'overview' });
  });
});

describe('fuzzyScore', () => {
  it('ranks prefix over substring over letters-in-order', () => {
    expect(fuzzyScore('ap', 'AP Biology')).toBe(3);
    expect(fuzzyScore('bio', 'AP Biology')).toBe(2);
    expect(fuzzyScore('apbo', 'AP Biology')).toBe(1);
    expect(fuzzyScore('xyz', 'AP Biology')).toBe(0);
    expect(fuzzyScore('', 'anything')).toBe(1);
  });

  it('only accepts letters-in-order when they sit close together', () => {
    expect(fuzzyScore('chem', 'Focus: what matters most Go to')).toBe(0);
    expect(fuzzyScore('chem', 'Switch to light theme Actions')).toBe(0);
    expect(fuzzyScore('chem', 'Honors Chemistry Classes')).toBe(2);
    expect(fuzzyScore('apwh', 'AP World History Classes')).toBe(1);
  });
});

describe('smoothPath', () => {
  it('draws straight lines for fewer than three points', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([[0, 0], [10, 5]])).toBe('M0.0,0.0 L10.0,5.0');
  });

  it('never overshoots a segment vertically', () => {
    const points = [[0, 10], [10, 0], [20, 10], [30, 9]] as const;
    const d = smoothPath(points);
    const curves = [...d.matchAll(/C([\d.]+),([\d.]+) ([\d.]+),([\d.]+) ([\d.]+),([\d.]+)/g)];
    expect(curves).toHaveLength(3);
    curves.forEach((c, i) => {
      const lo = Math.min(points[i]![1], points[i + 1]![1]);
      const hi = Math.max(points[i]![1], points[i + 1]![1]);
      for (const y of [Number(c[2]), Number(c[4])]) {
        expect(y).toBeGreaterThanOrEqual(lo);
        expect(y).toBeLessThanOrEqual(hi);
      }
    });
  });
});

describe('portal', () => {
  it('finds the portal root and its login page', () => {
    expect(portalBase('https://sis.example/svue/PXP2_Gradebook.aspx?AGU=0#/gpa')).toBe('https://sis.example/svue/');
    expect(loginUrl('https://sis.example/svue/', 'ParentVUE')).toBe(
      'https://sis.example/svue/PXP2_Login_Parent.aspx?regenerateSessionId=True',
    );
  });

  it('orders classes by period, unnumbered last', () => {
    const list = [course({ id: 'x' }), course({ id: '3', period: '3' }), course({ id: '1', period: '1' })];
    expect(sortByPeriod(list).map((c) => c.id)).toEqual(['1', '3', 'x']);
  });

  it('turns "Last, First" into a display name and first name', () => {
    expect(readStudent({ students: [{ name: 'Rivera, Alex J', grade: '10', schoolName: 'Northwood' }] })).toEqual({
      name: 'Alex J Rivera',
      firstName: 'Alex',
      school: 'Northwood',
      grade: '10',
      photo: undefined,
    });
    expect(readStudent({ students: [{ name: 'Sam Lee', grade: 0 }] })).toMatchObject({ firstName: 'Sam', grade: undefined });
  });

  it('derives a stable, opaque storage key per student', () => {
    const alex = { students: [{ studentGU: '6C1F0E2A-0001' }] };
    const jamie = { students: [{ studentGU: '6C1F0E2A-0002' }] };
    expect(studentKey(alex)).toBe(studentKey(alex));
    expect(studentKey(alex)).not.toBe(studentKey(jamie));
    expect(studentKey(alex)).not.toContain('6C1F');
    expect(studentKey({ personGU: 'parent-1' })).toMatch(/^[0-9a-z]+$/);
    expect(studentKey(undefined)).toBe('anon');
  });

  it('accepts a bare base64 photo but drops anything else that is not a URL', () => {
    const b64 = 'A'.repeat(240);
    expect(readStudent({ students: [{ photo: b64 }] }).photo).toBe(`data:image/png;base64,${b64}`);
    expect(readStudent({ students: [{ photo: 'javascript:alert(1)' }] }).photo).toBeUndefined();
  });
});
