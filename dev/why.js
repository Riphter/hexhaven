// Why does one class sit idle? Prints, per seed, the seasons where it did no work and its state. Usage: CL=hunter node dev/why.js
const {E,AI,C}=require('./h.js');
const CL=process.env.CL||'hunter';
for(const seed of ['a','b','c','d','e','f']){
let now=Date.now();
const s=E.newWorld('h'+seed,now);
E.apply(s,{type:'adminAddAI',n:9},now);
E.apply(s,{type:'join',name:'Riph',color:'#000001',cls:'rogue'},now);
const me=s.order.find(id=>!s.players[id].ai);
const X=s.order.map(id=>s.players[id]).find(p=>p.cls===CL);
const orig=E.apply; let acts={};
E.apply=function(st,a,n){ const r=orig.call(this,st,a,n); if(a.pid===X.id) acts[a.type]=(acts[a.type]||0)+1; return r;};
AI.run(s,now); let line=[];
for(let i=0;i<30;i++){ acts={}; const hp=X.hp, mh=E.maxHp(X); now+=1000; try{orig(s,{type:'done',pid:me},now);}catch(e){} AI.run(s,now); if(!acts.gather&&!acts.craft&&!acts.work&&!acts.fields) line.push('S'+s.season+'['+X.hp+'/'+E.maxHp(X)+' ap'+X.ap+' tools:'+Object.keys(X.inv).filter(k=>C.ITEMS[k].tool||C.ITEMS[k].broken).join('+')+' arr'+((X.inv.crude_arrow||0)+(X.storage.crude_arrow||0))+'/'+((X.inv.fletched_arrow||0)+(X.storage.fletched_arrow||0))+' wood'+((X.inv.wood||0)+(X.storage.wood||0))+' meat'+((X.inv.raw_meat||0)+(X.storage.raw_meat||0))+' invArr'+(X.inv.crude_arrow||0)+' pos'+(X.pos===s.village.pos?'V':X.pos)+' '+Object.keys(acts).join(',')+']'); }
E.apply=orig; console.log(seed, line.join(' '));
}
