// Level generator for Lot Logic (loop mode). Run: node tools/gen.mjs > tools/levels.json
// Rules modelled exactly as in the game:
//  - a car released from the bank matches the first exposed column end of its marque (path order);
//    otherwise it joins the loop (FIFO queue). 5 unmatched cars in the loop = level lost.
//  - a newly exposed end matches the earliest loop car of its marque (cascades).
//  - once a column has emptied it is open: loop cars park in it FIFO (bottom-up slots, up to R),
//    and a parked car is an ordinary column car (an exposed end) from then on.
// Every level is verified solvable by an exhaustive search; difficulty is tuned by how often a
// sensible greedy player wins.
const BK=['audi','bmw','merc','mazda','toyota','ferrari','lambo','porsche','mini','jeep'];
const MODELS={audi:['rs6','r8'],bmw:['m3','x5m'],merc:['g63','s580'],mazda:['mx5','rx7'],toyota:['supra','lc300'],ferrari:['sf90','f296'],lambo:['huracan','urus'],porsche:['p911','taycan'],mini:['cooper','jcw'],jeep:['wrangler','w392']};
const PAINTS={audi:6,bmw:6,merc:5,mazda:5,toyota:5,ferrari:5,lambo:6,porsche:6,mini:5,jeep:6};
const K=5;
// cols, rows, marques, covered column ratio, covered bank ratio, extra bank pairs (must park), greedy win target [lo,hi]
const P=[
 [3,3,3,0,0,0,[.85,1]],[3,4,3,0,0,1,[.75,1]],[4,3,4,0,0,1,[.65,.95]],[4,4,4,.1,0,1,[.55,.9]],[4,4,5,.15,0,2,[.5,.85]],
 [5,3,5,.15,0,2,[.45,.8]],[5,4,5,.2,.05,2,[.4,.75]],[5,4,6,.2,.05,3,[.35,.7]],[5,5,6,.25,.1,3,[.3,.6]],
 [6,5,7,.3,.1,4,[.03,.18]],
 [5,5,6,.25,.1,3,[.3,.55]],[5,5,7,.3,.1,3,[.25,.5]],[6,4,7,.3,.15,4,[.22,.45]],[6,5,7,.3,.15,4,[.2,.4]],[6,5,8,.35,.15,4,[.17,.37]],
 [6,5,8,.35,.2,5,[.14,.33]],[6,5,9,.4,.2,5,[.12,.3]],[6,5,9,.4,.25,5,[.1,.27]],[6,5,10,.45,.25,6,[.08,.24]],
 [6,5,10,.5,.3,6,[.01,.09]]];
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuf=(a,r)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// order in which a car entering at bottom-centre (heading right, anticlockwise on screen) passes column ends
export function endOrder(C){const o=[],m=(C-1)/2;for(let c=0;c<C;c++)if(c>=m)o.push([c,1]);for(let c=C-1;c>=0;c--)o.push([c,0]);for(let c=0;c<C;c++)if(c<m)o.push([c,1]);return o}
// state: cols[c] = [[brand,slot],...] top->bottom, open[c], loop = FIFO brands, p = lane pointers, dead
const clone=st=>({cols:st.cols.map(c=>c.map(x=>x.slice())),open:st.open.slice(),loop:st.loop.slice(),p:st.p.slice(),dead:false});
function expose(L,st,c,s){const a=st.cols[c];if(!a.length)return;const i=s?a.length-1:0,b=a[i][0],j=st.loop.indexOf(b);if(j<0)return;st.loop.splice(j,1);a.splice(i,1);expose(L,st,c,s)}
function settle(L,st){let ch=true;while(ch){ch=false;
  for(let c=0;c<L.C;c++)if(!st.cols[c].length)st.open[c]=true;
  for(let c=0;c<L.C;c++){if(!st.open[c])continue;for(;;){const a=st.cols[c],slot=a.length?a[a.length-1][1]+1:0;if(slot>=L.R||!st.loop.length)break;a.push([st.loop.shift(),slot]);expose(L,st,c,1);ch=true}}}}
