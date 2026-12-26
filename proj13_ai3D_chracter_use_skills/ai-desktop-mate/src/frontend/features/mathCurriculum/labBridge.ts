import {parseExpression,evaluate} from './expression';
import {analyzeCurves} from './labAnalysis';
import {realIntercepts} from './quickSolve';

export type Pt=[number,number];
export type Drawing={points:Pt[],kind:string};
const num=(v:number)=>String(Number(v.toFixed(9)));
const term=(v:number)=>'('+num(v)+')';
const delta=(x:number,y:number)=>'('+term(x)+'-'+term(y)+')';
const square=(a:Pt,b:Pt)=>'('+delta(a[0],b[0])+'^2+'+delta(a[1],b[1])+'^2)';
const distance=(a:Pt,b:Pt)=>'sqrt('+square(a,b)+')';

export function measure({points:p,kind}:Drawing,mode:string){
  const [a,b]=p;
  const circle=kind==='circle',segment=kind==='segment';
  const per=p.map((v,i)=>distance(v,p[(i+1)%p.length])).join('+');
  const det=p.map(([x,y],i)=>{
    const [u,v]=p[(i+1)%p.length];
    return '('+term(x)+'*'+term(v)+'-'+term(y)+'*'+term(u)+')';
  }).join('+');
  if(mode==='length')return [distance(a,b),'Lấy căn của tổng bình phương hai hiệu tọa độ.'];
  if(circle)return mode==='perimeter'?['2*pi*'+distance(a,b),'Tính OA rồi nhân với 2π.']:['pi*'+square(a,b),'Nhân π với bình phương bán kính OA.'];
  if(segment){
    if(a[0]===b[0])return ['x='+num(a[0]),'Hai điểm có cùng hoành độ, đường thẳng đứng.'];
    return [term(a[1])+'+'+delta(b[1],a[1])+'*(x-'+term(a[0])+')/'+delta(b[0],a[0]),'Phương trình đường thẳng AB theo x. Đặt y = 0 để tìm giao với Ox.'];
  }
  if(p.length===3){
    const c=p[2],ab=distance(a,b),bc=distance(b,c),ca=distance(c,a);
    if(mode==='median')return [distance(c,[(a[0]+b[0])/2,(a[1]+b[1])/2]),'Tìm trung điểm M của AB và tính khoảng cách CM.'];
    if(mode==='angle')return ['acos(('+square(a,b)+'+'+square(a,c)+'-'+square(b,c)+')/(2*'+ab+'*'+ca+'))*180/pi','Dùng định lí cos cho góc BAC rồi đổi radian sang độ.'];
    if(mode==='inradius')return ['abs('+det+')/('+per+')','Dùng S = pr với p là nửa chu vi. Bán kính r bằng hai lần diện tích chia chu vi.'];
    if(mode==='circumradius')return [ab+'*'+bc+'*'+ca+'/(2*abs('+det+'))','Dùng R = AB × BC × CA / (4S) với S là diện tích tam giác.'];
  }
  if(mode==='perimeter')return [per,'Tính độ dài từng cạnh theo tọa độ và cộng cả cạnh khép kín.'];
  if(mode==='height')return ['abs('+det+')/'+distance(a,b),'Lấy hai lần diện tích chia độ dài AB.'];
  return ['abs('+det+')/2','Tính tổng có hướng xᵢyᵢ₊₁ − yᵢxᵢ₊₁ quanh biên. Lấy trị tuyệt đối rồi chia 2.'];
}

