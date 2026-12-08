// Optional tier: Chrome's built-in on-device model (Gemini Nano, Prompt API).
// Free, private (runs locally), no key. Desktop Chrome 138+ on capable hardware only.
// The model only decides structure: which step first uses each ingredient, and which
// earlier steps each step builds on. Labels, prep rows and layout stay deterministic.
(function (root) {
  'use strict';

  const LANG = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

  const SCHEMA = {
    type: 'object',
    properties: {
      ingredients: {
        type: 'array',
        items: { type: 'object', properties: { i: { type: 'integer' }, step: { type: 'integer' } }, required: ['i', 'step'] },
      },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: { step: { type: 'integer' }, uses: { type: 'array', items: { type: 'integer' } } },
          required: ['step', 'uses'],
        },
      },
    },
    required: ['ingredients', 'steps'],
  };

  const SYSTEM = `You map recipes into a dependency graph. Answer only with JSON.
"ingredients": for every ingredient index i, the step number where that ingredient is first added or used.
"steps": for every step number, "uses" lists the EARLIER step numbers whose result this step continues working on or combines in.
Rules:
- A step that continues the same pot/bowl/dough uses the previous step of that line of work.
- A step that starts something separate (a new bowl, a sauce, a topping, chopping garnish) uses nothing, unless it adds an earlier result.
- Final steps (assemble, serve, top with) use every component that goes into them.
Example: steps "1: Melt butter." "2: Whisk flour and salt in a bowl." "3: Stir the flour into the butter." "4: Bake 20 minutes."
=> steps: [{"step":1,"uses":[]},{"step":2,"uses":[]},{"step":3,"uses":[1,2]},{"step":4,"uses":[3]}]`;

  async function availability() {
    if (typeof LanguageModel === 'undefined') return 'unavailable';
    try { return await LanguageModel.availability(LANG); } catch { return 'unavailable'; }
  }

  // Must be called from a click handler the first time (starts the one-time model download).
  async function createSession(onProgress) {
    return LanguageModel.create({
      ...LANG,
      initialPrompts: [{ role: 'system', content: SYSTEM }],
      temperature: 0.2,
      topK: 3,
      monitor(m) { if (onProgress) m.addEventListener('downloadprogress', (e) => onProgress(e.loaded)); },
    });
  }

  function promptFor(recipe, outline) {
    const ing = recipe.ingredients.map((t, i) => `${i}: ${t}`).join('\n');
    const steps = outline.map((s) => `${s.n}: ${s.text}`).join('\n');
    return `INGREDIENTS:\n${ing}\n\nSTEPS:\n${steps}\n\nReturn the JSON.`;
  }

  // Turn the model's answer into a Tabulate structure override, dropping anything invalid.
  // Returns null if the answer is too poor to trust.
  function toStructure(json, recipe, outline) {
    const stepNums = new Set(outline.map((s) => s.n));
    const ingredientStep = {};
    let good = 0;
    for (const x of Array.isArray(json.ingredients) ? json.ingredients : []) {
      if (Number.isInteger(x.i) && x.i >= 0 && x.i < recipe.ingredients.length && stepNums.has(x.step) && !(x.i in ingredientStep)) {
        ingredientStep[x.i] = x.step;
        good++;
      }
    }
    const uses = {};
    for (const x of Array.isArray(json.steps) ? json.steps : []) {
      if (!stepNums.has(x.step) || !Array.isArray(x.uses)) continue;
      uses[x.step] = [...new Set(x.uses.filter((u) => stepNums.has(u) && u < x.step))];
    }
    // Every step result should be used at most once (it's a tree); keep the first user.
    const usedBy = new Map();
    for (const n of Object.keys(uses).map(Number).sort((a, b) => a - b)) {
      uses[n] = uses[n].filter((u) => { if (usedBy.has(u)) return false; usedBy.set(u, n); return true; });
    }
    if (good < recipe.ingredients.length * 0.6 || Object.keys(uses).length < outline.length * 0.6) return null;
    return { ingredientStep, uses };
  }

  async function structure(session, recipe, outline) {
    const text = await session.prompt(promptFor(recipe, outline), { responseConstraint: SCHEMA, omitResponseConstraintInput: true });
    return toStructure(JSON.parse(text), recipe, outline);
  }

  const api = { availability, createSession, structure, toStructure, promptFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RTNano = api;
})(typeof self !== 'undefined' ? self : this);
