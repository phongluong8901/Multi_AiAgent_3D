import {V,blue,amber,pink,green} from '../diagram';
import {rectangle} from '../sceneKit';
import type {Unit} from './reasoningUnit';

export const experimentUnits:Unit[]=[
{
 grade:2,slug:'possibility',topic:'probability',title:'Chắc chắn, có thể và không thể',
 given:'Hộp chỉ có thẻ xanh và đỏ. Mỗi thẻ đều lấy được. Rút một thẻ, không nhìn vào hộp.',
 axes:[['Thẻ xanh x',0,6,4],['Thẻ đỏ y',1,5,3]],warning:'Có thể xảy ra chưa có nghĩa là chắc chắn. Thử đặt số thẻ xanh bằng 0.',
 rules:[
  ['Số thẻ cho kết quả xanh','N_X=x','Mỗi thẻ có một vị trí. Chỉ các vị trí chứa thẻ xanh cho đúng màu yêu cầu.',
   'Nếu x bằng 0 thì không thể rút xanh. Nếu x lớn hơn 0 thì có thể, nhưng luôn còn thẻ đỏ nên chưa chắc chắn.',x=>x,x=>x?'Có thể rút xanh · số thẻ xanh':'Không thể rút xanh · số thẻ xanh'],
  ['Số thẻ cho kết quả xanh hoặc đỏ','N=x+y','Không có màu thứ ba trong hộp. Mỗi thẻ thuộc đúng một trong hai nhóm.',
   'Gộp hai nhóm thu được cả hộp. Vì luôn có ít nhất một thẻ, chắc chắn rút được xanh hoặc đỏ.',(x,y)=>x+y,(x,y)=>'Chắc chắn · '+x+' + '+y],
  ['Số thẻ cho kết quả tím','N_T=0','Kiểm tra hai nhóm trong hộp, không nhóm nào chứa thẻ tím.',
   'Mỗi lần chỉ lấy thẻ có sẵn nên rút thẻ tím không thể xảy ra.',()=>0,()=>'Không thể · số thẻ tím'],
  ['Số màu có thể rút','x=0\\Rightarrow k=1,\\quad x>0\\Rightarrow k=2','Nhóm đỏ luôn có thẻ nên đã có một màu có thể rút.',
   'Chỉ thêm một màu khi nhóm xanh có ít nhất một thẻ. Nhiều thẻ cùng màu vẫn chỉ cho một tên màu.',x=>1+Number(x>0),x=>x?'Đỏ và xanh · số màu':'Chỉ có đỏ · số màu']
 ],
 draw(g,x,y,i){
  [x,y].forEach((n,k)=>{
   const c=k?pink:blue;
   g.point(new V(-1.4,-k*1.65),k?'Đỏ':'Xanh',c);
   for(let j=0;j<n;j++){
    const b=-k*1.65;
    rectangle(g,j,b-.45,.78,.9,c);
    if(i===1||!i&&!k||i===3&&!j)g.point(new V(j+.39,b),'',amber,1.25);
   }
   if(!n)g.point(new V(.4,-k*1.65),'Trống',blue);
  });
  if(i===2)g.point(new V(1,-3.3),'Tím · 0',amber);
 }
},
{
 grade:3,slug:'outcomes',topic:'probability',title:'Khả năng xảy ra khi ghép hai thẻ',
 axes:[['Số chữ x',2,4,3],['Số nhãn số y',2,5,4]],
 given:'Hộp chữ có x thẻ khác nhau từ A. Hộp số có y thẻ ghi từ 1 đến y. Lấy một thẻ mỗi hộp, đọc chữ trước.',
 warning:'Một cặp chỉ được đếm một lần. A1 và B1 là hai kết quả khác nhau.',
 rules:[
  ['Số kết quả có thể xảy ra','N=x\\times y','Giữ chữ đầu tiên, ghép lần lượt với từng số. Làm như vậy được y cặp.',
   'Lặp lại cho x chữ. Hai chữ khác nhau không cho cùng một cặp, nên có x nhóm, mỗi nhóm y cặp.',(x,y)=>x*y,(x,y)=>x+' × '+y],
  ['Số kết quả không có chữ A','N=(x-1)y','Gạch hàng chữ A trong bảng. Còn x − 1 hàng đầy đủ.',
   'Mỗi hàng còn lại có y ô, mỗi ô tương ứng một kết quả không chứa A.',(x,y)=>(x-1)*y,(x,y)=>(x-1)+' × '+y],
  ['Số kết quả có chữ A hoặc số 1','N=y+x-1','Hàng A có y ô. Cột 1 có x ô. Ô A1 nằm trong cả hai nhóm.',
   'Cộng hai số rồi bỏ một lần đếm lặp ô A1. Vẫn giữ A1 trong kết quả.',(x,y)=>y+x-1,(x,y)=>y+' + '+x+' − 1'],
  ['Số kết quả không có A và cũng không có số 1','N=(x-1)(y-1)','Bỏ hàng A và cột 1 khỏi bảng.',
   'Phần còn lại có x − 1 hàng, mỗi hàng y − 1 ô. Hai điều kiện đều được thỏa mãn.',(x,y)=>(x-1)*(y-1),(x,y)=>(x-1)+' × '+(y-1)]
 ],
 draw(g,x,y,i){
  for(let a=0;a<x;a++)for(let b=0;b<y;b++){
   const selected=[true,a>0,a*b===0,a*b>0][i],p=new V(1.7*b,-1.3*a);
   rectangle(g,p.x-.78,p.y-.58,1.56,1.16,selected?green:blue);
   g.point(p,String.fromCharCode(65+a)+(b+1),selected?amber:blue,.75);
  }
 }
},
{
 grade:4,slug:'tallies',topic:'probability',title:'Số lần xuất hiện trong phép thử',
 axes:[['Số lần ra A trong 10 lượt đầu x',0,10,6],['Số lần ra A trong 10 lượt sau y',0,10,5]],
 given:'Lật một tấm bìa hai mặt A và B. Ghi riêng hai đợt, mỗi đợt đúng 10 lần.',
 warning:'Đây là số liệu đã quan sát. Không dùng chúng để khẳng định chắc chắn lần tiếp theo.',
 rules:[
  ['Số lần thấy mặt B','B=(10-x)+(10-y)','Mỗi lượt ghi đúng một trong hai mặt. Ở mỗi đợt lấy tổng lượt bớt số lần thấy A.',
   'Cộng số lần thấy B của hai đợt vì chúng không có lượt chung.',(x,y)=>20-x-y,(x,y)=>(10-x)+' + '+(10-y)],
  ['Độ chênh số lần ra A giữa hai đợt','d=|x-y|','Ghép mỗi vạch A ở hàng ít hơn với một vạch ở hàng nhiều hơn.',
   'Các vạch chưa ghép được là phần chênh lệch. Lấy số lớn trừ số bé nên kết quả không âm.',(x,y)=>Math.abs(x-y),(x,y)=>Math.max(x,y)+' − '+Math.min(x,y)],
  ['Số lượt phải đổi mặt để hai mặt xuất hiện bằng nhau','k=|10-(x+y)|','Hai mặt có số lần bằng nhau khi mỗi mặt xuất hiện 10 lần.',
   'Mỗi lần đổi một kết quả của mặt nhiều sang mặt ít thì số lần A tiến đúng một đơn vị về 10. Số lượt ít nhất là khoảng cách đến 10.',(x,y)=>Math.abs(10-x-y),(x,y)=>'Khoảng cách từ '+(x+y)+' tới 10']
 ],
 draw(g,x,y,i){
  let left=Math.abs(10-x-y);
  [x,y].forEach((n,k)=>{
   for(let j=0;j<10;j++){
    const a=j<n;
    const hit=[!a,a&&j>=Math.min(x,y),left>0&&a===(x+y>10)][i];
    if(i===2&&hit)left--;
    const u=j+Number(j>=5)*.5;
    g.point(new V(u,-k*1.6),a?'A':'B',a?green:blue,.8);
    if(hit)g.circle(new V(u,-k*1.6),.45,amber);
   }
  });
 }
},
{
 grade:5,slug:'relative',topic:'probability',title:'Tỉ số số lần thành công và tổng số lượt',
 axes:[['Số lần thành công x',0,10,6],['Số lượt bổ sung y',1,10,5]],
 given:'Trong 10 lượt đầu có x lần thành công. Thử thêm y lượt. Các tỉ lệ dưới đây tính theo phần trăm.',
 warning:'Khi ghép đợt phải cộng cả số thành công và tổng lượt, không lấy trung bình đơn hai tỉ lệ.',
 rules:[
  ['Tỉ lệ sau khi tất cả lượt bổ sung đều thành công (%)','p=100\\frac{x+y}{10+y}','Cộng y vào số thành công ban đầu. Tổng lượt cũng tăng y.',
   'Mỗi lượt được tính một lần nên tỉ số mới là (x + y)/(10 + y). Nhân với 100 để đổi ra phần trăm.',(x,y)=>100*(x+y)/(10+y),(x,y)=>'100 × '+(x+y)+' ÷ '+(10+y)],
  ['Tỉ lệ khi tất cả lượt bổ sung đều thất bại (%)','q=100\\frac{x}{10+y}','Đợt bổ sung không thêm lần thành công nào.',
   'Tử vẫn là x trong khi mẫu tăng thành 10 + y. Đổi thương đó ra phần trăm.',(x,y)=>100*x/(10+y),(x,y)=>'100 × '+x+' ÷ '+(10+y)],
  ['Độ chênh hai kịch bản (điểm phần trăm)','p-q=100\\frac{y}{10+y}','Hai tỉ lệ có chung tổng số lượt. Chỉ y kết quả ở đợt bổ sung khác nhau.',
   'Trừ hai tử số khi quy về cùng mẫu. Phần x triệt tiêu nên chênh lệch không phụ thuộc kết quả trước.',(_,y)=>100*y/(10+y),(_,y)=>'100 × '+y+' ÷ '+(10+y)],
  ['Tỉ lệ thất bại nếu mọi lượt bổ sung thành công (%)','100-p=100\\frac{10-x}{10+y}','Mọi lượt thất bại đều thuộc đợt đầu, có 10 − x lượt.',
   'Chia cho tổng 10 + y rồi nhân 100. Hai phần thành công và thất bại cộng lại đúng 100%.',(x,y)=>100*(10-x)/(10+y),(x,y)=>'100 × '+(10-x)+' ÷ '+(10+y)]
 ],
 draw(g,x,y,i){
  for(let j=0;j<10+y;j++){
   const k=j>=10,win=k?i!==1:j<x,u=j%10,b=k?-1.5:0;
   const hit=[win,win,k,!win][i];
   rectangle(g,u,b,.9,.9,win?green:pink);
   if(hit)g.point(new V(u+.45,b+.45),'',amber,1.4);
  }
  g.point(new V(4.5,1.55),'Đợt đầu · '+x+'/10',green);
  g.point(new V(4.5,-2.2),'Thêm '+y+' lượt',amber);
 }
}];
