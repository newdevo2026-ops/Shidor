// Level generator for Lot Logic. Run: node tools/gen.mjs > tools/levels.json
// Rules, modelled exactly as the game runs them:
//  - each column starts with 1..R-1 identical cars and belongs to that car type (model + paint).
//  - a car released from the bank goes to the column of its type if there is one; otherwise it
//    circles the loop (FIFO queue). 5 cars circling with nowhere to go = level lost.
//  - a column holding R identical cars clears and frees up (also when no car of its type is left).
//  - a free column is taken by the car that entered the loop first; loop cars of the same type
//    follow it in, in loop order.
//  - the level is won when the bank is empty and every column has cleared.
// Each level is checked solvable by exhaustive search, and difficulty is tuned by how often
// a sensible greedy player wins.
const MODELS=['rs6','r8','m3','x5m','g63','s580','mx5','rx7','supra','lc300','sf90','f296','huracan','urus','p911','taycan','cooper','jcw','wrangler','w392'];
const BRAND=m=>({rs6:'audi',r8:'audi',m3:'bmw',x5m:'bmw',g63:'merc',s580:'merc',mx5:'mazda',rx7:'mazda',supra:'toyota',lc300:'toyota',sf90:'ferrari',f296:'ferrari',huracan:'lambo',urus:'lambo',p911:'porsche',taycan:'porsche',cooper:'mini',jcw:'mini',wrangler:'jeep',w392:'jeep'})[m];
const PAINTS={audi:6,bmw:6,merc:5,mazda:5,toyota:5,ferrari:5,lambo:6,porsche:6,mini:5,jeep:6};
const K=5;
// columns, depth, car types, types with a double batch, allow two models of one marque, covered bank ratio, greedy win target
const P=[
 [3,3,4,0,0,0,[.85,1]],[3,3,5,0,0,0,[.75,1]],[3,4,5,0,0,0,[.65,.95]],[4,4,6,0,0,.05,[.55,.9]],[4,4,7,0,0,.05,[.5,.85]],
 [3,4,7,0,0,.1,[.45,.8]],[4,5,7,0,0,.1,[.4,.75]],[4,5,8,0,1,.1,[.35,.7]],[4,5,8,1,1,.15,[.3,.6]],
 [4,5,10,0,1,.2,[.03,.18]],
 [4,5,9,0,1,.15,[.3,.55]],[4,5,9,1,1,.15,[.25,.5]],[3,5,8,0,1,.2,[.22,.45]],[4,5,10,0,1,.2,[.2,.4]],[4,5,10,1,1,.2,[.17,.37]],
 [4,5,11,0,1,.25,[.14,.33]],[3,5,9,1,1,.25,[.12,.3]],[4,5,11,1,1,.25,[.1,.27]],[4,5,12,0,1,.3,[.08,.24]],
 [4,5,12,1,1,.3,[.01,.09]]];
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuf=(a,r)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// state: ct[c] type or -1, cn[c] count, loop FIFO of types, p lane pointers
const clone=s=>({ct:s.ct.slice(),cn:s.cn.slice(),loop:s.loop.slice(),p:s.p.slice(),dead:false});
function remaining(L,s,t){let n=0;for(let l=0;l<3;l++)for(let i=s.p[l];i<L.lanes[l].length;i++)if(L.lanes[l][i]===t)n++;for(const x of s.loop)if(x===t)n++;return n}
export function settle(L,s){let ch=true;while(ch){ch=false;
  for(let c=0;c<L.C;c++){const t=s.ct[c];if(t>=0&&(s.cn[c]>=L.R||remaining(L,s,t)===0)){s.ct[c]=-1;s.cn[c]=0;ch=true}}
  for(let c=0;c<L.C;c++){if(s.ct[c]>=0)continue;if(!s.loop.length)break;const t=s.loop.shift();s.ct[c]=t;s.cn[c]=1;let i;while(s.cn[c]<L.R&&(i=s.loop.indexOf(t))>=0){s.loop.splice(i,1);s.cn[c]++}ch=true}}}
export function step(L,s,l){
  const t=L.lanes[l][s.p[l]];if(t===undefined||s.dead)return null;
  const n=clone(s);n.p[l]++;
  const c=n.ct.indexOf(t);if(c>=0)n.cn[c]++;else n.loop.push(t);
  settle(L,n);if(n.loop.length>=K)n.dead=true;return n;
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
function build(li,seed,mix){
  const[C,R,nt,dbl,same,mb]=P[li];const r=rng(seed);
  // pick car types: whole marques first (so look-alike siblings only appear where allowed)
  let models;
  if(same){models=shuf(MODELS.slice(),r).slice(0,nt)}
  else{const seenB=new Set();models=[];for(const m of shuf(MODELS.slice(),r)){if(seenB.has(BRAND(m)))continue;seenB.add(BRAND(m));models.push(m);if(models.length===nt)break}}
  const types=models.map(m=>({m,b:BRAND(m),p:Math.floor(r()*PAINTS[BRAND(m)])}));
  // the first C types already stand in the columns; the bank completes them
  const init=types.slice(0,C).map((_,c)=>[c,1+Math.floor(r()*(R-1))]);
  const cnt=types.map((_,i)=>(i<C?R-init[i][1]:R)+(i>=nt-dbl?R:0));
  // start from batches in random order, then scramble by `mix`
  const order=shuf(types.map((_,i)=>i),r);const seq=[];for(const i of order)for(let k=0;k<cnt[i];k++)seq.push(i);
  const sw=Math.floor(seq.length*(.2+mix*2.2));for(let k=0;k<sw;k++){const i=Math.floor(r()*seq.length),j=Math.min(seq.length-1,i+1+Math.floor(r()*(2+mix*16)));[seq[i],seq[j]]=[seq[j],seq[i]]}
  const lab=seq.map((_,i)=>i%3);shuf(lab,r);
  const lanes=[[],[],[]];seq.forEach((t,i)=>lanes[lab[i]].push(t));
  return{C,R,types,init,lanes,mb,r};
}
if(process.argv[1].endsWith('gen.mjs')){
const out=[];
for(let li=0;li<P.length;li++){
  const[lo,hi]=P[li][6];let best=null;
  for(let a=0;a<700;a++){const L=build(li,li*100003+a*7919+11,(a%40)/40);if(!solve(L))continue;const g=greedyRate(L,rng(a+5));
    const d=g<lo?lo-g:g>hi?g-hi:0;if(!best||d<best.d)best={L,g,d};if(d===0)break}
  const{L,g}=best,r=L.r;
  const lanes=L.lanes.map(ln=>ln.map((t,k)=>{const T=L.types[t];return[T.b,T.m,T.p,k>0&&r()<L.mb?1:0]}));
  const cols=L.init.map(([t,n])=>{const T=L.types[t];return[T.b,T.m,T.p,n]});
  out.push({C:L.C,R:L.R,K,hard:li===9||li===19?1:0,cols,lanes,g:+g.toFixed(2)});
  console.error(`L${li+1} ${L.C}x${L.R} types=${L.types.length} cars=${L.lanes.flat().length} greedy=${g.toFixed(2)} target=${lo}-${hi}`);
}
console.log(JSON.stringify(out));
}
