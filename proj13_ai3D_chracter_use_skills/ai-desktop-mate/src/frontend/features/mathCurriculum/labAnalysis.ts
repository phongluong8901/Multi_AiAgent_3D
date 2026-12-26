import {evaluate,parseExpression} from './expression';
import {quickSolve,realIntercepts} from './quickSolve';

export type Hit={x:number,y:number,error:number};
export type Analysis={
  parts:string[],lo:number,hi:number,hits:Hit[],numeric:boolean,
  algebra:string|null,coincident:boolean,warning:string
};
const val=(n:number)=>Number(n.toPrecision(10));
const cache=new Map<string,Analysis>();

// Tách nghiệm đa thức khỏi ứng viên dò số. Chỉ nhận một ứng viên sau khi
// tính lại cả hai vế gốc, kể cả khi hiệu của chúng đổi dấu ở tiệm cận.
export function analyzeCurves(parts:string[],lo:number,hi:number):Analysis{
  if(!Number.isFinite(lo+hi)||hi-lo<.0001||Math.max(Math.abs(lo),Math.abs(hi))>1e6)
    throw Error('Kiểm tra cận dưới và cận trên của đồ thị.');
  if(parts.length<1||parts.length>2)throw Error('Chọn một hoặc hai đường để tìm giao điểm.');
  const id=JSON.stringify([parts,lo,hi]);
  const saved=cache.get(id);
  if(saved)return saved;
  const [left,right='0']=parts;
  const a=parseExpression(left,'x'),b=parseExpression(right,'x');
  const pair=(x:number)=>[evaluate(a,{x}),evaluate(b,{x})];
  function diff(x:number){
    const [u,v]=pair(x);return u-v;
  }
  const exact=realIntercepts(a,b);
  let algebra:string|null=null;
  try{algebra=quickSolve([a,b],'solve','x');}catch{/* Hệ số vượt khả năng rút gọn cục bộ. */}
  const hits:Hit[]=[];
  let rejected=false,limited=false;
  function accept(x:number,nearby=Infinity){
    const [u,v]=pair(x),error=Math.abs(u-v);
    if(!Number.isFinite(x)||!Number.isFinite(error)||error>1e-9*Math.max(1,Math.abs(u),Math.abs(v))||
        (exact===null&&error>0&&error>nearby*1e-7)){
      if(exact!==null)rejected=true;
      return;
    }
    if(hits.some(p=>Math.abs(p.x-x)<=(exact===null?1e-8:0)*Math.max(1,Math.abs(x))))return;
    if(hits.length>=48){limited=true;return;}
    hits.push({x,y:u,error});
  }
  const coincident=exact!==null&&algebra?.includes('Mọi số thực')===true;
  let flat=false;
  if(exact!==null)exact.forEach(x=>accept(x));
  else{
    const count=768,step=(hi-lo)/count;
    const at=(i:number)=>i===count?hi:lo+i*step;
    const values=Array.from({length:count+1},(_,i)=>diff(at(i)));
    for(let i=0;i<=count&&!limited;i++){
      const y=values[i],prev=values[i-1],next=values[i+1];
      if(!Number.isFinite(y))continue;
      if(y===0){
        if(prev===0||next===0)flat=true;
        else accept(at(i));
        continue;
      }
      if(i&&Number.isFinite(prev)&&prev!==0&&(prev<0)!==(y<0)){
        let l=at(i-1),r=at(i);
        for(let j=0;j<64;j++){
          const m=(l+r)/2,z=diff(m);
          if(!Number.isFinite(z))break;
          if(z===0){l=r=m;break;}
          if((z<0)===(prev<0))l=m;else r=m;
        }
        accept((l+r)/2,Math.max(Math.abs(prev),Math.abs(y)));
      }
      // Tiếp xúc không đổi dấu. Thu hẹp cực tiểu của |f-g| trên ba mẫu.
      if(Number.isFinite(prev)&&Number.isFinite(next)&&Math.sign(prev)===Math.sign(y)&&
          Math.sign(next)===Math.sign(y)&&Math.abs(y)<Math.abs(prev)&&Math.abs(y)<=Math.abs(next)){
        let l=at(i-1),r=at(i+1);
        for(let j=0;j<72;j++){
          const u=(2*l+r)/3,v=(l+2*r)/3;
          if(Math.abs(diff(u))<=Math.abs(diff(v)))r=v;else l=u;
        }
        const x=(l+r)/2,delta=step*1e-4;
        accept(x,Math.min(Math.abs(diff(x-delta)),Math.abs(diff(x+delta))));
      }
    }
    hits.sort((u,v)=>u.x-v.x);
  }
  const warning=rejected?'Có nghiệm không thể kiểm tra ổn định bằng số.':
    limited?'Chỉ hiện 48 điểm đầu. Hãy thu hẹp miền.':
    flat?'Có nhiều mẫu trùng nhau. Chỉ hiện các điểm rời tìm được.':'';
  const data={parts:[...parts],hits,lo,hi,algebra,numeric:exact===null,coincident,warning};
  if(cache.size>=24)cache.delete(cache.keys().next().value!);
  cache.set(id,data);
  return data;
}

export function verification(data:Analysis){
  const {hits,algebra,numeric,warning,lo,hi}=data;
  const lines=[algebra,numeric?'Dò gần đúng trên ['+val(lo)+', '+val(hi)+']. Có thể còn nghiệm khác.':''];
  if(hits.length){
    lines.push('Giao điểm ≈ '+hits.map(h=>'('+val(h.x)+'; '+val(h.y)+')').join(', '));
    lines.push('Thay vào hai vế · sai lệch lớn nhất '+val(Math.max(...hits.map(h=>h.error))));
  }else if(numeric)lines.push('Chưa tìm thấy giao điểm rời thỏa sai số.');
  if(warning)lines.push(warning);
  return lines.filter(Boolean).join('\n');
}

// Dây AB là vế phải. Hệ số k được xác định từ C, không thay đổi tọa độ nhập.
export function fitThrough(points:[number,number][]){
  const [[a,u],[b,v],c]=points;
  if(a===b)throw Error('AB thẳng đứng. Dùng Vẽ biên để giữ đúng tọa độ.');
  const m=(v-u)/(b-a),n=u-m*a;
  const fmt=(x:number)=>{
    if(!Number.isFinite(x))throw Error('Các điểm quá gần nhau để nội suy.');
    return String(Number(x.toPrecision(13)));
  };
  const offset=(x:number)=>x? (x>0?'+':'')+fmt(x):'';
  const factor=(x:number)=>x?'(x'+offset(-x)+')':'x';
  const line=m===0?fmt(n):(m===1?'':m===-1?'-':fmt(m)+'*')+'x'+offset(n);
  if(!c)return [line];
  if(c[0]===a||c[0]===b)throw Error('Ba hoành độ phải khác nhau để khớp parabol.');
  const k=(c[1]-m*c[0]-n)/((c[0]-a)*(c[0]-b));
  if(k===0)throw Error('Ba điểm thẳng hàng. Không có parabol duy nhất.');
  const product=(k===1?'':k===-1?'-':fmt(k)+'*')+factor(a)+'*'+factor(b);
  const curve=line==='0'?product:product+(line.startsWith('-')?'':'+')+line;
  const tree=parseExpression(curve,'x');
  if(points.some(([x,y])=>!(Math.abs(evaluate(tree,{x})-y)<1e-7*Math.max(1,Math.abs(y)))))
    throw Error('Nội suy chưa ổn định. Hãy tách các hoành độ xa hơn.');
  return [curve,line];
}
