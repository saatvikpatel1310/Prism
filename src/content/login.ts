import { PAGE_KEYS } from '../lib/storage';
import { markSvg } from './brand';

/**
 * Restyles the district's login page.
 *
 * The district's own form elements (username, password, submit) are *moved*
 * into Prism's layout, never copied or replaced: the form still posts to the
 * district exactly as before, the browser's saved passwords still match, and
 * Prism never reads what is typed. If anything looks unfamiliar it backs off
 * and leaves the original page alone.
 */

const BEAM_SVG = `<svg class="beam" viewBox="80 180 800 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><linearGradient id="pl-b" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>
<filter id="pl-blur"><feGaussianBlur stdDeviation="6"/></filter></defs>
<path d="M-40 470 L400 410" stroke="url(#pl-b)" stroke-width="2"/>
<g filter="url(#pl-blur)" opacity=".55">
<path d="M430 400 L900 180 L900 230 Z" fill="#ff6382"/><path d="M430 404 L900 230 L900 290 Z" fill="#ff9d5c"/>
<path d="M430 408 L900 290 L900 350 Z" fill="#f5c451"/><path d="M430 412 L900 350 L900 410 Z" fill="#3ddc97"/>
<path d="M430 416 L900 410 L900 470 Z" fill="#62aeff"/><path d="M430 420 L900 470 L900 540 Z" fill="#a496ff"/></g>
<path d="M415 300 L500 470 L330 470 Z" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.5"/></svg>`;

const textOf = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function isVisible(el: HTMLElement): boolean {
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
}

export function enhanceLogin(theme: 'dark' | 'light'): void {
  try {
    if (sessionStorage.getItem(PAGE_KEYS.loginClassic) === '1') return;
    const portal = /Parent/i.test(location.pathname) ? 'ParentVUE' : 'StudentVUE';
    sessionStorage.setItem(PAGE_KEYS.portal, portal);

    const user = document.querySelector<HTMLInputElement>(
      'input[name$="$username"], #ctl00_MainContent_username, input[name*="username" i]:not([type=hidden])',
    );
    const pass = document.querySelector<HTMLInputElement>('input[type="password"]');
    if (!user || !pass || !user.form || user.form !== pass.form) return;
    const form = user.form;
    const submit =
      form.querySelector<HTMLElement>('input[type="submit"][name$="Submit1"], #ctl00_MainContent_Submit1') ??
      form.querySelector<HTMLElement>('input[type="submit"][value*="log" i], button[type="submit"]') ??
      form.querySelector<HTMLElement>('input[type="submit"]');
    if (!submit) return;

    const error = [
      ...document.querySelectorAll(
        '#ctl00_MainContent_ERROR, .ERROR, .validation-summary-errors, .alert-danger, .login-error, [id$="_ERROR"]',
      ),
    ].find((el) => textOf(el));
    const district =
      textOf(document.querySelector('.navbar-brand, .district-name, [id*="DistrictName"], .login-header h1, header h1')) ||
      (document.title && !/^\s*(student|parent)vue\s*$/i.test(document.title) ? document.title.trim() : '') ||
      location.hostname;
    // The district's other links (forgot password, create account, language…), offered as buttons.
    const extras = [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], input[type="button"], input[type="submit"], button, input[type="image"]',
      ),
    ]
      .filter((el) => el !== submit && isVisible(el) && !el.closest('.prism-login-shell'))
      .filter((el) => {
        const href = el.getAttribute('href') ?? '';
        if (/^#?$/.test(href) && el.tagName === 'A' && !el.onclick && !el.getAttribute('onclick')) return false;
        return !!(textOf(el) || (el as HTMLInputElement).value || el.getAttribute('title') || el.querySelector('img'));
      })
      .slice(0, 8);

    const root = document.documentElement;
    root.classList.add('prism-login');
    root.dataset.theme = theme;

    const shell = document.createElement('div');
    shell.className = 'prism-login-shell';
    shell.innerHTML = `
      <section class="prism-login-art" aria-hidden="true">${BEAM_SVG}
        <div class="prism-login-brand">${markSvg('prism-login-g', 'var(--bg)')}<span>Prism</span></div>
        <div class="prism-login-quote">
          <h2>Your grades, in <em>full color</em>.</h2>
          <p>Exact percentages, what-if scores, GPA, trends, and the score you need on the next test, all from your own StudentVUE account.</p>
        </div>
        <ul class="prism-login-feats"><li>Exact decimals</li><li>What-if mode</li><li>GPA calculator</li><li>Grade trends</li><li>Final exam calculator</li><li>New grade alerts</li></ul>
      </section>
      <section class="prism-login-panel">
        <div class="prism-login-card">
          <div class="district"></div>
          <h1>Sign in to ${portal}</h1>
          <div class="prism-error-slot"></div>
          <label class="prism-field"><span>Username</span><span class="slot-user"></span></label>
          <label class="prism-field"><span>Password</span><span class="slot-pass"></span></label>
          <div class="slot-submit"></div>
          <div class="prism-links"></div>
          <div class="prism-login-foot"><span>Your password goes straight to your district. Prism never sees it.</span><button type="button" class="prism-classic">Classic login</button></div>
        </div>
      </section>`;
    // District text only ever goes in through textContent.
    shell.querySelector('.district')!.textContent = district;
    const errorText = textOf(error);
    if (errorText) {
      const p = document.createElement('p');
      p.className = 'prism-error';
      p.setAttribute('role', 'alert');
      p.textContent = errorText;
      shell.querySelector('.prism-error-slot')!.appendChild(p);
    }

    // Inside the form, so the moved controls still submit it.
    form.appendChild(shell);
    shell.querySelector('.slot-user')!.replaceWith(user);
    shell.querySelector('.slot-pass')!.replaceWith(pass);
    shell.querySelector('.slot-submit')!.replaceWith(submit);
    submit.classList.add('prism-submit');
    user.setAttribute('autocomplete', user.getAttribute('autocomplete') || 'username');
    pass.setAttribute('autocomplete', pass.getAttribute('autocomplete') || 'current-password');
    if (!user.placeholder) user.placeholder = 'Student ID or username';
    for (const input of [user, pass]) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submit.click();
        }
      });
    }

    const links = shell.querySelector('.prism-links')!;
    for (const el of extras) {
      const label =
        textOf(el) ||
        (el as HTMLInputElement).value ||
        el.getAttribute('title') ||
        el.querySelector('img')?.getAttribute('alt') ||
        '';
      if (!label || label.length > 48) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'prism-link';
      button.textContent = label;
      button.addEventListener('click', () => el.click());
      links.appendChild(button);
    }

    shell.querySelector('.prism-classic')!.addEventListener('click', () => {
      sessionStorage.setItem(PAGE_KEYS.loginClassic, '1');
      location.reload();
    });
    (user.value ? pass : user).focus();
  } catch (err) {
    console.warn('[Prism] login enhancement skipped', err);
    document.documentElement.classList.remove('prism-login');
    if (document.querySelector('.prism-login-shell')) {
      sessionStorage.setItem(PAGE_KEYS.loginClassic, '1');
      location.reload();
    }
  }
}
