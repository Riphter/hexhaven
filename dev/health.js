// Health check: 4 worlds, 28 seasons; prints era, idle classes, hunger, broken tools. Usage: node dev/health.js
const {E,AI,C}=require('./h.js');
const seeds=['a','b','c','d'];
for(const seed of seeds){
let now=Date.now();
const s=E.newWorld('h'+seed,now);
E.apply(s,{type:'adminAddAI',n:9},now);
E.apply(s,{type:'join',name:'Riph',color:'#000001',cls:'rogue'},now);
const me=s.order.find(id=>!s.players[id].ai);
const orig=E.apply; const g={};
E.apply=function(st,a,n){ const r=orig.call(this,st,a,n); if(a.type==='gather'&&st.season>=20) g[a.pid]=(g[a.pid]||0)+1; return r;};
AI.run(s,now);
const t0=Date.now();
for(let i=0;i<28;i++){ now+=1000; try{orig(s,{type:'done',pid:me},now);}catch(e){} AI.run(s,now); }
E.apply=orig;
const ais=s.order.map(id=>s.players[id]).filter(p=>p.ai);
console.log(seed,'season',s.season,'ms',Date.now()-t0,'pop',s.village.pop,'era',E.era(s),'stuck',ais.filter(p=>!g[p.id]&&p.cls!=='farmer').map(p=>p.cls).join(','),'hungry',ais.filter(p=>p.hunger).map(p=>p.cls+p.hunger).join(','),'broken',ais.filter(p=>Object.keys(p.inv).some(k=>C.ITEMS[k].broken)).map(p=>p.cls).join(','), 'trades->me',s.trades.filter(t=>t.to===me).length);
}
