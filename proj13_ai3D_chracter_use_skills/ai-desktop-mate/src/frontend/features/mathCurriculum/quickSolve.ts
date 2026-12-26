import { evaluate, type Expr } from './expression';

// Đại số đa thức trên phân số nguyên, không dùng so sánh số gần đúng khi xét số nghiệm.
type Q=[bigint,bigint];
type Poly=Q[];
function q(a:bigint,b=1n):Q{
  if(!b)throw Error('Không chia được cho 0.');
  if(a.toString().length+b.toString().length>420)throw Error('Hệ số quá lớn.');
  let i=a,j=b;
  while(j)[i,j]=[j,i%j];
  const g=i*b<0n?-i:i;
  return [a/g,b/g];
}
const zero=q(0n),one=q(1n);
const add=([a,b]:Q,[c,d]:Q)=>q(a*d+b*c,b*d);
const mul=([a,b]:Q,[c,d]:Q)=>q(a*c,b*d);
const div=([a,b]:Q,[c,d]:Q)=>q(a*d,b*c);
const neg=([a,b]:Q)=>q(-a,b);
const str=([a,b]:Q)=>String(a)+(b===1n?'':'/'+b);
function trim(p:Poly){
  while(p.length>1&&!p[p.length-1][0])p.pop();
  return p;
}
function sum(a:Poly,b:Poly){return trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>add(a[i]??zero,b[i]??zero)));}
function product(a:Poly,b:Poly){
  if(a.length+b.length>27)throw Error('Bậc quá cao cho chế độ nhanh.');
  const result:Poly=Array.from({length:a.length+b.length-1},()=>zero);
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)result[i+j]=add(result[i+j],mul(a[i],b[j]));
  return trim(result);
}
function poly(t:Expr,v:string):Poly{
  if(typeof t==='string'){
    if(t===v)return [zero,one];
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(t))throw Error('Cần bộ đại số mở rộng.');
    return [q(BigInt(t.replace('.','')),10n**BigInt(t.split('.')[1]?.length??0))];
  }
  const a=poly(t[1],v);
  if(t.length===2){
    if(t[0]==='neg')return a.map(neg);
    throw Error('Cần hàm mở rộng.');
  }
  const b=poly(t[2],v);
  if(t[0]==='+')return sum(a,b);
  if(t[0]==='-')return sum(a,b.map(neg));
  if(t[0]==='*')return product(a,b);
  if(t[0]==='/'&&b.length===1)return a.map(u=>div(u,b[0]));
  if(t[0]==='^'&&b.length===1&&b[0][1]===1n&&b[0][0]>0n&&b[0][0]<=24n){
    let p:Poly=[one];
    for(let i=0;i<Number(b[0][0]);i++)p=product(p,a);
    return p;
  }
  throw Error('Cần giải có xét miền xác định.');
}
/** Tọa độ dựng hình dùng hệ số đa thức thật, không dò nghiệm bằng mẫu. */
export function realIntercepts(left:Expr,right?:Expr):number[]|null{
  let p:Poly;
  try{p=poly(left,'x');if(right)p=sum(p,poly(right,'x').map(neg));}
  catch{return null;}
  if(p.length>3)return null;
  if(p.length===1)return [];
  const [c,b,a]=p.map(([u,v])=>Number(u)/Number(v));
  if(p.length===2)return [-c/b];
  const d=add(mul(p[1],p[1]),neg(mul(q(4n),mul(p[0],p[2]))));
  if(d[0]<0n)return [];
  if(!d[0])return [-b/(2*a)];
  const z=-.5*(b+(b<0?-1:1)*Math.sqrt(Number(d[0])/Number(d[1])));
  return [z/a,c/z].sort((l,r)=>l-r);
}
function format(p:Poly,v:string){
  return p.map(([a,b],i)=>{
    if(!a)return '';
    const n=a<0n?-a:a;
    return (a<0n?' − ':' + ')+(i&&n===b?'':str([n,b]))+(i?v+(i===1?'':'^'+i):'');
  }).reverse().join('').trim().replace(/^\+ /,'')||'0';
}
function sqroot(a:bigint){
  if(a<=1n)return a;
  let x=a,y=(a+1n)/2n;
  while(y<x){x=y;y=(x+a/x)/2n;}
  return x;
}
export function quickSolve(trees:Expr[],op:string,v:string):string|null{
  if(trees.length>2)throw Error('Chỉ nhập một dấu bằng cho mỗi phương trình.');
  if(trees.length===2&&!['verify','solve'].includes(op))throw Error('Phép tính này chỉ cần một biểu thức. Hãy bỏ dấu bằng và vế phải.');
  if(op==='verify'&&trees.length!==2)throw Error('Nhập cả hai vế của đẳng thức.');
  let p:Poly;
  try{
    p=poly(trees[0],v);
    if(trees[1])p=sum(p,poly(trees[1],v).map(neg));
  }catch{return null;}
  const f=format(p,v);
  if(op==='verify')return f==='0'?'Hai vế đồng nhất. Sau khi khai triển, mọi hệ số của hiệu đều bằng 0.':'Không đồng nhất. Hiệu hai vế là '+f;
  if(op==='simplify')return 'Thu gọn các hạng đồng dạng\n'+f;
  if(op==='differentiate')return 'Đạo hàm từng hạng theo '+v+'\n'+format(p.slice(1).map((a,i)=>mul(a,q(BigInt(i+1)))),v);
  if(op==='integrate')return 'Tăng số mũ thêm 1 và chia cho số mũ mới\n'+format([zero,...p.map((a,i)=>div(a,q(BigInt(i+1))))],v)+' + C';
  if(!['solve','factor'].includes(op)||p.length>3)return null;
  const [c,b,a]=p;
  const intro='Thu gọn về '+f+' = 0\n';
  if(!b)return op==='factor'?f:intro+(!c[0]?'Mọi số thực đều là nghiệm.':'Vô nghiệm.');
  const linear=(r:Q)=>'('+format([neg(r),one],v)+')';
  if(!a){
    const r=div(neg(c),b);
    return op==='factor'?str(b)+' · '+linear(r):intro+str(b)+' · '+v+' = '+str(neg(c))+'\n'+v+' = '+str(r);
  }
  const delta=add(mul(b,b),mul(q(-4n),mul(a,c)));
  const head=intro+'Δ = b² − 4ac = '+str(delta)+'\n';
  if(delta[0]<0n)return op==='factor'?'Không tách được thành hai nhân tử bậc nhất thực.':head+'Vô nghiệm trong tập số thực.';
  const den=mul(q(2n),a);
  const root=q(sqroot(delta[0]),sqroot(delta[1]));
  const mid=div(neg(b),den);
  if(str(mul(root,root))!==str(delta)){
    if(op==='factor')return null;
    const radius=Math.sqrt(Number(delta[0])/Number(delta[1]))*Math.abs(Number(den[1])/Number(den[0]));
    const center=Number(mid[0])/Number(mid[1]);
    const approx=[center-radius,center+radius];
    return head+v+' = ('+str(neg(b))+' ± √('+str(delta)+')) / ('+str(den)+')'+
      (approx.every(Number.isFinite)?'\nGần đúng '+approx.map(x=>Number(x.toPrecision(10))).join(' và '):'');
  }
  const u=div(add(neg(b),neg(root)),den),w=div(add(neg(b),root),den);
  if(op==='factor')return str(a)+' · '+linear(u)+' · '+linear(w);
  return head+(!delta[0]?'Nghiệm kép '+v+' = '+str(u):v+'₁ = '+str(u)+'    '+v+'₂ = '+str(w));
}

