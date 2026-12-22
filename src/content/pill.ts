import { PAGE_KEYS } from '../lib/storage';
import { markSvg } from './brand';

/**
 * A floating "Open Prism" button on every other StudentVUE page (attendance,
 * schedule…), so classic StudentVUE is never a dead end.
 */
export function addPill(): void {
  // Not on pages that are really a login form.
  if (document.querySelector('.prism-pill, input[name$="$username"], input[name$="$password"]')) return;
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'prism-pill';
  pill.innerHTML = `${markSvg('prism-pill-g', '#15151b')}<span>Open Prism</span>`;
  pill.title = 'Open your grades in Prism';
  pill.addEventListener('click', () => {
    try {
      sessionStorage.removeItem(PAGE_KEYS.classic);
    } catch {
      /* storage disabled */
    }
    const target = new URL(location.pathname.replace(/[^/]*$/, '') + 'PXP2_Gradebook.aspx?AGU=0&prism=1', location.origin);
    if (target.pathname + target.search === location.pathname + location.search) location.reload();
    else location.href = target.href;
  });
  document.body.appendChild(pill);
}
