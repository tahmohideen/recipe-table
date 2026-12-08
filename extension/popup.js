const $ = (s) => document.querySelector(s);
const status = (msg, err) => { const s = $('#status'); s.textContent = msg; s.className = err ? 'err' : ''; };

let current = null; // { tab, recipe }

async function readRecipe() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let recipe = null;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] });
    recipe = res && res.result;
  } catch {
    throw new Error("Can't run on this page (browser and extension-store pages are off-limits).");
  }
  if (!recipe) throw new Error('No recipe found on this page.');
  return { tab, recipe };
}

const withTimeout = (promise, ms, what) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} took too long`)), ms)),
]);

async function savedEdit(tab, model) {
  try {
    const u = new URL(tab.url);
    const key = 'edit:' + u.origin + u.pathname;
    const saved = (await chrome.storage.local.get(key))[key];
    if (saved && saved.model && saved.model.title === model.title) return saved.model;
  } catch {}
  return null;
}

async function show(tab, model, pristine) {
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['render.js'] });
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (m, p) => window.__RTRender(m, { pristine: p }), args: [model, pristine] });
}

async function run() {
  status('Reading page…');
  $('#nano').style.display = 'none';
  try { current = await readRecipe(); } catch (e) { return status(e.message, true); }
  const { tab, recipe } = current;
  const { mode = 'builtin' } = await chrome.storage.local.get('mode');
  const summary = `${recipe.title}: ${recipe.ingredients.length} ingredients, ${recipe.steps.length} steps`;

  // 1. Always draw the built-in table immediately.
  const base = Tabulate.build(recipe);
  const edited = await savedEdit(tab, base);
  await show(tab, edited || base, base);
  status(`${summary} · ${edited ? 'your saved edits' : 'built-in'}.`);
  if (edited || mode === 'builtin') return;

  // 2. Optionally refine it, then redraw. If the popup closes first, the built-in table stays.
  if (mode === 'claude') {
    const { apiKey = '', model = '' } = await chrome.storage.local.get(['apiKey', 'model']);
    if (!apiKey) return status(`${summary} · built-in (no API key set in Settings).`);
    status(`${summary} · built-in. Refining with Claude…`);
    try {
      const m = await withTimeout(RTClaude.tabulate(recipe, apiKey, model), 45000, 'Claude');
      await show(tab, m, m);
      status(`${summary} · Claude.`);
    } catch (e) { status(`${summary} · built-in (Claude failed: ${e.message}).`, true); }
    return;
  }

  // Auto: on-device AI if this browser has it.
  let avail = 'unavailable';
  try { avail = await withTimeout(RTNano.availability(), 3000, 'Checking on-device AI'); } catch {}
  if (avail === 'downloadable' || avail === 'downloading') {
    $('#nano').style.display = 'block';
    if (avail === 'downloading') $('#nanoText').textContent = 'The on-device AI model is downloading. Re-run when it finishes for more accurate tables.';
    return;
  }
  if (avail !== 'available') return;

  status(`${summary} · built-in. Refining on-device…`);
  let session;
  try {
    session = await withTimeout(RTNano.createSession(), 15000, 'Starting on-device AI');
    const structure = await withTimeout(RTNano.structure(session, recipe, base.outline), 30000, 'On-device AI');
    const ai = structure && Tabulate.build(recipe, { structure });
    // Don't accept an AI tree that falls apart more than the built-in one.
    if (ai && ai.roots.length <= base.roots.length + 1) {
      await show(tab, ai, ai);
      status(`${summary} · on-device AI.`);
    } else {
      status(`${summary} · built-in (on-device AI answer looked off).`);
    }
  } catch (e) {
    status(`${summary} · built-in (${e.message}).`);
  } finally {
    if (session) try { session.destroy(); } catch {}
  }
}

$('#nanoBtn').addEventListener('click', async () => {
  // The first create() starts the model download and must come from a click.
  const btn = $('#nanoBtn');
  btn.disabled = true;
  try {
    const s = await RTNano.createSession((p) => { $('#nanoText').textContent = `Downloading on-device model… ${Math.round(p * 100)}%`; });
    s.destroy();
    $('#nano').style.display = 'none';
    run();
  } catch (e) {
    $('#nanoText').textContent = `Couldn't enable on-device AI: ${e.message}`;
    btn.disabled = false;
  }
});

(async () => {
  const { mode = 'builtin' } = await chrome.storage.local.get('mode');
  document.querySelector(`input[value="${mode}"]`).checked = true;
  document.querySelectorAll('input[name=mode]').forEach((r) =>
    r.addEventListener('change', async () => { await chrome.storage.local.set({ mode: r.value }); run(); }));
  $('#run').addEventListener('click', run);
  $('#opts').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  run();
})();
