# Recipe Table

Browser extension that turns a recipe page into a Cooking-for-Engineers style table: ingredients down the left, each step a box spanning the ingredients it combines, flowing right to the final step.

## Install (Chrome, Edge, Brave, Arc)
1. Open `chrome://extensions`, turn on **Developer mode**.
2. **Load unpacked** → pick this `extension` folder.
3. On a recipe page, click the toolbar icon (or press **Alt+Shift+R**).

Firefox: `about:debugging` → This Firefox → Load Temporary Add-on → pick `manifest.json`. (Firefox uses the built-in parser; on-device AI is Chrome-only.)

## Using it
- The table opens over the page. Click a step to highlight its ingredients and its original instruction. Press Esc or click outside to close.
- **Drag an ingredient onto a different step** to fix a mistake. Fixes are saved for that page; **Reset** undoes them.
- Ingredients marked **?** couldn't be matched to a step.
- **Print** opens a clean printable copy.

## Structure modes (popup)
- **Built-in (default):** instant, offline, works everywhere. Tested on 900+ real recipes.
- **On-device AI (experimental):** the built-in table appears immediately, then gets refined by Chrome's free on-device model (Gemini Nano) if the browser supports it, otherwise the built-in parser. The first time, the popup offers a one-time model download. The model runs locally; nothing leaves the machine. It requires desktop Chrome 138+ and decent hardware (Google lists roughly 22 GB free disk, plus either a GPU with more than 4 GB VRAM or 16 GB RAM).
- **Claude API:** optional, uses your own Anthropic key (Settings).

## How it works
- `extract.js` reads the recipe from schema.org JSON-LD and tolerates the broken JSON many sites ship. If that's missing, it falls back to recipe-plugin markup (WP Recipe Maker, Tasty, Mediavine, microdata), then to the lists under "Ingredients" / "Instructions" headings.
- `tabulate.js` builds the tree:
  - Preheat and pan-prep clauses become header rows.
  - Section titles ("Whipped Cream", "To Assemble") split the recipe into components, which become separate branches joined at assembly.
  - Each ingredient goes to the step that names the most words of it. Repeated ingredients take successive steps. Unnamed ones ("all the dry ingredients", "remaining toppings") are placed using ingredient-list order.
  - A step builds on the results it refers to (by ingredient name, a product like "the patties" / "the crust", "the meat", or "dry ingredients" / "the dough"). A step with new ingredients only continues the current line of work when it says so ("add", "stir in", "pour over", "season"...); otherwise it starts its own branch.
  - Recipe-card sections ("Burger Sauce", "Assemble") and steps that do two separate jobs are split into their own branches.
  - Knife prep of fresh ingredients ("shred the lettuce") is a side branch that only joins when it's mentioned or at assembly.
- `nano.js` asks the on-device model only for the structure (ingredient → step, step → earlier steps). It validates the answer and passes it to `tabulate.js` as an override, so labels and layout stay deterministic. If the answer looks wrong, the built-in result is used.
- `render.js` lays the tree out on a grid (rowspan/colspan) inside a shadow-DOM overlay.

Permissions: `activeTab` + `scripting` (runs only on the tab you click, when you click), `storage` (settings and saved fixes). `api.anthropic.com` is contacted only in Claude API mode.

## Measured quality (built-in parser)
Tested on the recipe-scrapers test corpus (1,155 saved pages from 659 sites; 915 English recipes for structure):
- Recipe found on the page: 92%
- Ingredients not matched to a step: 1.8%
- Recipes with every ingredient matched: 89%
- Tables with a valid grid layout: 100% (1,059 of 1,059)

The `dev` folder has the scripts to re-run this. See its README.
