// Structural quality of the built-in parser on gold ingredient/step lists.
delete require.cache[require.resolve(require('path').resolve(__dirname,'../extension/tabulate.js'))];
const T = require(require('path').resolve(__dirname,'../extension/tabulate.js'));
const gold = require('./gold_en.json');
let ings=0, unmatched=0, multiRoot=0, noSteps=0, recipesAllMatched=0, cols=0, headerHeavy=0;
const worst=[];
const depth = n => n.kind==='ing'?0:1+Math.max(0,...n.children.map(depth));
const countUn = n => n.kind==='ing' ? (n.unmatched?1:0) : n.children.reduce((s,c)=>s+countUn(c),0);
for (const r of gold) {
  const m = T.build(r);
  const u = m.roots.reduce((s,n)=>s+countUn(n),0);
  ings += r.ingredients.length; unmatched += u;
  if (!u) recipesAllMatched++;
  if (m.roots.length > 1) multiRoot++;
  if (m.roots.every(n=>n.label==='combine' && n.step==null)) noSteps++;
  if (m.headers.length > Math.max(2, r.steps.length/2)) headerHeavy++;
  cols += Math.max(...m.roots.map(depth));
  worst.push([u/r.ingredients.length, r.file]);
}
const pct = x => (100*x/gold.length).toFixed(1)+'%';
console.log(`recipes ${gold.length} | ingredients unmatched ${(100*unmatched/ings).toFixed(1)}% | recipes fully matched ${pct(recipesAllMatched)} | multi-root ${pct(multiRoot)} | no steps ${pct(noSteps)} | header-heavy ${pct(headerHeavy)} | avg depth ${(cols/gold.length).toFixed(1)}`);
if (process.argv[2]) worst.sort((a,b)=>b[0]-a[0]).slice(0,+process.argv[2]).forEach(w=>console.log(w[0].toFixed(2), w[1]));
