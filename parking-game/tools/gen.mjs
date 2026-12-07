// Level generator for Lot Logic. Run: node tools/gen.mjs > tools/levels.json
// Rules, modelled exactly as the game runs them:
//  - each column starts with 1..R-1 identical cars and belongs to that car type (model + paint).
//  - a car released from the bank goes to the column of its type if there is one; otherwise it
//    circles the loop (FIFO queue). 5 cars circling with nowhere to go = level lost.
//  - a column holding R identical cars clears and frees up (also when no car of its type is left).
//  - a free column is taken by the car that entered the loop first; loop cars of the same type
//    follow it in, in loop order.
//  - linked cars in the bank (2-3 in a row) leave together; they need room in the loop for all
//    of them, as if none found a column.
//  - the level is won when the bank is empty and every column has cleared.
// Each level is checked solvable by exhaustive search, and difficulty is tuned by how often
// a sensible greedy player wins.
const MODELS=['rs6','r8','m3','x5m','g63','s580','mx5','rx7','supra','lc300','sf90','f296','huracan','urus','p911','taycan','cooper','jcw','wrangler','w392'];
const BRAND=m=>({rs6:'audi',r8:'audi',m3:'bmw',x5m:'bmw',g63:'merc',s580:'merc',mx5:'mazda',rx7:'mazda',supra:'toyota',lc300:'toyota',sf90:'ferrari',f296:'ferrari',huracan:'lambo',urus:'lambo',p911:'porsche',taycan:'porsche',cooper:'mini',jcw:'mini',wrangler:'jeep',w392:'jeep'})[m];
const HEX={"audi": ["#8a8d8f", "#4b4e52", "#e7e8e7", "#141618", "#a51b1f", "#1d3f8f"], "bmw": ["#0f5a3f", "#8d9297", "#1b4fa8", "#e3bd1d", "#16181b", "#ecedeb"], "merc": ["#17191c", "#eeeeec", "#6d7174", "#7a1520", "#1d4a3a"], "mazda": ["#9e0f1a", "#5f6366", "#ededea", "#7d8487", "#1d2c4a"], "toyota": ["#a3151d", "#e4c11b", "#ecedec", "#55595d", "#6b5a44"], "ferrari": ["#c4121b", "#efbd10", "#1f3478", "#efeee8", "#7d8186"], "lambo": ["#68b81b", "#ec6a10", "#f2bd12", "#1c48a8", "#131313", "#4b2a6b"], "porsche": ["#a9adb1", "#c11b1f", "#eec31c", "#1fa3c9", "#cfcdc6", "#4fa63a"], "mini": ["#b3121b", "#193a2b", "#4e90bf", "#eae9e3", "#141518"], "jeep": ["#b11c22", "#4e5640", "#1f73b5", "#4d5054", "#ededed", "#9fca2a"]};
const PAINTS=Object.fromEntries(Object.entries(HEX).map(([b,a])=>[b,a.length]));
// two car types of one marque must never look alike: their paints must be clearly different
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const near=(b,p,q)=>{const a=rgb(HEX[b][p]),c=rgb(HEX[b][q]);return Math.hypot(a[0]-c[0],a[1]-c[1],a[2]-c[2])<150};
const K=5;
// columns, depth, car types, types with a double batch, allow two models of one marque, covered bank ratio,
// win rate target for a player who only sees the screen (see smartRate), [linked-group rate, largest group]
let P=[
 [3,3,4,0,0,0,[.95,1]],[3,3,5,0,0,0,[.9,1]],[3,4,5,0,0,0,[.85,1]],[4,4,6,0,0,.05,[.8,1]],[4,4,7,0,0,.05,[.75,.97]],
 [3,4,7,0,0,.08,[.7,.95]],[4,5,7,0,0,.08,[.7,.92]],[4,5,8,0,1,.1,[.65,.9]],[4,5,8,1,1,.1,[.6,.85]],
 [4,5,9,0,1,.12,[.3,.45]],
 [4,5,8,0,1,.1,[.6,.85]],[4,5,9,0,1,.12,[.58,.82]],[3,5,7,0,1,.12,[.55,.8]],[4,5,9,1,1,.12,[.52,.78]],[4,5,10,0,1,.15,[.5,.75]],
 [4,5,10,1,1,.15,[.48,.72]],[3,5,8,1,1,.15,[.45,.7]],[4,5,10,1,1,.18,[.42,.67]],[4,5,11,0,1,.18,[.4,.65]],
 [4,5,11,1,1,.2,[.25,.4]]];
