// Balance simulation: several worlds of AI villagers; prints era timing, wealth and idle by class, market gaps. Usage: SEEDS=a,b,c S=60 node dev/sim.js
const {E,AI,C}=require('./h.js');
const seeds=(process.env.SEEDS||'a,b,c,d,e').split(','), S=+(process.env.S||60);
const W={}, idle={}, eras=[], fedTot=[0,0], made={};
let msZero={}, msHigh={};
for(const seed of seeds){
  let now=Date.now(); const s=E.newWorld('h'+seed,now);
  E.apply(s,{type:'adminAddAI',n:9},now); E.apply(s,{type:'join',name:'R',color:'#000001',cls:'rogue'},now);
  const me=s.order.find(id=>!s.players[id].ai); const orig=E.apply; let act={};
  E.apply=function(st,a,n){const r=orig.call(this,st,a,n); if(['gather','craft','work','fields','fight'].includes(a.type)) act[a.pid]=1; if(a.type==='chooseMeal'&&st.players[a.pid].ai){fedTot[1]++; if(C.ITEMS[a.item].wellFed) fedTot[0]++;} if(a.type==='craft') made[a.recipe]=(made[a.recipe]||0)+(a.times||1); return r;};
  AI.run(s,now); let hamlet=-1, village=-1;
  for(let i=0;i<S;i++){ act={}; now+=1000; try{orig(s,{type:'done',pid:me},now);}catch(e){} AI.run(s,now);
    for(const id of s.order){const p=s.players[id]; if(!p.ai) continue; if(!act[id]) idle[p.cls]=(idle[p.cls]||0)+1; }
    if(hamlet<0&&E.era(s)>=1) hamlet=s.season; if(village<0&&E.era(s)>=2) village=s.season;
    for(const [k,v] of Object.entries(s.mstock)) { if(C.MARKET.stock[k]&&v<1) msZero[k]=(msZero[k]||0)+1; if(C.MARKET.stock[k]&&v>C.MARKET.stock[k]*2.5) msHigh[k]=(msHigh[k]||0)+1; }
  }
  E.apply=orig; eras.push(hamlet+'/'+village);
  for(const id of s.order){const p=s.players[id]; if(!p.ai) continue; const w=Object.entries(p.inv).concat(Object.entries(p.storage)).reduce((t,[k,n])=>t+(C.VALUES[k]||0)*n,0)+(p.house?60:0); (W[p.cls]=W[p.cls]||[]).push(Math.round(w));}
}
const n=seeds.length;
console.log('eras hamlet/village season:',eras.join(' '));
console.log('wealth avg:',Object.entries(W).map(([c,a])=>c+' '+Math.round(a.reduce((x,y)=>x+y,0)/a.length)).join(', '));
console.log('idle % of seasons:',Object.entries(idle).map(([c,v])=>c+' '+Math.round(v/(n*S)*100)).join(', '));
console.log('well-fed % of AI suppers:',Math.round(fedTot[0]/fedTot[1]*100));
console.log('market often empty:',Object.entries(msZero).filter(([k,v])=>v>n*S*0.3).map(([k,v])=>k+' '+Math.round(v/(n*S)*100)+'%').join(', '));
console.log('market overstocked:',Object.entries(msHigh).filter(([k,v])=>v>n*S*0.3).map(([k,v])=>k+' '+Math.round(v/(n*S)*100)+'%').join(', '));
console.log('dishes made:',['meat_pie','fish_pie','honey_cake','fried_fish','stew'].map(k=>k+' '+(made[k]||0)).join(', '));
