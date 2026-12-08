// Built-in (no network) recipe -> tree converter.
//
// Model produced:
//   { title, meta, headers: [string], roots: [Node], steps: [{n, text}], engine }
//   Node = { kind: 'step', label, step, text, children: [Node | Ing] }
//   Ing  = { kind: 'ing', text, unmatched? }
//
// Heuristics:
//  1. Prep sentences (preheat, grease/line a pan) become full-width header rows.
//  2. Each ingredient is assigned to the first step that names it.
//  3. Walking the steps in order, a step consumes every "open" result so far,
//     unless it clearly starts a separate bowl ("In another bowl, whisk...").
//  4. Step labels are the main verbs plus any time/temperature ("bake 350°F 30–40 min").
(function (root) {
  'use strict';

  const words = (s) => s.split(/\s+/).filter(Boolean);
  const DESCRIPTORS = new Set(words(`
    fresh freshly large small medium extra unsalted salted chopped minced diced sliced finely roughly coarsely
    thinly ground packed softened melted room temperature cold warm hot divided optional plus more for to taste
    about and or of the a an very strong brewed whole all purpose light dark boneless skinless peeled grated
    shredded crushed dried frozen canned raw cooked ripe good quality kosher fine coarse sea pure organic lightly
    beaten sifted cubed halved quartered trimmed rinsed drained toasted into piece cut inch in at with such as like
    preferably if needed desired garnish serving other your favorite dutch process natural unsweetened sweetened
    semisweet semi bittersweet granulated firmly heaping level scant generous store bought homemade plain regular
    reduced sodium fat free nonfat low full high new young baby mini jumbo thick thin boiling lukewarm ice iced
    baking hershey hersheys brand approx approximately each per few some little additional total separated
    stemmed seeded pitted deveined patted dry wet torn picked loosely tightly well lean x by on from`));
  const UNITS = new Set(words(`
    cup c tablespoon tbsp tb tbs tbl teaspoon tsp ounce oz pound lb gram g kilogram kg ml milliliter millilitre
    l liter litre pinch dash clove can stick slice package pkg sprig bunch head stalk quart qt pint pt shot
    handful jar bottle envelope container box bag drop splash fl fluid sheet loaf link fillet`));
  const WEAK = new Set(words('powder oil sauce juice zest extract leave stock broth paste seed flake cream syrup'));

  function norm(w) {
    w = w.toLowerCase().replace(/[^a-zà-ÿ]/g, '');
    if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(oes|ches|shes|xes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }
  // Unit/descriptor lists are singular; normalise plurals before lookup.
  const isNoise = (w) => w.length < 2 || UNITS.has(w) || DESCRIPTORS.has(w);

  function ingredientTokens(text) {
    let s = text.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
    s = s.split(/,|;|\s[-–—]\s/)[0];
    s = s.replace(/[\d½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞/.\-–'’®™]+/g, ' ');
    let toks = s.split(/\s+/).map(norm).filter((w) => w && !isNoise(w));
    if (!toks.length) toks = text.toLowerCase().split(/[^a-z]+/).map(norm).filter((w) => w.length > 2 && !UNITS.has(w));
    const uniq = [...new Set(toks)];
    return { strong: uniq.filter((w) => !WEAK.has(w)), weak: uniq.filter((w) => WEAK.has(w)) };
  }
  const wordSet = (text) => new Set(text.split(/[^A-Za-zÀ-ÿ]+/).filter(Boolean).map(norm));

  function splitSentences(text) {
    return text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/).map((s) => s.trim()).filter(Boolean);
  }

  const PREP_RE = new RegExp('^(?:first,?\\s*|to start,?\\s*|(?:when|once|before)[^,]{3,50},\\s*)?(?:' + [
    'pre-?heat', 'heat (?:the |your )?oven', 'set (?:the |your )?oven', 'turn (?:the |your )?oven',
    '(?:position|adjust|place|arrange|set) (?:a |an |the )?(?:oven )?racks?',
    'grease', 'line (?:a|an|the|two|2|your|baking)', 'lightly (?:grease|butter|oil|spray|coat|flour)',
    'spray (?:a|an|the|your)', 'butter and flour', 'oil (?:a|an|the|your) [^.]*(?:pan|dish|sheet|tin)',
    'coat (?:a|an|the|your) [^.]*(?:pan|dish|sheet|tin) with', 'prepare (?:a|an|the|your) [^.]*(?:pan|dish|sheet|tin|grill)',
  ].join('|') + ')', 'i');

  const BOWL_RE = /\bin (?:a |an |another |the )?(?:separate |large |small |medium |big |clean |second |stand )*(?:mixer |mixing )?bowl\b/i;
  const INDEP_RE = /^(?:meanwhile|separately|while\b[^,]{3,60},|in (?:a|another|the bowl of|a separate|a second|a clean|a small|a medium|a large|a big)\b|using (?:a|an|another) |whisk together|sift together|mix together|stir together|combine)/i;
  const REF_RE = /\b(?:mixture|batter|dough|reserved|melted (?:butter|chocolate)|the two|both|remaining|it|them)\b|\b(?:add|pour|fold|stir|mix|combine|beat)\b[^.]*\b(?:wet|dry) (?:ingredients|mixture)\b/i;

  const SECTION_INTRO_RE = /^(?:(?:while|meanwhile|now)[^.]*,\s*)?(?:make|prepare|for) (?:the )?[\w\s-]{2,30}[.:]?$/i;
  const SECTION_FILLER = new Set(words('make prepare for the and to assemble assembly serve serving finish optional step'));
  const ASSEMBLY_SECTION_RE = /\b(?:assembl\w*|serv\w*|finish\w*|plat\w*|bowls?|putting it (?:all )?together|to build)\b/i;
  const DRY = new Set(words('flour soda powder salt spice cinnamon ginger nutmeg clove allspice cardamom cocoa cornstarch starch oat cornmeal yeast meal semolina bran xanthan cream_of_tartar'));
  // Signals that a step with new ingredients is adding them to the work in progress.
  const CONTINUE_RE = /\b(?:add|adding|stir(?:ring)? in|fold(?:ing)? in|mix in|beat in|whisk in|pour|toss|sprinkle|season|top|spread|drizzle|return|transfer|layer|coat|garnish|scatter|dot|squeeze|grate (?:over|in)|crumble|followed by|along with|together with|with the|to the|into the|onto the|over the|in the (?:same )?(?:pan|pot|skillet|bowl|wok|dish|saucepan|mixture|oven)|on top|then|finish(?:ed)? with|serve|serving|garnish)\b/i;
  const COMMON = new Set(words('salt pepper water oil ice heat bowl pan pot skillet minute hour side top half'));
  const KNIFE_VERBS = new Set(words('chop dice mince slice grate peel shred cut trim halve quarter core seed stem wash rinse pat tear julienne zest crush pit'));
  const KNIFE_RE = /^(?:\w+ly\s+)?(?:shred|slice|chop|dice|mince|grate|peel|cut|trim|halve|quarter|core|seed|wash|rinse|pat|tear|julienne|zest|crush|thinly|finely|roughly|prepare the (?:toppings|garnish|vegetables))\b/i;
  const ASSEMBLY_RE = /\b(?:assemble|serve|to serve|build|plate|top(?:ping)? (?:each|with|it|them|the)|layer (?:the|with|on)|sandwich|garnish|spoon (?:over|onto)|place [^.]* on (?:the |a |each )?(?:buns?|bread|plates?|tortillas?|platter))\b/i;
  const PRODUCT_NOUNS = new Set(words(`sauce dressing marinade batter dough glaze filling topping toppings crust syrup frosting icing
    rub slaw salsa patty patties meatball ball log disc roux custard cream puree paste crumb crumbs streusel
    vinaigrette gravy pickle relish compote caramel ganache meringue noodle pasta rice burger bun crumble
    garnish fixing fixings salad cake cupcake cookie bread loaf pie tart muffin brownie bar pizza wrap taco burrito
    sandwich biscuit scone pancake waffle crepe dumpling roll stew soup curry chili casserole lasagna quiche frittata
    omelet skewer kebab fillet cutlet nugget fritter`).map(norm));
  const MEAT = new Set(words('beef pork lamb chicken turkey sausage steak chuck roast veal bacon ham mince brisket rib thigh breast drumstick prawn shrimp fish salmon tuna cod tofu'));
  function productsOf(text) {
    const out = new Set();
    for (const w of text.split(/[^A-Za-z]+/)) { const n = norm(w); if (PRODUCT_NOUNS.has(n)) out.add(n); }
    const m = text.match(/\b(?:into|form|shape|make|makes|to form|to make)\s+(?:about\s+)?(?:\d+\s+|a |an |the |small |large |even |equal |thin |thick |\w+-inch )*([a-z]+)/i);
    if (m) out.add(norm(m[1]));
    return out;
  }

  // ---------- step labels ----------
  const T1 = words(`melt whisk mix stir combine beat cream fold knead blend purée puree process pulse sift toss spread
    layer sprinkle drizzle bake roast broil grill fry sauté saute sear brown cook simmer boil steam poach braise reduce
    toast microwave chill refrigerate freeze cool rest rise proof marinate soak rub coat dredge brush roll shape chop
    dice mince slice grate mash strain drain season garnish assemble wrap stuff fill top glaze frost caramelize
    deglaze emulsify scramble whip smash shred dissolve infuse temper peel trim halve quarter core seed stem wash rinse
    julienne zest crush pit measure dust`);
  const T1_MULTI = ['fold in', 'stir in', 'whisk in', 'beat in', 'mix in', 'cream together', 'bring to a boil', 'bring to a simmer', 'let cool', 'let rest', 'let rise'];
  const T2 = words('add pour place transfer heat warm cover bring return remove serve put arrange divide scoop press cut dip set let');
  const ALL_VERBS = [...T1_MULTI, ...T1, ...T2].sort((a, b) => b.length - a.length);
  const VERB_RE = new RegExp('(?:^|[.;,:!]\\s*|\\b(?:and|then|to|or|also|immediately)\\s+)(?:\\w+ly\\s+)?(' +
    ALL_VERBS.map((v) => v.replace(/ /g, '\\s+')).join('|') + ')\\b', 'gi');
  // Words that are often nouns/adjectives ("brown sugar", "heavy cream", "on top").
  const AMBIGUOUS = new Set(words('brown cream top rest fill process cool roll glaze frost season set let cut press seed stem core zest crush pit quarter measure'));
  const canonical = (v) => v.toLowerCase().replace(/\s+/g, ' ').replace(/^saute$/, 'sauté').replace(/^puree$/, 'purée');
  const isT1 = (v) => T1.includes(v) || T1_MULTI.includes(v) || v === 'sauté' || v === 'purée';

  function timeOf(text) {
    const m = text.match(/(\d+(?:\.\d+)?(?:\s*(?:to|-|–|—|or)\s*\d+(?:\.\d+)?)?)\s*(minutes?|mins?|hours?|hrs?|seconds?|secs?)\b/i);
    if (!m) return '';
    const range = m[1].replace(/\s*(?:to|-|–|—|or)\s*/, '–');
    const u = m[2].toLowerCase();
    const unit = u.startsWith('h') ? 'hr' : u.startsWith('s') ? 'sec' : 'min';
    return `${range} ${unit}`;
  }
  function tempOf(text) {
    const m = text.match(/(\d{2,3})\s*(?:°|º|degrees)\s*([FC])?/i);
    return m ? `${m[1]}°${(m[2] || '').toUpperCase()}` : '';
  }
  function verbsOf(text) {
    const found = [];
    let m;
    VERB_RE.lastIndex = 0;
    while ((m = VERB_RE.exec(text))) {
      const v = canonical(m[1]);
      if (/\b(?:ready|about|going|time|want|need|enough|easier|easy|best) to\s+(?:\w+ly\s+)?$/i.test(text.slice(0, m.index + m[0].length - m[1].length))) continue;
      if (AMBIGUOUS.has(v)) {
        const before = text.slice(0, m.index + m[0].length - m[1].length).trimEnd();
        if (before && !/(?:[.;!:]|\bthen|\band then)$/i.test(before) && !/^(?:\w+ly)$/i.test(before)) continue;
      }
      if (!found.includes(v)) found.push(v);
    }
    return found;
  }
  function label(text) {
    const found = verbsOf(text);
    let verbs = found.filter(isT1).slice(0, 2);
    if (!verbs.length && found.length) verbs = [found[0]];
    const fallback = () => words(text.replace(/^(?:if|when|once|after|while|for|optional)\b[^,]*,\s*/i, '').toLowerCase().replace(/[^a-z\s-]/g, ''))
      .filter((w) => !/^(the|a|an|your|it|them)$/.test(w)).slice(0, 2).join(' ');
    let out = verbs.length ? verbs.join(' → ') : (fallback() || 'combine');
    const extra = [tempOf(text), timeOf(text)].filter(Boolean).join(' ');
    return extra ? `${out} ${extra}` : out;
  }
  const headerText = (s) => s.replace(/\.$/, '');
  // "Marinate", "For the sauce:", "Make the dough" with no punctuation: a section title, not a step.
  const isSectionTitle = (t) => { t = t.trim(); return !/[.!?)]$/.test(t) && !/[.!?]\s/.test(t) && (/:$/.test(t) || words(t).length <= 4) && !/\d/.test(t); };

  // ---------- main ----------
  // opts.structure (optional, e.g. from an AI model) overrides the heuristics where valid:
  //   { ingredientStep: {ingredientIndex: stepNumber}, uses: {stepNumber: [earlier stepNumbers]} }
  function build(recipe, opts = {}) {
    const ings = recipe.ingredients.map((text, i) => ({ i, text, ...ingredientTokens(text), step: -1 }));
    const ingWords = new Set(ings.flatMap((x) => [...x.strong, ...x.weak]));
    const productsNotIngredients = (arr) => [...arr].filter((w) => !ingWords.has(w));
    const headers = [];
    const steps = [];
    let section = null, sectionFresh = false;
    recipe.steps.forEach((s, idx) => {
      if (isSectionTitle(s.text) || SECTION_INTRO_RE.test(s.text.trim())) {
        const title = s.text.trim().replace(/:$/, '');
        const tw = title.toLowerCase().split(/[^a-z]+/).filter(Boolean);
        const verbOnly = tw.every((w) => SECTION_FILLER.has(w) || ALL_VERBS.includes(w) || ALL_VERBS.includes(w.replace(/^re-?/, '')) || /^re$/.test(w));
        if (!verbOnly) { section = title; sectionFresh = true; }
        return;
      }
      const keep = [];
      for (const sen of splitSentences(s.text)) {
        if (/^\(.*\)\.?$/.test(sen) || /\bsee (?:the |my |\w+'s )?notes?\b/i.test(sen) && sen.length < 90) continue;
        if (!PREP_RE.test(sen)) { keep.push(sen); continue; }
        // "Spray a pan with oil, then arrange the vegetables..." -> header + step.
        const clauses = sen.split(/,\s+(?:and\s+|then\s+)?|\s+(?:and )?then\s+|\s+and\s+(?=(?:arrange|place|add|combine|mix|whisk|toss|spread|pour|put|lay|transfer)\b)/i);
        let cut = clauses.findIndex((c, i) => i > 0 && !PREP_RE.test(c) && !/\b(?:oven|pan|sheet|dish|tin|rack|parchment|foil|spray|liners?|basket|°|degrees)\b/i.test(c) && verbsOf(c).length > 0);
        if (cut < 0) { headers.push(headerText(sen)); continue; }
        headers.push(headerText(clauses.slice(0, cut).join(', ')));
        const rest = clauses.slice(cut).join(', ');
        keep.push(rest.charAt(0).toUpperCase() + rest.slice(1));
      }
      // One step can hold two separate jobs ("...refrigerate. In a small bowl, mix the mayo
      // and mustard."): split before a sentence that clearly starts something new.
      const parts = [];
      for (const sen of keep) {
        // Only split off from a part that does real work (has a verb); filler like
        // "Important, don't skip this!" stays attached to what follows.
        const prevWorks = parts.length && parts[parts.length - 1].some((x) => verbsOf(x).length > 0);
        if (prevWorks && (INDEP_RE.test(sen) || BOWL_RE.test(sen)) && !REF_RE.test(sen)) parts.push([sen]);
        else if (parts.length) parts[parts.length - 1].push(sen);
        else parts.push([sen]);
      }
      for (const part of parts) {
        steps.push({ n: idx + 1, text: part.join(' '), full: s.text, section, sectionStart: sectionFresh });
        sectionFresh = false;
      }
    });
    steps.forEach((st) => { st.words = wordSet(st.text); });

    // Pass 1: strong tokens. Pass 2: any token. Then "remaining"/"dry ingredients" catch-alls.
    // Repeated ingredients (cream for the dough, cream for the topping) take successive matching steps.
    const usedBySig = new Map();
    for (const ing of ings) {
      const sig = ing.strong.slice().sort().join(' ');
      const used = usedBySig.get(sig) || [];
      // Prefer the step naming the most words of the ingredient ("powdered sugar" over plain "sugar").
      // The head noun (usually the last word: "burger BUNS", "yellow MUSTARD") counts double.
      const head = ing.strong[ing.strong.length - 1];
      const scored = steps.map((st, k) => [k, ing.strong.filter((w) => st.words.has(w)).length + (st.words.has(head) ? 1 : 0)]).filter(([, n]) => n > 0);
      const best = Math.max(0, ...scored.map(([, n]) => n));
      const matches = scored.filter(([, n]) => n === best).map(([k]) => k);
      const k = matches.find((m) => !used.includes(m)) ?? matches[0];
      if (k != null) { ing.step = k; used.push(k); usedBySig.set(sig, used); }
    }
    // Catch-all phrases ("all ingredients", "the spices", "remaining toppings"). Recipes list
    // ingredients in roughly the order they are used, so an unnamed ingredient goes to the first
    // catch-all step at or after the step used by the ingredient listed just before it.
    const CATCH_RES = [
      /\b(?:all|remaining|rest|other|everything)\b(?: of)?(?: the)?(?: your)?(?: \w+){0,2} (?:ingredients|seasonings?|spices|toppings|fixings)\b|\beverything\b/i,
      /\b(?:dry|wet|marinade|dressing|sauce|spice|seasoning) (?:ingredients|mix)\b|\b(?:the )?(?:seasonings|spices|toppings|fixings|garnish(?:es)?)\b/i,
      /\b(?:\w+ )?ingredients\b/i];
    const catchSteps = [...new Set(CATCH_RES.flatMap((re) => steps.map((st, k) => (re.test(st.text) ? k : -1))))].filter((k) => k >= 0).sort((x, y) => x - y);
    if (catchSteps.length) {
      let prev = 0;
      for (const ing of ings) {
        if (ing.step >= 0) { prev = ing.step; continue; }
        ing.step = catchSteps.find((k) => k >= prev) ?? catchSteps[catchSteps.length - 1];
        prev = ing.step;
      }
    }

    for (const ing of ings.filter((x) => x.step < 0)) {
      const all = [...ing.strong, ...ing.weak];
      const k = steps.findIndex((st) => all.some((w) => st.words.has(w)));
      if (k >= 0) ing.step = k;
    }

    const S = opts.structure;
    if (S && S.ingredientStep) {
      for (const ing of ings) {
        const n = S.ingredientStep[ing.i];
        const k = steps.findIndex((st) => st.n === n);
        if (k >= 0) ing.step = k;
      }
    }

    // Chaining. Each open (not yet used) result remembers the ingredient words beneath it
    // and the product nouns it made ("patties", "sauce"). A step consumes:
    //   - every open result it refers back to (by ingredient word or product noun), plus
    //   - the current line of work (most recent open result), unless it clearly starts
    //     something separate: a new bowl/"meanwhile", or knife prep of fresh ingredients.
    // Knife-prep branches ("shred the lettuce") are side branches: they are only pulled in
    // when referenced or at assembly/serving, never implicitly.
    let open = [];
    const nodes = [];
    steps.forEach((st, k) => {
      const freshIngs = ings.filter((x) => x.step === k);
      const secWords = st.section ? [...wordSet(st.section)].filter((w) => w.length > 2 && !COMMON.has(w) && !SECTION_FILLER.has(w)) : [];
      // Ingredient-word links only count within the same recipe section (components often share
      // words like "broth" or "sugar"); across sections only named products link.
      const sameSection = (n) => !st.section || !n.section || n.section === st.section ||
        secWords.some((w) => n.sectionWords.has(w));
      const fresh = freshIngs.map((x) => ({ kind: 'ing', text: x.text }));
      const freshTok = new Set(freshIngs.flatMap((x) => [...x.strong, ...x.weak]));
      const refWords = [...st.words].filter((w) => !freshTok.has(w) && !COMMON.has(w));
      const generic = /\b(?:vegetables?|veggies?|produce|greens|herbs|aromatics|toppings|fixings)\b/i.test(st.text);
      const meatRef = /\b(?:the|cooked|browned|fried|seared|reserved|shredded) (?:meat|protein)\b/i.test(st.text);
      const sectionStart = st.sectionStart && open.length > 0;
      const isLastStep = k === steps.length - 1;
      const namesSection = (n) => n.sectionWords.size > 0 && n.titleWords.length > 0 && n.titleWords.every((w) => st.words.has(w)) && n.section !== st.section;
      const startsSeparate = (INDEP_RE.test(st.text) || BOWL_RE.test(st.text) || KNIFE_RE.test(st.text)) && !REF_RE.test(st.text);
      const tokenLink = (n) => !startsSeparate && (n.side || isLastStep || (!sectionStart && sameSection(n)));
      const referenced = open.filter((n) =>
        refWords.some((w) => (tokenLink(n) && n.tokens.has(w)) || n.products.has(w)) ||
        namesSection(n) || (generic && n.side) || (meatRef && [...n.tokens].some((w) => MEAT.has(w))));
      // "the dry ingredients" / "flour mixture" -> the open bowl that is mostly dry goods;
      // "the wet ingredients" -> the most liquid one; "the dough/batter" -> the biggest open mass.
      const pick = (score) => open.map((n) => [n, score(n)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0]?.[0];
      const add = (n) => { if (n && !referenced.includes(n)) referenced.push(n); };
      if (/\b(?:dry (?:ingredients|mixture|mix)|flour mixture)\b/i.test(st.text)) add(pick((n) => n.dryShare >= 0.5 ? n.dryShare : 0));
      if (/\bwet (?:ingredients|mixture|mix)\b/i.test(st.text)) add(pick((n) => n.dryShare < 0.5 ? 1 - n.dryShare : 0));
      if (/\b(?:dough|batter)\b/i.test(st.text)) add(pick((n) => (n.side ? 0 : n.leafCount)));
      const independent = (INDEP_RE.test(st.text) || BOWL_RE.test(st.text)) && !REF_RE.test(st.text);
      const vs = verbsOf(st.text);
      const knifePrep = fresh.length > 0 && !REF_RE.test(st.text) &&
        vs.length > 0 && vs.filter(isT1).every((v) => KNIFE_VERBS.has(v)) && (KNIFE_RE.test(st.text) || vs.every((v) => KNIFE_VERBS.has(v)));
      const assembly = ASSEMBLY_RE.test(st.text);
      // A new recipe section ("Whipped Cream") starts a separate branch unless its title
      // continues an open one ("Barbacoa" -> "Stovetop Barbacoa"); an assembly section joins all.
      const newSection = st.sectionStart && open.length;
      const continues = newSection && open.some((n) => secWords.some((w) => n.sectionWords.has(w)));
      const assemblySection = newSection && ASSEMBLY_SECTION_RE.test(st.section);
      let mainLine = [...open].reverse().find((n) => !n.side && (!st.section || sameSection(n))) || null;
      if (newSection && !continues) mainLine = null;

      let consumed;
      if (!fresh.length && !open.length) { headers.push(headerText(st.text)); return; }
      const isLast = isLastStep;
      if (assemblySection || (assembly && isLast && open.length)) consumed = open.slice();
      else if (newSection && !continues && !referenced.length) consumed = [];
      else if (assembly && open.length) consumed = [...new Set([...referenced, ...(mainLine ? [mainLine] : [])])];
      else if (referenced.length) consumed = (independent || knifePrep || !mainLine || referenced.includes(mainLine) || !fresh.length) ? referenced : [...referenced, mainLine];
      else if (independent || knifePrep) consumed = [];
      else if (REF_RE.test(st.text) && /\b(both|together|everything|all|the two)\b/i.test(st.text)) consumed = open.slice();
      else if (fresh.length && !CONTINUE_RE.test(st.text) && !(isLastStep && open.length)) consumed = [];
      else consumed = mainLine ? [mainLine] : open.length && !fresh.length ? [open[open.length - 1]] : [];

      if (S && S.uses && Array.isArray(S.uses[st.n])) {
        const want = open.filter((n) => S.uses[st.n].includes(n.step));
        if (want.length || fresh.length) consumed = want;
      }
      if (!consumed.length && !fresh.length) consumed = [mainLine || open[open.length - 1]];
      consumed = open.filter((n) => consumed.includes(n)); // keep creation order
      open = open.filter((n) => !consumed.includes(n));
      const node = { kind: 'step', label: label(st.text), step: st.n, text: st.full, children: [...consumed, ...fresh] };
      Object.defineProperties(node, {
        tokens: { value: new Set([...consumed.flatMap((n) => [...n.tokens]), ...freshTok]) },
        products: { value: new Set([...consumed.flatMap((n) => [...n.products]), ...productsNotIngredients([...productsOf(st.text), ...secWords.slice(-1)])]) },
        sectionWords: { value: new Set([...secWords, ...consumed.flatMap((n) => [...n.sectionWords])]) },
        section: { value: st.section },
        leafCount: { value: consumed.reduce((a, n) => a + n.leafCount, 0) + fresh.length },
        dryShare: { value: freshIngs.length ? freshIngs.filter((x) => x.strong.some((w) => DRY.has(w)) || x.weak.some((w) => DRY.has(w))).length / freshIngs.length : 0 },
        titleWords: { value: consumed.find((n) => n.section === st.section)?.titleWords || secWords },
        side: { value: knifePrep && consumed.every((n) => n.side), writable: true },
      });
      nodes.push(node);
      open.push(node);
    });

    const leftovers = ings.filter((x) => x.step < 0).map((x) => ({ kind: 'ing', text: x.text, unmatched: true }));
    if (leftovers.length) {
      // Unnamed leftovers are usually late additions ("to taste", "for serving"), so attach to the final step.
      if (open.length) open[open.length - 1].children.push(...leftovers);
      else open.push({ kind: 'step', label: 'combine', step: null, text: '', children: leftovers });
    }

    const model = {
      title: recipe.title,
      meta: [recipe.yield && `Makes ${recipe.yield}`].filter(Boolean).join(' · '),
      headers,
      roots: open,
      steps: recipe.steps.map((s, i) => ({ n: i + 1, text: s.text })),
      engine: S ? 'on-device AI' : 'built-in',
    };
    // The cooking steps the tree is built from (prep/section lines removed), for prompting a model.
    Object.defineProperty(model, 'outline', { value: steps.map((st) => ({ n: st.n, text: st.text })) });
    return model;
  }

  const api = { build, label, ingredientTokens };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tabulate = api;
})(typeof self !== 'undefined' ? self : this);
