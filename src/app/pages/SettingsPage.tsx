import { useState } from 'preact/hooks';
import { Switch } from '../components/controls';
import { IconCopy, IconMonitor, IconMoon, IconSun } from '../components/icons';
import { $courses, $gradebook, $settings, client, toast, updateSettings, type Settings } from '../state';
import { clearCache, markAllSeen, openClassic } from '../sync';

const ICON = { width: '14px', height: '14px', verticalAlign: '-2px' };

/**
 * A support report with no names, grades or scores: just the shape of what
 * StudentVUE returned and the request log, so a problem can be fixed without
 * anyone seeing a student's data.
 */
function diagnosticsReport(): string {
  const gradebook = $gradebook.value;
  return [
    `Prism ${__VERSION__} · ${navigator.userAgent}`,
    `Portal path: ${new URL(client.base).pathname} (${client.portal})`,
    `Periods: ${gradebook?.periods.length ?? 0} · selected ${gradebook?.periodIndex ?? '-'}`,
    ...$courses.value.map(
      (c, i) =>
        `Class ${i + 1}: loaded=${c.loaded} err=${c.error ? 'yes' : 'no'} weighted=${c.weighted} cats=${c.categories.length} serverTotals=${c.serverTotals} asg=${c.assignments.length} statuses=${[...new Set(c.assignments.map((a) => a.status))].join('/')} mark=${c.mark ? 'yes' : 'no'} pct=${c.pct !== undefined ? 'yes' : 'no'} scale=${c.scale?.length ?? 0} rounding=${c.rounding}`,
    ),
    '--- requests ---',
    ...client.diagnostics(),
  ].join('\n');
}

export function SettingsPage() {
  const settings = $settings.value;
  const [showReport, setShowReport] = useState(false);
  const choice = <K extends keyof Settings>(key: K, value: Settings[K]) => ({
    'aria-pressed': settings[key] === value,
    onClick: () => updateSettings({ [key]: value } as Partial<Settings>),
  });

  return (
    <div class="page">
      <header class="course-head">
        <div>
          <div class="eyebrow">Prism</div>
          <h1>Settings</h1>
        </div>
      </header>
      <div class="settings">
        <section class="card panel">
          <div class="panel-head">
            <h2 class="panel-title">Appearance</h2>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Theme</div>
            </div>
            <div class="seg" role="group" aria-label="Theme">
              <button {...choice('theme', 'dark')}>
                <IconMoon style={ICON} /> Dark
              </button>
              <button {...choice('theme', 'light')}>
                <IconSun style={ICON} /> Light
              </button>
              <button {...choice('theme', 'system')}>
                <IconMonitor style={ICON} /> System
              </button>
            </div>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Decimal places</div>
              <div class="setting-desc">How precisely percentages are shown</div>
            </div>
            <div class="seg" role="group" aria-label="Decimal places">
              {[1, 2, 3].map((decimals) => (
                <button key={decimals} {...choice('decimals', decimals)}>
                  {(94.3713).toFixed(decimals)}
                </button>
              ))}
            </div>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Reduce motion</div>
              <div class="setting-desc">Turn off animations</div>
            </div>
            <Switch checked={settings.reduceMotion} onChange={(reduceMotion) => updateSettings({ reduceMotion })} label="Reduce motion" />
          </div>
        </section>

        <section class="card panel">
          <div class="panel-head">
            <h2 class="panel-title">Grades</h2>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Letter grade scale</div>
              <div class="setting-desc">Auto uses your district’s cutoffs from StudentVUE when it provides them.</div>
            </div>
            <div class="seg" role="group" aria-label="Letter grade scale">
              <button {...choice('scale', 'auto')}>Auto</button>
              <button {...choice('scale', 'standard')}>A–F</button>
              <button {...choice('scale', 'plusminus')}>+/−</button>
            </div>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Stealth mode</div>
              <div class="setting-desc">
                Blur every grade until you hover over it, for when people are around. Shortcut: period key (.)
              </div>
            </div>
            <Switch checked={settings.stealth} onChange={(stealth) => updateSettings({ stealth })} label="Stealth mode" />
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">New grade badges</div>
              <div class="setting-desc">Prism marks grades that appeared since your last visit.</div>
            </div>
            <button class="btn btn-sm" onClick={markAllSeen}>
              Mark all as seen
            </button>
          </div>
        </section>

        <section class="card panel">
          <div class="panel-head">
            <h2 class="panel-title">StudentVUE</h2>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Open Prism automatically</div>
              <div class="setting-desc">
                Replace the StudentVUE home and Grade Book pages with Prism. Turn this off to use Prism only when you
                click the button.
              </div>
            </div>
            <Switch
              checked={settings.takeover}
              onChange={(takeover) => updateSettings({ takeover })}
              label="Open Prism automatically"
            />
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Classic StudentVUE</div>
              <div class="setting-desc">For attendance, schedules, documents and anything else. A button brings you back.</div>
            </div>
            <button class="btn btn-sm" onClick={() => openClassic()}>
              Open classic
            </button>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Cached grades</div>
              <div class="setting-desc">
                Prism keeps your last grades on this computer so it opens instantly. They never leave your browser.
              </div>
            </div>
            <button class="btn btn-sm" onClick={clearCache}>
              Clear cache
            </button>
          </div>
        </section>

        <section class="card panel">
          <div class="panel-head">
            <h2 class="panel-title">Diagnostics</h2>
            <span class="panel-sub">If something looks wrong, send this report. It has no names, grades or scores.</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              class="btn btn-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(diagnosticsReport());
                  toast('Report copied');
                } catch {
                  setShowReport(true);
                  toast('Copy blocked. Select the text below instead.', 'warn');
                }
              }}
            >
              <IconCopy /> Copy report
            </button>
            <button class="btn btn-sm btn-ghost" onClick={() => setShowReport(!showReport)}>
              {showReport ? 'Hide' : 'Show'} report
            </button>
          </div>
          {showReport && (
            <pre class="log" style={{ marginTop: '12px' }}>
              {diagnosticsReport()}
            </pre>
          )}
        </section>

        <section class="card panel">
          <div class="panel-head">
            <h2 class="panel-title">About</h2>
          </div>
          <p class="dim" style={{ maxWidth: '64ch' }}>
            Prism {__VERSION__} runs entirely inside your browser. It reads the same pages StudentVUE already shows you,
            using the session you’re already signed into. It never sees your password, has no servers, and sends
            nothing anywhere. What-if changes stay on your screen and never touch StudentVUE.
          </p>
          <p class="muted" style={{ marginTop: '12px', fontSize: 'var(--fs-12)' }}>
            Prism is an independent project and is not affiliated with or endorsed by Edupoint. StudentVUE is a
            trademark of Edupoint Educational Systems.
          </p>
        </section>
      </div>
    </div>
  );
}
