import {register,rectangle,type Axis} from './sceneKit';
import {Diagram,V,O,tau,polar,seq,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
import type {MathGrade,MathLessonItem} from './types';
import {focusSpec} from './sceneKit';

// Mỗi bài có hai bộ dữ liệu, dùng cùng phép tính cho ví dụ và hình động.
export const curriculumAdditions:MathLessonItem[]=[];
function lesson(grade:MathGrade,title:string,formulaTeX:string,a:Axis,b:Axis,
  context:string,reason:string,conclusion:string,calc:(x:number,y:number)=>number,
  draw:(g:Diagram,x:number,y:number)=>string,geo=false){
  const id='g'+grade+'-practice-data';
  const result=(x:number,y:number)=>fmt(calc(x,y));
  register(id,a,b,(g,x,y)=>[title+'   ·   '+result(x,y),draw(g,x,y)]);
  const spec=focusSpec(id)!;
  const examples=[[a[3],b[3]],[a[2],b[1]]].map(([x,y],i)=>({
    title:i?'Thử lại với dữ liệu mới':'Đọc hình và tính',problem:context+' '+a[0]+' = '+x+', '+b[0]+' = '+y+'.',
    presetParams:{x,y},substitutionTeX:'x='+x+',\\ y='+y+'\\ \\Rightarrow\\ '+result(x,y),resultText:conclusion+' Kết quả hiển thị tối đa 6 chữ số có nghĩa.',
  }));
  curriculumAdditions.push({id,grade,title,formulaTeX,branch:geo?'geometry':'algebra',difficulty:'basic',
    branchSubLabel:geo?'Đo lường':'Thống kê và xác suất',topics:geo?[]:['probability'],
    symbols:[{symbolTeX:'x',meaning:a[0]},{symbolTeX:'y',meaning:b[0]}],
    proof:{methodName:'Suy luận từ mô hình',steps:[
      {stepTitle:'Đọc dữ kiện',explanation:context,sandboxPreset:examples[0].presetParams},
      {stepTitle:'Xác định quan hệ',explanation:reason,mathTeX:formulaTeX},
      {stepTitle:'Kiểm tra đơn vị và ý nghĩa',explanation:conclusion,sandboxPreset:examples[1].presetParams},
    ],qedTeX:formulaTeX},examples,sandboxKind:spec.sandboxKind,sandboxVariant:spec.sandboxVariant,
    defaultCamera:'front',params:spec.params,sandboxHint:reason});
}

lesson(1,'Đo đoạn thẳng bằng thước (cm)','AB=y-x',['Vạch đầu x',0,4,2],['Vạch cuối y',5,10,8],
 'Đoạn thẳng bắt đầu ở vạch x và kết thúc ở vạch y. Tìm độ dài.',
 'Mỗi khoảng giữa hai vạch liền nhau dài một xăng-ti-mét. Bỏ x khoảng đứng trước đầu A.',
 'Đếm số khoảng từ A đến B, đơn vị là cm.',(x,y)=>y-x,(g,x,y)=>{
  rectangle(g,0,-1,10,1);
  for(let i=0;i<=10;i++){g.path([new V(i,0),new V(i,-.36)]);g.point(new V(i,-.66),String(i),blue,.4);}
  for(let j=x;j<y;j++)g.edge(new V(j,.6),new V(j+1,.6),j%2?green:amber,2);
  for(const j of [x,y]){g.point(new V(j,.6),j===x?'A':'B');g.path([new V(j,.6),new V(j,0)],green);}
  return y+' − '+x+' = '+(y-x)+' cm. Mỗi đoạn màu dài 1 cm.';
 },true);
lesson(2,'Khả năng lấy được bi xanh','N=x+y',['Bi xanh x',0,6,3],['Bi cam y',0,6,2],
 'Đếm số bi trong hộp và cho biết có thể lấy được bi xanh không.',
 'Nếu hộp có bi nhưng không có bi xanh thì không thể lấy được bi xanh. Nếu tất cả đều xanh thì chắc chắn.',
 'Cần phân biệt có thể, không thể và chắc chắn. Hộp trống thì không rút được bi.',(x,y)=>x+y,(g,x,y)=>{
  rectangle(g,-1,-1,7,3);
  for(let i=0;i<x+y;i++)g.point(new V(i%6,Math.floor(i/6)),'',i<x?green:amber,2.6);
  return !x&&!y?'Hộp trống. Hãy thêm bi.':(!x?'Không thể':!y?'Chắc chắn':'Có thể')+' lấy được bi xanh.';
 });
lesson(3,'Một phần bằng nhau','x\\times y=N,\\quad N:y=x',['Số vật mỗi phần x',1,6,3],['Số phần y',2,6,4],
 'Tìm tổng số vật trong các nhóm bằng nhau và chỉ ra một phần của tổng đó.',
 'Mỗi nhóm có x vật. Cộng x đúng y lần rồi lấy một trong y nhóm.',
 'Một phần là một nhóm, không phải một vật.',(x,y)=>x*y,(g,x,y)=>{
  for(let j=0;j<y;j++){
    rectangle(g,-.5,j*1.3-.5,x,1,j?blue:green);
    for(let i=0;i<x;i++)g.point(new V(i,j*1.3),'',j?blue:green,1.35);
  }
  return 'Một phần '+y+' của '+x*y+' là '+x+'. Hàng xanh ngọc là phần được chọn.';
 });
lesson(4,'Số lần xuất hiện trong hai đợt','n=x+y',['Đợt một x',0,10,5],['Đợt hai y',0,10,7],
 'Mỗi đợt tung 10 đồng xu. Tính tổng số lần thấy mặt ngửa từ hai bảng kiểm đếm.',
 'Hai đợt không có lượt chung nên cộng hai số đếm. Vị trí các dấu chỉ dùng để kiểm đếm.',
 'Số lần xuất hiện luôn nằm trong khoảng từ 0 tới 20.',(x,y)=>x+y,(g,x,y)=>{
  [x,y].forEach((n,j)=>{g.point(new V(-1.3,2*j),'Đợt '+(j+1));for(let k=0;k<10;k++){
    const p=new V(k,2*j);g.circle(p,.34,blue);if(k<n)g.point(p,'',green,1.8);
  }});
  return x+' + '+y+' = '+(x+y)+' lần ngửa. Vòng trống ứng với mặt sấp.';
 });
lesson(5,'Tỉ số phần trăm số lần thành công','p=100\\frac{x}{x+y}\\%',['Số lần trúng x',0,12,6],['Số lần trượt y',1,12,4],
 'Tính tỉ lệ trúng đích từ số lần trúng và trượt.',
 'Tổng số lần thử là x + y. Chia số lần trúng cho tổng rồi nhân 100 để viết dưới dạng phần trăm.',
 'Kết quả đo theo phần trăm, mô tả các lần thử đã thực hiện.',(x,y)=>100*x/(x+y),(g,x,y)=>{
  const t=tau*x/(x+y);
  for(let i=0;i<x+y;i++)g.face([O,...seq(17,j=>polar(1,tau*(i+j/16)/(x+y)))],i<x?green:blue,.6);
  for(let i=0;i<x+y;i++)g.path([O,polar(1,tau*i/(x+y))]);
  g.circle(O,1);g.point(polar(1,t),'Trúng '+fmt(100*x/(x+y))+'%');
  return 'Mỗi phần là một lần thử. Vùng ngọc biểu diễn '+x+' lần trúng trên '+(x+y)+' lần.';
 });
lesson(6,'Xác suất thực nghiệm','P_{tn}=\\frac{x}{x+y}',['Số lần xảy ra x',0,10,4],['Số lần còn lại y',1,10,6],
 'Ước lượng khả năng xuất hiện mặt sáu từ kết quả gieo xúc xắc.',
 'Mỗi lượt thuộc đúng một trong hai nhóm. Dùng tổng của cả hai nhóm làm mẫu số.',
 'Tần suất quan sát có thể khác 1/6 ngay cả với xúc xắc cân đối.',(x,y)=>x/(x+y),(g,x,y)=>{
  rectangle(g,0,0,x+y,1);if(x)rectangle(g,0,0,x,1,green);
  for(let i=0;i<x+y;i++)g.point(new V(i+.5,.5),'',i<x?green:blue,1.2);
  g.point(new V((x+y)/6,1),'1/6');g.point(new V(x,0),x+'/'+(x+y),green);
  return 'So sánh mốc lí thuyết 1/6 với phần đã quan sát.';
 });
lesson(7,'Đọc biểu đồ đoạn thẳng','\\Delta=y-x',['Ngày đầu x',2,15,5],['Ngày cuối y',1,15,12],
 'Ngày đầu bán x quyển vở, ngày giữa bán 8 quyển, ngày cuối bán y quyển. Tìm mức thay đổi từ đầu đến cuối.',
 'Hai thay đổi liên tiếp là 8 − x và y − 8. Cộng lại được y − x.',
 'Dấu âm nghĩa là giảm, dấu dương nghĩa là tăng.',(x,y)=>y-x,(g,x,y)=>{
  const pts=[x,8,y].map((v,i)=>new V(i*8,v));
  g.path([new V(0,16),O,new V(16,0)]);
  pts.forEach((p,i)=>{g.point(p,'Ngày '+(i+1)+' · '+p.y);if(i)g.edge(pts[i-1],p,green);});
  g.path([pts[0],new V(16,x),pts[2]],amber);
  return 'Đường màu cam đối chiếu giá trị cuối với ngày đầu. Đơn vị là quyển vở.';
 });
lesson(8,'Xác suất từ các kết quả đồng khả năng','P(A)=\\frac{x}{x+y}',['Ô thuận lợi x',1,6,3],['Ô còn lại y',1,6,5],
 'Quay một vòng chia thành các ô bằng nhau. Tìm xác suất dừng tại ô xanh ngọc.',
 'Mỗi ô có cùng cơ hội được chọn. Cộng xác suất của x ô thuận lợi, mỗi ô có xác suất 1/(x+y).',
 'Nếu các ô không đồng khả năng thì không thể chỉ đếm ô.',(x,y)=>x/(x+y),(g,x,y)=>{
  const n=x+y;
  for(let i=0;i<n;i++){
    const color=i<x?green:purple;
    g.face([O,...seq(21,j=>polar(1,(i+j/20)*tau/n))],color,.48);
    g.edge(O,polar(1,i*tau/n),color,.6);g.point(polar(.77,(i+.5)*tau/n),String(i+1),color);
  }
  g.circle(O,1);g.point(O);return x+' trong '+n+' ô có màu xanh ngọc. Tổng xác suất của cả vòng bằng 1.';
 });
lesson(9,'Tần số tương đối và tần số ghép nhóm','f_1=\\frac{x}{x+y+5}\\times100\\%',['Nhóm [0, 2) có x bạn',1,15,6],['Nhóm [2, 4) có y bạn',1,15,9],
 'Nhóm [4, 6) có 5 bạn. Tính phần trăm học sinh thuộc nhóm thời gian đọc sách dưới 2 giờ.',
 'Các khoảng lấy đầu trái và bỏ đầu phải để mỗi quan sát được tính đúng một lần. Cỡ mẫu là x+y+5.',
 'Tổng tần số tương đối là 100% trước khi làm tròn.',(x,y)=>100*x/(x+y+5),(g,x,y)=>{
  [x,y,5].forEach((v,i)=>{
    const col=i?blue:green;
    rectangle(g,i*6,0,6,v,col);g.point(new V(i*6+3,v),fmt(v*100/(x+y+5))+'%',col);
    g.point(new V(i*6+3,0),'['+2*i+', '+(2*i+2)+')',col);
  });
  return 'Độ cao là số học sinh, nhãn phía trên là phần trăm của từng nhóm. Cỡ mẫu '+(x+y+5)+'.';
 });
lesson(10,'Sai số tuyệt đối khi làm tròn','\\Delta=|x-y|',['Giá trị đúng x',9.5,10.49,10.27,.01],['Giá trị gần đúng y',9,11,10,.1],
 'Đo khoảng cách giữa số đúng và số gần đúng trên trục số.',
 'Khoảng cách không có hướng nên lấy trị tuyệt đối của hiệu. Làm tròn x tới hàng đơn vị cho 10 và sai số không quá 0,5.',
 'Giá trị gần đúng tự chọn có thể khác giá trị làm tròn.',(x,y)=>Math.abs(x-y),(g,x,y)=>{
  rectangle(g,9.5,-.08,1,.16,green);g.path([new V(9,0),new V(11,0)]);
  g.edge(new V(x,.14),new V(y,.14),amber);
  g.point(new V(x,.14),'x = '+fmt(x),green);g.point(new V(y,.14),'y = '+fmt(y),blue);
  for(const k of [9.5,10,10.5])g.point(new V(k,0),String(k));
  return 'Mốc chuẩn 10. Sai số nếu làm tròn tới đơn vị bằng '+fmt(Math.abs(x-10))+'.';
 });
lesson(11,'Trung vị từ tần số tích lũy','M_e=10+10\\frac{N/2-x}{12}',['Tần số nhóm đầu x',1,10,4],['Tần số nhóm cuối y',1,10,7],
 'Ba khoảng [0,10), [10,20), [20,30) có tần số x, 12 và y. Ước lượng trung vị.',
 'Vì x và y đều dưới 12, nửa cỡ mẫu luôn nằm trong nhóm giữa. Nội suy tuyến tính từ điểm (10,x) đến (20,x+12).',
 'Đây là giá trị ước lượng từ mẫu ghép nhóm, giả sử số liệu trải đều trong nhóm giữa.',(x,y)=>10+10*((x+12+y)/2-x)/12,(g,x,y)=>{
  const n=x+12+y,m=10+10*(n/2-x)/12,M=new V(m,n/2);
  const pts=[O,new V(10,x),new V(20,x+12),new V(30,n)];
  pts.forEach((p,i)=>{g.point(p,String(p.y),blue);if(i)g.edge(pts[i-1],p,i===2?green:blue);});
  g.path([new V(0,n/2),M,new V(m,0)],amber);g.point(M,'N/2 = '+n/2);g.point(new V(m,0),'Me = '+fmt(m));
  return 'Trục ngang là biên nhóm. Từ nửa cỡ mẫu, dóng qua đường tích lũy rồi xuống trục ngang.';
 });
lesson(12,'Khoảng tứ phân vị và hàng rào ngoại lệ','IQR=Q_3-Q_1=y-x',['Tứ phân vị dưới x',2,6,4],['Tứ phân vị trên y',7,12,9],
 'Một mẫu có Q₁ = x, Q₃ = y. Tìm khoảng tứ phân vị và kiểm tra giá trị 16.',
 'Nửa giữa của mẫu được biểu diễn bằng hộp từ Q₁ đến Q₃. Mỗi hàng rào cách đầu hộp gần nó 1,5 lần chiều dài hộp.',
 'Giá trị nằm ngoài hai hàng rào là ngoại lệ theo quy tắc 1,5 IQR.',(x,y)=>y-x,(g,x,y)=>{
  const d=1.5*(y-x),a=x-d,b=y+d;
  g.path([new V(a,0),new V(Math.max(b,16),0)]);
  rectangle(g,x,-1,y-x,2,green);
  for(const t of [a,b]){g.edge(new V(t,-1.5),new V(t,1.5),purple);g.point(new V(t,0),fmt(t),purple);}
  g.point(new V(x,1),'Q₁');g.point(new V(y,1),'Q₃');g.point(new V(16,0),'16',16>b?pink:green);
  return 'Hai hàng rào là '+a+' và '+b+'. Giá trị 16 '+(16>b?'là':'không phải')+' ngoại lệ.';
 });
