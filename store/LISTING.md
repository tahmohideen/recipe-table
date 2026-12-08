# Chrome Web Store submission sheet

Upload: `store/recipe-table-store.zip` (build with `python3 dev/build_store.py`)

## Store listing tab

**Name:** Recipe Table

**Summary** (132 characters max):
> See any recipe as one clear table: ingredients on the left, steps flowing right. Skip the scrolling, cook from a single view.

**Category:** Lifestyle (or Productivity)

**Language:** English

**Description:**
> Recipe pages bury the recipe under paragraphs, then make you scroll between the ingredient list and the steps. Recipe Table shows the whole recipe as one table, in the format engineers and cooks have loved for years:
>
> • Ingredients down the left side
> • Each step is a box spanning the ingredients it combines
> • Steps flow left to right into the finished dish
> • Separate parts (a sauce, toppings, a crust) branch off and join where the recipe brings them together
>
> HOW TO USE
> Open any recipe page and click the Recipe Table button (or press Alt+Shift+R). Click a step to highlight its ingredients and see the original instruction. Print the table for the kitchen.
>
> FIX ANYTHING
> If an ingredient lands in the wrong step, drag it to the right one. Your fix is remembered for that page.
>
> PRIVATE BY DESIGN
> Everything runs in your browser. No accounts, no tracking, no data sent anywhere. The extension only reads the page when you click it.
>
> Works on most recipe sites, including any site that publishes standard recipe data (which is nearly all of the big ones). Tested on 1,000+ real recipe pages.
>
> Optional: on supported computers, Chrome's free built-in AI model can refine the table. It also runs entirely on your device.

**Graphics:**
- Icon: `extension/icons/128.png`
- Screenshots (1280×800): `store/assets/screenshot-1-burger.png`, `store/assets/screenshot-2-highlight.png`
- Small promo tile (440×280): `store/assets/promo-small-440x280.png`

## Privacy practices tab

**Single purpose:**
> Display the recipe on the current web page as a structured table of ingredients and steps.

**Permission justifications:**
- **activeTab:** Needed to read the recipe on the page the user is viewing, only after they click the extension's button.
- **scripting:** Needed to run the recipe reader on that page and draw the table overlay on it.
- **storage:** Stores the user's display mode and any corrections they make to a table, locally in the browser.

**Remote code:** No, I am not using remote code. (All code ships in the package.)

**Data usage:** check **none** of the data types. The extension does not collect or transmit user data.

Certify all three: not sold to third parties; not used for purposes unrelated to the single purpose; not used for creditworthiness or lending.

**Privacy policy URL:** link to `PRIVACY.md` on GitHub, e.g. `https://github.com/<you>/recipe-table/blob/main/PRIVACY.md`

## Distribution tab

**Visibility:** Unlisted for the first round of testers (installable only via the link), then Public.

**Regions:** All regions.
