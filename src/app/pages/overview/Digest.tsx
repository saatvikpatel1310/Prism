import { fixed, letterColor, shortDate } from '../../../lib/format';
import { currentPct } from '../../../lib/grades';
import type { Course } from '../../../lib/types';
import { Delta } from '../../components/Delta';
import { IconCheck } from '../../components/icons';
import { $settings, $snapshot, letterOf, navigate } from '../../state';
import { changeSinceVisit, isNew, markAllSeen } from '../../sync';

/** "Since your last visit": which classes moved and which grades are new. */
export function Digest({ list }: { list: Course[] }) {
  const snapshot = $snapshot.value;
  if (!snapshot) return null;
  const decimals = $settings.value.decimals;
  const changed = list
    .map((course) => ({ course, delta: changeSinceVisit(course), fresh: course.assignments.filter((a) => isNew(course.id, a)) }))
    .filter((c) => (c.delta !== undefined && c.delta !== 0) || c.fresh.length > 0)
    .sort((a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0));
  if (!changed.length) return null;
  const freshCount = changed.reduce((sum, c) => sum + c.fresh.length, 0);

  return (
    <section class="card digest" aria-labelledby="digest-h">
      <div class="digest-head">
        <div>
          <div class="eyebrow">Since your last visit · {shortDate(snapshot.at)}</div>
          <h2 id="digest-h">
            {freshCount > 0 ? `${freshCount} new ${freshCount === 1 ? 'grade' : 'grades'}` : 'Your grades moved'}
            {` across ${changed.length} ${changed.length === 1 ? 'class' : 'classes'}`}
          </h2>
        </div>
        <button class="btn btn-sm" onClick={markAllSeen}>
          <IconCheck /> Got it
        </button>
      </div>
      <div class="digest-list">
        {changed.map(({ course, delta, fresh }) => {
          const pct = currentPct(course);
          return (
            <button
              key={course.id}
              class="digest-item"
              style={{ '--gc': letterColor(letterOf(course), pct) }}
              onClick={() => navigate({ name: 'course', id: course.id })}
            >
              <span class="digest-name">{course.name}</span>
              <span class="digest-move stealth">
                {delta !== undefined && delta !== 0 && pct !== undefined ? (
                  <>
                    <span class="muted">{fixed(pct - delta, decimals)}</span>
                    <span class="muted">→</span>
                    <b>{fixed(pct, decimals)}%</b>
                    <Delta value={delta} decimals={decimals} />
                  </>
                ) : (
                  <b>{fixed(pct, decimals)}%</b>
                )}
              </span>
              {fresh.length > 0 && (
                <span class="digest-fresh">
                  {fresh
                    .slice(0, 2)
                    .map((a) => a.name)
                    .join(', ')}
                  {fresh.length > 2 ? ` +${fresh.length - 2} more` : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
