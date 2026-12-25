import { parseExpression, type Expr } from './expression';
import type { MathFormulaEntry } from './types';
import type { ResolvedFormulaProof } from './formulaProofResolver';
import { plotSpec } from './functionPlot';

// Khóa là tích biến đã sắp thứ tự, hệ số nguyên chính xác. Chỉ chứng nhận hai đa thức
// nếu so khớp được mọi hệ số, không suy từ vài điểm thử trên đồ thị.
type Poly=Map<string,bigint>;
function merge(a:Poly,b:Poly,product:boolean,sign=1n):Poly {
  const out:Poly=product?new Map():new Map(a);
  if (a.size*b.size>6000) throw Error();
  for(const [k,v] of b) {
    const add=(key:string,x:bigint)=>{
      const val=(out.get(key)||0n)+x;
      if (key.length>30 || val.toString().length>60) throw Error();
      if(val)out.set(key,val);else out.delete(key);
    };
    if(product)for(const [l,w] of a)add((k+l).split('').sort().join(''),v*w);
    else add(k,v*sign);
  }
  return out;
}
function expand(node:Expr):Poly {
  if(typeof node==='string'){
    if(/^\d+$/.test(node))return BigInt(node)?new Map([['',BigInt(node)]]):new Map();
    if(!/^[abcxyzuvt]$/.test(node))throw Error();
    return new Map([[node,1n]]);
  }
  const a=expand(node[1]);
  if(node.length===2){
    if(node[0]!=='neg')throw Error();
    return merge(new Map(),a,false,-1n);
  }
  if(node[0]==='^'){
    const n=node[2];
    if(typeof n!=='string'||!/^[1-9]$/.test(n))throw Error();
    let result=a;
    for(let i=1;i<Number(n);i++)result=merge(result,a,true);
    return result;
  }
  if(!['+','-','*'].includes(node[0]))throw Error();
  return merge(a,expand(node[2]),node[0]==='*',node[0]==='-'?-1n:1n);
}
export function polynomialProof(tex:string):ResolvedFormulaProof|null {
  const parts=tex.replace(/\\(?:left|right|,|!)/g,'').replace(/\\(?:cdot|times)/g,'*').split('=');
  if(parts.length!==2||parts.some(s=>!/^[abcxyzuvt0-9\s+*^(){}-]+$/.test(s)))return null;
  try{
    const [a,b]=parts.map(s=>expand(parseExpression(s,'abcxyzuvt')));
    if(merge(a,b,false,-1n).size)return null;
    const normal=Array.from(a,([k,v])=>(v<0n?'-':'+')+(k&&[1n,-1n].includes(v)?'':String(v<0n?-v:v))+k).join('').replace(/^\+/,'')||'0';
    return {method:'So khớp hệ số nguyên của hai đa thức',steps:[
      'Khai triển vế trái bằng phép phân phối, đưa các biến trong mỗi đơn thức về cùng thứ tự. Kết quả $'+normal+'$.',
      'Khai triển vế phải và cộng hệ số các đơn thức đồng dạng. Kết quả $'+normal+'$.',
      'Trừ theo từng đơn thức cho đa thức không. Đẳng thức đúng với mọi giá trị thực của các biến.',
    ],qedTeX:tex};
  }catch{return null;}
}

export function formulaPlot(entry:MathFormulaEntry){
  // Chỉ vẽ biểu thức xác định từ chính công thức, không tự gán số cho tham số chưa biết.
  const sides=entry.tex.replace(/\\(?:left|right|,|!)/g,'').replace(/\\cdot/g,'*').split('=');
  if(sides.length!==2)return null;
  const verified=polynomialProof(entry.tex);
  if(!verified&&!/^\s*(?:[A-Za-z]|[fgh]\(x\))\s*$/.test(sides[0]))return null;
  const source=verified?sides[0]:sides[1];
  const bare=source.replace(/\\(?:sqrt|pi|frac|dfrac)/g,'');
  if(!/^[abchrmnuvxy0-9. \-+/*^(){}]+$/.test(bare))return null;
  const vars=[...new Set(bare.match(/[a-z]/g))].sort();
  if(vars.length<1||vars.length>2||!verified&&vars.includes(sides[0].trim()))return null;
  try{
    const mapped=source.replace(/\\[a-z]+|[a-z]/g,key=>key.length>1?key:vars.indexOf(key)===0?'x':'y');
    const spec=plotSpec('surface',mapped);
    spec.params.forEach((p,i)=>{
      p.label=vars[i]||'Chiều phụ';
      if(!vars[i]){p.min=p.max=p.defaultValue=0;}
      else if(!verified){p.min=.25;p.max=6;}
    });
    if(vars.length===1)spec.params[1]={...spec.params[1],min:-1,max:1,step:.05,label:'Lát cắt'};
    spec.sandboxHint='Độ cao là '+(verified?'giá trị chung hai vế':'giá trị vế phải')+' theo '+vars.join(', ')+'. '+(vars.length===1?'Các lát cắt giống nhau.':'');
    return spec;
  }catch{return null;}
}

