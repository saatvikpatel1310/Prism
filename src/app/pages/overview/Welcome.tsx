import { IconCheck, IconClose, IconSparkle, IconTarget, IconWand, type Icon } from '../../components/icons';
import { updateSettings } from '../../state';

const TIPS: [Icon, string, string][] = [
  [IconWand, 'Open a class, press W', 'What-if mode lets you try any score, add assignments, or drop one.'],
  [IconTarget, 'Check Focus (F)', 'Your missing work and upcoming assignments, ranked by how much they matter.'],
  [IconSparkle, 'Ask “What do I need?”', 'On every class: the exact score you need on the next test or the final.'],
  [IconCheck, 'Press . for stealth', 'Blurs every grade until you hover over it.'],
];

/** First-run tips, dismissed for good once closed. */
export function Welcome() {
  return (
    <section class="card welcome" aria-labelledby="welcome-h">
      <div class="welcome-head">
        <h2 id="welcome-h">Welcome to Prism</h2>
        <button class="icon-btn" aria-label="Dismiss welcome" onClick={() => updateSettings({ welcomed: true })}>
          <IconClose />
        </button>
      </div>
      <div class="welcome-tips">
        {TIPS.map(([TipIcon, title, text]) => (
          <div key={title} class="welcome-tip">
            <span class="insight-icon" style={{ '--gc': 'var(--accent)' }}>
              <TipIcon />
            </span>
            <div>
              <div class="insight-title">{title}</div>
              <div class="insight-text">{text}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
