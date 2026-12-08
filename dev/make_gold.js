const fs=require('fs'), path=require('path'); const R=path.resolve(__dirname,'../recipe-scrapers/tests/test_data')+'/';
const out=[];
for(const site of fs.readdirSync(R)) for(const f of fs.readdirSync(R+site)) if(f.endsWith('.json')){
  const j=JSON.parse(fs.readFileSync(R+site+'/'+f,'utf8'));
  if(!(j.language||'').toLowerCase().startsWith('en') || !j.ingredients?.length || !j.instructions_list?.length) continue;
  const ingredients = Array.isArray(j.ingredients) ? j.ingredients : String(j.ingredients).split('\n').filter(Boolean);
  out.push({file:site+'/'+f,title:j.title,ingredients,steps:j.instructions_list.map(t=>({text:t}))});
}
fs.writeFileSync(path.join(__dirname,'gold_en.json'),JSON.stringify(out)); console.log(out.length,'english recipes');
