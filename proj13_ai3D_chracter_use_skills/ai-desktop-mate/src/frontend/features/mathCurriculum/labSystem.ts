import {parseExpression} from './expression';
import {equation,solveSystem} from './linearSystem';
import {integerLine,exactRatio} from './quickSolve';
import type {ResolvedFormulaSim} from './formulaSimResolver';
import type {Sketch} from './triangleLab';

export function looksLikeSystem(text:string){
  if(text.trim().split(/[;\n]/).every(s=>/^\s*(?:y|[fgh]\(x\))\s*=/i.test(s)))return false;
  return /[;\n]/.test(text)&&(text.match(/=/g)?.length??0)>=2&&!/[<>≤≥]/.test(text);
}

export function systemFrom(text:string){
  const expressions=text.trim().split(/[;\n]/).map(v=>v.trim()).filter(Boolean);
  if(expressions.length!==2)throw Error('Nhập hai phương trình, mỗi phương trình một dòng.');
  const lines=expressions.map(s=>{
    const parts=s.split('=');
    if(parts.length!==2)throw Error('Mỗi dòng cần đúng một dấu bằng.');
    return integerLine(['-',parseExpression(parts[0],'xy'),parseExpression(parts[1],'xy')]);
  });
  const [[a1,b1,c1],[a2,b2,c2]]=lines;
  const values={a1,b1,c1,a2,b2,c2};
  const {D,Dx,Dy,x,y,kind}=solveSystem(values);
  const check=lines.every(([a,b,c])=>BigInt(a)*BigInt(Dx)+BigInt(b)*BigInt(Dy)===BigInt(c)*BigInt(D));
  const result=kind==='point'?'x = '+exactRatio(Dx,D)+'    y = '+exactRatio(Dy,D)+(check?'\nThế lại · cả hai phương trình đều đúng.':''):
    kind==='parallel'?'Vô nghiệm · hai đường thẳng song song.':
    kind==='same'?'Vô số nghiệm trên đường thẳng chung.':
    kind==='empty'?'Vô nghiệm vì một dòng có dạng 0 = c với c khác 0.':
    kind==='plane'?'Mọi cặp số thực (x, y) đều là nghiệm.':'Vô số nghiệm trên đường thẳng còn lại.';
  const steps=['Quy đồng và thu gọn',...lines.map(equation),'D = '+D+'    Dₓ = '+Dx+'    Dᵧ = '+Dy,
    D?'Chia Dₓ và Dᵧ cho D.':'D = 0. Đối chiếu hệ số và vế phải.',result].join('\n');
  const spec:ResolvedFormulaSim={sandboxKind:'function_3d',sandboxVariant:'system_2d',defaultCamera:'front',
    preset:values,sandboxHint:'M là điểm chung của hai đường.',
    params:Object.entries(values).map(([key,v])=>({key,label:key,min:v,max:v,step:1,defaultValue:v}))};
  function sketch():Sketch{
    if(!D)throw Error('Cần một giao điểm duy nhất để dựng hình từ hệ.');
    if(Math.max(Math.abs(x),Math.abs(y))>9996)throw Error('Giao điểm nằm ngoài khung dựng hình.');
    const points:[number,number][]=[[x,y]];
    for(const [a,b] of lines){
      const length=Math.hypot(a,b);
      points.push([x+3*b/length,y-3*a/length]);
    }
    return {kind:'triangle',points,system:text,note:'A là nghiệm của hệ. B và C lần lượt thuộc hai đường thẳng, AB = AC = 3.'};
  }
  return {steps,spec,kind,x,y,sketch,lines};
}

// Dùng dạng ẩn để giữ được cả cạnh thẳng đứng sau khi kéo điểm.
export function linesFrom(points:[number,number][]){
  const [[x,y],...others]=points;
  return others.map(([u,v])=>{
    const a=Number((v-y).toFixed(4)),b=Number((x-u).toFixed(4));
    if(!a&&!b)throw Error('Hai điểm trùng nhau, chưa xác định được đường thẳng.');
    return equation([a,b,Number((a*x+b*y).toFixed(5))]);
  }).join('\n');
}