export function calculateAt(t:Expr,v:string,a:number,b?:number){
  const sample=(x:number)=>{
    const value=evaluate(t,{[v]:x});
    if(!Number.isFinite(value))throw Error('Không xác định tại '+v+' = '+x+'. Kiểm tra biến và miền xác định.');
    return value;
  };
  if(b===undefined)return 'f('+a+') ≈ '+Number(sample(a).toPrecision(12));
  // Simpson ghép hai lần chia lưới để phát hiện các tích phân chưa hội tụ ổn định.
  const simpson=(n:number)=>{
    const h=(b-a)/n;
    let s=sample(a)+sample(b);
    for(let i=1;i<n;i++)s+=(i%2?4:2)*sample(a+i*h);
    return s*h/3;
  };
  const lo=simpson(512),hi=simpson(1024);
  if(!Number.isFinite(hi)||Math.abs(lo-hi)>1e-6*(1+Math.abs(hi)))throw Error('Ước lượng chưa ổn định. Hãy tách khoảng và kiểm tra điểm gián đoạn.');
  return 'Tích phân từ '+a+' đến '+b+' ≈ '+Number(hi.toPrecision(10))+'\nSimpson ghép, giả sử hàm liên tục trên đoạn.';
}

// Thu hệ số bằng phân số thay vì suy đoán tính tuyến tính từ một số điểm mẫu.
type Affine=[Q,Q,Q];
function affine(t:Expr):Affine{
  if(t==='x')return [one,zero,zero];
  if(t==='y')return [zero,one,zero];
  if(typeof t==='string')return [zero,zero,poly(t,'x')[0]];
  const a=affine(t[1]),scale=(v:Affine,k:Q):Affine=>[mul(v[0],k),mul(v[1],k),mul(v[2],k)];
  if(t.length===2){
    if(t[0]==='neg')return scale(a,q(-1n));
    throw Error('Hệ bậc nhất chỉ nhận hệ số hữu tỉ.');
  }
  const b=affine(t[2]);
  const constant=([x,y]:Affine)=>!x[0]&&!y[0];
  if(t[0]==='+'||t[0]==='-'){
    const term=(i:number)=>add(a[i],t[0]==='+'?b[i]:neg(b[i]));
    return [term(0),term(1),term(2)];
  }
  if(t[0]==='*'&&constant(a))return scale(b,a[2]);
  if(t[0]==='*'&&constant(b))return scale(a,b[2]);
  if(t[0]==='/'&&constant(b))return scale(a,div(one,b[2]));
  throw Error('Mỗi phương trình cần có dạng ax + by = c, không có tích hai ẩn hay mẫu chứa ẩn.');
}

