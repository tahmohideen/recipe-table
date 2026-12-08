const T=require(require('path').resolve(__dirname,'../extension/tabulate.js')); const g=require('./gold_en.json');
const show=(n,d=0)=>{ if(n.kind==='ing') return console.log('  '.repeat(d)+'- '+n.text.slice(0,50)+(n.unmatched?' [?]':'')); console.log('  '.repeat(d)+'['+n.label+'] s'+n.step); n.children.forEach(c=>show(c,d+1)); };
const pick = process.argv[2]==='multi' ? g.filter(r=>T.build(r).roots.length>1) : g;
let seed=+process.argv[3]||7; const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
for(let i=0;i<+process.argv[4]||0;i++){ const r=pick[Math.floor(rnd()*pick.length)]; const m=T.build(r);
 console.log('\n### '+r.file); r.steps.forEach((s,i)=>console.log(`  ${i+1}. ${s.text.slice(0,140)}`)); console.log(' headers:',m.headers.map(h=>h.slice(0,50))); m.roots.forEach(n=>show(n,1)); }
