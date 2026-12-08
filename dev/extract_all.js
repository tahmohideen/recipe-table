// Runs extract.js on every saved page (site scripts disabled) and stores results.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = '../recipe-scrapers/tests/test_data';
const EXTRACT = fs.readFileSync('../extension/extract.js', 'utf8');
const files = [];
for (const site of fs.readdirSync(ROOT)) for (const f of fs.readdirSync(path.join(ROOT, site)))
  if (f.endsWith('.testhtml')) files.push(path.join(ROOT, site, f));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ javaScriptEnabled: false });
  await ctx.route('**/*', r => r.abort());
  const out = [];
  const N = 6; let i = 0;
  async function worker() {
    const p = await ctx.newPage();
    while (i < files.length) {
      const f = files[i++];
      const jf = f.replace('.testhtml', '.json'); if (!fs.existsSync(jf)) continue;
      const exp = JSON.parse(fs.readFileSync(jf, 'utf8'));
      let got = null, err = null;
      try {
        await p.setContent(fs.readFileSync(f, 'utf8'), { waitUntil: 'domcontentloaded', timeout: 15000 });
        got = await p.evaluate(EXTRACT);
      } catch (e) { err = e.message.slice(0, 120); }
      out.push({ file: path.relative(ROOT, f), exp: { title: exp.title, ingredients: exp.ingredients, steps: exp.instructions_list }, got, err });
    }
  }
  await Promise.all(Array.from({ length: N }, worker));
  fs.writeFileSync('extracted.json', JSON.stringify(out));
  await b.close();
  console.log('done', out.length);
})();
