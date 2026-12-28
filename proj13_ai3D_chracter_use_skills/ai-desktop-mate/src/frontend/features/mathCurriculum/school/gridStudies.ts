import {V,blue,green,pink,amber,mix,seq,type Diagram} from '../diagram';
import {rectangle,fixed} from '../sceneKit';
import {study,type Study} from './study';

function lattice(g:Diagram,x:number,y:number,hit:(a:number,b:number)=>boolean){
 for(let a=0;a<x;a++)for(let b=0;b<y;b++)rectangle(g,a,b,1,1,hit(a,b)?amber:blue);
 g.point(new V(x/2,-.6),x+' cột',green);g.point(new V(-.65,y/2),y+' hàng',green);
}
const grids:Study[]=[
{
 grade:4,slug:'tiling',title:'Sân lát gạch',geometry:true,topic:'rectangle',axes:[['Số cột',4,10,7],['Số hàng',4,8,5]],
 given:'Lát kín sân chữ nhật bằng các viên gạch vuông bằng nhau.',warning:'Một cạnh giáp hai viên chỉ là một đoạn mạch.',
 rules:[
  ['Viên nằm hẳn trong sân','(x-2)*(y-2)','Bỏ hai hàng ngoài và hai cột ngoài. Phần lõi vẫn là hình chữ nhật.'],
  ['Viên chỉ chạm một cạnh sân','2*(x-2)+2*(y-2)','Bỏ bốn góc trước. Cộng hai dải ngang và hai dải dọc còn lại.'],
  ['Đoạn mạch giữa hai cột','(x-1)*y','Có x − 1 đường dọc bên trong, mỗi đường qua y viên.'],
  ['Đoạn mạch trong sân','(x-1)*y+(y-1)*x','Đếm riêng mạch dọc và mạch ngang, mỗi đoạn thuộc đúng một hướng.'],
  ['Giao điểm của bốn viên','(x-1)*(y-1)','Mỗi đường dọc trong sân cắt mỗi đường ngang trong sân đúng một lần.'],
  ['Góc lưới kể cả ngoài biên','(x+1)*(y+1)','Có thêm một đường bao ở mỗi hướng so với số khoảng. Ghép từng đường dọc với từng đường ngang.']
 ],
 draw(g,x,y,i){
  lattice(g,x,y,(a,b)=>Number(a===0||a===x-1)+Number(b===0||b===y-1)===i&&i<2);
  if(i===2||i===3)for(let a=1;a<x;a++)g.edge(new V(a,0),new V(a,y),amber,2);
  if(i===3)for(let b=1;b<y;b++)g.edge(new V(0,b),new V(x,b),green,2);
  if(i>=4){const d=5-i;for(let a=d;a<=x-d;a++)for(let b=d;b<=y-d;b++)g.point(new V(a,b));}
 }
},{
 grade:4,slug:'mean',title:'Điều chỉnh trung bình',axes:[['Số bạn ban đầu',3,8,4],['Trung bình số thẻ',9,14,10]],
 given:'Mỗi bạn đang có số thẻ bằng mức trung bình. Xét riêng từng thay đổi.',warning:'Khi thêm hoặc bớt người phải cập nhật cả tổng lẫn số người.',
 rules:[
  ['Số thẻ bạn mới cần có để trung bình tăng một','(x+1)*(y+1)-x*y','Tổng cần đạt bằng số bạn mới nhân mức trung bình mới. Trừ tổng ban đầu để tìm phần thiếu.'],
  ['Tổng thẻ cần bổ sung để trung bình tăng hai','x*(y+2)-x*y','Số bạn giữ nguyên. Mỗi bạn cần thêm hai thẻ để đạt mức mới.'],
  ['Tổng còn lại nếu một bạn rời nhóm','(x-1)*y','Bạn rời nhóm mang theo đúng y thẻ nên các bạn còn lại vẫn có y thẻ mỗi người.'],
  ['Số thẻ mỗi bạn mới nếu thêm hai bạn bằng nhau để trung bình tăng hai','((x+2)*(y+2)-x*y)/2','Phần tăng của tổng chia đều cho hai người mới.'],
  ['Số thẻ bạn mới nếu trung bình giảm một','(x+1)*(y-1)-x*y','Tổng sau khi thêm người là (x + 1) lần mức y − 1. Lấy đi phần cũ.']
 ],
 draw(g,x,y,i,v){
  const n=x+[1,0,-1,2,1][i],m=y+[1,2,0,2,-1][i];
  for(let j=0;j<n;j++){
   rectangle(g,j,0,.8,j<x?y:v,j<x?blue:green);
   if(i===1)rectangle(g,j,y,.8,2,green);
  }
  g.edge(new V(0,m),new V(n,m),amber,2);g.point(new V(n,m),'TB '+m);
 }
},{
 grade:4,slug:'fraction',title:'Hai phần cùng đơn vị',axes:[['Số phần lấy lần đầu',2,5,4],['Số phần lấy lần sau',1,2,1]],
 given:'Một dải giấy chia 12 phần bằng nhau. Hai lần lấy ở hai đầu.',warning:'Tử số đếm số phần, mẫu số đếm số phần bằng nhau của dải ban đầu.',
 rules:[
  ['Phần giấy còn lại','(12-x-y)/12','Hai phần cắt không giao nhau. Bỏ tổng hai tử khỏi 12.'],
  ['Phần lần đầu nhiều hơn lần sau','(x-y)/12','Ghép từng phần bên phải với một phần bên trái rồi đếm phần thừa.'],
  ['Phần còn lại nếu lặp lại lần đầu thay cho lần sau','(12-2*x)/12','Mỗi đầu cắt x phần nên còn 12 − 2x phần.'],
  ['Phần thiếu của lần đầu để đủ nửa dải','(6-x)/12','Một nửa dải bằng sáu phần mười hai. Bù từ phần thứ x đến phần thứ sáu.'],
  ['Tỉ phần lần sau trong toàn bộ phần đã cắt','y/(x+y)','Đổi đơn vị thành tổng x + y phần đã cắt, trong đó lần sau chiếm y phần.']
 ],
 draw(g,x,y,i){
  for(let j=0;j<12;j++){
   const hit=[j>=x&&j<12-y,j>=y&&j<x,j>=x&&j<12-x,j>=x&&j<6,j>=12-y][i];
   rectangle(g,j,0,1,1,hit?amber:j<x?green:j>=12-(i===2?x:y)?pink:blue);
  }
  g.point(new V(x/2,1.6),'Lần đầu',green);g.point(new V(12-(i===2?x:y)/2,1.6),'Lần sau',pink);
  if(i===3)g.edge(new V(6,-.3),new V(6,1.3),amber,2);
 }
},{
 grade:5,slug:'resize',title:'Thay đổi kích thước ảnh',geometry:true,axes:[['Tăng chiều ngang (%)',10,50,20,5],['Giảm chiều dọc (%)',10,50,25,5]],
 given:'Ảnh ban đầu là hình vuông. Mỗi tỉ lệ thay đổi tính trên cạnh ban đầu.',warning:'Tỉ lệ diện tích bằng tích hai hệ số chiều dài.',
 rules:[
  ['Diện tích mới so với ban đầu (%)','(100+x)*(100-y)/100','Đặt cạnh ban đầu là 100. Lấy tích hai cạnh mới chia 10000 rồi nhân 100.'],
  ['Chu vi mới so với ban đầu (%)','(200+x-y)/2','Chu vi mới là hai lần tổng cạnh mới. So với 400 rồi đổi ra phần trăm.'],
  ['Phần thêm bên phải so với ảnh gốc (%)','x*(100-y)/100','Dải bên phải chỉ cao bằng chiều cao mới. Lấy diện tích dải chia diện tích gốc.'],
  ['Diện tích góc bị tính thừa khi cộng trừ trực tiếp (%)','x*y/100','Phần giao giữa dải mở rộng và dải cắt đi là hình chữ nhật cạnh x và y.'],
  ['Mức cần tăng chiều ngang để bù phần giảm dọc (%)','100*y/(100-y)','Phần mất là 100 lần y. Chia cho chiều cao còn lại để tìm chiều rộng bù vào.']
 ],
 draw(g,x,y,i,v){
  const w=i===4?v:x,h=100-y;
  rectangle(g,0,0,100,100,blue);rectangle(g,0,0,100+w,h,green);
  if(i===2||i===4)rectangle(g,100,0,w,h,amber);
  if(i===3)rectangle(g,100,h,w,y,amber);
  if(i===1)g.path([new V(),new V(100+w,0),new V(100+w,h),new V(0,h),new V()],amber);
  g.point(new V(100+w,h),'Mới',green);g.point(new V(100,100),'Gốc',blue);
 }
},{
 grade:5,slug:'pool',title:'Hai vòi và bể nước',axes:[['Vòi vào (lít/phút)',6,10,8],['Vòi ra (lít/phút)',1,4,3]],
 given:'Bể chứa tối đa 120 lít và đang có 40 lít. Lưu lượng mỗi vòi không đổi.',warning:'Chỉ trừ lưu lượng khi hai vòi chạy đồng thời.',
 rules:[
  ['Thời gian đầy khi cùng mở (phút)','80/(x-y)','Mỗi phút tăng x − y lít. Chia phần còn trống 80 lít cho mức tăng đó.'],
  ['Nước sau 5 phút cùng mở (lít)','40+5*(x-y)','Tính phần tăng trong năm phút rồi cộng với nước ban đầu.'],
  ['Thời gian xả cạn nếu chỉ mở vòi ra (phút)','40/y','Chia đúng lượng nước ban đầu cho lưu lượng xả.'],
  ['Nước thoát ra đến lúc đầy khi cùng mở (lít)','80*y/(x-y)','Nhân số phút hai vòi chạy với số lít chảy ra mỗi phút.'],
  ['Thời gian cùng mở còn cần sau 5 phút chỉ cấp nước (phút)','(80-5*x)/(x-y)','Năm phút đầu thêm 5x lít. Mức thiếu còn lại được bù với lưu lượng x − y.']
 ],
 draw(g,x,y,i){
  const start=i===4?40+5*x:40,end=i===2?0:i===1?40+5*(x-y):120;
  rectangle(g,0,0,6,6);rectangle(g,0,0,6,start/20,green);
  rectangle(g,0,Math.min(start,end)/20,6,Math.abs(end-start)/20,i===2?pink:amber);
  g.point(new V(0,start/20),start+' L',green);g.point(new V(6,end/20),end+' L');
  if(i!==2)g.point(new V(1,7),'+'+x,green);
  g.edge(new V(6,.25),new V(8,.25),pink,i===3?3:1);g.point(new V(8,.25),'−'+y,pink);
 }
},{
 grade:5,slug:'midpoints',title:'Chia tam giác bằng trung điểm',geometry:true,topic:'triangle',axes:[['Đáy BC',4,10,8],['Chiều cao AH',3,8,5]],
 given:'M, N, P lần lượt là trung điểm AB, AC, BC của tam giác ABC.',warning:'Đáy và chiều cao cùng giảm một nửa thì diện tích chỉ còn một phần tư.',
 rules:[
  ['Diện tích AMN','x*y/8','MN dài bằng nửa BC và cách A nửa chiều cao. Áp dụng công thức diện tích tam giác.'],
  ['Diện tích hình thang BMNC','3*x*y/8','Bỏ tam giác AMN chiếm một phần tư diện tích ABC, còn ba phần tư.'],
  ['Diện tích hai tam giác BMP và CNP','x*y/4','Mỗi tam giác có đáy và chiều cao bằng nửa các kích thước tương ứng của ABC. Cộng hai phần bằng nhau.'],
  ['Chiều cao từ M xuống BC','y/2','M nằm chính giữa A và B nên khoảng cách đến BC giảm một nửa so với A.'],
  ['Tổng hai đáy hình thang BMNC','3*x/2','Cộng đáy lớn BC với đường trung bình MN dài bằng nửa BC.']
 ],
 draw(g,x,y,i){
  const a=new V(x*.4,y),b=new V(),c=new V(x,0),m=mix(a,b),n=mix(a,c),p=mix(b,c);
  g.polygon([a,b,c],'ABC');g.polygon([m,n,p],'MNP',green);
  if(i<2)g.face(i?[b,m,n,c]:[a,m,n],amber,.65);
  if(i===2){g.face([b,m,p],amber,.65);g.face([c,n,p],amber,.65);}
  if(i===3)g.edge(m,new V(m.x,0),amber,2);
  if(i===4){g.edge(m,n,amber,2);g.edge(b,c,amber,2);}
  g.point(new V(a.x,0),'H');g.edge(a,new V(a.x,0),green);
 }
},{
 grade:6,slug:'divisors',title:'Lưới ước của 2ˣ · 3ʸ',topic:'number_theory',level:'advanced',axes:[['Số mũ của 2',2,6,3],['Số mũ của 3',1,5,2]],
 given:'Mỗi ước dương của N = 2ˣ · 3ʸ có dạng 2ⁱ · 3ʲ với 0 ≤ i ≤ x và 0 ≤ j ≤ y.',warning:'Số mũ bằng 0 được phép. Ước 1 nằm tại gốc lưới.',
 rules:[
  ['Số ước chẵn','x*(y+1)','Bắt buộc i từ 1 đến x, còn j có y + 1 lựa chọn.'],
  ['Số ước chia hết cho 6','x*y','Cả hai số mũ phải dương để có cả thừa số 2 và 3.'],
  ['Số ước không chia hết cho 6','x+y+1','Lấy hai trục i = 0 và j = 0. Gốc thuộc cả hai nên chỉ đếm một lần.'],
  ['Số ước chia hết cho 4 nhưng không chia hết cho 3','x-1','Cố định j = 0, chỉ lấy i từ 2 tới x.'],
  ['Số ước thực sự lớn hơn 1 và nhỏ hơn N','(x+1)*(y+1)-2','Bỏ hai góc biểu diễn 1 và N khỏi toàn bộ lưới.'],
  ['Tổng các ước lẻ','(3^(y+1)-1)/2','Các ước lẻ là 1, 3, …, 3ʸ. Nhân tổng với 3 rồi trừ tổng ban đầu, chỉ còn 3^(y+1) − 1.'],
  ['Tổng mọi ước dương','(2^(x+1)-1)*(3^(y+1)-1)/2','Nhân hai tổng lũy thừa liên tiếp của 2 và 3. Khai triển cho đúng một số hạng ứng với mỗi ô.']
 ],
 draw(g,x,y,i){
  for(let a=0;a<=x;a++)for(let b=0;b<=y;b++){
   const hit=[a>0,a*b>0,a*b===0,a>=2&&!b,a+b>0&&a+b<x+y,!a,true][i];
   const p=new V(a*2,b*1.25);g.point(p,String(2**a*3**b),hit?amber:blue,hit?1:.55);
   if(a)g.path([p,new V(p.x-2,p.y)],green,.45);
   if(b)g.path([p,new V(p.x,p.y-1.25)],green,.45);
  }
 }
},{
 grade:6,slug:'segments',title:'Đếm đoạn thẳng',geometry:true,axes:[['Số điểm thẳng hàng',5,12,7],fixed],
 given:'Đặt x điểm phân biệt theo thứ tự trên một đường thẳng.',warning:'Đổi thứ tự hai đầu mút không tạo đoạn mới.',
 rules:[
  ['Đoạn có hai đầu bất kỳ','x*(x-1)/2','Chọn đầu thứ nhất rồi chọn đầu khác nó. Mỗi đoạn được chọn theo hai chiều.'],
  ['Đoạn chứa ít nhất một điểm ở giữa','(x-1)*(x-2)/2','Bỏ x − 1 đoạn nối hai điểm kề khỏi tổng số đoạn.'],
  ['Đoạn có đúng một đầu ở ngoài cùng','2*(x-2)','Chọn một trong hai đầu ngoài và một trong x − 2 điểm trong.'],
  ['Đoạn có cả hai đầu bên trong','(x-2)*(x-3)/2','Chọn hai điểm trong theo thứ tự rồi chia đôi vì đoạn không có hướng.'],
  ['Đoạn có điểm thứ ba nằm hẳn bên trong','2*(x-3)','Đầu bên trái có hai cách chọn, đầu bên phải có x − 3 cách.']
 ],
 draw(g,x,_y,i){
  for(let a=0;a<x;a++){
   g.point(new V(a,0),String(a+1),green);
   for(let b=a+1;b<x;b++)if([true,b>a+1,(a===0)!==(b===x-1),a>0&&b<x-1,a<2&&b>2][i])
    g.path(seq(25,j=>new V(a+(b-a)*j/24,(b-a)*Math.sin(Math.PI*j/24)/2)),amber,.75);
  }
 }
},{
 grade:6,slug:'sets',title:'Tập con có điều kiện',level:'advanced',axes:[['Số phần tử',3,6,4],fixed],
 given:'Tập gồm x phần tử phân biệt A, B, C, … Mỗi hàng biểu diễn một tập con, chấm lớn là phần tử được chọn. Các hàng nền xanh lục thỏa yêu cầu.',warning:'Tập rỗng là tập con nhưng không phải tập con khác rỗng.',
 rules:[
  ['Tập con khác rỗng','2^x-1','Mỗi phần tử có hai trạng thái độc lập. Bỏ đúng hàng không chọn gì.'],
  ['Tập chứa cả A và B','2^(x-2)','Cố định A và B được chọn. Các phần tử khác tùy ý.'],
  ['Tập chứa đúng một trong A và B','2*2^(x-2)','Có hai cách chọn phần tử bắt buộc trong cặp, rồi chọn tự do phần còn lại.'],
  ['Tập chứa A hoặc B hoặc cả hai','3*2^(x-2)','Cặp đầu có ba trạng thái hợp lệ. Mỗi trạng thái ghép được với mọi cách chọn phần còn lại.'],
  ['Tập có ít nhất hai phần tử','2^x-x-1','Loại tập rỗng và x tập đơn khỏi tất cả các lựa chọn.']
 ],
 draw(g,x,_y,i){
  const n=Math.min(8,2**x);
  for(let k=0;k<2**x;k++){
   const a=Math.floor(k/n)*(x+2),b=-(k%n);
   const hit=[k>0,(k&3)===3,[1,2].includes(k&3),!!(k&3),!!(k&(k-1))][i];
   if(hit)rectangle(g,a-.45,b-.4,x-.1,.8,green);
   for(let j=0;j<x;j++){
    if(!b)g.point(new V(a+j,1),String.fromCharCode(65+j),green,.5);
    g.point(new V(a+j,b),'',k&(1<<j)?amber:blue,k&(1<<j)?1:.32);
   }
  }
 }
}];
export const gridStudies=grids.map(study);