// levels 21-100: ten-level regions, the last level of each is hard; difficulty keeps rising slowly
for(let li=20;li<100;li++){const d=(li-20)/79,j=li%10,hard=j===9;
  const C=hard?4:[4,4,3,4,5,4,3,4,5][j];
  const nt=Math.min(14,9+Math.round(3*d)+(C===5?1:0)-(C===3?2:0)+(hard?1:0));
  const dbl=Math.min(2,1+Math.floor(1.6*d)+(hard?1:0)),mb=+(.15+.17*d+(hard?.03:0)).toFixed(2);
  const c=hard?.36-.14*d:.62-.27*d+(4.5-j)*.015,w=hard?.06:.1;
  // deeper columns (6) from region 5; linked cars from region 3, groups of three from about level 50
  const R=li>=40&&(hard||j%3===1)?6:5,C2=R===6?Math.min(C,4):C;
  P.push([C2,R,nt,dbl,1,mb,[+(c-w).toFixed(2),+(c+w).toFixed(2)],[+(.12+.25*d).toFixed(2),d<.35?2:3]])}
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuf=(a,r)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// state: ct[c] type or -1, cn[c] count, loop FIFO of types, p lane pointers
const clone=s=>({ct:s.ct.slice(),cn:s.cn.slice(),loop:s.loop.slice(),p:s.p.slice(),dead:false});
function remaining(L,s,t){let n=0;for(let l=0;l<3;l++)for(let i=s.p[l];i<L.lanes[l].length;i++)if(L.lanes[l][i]===t)n++;for(const x of s.loop)if(x===t)n++;return n}
export function settle(L,s){let ch=true;while(ch){ch=false;
  for(let c=0;c<L.C;c++){const t=s.ct[c];if(t>=0&&(s.cn[c]>=L.R||remaining(L,s,t)===0)){s.ct[c]=-1;s.cn[c]=0;ch=true}}
  for(let c=0;c<L.C;c++){if(s.ct[c]>=0)continue;if(!s.loop.length)break;const t=s.loop.shift();s.ct[c]=t;s.cn[c]=1;let i;while(s.cn[c]<L.R&&(i=s.loop.indexOf(t))>=0){s.loop.splice(i,1);s.cn[c]++}ch=true}}}
export function groupSize(L,l,i){let g=1;const lk=L.link&&L.link[l];while(lk&&lk[i+g-1]&&i+g<L.lanes[l].length)g++;return g}
export function step(L,s,l){
  if(s.p[l]>=L.lanes[l].length||s.dead)return null;
  const g=groupSize(L,l,s.p[l]);if(s.loop.length+g>K)return null;
  const n=clone(s);
  for(let k=0;k<g;k++){const t=L.lanes[l][n.p[l]];n.p[l]++;
    const c=n.ct.indexOf(t);if(c>=0)n.cn[c]++;else n.loop.push(t);
    settle(L,n)}
  if(n.loop.length>=K)n.dead=true;return n;
}
export const init=L=>({ct:L.init.map(x=>x[0]),cn:L.init.map(x=>x[1]),loop:[],p:[0,0,0],dead:false});
const key=s=>s.ct.join(',')+'|'+s.cn.join(',')+'|'+s.p.join(',')+'|'+s.loop.join(',');
export const bankDone=(L,s)=>s.p.every((x,i)=>x>=L.lanes[i].length);
export const won=(L,s)=>bankDone(L,s)&&!s.dead&&!s.loop.length&&s.ct.every(t=>t<0);
export function solve(L,limit=300000){const seen=new Set(),path=[];let n=0;
  const dfs=s=>{if(bankDone(L,s))return won(L,s);const k=key(s);if(seen.has(k))return false;seen.add(k);if(++n>limit)throw 'big';
    for(let l=0;l<3;l++){const nx=step(L,s,l);if(nx&&!nx.dead){path.push(l);if(dfs(nx))return true;path.pop()}}return false};
  try{return dfs(init(L))?path:null}catch(e){return null}}
function greedyRate(L,r,N=120){let ok=0;for(let t=0;t<N;t++){let s=init(L);
  for(;;){if(bankDone(L,s)){if(won(L,s))ok++;break}const opts=[];for(let l=0;l<3;l++){const nx=step(L,s,l);if(!nx||nx.dead)continue;opts.push({nx,g:nx.loop.length<=s.loop.length})}
    if(!opts.length)break;const good=opts.filter(o=>o.g);const pool=good.length&&r()<.85?good:opts;s=pool[Math.floor(r()*pool.length)].nx}}
  return ok/N}
