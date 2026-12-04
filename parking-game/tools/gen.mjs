// Level generator for Lot Logic (loop mode). Run: node tools/gen.mjs > levels.json
// Builds each level from a planned clearing order, verifies it with an exhaustive solver,
// and tunes difficulty by how often a sensible greedy player succeeds.
const BK=['audi','bmw','merc','mazda','toyota','ferrari','lambo','porsche','mini','jeep'];
const MODELS={audi:['rs6','r8'],bmw:['m3','x5m'],merc:['g63','s580'],mazda:['mx5','rx7'],toyota:['supra','lc300'],ferrari:['sf90','f296'],lambo:['huracan','urus'],porsche:['p911','taycan'],mini:['cooper','jcw'],jeep:['wrangler','w392']};
const PAINTS={audi:6,bmw:6,merc:5,mazda:5,toyota:5,ferrari:5,lambo:6,porsche:6,mini:5,jeep:6};
// cols, rows, brands, loop capacity, covered column ratio, covered bank ratio, target greedy success [lo,hi]
const P=[
 [3,3,3,5,0,0,[.85,1]],[3,4,3,5,0,0,[.75,1]],[4,3,4,5,0,0,[.65,.95]],[4,4,4,5,.1,0,[.55,.9]],[4,4,5,4,.15,0,[.5,.85]],
 [5,3,5,4,.15,0,[.45,.8]],[5,4,5,4,.2,.05,[.4,.75]],[5,4,6,4,.2,.05,[.35,.7]],[5,5,6,4,.25,.1,[.3,.6]],
 [6,5,7,3,.3,.1,[.04,.2]],
 [5,5,6,4,.25,.1,[.3,.55]],[5,5,7,4,.3,.1,[.25,.5]],[6,4,7,3,.3,.15,[.22,.45]],[6,5,7,3,.3,.15,[.2,.4]],[6,5,8,3,.35,.15,[.17,.37]],
 [6,5,8,3,.35,.2,[.14,.33]],[6,5,9,3,.4,.2,[.12,.3]],[6,5,9,3,.4,.25,[.1,.27]],[6,5,10,3,.45,.25,[.08,.24]],
 [6,5,10,3,.5,.3,[.01,.1]]];
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuf=(a,r)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// order in which a car entering at bottom-centre (heading right, anticlockwise on screen) passes column ends
export function endOrder(C){const o=[],m=(C-1)/2;for(let c=0;c<C;c++)if(c>=m)o.push([c,1]);for(let c=C-1;c>=0;c--)o.push([c,0]);for(let c=0;c<C;c++)if(c<m)o.push([c,1]);return o}
// state: lo/hi per column (cars lo..hi-1, lo = top), lane pointers, loop counts
function step(L,st,l){
  const{cols,lanes,K,ord}=L;const lo=st.lo.slice(),hi=st.hi.slice(),p=st.p.slice(),loop={...st.loop};
  const b=lanes[l][p[l]];if(b===undefined)return null;
  const tot=Object.values(loop).reduce((a,x)=>a+x,0);if(tot>=K)return null;
  p[l]++;
  let hit=null;for(const[c,s]of ord){if(lo[c]>=hi[c])continue;const car=s?cols[c][hi[c]-1]:cols[c][lo[c]];if(car===b){hit=[c,s];break}}
  if(!hit){loop[b]=(loop[b]||0)+1;return{lo,hi,p,loop}}
  let[c,s]=hit;
  for(;;){if(s)hi[c]--;else lo[c]++;if(hi[c]-lo[c]<2)break;const e=s?cols[c][hi[c]-1]:cols[c][lo[c]];if(loop[e]>0){loop[e]--;continue}break}
  return{lo,hi,p,loop};
}
const key=st=>st.lo.join(',')+'|'+st.hi.join(',')+'|'+st.p.join(',')+'|'+Object.entries(st.loop).filter(e=>e[1]).sort().map(e=>e.join(':')).join(',');
const done=(L,st)=>st.p.every((x,i)=>x>=L.lanes[i].length);
function solvable(L){const seen=new Set();let n=0;const init={lo:L.cols.map(()=>0),hi:L.cols.map(c=>c.length),p:[0,0,0],loop:{}};
  const dfs=st=>{if(done(L,st))return true;const k=key(st);if(seen.has(k))return false;seen.add(k);if(++n>400000)throw 'big';for(let l=0;l<3;l++){const nx=step(L,st,l);if(nx&&dfs(nx))return true}return false};
  try{return dfs(init)}catch(e){return null}}