export function step(L,st,l){
  const b=L.lanes[l][st.p[l]];if(b===undefined||st.dead)return null;
  const n=clone(st);n.p[l]++;
  let hit=null;for(const[c,s]of L.ord){const a=n.cols[c];if(!a.length)continue;if(a[s?a.length-1:0][0]===b){hit=[c,s];break}}
  if(hit){const[c,s]=hit,a=n.cols[c];a.splice(s?a.length-1:0,1);expose(L,n,c,s)}else n.loop.push(b);
  settle(L,n);if(n.loop.length>=K)n.dead=true;return n;
}
const init=L=>{const st={cols:L.cols.map(c=>c.map((b,k)=>[b,k])),open:L.cols.map(()=>false),loop:[],p:L.lanes.map(()=>0),dead:false};return st};
const key=st=>st.cols.map(c=>c.map(x=>x.join('.')).join(',')).join('/')+'|'+st.open.map(Number).join('')+'|'+st.p.join(',')+'|'+st.loop.join(',');
const won=st=>!st.dead&&!st.loop.length&&st.cols.every(c=>!c.length);
const bankDone=(L,st)=>st.p.every((x,i)=>x>=L.lanes[i].length);
function solvable(L){const seen=new Set();let n=0;
  const dfs=st=>{if(bankDone(L,st))return won(st);const k=key(st);if(seen.has(k))return false;seen.add(k);if(++n>300000)throw 'big';for(let l=0;l<3;l++){const nx=step(L,st,l);if(nx&&!nx.dead&&dfs(nx))return true}return false};
  try{return dfs(init(L))}catch(e){return null}}
function greedyRate(L,r,N=150){let ok=0;for(let t=0;t<N;t++){let st=init(L);
  for(;;){if(bankDone(L,st)){if(won(st))ok++;break}const opts=[];for(let l=0;l<3;l++){const nx=step(L,st,l);if(!nx||nx.dead)continue;opts.push({nx,g:nx.loop.length<=st.loop.length})}
    if(!opts.length)break;const good=opts.filter(o=>o.g);const pool=good.length&&r()<.85?good:opts;st=pool[Math.floor(r()*pool.length)].nx}}
  return ok/N}
function build(li,seed,mix){
  const[C,R,nb,mc,mb,ex]=P[li];const r=rng(seed);
  const brands=shuf(BK.slice(),r).slice(0,nb);
  const cols=Array.from({length:C},()=>Array.from({length:R},()=>brands[Math.floor(r()*nb)]));
  brands.forEach((b,i)=>{cols[i%C][Math.floor(r()*R)]=b});
  // planned clearing order: repeatedly take a random exposed end
  const lo=cols.map(()=>0),hi=cols.map(c=>c.length),seq=[];
  while(seq.length<C*R){const ends=[];for(let c=0;c<C;c++)if(lo[c]<hi[c]){ends.push([c,0]);if(hi[c]-lo[c]>1)ends.push([c,1])}const[c,s]=ends[Math.floor(r()*ends.length)];seq.push(s?cols[c][--hi[c]]:cols[c][lo[c]++])}
  const sw=Math.floor(C*R*(.1+mix*1.6));for(let k=0;k<sw;k++){const i=Math.floor(r()*seq.length),j=Math.min(seq.length-1,i+1+Math.floor(r()*(2+mix*12)));[seq[i],seq[j]]=[seq[j],seq[i]]}
  // extra pairs: two cars of a marque that only match each other, so one has to park in an emptied column
  for(let e=0;e<ex;e++){const b=brands[Math.floor(r()*nb)],n=seq.length;const i=Math.floor(n*(.3+r()*.5));seq.splice(i,0,b);const j=Math.min(seq.length,i+1+Math.floor(r()*(3+mix*8)));seq.splice(j,0,b)}
  const lab=[];seq.forEach((_,i)=>lab.push(i%3));shuf(lab,r);
  const lanes=[[],[],[]];seq.forEach((b,i)=>lanes[lab[i]].push(b));
  return{C,R,cols,lanes,ord:endOrder(C),mc,mb,r};
}
if(process.argv[1].endsWith('gen.mjs')){
const out=[];
for(let li=0;li<P.length;li++){
  const[lo,hi]=P[li][6];let best=null;
  for(let a=0;a<900;a++){const L=build(li,li*100003+a*7919+11,(a%40)/40);const s=solvable(L);if(!s)continue;const g=greedyRate(L,rng(a+5),100);
    const d=g<lo?lo-g:g>hi?g-hi:0;if(!best||d<best.d){best={L,g,d}}if(d===0)break}
  const{L,g}=best,r=L.r;
  const car=(b,hide)=>[b,MODELS[b][Math.floor(r()*2)],Math.floor(r()*PAINTS[b]),hide?1:0];
  const cols=L.cols.map(col=>col.map((b,k)=>car(b,k>0&&k<col.length-1&&r()<L.mc)));
  const lanes=L.lanes.map(ln=>ln.map((b,k)=>car(b,k>0&&r()<L.mb)));
  out.push({C:L.C,R:L.R,K,hard:li===9||li===19?1:0,cols,lanes,g:+g.toFixed(2)});
  console.error(`L${li+1} ${L.C}x${L.R} bank=${L.lanes.flat().length} greedy=${g.toFixed(2)} target=${lo}-${hi}`);
}
console.log(JSON.stringify(out));
}
