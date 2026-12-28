import {V,O,blue,green,pink,amber,valueText as fmt} from '../diagram';
import {rectangle} from '../sceneKit';
import {sector} from './figures';
import type {Unit} from './reasoningUnit';

export const dataUnits:Unit[]=[
{
 grade:3,slug:'table',topic:'probability',title:'Đọc bảng số liệu theo hàng và cột',
 given:'Buổi sáng hai tổ trồng lần lượt x và y cây. Chiều tổ A trồng thêm 3 cây, tổ B trồng thêm 5 cây.',
 axes:[['Tổ A sáng x',2,15,7],['Tổ B sáng y',1,12,4]],
 warning:'Chọn một cách cộng theo hàng hoặc theo cột. Cộng cả hai lần sẽ đếm mỗi cây hai lần.',
 rules:[
  ['Tổng số cây cả ngày','T=(x+y)+(3+5)','Mỗi hàng là một buổi. Cộng hai ô trên hàng để tìm tổng trong buổi đó.',
   'Hai buổi tách biệt, cộng hai tổng lại. Có thể kiểm tra bằng cách cộng theo tổ.',(x,y)=>x+y+8,(x,y)=>'('+x+' + '+y+') + 8'],
  ['Tổng số cây tổ A','A=x+3','Tìm cột của tổ A. Hai ô thuộc cột này ghi số cây vào hai thời điểm khác nhau.',
   'Chỉ cộng x cây buổi sáng và 3 cây buổi chiều.',x=>x+3,x=>x+' + 3'],
  ['Số cây nếu bỏ ô buổi sáng của tổ B','T-y=x+8','Tổng cả ngày đã gồm cả ô buổi sáng của tổ B.',
   'Bớt y đúng một lần. Phần còn lại gồm ô sáng của A và cả hai ô chiều.',x=>x+8,x=>x+' + 3 + 5'],
  ['Chênh lệch số cây giữa hai tổ cả ngày','d=|(x+3)-(y+5)|','Tổng theo hai cột lần lượt là x + 3 và y + 5.',
   'So sánh hai tổng rồi lấy số lớn trừ số nhỏ. Nếu hai tổ bằng nhau thì chênh lệch bằng 0.',(x,y)=>Math.abs(x-y-2),(x,y)=>'Chênh lệch giữa '+(x+3)+' và '+(y+5)]
 ],
 draw(g,x,y,i){
  ['A','B'].forEach((s,j)=>g.point(new V(2*j+1,1.6),s,green));
  ['Sáng','Chiều'].forEach((s,j)=>g.point(new V(-1.1,-j*1.5),s,green));
  [x,y,3,5].forEach((z,j)=>{
   const a=j%2*2,b=-Math.floor(j/2)*1.5;
   const c=i===3?j%2?pink:green:i===1&&j%2||i===2&&j===1?blue:amber;
   rectangle(g,a,b-.7,2,1.4,c);g.point(new V(a+1,b),String(z),c);
  });
 }
},
{
 grade:4,slug:'columns',topic:'probability',title:'Biểu đồ cột và đơn vị chia',
 given:'Cột lớp A cao x vạch. Cột lớp B cao hơn A hai vạch. Mỗi vạch biểu diễn y quyển sách.',
 axes:[['Số vạch x',1,6,3],['Sách mỗi vạch y',2,10,5]],warning:'Trục dọc bắt đầu từ 0. Mỗi khoảng giữa hai vạch cùng biểu diễn y quyển.',
 rules:[
  ['Số sách của B','B=(x+2)y','Cột lớp B có x + 2 khoảng tính từ mức 0.',
   'Mỗi khoảng bằng y quyển. Nhân số khoảng với số sách mỗi khoảng.',(x,y)=>(x+2)*y,(x,y)=>(x+2)+' × '+y],
  ['Số sách B nhiều hơn A','B-A=2y','Bỏ phần có cùng chiều cao ở hai cột, lớp B còn dư hai khoảng.',
   'Mỗi khoảng là y quyển, do đó hiệu luôn là 2y dù x thay đổi.',(_,y)=>2*y,(_,y)=>'2 × '+y],
  ['Số sách mỗi lớp khi chia đều','M=(x+1)y','Chuyển một khoảng từ cột cao sang cột thấp.',
   'Hai cột cùng cao x + 1 khoảng, tổng không đổi. Đây là mức chia đều.',(x,y)=>(x+1)*y,(x,y)=>(x+1)+' × '+y]
 ],
 draw(g,x,y,i){
  for(let j=0;j<=x+2;j++){g.path([new V(0,j),new V(6,j)],blue,.5);g.point(new V(-.3,j),String(j*y),blue,.5);}
  rectangle(g,1,0,1.6,x,blue);rectangle(g,4,0,1.6,x+2,green);
  if(i===1)rectangle(g,4,x,1.6,2,amber);
  if(i===2)g.edge(new V(0,x+1),new V(6,x+1),amber,2);
  g.point(new V(1.8,-.6),'A');g.point(new V(4.8,-.6),'B');
 }
},
{
 grade:6,slug:'paired',topic:'probability',title:'Biểu đồ cột kép',
 given:'Tháng 1, A đọc x quyển, B đọc y quyển. Tháng 2, A đọc gấp đôi tháng 1, B đọc thêm 3 quyển so với tháng 1.',
 axes:[['Nhóm A tháng 1 x',2,8,4],['Nhóm B tháng 1 y',1,7,5]],warning:'Hai cột trong một cặp thuộc cùng tháng. So sánh theo thời gian phải giữ nguyên nhóm.',
 rules:[
  ['Mức tăng tổng hai nhóm','\\Delta=(2x+y+3)-(x+y)=x+3','Nhóm A tăng từ x lên 2x nên tăng x. Nhóm B tăng 3.',
   'Cộng hai phần tăng. Các quyển đã đọc tháng 1 được trừ khỏi phép so sánh.',x=>x+3,x=>x+' + 3'],
  ['Tổng của B qua hai tháng','T_B=2y+3','Chọn hai cột cùng màu của nhóm B, lần lượt là y và y + 3.',
   'Tháng 1 và tháng 2 là hai giai đoạn riêng, tổng bằng y + (y + 3).',(_,y)=>2*y+3,(_,y)=>y+' + '+(y+3)],
  ['Tỉ lệ của A trong tháng 2 (%)','p=100\\frac{2x}{2x+y+3}','Số đọc của A trong tháng 2 là 2x. Tổng tháng 2 phải lấy đúng hai cột cùng cặp.',
   'Chia 2x cho tổng dương 2x + y + 3 rồi nhân 100.',(x,y)=>200*x/(2*x+y+3),(x,y)=>'100 × '+2*x+' ÷ '+(2*x+y+3)],
  ['Tổng hai tháng của cả hai nhóm','T=3x+2y+3','Nhóm A đọc x + 2x quyển, nhóm B đọc y + y + 3 quyển.',
   'Cộng theo nhóm cho cùng kết quả với cộng theo tháng vì mỗi cột chỉ xuất hiện một lần.',(x,y)=>3*x+2*y+3,(x,y)=>3*x+' + '+2*y+' + 3']
 ],
 draw(g,x,y,i){
  const h=5/Math.max(2*x,y+3);
  [x,y,2*x,y+3].forEach((z,j)=>{
   const a=j*1.45+(j>=2?1:0),c=j%2?green:blue;
   rectangle(g,a,0,1.05,z*h,c);g.point(new V(a+.52,z*h+.25),(j%2?'B ':'A ')+z,c);
   if(!i&&j>=2){const prev=j===2?x:y;rectangle(g,a,prev*h,1.05,(z-prev)*h,amber);}
   if(i===1&&j%2||i===2&&j===2||i===3)g.edge(new V(a,0),new V(a+1,0),amber,3);
  });
  g.point(new V(1.25,-.6),'Tháng 1');g.point(new V(5.15,-.6),'Tháng 2');
 }
},
{
 grade:8,slug:'compare',topic:'probability',title:'Chuyển biểu đồ cột sang biểu đồ quạt',
 given:'Khảo sát 40 bạn, mỗi bạn chọn đúng một trong ba môn. Có x bạn chọn bơi, y bạn chọn chạy, còn lại chọn cầu lông.',
 axes:[['Bơi x',4,18,12],['Chạy y',4,18,8]],warning:'Tổng số bạn phải là 40. Đổi từ tỉ lệ phần trăm sang góc bằng cách nhân 3,6.',
 rules:[
  ['Góc quạt của cầu lông (độ)','\\alpha=9(40-x-y)','Mỗi bạn ứng với 360° chia 40, bằng 9°. Nhóm cầu lông có 40 − x − y bạn.',
   'Nhân số bạn còn lại với số độ mỗi bạn. Tổng ba góc đúng một vòng.',(x,y)=>9*(40-x-y),(x,y)=>'9 × '+(40-x-y)],
  ['Chênh lệch tỉ lệ bơi và chạy (điểm phần trăm)','d=2{,}5|x-y|','Hai cột bơi và chạy có chung mẫu 40.',
   'Lấy trị tuyệt đối của hiệu số bạn, chia 40 rồi nhân 100. Mỗi bạn tạo chênh lệch 2,5 điểm phần trăm.',(x,y)=>2.5*Math.abs(x-y),(x,y)=>'2,5 × '+Math.abs(x-y)],
  ['Góc quạt của bơi sau khi chuyển 2 bạn chạy sang bơi','\\alpha_{B}=9(x+2)','Chuyển giữa hai nhóm giữ nguyên tổng 40. Nhóm chạy có ít nhất 4 bạn nên chuyển được.',
   'Nhóm bơi tăng 2 bạn, góc quạt tăng 18° so với góc cũ.',x=>9*(x+2),x=>'9 × '+(x+2)]
 ],
 draw(g,x,y,i){
  const shift=i===2?2:0;
  let start=0;
  [x+shift,y-shift,40-x-y].forEach((n,j)=>{
   const c=[blue,green,amber][j];
   if(i!==1)sector(g,9*n,start,2.6,c);
   rectangle(g,3.6+j*1.55,-2.6,1.1,n*.15,c);
   g.point(new V(4.15+j*1.55,n*.15-2.3),['Bơi ','Chạy ','CL '][j]+n,c);
   start+=9*n;
  });
  if(i===1)g.edge(new V(5,-2.6+x*.15),new V(5,-2.6+y*.15),pink,2);
 }
},
{
 grade:9,slug:'frequency',topic:'probability',title:'Tần số và tần số tương đối tích lũy',
 given:'Kết quả 50 bài kiểm tra gồm x bài dưới 5 điểm, y bài từ 5 đến dưới 8, phần còn lại đạt từ 8 trở lên.',
 axes:[['Dưới 5 điểm x',1,18,8],['Từ 5 đến dưới 8 điểm y',10,30,22]],warning:'Điểm 8 thuộc nhóm cuối. Tần số là số bài, tần số tương đối là tỉ lệ.',
 rules:[
  ['Tần số tích lũy dưới 8','F_2=x+y','Điểm dưới 8 rơi vào đúng một trong hai nhóm đầu.',
   'Vì hai nhóm không giao nhau nên cộng hai tần số và không trừ phần trùng.',(x,y)=>x+y,(x,y)=>x+' + '+y],
  ['Tần số tương đối của nhóm từ 8 trở lên (%)','f_3=2(50-x-y)','Bỏ hai nhóm đầu khỏi toàn bộ 50 bài.',
   'Chia số bài nhóm cuối cho 50 rồi nhân 100. Mỗi bài tương ứng 2%.',(x,y)=>2*(50-x-y),(x,y)=>'2 × '+(50-x-y)],
  ['Tỉ lệ đạt từ 5 điểm trở lên (%)','p=100-2x','Biến cố không đạt ngưỡng 5 gồm x bài dưới 5.',
   'Lấy 100% trừ phần x/50 tính theo phần trăm vì hai biến cố là phần bù của nhau.',x=>100-2*x,x=>'100 − '+2*x],
  ['Tỉ lệ đạt từ 8 trong nhóm đạt từ 5 (%)','p=100\\frac{50-x-y}{50-x}','Giới hạn mẫu vào 50 − x bài đạt từ 5, đây là số dương.',
   'Mọi bài đạt 8 cũng đạt 5. Do đó tử số là toàn bộ nhóm cuối và mẫu chỉ gồm hai nhóm sau.',(x,y)=>100*(50-x-y)/(50-x),(x,y)=>'100 × '+(50-x-y)+' ÷ '+(50-x)]
 ],
 draw(g,x,y,i){
  for(let j=0;j<50;j++){
   const hit=[j<x+y,j>=x+y,j>=x,j>=x+y][i];
   g.point(new V(j%10,-Math.floor(j/10)),'',hit?amber:j<x?blue:green,i===3&&j<x?.3:1.6);
  }
  g.point(new V(1,1),'Dưới 5 · '+x,blue);g.point(new V(4.5,1),'[5,8) · '+y,green);
  g.point(new V(8,1),'Từ 8 · '+(50-x-y),amber);
 }
},
{
 grade:11,slug:'quartiles',topic:'probability',title:'Ba tứ phân vị của số liệu ghép nhóm',
 given:'Mẫu 40 số có ba lớp [0,10), [10,20), [20,30) với tần số x, 40 − x − y, y. Ước lượng bằng nội suy đều.',
 axes:[['Lớp đầu x',11,18,12],['Lớp cuối y',11,18,15]],warning:'Dùng tần số tích lũy để chọn lớp. Nội suy cho giá trị ước lượng từ bảng ghép nhóm.',
 rules:[
  ['Tứ phân vị thứ nhất','Q_1=\\frac{100}{x}','Vị trí 40/4 = 10 thuộc lớp đầu vì x lớn hơn 10. Đồ thị tích lũy đi từ (0,0) đến (10,x).',
   'Trên đoạn thẳng này, tỉ phần chiều rộng phải đi là 10/x. Nhân với độ rộng lớp 10.',x=>100/x,x=>'10 × 10 ÷ '+x],
  ['Trung vị','Q_2=10+10\\frac{20-x}{40-x-y}','Có x < 20 < 40 − y, nên mức 20 cắt đoạn tích lũy thứ hai.',
   'Từ cận 10 đi thêm phần (20 − x)/(40 − x − y) của bề rộng 10. Mẫu dương vì x + y ≤ 36.',(x,y)=>10+10*(20-x)/(40-x-y),(x,y)=>'10 + 10 × '+(20-x)+' ÷ '+(40-x-y)],
  ['Tứ phân vị thứ ba','Q_3=30-\\frac{100}{y}','Vị trí 30 thuộc lớp cuối vì 40 − y < 30. Từ mức 40 đi xuống mức 30 là bớt 10 quan sát.',
   'Lùi từ cận trên 30 một quãng 10/y lần độ rộng 10 để được Q₃.',(_,y)=>30-100/y,(_,y)=>'30 − 100 ÷ '+y],
  ['Khoảng tứ phân vị','Q_3-Q_1=30-\\frac{100}{x}-\\frac{100}{y}','Mức 10 trong lớp đầu cho Q₁ = 100/x. Mức 30 trong lớp cuối cho Q₃ = 30 − 100/y.',
   'Độ dài đoạn giữa hai hoành độ nội suy là Q₃ trừ Q₁. Khoảng này đo độ phân tán của nửa giữa mẫu.',(x,y)=>30-100/x-100/y,(x,y)=>'30 − 100 ÷ '+x+' − 100 ÷ '+y]
 ],
 draw(g,x,y,i){
  const p=(u:number,v:number)=>new V(u/3,v/6);
  g.edge(O,p(0,40));g.edge(O,p(30,0));g.path([O,p(10,x),p(20,40-y),p(30,40)],green);
  for(const [u,v] of [[10,x],[20,40-y],[30,40]])g.point(p(u,v),'('+u+', '+v+')',green);
  const q=[100/x,10+10*(20-x)/(40-x-y),30-100/y];
  q.forEach((u,j)=>{
   if(i!==j&&!(i===3&&j!==1))return;
   const v=10*(j+1);
   g.path([p(0,v),p(u,v),p(u,0)],amber);g.point(p(0,v),String(v),blue);
   g.point(p(u,0),'Q'+(j+1)+' ≈ '+fmt(u));g.point(p(u,v));
  });
  if(i===3)g.edge(p(q[0],0),p(q[2],0),pink,2.5);
 }
}];