function greedyRate(L,r,N=200){let ok=0;for(let t=0;t<N;t++){let st={lo:L.cols.map(()=>0),hi:L.cols.map(c=>c.length),p:[0,0,0],loop:{}};
  for(;;){if(done(L,st)){ok++;break}const opts=[];for(let l=0;l<3;l++){const nx=step(L,st,l);if(!nx)continue;const before=Object.values(st.loop).reduce((a,x)=>a+x,0),after=Object.values(nx.loop).reduce((a,x)=>a+x,0);opts.push({nx,g:after<=before})}
    if(!opts.length)break;const good=opts.filter(o=>o.g);const pool=good.length&&r()<.85?good:opts;st=pool[Math.floor(r()*pool.length)].nx}}
  return ok/N}
function build(li,seed,mix){
  const[C,R,nb,K,mc,mb]=P[li];const r=rng(seed);
  const brands=shuf(BK.slice(),r).slice(0,nb);
  const cols=Array.from({length:C},()=>Array.from({length:R},()=>brands[Math.floor(r()*nb)]));
  // make sure every chosen marque appears
  brands.forEach((b,i)=>{cols[i%C][Math.floor(r()*R)]=b});
  // planned clearing order: repeatedly take a random exposed end
  const lo=cols.map(()=>0),hi=cols.map(c=>c.length),seq=[];
  while(seq.length<C*R){const ends=[];for(let c=0;c<C;c++)if(lo[c]<hi[c]){ends.push([c,0]);if(hi[c]-lo[c]>1)ends.push([c,1])}const[c,s]=ends[Math.floor(r()*ends.length)];seq.push(s?cols[c][--hi[c]]:cols[c][lo[c]++])}
  const sw=Math.floor(C*R*(.1+mix*1.6));for(let k=0;k<sw;k++){const i=Math.floor(r()*seq.length),j=Math.min(seq.length-1,i+1+Math.floor(r()*(2+mix*12)));[seq[i],seq[j]]=[seq[j],seq[i]]}
  const lab=[];seq.forEach((_,i)=>lab.push(i%3));shuf(lab,r);
  const lanes=[[],[],[]];seq.forEach((b,i)=>lanes[lab[i]].push(b));
  return{C,R,K,cols,lanes,ord:endOrder(C),mc,mb,r};
}
const out=[];
for(let li=0;li<P.length;li++){
  const[lo,hi]=P[li][6];let best=null;
  for(let a=0;a<1200;a++){const L=build(li,li*100003+a*7919+11,(a%40)/40);const s=solvable(L);if(!s)continue;const g=greedyRate(L,rng(a+5),120);
    const d=g<lo?lo-g:g>hi?g-hi:0;if(!best||d<best.d){best={L,g,d}}if(d===0)break}
  const{L,g}=best,r=L.r;
  const car=(b,hide)=>[b,MODELS[b][Math.floor(r()*2)],Math.floor(r()*PAINTS[b]),hide?1:0];
  const cols=L.cols.map(col=>col.map((b,k)=>car(b,k>0&&k<col.length-1&&r()<L.mc)));
  const lanes=L.lanes.map(ln=>ln.map((b,k)=>car(b,k>0&&r()<L.mb)));
  out.push({C:L.C,R:L.R,K:L.K,hard:li===9||li===19?1:0,cols,lanes,g:+g.toFixed(2)});
  console.error(`L${li+1} ${L.C}x${L.R} K${L.K} greedy=${g.toFixed(2)} target=${lo}-${hi}`);
}
console.log(JSON.stringify(out));
