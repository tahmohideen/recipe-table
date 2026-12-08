const key = document.getElementById('key');
const model = document.getElementById('model');
chrome.storage.local.get(['apiKey', 'model']).then((s) => { key.value = s.apiKey || ''; model.value = s.model || ''; });
document.getElementById('save').addEventListener('click', async () => {
  await chrome.storage.local.set({ apiKey: key.value.trim(), model: model.value.trim() });
  document.getElementById('saved').textContent = 'Saved';
  setTimeout(() => { document.getElementById('saved').textContent = ''; }, 1500);
});
