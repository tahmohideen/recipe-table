const d = require('./extracted.json');
let found=0, ingOK=0, stepOK=0, bySrc={}, miss=[], ingBad=[], stepBad=[];
const expSteps = e => e.steps.length;
for (const r of d) {
  if (!r.exp.ingredients.length) continue;
  if (!r.got) { miss.push(r.file); continue; }
  found++; bySrc[r.got.source]=(bySrc[r.got.source]||0)+1;
  if (r.got.ingredients.length === r.exp.ingredients.length) ingOK++; else ingBad.push([r.file, r.got.ingredients.length, r.exp.ingredients.length]);
  const gs=r.got.steps.length, es=expSteps(r.exp);
  if (Math.abs(gs-es) <= Math.max(1, es*0.2)) stepOK++; else stepBad.push([r.file, gs, es]);
}
const tot = d.filter(r=>r.exp.ingredients.length).length;
console.log({tot, found, ingOK, stepOK, bySrc, errors: d.filter(r=>r.err).length});
console.log('MISSING sample', miss.slice(0,25));
console.log('ING mismatch sample', ingBad.slice(0,12));
console.log('STEP mismatch sample', stepBad.slice(0,12));