// Dạng tham số giữ cả cạnh thẳng đứng. Mỗi đoạn có tham số địa phương kẹp trong [0, 1].
export function pathOf({points:p,kind}:Drawing){
  const [a,b]=p;
  if(kind==='circle')return {source:a.map((v,j)=>term(v)+'+'+distance(a,b)+'*'+(j?'sin(t)':'cos(t)')).join(';')+';0',max:2*Math.PI};
  const points=kind==='segment'?p:[...p,a];
  const source=a.map((v,j)=>term(v)+points.slice(1).map((q,i)=>{
    const u='(t-'+i+')';
    return '+'+delta(q[j],points[i][j])+'*(abs('+u+')-abs('+u+'-1)+1)/2';
  }).join('')).join(';')+';0';
  return {source,max:points.length-1};
}
export function relation(text:string){
 const op=text.match(/<=|>=|<|>|≤|≥/)?.[0];
 return op==='≤'?'<=':op==='≥'?'>=':op??'=';
}
export function curveParts(text:string,variable='x'){
 const parts=text.trim().split(/[\n;]/).map(s=>{
   const body=s.trim().replace(/^[fgh]\([xyzabctuv]\)\s*=\s*/i,'');
   return variable==='y'?body:body.replace(/^y\s*=\s*/i,'');
 }).flatMap(v=>v.split(/<=|>=|=|<|>|≤|≥/)).map(part=>part.trim());
 if(!parts.length||parts.length>2||parts.some(v=>!v.trim()))throw Error('Dùng một hàm hoặc hai vế để tìm giao điểm.');
 return parts.map(part=>{
   parseExpression(part,variable);
   return variable==='x'?part:part.replace(/[a-z]+/gi,token=>token===variable?'x':token);
 });
}
export function intersectionText(a:ReturnType<typeof parseExpression>,b:ReturnType<typeof parseExpression>){
 const roots=realIntercepts(a,b);
 if(!roots?.length)return '';
 const coords=roots.map(x=>[x,evaluate(a,{x})]);
 if(!coords.flat().every(Number.isFinite))return '';
 return '\nGiao điểm ≈ '+coords.map(p=>'('+p.map(num).join('; ')+')').join(', ');
}
export function constructionFrom(parts:string[],lo:number,hi:number,start=0,expand=false){
 const [a,b]=parts.map(t=>parseExpression(t,'x'));
 const point=(x:number):Pt=>[x,evaluate(a,{x})];
 const {hits,numeric,coincident}=analyzeCurves(parts,lo,hi);
 if(coincident)throw Error('Hai đường trùng nhau. Không có giao điểm duy nhất để dựng.');
 const limitX=expand?10000:9,limitY=expand?10000:6;
 const valid=([x,y]:Pt)=>Number.isFinite(x+y)&&Math.abs(x)<=limitX&&Math.abs(y)<=limitY;
 let points:Pt[],note:string;
 if(hits.length>=2){
   const index=Math.max(0,Math.min(hits.length-2,start));
   const l=hits[index].x,r=hits[index+1].x,P=point(l),Q=point(r);
   const ratio=(p:Pt)=>Math.abs((Q[0]-l)*(p[1]-P[1])-(p[0]-l)*(Q[1]-P[1]));
   let third:Pt|undefined,which='';
   for(const f of [.5,1/3,2/3]){
     const x=l+(r-l)*f;
     for(const [i,tree] of [a,b].entries()){
       if(!tree)continue;
       const p:Pt=[x,evaluate(tree,{x})];
       if(valid(p)&&ratio(p)>2e-8){third=p;which=i?'thứ hai':'thứ nhất';break;}
     }
     if(third)break;
   }
   points=third?[P,Q,third]:[P,Q];
   note='A và B là hai giao điểm.'+(third?' C thuộc đường '+which+' tại x ≈ '+num(third[0])+'.':' Dựng đoạn AB.');
 }else if(hits.length===1){
   const x=hits[0].x,A=point(x);
   const other=[x>0?-1:1,x>0?1:-1,.25,-.25,.01,-.01].map(d=>point(x+d)).find(valid);
   if(!valid(A)||!other)throw Error('Giao điểm hoặc điểm phụ vượt lưới dựng hình.');
   points=[A,other];note='A là giao điểm. B là điểm thứ hai trên đồ thị thứ nhất.';
 }else{
   if(b)throw Error(numeric?'Chưa tìm được giao điểm trong khoảng đã chọn.':'Hai đồ thị không có giao điểm thực.');
   const l=Math.max(lo,-limitX),r=Math.min(hi,limitX);
   if(l>=r)throw Error('Chọn khoảng nằm trong lưới dựng hình.');
   const ps=Array.from({length:25},(_,i)=>point(l+(r-l)*i/24)).filter(valid);
   if(ps.length<2)throw Error('Không đủ hai điểm trong lưới. Điều chỉnh miền đồ thị.');
   points=[ps[0],ps[ps.length-1]];note='AB là dây nối hai điểm lấy mẫu trong khung, không phải hai nghiệm.';
 }
 if(!points.every(valid))throw Error('Giao điểm vượt lưới dựng hình. Giữ nguyên hình cũ.');
 if(numeric&&hits.length)note+=' Giao điểm gần đúng.';
 return {points,kind:points.length===2?'segment':'triangle',note,curves:parts};
}