// A player who sees only what is on screen: the first VIS cars of each lane, covered cars unknown
// (a lane's front car is always uncovered). Looks a few releases ahead using only known cars.
const VIS=4;
function evalS(L,s){if(s.dead)return -1e9;if(won(L,s))return 1e9;return 2*s.p.reduce((a,x)=>a+x,0)-8*s.loop.length+s.cn.reduce((a,x)=>a+x,0)*.5}
function look(L,s,root,d){const base=evalS(L,s);if(d===0||s.dead||bankDone(L,s))return base;let best=-1e18;
  for(let l=0;l<3;l++){const i=s.p[l];if(i>=L.lanes[l].length||i>=root[l]+VIS||(L.hide[l][i]&&i!==root[l]))continue;const nx=step(L,s,l);if(!nx)continue;best=Math.max(best,look(L,nx,root,d-1))}
  return best===-1e18?base:Math.max(best,base-20)}
export function smartRate(L,r,N=40,depth=3){let ok=0;for(let t=0;t<N;t++){let s=init(L);
  for(;;){if(bankDone(L,s)){if(won(L,s))ok++;break}const opts=[];
    for(let l=0;l<3;l++){const nx=step(L,s,l);if(!nx||nx.dead)continue;opts.push({nx,v:look(L,nx,s.p,depth-1)+r()*3})}
    if(!opts.length)break;opts.sort((a,b)=>b.v-a.v);s=(r()<.08&&opts.length>1?opts[1]:opts[0]).nx}}
  return ok/N}
function build(li,seed,mix){
  const[C,R,nt,dbl,same,mb]=P[li];const r=rng(seed);
  // pick car types: whole marques first (so look-alike siblings only appear where allowed)
  let models;
  if(same){models=shuf(MODELS.slice(),r).slice(0,nt)}
  else{const seenB=new Set();models=[];for(const m of shuf(MODELS.slice(),r)){if(seenB.has(BRAND(m)))continue;seenB.add(BRAND(m));models.push(m);if(models.length===nt)break}}
  const types=[];for(const m of models){const b=BRAND(m),n=PAINTS[b];let p=Math.floor(r()*n);
    for(let k=0;k<n&&types.some(t=>t.b===b&&near(b,t.p,p));k++)p=(p+1)%n;
    types.push({m,b,p})}
  // the first C types already stand in the columns; the bank completes them
  const init=types.slice(0,C).map((_,c)=>[c,1+Math.floor(r()*(R-1))]);
  const cnt=types.map((_,i)=>(i<C?R-init[i][1]:R)+(i>=nt-dbl?R:0));
  // start from batches in random order, then scramble by `mix`
  const order=shuf(types.map((_,i)=>i),r);const seq=[];for(const i of order)for(let k=0;k<cnt[i];k++)seq.push(i);
  const sw=Math.floor(seq.length*(.2+mix*2.2));for(let k=0;k<sw;k++){const i=Math.floor(r()*seq.length),j=Math.min(seq.length-1,i+1+Math.floor(r()*(2+mix*16)));[seq[i],seq[j]]=[seq[j],seq[i]]}
  const lab=seq.map((_,i)=>i%3);shuf(lab,r);
  const lanes=[[],[],[]];seq.forEach((t,i)=>lanes[lab[i]].push(t));
  const hide=lanes.map(ln=>ln.map((_,k)=>k>0&&r()<mb));
  const[lr,mg]=P[li][7]||[0,1],link=lanes.map(ln=>ln.map(()=>false));
  if(lr>0)lanes.forEach((ln,l)=>{for(let i=0;i<ln.length;){if(r()<lr){const g=Math.min(ln.length-i,mg>2&&r()<.35?3:2);for(let k=0;k<g-1;k++)link[l][i+k]=true;i+=g}else i++}});
  return{C,R,types,init,lanes,hide,link,mb,r};
}
if(process.argv[1].endsWith('gen.mjs')){
const out=[];
for(let li=0;li<P.length;li++){
  const[lo,hi]=P[li][6];let best=null;
  for(let a=0;a<(li<20?600:260);a++){const L=build(li,li*100003+a*7919+11,(a%40)/40);const g=smartRate(L,rng(a+5));if(g===0)continue;
    const d=g<lo?lo-g:g>hi?g-hi:0;if(!best||d<best.d)best={L,g,d};if(d===0)break}
  const{L,g}=best,r=L.r;
  const lanes=L.lanes.map((ln,l)=>ln.map((t,k)=>{const T=L.types[t];return[T.b,T.m,T.p,L.hide[l][k]?1:0,L.link[l][k]?1:0]}));
  const cols=L.init.map(([t,n])=>{const T=L.types[t];return[T.b,T.m,T.p,n]});
  out.push({C:L.C,R:L.R,K,hard:li%10===9?1:0,cols,lanes,g:+g.toFixed(2)});
  console.error(`L${li+1} ${L.C}x${L.R} links=${L.link.flat().filter(Boolean).length} types=${L.types.length} cars=${L.lanes.flat().length} fair-player wins=${g.toFixed(2)} target=${lo}-${hi}`);
}
console.log(JSON.stringify(out));
}
