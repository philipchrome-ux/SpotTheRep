const DEFAULT_APP_URL = 'https://nnsmhenyupwvntmppgbz.supabase.co';

const urlInput = document.getElementById('appUrl');
const saved = document.getElementById('saved');
const radioCards = Array.from(document.querySelectorAll('.radio-card'));

let mode = 'drawer';

function renderMode() {
  radioCards.forEach((c) => c.classList.toggle('active', c.dataset.mode === mode));
}

radioCards.forEach((card) => {
  card.addEventListener('click', () => {
    mode = card.dataset.mode;
    renderMode();
  });
});

chrome.storage.local.get(['appUrl', 'openMode'], ({ appUrl, openMode }) => {
  urlInput.value = appUrl || DEFAULT_APP_URL;
  mode = openMode === 'popup' ? 'popup' : 'drawer';
  renderMode();
});

document.getElementById('save').addEventListener('click', () => {
  const appUrl = (urlInput.value.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');
  chrome.storage.local.set({ appUrl, openMode: mode }, () => {
    saved.textContent = 'Settings saved.';
    setTimeout(() => (saved.textContent = ''), 2000);
  });
});
