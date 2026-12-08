# Recipe Table

A browser extension that turns any recipe page into a single table: ingredients down the left, each step a box spanning the ingredients it combines, flowing right to the finished dish. The format follows the classic Cooking for Engineers recipe layout.

![Recipe Table on a burger recipe](store/assets/screenshot-1-burger.png)

## Install from source (Chrome, Edge, Brave, Arc)
1. Clone this repo.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick the `extension` folder.
3. On a recipe page, click the toolbar icon or press **Alt+Shift+R**.

## Repository layout
| Folder | What's in it |
|---|---|
| `extension/` | The extension. See [extension/README.md](extension/README.md) for how it works. |
| `dev/` | Benchmark and regression tests against ~1,150 real recipe pages, plus `build_store.py`. |
| `store/` | Chrome Web Store package, listing text and images. |

## Development
```sh
git clone --depth 1 https://github.com/hhursev/recipe-scrapers.git   # test corpus (git-ignored)
cd dev && node make_gold.js && node score_struct.js && node t1.js
```
See [dev/README.md](dev/README.md) for the full suite. Run it after any parser change.

Release a store build with `python3 dev/build_store.py`. It writes `store/recipe-table-store.zip`, without the developer-only Claude API mode.

## Privacy
Everything runs locally. See [PRIVACY.md](PRIVACY.md).

## License
Copyright © 2026 Tahir. All rights reserved. The source is public for reference; reuse or redistribution needs permission.
