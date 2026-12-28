import {V,blue,green,amber,pink,valueText as fmt} from '../diagram';
import {range,fixed} from '../sceneKit';
import type {Unit} from './reasoningUnit';

// Trục ngang theo radian. Mỗi nhánh tan/cot có đường riêng để không nối qua tiệm cận.
// Dùng góc 15..75 độ làm điểm thử để cả hai hàm thương đều hữu hạn.
const f=[Math.sin,Math.cos,Math.tan,(u:number)=>Math.cos(u)/Math.sin(u)];
const a=(x:number)=>x*Math.PI/180;
export const waves:Unit={
 grade:11,slug:'waves',title:'Đồ thị bốn hàm lượng giác và chu kì',
 given:'Đồ thị dùng radian. Đổi góc thử x độ ra t=xπ/180. Điểm xanh lục cách điểm vàng đúng một chu kì về bên phải.',
 warning:'Không nối hai nhánh qua đường tiệm cận. Các nhánh được cắt ở vùng có tung độ lớn để nhìn rõ đồ thị.',
 axes:[['Góc x (°)',15,75,30,5],fixed],
 rules:[
  ['Giá trị sin sau một chu kì','\\sin(t+2\\pi)=\\sin t','Tung độ trên đường tròn đơn vị không đổi sau một vòng. Hàm lẻ trên ℝ, nhận giá trị trong [−1,1]. Các điểm cực đại cách nhau 2π nên đây là chu kì dương nhỏ nhất.','Trên [−π/2,π/2] hàm tăng, trên [π/2,3π/2] giảm. Tịnh tiến hai khoảng theo bội 2π.',x=>Math.sin(a(x))],
  ['Giá trị cos sau một chu kì','\\cos(t+2\\pi)=\\cos t','Hoành độ trên đường tròn đơn vị không đổi sau một vòng. Hàm chẵn trên ℝ, có tập giá trị [−1,1]. Hai cực đại liên tiếp cách 2π.','Cos giảm trên [0,π], tăng trên [π,2π]. Lặp theo chu kì 2π.',x=>Math.cos(a(x))],
  ['Giá trị tan sau một chu kì','\\tan(t+\\pi)=\\tan t,\\quad t\\ne\\pi/2+k\\pi','Qua nửa vòng, sin và cos cùng đổi dấu nên thương giữ nguyên. Các điểm loại kề nhau cách π, do đó không có chu kì dương nhỏ hơn.','Hàm lẻ. Với −π/2<u<v<π/2, tan v−tan u=sin(v−u)/(cos u cos v)>0. Mỗi nhánh tăng từ −∞ tới +∞, nhận mọi giá trị thực.',x=>Math.tan(a(x))],
  ['Giá trị cot sau một chu kì','\\cot(t+\\pi)=\\cot t,\\quad t\\ne k\\pi','Chia cos cho sin. Đổi đồng thời dấu tử và mẫu không đổi thương. Khoảng cách giữa các điểm loại liên tiếp là π, cũng là chu kì dương nhỏ nhất.','Hàm lẻ. Với 0<u<v<π, cot v−cot u=−sin(v−u)/(sin u sin v)<0. Mỗi nhánh giảm từ +∞ xuống −∞, có tập giá trị ℝ.',x=>1/Math.tan(a(x))]
 ],
 draw(g,x,_,i,v){
  const p=Math.PI,t=a(x),T=i<2?2*p:p;
  g.edge(new V(-p,0),new V(3*p,0));g.edge(new V(0,-4),new V(0,4));
  if(i<2)range(g,-p,3*p,f[i]);
  else{
   const delta=Math.atan(.25);
   for(let j=-2;j<=2;j++){
    const lo=p*(j+(i===2?.5:0)),hi=lo+p;
    if(lo>=-p)g.path([new V(lo,-4),new V(lo,4)],pink,.6);
    const start=Math.max(lo+delta,-p),end=Math.min(hi-delta,3*p);
    if(start<end)range(g,start,end,f[i]);
   }
   if(i===3)g.path([new V(3*p,-4),new V(3*p,4)],pink,.6);
  }
  for(let j=-1;j<=3;j++)g.point(new V(j*p,0),['−π','0','π','2π','3π'][j+1],blue,.45);
  const A=new V(t,v),B=new V(t+T,v);
  g.path([A,B],green,.55);g.point(A,'A='+fmt(v),amber);g.point(B,i<2?'t+2π':'t+π',green);
 }
};
