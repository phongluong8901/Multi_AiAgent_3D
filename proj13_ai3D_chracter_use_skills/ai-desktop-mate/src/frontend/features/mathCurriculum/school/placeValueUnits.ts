import type {Unit} from './reasoningUnit';
import {V,blue,green,amber,pink} from '../diagram';
import {rectangle} from '../sceneKit';
import {interval} from './figures';

function rounding(grade:3|4,base:number):Unit{
 const half=base/2;
 const target=grade===3?'trăm':'chục nghìn';
 const round=(x:number,y:number)=>base*(x+Number(y>=half));
 return {
  grade,slug:'nearest',title:'Làm tròn đến hàng '+target,
  given:`Số N có x nhóm ${base} và y đơn vị lẻ, 0 ≤ y < ${base}. Khi ở đúng giữa, chọn mốc lớn hơn.`,
  axes:[['Số nhóm x',1,8,3],['Phần lẻ y',0,base-1,half-1]],
  warning:`Ở y = ${half}, hai mốc cách đều. Không bỏ qua chữ số ngay bên phải hàng làm tròn.`,
  rules:[
   ['Số sau khi làm tròn',`R=${base}x\\ (y<${half}),\\quad R=${base}(x+1)\\ (y\\ge ${half})`,
    `Mốc dưới là ${base}x, mốc trên là ${base}(x + 1). Khoảng cách từ N tới chúng lần lượt là y và ${base} − y.`,
    `Mốc dưới gần hơn khi y < ${half}. Từ điểm giữa trở đi chọn mốc trên theo quy ước.`,round,
    (x,y)=>'Làm tròn '+(x*base+y)+' đến hàng '+target],
   ['Số đơn vị cần thêm để đến mốc trên',`d=${base}-y`,
    'Từ mốc dưới đến mốc trên là một nhóm trọn vẹn.','Đã đi y đơn vị từ mốc dưới nên phần chưa đi là kích thước nhóm trừ y.',
    (_,y)=>base-y,(_,y)=>base+' − '+y],
   ['Khoảng cách từ số ban đầu đến kết quả',`d=\\min(y,${base}-y)`,
    'Có hai khoảng cách đến hai mốc kề nhau. Phép làm tròn lấy phía gần hơn.',
    `Cả khi y bằng ${half}, hai khoảng cách bằng nhau nên lấy giá trị nhỏ hơn vẫn đúng.`,
    (_,y)=>Math.min(y,base-y),(x,y)=>'Khoảng cách từ '+(base*x+y)+' đến '+round(x,y)],
   ['Số nhỏ nhất làm tròn thành mốc dưới',`N_{min}=${base}x-${half}`,
    `Xét mốc ${base}x và mốc đứng trước nó. Điểm giữa nằm cách mốc đang xét ${half} đơn vị về bên trái.`,
    'Điểm giữa được làm tròn lên mốc đang xét. Mọi số nhỏ hơn điểm giữa đều làm tròn về một mốc thấp hơn.',
    x=>base*x-half,x=>base*x+' − '+half],
   ['Số nguyên lớn nhất làm tròn thành mốc dưới',`N_{max}=${base}x+${half-1}`,
    `Điểm giữa bên phải là ${base}x + ${half} và đã thuộc mốc kế tiếp.`,
    'Lùi một đơn vị từ điểm giữa thu được số nguyên cuối cùng vẫn làm tròn về mốc dưới.',
    x=>base*x+half-1,x=>base*x+' + '+(half-1)]
  ],
  draw(g,x,y,i,v){
   const a=x*base;
   if(i>=3){
    interval(g,a-base,a+base,v);
    g.edge(new V(2,-.7),new V(6,-.7),green,2);
    g.point(new V(4,-.7),'Làm tròn thành '+a,green);
    g.point(new V(2,-.7),'',green);g.circle(new V(6,-.7),.1,pink);
   }else{
    interval(g,a,a+base,a+y,i===1?a+base:round(x,y));
    g.point(new V(4,-1.15),'Giữa · '+(a+half),pink);
    if(i===2)g.point(new V(4,1.9),'Cách '+v,green);
   }
  }
 };
}

