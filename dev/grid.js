const { chromium } = require('playwright'); const fs=require('fs'); const D='../extension/';
const T=require(D+'tabulate.js'); const d=require('./extracted.json');
const models=d.filter(r=>r.got).map(r=>T.build(r.got));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage(); await p.setContent('<html></html>');
 await p.addScriptTag({content:fs.readFileSync(D+'render.js','utf8')});
 const res=await p.evaluate(ms=>{ let bad=0, ex=[]; for(const m of ms){ const {cells,rows,cols}=window.__RTLayout(m.roots);
   const g=Array.from({length:rows},()=>new Array(cols).fill(0));
   for(const c of cells) for(let r=c.r;r<c.r+c.rs;r++) for(let k=c.c;k<c.c+c.cs;k++){ if(r>=rows||k>=cols){g[0][0]+=9;continue;} g[r][k]++; }
   if(g.some(row=>row.some(v=>v!==1))){bad++; if(ex.length<3) ex.push(m.title);} } return {n:ms.length,bad,ex}; }, models);
 console.log(res); await b.close(); })();
