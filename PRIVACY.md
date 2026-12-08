# Recipe Table: Privacy Policy

*Last updated: December 7, 2026*

Recipe Table turns the recipe on the page you're viewing into a table. It is built to work without collecting anything about you.

## What the extension does with data

- **Recipe content:** When you click the Recipe Table button, the extension reads the recipe (title, ingredients, steps) from the current tab and builds the table **on your device**. The recipe is not sent anywhere.
- **Your edits and settings:** If you drag an ingredient to a different step, that correction is saved in your browser's local extension storage (keyed by the page address), so the table looks the same next time. Your chosen mode is stored the same way. This data stays in your browser. Uninstalling the extension deletes it.
- **On-device AI (optional, off by default):** If you turn on "On-device AI", the recipe text is processed by the AI model built into Chrome, which runs locally on your computer. Recipe Table does not send it anywhere.

## What the extension does not do

- It does not collect, transmit, sell or share personal information.
- It does not use analytics, tracking, cookies or advertising.
- It runs only on the tab where you click its button, and only when you click it. It does not read your other tabs or your browsing history.

## Permissions

- **activeTab:** read the recipe on the current tab, only after you click the button.
- **scripting:** draw the table on that page.
- **storage:** remember your settings and table corrections locally.

## Developer version

The source code on GitHub includes an optional "Claude API" mode that is **not** part of the Chrome Web Store version. If you build the extension yourself and enable it, recipe text is sent to Anthropic's API using an API key you provide, under Anthropic's own terms.

## Contact

Questions or concerns: open an issue on the project's GitHub page.
