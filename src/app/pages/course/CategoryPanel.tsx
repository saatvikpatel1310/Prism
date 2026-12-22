import { compact, cx, fixed, pctColor } from '../../../lib/format';
import { breakdown } from '../../../lib/grades';
import type { Course, WhatIf } from '../../../lib/types';
import { setCategoryWeight } from '../../whatif';

/** Each category's weight, score and share of the grade. Weights are editable in what-if mode. */
export function CategoryPanel({ course, whatIf, editing }: { course: Course; whatIf: WhatIf | undefined; editing: boolean }) {
  const rows = breakdown(course, whatIf).categories.filter((c) => c.possible > 0 || c.weight > 0);

  if (!rows.length) {
    return (
      <section class="card panel">
        <div class="panel-head">
          <h2 class="panel-title">Categories</h2>
        </div>
        <div class="empty">
          <b>No categories yet</b>
          <span>This class hasn’t graded anything into a category.</span>
        </div>
      </section>
    );
  }

  return (
    <section class="card panel" aria-labelledby="cats-h">
      <div class="panel-head">
        <h2 class="panel-title" id="cats-h">
          {course.weighted ? 'Category weights' : 'Point breakdown'}
        </h2>
        <span class="panel-sub">{course.weighted ? 'Each category’s share of your grade' : 'Every point counts the same'}</span>
      </div>
      <div class="cat-legend" aria-hidden="true">
        <span>Category</span>
        <span>{course.weighted ? 'Weight · Score' : 'Share · Score'}</span>
      </div>
      <div class="cats" style={{ marginTop: '6px' }}>
        {rows.map((cat) => {
          const override = whatIf?.weights?.[cat.name];
          return (
            <div
              key={cat.name}
              class={cx('cat-row', !cat.active && course.weighted && 'inactive')}
              style={{ '--gc': pctColor(cat.pct) }}
            >
              <div style={{ minWidth: 0 }}>
                <div class="cat-name">{cat.name}</div>
                <div class="cat-sub stealth">
                  {cat.possible > 0 ? `${compact(cat.earned)} / ${compact(cat.possible)} pts` : 'Nothing graded yet'}
                  {cat.share > 0 && ` · ${fixed(cat.contribution, 1)} pts of grade`}
                </div>
              </div>
              <div class="cat-weight">
                {editing && course.weighted ? (
                  <input
                    class="input num"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    aria-label={`${cat.name} weight`}
                    value={compact(override ?? cat.weight, 2)}
                    onInput={(e) => {
                      const weight = parseFloat(e.currentTarget.value);
                      setCategoryWeight(course.id, cat.name, Number.isFinite(weight) ? weight : undefined);
                    }}
                  />
                ) : course.weighted ? (
                  `${compact(cat.weight, 1)}%`
                ) : (
                  `${fixed(cat.share * 100, 0)}%`
                )}
              </div>
              <div class="meter" aria-hidden="true">
                <i style={{ width: `${Math.min(100, cat.pct ?? 0)}%` }} />
              </div>
              <div class="cat-pct stealth">{cat.pct === undefined ? '—' : `${fixed(cat.pct, 1)}%`}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