export function integerLine(t:Expr){
  const [a,b,c]=affine(t),nums=[a[0]*b[1]*c[1],b[0]*a[1]*c[1],-c[0]*a[1]*b[1]];
  function gcd(x:bigint,y:bigint){
    while(y)[x,y]=[y,x%y];
    return x<0n?-x:x;
  }
  const k=nums.reduce(gcd)||1n;
  const line=nums.map(n=>Number(n/k));
  if(line.some(n=>Math.abs(n)>10000000))throw Error('Hệ số sau quy đồng quá lớn để vẽ chính xác.');
  return line;
}

export function exactRatio(n:number,d:number){return str(q(BigInt(n),BigInt(d)));}

// Xét dấu trên phân số chính xác. Chỉ tọa độ để vẽ mới cần đổi sang số thực.
export function solveInequality(left:Expr,right:Expr,sign:string,variable='x'){
  if(!['<','<=','>','>='].includes(sign))throw Error('Dấu bất phương trình không hợp lệ.');
  let p:Poly;
  try{p=sum(poly(left,variable),poly(right,variable).map(neg));}
  catch{throw Error('Xét dấu cục bộ cần hai vế là đa thức một biến.');}
  if(p.length>3)throw Error('Xét dấu cục bộ hỗ trợ đa thức đến bậc hai.');
  const [c,b,a]=p,closed=sign.length===2,want=sign[0]==='>'?1:-1;
  const direction=p[p.length-1][0];
  const outer=direction>0n?1:direction<0n?-1:0;
  const symbol=sign==='<='?'≤':sign==='>='?'≥':sign;
  const intro='Đưa về '+format(p,variable)+' '+symbol+' 0';
  const roots:string[]=[];
  let note='';
  if(a){
    const delta=add(mul(b,b),mul(q(-4n),mul(a,c)));
    note='Δ = '+str(delta);
    if(delta[0]>=0n){
      const root=q(sqroot(delta[0]),sqroot(delta[1]));
      const den=mul(q(2n),a),center=div(neg(b),den);
      if(!delta[0])roots.push(str(center));
      else if(str(mul(root,root))===str(delta)){
        const offset=div(root,outer<0?neg(den):den);
        roots.push(str(add(center,neg(offset))),str(add(center,offset)));
      }else{
        const offset='√('+str(delta)+') / ('+str(outer<0?neg(den):den)+')';
        roots.push(str(center)+' − '+offset,str(center)+' + '+offset);
      }
    }
  }else if(b)roots.push(str(div(neg(c),b)));
  const same=outer===want,open=closed?'[':'(',end=closed?']':')';
  const [l,r]=roots;
  let answer:string;
  if(!l)answer=same||(!outer&&closed)?'ℝ':'∅';
  else if(!a)answer=same?open+l+'; +∞)':'(−∞; '+l+end;
  else if(!r)answer=same?(closed?'ℝ':'ℝ ∖ {'+l+'}'):(closed?'{'+l+'}':'∅');
  else answer=same?'(−∞; '+l+end+' ∪ '+open+r+'; +∞)':open+l+'; '+r+end;
  const label=(v:number)=>v>0?'+':v<0?'−':'0';
  const table=r?[outer,-outer,outer]:l?[a?outer:-outer,outer]:[outer];
  return [intro,note,roots.length?'Mốc xét dấu · '+roots.join(' và '):'',
    'Dấu từ trái sang phải · '+table.map(label).join('  0  '),'Tập nghiệm S = '+answer].filter(Boolean).join('\n');
}
