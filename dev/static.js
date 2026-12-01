// Value per AP of every gather spot and craft recipe (balance table). Usage: node dev/static.js
const {E,AI,C}=require('./h.js');
const V=C.VALUES;
console.log('GATHER value per AP (base yield 1.4, crude 50% / proper tool 100%):');
for(const [id,D] of Object.entries(C.POIS)){ if(D.kind!=='gather') continue; let v=(V[D.item]||0)*1.4; for(const [k,ch] of Object.entries(D.extra||{})) v+=(V[k]||0)*ch*1.4; const tool=E.TOOL_SKILLS[D.skill]; console.log(' ',id.padEnd(12),D.skill.padEnd(11),'lvl',String(D.lvl).padEnd(3), tool?('crude '+(v*0.5/2).toFixed(2)+' good '+(v/2).toFixed(2)):('no tool '+(v/2).toFixed(2))); }
console.log('CRAFT value added per AP (1 AP per craft):');
const rows=[]; for(const R of C.RECIPES){ const out=Object.entries(R.out).reduce((t,[k,n])=>t+(V[k]||0)*n,0), inp=Object.entries(R.in).reduce((t,[k,n])=>t+(V[k]||0)*n,0); rows.push([R.id,(R.prof.join('/')||'anyone'),R.skill+' '+R.lvl,inp,out,(out-inp)]); }
rows.sort((a,b)=>b[5]-a[5]); for(const r of rows) console.log(' ',r[0].padEnd(18),r[1].padEnd(16),r[2].padEnd(14),'in',String(r[3]).padEnd(5),'out',String(r[4]).padEnd(5),'+',r[5].toFixed(1));
