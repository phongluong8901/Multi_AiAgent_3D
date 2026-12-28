// Mẫu cố định cho 12 lớp, không dùng tên bài để đoán độ phủ.
const assert=require('node:assert/strict');
module.exports=function checkCore({math,c,lessons,focused,deck,numericDrill}){
 const rows=require('./math_core_sample.json');
 const {proofChecks}=require(math+'proofChecks.ts');
 const extraSteps=new Set(Object.keys(proofChecks));
 for(const lesson of lessons)for(const entry of c.getLessonFormulaSheet(lesson)){
  const id=lesson.id+'|'+entry.name;
  if(!extraSteps.delete(id))continue;
  const steps=c.resolveSubFormulaProof(lesson,entry).steps;
  assert(steps.length>=2&&steps.at(-1)===proofChecks[id],id);
 }
 assert.equal(extraSteps.size,0,[...extraSteps].join(', '));
 const {coreUnits}=require(math+'school/investigations.ts');
 const {coaxialConfig,tangentConfig}=require(math+'school/internationalFinish.ts');
 const {triangle3,triangle4}=require(math+'school/nationalGeometry.ts');
 const {placeMarbles,radicalSum}=require(math+'school/nationalAlgebra.ts');
 const {foot}=require(math+'sceneTools.ts');
 const approx=(a,b,key,tol=1e-7)=>assert(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),key+' '+a+' vs '+b);
 const onLine=(p,a,b,k)=>approx(p.distanceTo(foot(p,a,b)),0,k);
 const perpendicular=(a,b,p,q,k)=>approx(a.clone().sub(b).dot(p.clone().sub(q)),0,k);
 const lById=new Map(lessons.map(l=>[l.id,l]));
 assert.equal(new Set(rows.map(r=>JSON.stringify(r.slice(2)))).size,rows.length,'Trùng thẻ đối chiếu');
 for(let grade=1;grade<=12;grade++){
  const items=rows.filter(([g])=>g===grade);
  assert.equal(items.length,10);
  assert.equal(new Set(items.map(r=>r[1])).size,10);
 }
 for(const [g,name,id,index] of rows){
  const l=lById.get(id);
  assert(l&&l.grade===g&&l.formulaTeX&&l.proof.steps.length>=2,name);
  const e=c.getLessonFormulaSheet(l)[index];
  assert(e&&e.tex&&c.resolveSubFormulaProof(l,e).steps.length,name);
  const spec=c.resolveSubFormulaSim(l,e,index);
  assert(l.sandboxVariant&&spec.sandboxVariant&&!spec.shared,id);
 }
 let cards=0,total=0;
 for(const u of coreUnits){
  const id='study-'+u.grade+'-'+u.slug;
  const entries=deck.filter(d=>d.lesson.id===id);
  assert.equal(entries.length,u.rules.length,id);
  for(const card of entries){
   const key=id+(card.idx<0?'':'|'+card.name);
   assert(focused.has(key),key);
   const drill=numericDrill(card);
   assert(drill.task&&drill.explanation&&Number.isFinite(drill.answer),key);
   cards++;
  }
  const [a,b]=u.axes;
  // Thử các điểm giữa, hai đầu và sát ngưỡng làm tròn. Không dùng lại hàm giải để tạo kết quả chuẩn.
  const axis=([,lo,hi,v,s=1])=>(hi-lo)/s<250?Array.from({length:Math.floor((hi-lo)/s)+1},(_,j)=>lo+j*s):
    [lo,1,v-1,v,v+1,v+2,hi-1,hi];
  for(const x of axis(a))for(const y of axis(b)){
   const vs=u.rules.map(r=>r[4](x,y));
   assert(vs.every(Number.isFinite),id);
   if(u.grade<=4)assert(vs.every(z=>Number.isInteger(z)&&z>=0),id);
   const check=(...ns)=>{assert.equal(ns.length,vs.length,id);ns.forEach((v,i)=>approx(vs[i],v,id+' '+[x,y,i]));};
   const sum=f=>Array.from({length:x},(_,j)=>f(y+j)).reduce((a,b)=>a+b,0);
   switch(u.slug){
    case 'span':check(x+x,x+y,x+x+y+y);break;
    case 'neighbors':check(x*100+y-1,x*100+y+1,(x+1)*100-(x*100+y));break;
    case 'roman':check(x+y,12-y-x);break;
    case 'odd':check(x&1,(x+y)&1,(x+y)>>1);break;
    case 'tenths':{
     const n=10*x+y,rounded=Math.round(n/10);
     check(rounded/10,Math.round(n/100),Math.abs(10*rounded-n)/100);break;
    }
    case 'negative':check(Math.max(-x/10,-y/10),Math.abs(x/10-y/10),x/10);break;
    case 'median':{const area=3*x*y;check(area/3,area/6,area*2/3);break;}
    case 'distribute':check((6*x*x*y+4*x*y*y)/(2*x*y),6*x*x*y/(2*x*y),4*x*y*y/(2*x*y));break;
    case 'excluded':check(-(y-x),-y,x+y);break;
    case 'vertex':{
     const f=t=>t*t-2*x*t+y,values=Array.from({length:19},(_,i)=>f(i-9));
     const m=Math.min(...values);check(values.indexOf(m)-9,m,2*x-1);assert.equal(f(vs[2]),f(1));break;
    }
    case 'waves':{
     const t=x*Math.PI/180;
     check(Math.sin(t+2*Math.PI),Math.cos(t+2*Math.PI),Math.tan(t+Math.PI),Math.tan(Math.PI/2-t));break;
    }
    case 'chasles':{
     let r=x+y;while(r<0)r+=360;while(r>=360)r-=360;
     check(x+y,r,Math.acos(Math.cos((x+y)*Math.PI/180))*180/Math.PI);break;
    }
    case 'bary':check(Math.sqrt((x*x+y*y)/4),Math.sqrt((x*x+y*y)/9+4),Math.sqrt(36+(x*x+y*y)/4));break;
    case 'bridge':check(10-x,x+y-10,x+y,20-x-y);break;
    case 'digits5':{
     const n=Number(''+x+2+y+0+5);check(n,Math.trunc(n/100),100000-n,Number(''+x+250+y));break;
    }
    case 'nearest':{
     const m=u.grade===3?100:10000,n=m*x+y,r=Math.round(n/m)*m;
     check(r,(x+1)*m-n,Math.abs(r-n),m*x-m/2,m*x+m/2-1);break;
    }
    case 'squareTurn':check(Math.floor(x/4),x%4,(4-x%4)%4,Math.floor(x/2));break;
    case 'radius':check(x+x,x*10/2,x*10*1.5,x*2+2);break;
    case 'adjacent':check(90-x,180-x,90+x,(180-x)-x);break;
    case 'orthogonal':check(x*y,x-1,x*y*4,(x-1)*(y-1));break;
    case 'equidistant':check(0,Math.sqrt(x*x+y*y),4*x*y/2,4*Math.sqrt(x*x+y*y));break;
    case 'possibility':check(x,x+y,0,1+(x>0));break;
    case 'outcomes':{
     const pairs=Array.from({length:x*y},(_,j)=>[Math.floor(j/y),j%y]);
     const count=f=>pairs.filter(([a,b])=>f(a,b)).length;
     check(pairs.length,count(a=>a>0),count((a,b)=>!a||!b),count((a,b)=>a&&b));break;
    }
    case 'tallies':check(20-x-y,Math.max(x,y)-Math.min(x,y),Math.abs(x+y-10));break;
    case 'relative':{
     const p=100*(x+y)/(10+y),q=100*x/(10+y);check(p,q,p-q,100-p);break;
    }
    case 'table':check(x+3+y+5,x+3,x+3+5,Math.abs(x+3-(y+5)));break;
    case 'columns':{
     const a=x*y,b=a+2*y;check(b,b-a,(a+b)/2);break;
    }
    case 'paired':check((2*x+y+3)-(x+y),y+(y+3),200*x/(2*x+y+3),x+y+2*x+y+3);break;
    case 'compare':check(360-9*x-9*y,100*Math.abs(x/40-y/40),9*x+18);break;
    case 'frequency':check(x+y,100-2*(x+y),2*(50-x),100-100*y/(50-x));break;
    case 'quartiles':{
     const fs=[x,40-x-y,y],values=[10,20,30].map(n=>{
      let j=0;while(n>fs[j])n-=fs[j++];
      return (j+n/fs[j])*10;
     });
     check(...values,values[2]-values[0]);break;
    }
    case 'digitsMod':check(...[3,9,4,5,11].map(k=>(10*x+y)%k));break;
    case 'discriminant':check(y===0?1:y>0?2:0,x*x-2*x*x+x*x-y,(-2*x)**2-4*(x*x-y),y>0?2*Math.sqrt(y):0);break;
    case 'conditional':check(x/(x+y),x/10,(10-x)/(10-x+10-y),x/20-(x+y)/40);break;
    case 'sieve':{
     const all=Array.from({length:x},(_,j)=>j+1);
     check(...[n=>n%y===0,n=>n%y===0&&n%2===0,n=>n%y===0||n%2===0,n=>(n%y===0)!==(n%2===0)].map(f=>all.filter(f).length));break;
    }
    case 'squares':{
     const areas=Array.from({length:2*(x+y)+1},(_,j)=>j/2*(x+y-j/2));
     const max=Math.max(...areas);check(max,max-x*y,Math.hypot((x+y)/2,(x+y)/2));break;
    }
    case 'chordPower':{
     const d=Math.sqrt(4*x*x-3*y*y),u=(d-y)/2,v=(d+y)/2;check(u*v,-u*v,u+v);break;
    }
    case 'pairsCircle':{
     let all=0,cross=0,triangles=0;
     for(let a=0;a<x;a++)for(let b=a+1;b<x;b++)if(b>=y){
      all++;if(a<y)cross++;for(let c=b+1;c<x;c++)triangles++;
     }
     check(all,cross,triangles);break;
    }
    case 'telescope':check(sum(k=>1/(k*(k+2))),sum(k=>1/(k*(k+1)*(k+2))),sum(k=>(2*k+1)/(k*k*(k+1)**2)));break;
    case 'section':{
     const area=t=>Math.PI*(x*x-t*t);
     const volume=(a,b)=>(b-a)*(area(a)+4*area((a+b)/2)+area(b))/6;
     check(area(y),volume(y,x),volume(-y,y));break;
    }
    default:assert.fail('Thiếu đối chứng '+id);
   }
   total+=vs.length;
  }
 }
 const {buildOlympiad,disc,layers,rootAt,canonical}=require(math+'school/vmo26.ts');
 for(let n=1;n<=16;n++){
   const t=rootAt(n)**n/2**(n-1);
   approx(t**3-3*t,1,'VMO 26 1a');
 }
 for(let x=10;x<=14;x++)for(let y=17;y<=23;y++){
   const {A,H,T,K,centers}=buildOlympiad(x/10,y/10);
   approx(H.distanceTo(A),H.distanceTo(T),'VMO 26 5a');
   assert(T.distanceTo(K)>1e-6);
   for(const m of centers)approx(m.distanceTo(K),m.distanceTo(T),'VMO 26 5b');
 }
 for(const [t,k] of [[129,12],[6,4]]){
  const tree=layers(t);
  assert.equal(tree.findIndex(row=>row.some(triple=>triple[2]===t)),k);
 }
 for(let a=1;a<=9;a++)for(let b=1;b<=9;b++)for(let c=1;c<=9;c++)for(let d=1;d<=12-a-b-c;d++)
   if(disc(a,b,c,d)>0)assert.equal(a+c,b+d,'VMO 26 6b');
 assert(disc(1,5,6,1)>0);
 let valid=0;
 for(let a=2;a<100;a++)for(let b=a+1;b<=100;b++){
   const dp=[0];let ok=true;
   for(let n=1;n<=2*b;n++){
    dp[n]=1+Math.min(dp[n-1],dp[n-a]??Infinity,dp[n-b]??Infinity);
    if(dp[n]!==Math.floor(n/b)+Math.floor((n%b)/a)+(n%b)%a)ok=false;
   }
   assert.equal(canonical(a,b),ok,'VMO 26 7b '+a+','+b);
   if(ok)valid++;
 }
 assert.equal(valid,1086);
 const {ruler,countFactor}=require(math+'school/shortlistMore.ts');
 for(let k=1;k<=5;k++){
  const seq=ruler(k);
  assert.equal(seq.length,2**(k+1)-1);
  for(let j=0;j<seq.length;j++){
   let sums=new Set([0]);
   for(const a of seq.slice(j)){
    sums=new Set([...sums].flatMap(x=>[x+a,x-a]));
    assert(!sums.has(0),'C2');
   }
  }
 }
 for(let n=1,f=1n;n<=100;n++){
  f*=BigInt(n);
  for(const p of [2,3,5]){
   let v=f,i=0;while(v%BigInt(p)===0n){v/=BigInt(p);i++;}
   assert.equal(countFactor(n,p),i,'N3');
  }
 }
 for(let a=8;a<=10;a++)for(let b=3;b<=6;b++){
  const {vertices,inner,outer,centres,common}=coaxialConfig(a,b);
  assert(common[0].distanceTo(common[1])>.001);
  centres.forEach((c,j)=>{
   for(const p of [...common,inner[j],outer[j]])approx(p.distanceTo(c),vertices[j].distanceTo(c),'P6');
  });
 }
 for(let b=12;b<=32;b++)for(let a=108;a<=134;a++){
  const {A,B,C,D,E,L,S,U,P,W,T}=tangentConfig(b,a);
  onLine(T,A,U,'P2');onLine(T,B,S,'BS');onLine(L,B,E,'BE');
  perpendicular(P,T,P,W,'P2 tangent');perpendicular(A,D,B,C,'P2 height');
  for(const p of [P,D,L])approx(W.distanceTo(p),W.distanceTo(B),'P2 circle');
 }
 for(const [b0,b1,c0,c1,part] of [[28,42,94,108,0],[26,38,100,116,1],[30,42,122,134,2]]){
  for(let i=b0;i<=b1;i+=2)for(let j=c0;j<=c1;j+=2){
   const b=i/100,d=j/100;
   if(part===2){
    const {pts,feet,inside,outside,centres,H,O,J}=triangle4(b,d);
    for(const v of [H,O]){
     const powers=centres.map((c,j)=>v.distanceToSquared(c)-c.distanceToSquared(pts[j]));
     approx(powers[0],powers[1],'4a');approx(powers[0],powers[2],'4a');
     if(v===H)assert(powers[0]<0);
    }
    centres.forEach((w,k)=>{
     for(const p of [feet[k],inside[k],outside[k]])approx(w.distanceTo(p),w.distanceTo(pts[k]),'diameter');
     perpendicular(outside[k],outside[(k+1)%3],H,J,'4b');
    });
   }else{
    const {A,B,K,F,H,P,J,T,O,Y}=triangle3(b,d);
    if(!part){
     const w=require(math+'school/internationalFinish.ts').centre(O,F,Y);
     approx(w.distanceTo(J),w.distanceTo(O),'3a');approx(J.distanceTo(K),J.distanceTo(B),'BK');
     perpendicular(H,F,H,K,'HK');
    }else perpendicular(T,A.clone().lerp(P,.5),A,O,'3b');
   }
  }
 }
 function legal(k,balls){
  const n=3*k,rows=Array(n).fill(0),cols=rows.slice();
  for(const v of balls){rows[Math.floor(v/n)]++;cols[v%n]++;}
  return balls.length===4*k&&new Set(balls).size===balls.length&&rows.every(Boolean)&&cols.every(Boolean)&&
   balls.every(v=>rows[Math.floor(v/n)]+cols[v%n]>=3);
 }
 let solutions=0;
 for(let mask=0;mask<512;mask++){
  const set=Array.from({length:9},(_,j)=>j).filter(j=>mask&(1<<j));
  if(legal(1,set))solutions++;
  if(set.length<=2){const balls=placeMarbles(1,set);assert(legal(1,balls)&&balls.every(v=>!set.includes(v)));}
 }
 assert.equal(solutions,9);
 for(let k=2;k<=12;k++)for(let i=0;i<60;i++){
  const marks=Array.from({length:3*k-1},(_,j)=>(i+(i+1)*j)%(9*k*k));
  const balls=placeMarbles(k,marks);assert(legal(k,balls)&&balls.every(v=>!marks.includes(v)));
 }
 for(let i=0;i<=90;i++)for(let j=0;j<=90-i;j++){
  const a=i/30,b=j/30,c=(90-i-j)/30;
  const q=a*b+b*c+c*a,r=a*b*c;
  const t=(x,y,z)=>(3*x*x+4*y*z+y+z)*(3*x+4*y*z+y+z);
  approx(t(a,b,c)+t(b,c,a)+t(c,a,b),261-44*q+16*q*q-30*r,'VMO 6');
  assert(radicalSum(a,b,c)>=9-1e-10);
 }
 console.log('[Core sample]',{topics:rows.length,units:coreUnits.length,cards,checks:total,contest:deck.filter(d=>d.lesson.id.startsWith('contest-')).length});
};
