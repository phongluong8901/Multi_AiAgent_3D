import {V,blue,green,amber,pink,type Diagram} from '../diagram';
import {rectangle,fixed} from '../sceneKit';
import {study,type Study} from './study';

// Mỗi hàng biểu diễn một nhóm thật. Màu hổ phách chỉ những vật đang đếm.
function row(g:Diagram,n:number,y:number,selected:(i:number)=>boolean,color=blue){
  for(let i=0;i<n;i++)g.point(new V(i,y),'',selected(i)?amber:color,1.65);
}
const studies:Study[]=[
{
 grade:1,slug:'queue',title:'Thứ tự trong hàng',axes:[['Số bạn trước An',1,8,3],['Số bạn sau An',1,8,5]],
 given:'Các bạn xếp một hàng, đầu hàng bên trái.',warning:'An thuộc cả hai lượt đếm từ đầu và từ cuối.',
 rules:[
  ['Vị trí An từ đầu','x+1','Đếm hết các bạn phía trước rồi đếm thêm An.'],
  ['Vị trí An từ cuối','y+1','Đổi chiều đếm, bắt đầu ở người cuối cùng và dừng tại An.'],
  ['Sĩ số cả hàng','x+1+y','Tách hàng thành nhóm trước, An và nhóm sau. Ba phần không chồng lên nhau.'],
  ['Số bạn khác An','x+y','Bỏ vị trí của An, ghép hai nhóm còn lại.'],
  ['Số bạn ở giữa hai đầu hàng','x-1+1+(y-1)','Bỏ người đầu và người cuối, vẫn giữ An ở giữa.']
 ],
 draw(g,x,y,i){
  const n=x+y+1;
  row(g,n,0,k=>[k<=x,k>=x,true,k!==x,k>0&&k<n-1][i]);
  g.point(new V(x,1),'An',green);g.edge(new V(x,.25),new V(x,.85),green);
  g.point(new V(0,-1),'Đầu');g.point(new V(n-1,-1),'Cuối');
 }
},{
 grade:1,slug:'tenframe',title:'Hai khay mười ô',axes:[['Bi ở khay trên',5,9,6],['Bi ở khay dưới',1,4,3]],
 given:'Mỗi khay chứa 10 viên. Các viên bi xếp từ trái qua phải.',warning:'Ô chưa có bi vẫn tính vào sức chứa.',
 rules:[
  ['Số ô trống cả hai khay','10-x+(10-y)','Đếm riêng ô trống mỗi khay bằng cách bớt số bi khỏi 10 rồi gộp lại.'],
  ['Số bi cần thêm để đầy khay trên','10-x','Chỉ đếm ô trắng của hàng trên, mỗi ô nhận một viên.'],
  ['Số bi trên không có cặp dưới','x-y','Ghép hai viên cùng cột, phần dư nằm ở khay trên vì x lớn hơn y.'],
  ['Ô trống dưới sau khi thêm một viên','10-(y+1)','Đặt thêm vào ô trống đầu tiên rồi đếm các ô còn lại.'],
  ['Số bi còn lại sau khi lấy mỗi khay một viên','x-1+(y-1)','Cả hai khay đều có bi nên có thể bớt một viên ở mỗi hàng.']
 ],
 draw(g,x,y,i){
  [x,y].forEach((n,j)=>{
   for(let k=0;k<10;k++){
    const hit=[k>=n,!j&&k>=n,!j&&k>=y&&k<x,j===1&&k>y,k<n-1][i];
    rectangle(g,k,-j*1.55,.92,.94,hit?amber:blue);
    if(k<n||i===3&&j&&k===n)g.point(new V(k+.46,.47-j*1.55),'',i===4&&k===n-1?pink:green,1.7);
   }
  });
 }
},{
 grade:1,slug:'pages',title:'Dãy số trang',axes:[['Trang đầu',2,6,4],['Trang cuối',10,19,12]],
 given:'Đọc liên tiếp từ trang đầu đến hết trang cuối của cuốn sách 20 trang.',warning:'Nếu đọc một trang thì chưa lật sang trang khác.',
 rules:[
  ['Số trang đọc','y-x+1','Đếm từ số ngay sau x đến y được y − x trang. Thêm chính trang x.'],
  ['Số lần lật sang trang kế','y-x','Mỗi lần sang trang kế làm số trang tăng đúng một.'],
  ['Số trang bỏ qua ở đầu','x-1','Các trang đứng trước trang x bắt đầu từ 1 và kết thúc ở số liền trước x.'],
  ['Trang chưa đọc sau đoạn này','20-y','Gạch bỏ các trang từ 1 đến y khỏi đủ 20 trang.'],
  ['Trang nằm ngoài đoạn đọc','x-1+(20-y)','Hai phần ở đầu và cuối sách không trùng nhau nên cộng được.']
 ],
 draw(g,x,y,i){
  for(let k=1;k<=20;k++){
   const p=new V((k-1)%10,k<=10?1.6:0);
   const active=[k>=x&&k<=y,k>x&&k<=y,k<x,k>y,k<x||k>y][i];
   rectangle(g,p.x,p.y,.9,1.25,active?green:blue);
   g.point(p.add(new V(.45,.6)),String(k),active?amber:blue,.45);
  }
 }
},{
 grade:2,slug:'pairs',title:'Ghép đôi và ghép nhóm năm',axes:[['Số đôi',2,5,4],['Số nhóm năm',1,4,2]],
 given:'Một đội chia thành các đôi và các nhóm năm người riêng biệt.',warning:'Số nhóm và số người là hai đại lượng khác nhau.',
 rules:[
  ['Tổng số người','2*x+5*y','Mỗi đôi góp hai người, mỗi nhóm năm góp năm người.'],
  ['Số người sau khi mỗi nhóm cử một đại diện','x+4*y','Mỗi đôi còn một người, mỗi nhóm năm còn bốn người ở lại.'],
  ['Số người cần thêm để mọi nhóm đủ năm','(5-2)*x','Chỉ các đôi còn thiếu người, mỗi đôi cần thêm ba người.'],
  ['Số người được chọn nếu mỗi nhóm cử hai bạn','2*(x+y)','Gộp số nhóm trước vì mỗi nhóm đều cử hai người.'],
  ['Người chưa được chọn khi mỗi nhóm cử hai bạn','3*y','Đôi không còn ai, mỗi nhóm năm còn lại ba bạn.']
 ],
 draw(g,x,y,i){
  for(let k=0;k<x+y;k++){
   const n=k<x?2:5;
   row(g,i===2?5:n,-k,j=>[true,j>0,j>=n,j<2,j>=2][i],k<x?blue:green);
  }
 }
},{
 grade:2,slug:'ribbon',title:'Cắt băng giấy',axes:[['Số đoạn',2,8,5],['Mỗi đoạn (cm)',2,5,4]],
 given:'Từ băng giấy 50 cm, cắt rời từng đoạn bằng nhau, luôn còn một mẩu cuối.',warning:'Có mẩu cuối nên phải cắt cả ở đầu mút của đoạn cuối cùng cần lấy.',
 rules:[
  ['Chiều dài giấy còn lại (cm)','50-x*y','Mỗi lần cắt bớt y cm, sau x lần bớt tất cả x lần y.'],
  ['Vị trí nhát cắt áp chót (cm)','(x-1)*y','Từ mép trái có x − 1 khoảng bằng nhau trước nhát áp chót.'],
  ['Độ dài của hai đoạn đầu (cm)','y+y','Hai đoạn liền nhau cùng dài y cm.'],
  ['Giấy còn nếu cắt thêm một đoạn (cm)','50-(x+1)*y','Thêm một lần cắt thì dùng x + 1 đoạn, vẫn chưa hết 50 cm.'],
  ['Số mảnh kể cả mẩu cuối','x+1','Bắt đầu từ một mảnh. Mỗi nhát cắt rời làm tăng một mảnh.']
 ],
 draw(g,x,y,i){
  const n=x+Number(i===3),d=y/4;
  for(let j=0;j<n;j++)rectangle(g,j*d,0,d,.95,i===1&&j<x-1||i===2&&j<2||i===4?amber:blue);
  rectangle(g,n*d,0,12.5-n*d,.95,i===1||i===2?blue:green);
  const pos=i===1?x-1:i===2?2:n;
  g.point(new V(pos*d,1.45),pos*y+' cm');g.point(new V(12.5,-.5),'50 cm');
 }
},{
 grade:2,slug:'calendar',title:'Lịch học trong tuần',axes:[['Tuần trọn vẹn',1,6,3],['Ngày học tiếp theo',1,4,2]],
 given:'Bắt đầu từ thứ Hai. Mỗi tuần học từ thứ Hai đến thứ Sáu, nghỉ hai ngày cuối tuần.',warning:'Phần tuần lẻ ở đây chưa đến thứ Bảy.',
 rules:[
  ['Ngày học','5*x+y','Mỗi tuần trọn có năm ngày học. Cộng thêm những ngày của tuần lẻ.'],
  ['Ngày nghỉ','2*x','Mỗi tuần trọn có một thứ Bảy và một Chủ nhật.'],
  ['Ngày đến hết tuần cuối còn lại','7-y','Trong tuần lẻ đã qua y ngày, một tuần có bảy ngày.'],
  ['Ngày học còn lại của tuần cuối','5-y','Đếm từ sau ngày học thứ y đến ngày học thứ năm.'],
  ['Ngày kể cả cuối tuần đến hết tuần lẻ','7*(x+1)','Bù cho đủ tuần cuối, lúc này có thêm đúng một tuần trọn.']
 ],
 draw(g,x,y,i){
  for(let j=0;j<=x;j++)for(let k=0;k<7;k++){
   const seen=j<x||k<y,hit=[seen&&k<5,seen&&k>=5,!seen,!seen&&k<5,true][i];
   rectangle(g,k,-j,.9,.86,hit?amber:k<5?blue:pink);
   if(!j)g.point(new V(k+.45,1.4),k===6?'CN':'T'+(k+2),k<5?green:pink,.45);
  }
 }
},{
 grade:3,slug:'matches',title:'Dãy hình vuông bằng que',geometry:true,topic:'square',axes:[['Số ô liền nhau',2,9,5],fixed],
 given:'Xếp một hàng hình vuông cạnh một que. Hai ô kề dùng chung cạnh.',warning:'Cạnh chung chỉ dùng một que dù thuộc hai ô.',
 rules:[
  ['Số que cần dùng','3*x+1','Ô đầu cần bốn que. Mỗi ô sau tận dụng một que nên thêm ba que.'],
  ['Số que trên đường bao','2*x+2','Hai hàng ngang mỗi hàng x que và hai đầu mỗi đầu một que.'],
  ['Số que khi tách rời các ô','4*x','Mỗi hình vuông rời cần bốn cạnh riêng.'],
  ['Số đầu mút phân biệt','2*(x+1)','Mỗi hàng ngang có x khoảng, tương ứng x + 1 mút. Có hai hàng.'],
  ['Số que ngang khi xếp thêm một hàng bên dưới','3*x','Hàng mới dùng chung đường ngang giữa nên tổng cộng có ba đường ngang.']
 ],
 draw(g,x,_y,i){
  const h=i===4?2:1;
  for(let j=0;j<=h;j++)for(let k=0;k<x;k++){
   const a=k+(i===2?k*.32:0);
   g.edge(new V(a,j),new V(a+1,j),i===3?blue:amber);
   if(i===3){g.point(new V(k,j));if(k===x-1)g.point(new V(k+1,j));}
   if(i===2&&!j)for(const t of [a,a+1])g.edge(new V(t,0),new V(t,1),amber);
  }
  if(i!==2)for(let k=0;k<=x;k++)g.edge(new V(k,0),new V(k,h),!i||i===1&&(!k||k===x)?amber:blue);
  g.point(new V(x/2,-.7),x+' ô',green);
 }
},{
 grade:3,slug:'stairs',title:'Cầu thang giữa các tầng',axes:[['Tầng đến',3,7,5],['Bậc mỗi tầng',4,9,6]],
 given:'Từ sàn tầng 1, mỗi lần lên một tầng phải bước qua số bậc như nhau.',warning:'Không có chặng từ tầng 0 lên tầng 1 trong hành trình này.',
 rules:[
  ['Bậc cần leo','(x-1)*y','Giữa tầng 1 và tầng x có x − 1 khoảng. Mỗi khoảng có y bậc.'],
  ['Bước cả lượt lên và xuống','2*(x-1)*y','Đường về lặp đúng các bậc của đường đi theo thứ tự ngược lại.'],
  ['Bậc còn lại từ tầng 2','(x-2)*y','Loại bỏ chặng đầu tiên đã đi xong, còn x − 2 chặng.'],
  ['Bậc nếu mỗi chặng bớt một bậc','(x-1)*(y-1)','Số chặng giữ nguyên, chiều dài mỗi chặng giảm còn y − 1 bậc.']
 ],
 draw(g,x,y,i){
  const n=y-Number(i===3);
  for(let k=0;k<x;k++){
   const a=k*(n+2);g.point(new V(a,k*n),'T'+(k+1),green);
   if(k===x-1)break;
   for(let j=0;j<n;j++){
    const t=a+j,b=k*n+j;
    g.path([new V(t,b),new V(t+1,b),new V(t+1,b+1)],i===2&&!k?blue:amber);
   }
   g.edge(new V(a+n,(k+1)*n),new V(a+n+2,(k+1)*n),green);
  }
  if(i===1)g.edge(new V((x-1)*(n+2),n*(x-1)-2),new V(2,-2),pink);
 }
},{
 grade:3,slug:'packets',title:'Đóng gói có dư',axes:[['Số túi đủ',2,9,5],['Viên mỗi túi',4,9,6]],
 given:'Đã xếp đầy các túi, còn ba viên rời.',warning:'Ba viên rời ít hơn sức chứa một túi.',
 rules:[
  ['Số viên ban đầu','x*y+3','Lấy lượng trong tất cả các túi đầy cộng lại rồi thêm phần dư.'],
  ['Số viên cần thêm cho túi cuối','y-3','Túi cuối đang có ba viên nên chỉ bù phần thiếu so với y.'],
  ['Số viên khi bớt một viên mỗi túi đầy','x*(y-1)+3','Mỗi túi đủ còn y − 1 viên, giữ nguyên ba viên rời.'],
  ['Số viên ngoài túi nếu mở hai túi','2*y+3','Đổ thêm hai túi vào ba viên đang có bên ngoài.'],
  ['Tổng sức chứa khi thêm một túi','(x+1)*y','Tính theo số túi mới, mỗi túi chứa được y viên.']
 ],
 draw(g,x,y,i){
  for(let j=0;j<=x;j++){
   rectangle(g,-.5,-j-.45,y,.9,j===x?green:blue);
   row(g,y,-j,k=>[j<x||k<3,j===x&&k>=3,j===x?k<3:k<y-1,j===x?k<3:j<2,true][i],j===x&&i===1?green:blue);
  }
  g.point(new V(y+.6,-x),'Dư 3',green);
 }
}];
export const countingStudies=studies.map(study);