export const placeValueUnits:Unit[]=[
{
 grade:1,slug:'bridge',title:'Tách số để qua chục',axes:[['Số ban đầu x',5,9,7],['Số thêm y',5,9,6]],
 given:'Khay trên có x khối. Chuyển từ y khối bên dưới lên trên đến khi khay trên đủ mười.',
 warning:'Các khối chuyển khay chỉ được tính một lần.',
 rules:[
  ['Số khối cần chuyển','k=10-x','Khay có mười chỗ, x chỗ đã có khối.','Lấp đầy mỗi chỗ trống bằng đúng một khối. Vì x và y đều từ 5 trở lên nên luôn đủ khối.',x=>10-x,x=>'10 − '+x],
  ['Số còn lại dưới khay','r=y-(10-x)','Lấy ra 10 − x khối khỏi y khối ở dưới.','Số chưa chuyển bằng số ban đầu ở dưới trừ số vừa lấy.',(x,y)=>y-(10-x),(x,y)=>y+' − '+(10-x)],
  ['Tổng sau khi ghép chục','x+y=10+[y-(10-x)]','Chuyển khối giữa hai khay không đổi số khối cả hai khay.','Khay đầu đủ mười. Cộng với số còn lại ở dưới để tìm tổng.',(x,y)=>x+y,(x,y)=>'10 + '+(x+y-10)],
  ['Số chỗ trống ở cả hai khay','T=(10-x)+(10-y)','Lúc đầu hai khay thiếu lần lượt 10 − x và 10 − y khối.','Mỗi lần chuyển lấp một chỗ nhưng lại tạo ra một chỗ trống, nên tổng số chỗ trống không đổi.',(x,y)=>20-x-y,(x,y)=>(10-x)+' + '+(10-y)]
 ],
 draw(g,x,y,i){
  for(let j=0;j<10;j++){
   rectangle(g,j,0,.92,.92,j>=x?amber:blue);
   rectangle(g,j,-1.5,.92,.92,i===3&&j>=x+y-10?amber:blue);
   g.point(new V(j+.46,.46),'',j<x?blue:amber,1.7);
   if(j<x+y-10)g.point(new V(j+.46,-1.04),'',i===1?amber:green,1.7);
  }
  g.point(new V((10+x)/2,1.5),'Chuyển '+(10-x));g.point(new V(2,-2.2),'Còn '+(x+y-10),green);
 }
},
{
 grade:3,slug:'digits5',title:'Giá trị hàng trong phạm vi 100 000',
 axes:[['Chục nghìn x',1,9,4],['Trăm y',0,9,6]],
 given:'Số N có x chục nghìn, 2 nghìn, y trăm, 0 chục và 5 đơn vị.',
 warning:'Số 0 ở hàng chục giữ chỗ. Chữ số hàng trăm khác với số trăm trọn vẹn.',
 rules:[
  ['Số N','N=10000x+2000+100y+5','Từ phải sang trái, mỗi hàng có giá trị gấp mười hàng trước.',
   'Ghép các phần 10000x, 2000, 100y và 5. Hàng chục đóng góp 0.',(x,y)=>10000*x+2000+100*y+5,(x,y)=>10000*x+' + 2000 + '+100*y+' + 5'],
  ['Số trăm trọn vẹn','H=100x+20+y','Một chục nghìn gồm 100 trăm, hai nghìn gồm 20 trăm.','Cộng y trăm vào hai nhóm trên. Năm đơn vị chưa đủ một trăm.',(x,y)=>100*x+20+y,(x,y)=>100*x+' + 20 + '+y],
  ['Số đơn vị còn thiếu để đủ 100 000','D=100000-N','Bắt đầu ở N, đi tới mốc 100 000 trên tia số.','Khoảng đi bằng đích trừ điểm xuất phát. Cộng D vào N phải được 100 000.',(x,y)=>97995-10000*x-100*y,(x,y)=>'100000 − '+(10000*x+2005+100*y)],
  ['Số mới khi đổi hàng trăm với hàng đơn vị','M=10000x+2500+y','Hàng đơn vị mới là y. Chữ số 5 chuyển sang hàng trăm nên nay góp 500.','Giữ nguyên hàng chục nghìn, nghìn và chục rồi cộng các phần mới.',(x,y)=>10000*x+2500+y,(x,y)=>10000*x+' + 2500 + '+y]
 ],
 draw(g,x,y,i){
  const digits=i===3?[x,2,5,0,y]:[x,2,y,0,5];
  if(i===2){interval(g,0,100000,10000*x+2005+100*y,100000);return;}
  digits.forEach((d,j)=>{
   const c=i===1&&j<3?green:i===3&&(j===2||j===4)?pink:blue;
   rectangle(g,j*2,0,1.85,2,c);g.point(new V(2*j+.9,1),String(d),amber);
   g.point(new V(2*j+.9,-.65),'×'+10**(4-j),c,.5);
  });
 }
},
rounding(3,100),rounding(4,10000)];
