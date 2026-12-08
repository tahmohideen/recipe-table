// Injected into the recipe page. The value of the last expression is returned
// to the popup: { title, ingredients: [string], steps: [{text}], yield, totalTime, source } or null.
(() => {
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const stripHtml = (s) => {
    const str = String(s == null ? '' : s);
    if (!/[<&]/.test(str)) return clean(str);
    // DOMParser never executes scripts, so this is safe for untrusted markup.
    return clean(new DOMParser().parseFromString(str, 'text/html').body.textContent);
  };
  const stripNumbering = (s) => s.replace(/^\s*(?:step\s*)?\d+\s*[.):-]\s*/i, '');

  // Many sites ship slightly broken JSON-LD: CDATA/comment wrappers, raw newlines
  // inside strings, invalid escapes, trailing commas.
  function parseLenient(text) {
    try { return JSON.parse(text); } catch {}
    let t = text.replace(/^\s*(?:\/\/\s*)?<!\[CDATA\[/, '').replace(/(?:\/\/\s*)?\]\]>\s*$/, '').trim();
    t = t.replace(/[\u0000-\u001f]+/g, ' ');            // control chars (only legal as whitespace anyway)
    t = t.replace(/\\(?!["\\/bfnrtu])/g, '');          // invalid escapes like \'
    t = t.replace(/,\s*([}\]])/g, '$1');                // trailing commas
    try { return JSON.parse(t); } catch { return null; }
  }
  const splitLines = (arr) => arr.flatMap((x) => String(x).split(/\n+|<br\s*\/?>/i)).map(stripHtml).filter(Boolean);

  // ---------- 1. schema.org JSON-LD (most recipe sites) ----------
  function isRecipe(node) {
    const t = node && node['@type'];
    return [].concat(t || []).some((x) => String(x).toLowerCase() === 'recipe');
  }
  function findRecipe(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 8) return null;
    if (Array.isArray(node)) {
      for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; }
      return null;
    }
    if (isRecipe(node)) return node;
    for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'hasPart', 'about']) {
      if (node[k]) { const r = findRecipe(node[k], depth + 1); if (r) return r; }
    }
    return null;
  }
  function flattenSteps(ins) {
    const out = [];
    const walk = (x) => {
      if (!x) return;
      if (typeof x === 'string') {
        x.split(/\n+|<br\s*\/?>|<\/p>|<\/li>/i).map(stripHtml).map(stripNumbering).filter(Boolean)
          .forEach((text) => out.push({ text }));
        return;
      }
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (typeof x !== 'object') return;
      if (x.itemListElement) {
        // Keep HowToSection names ("Make the Sauce:") as title lines; they mark recipe components.
        const type = [].concat(x['@type'] || []).join(' ');
        if (/HowToSection/i.test(type) && x.name) out.push({ text: stripHtml(x.name).replace(/:?\s*$/, ':') });
        walk(x.itemListElement);
        return;
      }
      const t = x.text || x.description || x.name;
      if (t) walk(String(t));
    };
    walk(ins);
    return out;
  }
  function fromJsonLd() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      const data = parseLenient(s.textContent);
      const r = findRecipe(data);
      if (!r) continue;
      const ingredients = splitLines([].concat(r.recipeIngredient || r.ingredients || []));
      const steps = flattenSteps(r.recipeInstructions);
      if (ingredients.length || steps.length) {
        return {
          title: stripHtml(r.name) || document.title,
          ingredients, steps,
          yield: stripHtml([].concat(r.recipeYield || [])[0] || ''),
          totalTime: r.totalTime || '',
          source: 'json-ld',
        };
      }
    }
    return null;
  }

  // ---------- 2. Known plugins / microdata ----------
  const texts = (sel, root = document) =>
    [...root.querySelectorAll(sel)].map((e) => stripNumbering(clean(e.textContent))).filter(Boolean);

  function fromSelectors() {
    const combos = [
      ['.wprm-recipe-ingredient', '.wprm-recipe-instruction-text', '.wprm-recipe-name'],
      ['.tasty-recipes-ingredients li', '.tasty-recipes-instructions li', '.tasty-recipes-title'],
      ['.mv-create-ingredients li', '.mv-create-instructions li', '.mv-create-title'],
      ['[itemprop="recipeIngredient"], [itemprop="ingredients"]', '[itemprop="recipeInstructions"] li, li[itemprop="recipeInstructions"], [itemprop="recipeInstructions"] p', '[itemprop="name"]'],
    ];
    for (const [ingSel, stepSel, titleSel] of combos) {
      const ingredients = texts(ingSel);
      let steps = texts(stepSel);
      if (!steps.length && ingSel.includes('itemprop')) {
        steps = [...document.querySelectorAll('[itemprop="recipeInstructions"]')]
          .flatMap((e) => e.innerText.split(/\n+/)).map(clean).map(stripNumbering).filter(Boolean);
      }
      if (ingredients.length && steps.length) {
        const t = document.querySelector(titleSel);
        return { title: clean(t && t.textContent) || document.title, ingredients, steps: steps.map((text) => ({ text })), source: 'markup' };
      }
    }
    return null;
  }

  // ---------- 3. Generic: list following an "Ingredients" / "Instructions" heading ----------
  const ING_RE = /^\s*ingredients?\b/i;
  const STEP_RE = /^\s*(instructions|directions|method|preparation|steps|how to make)\b/i;
  // Collect every list in the section that starts at a matching heading, so grouped
  // ingredient lists ("For the sauce") are all included. Stops at the next section.
  function sectionLists(re, stopRe) {
    const els = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,strong,b,p,ul,ol')];
    for (let i = 0; i < els.length; i++) {
      const h = els[i];
      if (/^(UL|OL)$/.test(h.tagName) || h.textContent.length > 40 || !re.test(h.textContent)) continue;
      const level = /^H\d$/.test(h.tagName) ? +h.tagName[1] : 7;
      const items = [];
      for (let j = i + 1; j < els.length; j++) {
        const e = els[j];
        if (/^(UL|OL)$/.test(e.tagName)) {
          if (e.parentElement.closest('ul,ol')) continue;
          items.push(...[...e.querySelectorAll(':scope > li')].map((li) => stripNumbering(clean(li.textContent))).filter(Boolean));
        } else if (e.textContent.length <= 40 && stopRe.test(e.textContent)) break;
        else if (/^H\d$/.test(e.tagName) && +e.tagName[1] <= level && items.length) break;
        if (items.length > 80) break;
      }
      if (items.length) return items;
    }
    return [];
  }
  function fromHeadings() {
    const ingredients = sectionLists(ING_RE, STEP_RE);
    const steps = sectionLists(STEP_RE, /^\s*(notes?|nutrition|tips|video|reviews?|comments?)\b/i);
    if (ingredients.length && steps.length) {
      const h1 = document.querySelector('h1');
      return { title: clean(h1 && h1.textContent) || document.title, ingredients, steps: steps.map((text) => ({ text })), source: 'headings' };
    }
    return null;
  }

  // Prefer JSON-LD, but fill in whichever half it lacks from the page markup.
  const ld = fromJsonLd();
  if (ld && ld.ingredients.length && ld.steps.length) return ld;
  const other = fromSelectors() || fromHeadings();
  if (ld && other) {
    return { ...ld, ingredients: ld.ingredients.length ? ld.ingredients : other.ingredients,
      steps: ld.steps.length ? ld.steps : other.steps, source: 'json-ld+' + other.source };
  }
  return other || null;
})();
