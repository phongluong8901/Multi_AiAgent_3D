import {blue,amber,pink,green,V,O,mix,seq,polar,tau} from '../diagram';
import {rectangle,fixed} from '../sceneKit';
import {study,type Study} from './study';

const pack:Study[]=[
{
 grade:7,slug:'ratio',title:'Chia theo tỉ lệ liên tiếp',axes:[['Giá trị một phần',1,9,4],['Số phần của B',2,6,3]],
 given:'A có một phần, B có y phần, C gấp đôi B. Các phần bằng nhau.',warning:'Khi so sánh hai nhóm, trước hết quy về cùng một đơn vị phần.',
 rules:[
  ['Tổng ba nhóm','x*(1+3*y)','B và C chiếm 3y phần, thêm A là một phần. Nhân tổng số phần với giá trị mỗi phần.'],
  ['Phần C hơn A và B gộp lại','x*(y-1)','Từ 2y phần của C bớt y phần của B và một phần của A.'],
  ['Lượng chuyển từ C sang B để hai nhóm bằng nhau','x*y/2','Mỗi đơn vị chuyển làm chênh lệch giảm hai. Chia đôi hiệu ban đầu là xy.'],
  ['Tỉ phần của A trong tổng','1/(1+3*y)','Rút gọn x ở tử và mẫu, A chiếm một trong 1 + 3y phần.'],
  ['Tỉ số của C với A và B gộp lại','2*y/(1+y)','C có 2y phần, hai nhóm kia có 1 + y phần. Giá trị x triệt tiêu.']
 ],
 draw(g,x,y,i){
  [1,y,2*y].forEach((n,j)=>{
   g.point(new V(-1,-j*1.5+.4),'ABC'[j],green);
   for(let k=0;k<n;k++)rectangle(g,k,-j*1.5,1,.8,[true,j===2&&k>y,j===2&&k>=1.5*y,!j,j===2][i]?amber:blue);
  });
  if(i===2)rectangle(g,1.5*y,-3,.5*y,.8,pink);
  g.point(new V(.5,1.3),x+' / phần');
 }
},{
 grade:7,slug:'weighted',title:'Trung bình có trọng số',axes:[['Điểm nhóm A',6,10,8],['Điểm nhóm B',1,5,4]],
 given:'Ba bạn nhóm A đều đạt x điểm, hai bạn nhóm B đều đạt y điểm.',warning:'Hai nhóm khác sĩ số nên không thể lấy trung bình đơn giản của x và y.',
 rules:[
  ['Điểm trung bình chung','(3*x+2*y)/5','Cộng ba điểm x và hai điểm y, chia cho năm người.'],
  ['Độ lệch của trung bình chung so với trung bình hai nhóm','(x-y)/10','Quy đồng (3x + 2y)/5 trừ (x + y)/2 về mẫu số 10 rồi thu gọn.'],
  ['Điểm trung bình khi thêm một bạn đạt 10','(3*x+2*y+10)/6','Cộng 10 vào tổng rồi chia đều cho sáu người.'],
  ['Mức tăng trung bình khi một bạn B đạt điểm x thay cho y','(x-y)/5','Một điểm tăng x − y. Số người giữ nguyên nên mức tăng được chia cho năm.'],
  ['Tổng điểm còn thiếu so với mức tuyệt đối','3*(10-x)+2*(10-y)','Mỗi bạn A thiếu 10 − x và mỗi bạn B thiếu 10 − y, cộng theo số bạn.']
 ],
 draw(g,x,y,i){
  const list=[x,x,x,y,i===3?x:y];if(i===2)list.push(10);
  const avg=list.reduce((s,t)=>s+t)/list.length;
  list.forEach((v,k)=>{
   rectangle(g,k*1.5,0,1,v,k<3?blue:green);g.point(new V(k*1.5+.5,v),String(v));
   if(i===4&&v<10)rectangle(g,k*1.5,v,1,10-v,pink);
  });
  g.edge(new V(0,avg),new V(9,avg),amber,2);
  if(i===1||i===3){const old=i===1?(x+y)/2:(3*x+2*y)/5;g.edge(new V(0,old),new V(9,old),pink);}
 }
},{
 grade:8,slug:'frame',title:'Biến đổi hiệu diện tích',topic:'identities',geometry:true,axes:[['Cạnh ngoài x',7,12,10],['Bề dày y',1,3,2]],
 given:'Một khung vuông có đường viền rộng y ở cả bốn phía, 2y < x.',warning:'Mỗi cạnh lỗ vuông mất hai đoạn y, mỗi góc chỉ tính một lần.',
 rules:[
  ['Diện tích vành khung','4*y*(x-y)','Lấy x² trừ (x − 2y)². Dùng hiệu hai bình phương được 2y(2x − 2y).'],
  ['Diện tích bốn dải không tính các góc','4*y*(x-2*y)','Mỗi dải giữa hai góc có kích thước y và x − 2y. Bốn dải rời nhau.'],
  ['Diện tích bị đếm hai lần nếu cộng bốn dải dài x','4*y^2','Mỗi cặp dải kề nhau trùng một hình vuông cạnh y. Có đúng bốn góc.'],
  ['Tổng chu vi biên ngoài và trong','8*(x-y)','Cộng 4x với 4(x − 2y) rồi đặt 8 làm nhân tử chung.'],
  ['Tỉ số diện tích lỗ và khung','(x-2*y)^2/(4*y*(x-y))','Tử số là bình phương cạnh lỗ. Mẫu bằng hiệu diện tích ngoài và diện tích lỗ, dương vì 2y < x.']
 ],
 draw(g,x,y,i){
  const z=[0,y,x-y,x];
  for(let j=0;j<3;j++)for(let k=0;k<3;k++){
   const d=Number(j!==1)+Number(k!==1);
   rectangle(g,z[j],z[k],z[j+1]-z[j],z[k+1]-z[k],[d>0,d===1,d===2,false,!d][i]?amber:blue);
  }
  if(i===3)for(const t of [0,y])rectangle(g,t,t,x-2*t, x-2*t,green);
  g.point(new V(y,y),'M');g.point(new V(x-y,x-y),'N');
 }
},{
 grade:8,slug:'parallel',title:'Đường song song trong tam giác',topic:'triangle',geometry:true,axes:[['Độ dài AM',2,7,4],['Độ dài MB',1,6,3]],
 given:'M nằm giữa A và B. Qua M kẻ MN song song BC với N trên AC. BC = 12 và chiều cao từ A bằng 3/4 AB.',warning:'Tỉ số diện tích của hai tam giác đồng dạng là bình phương tỉ số cạnh.',
 rules:[
  ['Độ dài MN','12*x/(x+y)','Hai tam giác AMN và ABC đồng dạng do có hai cặp góc bằng nhau, nên MN/BC = AM/AB.'],
  ['Chiều cao hình thang BMNC','3*y/4','Chiều cao tam giác nhỏ là 3x/4. Trừ khỏi chiều cao 3(x + y)/4 của tam giác lớn.'],
  ['Diện tích tam giác AMN','9*x^2/(2*(x+y))','Nhân đáy MN = 12x/(x + y) với chiều cao 3x/4 rồi chia hai.'],
  ['Diện tích hình thang BMNC','9*y*(2*x+y)/(2*(x+y))','Hai đáy 12 và 12x/(x + y) cách nhau 3y/4. Nhân nửa tổng đáy với khoảng cách này.'],
  ['Tỉ số diện tích AMN và BMNC','x^2/(y*(2*x+y))','Chia diện tích hai phần cho diện tích ABC. Lấy x² chia cho (x + y)² − x² rồi phân tích mẫu.']
 ],
 draw(g,x,y,i){
  const a=new V(Math.sqrt(7)*(x+y)/4,.75*(x+y)),b=O,c=new V(12,0),m=mix(a,b,x/(x+y)),n=mix(a,c,x/(x+y));
  g.polygon([a,b,c],'ABC');g.point(m,'M');g.point(n,'N');g.edge(m,n,green,2);
  if(i===1)g.edge(m,new V(m.x,0),amber,2);
  if(i===2||i===4)g.face([a,m,n],amber,.6);
  if(i>=3)g.face([m,b,c,n],green,.45);
 }
},{
 grade:9,slug:'roots',title:'Viète và tổng lũy thừa',level:'advanced',topic:'equations',axes:[['Tổng nghiệm x',5,8,6],['Tích nghiệm y',1,5,4]],
 given:'Gọi a, b là hai nghiệm của t² − xt + y = 0, với x² > 4y và y > 0.',warning:'Các tổng đối xứng không cần chọn thứ tự hai nghiệm. Mẫu chứa ab chỉ hợp lệ khi y khác 0.',
 rules:[
  ['Tổng a³ + b³','x^3-3*x*y','Khai triển (a + b)³ rồi bớt 3ab(a + b).'],
  ['Tổng a⁴ + b⁴','(x^2-2*y)^2-2*y^2','Bình phương tổng a² + b² = x² − 2y rồi trừ hai lần a²b².'],
  ['Tổng a⁵ + b⁵','x^5-5*x^3*y+5*x*y^2','Nhân t² = xt − y với t³ và cộng cho hai nghiệm. Thay tổng bậc bốn và ba rồi thu gọn.'],
  ['Tổng a/b + b/a','(x^2-2*y)/y','Quy đồng mẫu ab rồi dùng a² + b² = (a + b)² − 2ab.'],
  ['Tổng các nghịch đảo lập phương','(x^3-3*x*y)/y^3','Đưa về tổng lập phương trên (ab)³ rồi thay hai hệ thức Viète.'],
  ['Tích (a² + 1)(b² + 1)','y^2+x^2-2*y+1','Khai triển được (ab)² + a² + b² + 1. Thay a² + b² bằng x² − 2y.'],
  ['Tổng (a − 1)² và (b − 1)²','x^2-2*y-2*x+2','Cộng hai bình phương sau khi khai triển. Các hạng tuyến tính có tổng −2x.']
 ],
 draw(g,x,y,i){
  const d=Math.sqrt(x*x-4*y),a=(x-d)/2,b=(x+d)/2;
  const h=(u:number,v:number)=>[u**3,u**4,u**5,u/v,1/u**3,u*u+1,(u-1)**2][i];
  const p=h(a,b),q=h(b,a),scale=4/Math.max(p,q);
  g.edge(O,new V(x,0),blue);g.path(seq(81,j=>{const t=j*x/80;return new V(t,(t*t-x*t+y)*5/(x*x));}),blue);
  for(const [u,w,label] of [[a,p,'a'],[b,q,'b']] as const){
   g.point(new V(u,0),label,green);g.edge(new V(u,0),new V(u,w*scale),amber,2);
   if(w*scale>.5)g.point(new V(u,w*scale),String(Number(w.toPrecision(4))));
  }
 }
},{
 grade:9,slug:'tangents',title:'Hai tiếp tuyến từ một điểm',topic:'circle',geometry:true,axes:[['Bán kính x',2,5,4],['Khoảng cách OP',6,10,8]],
 given:'PA và PB tiếp xúc đường tròn tâm O tại A và B. H là giao của AB với OP, OP = y > x.',warning:'AB là dây tiếp điểm, không phải đường kính.',
 rules:[
  ['Độ dài OH','x^2/y','Tam giác OAP vuông ở A. Hệ thức hình chiếu OA² = OH × OP cho kết quả.'],
  ['Độ dài PH','(y^2-x^2)/y','H nằm giữa O và P. Trừ OH = x²/y khỏi OP.'],
  ['Độ dài dây tiếp điểm AB','2*x*sqrt(y^2-x^2)/y','PA = √(y² − x²). Tính đường cao AH bằng OA × PA / OP rồi nhân hai nhờ đối xứng.'],
  ['Diện tích tứ giác OAPB','x*sqrt(y^2-x^2)','Hai tam giác vuông chung cạnh huyền OP bằng nhau. Cộng diện tích với hai cạnh góc vuông x và PA.'],
  ['Diện tích tam giác PAB','x*(y^2-x^2)^(3/2)/y^2','Lấy nửa dây AB nhân với đường cao PH. Rút gọn tích của căn bậc hai và bình phương PA.'],
  ['Bán kính đường tròn qua O, A, P, B','y/2','Hai góc OAP và OBP cùng vuông nên O, A, P, B nằm trên đường tròn đường kính OP.']
 ],
 draw(g,x,y,i){
  const u=x*x/y,v=Math.sqrt(x*x-u*u),a=new V(u,v),b=new V(u,-v),p=new V(y,0),h=new V(u,0);
  g.circle(O,x);g.polygon([O,a,p,b],'OAPB',green);g.edge(O,p);g.edge(a,b);g.point(h,'H');
  if(i<3)g.edge([O,p,a][i],i===2?b:h,amber,2);
  if(i===3||i===4)g.face(i===3?[O,a,p,b]:[a,p,b],amber,.5);
  if(i===5)g.circle(mix(O,p),y/2,amber);
 }
},{
 grade:10,slug:'polygon',title:'Đếm hình trong đa giác lồi',geometry:true,level:'advanced',axes:[['Số đỉnh x',5,10,7],fixed],
 given:'Đa giác lồi nghiêm ngặt có x đỉnh. Các hình được chọn đều có đỉnh thuộc tập này.',warning:'Khi đếm giao điểm, phân biệt số cặp đường cắt nhau với số vị trí giao nhau.',
 rules:[
  ['Số cặp đường chéo cắt nhau bên trong','x*(x-1)*(x-2)*(x-3)/24','Mỗi bộ bốn đỉnh xác định đúng một cặp đường chéo cắt nhau trong tứ giác. Mỗi cặp cắt nhau cho lại bốn đỉnh.'],
  ['Tam giác chứa một đỉnh A cố định','(x-1)*(x-2)/2','Cố định A rồi chọn hai đỉnh khác trong x − 1 đỉnh, không xét thứ tự.'],
  ['Tam giác không chứa đỉnh A','(x-1)*(x-2)*(x-3)/6','Bỏ A rồi chọn bộ ba đỉnh. Mỗi bộ có sáu thứ tự.'],
  ['Tam giác có đúng hai cạnh của đa giác','x','Hai cạnh phải kề nhau. Chọn đỉnh chung, hai đỉnh còn lại là hai láng giềng duy nhất.'],
  ['Tam giác có đúng một cạnh của đa giác','x*(x-4)','Chọn một cạnh. Loại hai đầu cạnh và hai đỉnh kề bên ngoài cạnh trước khi chọn đỉnh thứ ba.'],
  ['Tam giác không có cạnh nào của đa giác','x*(x-4)*(x-5)/6','Từ tổng x(x − 1)(x − 2)/6 trừ x hình có hai cạnh và x(x − 4) hình có một cạnh.']
 ],
 draw(g,x,_y,i){
  const ps=seq(x,k=>polar(3,k*tau/x));g.polygon(ps,'ABCDEFGHIJ');
  if(!i)for(let a=0;a<x;a++)for(let b=a+2;b<x;b++)g.path([ps[a],ps[b]],green,.65);
  const pick=[[0,1,2,3],[0,2,3],[1,2,3],[0,1,2],[0,1,3],[0,2,4]][i];
  if(i!==5||x>=6)g.polygon(pick.map(k=>ps[k]),'',amber);
  if(!i){g.edge(ps[0],ps[2],pink,2);g.edge(ps[1],ps[3],pink,2);}
 }
},{
 grade:10,slug:'teams',title:'Chọn nhóm ba người',topic:'probability',axes:[['Số người A',3,6,5],['Số người B',3,6,4]],
 given:'Hai đội A và B không giao nhau, mỗi người phân biệt. Chọn ba người không xét thứ tự. Mỗi chấm là một kết quả, màu vàng là trường hợp cần đếm.',warning:'Chọn thêm đội trưởng thì cùng một nhóm có thể tạo ba kết quả.',
 rules:[
  ['Nhóm gồm hai A và một B','x*(x-1)*y/2','Chọn cặp A không thứ tự rồi ghép với một B bất kỳ.'],
  ['Nhóm có đủ hai đội','x*y*(x+y-2)/2','Cộng hai trường hợp 2A, 1B và 1A, 2B. Đặt xy/2 ra ngoài.'],
  ['Nhóm cùng đội','(x*(x-1)*(x-2)+y*(y-1)*(y-2))/6','Chọn bộ ba hoàn toàn trong A hoặc hoàn toàn trong B. Chia cho sáu hoán vị mỗi bộ.'],
  ['Nhóm có đội trưởng thuộc A','x*(x+y-1)*(x+y-2)/2','Chọn đội trưởng trước từ A. Hai thành viên còn lại chọn trong tất cả những người còn lại.'],
  ['Nhóm có ít nhất một A','((x+y)*(x+y-1)*(x+y-2)-y*(y-1)*(y-2))/6','Lấy mọi bộ ba trừ đi các bộ chỉ gồm B.'],
  ['Xác suất có đủ hai đội khi chọn đều','3*x*y/((x+y)*(x+y-1))','Chia số nhóm có đủ hai đội cho tổng số nhóm rồi rút gọn thừa số x + y − 2.']
 ],
 draw(g,x,y,i){
  const total=x+y;
  let j=0;
  for(let a=0;a<total;a++)for(let b=a+1;b<total;b++)for(let c=b+1;c<total;c++){
   const k=Number(a<x)+Number(b<x)+Number(c<x);
   for(let captain=0;captain<(i===3?3:1);captain++){
    const valid=[k===2,k===1||k===2,k===0||k===3,captain<k,k>0,k===1||k===2][i];
    const cols=Math.ceil(Math.sqrt((i===3?3:1)*total*(total-1)*(total-2)/6));
    g.point(new V(j%cols,-Math.floor(j/cols)),'',valid?amber:blue,valid?.95:.36);j++;
   }
  }
 }
}];
export const algebraStudies=pack.map(study);
