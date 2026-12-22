import { fixed, letterColor } from '../../../lib/format';
import { currentPct } from '../../../lib/grades';
import type { Course } from '../../../lib/types';
import { $settings, letterOf, navigate } from '../../state';

/** Every class as one bar of the spectrum, height by grade, coloured by letter. */
export function Spectrum({ list }: { list: Course[] }) {
  const bars = list.map((course) => ({ course, pct: currentPct(course) }));
  return (
    <div class="spectrum" aria-label="Every class, by grade">
      <div class="spectrum-bar">
        {bars.map(({ course, pct }, i) => {
          // 50% and below share the floor so a low grade is still a visible bar.
          const height = pct === undefined ? 12 : Math.max(14, Math.min(100, ((pct - 50) / 50) * 100));
          return (
            <button
              key={course.id}
              class="spectrum-seg"
              style={{ height: `${height}%`, '--gc': letterColor(letterOf(course), pct), animationDelay: `${i * 50}ms` }}
              onClick={() => navigate({ name: 'course', id: course.id })}
              title={`${course.name}: ${pct === undefined ? 'no grade' : `${fixed(pct, $settings.value.decimals)}%`}`}
              aria-label={`${course.name}, ${pct === undefined ? 'no grade' : `${fixed(pct, 1)} percent`}`}
            />
          );
        })}
      </div>
      <div class="spectrum-labels" aria-hidden="true">
        {bars.map(({ course }) => (
          <span key={course.id}>{course.period ? `P${course.period}` : course.name.split(' ')[0]}</span>
        ))}
      </div>
    </div>
  );
}
