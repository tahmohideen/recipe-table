// Injected into the page; defines window.__RTRender(model) which draws the table in an overlay.
(() => {
  if (window.__RTRender) return;

  const CSS = `
  :host { all: initial; }
  .backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(24, 22, 18, .5);
    overflow: auto; padding: 32px 16px; box-sizing: border-box;
    font: 14px/1.35 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1f1d1a; }
  .card { margin: 0 auto; background: #fffdf6; border-radius: 12px; padding: 20px 24px 18px;
    box-shadow: 0 20px 60px rgba(0,0,0,.35); width: max-content; max-width: min(1200px, 100%); min-width: min(520px, 100%); box-sizing: border-box; }
  .bar { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
  .titles { flex: 1; min-width: 0; }
  h1 { font-size: 20px; margin: 0; font-weight: 650; letter-spacing: -.01em; }
  .meta { color: #6d675c; font-size: 12.5px; margin-top: 3px; }
  button { font: inherit; font-size: 12.5px; border: 1px solid #cfc8b8; background: #fff; color: #1f1d1a;
    border-radius: 7px; padding: 5px 10px; cursor: pointer; }
  button:hover { background: #f3efe4; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; background: #fff; }
  td { border: 1.5px solid #3c7a3a; padding: 6px 10px; vertical-align: middle; }
  td.hdr { text-align: center; background: #f6f9f2; }
  td.ing { min-width: 200px; max-width: 340px; }
  td.ing.unmatched { color: #7a5a12; background: #fff8e6; }
  td.ing.unmatched::after { content: " ?"; font-weight: 700; }
  td.act { text-align: center; min-width: 54px; max-width: 130px; cursor: pointer; }
  td.act:hover, td.act.hl { background: #eef6ea; }
  td.act .n { display: block; font-size: 10.5px; color: #8a8476; margin-top: 2px; }
  td.ing.hl { background: #eef6ea; }
  td.ing[draggable=true] { cursor: grab; }
  td.act.drop { background: #d9eed2; outline: 2px dashed #3c7a3a; outline-offset: -3px; }
  .foot button { font-size: 11.5px; padding: 2px 8px; margin-left: 6px; }
  details { margin-top: 14px; }
  summary { cursor: pointer; color: #4d483f; font-size: 13px; }
  ol { margin: 8px 0 0; padding-left: 22px; max-width: 760px; }
  li { margin: 4px 0; }
  li.hl { background: #eef6ea; border-radius: 4px; }
  .foot { margin-top: 10px; font-size: 11.5px; color: #8a8476; }
  `;

  let LVL = new WeakMap(), LV = new WeakMap();
  function level(n) {
    if (n.kind === 'ing') return 0;
    if (!LVL.has(n)) LVL.set(n, 1 + Math.max(0, ...n.children.map(level)));
    return LVL.get(n);
  }
  function leaves(n) {
    if (n.kind === 'ing') return 1;
    if (!LV.has(n)) LV.set(n, Math.max(1, n.children.reduce((s, c) => s + leaves(c), 0)));
    return LV.get(n);
  }

  // Lay the forest out on a grid: ingredients in column 0, each step in the column
  // one past its deepest input, stretching right until its parent's column.
  function layout(roots) {
    LVL = new WeakMap(); LV = new WeakMap();
    const cols = Math.max(1, ...roots.map(level)) + 1;
    const cells = [];
    let row = 0;
    function place(node, r, colEnd) {
      const c = level(node);
      const cell = { r, c, rs: leaves(node), cs: colEnd - c, node, ingRows: [] };
      cells.push(cell);
      let rr = r, runStart = 0, run = 0;
      const flush = () => { if (run && c > 1) cells.push({ r: runStart, c: 1, rs: run, cs: c - 1, filler: true }); run = 0; };
      for (const ch of node.children) {
        if (ch.kind === 'ing') {
          if (!run) runStart = rr;
          run++;
          cells.push({ r: rr, c: 0, rs: 1, cs: 1, ing: ch, parent: node });
          rr++;
        } else {
          flush();
          place(ch, rr, c);
          rr += leaves(ch);
        }
      }
      flush();
      if (!node.children.length) { cells.push({ r, c: 0, rs: 1, cs: c, filler: true }); }
    }
    for (const n of roots) { place(n, row, cols); row += leaves(n); }
    return { cells, rows: row, cols };
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  function buildTable(model, refs) {
    const { cells, rows, cols } = layout(model.roots);
    const table = el('table');
    const tbody = el('tbody');
    table.appendChild(tbody);
    for (const h of model.headers) {
      const tr = el('tr');
      const td = el('td', 'hdr', h);
      td.colSpan = cols;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    const byRow = Array.from({ length: rows }, () => []);
    cells.forEach((c) => byRow[c.r].push(c));
    byRow.forEach((list, r) => {
      const tr = el('tr');
      list.sort((a, b) => a.c - b.c).forEach((c) => {
        let td;
        if (c.ing) {
          td = el('td', 'ing' + (c.ing.unmatched ? ' unmatched' : ''), c.ing.text);
          td.dataset.row = String(r);
          td.draggable = true;
          refs.set(td, { ing: c.ing, parent: c.parent });
          td.title = (c.ing.unmatched ? "Couldn't tell which step uses this ingredient. " : '') + 'Drag onto a step to move it.';
        } else if (c.filler) {
          td = el('td', 'fill');
        } else {
          td = el('td', 'act', c.node.label);
          if (c.node.step) td.appendChild(el('span', 'n', `step ${c.node.step}`));
          td.title = c.node.text || '';
          td.dataset.step = c.node.step || '';
          td.dataset.r0 = String(c.r);
          td.dataset.r1 = String(c.r + c.rs - 1);
          refs.set(td, { node: c.node });
        }
        if (c.rs > 1) td.rowSpan = c.rs;
        if (c.cs > 1) td.colSpan = c.cs;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    return table;
  }

  function close() {
    const host = document.getElementById('__recipe_table_host');
    if (host) host.remove();
    document.removeEventListener('keydown', onKey, true);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function printTable(card, title) {
    const w = window.open('', '_blank', 'width=1000,height=800');
    if (!w) { alert('Allow pop-ups for this site to print.'); return; }
    const d = w.document;
    d.title = title;
    const style = d.createElement('style');
    style.textContent = CSS.replace(':host { all: initial; }', '') +
      'body{margin:24px;font:14px/1.35 system-ui,sans-serif} .card{box-shadow:none;padding:0} .bar button, details, .foot{display:none}' +
      '@media print{body{margin:0}}';
    d.head.appendChild(style);
    d.body.appendChild(d.importNode(card, true));
    setTimeout(() => { w.focus(); w.print(); }, 150);
  }

  function removeEmpty(list) {
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i];
      if (n.kind !== 'step') continue;
      removeEmpty(n.children);
      if (!n.children.length) list.splice(i, 1);
    }
  }
  const storageKey = () => 'edit:' + location.origin + location.pathname;
  const storage = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;

  // opts.pristine: the unedited model, so "Reset" can restore it.
  window.__RTRender = function (model, opts = {}) {
    close();
    const pristine = opts.pristine || JSON.parse(JSON.stringify(model));
    const host = document.createElement('div');
    host.id = '__recipe_table_host';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = el('style', null, CSS);
    const backdrop = el('div', 'backdrop');
    const card = el('div', 'card');

    const bar = el('div', 'bar');
    const titles = el('div', 'titles');
    titles.appendChild(el('h1', null, model.title || 'Recipe'));
    if (model.meta) titles.appendChild(el('div', 'meta', model.meta));
    const printBtn = el('button', null, 'Print');
    const closeBtn = el('button', null, 'Close');
    bar.append(titles, printBtn, closeBtn);

    const wrap = el('div', 'wrap');
    const details = el('details');
    details.appendChild(el('summary', null, `Original steps (${model.steps.length})`));
    const ol = el('ol');
    model.steps.forEach((s) => { const li = el('li', null, s.text); li.dataset.step = String(s.n); ol.appendChild(li); });
    details.appendChild(ol);
    const foot = el('div', 'foot');

    let refs = new Map();
    let table;
    function draw() {
      refs = new Map();
      table = buildTable(model, refs);
      wrap.replaceChildren(table);
      const unmatched = JSON.stringify(model.roots).split('"unmatched":true').length - 1;
      foot.replaceChildren(el('span', null, [
        `Structure: ${model.engine}${model.edited ? ' + your edits' : ''}.`,
        unmatched ? `${unmatched} ingredient(s) marked ? couldn't be matched to a step.` : '',
        'Drag an ingredient onto a step to move it. Click a step to see its original text.',
      ].filter(Boolean).join(' ')));
      if (model.edited) {
        const reset = el('button', null, 'Reset');
        reset.addEventListener('click', () => {
          const st = storage(); if (st) st.remove(storageKey());
          window.__RTRender(JSON.parse(JSON.stringify(pristine)), { pristine });
        });
        foot.appendChild(reset);
      }
    }
    draw();

    card.append(bar, wrap, details, foot);
    backdrop.appendChild(card);
    shadow.append(style, backdrop);
    document.documentElement.appendChild(host);

    // Click a step: highlight its ingredients and its original instruction.
    wrap.addEventListener('click', (e) => {
      const td = e.target.closest('td.act');
      shadow.querySelectorAll('.hl').forEach((x) => x.classList.remove('hl'));
      if (!td) return;
      td.classList.add('hl');
      const r0 = +td.dataset.r0, r1 = +td.dataset.r1;
      table.querySelectorAll('td.ing').forEach((x) => { const r = +x.dataset.row; if (r >= r0 && r <= r1) x.classList.add('hl'); });
      const li = ol.querySelector(`li[data-step="${td.dataset.step}"]`);
      if (li) { details.open = true; li.classList.add('hl'); }
    });

    // Drag an ingredient onto a step to move it there.
    let dragging = null;
    wrap.addEventListener('dragstart', (e) => {
      const td = e.target.closest('td.ing');
      dragging = td ? refs.get(td) : null;
      if (dragging) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragging.ing.text); }
    });
    wrap.addEventListener('dragover', (e) => {
      const td = e.target.closest('td.act');
      if (!dragging || !td) return;
      e.preventDefault();
      shadow.querySelectorAll('.drop').forEach((x) => x !== td && x.classList.remove('drop'));
      td.classList.add('drop');
    });
    wrap.addEventListener('dragleave', (e) => { const td = e.target.closest('td.act'); if (td) td.classList.remove('drop'); });
    wrap.addEventListener('drop', (e) => {
      const td = e.target.closest('td.act');
      if (!dragging || !td) return;
      e.preventDefault();
      const target = refs.get(td).node;
      const { ing, parent } = dragging;
      dragging = null;
      if (target === parent) { td.classList.remove('drop'); return; }
      parent.children.splice(parent.children.indexOf(ing), 1);
      delete ing.unmatched;
      target.children.push(ing);
      removeEmpty(model.roots);
      model.edited = true;
      const st = storage(); if (st) st.set({ [storageKey()]: { model, savedAt: Date.now() } });
      draw();
    });
    wrap.addEventListener('dragend', () => { dragging = null; shadow.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); });

    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    closeBtn.addEventListener('click', close);
    printBtn.addEventListener('click', () => printTable(card, model.title || 'Recipe'));
    document.addEventListener('keydown', onKey, true);
  };
  window.__RTLayout = layout; // exposed for testing
})();
