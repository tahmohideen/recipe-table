// Optional: ask Claude for the tree structure (more accurate on messy recipes).
// Uses the user's own API key, stored in chrome.storage.local.
(function (root) {
  'use strict';

  function prompt(recipe) {
    const ing = recipe.ingredients.map((t, i) => `${i}: ${t}`).join('\n');
    const steps = recipe.steps.map((s, i) => `${i + 1}: ${s.text}`).join('\n');
    return `Convert this recipe into a "Cooking for Engineers" style tree diagram.

INGREDIENTS (by index):
${ing}

STEPS (by number):
${steps}

Return ONLY JSON, no prose, in this shape:
{"prep": ["short prep lines like 'Preheat oven to 350°F (175°C)' or 'Grease a 9x13 pan'"],
 "roots": [Node]}
Node = {"action": "short lowercase label, 1-4 words, include temperature/time when relevant, e.g. 'melt', 'whisk', 'fold in', 'bake 350°F 30–40 min'",
        "step": <step number this action comes from>,
        "inputs": [ <ingredient index integer> or <nested Node> ]}

Rules:
- Every ingredient index appears exactly once, at the action that first uses it.
- A Node's inputs are the earlier results (nested Nodes) and raw ingredients combined in that action. List nested Nodes before raw ingredients.
- Oven preheating and pan preparation go in "prep", not in the tree.
- Split a step into several Nodes if it contains several distinct actions; merge trivial actions.
- Usually there is a single root (the final action). Use multiple roots only for components served separately.`;
  }

  function convert(json, recipe) {
    const used = new Set();
    const n = recipe.ingredients.length;
    function node(x) {
      if (typeof x === 'number' || (typeof x === 'string' && /^\d+$/.test(x))) {
        const i = +x;
        if (i < 0 || i >= n || used.has(i)) return null;
        used.add(i);
        return { kind: 'ing', text: recipe.ingredients[i] };
      }
      if (!x || typeof x !== 'object') return null;
      const children = (Array.isArray(x.inputs) ? x.inputs : []).map(node).filter(Boolean);
      if (!children.length) return null;
      const step = Number.isInteger(x.step) ? x.step : null;
      return {
        kind: 'step',
        label: String(x.action || '').slice(0, 60) || 'combine',
        step,
        text: step && recipe.steps[step - 1] ? recipe.steps[step - 1].text : '',
        children,
      };
    }
    const roots = (Array.isArray(json.roots) ? json.roots : json.root ? [json.root] : []).map(node).filter((r) => r && r.kind === 'step');
    if (!roots.length) throw new Error('empty structure');
    const leftovers = recipe.ingredients.map((t, i) => (used.has(i) ? null : { kind: 'ing', text: t, unmatched: true })).filter(Boolean);
    roots[roots.length - 1].children.push(...leftovers);
    return {
      title: recipe.title,
      meta: [recipe.yield && `Makes ${recipe.yield}`].filter(Boolean).join(' · '),
      headers: (Array.isArray(json.prep) ? json.prep : []).map(String).slice(0, 6),
      roots,
      steps: recipe.steps.map((s, i) => ({ n: i + 1, text: s.text })),
      engine: 'Claude',
    };
  }

  async function tabulate(recipe, apiKey, model) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: model || 'claude-haiku-5-5',
        max_tokens: 4000,
        messages: [{ role: 'user', content: prompt(recipe) }],
      }),
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { const e = await res.json(); if (e.error && e.error.message) msg += `: ${e.error.message}`; } catch {}
      throw new Error(msg);
    }
    const data = await res.json();
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return convert(json, recipe);
  }

  const api = { tabulate, convert, prompt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RTClaude = api;
})(typeof self !== 'undefined' ? self : this);
