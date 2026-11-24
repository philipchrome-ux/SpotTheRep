// SpotTheRep MV3 service worker.
// Toolbar click toggles the report drawer on the current eBay item page.

chrome.action.onClicked.addListener((tab) => {
  if (tab && tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'FITCHECK_TOGGLE_DRAWER' }).catch(() => {});
  }
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
  // Seed default app URL on install/update unless the user already set one.
  const { appUrl } = await chrome.storage.local.get('appUrl');
  if (!appUrl) {
    await chrome.storage.local.set({
      appUrl: 'https://nnsmhenyupwvntmppgbz.supabase.co',
    });
  }
});
