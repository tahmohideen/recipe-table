# Recipe Table dev / benchmark

Regression suite for the built-in parser, using the recipe-scrapers test corpus.

```sh
# next to the extension folder:
git clone --depth 1 https://github.com/hhursev/recipe-scrapers.git
npm i -g playwright && npx playwright install chromium
cd recipe-table-dev
node extract_all.js        # run extract.js on all saved pages -> extracted.json
node score_extract.js      # how often the recipe is found / counts match
node make_gold.js          # English gold ingredients+steps -> gold_en.json
node score_struct.js 20    # parser quality, plus the 20 worst recipes
node show.js all 7 5       # print 5 random trees (seed 7) for eyeballing
node show.js multi 7 5     # print recipes that end with several roots
node grid.js               # check every table lays out as a valid grid
node t1.js                 # hand-written cases (brownies, cookies, pasta, burgers)
```

Baseline at hand-off: extraction found 92% of 1,155 pages; structure on 915 English recipes: unmatched 1.8%, fully matched 88.9%, multi-root 6.7%, grid valid 100%.
Multi-root went up on purpose: steps no longer chain by default, so separate components a recipe never explicitly combines (a glaze, a side sauce) stay separate instead of being wrongly chained. Check `node show.js multi` when it moves.
