/**
 * Toolbar popup: shows whether this tab is StudentVUE, opens Prism, and
 * toggles automatic takeover.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const isPortal = (url: string | undefined): url is string => !!url && /^https?:/.test(url) && /PXP2|Home_PXP2/i.test(url);

interface StoredSettings {
  takeover?: boolean;
  [key: string]: unknown;
}

async function main(): Promise<void> {
  $('ver').textContent = `v${chrome.runtime.getManifest().version}`;
  const stored = await chrome.storage.local.get(['prism:settings', 'prism:lastPortal']);
  const settings = stored['prism:settings'] as StoredSettings | undefined;
  const lastPortal = stored['prism:lastPortal'] as { url?: string } | undefined;

  const auto = $<HTMLInputElement>('auto');
  auto.checked = settings?.takeover !== false;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const go = $<HTMLButtonElement>('go');
  const title = $('status-title');
  const text = $('status-text');

  if (isPortal(tab?.url)) {
    $('status').classList.add('on');
    const onLogin = /Login/i.test(tab.url!);
    title.textContent = onLogin ? 'StudentVUE login page' : 'Prism is active here';
    text.textContent = onLogin ? 'Sign in and Prism opens automatically.' : 'This tab is a StudentVUE page.';
    if (!onLogin) {
      go.hidden = false;
      go.onclick = async () => {
        const target = new URL(tab.url!);
        target.pathname = target.pathname.replace(/[^/]*$/, 'PXP2_Gradebook.aspx');
        target.search = '?AGU=0&prism=1';
        target.hash = '';
        await chrome.tabs.sendMessage(tab.id!, { type: 'prism:open' }).catch(() => {});
        if (tab.url!.split('#')[0] === target.href) await chrome.tabs.reload(tab.id!);
        else await chrome.tabs.update(tab.id!, { url: target.href });
        window.close();
      };
    }
  } else if (lastPortal?.url) {
    title.textContent = 'Not on StudentVUE';
    text.textContent = new URL(lastPortal.url).hostname;
    go.hidden = false;
    go.textContent = 'Open my StudentVUE';
    go.onclick = () => {
      void chrome.tabs.create({ url: lastPortal.url });
      window.close();
    };
  } else {
    title.textContent = 'Go to your StudentVUE';
    text.textContent = 'Sign in to your district’s StudentVUE site in this browser. Prism turns on by itself.';
  }

  auto.onchange = async () => {
    const current = ((await chrome.storage.local.get('prism:settings'))['prism:settings'] as StoredSettings) ?? {};
    await chrome.storage.local.set({ 'prism:settings': { ...current, takeover: auto.checked } });
    if (isPortal(tab?.url)) {
      chrome.tabs.sendMessage(tab.id!, { type: 'prism:takeover', value: auto.checked }).catch(() => {});
    }
  };
}

void main();
