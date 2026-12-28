import {V,O,green,amber,pink,blue,polar,seq,mix,rad,valueText as fmt,type Diagram,type Point} from '../diagram';
import {rectangle,range,fixed,register,focusSpec,type Axis} from '../sceneKit';
import {foot} from '../sceneTools';
import type {MathGrade,MathLessonItem} from '../types';

type Paint=(g:Diagram,x:number)=>[string,string];
const p=(x:number,y:number)=>new V(x,y);
function activity(name:string,tex:string,question:string,why:string,end:string,a:Axis,paint:Paint,space=false){
 return {name,tex,question,steps:[why,end],a,paint,space};
}
type Activity=ReturnType<typeof activity>;
function group(grade:MathGrade,slug:string,heading:string,main:Activity,...extra:Activity[]):MathLessonItem{
 const id='review-'+grade+'-'+slug;
 for(const task of [main,...extra])register(task===main?id:id+'|'+task.name,task.a,fixed,task.paint,task.space);
 const spec=focusSpec(id)!;
 return {id,grade,title:heading+' · '+main.name,formulaTeX:main.tex,branch:slug==='shape'?'geometry':'algebra',
  topics:['investigation'],difficulty:advanced.has(main.name)?'advanced':'basic',branchSubLabel:heading,symbols:[{symbolTeX:'x',meaning:main.a[0]}],
  sandboxKind:spec.sandboxKind,sandboxVariant:spec.sandboxVariant,params:spec.params,
  defaultCamera:spec.defaultCamera,sandboxHint:main.question,
  proof:{methodName:main.name,steps:[main.question,...main.steps].map((explanation,i)=>({
   stepTitle:['Đề bài','Lập luận','Kết luận'][i],explanation})),qedTeX:main.tex},
  examples:[main.a[3],main.a[3]===main.a[1]?main.a[2]:main.a[1]].map((x,i)=>({
    title:i?'Đổi dữ kiện':'Khám phá',problem:main.question,substitutionTeX:main.a[0]+' = '+x,
    resultText:main.steps[1],presetParams:{x}})),
  formulaSheet:extra.map(t=>({name:t.name,tex:t.tex,level:advanced.has(t.name)?'advanced':'basic',
    note:t.question,solution:{method:t.name,steps:[t.question,...t.steps]}})),
  pitfalls:['Đọc điều kiện của từng bài trước khi thay số. Các hình chỉ minh họa dữ kiện được chọn.']
 };
}

function order(g:Diagram,items:number[]):[string,string]{
 const sorted=[...items].sort((a,b)=>a-b);
 const lo=sorted[0],span=sorted[sorted.length-1]-lo||1;
 g.edge(O,p(10,0));
 sorted.forEach((v,j)=>{
  const pos=p(10*(v-lo)/span,0),label=p(j*10/(items.length-1),j%2?2:-2);
  g.edge(pos,label,green);g.point(pos,'',blue);g.point(label,String(v),amber);
 });
 return [sorted.join(' ≤ '),'Từ trái qua phải theo thứ tự tăng. Giá trị bằng nhau nằm cùng vạch.'];
}
function box(g:Diagram,a:number,h:number,d:number){
 const front=[O,p(a,0),p(a,h),p(0,h)],back=front.map(v=>v.clone().add(new V(0,0,d)));
 g.polygon(front,'ABCD');g.polygon(back,'EFGH',green);
 front.forEach((t,i)=>g.edge(t,back[i],amber));
}
function strips(g:Diagram,x:number,a:number,b:number){
 for(let j=0;j<b;j++){
  rectangle(g,x*j,0,x,1,green);
  if(j<a)rectangle(g,x*j,2,x,1);
  g.point(p(x*(j+.5),.5),String(x),amber);
 }
}
const advanced=new Set(["Hai đầu hàng đổi vị trí","Khôi phục số mất một chữ số","Trung bình khi bỏ hai cực trị","Nhiều lần rút và bù dung dịch","Tổng ước của các số từ 1 đến n","Trung tuyến nhỏ hơn nửa tổng hai cạnh","Định lý Varignon","Hệ thức Fuss cho tứ giác hai đường tròn","Định lý Napoleon","Bất phương trình lượng giác","Tổng cos cấp số cộng","Công thức Simpson có sai số"]);
export const reviewActivities=[
 group(1,'mix','Sắp xếp, đếm và nhận biết hình',
  activity('Sắp xếp cả nhóm số',String.raw`a\le b\le c`,
   'Xếp 3, 8 và số trên thanh trượt từ bé đến lớn.',
   'Trên tia số, vạch bên trái chỉ số nhỏ hơn. Đặt số mới ở bên trái 3, giữa 3 và 8 hoặc bên phải 8.',
   'Đọc từ trái qua phải và giữ đủ cả hai thẻ nếu chúng bằng nhau.',
   ['Số mới',1,10,6],(g,x)=>{
    return order(g,[3,8,x]);
   }),
  activity('Nhẩm số tròn chục',String.raw`10x+20=10(x+2)`,
   'Thêm hai bó chục vào x bó chục rồi bớt lại một bó.',
   'Đếm bó trước. Có x+2 bó sau khi thêm. Mỗi bó vẫn có mười que.',
   'Sau khi bớt một bó, còn x+1 chục.',
   ['Số chục',1,6,3],(g,x)=>{
    for(let j=0;j<x+2;j++)for(let k=0;k<10;k++)g.edge(p(j*14+k,0),p(j*14+k,12),j<x?blue:j===x?green:pink);return [10*x+' + 20 − 10 = '+10*(x+1),'Bó hồng là bó bớt đi.'];
   }),
  activity('Nhận dạng hình tròn',String.raw`\text{Tròn, không có góc}`,
   'Trong ba hình, đâu là hình tròn?',
   'Hình tam giác có ba góc. Hình vuông có bốn góc và các cạnh thẳng.',
   'Hình ở giữa có đường bao cong tròn, không có góc. Có thể lăn một chiếc đĩa theo đường bao này.',
   ['Vị trí hình',1,3,2],(g,x)=>{
    g.polygon([p(-4,-1),p(-2,-1),p(-3,1)],'',x===1?amber:blue);g.circle(O,1,x===2?amber:blue);rectangle(g,2,-1,2,2,x===3?amber:blue);return [x===2?'Đúng, hình tròn':'Hình đã chọn có góc','Chọn vị trí 1, 2 hoặc 3 từ trái sang phải.'];
   }),
  activity('Hai đầu hàng đổi vị trí',String.raw`j=9-i`,
   'Tám bạn quay ngược hàng, bạn thứ i tính từ đầu sẽ ở vị trí nào?',
   'Phía sau bạn ấy có 8−i bạn. Khi đổi đầu hàng, những bạn đó đứng trước.',
   'Tính cả bạn đang xét, vị trí mới là 8−i+1.',
   ['Vị trí',1,8,3],(g,x)=>{
    for(let j=1;j<=8;j++){g.point(p(j,1),String(j),x===j?amber:blue);g.point(p(j,-1),String(j),9-x===j?amber:blue);}g.edge(p(x,1),p(9-x,-1),amber);return ['Vị trí mới '+(9-x),'Hai hàng đánh số từ trái sang phải.'];
   }),
 ),
 group(2,'shape','Điểm và đường',
  activity('Ba điểm thẳng hàng',String.raw`A,B,C\text{ thẳng hàng khi }h=0`,
   'Đặt hai điểm A, C trên mép thước. B ở giữa theo chiều ngang, cao hơn mép thước h ô.',
   'Một đường thẳng duy nhất đi qua A và C. B nằm trên đó nếu B chạm mép thước.',
   'Khi nâng B lên dù chỉ một ô, ba điểm không còn thẳng hàng.',
   ['Độ lệch',0,3,0],(g,x)=>{
    g.edge(p(-4,0),p(4,0));g.point(p(-3,0),'A');g.point(p(3,0),'C');g.point(p(0,x),'B',amber);g.edge(O,p(0,x),pink);return [x?'Không thẳng hàng':'Ba điểm thẳng hàng','Đưa B xuống mép thước để kiểm tra.'];
   }),
  activity('Phân biệt đường cong và đường thẳng',String.raw`h=0\Rightarrow\text{đường thẳng}`,
   'Đường nối hai chấm có nằm dọc theo cạnh thước không?',
   'Khi độ uốn bằng 0, mọi điểm của nét vẽ đều nằm trên cạnh thước.',
   'Nếu giữa nét nhô lên và hai đầu vẫn giữ nguyên thì nét đó là đường cong.',
   ['Độ uốn',0,5,2],(g,x)=>{
    g.edge(p(-3,0),p(3,0));range(g,-3,3,t=>x*(1-t*t/9),amber);return [x?'Đường cong':'Đoạn thẳng','Màu vàng là nét vẽ, xanh là cạnh thước.'];
   }),
  activity('Tứ giác',String.raw`4\text{ cạnh},\quad 4\text{ đỉnh}`,
   'Dịch một đỉnh của hình vuông sang phải. Hình còn là tứ giác không?',
   'Đi dọc đường bao A đến B, C, D rồi trở về A. Mỗi lần đổi hướng là một đỉnh.',
   'Đường bao vẫn có bốn cạnh thẳng không cắt nhau ngoài các đỉnh kề nhau, nên là tứ giác.',
   ['Độ nghiêng',0,3,1],(g,x)=>{
    g.polygon([O,p(3,0),p(3+x,3),p(0,3)],'ABCD');return ['Bốn cạnh, bốn đỉnh','Khi kéo C, hình có thể mất góc vuông nhưng vẫn là tứ giác.'];
   }),
  activity('Gấp cắt ghép hình',String.raw`1\text{ hình vuông}\longleftrightarrow2\text{ tam giác}`,
   'Gấp hình vuông theo đường nối hai góc đối diện rồi cắt theo nếp gấp.',
   'Hai phần chồng khít khi gấp nên có cùng hình dạng và kích thước.',
   'Ghép hai cạnh dài trùng nhau theo nếp cũ để khôi phục hình vuông.',
   ['Tách mảnh',0,3,1],(g,x)=>{
    g.polygon([O,p(4,0),p(0,4)],'',blue);g.polygon([p(4+x,x),p(4+x,4+x),p(x,4+x)],'',green);return [x?'Hai mảnh tam giác':'Đã ghép thành hình vuông','Kéo về 0 để ghép khít.'];
   }),
 ),
 group(2,'objects','Nhận biết khối và so sánh số',
  activity('Khối trụ',String.raw`2\text{ đáy tròn}`,
   'Quan sát một lon hình trụ. Những mặt nào có thể đặt nằm phẳng trên bàn?',
   'Mặt trên và mặt dưới là hai hình tròn bằng nhau. Mặt còn lại cong quanh thân.',
   'Đặt lên một đáy thì lon đứng được. Đặt nằm ngang thì có thể lăn.',
   ['Chiều cao',1,5,3],(g,x)=>{
    for(const h of [0,x])g.circle(p(0,h),1,amber,false);for(let j=0;j<16;j++){const t=j*Math.PI/8,a=new V(Math.cos(t),0,Math.sin(t));g.edge(a,a.clone().add(p(0,x)));}return ['Hình trụ','Đổi chiều cao, đếm lại hai đường viền vàng.'];
   },true),
  activity('Khối cầu',String.raw`0\text{ mặt phẳng}`,
   'So quả bóng hình cầu với một lon hình trụ.',
   'Quả bóng tròn đều về mọi phía, không thấy mặt phẳng như đáy lon.',
   'Có thể lăn bóng theo mọi hướng. Đường lưới chỉ giúp nhìn độ cong, không phải cạnh.',
   ['Bán kính',1,4,2],(g,x)=>{
    g.ball(O,x);g.edge(O,p(x,0),amber);g.point(O,'O');return ['Hình cầu','Từ tâm O ra mặt cầu có cùng độ dài theo mọi hướng.'];
   },true),
  activity('So sánh và xếp thứ tự bốn số',String.raw`a\le b\le c\le d`,
   'Xếp 125, 142, 130 và số thứ tư.',
   'Các số cùng có một trăm. So chữ số hàng chục trước.',
   'Nếu số chục bằng nhau, so tiếp các đơn vị. Giữ nguyên số lần xuất hiện.',
   ['Số thứ tư',120,150,138],(g,x)=>{
    return order(g,[125,142,130,x]);
   }),
 ),
 group(3,'math','Cấu tạo số và phép tính',
  activity('Sắp thứ tự bốn số đến 100000',String.raw`N=40000+1000x+72`,
   'So sánh N với 41072, 43027 và 49020 rồi xếp bốn số.',
   'Bốn số cùng hàng chục nghìn. So từ hàng nghìn đến hàng đơn vị, dừng ở cặp chữ số đầu tiên khác nhau.',
   'Số có chữ số nhỏ hơn ở hàng ấy đứng trước.',
   ['Hàng nghìn',1,9,3],(g,x)=>{
    return order(g,[41072,43027,49020,40072+1000*x]);
   }),
  activity('Đặt tính cộng trừ năm chữ số',String.raw`23456+(12304+10x)=35760+10x`,
   'Cộng 23456 với số có các chữ số 1,2,3,x,4 rồi kiểm tra bằng phép trừ.',
   'Cộng từng cột từ phải sang trái. Cột đơn vị cho 10, viết 0 nhớ 1. Hàng chục cộng 5+x+1, nhớ sang trăm nếu đủ mười.',
   'Trừ số hạng thứ hai khỏi tổng theo cột, mượn một chục nếu cần, để thu lại 23456.',
   ['Chục',0,9,6],(g,x)=>{
    const b=12304+10*x,s=23456+b;[23456,b,s].forEach((n,j)=>String(n).split('').forEach((d,k)=>g.point(p(k,-j),d,j===2?amber:blue)));g.edge(p(-.5,-1.5),p(4.5,-1.5));return [s+' − '+b+' = 23456','Các chữ số cùng hàng nằm thẳng cột.'];
   }),
  activity('Bảng nhân từ 2 đến 9',String.raw`x(j+1)=xj+x`,
   'Lập bảng nhân x từ 1 đến 10 bằng cách thêm một hàng mỗi lần.',
   'Mỗi hàng có x điểm. Thêm hàng mới, tích tăng đúng x.',
   'Đếm ngược từ tổng của j hàng, chia đều theo hàng cho lại x.',
   ['Bảng nhân',2,9,7],(g,x)=>{
    for(let j=1;j<=10;j++){for(let k=1;k<=x;k++)g.point(p(k,-j),'',j%2?blue:green,.55);g.point(p(x+1.5,-j),String(x*j),amber);}return ['Bảng nhân '+x,'Mỗi số bên phải là tổng số điểm từ hàng đầu tới hàng đó.'];
   }),
  activity('Thứ tự phép tính có ngoặc',String.raw`x(3+2)=5x`,
   'Mỗi túi có 3 hạt xanh và 2 hạt đỏ. Có x túi. Tính số hạt.',
   'Tính phần trong ngoặc trước, được 5 hạt mỗi túi.',
   'Nhân số túi với 5. Nếu chỉ cộng 2 sau khi nhân sẽ bỏ quên hạt đỏ ở các túi còn lại.',
   ['Số nhóm',2,7,4],(g,x)=>{
    for(let j=0;j<x;j++){rectangle(g,j*2,0,1.5,6);for(let k=1;k<=5;k++)g.point(p(j*2+.75,k),'',k<=3?green:pink);}return [x+' × (3 + 2) = '+x*5,'Mỗi khung là một túi.'];
   }),
  activity('Khôi phục số mất một chữ số',String.raw`\overline{2a4}:\quad a=S-6`,
   'Số có ba chữ số bắt đầu bằng 2 và kết thúc bằng 4. Tổng các chữ số là S.',
   'Hai chữ số đã biết đóng góp 6. Trừ chúng khỏi tổng.',
   'Phần còn lại từ 0 đến 9 là chữ số hàng chục duy nhất.',
   ['Tổng chữ số',6,15,11],(g,x)=>{
    [2,x-6,4].forEach((k,j)=>{rectangle(g,j*2,0,1.8,2);g.point(p(2*j+.9,1),String(k),j===1?amber:blue);});return ['Số cần tìm '+(204+10*(x-6)),'Kiểm tra tổng ba chữ số bằng '+x+'.'];
   }),
 ),
 group(3,'shape','Dựng hình và đo',
  activity('Trung điểm đoạn thẳng',String.raw`AM=MB=AB/2`,
   'Đặt A ở vạch 0, B ở vạch 2x. M ở vạch nào để chia đôi đoạn AB?',
   'Chia số khoảng đơn vị thành hai nhóm bằng nhau được x khoảng mỗi nhóm.',
   'M nằm giữa A và B và cách mỗi đầu đúng x đơn vị, nên là trung điểm.',
   ['Nửa độ dài',1,6,4],(g,x)=>{
    g.edge(O,p(x,0),green);g.edge(p(x,0),p(2*x,0),amber);for(let j=0;j<=2*x;j++)g.point(p(j,0),j===0?'A':j===x?'M':j===2*x?'B':'');return ['AM = MB = '+x,'Đếm khoảng giữa các vạch.'];
   }),
  activity('Hộp chữ nhật',String.raw`8\text{ đỉnh},\ 12\text{ cạnh},\ 6\text{ mặt}`,
   'Đếm các bộ phận của một hộp chữ nhật.',
   'Mỗi đáy có bốn đỉnh và bốn cạnh. Có thêm bốn cạnh nối các đỉnh tương ứng.',
   'Hai đáy và bốn mặt bên tạo thành sáu mặt.',
   ['Chiều sâu',1,5,3],(g,x)=>{
    box(g,5,3,x);return ['8 đỉnh, 12 cạnh, 6 mặt','Các cạnh nối hai đáy được tô màu vàng.'];
   },true),
  activity('Dựng bằng êke và compa',String.raw`OA=OB=r,\quad OA\perp OB`,
   'Dùng êke vẽ hai tia vuông góc và dùng compa đánh dấu cùng một khoảng cách trên hai tia.',
   'Đặt đỉnh góc vuông của êke ở O, kẻ theo hai mép. Đặt mũi nhọn compa tại O và mở đến A.',
   'Giữ nguyên độ mở để vẽ đường tròn cắt tia kia tại B. Kiểm tra góc bằng êke.',
   ['Bán kính',1,5,3],(g,x)=>{
    g.circle(O,x);g.edge(O,p(x,0),amber);g.edge(O,p(0,x),green);g.path([p(.25,0),p(.25,.25),p(0,.25)]);g.point(O,'O');g.point(p(x,0),'A');g.point(p(0,x),'B');return ['OA = OB = '+x,'Trên giấy, giữ nguyên độ mở compa khi chuyển sang tia thứ hai.'];
   }),
 ),
 group(3,'units','Đọc đại lượng',
  activity('Nhiệt độ',String.raw`\Delta T=|T-25|`,
   'Lúc đầu nhiệt kế chỉ 25 độ C. Tính mức thay đổi khi nhiệt độ là T.',
   'Quan sát đỉnh cột màu so với vạch 25. Trên vạch là tăng, dưới vạch là giảm.',
   'Lấy số đo lớn trừ số đo bé rồi ghi kèm chiều thay đổi.',
   ['Nhiệt độ lúc sau',15,35,28],(g,x)=>{
    g.edge(p(0,10),p(0,40));g.edge(p(0,10),p(0,x),pink,4);for(let j=10;j<=40;j+=5)g.point(p(1,j),String(j),j===25?amber:blue);return [x+' °C · '+(x===25?'Không đổi':(x>25?'Tăng ':'Giảm ')+Math.abs(x-25)+' °C'),'Mỗi khoảng giữa hai vạch ứng với 5 độ C.'];
   }),
  activity('Nhận diện mệnh giá',String.raw`20000x=2x\cdot10000`,
   'Đổi x tờ 20 000 đồng thành các tờ 10 000 đồng.',
   'Đọc giá trị trên từng tờ. Hai tờ 10 000 có cùng giá trị một tờ 20 000.',
   'Nhân đôi số tờ, tổng số tiền giữ nguyên.',
   ['Số tờ',1,5,3],(g,x)=>{
    for(let j=0;j<x;j++){rectangle(g,3*j,2,2.8,1,green);g.point(p(3*j+1.4,2.5),'20');for(let k=0;k<2;k++){rectangle(g,3*j+k*1.5,0,1.35,1);g.point(p(3*j+k*1.5+.7,.5),'10');}}return [x*20000+' đồng','Số trên hình tính bằng nghìn đồng.'];
   }),
  activity('Lịch các tháng',String.raw`365=7\cdot31+4\cdot30+28`,
   'Đếm số ngày của tháng trong một năm không nhuận.',
   'Tháng 4, 6, 9 và 11 có 30 ngày. Tháng 2 có 28 ngày, bảy tháng còn lại có 31 ngày.',
   'Cộng ngày của cả 12 tháng cho 365. Năm nhuận thêm một ngày ở tháng 2.',
   ['Tháng',1,12,2],(g,x)=>{
    const n=x===2?28:[4,6,9,11].includes(x)?30:31;for(let j=0;j<n;j++)g.point(p(j%7,-Math.floor(j/7)),String(j+1),j>=28?amber:blue);return ['Tháng '+x+' có '+n+' ngày','Xếp mỗi hàng bảy ngày kể từ ngày 1, không gắn với thứ cụ thể.'];
   }),
 ),
 group(4,'math','Đọc số và dữ liệu',
  activity('Đọc số đến lớp triệu',String.raw`N=x\cdot10^6+302\cdot10^3+15`,
   'Đọc số gồm x triệu, 302 nghìn, 15 đơn vị.',
   'Tách các chữ số thành nhóm ba từ phải sang trái. Thêm 0 đứng đầu lớp đơn vị để giữ chỗ trăm.',
   'Đọc lần lượt từng lớp từ trái sang phải, kèm triệu, nghìn và lớp đơn vị.',
   ['Lớp triệu',1,9,5],(g,x)=>{
    const a=['','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];[String(x),'302','015'].forEach((s,j)=>{rectangle(g,3*j,0,2.8,2,j===0?amber:blue);g.point(p(3*j+1.4,1),s);});return [a[x]+' triệu ba trăm linh hai nghìn không trăm mười lăm','Mỗi khung là một lớp.'];
   }),
  activity('Sắp xếp số lớn',String.raw`N=x\cdot10^6+501`,
   'Xếp N với 3 000 510, 4 000 051 và 8 000 000.',
   'So nhóm triệu trước, nhóm nghìn sau. Với cùng số triệu và số nghìn, so nhóm đơn vị.',
   'Ví dụ 4 000 051 nhỏ hơn 4 000 501 vì 51 nhỏ hơn 501.',
   ['Số triệu',1,9,4],(g,x)=>{
    return order(g,[3000510,4000051,8000000,x*1000000+501]);
   }),
  activity('Tính giá trị biểu thức ba chữ',String.raw`a(b+c)=ab+ac`,
   'Có a hàng, mỗi hàng gồm b=3 ghế trái và c=5 ghế phải. Tính tổng số ghế.',
   'Thay các chữ bằng giá trị đã biết. Có 3+5 ghế mỗi hàng.',
   'Đếm riêng hai khu cũng cho a lần 3 cộng a lần 5.',
   ['Số hàng a',2,8,4],(g,x)=>{
    for(let j=0;j<x;j++)for(let k=0;k<8;k++)g.point(p(k+(k>2?1:0),j),'',k<3?green:blue);return [x+' × (3 + 5) = '+8*x,'Màu xanh lục chỉ khu bên trái.'];
   }),
  activity('Dùng thước đo góc',String.raw`0^\circ\le\alpha\le180^\circ`,
   'Đo góc AOB bằng thước bán nguyệt.',
   'Đặt tâm thước trùng O. Để tia OA trùng vạch 0 phía bên phải. Chọn thang số bắt đầu tại đó.',
   'Đọc vạch tia OB đi qua. Dùng mốc 90 độ để phân biệt nhọn, vuông và tù.',
   ['Góc độ',0,180,65],(g,x)=>{
    g.path(seq(181,j=>polar(4,j*rad)));for(let j=0;j<=180;j+=5){g.edge(polar(j%30?3.8:3.5,j*rad),polar(4,j*rad));if(j%30===0)g.point(polar(4.5,j*rad),String(j));}g.edge(O,p(4,0),green);g.edge(O,polar(4,x*rad),amber,2);g.point(O,'O');return [x+'°','Tia xanh là OA, tia vàng là OB.'];
   }),
  activity('Sắp xếp dãy dữ liệu',String.raw`x_{(1)}\le\cdots\le x_{(5)}`,
   'Sắp dãy điểm 6, 10, 6, 13 và một giá trị mới.',
   'Chọn giá trị nhỏ nhất còn lại ở mỗi bước, kể cả khi trùng số đã chọn.',
   'Mỗi lần chỉ lấy đi một số nên số quan sát và số lần lặp được bảo toàn.',
   ['Giá trị mới',1,20,7],(g,x)=>{
    return order(g,[6,10,6,13,x]);
   }),
  activity('Trung bình khi bỏ hai cực trị',String.raw`m=(S-2-12)/3`,
   'Từ nhóm 2, 4, x, 8, 12 bỏ một giá trị nhỏ nhất và một giá trị lớn nhất. Tìm trung bình mới.',
   'Vì x nằm trong đoạn từ 4 đến 8, hai số bị bỏ là 2 và 12.',
   'Còn ba quan sát tổng 12+x. Chia cho 3, không chia cho 5.',
   ['Số ở giữa',4,8,7],(g,x)=>{
    [2,4,x,8,12].forEach((v,j)=>g.point(p(j*3,v),String(v),j===0||j===4?pink:blue));const h=(12+x)/3;g.edge(p(3,h),p(9,h),green);return ['Trung bình còn lại '+fmt(h),'Đường xanh lục chỉ trung bình ba điểm xanh lam.'];
   }),
 ),
 group(5,'math','Ôn phân số và tỉ số',
  activity('Ôn số tự nhiên bốn phép',String.raw`(6x+12-4)/2=3x+4`,
   'Mỗi hộp có 6 viên. Thêm 12 viên, cho đi 4 viên rồi chia đều phần còn lại vào hai túi.',
   'Nhân số hộp với 6, cộng phần thêm và trừ phần cho đi trước khi chia.',
   'Tách thành 6x và 8, mỗi túi nhận 3x và 4 viên.',
   ['Số hộp',2,8,5],(g,x)=>{
    for(let j=0;j<2;j++)for(let k=0;k<3*x+4;k++)g.point(p(k%7,-Math.floor(k/7)-5*j),'',k<3*x?blue:amber,.7);return ['Mỗi túi '+(3*x+4)+' viên','Tách hai cụm, phần vàng là một nửa của 8.'];
   }),
  activity('Quy đồng nhiều mẫu',String.raw`\frac12+\frac13+\frac{x}{4}=\frac{6+4+3x}{12}`,
   'Quy đồng ba phân số có mẫu 2, 3 và 4.',
   'Mười hai là bội chung nhỏ nhất. Chia một đơn vị thành 12 phần bằng nhau.',
   'Nửa đơn vị chiếm 6 phần, một phần ba chiếm 4 phần và mỗi phần tư chiếm 3 phần. Cộng các tử mới.',
   ['Tử số',1,3,2],(g,x)=>{
    [6,4,3*x].forEach((n,j)=>{for(let k=0;k<12;k++)rectangle(g,k,-2*j,.98,1,k<n?green:blue);});return [(10+3*x)+'/12','Mỗi hàng là một đơn vị. Đếm các ô xanh lục.'];
   }),
  activity('Tổng và tỉ số',String.raw`a=2S/5,\quad b=3S/5`,
   'Hai lớp trồng tổng S=5x cây, tỉ số số cây là 2:3.',
   'Chia tổng thành 2+3 phần bằng nhau, mỗi phần có S/5 cây.',
   'Nhân số cây mỗi phần với 2 và 3. Cộng lại để kiểm tra tổng.',
   ['Giá trị mỗi phần',1,9,4],(g,x)=>{
    strips(g,x,2,3);return ['Tổng '+5*x+' · Hai lớp '+2*x+' và '+3*x,'Các phần có cùng độ dài.'];
   }),
  activity('Hiệu và tỉ số',String.raw`a=3D/2,\quad b=5D/2`,
   'Hai đoạn có tỉ số 3:5 và hiệu D=2x.',
   'Năm phần bớt ba phần còn hai phần, bằng hiệu đã biết.',
   'Mỗi phần dài D/2. Nhân với số phần từng đoạn.',
   ['Giá trị mỗi phần',1,8,3],(g,x)=>{
    strips(g,x,3,5);g.edge(p(3*x,-1),p(5*x,-1),pink,2);return ['Hiệu '+2*x+' · Độ dài '+3*x+' và '+5*x,'Đoạn hồng ứng với phần hơn.'];
   }),
  activity('Nhiều lần rút và bù dung dịch',String.raw`m_n=m_0(3/4)^n`,
   'Bình 1 lít có 100 g chất tan. Mỗi lần khuấy đều, rút một phần tư rồi bù nước sạch đến đầy.',
   'Mỗi lần lấy đúng một phần tư lượng chất tan hiện có. Bù nước không thêm chất tan.',
   'Sau mỗi lần nhân khối lượng còn lại với 3/4. Lặp n lần cho công thức.',
   ['Số lần',1,5,2],(g,x)=>{
    for(let j=0;j<=x;j++){rectangle(g,2*j,0,1.5,4);rectangle(g,2*j,0,1.5,4*.75**j,green);g.point(p(2*j+.75,-.4),String(j));}return [fmt(100*.75**x)+' g','Màu xanh lục chỉ tỉ lệ chất tan còn lại so với ban đầu.'];
   }),
 ),
 group(5,'shape','Từ hình phẳng tới hình khối',
  activity('Phân loại tam giác',String.raw`A=(x,3),\ B=(1,0),\ C=(5,0)`,
   'Dịch đỉnh A ngang, xác định tam giác nhọn, vuông hay tù.',
   'Hạ đường vuông góc từ A đến đường thẳng BC. Khi chân trùng B hoặc C có góc vuông, ra ngoài thì góc ở đầu gần nhất là tù.',
   'Khi chân ở trong, B và C nhọn. Góc A cũng nhọn vì chiều cao 3 lớn hơn nửa đáy 2, A nằm ngoài đường tròn đường kính BC.',
   ['Vị trí đỉnh',0,6,3],(g,x)=>{
    g.polygon([p(x,3),p(1,0),p(5,0)],'ABC');g.edge(p(x,3),p(x,0),amber);g.circle(p(3,0),2,green);return [x===1||x===5?'Vuông':x<1||x>5?'Tù':'Nhọn','Quan sát chân đường cao màu vàng.'];
   }),
  activity('Khai triển khối hộp',String.raw`S=2(ab+ah+bh)`,
   'Trải hộp có đáy 4 × 2 thành sáu hình chữ nhật.',
   'Bốn mặt bên trải thành dải có chiều dài 4+2+4+2 và chiều cao h.',
   'Thêm hai đáy bằng nhau, diện tích tăng thêm 16.',
   ['Chiều cao',1,6,3],(g,x)=>{
    let u=0;for(const v of [4,2,4,2]){rectangle(g,u,0,v,x);u+=v;}for(const h of [-2,x])rectangle(g,0,h,4,2,amber);return ['Diện tích giấy '+(12*x+16),'Hai mặt vàng là hai đáy. Không tính mép dán.'];
   }),
 ),
 group(6,'math','Thứ tự tính và phép chia',
  activity('La Mã đến 30',String.raw`X=10,\quad V=5,\quad I=1`,
   'Viết số nguyên từ 1 đến 30 bằng số La Mã.',
   'Mỗi chục viết một X. Sau phần chục, viết 4 là IV, 9 là IX, 5 đến 8 dùng V rồi thêm I.',
   'Đọc riêng nhóm chục và nhóm đơn vị rồi cộng. Ví dụ XXIV là 20+4.',
   ['Số cần đọc',1,30,24],(g,x)=>{
    const s='X'.repeat(Math.floor(x/10))+['','I','II','III','IV','V','VI','VII','VIII','IX'][x%10];[...s].forEach((c,j)=>g.point(p(j,0),c,c==='X'?amber:green));return [s+' = '+x,'Kiểm tra cặp IV, IX trước khi cộng các ký hiệu.'];
   }),
  activity('Thứ tự ưu tiên phép tính',String.raw`2+3x^2\ne (2+3)x^2\quad(x>1)`,
   'Tính 2+3x² rồi so với (2+3)x².',
   'Lũy thừa thực hiện trước phép nhân, phép cộng thực hiện sau. Dấu ngoặc gom hai số thành hệ số 5.',
   'Hiệu bằng 2(x²−1). Hai biểu thức cho cùng kết quả ở x=1.',
   ['Số cơ sở',1,6,4],(g,x)=>{
    for(let j=0;j<5;j++){rectangle(g,j*(x+1),0,x,x,j<3?green:amber);if(j<3)rectangle(g,j*(x+1),-x-1,x,x,green);else rectangle(g,j*(x+1),-2,1,1,amber);}return ['Không ngoặc '+(2+3*x*x)+' · Có ngoặc '+5*x*x,'So sánh hai ô vàng đơn vị với hai khối vuông vàng.'];
   }),
  activity('Phép chia có dư tổng quát',String.raw`a=5q+r,\quad 0\le r<5`,
   'Chia a vật thành từng nhóm 5. Xác định thương và dư.',
   'Tách từng nhóm đủ 5 cho đến khi còn dưới 5 vật. Nếu có hai cách thì hiệu hai số dư là bội của 5 có trị tuyệt đối dưới 5.',
   'Hiệu bằng 0, nên cả dư và thương đều duy nhất. Lập luận đúng khi thay 5 bằng số nguyên dương bất kỳ.',
   ['Số bị chia',1,36,23],(g,x)=>{
    for(let j=0;j<x;j++)g.point(p(Math.floor(j/5),j%5),'',j<x-x%5?blue:amber);return [x+' = 5 × '+Math.floor(x/5)+' + '+x%5,'Mỗi cột đủ 5 là một nhóm.'];
   }),
  activity('Tia và hai đường cắt nhau',String.raw`AB\cap CD=\{O\}`,
   'Hai đường thẳng phân biệt qua O chia mỗi đường thành các tia nào?',
   'Hai đường có hai điểm chung khác nhau sẽ trùng nhau theo tính duy nhất của đường qua hai điểm.',
   'Ở đây góc giữa hai hướng không bằng 0 hay 180 độ. Vì vậy O là điểm chung duy nhất, OA và OB là hai tia đối nhau, OC và OD cũng vậy.',
   ['Góc giao',10,170,60],(g,x)=>{
    for(const [j,n] of [...'ABCD'].entries()){const t=polar(3,(j%2)*Math.PI+(j>1?x*rad:0));g.edge(O,t,j>1?amber:blue);g.point(t,n);}g.point(O,'O');return ['Bốn tia chung gốc O','Mỗi cặp cùng màu là hai tia đối nhau.'];
   }),
  activity('Lãi tiết kiệm',String.raw`I=Prt/12`,
   'Bài toán giả định gửi 1 200 đơn vị, lãi đơn 5% một năm, trong t tháng.',
   'Mỗi tháng nhận 1/12 tiền lãi năm, luôn tính trên số gốc. Không nhập lãi vào gốc.',
   'Mỗi tháng thêm 5 đơn vị. Cộng các phần bằng nhau để tính lãi.',
   ['Số tháng',1,12,6],(g,x)=>{
    range(g,0,12,t=>t*5);g.point(p(x,5*x),'I',amber);g.edge(p(x,0),p(x,5*x),green);return ['Lãi đơn '+5*x,'Đồ thị theo tháng. Giả sử lãi suất cố định, không có phí.'];
   }),
  activity('Tổng ước của các số từ 1 đến n',String.raw`\sum_{k=1}^n\sigma(k)=\sum_{d=1}^n d\lfloor n/d\rfloor`,
   'Tính tổng mọi ước dương của từng số từ 1 đến n.',
   'Đặt một điểm ở cột k hàng d nếu d chia k, gán điểm đó trọng số d. Cộng theo cột cho tổng cần tìm.',
   'Hàng d có đúng phần nguyên của n/d điểm, nên cộng theo hàng cho vế phải.',
   ['Cận n',1,16,8],(g,x)=>{
    let s=0;for(let d=1;d<=x;d++)for(let k=d;k<=x;k+=d){g.point(p(k,d),'',d===1?amber:green);s+=d;}return ['Tổng trọng số '+s,'Độ cao mỗi điểm bằng giá trị ước.'];
   }),
 ),
 group(7,'math','Lũy thừa và giá trị tuyệt đối',
  activity('Lũy thừa số hữu tỉ',String.raw`(2/3)^n=2^n/3^n`,
   'Bắt đầu bằng đoạn dài 1, mỗi bước giữ lại hai phần ba.',
   'Nhân các phân số bằng cách nhân tử với tử và mẫu với mẫu.',
   'Sau n lần giữ lại, tử và mẫu đều là tích n thừa số bằng nhau.',
   ['Số mũ',1,6,3],(g,x)=>{
    for(let j=0;j<=x;j++)g.edge(p(0,-j),p(9*(2/3)**j,-j),j===x?amber:blue);return [2**x+'/'+3**x,'Đoạn dưới dài bằng hai phần ba đoạn ngay trên.'];
   }),
  activity('Giá trị tuyệt đối số thực',String.raw`|x-\sqrt{2}|=d(x,\sqrt2)`,
   'Điểm P có tọa độ x. Tìm khoảng cách đến điểm có tọa độ căn hai.',
   'Nếu x lớn hơn hoặc bằng căn hai thì trừ căn hai khỏi x. Nếu nhỏ hơn thì đảo thứ tự phép trừ.',
   'Cả hai trường hợp đúng bằng giá trị tuyệt đối của hiệu.',
   ['Hoành độ',0,7,3],(g,x)=>{
    g.edge(O,p(8,0));g.edge(p(Math.SQRT2,0),p(x,0),amber,2);g.point(p(Math.SQRT2,0),'√2');g.point(p(x,0),'P');return ['Khoảng cách '+fmt(Math.abs(x-Math.SQRT2)),'Chiều dài luôn không âm dù hiệu có thể âm.'];
   }),
 ),
 group(7,'shape','Đo và dựng hình',
  activity('Khối hộp',String.raw`S_{xq}=2(a+b)h,\quad V=abh`,
   'Tính diện tích xung quanh và thể tích khối hộp chữ nhật đáy 3 × 5.',
   'Hai cặp mặt bên có diện tích mỗi mặt 3h và 5h. Cộng bốn mặt được 16h.',
   'Mỗi lớp dày một đơn vị chứa 15 khối đơn vị nên h lớp có thể tích 15h.',
   ['Chiều cao',1,6,4],(g,x)=>{
    box(g,3,x,5);return ['S xung quanh = '+16*x+' · V = '+15*x,'Chiều cao quyết định số lớp cùng đáy.'];
   },true),
  activity('Lập phương',String.raw`S=6a^2,\quad V=a^3`,
   'Cạnh lập phương dài a. Tính tổng diện tích các mặt và thể tích.',
   'Mỗi mặt vuông có diện tích a², có sáu mặt như vậy.',
   'Đáy gồm a² ô vuông. Xếp a lớp cao một đơn vị được a³ khối đơn vị.',
   ['Cạnh',1,5,3],(g,x)=>{
    box(g,x,x,x);for(let j=1;j<x;j++){g.edge(p(j,0),p(j,x));g.edge(p(0,j),p(x,j));}return ['S = '+6*x*x+' · V = '+x**3,'Mặt trước được chia thành các ô đơn vị.'];
   },true),
  activity('Tiên đề Euclid',String.raw`P\notin d,\quad\exists!\,l\ni P:\ l\parallel d`,
   'Qua P ngoài d có bao nhiêu đường thẳng song song với d?',
   'Tiên đề Euclid khẳng định tồn tại đúng một đường như vậy trong mặt phẳng. Đây là mệnh đề được thừa nhận.',
   'Đặt d nằm ngang, P cao hơn d hai đơn vị. Một đường qua P có độ dốc m khác 0 cắt d tại hoành độ −2/m. Đường thẳng đứng cũng cắt d.',
   ['Độ dốc',0,4,1],(g,x)=>{
    g.edge(p(-4,0),p(4,0));g.edge(p(-4,2),p(4,2),green);g.point(p(0,2),'P');if(x){g.edge(p(-3,2-3*x),p(1,2+x),pink);g.point(p(-2/x,0),'Q');}return [x?'Đường thử cắt d':'Đường thử song song d','Đường màu xanh lục là đường song song duy nhất.'];
   }),
  activity('Đường xiên và hình chiếu',String.raw`AB^2=AH^2+HB^2>AH^2`,
   'Hạ AH vuông góc đáy tại H. Đặt AH=3 và HB=x dương.',
   'Áp dụng Pythagore trong tam giác vuông AHB. Vì x² dương nên AB lớn hơn AH.',
   'Giữ AH cố định, hình chiếu HB càng dài thì đường xiên AB càng dài.',
   ['Hình chiếu',1,7,4],(g,x)=>{
    g.polygon([O,p(0,3),p(x,0)],'HAB');g.edge(O,p(x,0),amber);g.edge(p(0,3),p(x,0),green);return ['AB = '+fmt(Math.hypot(3,x)),'HB màu vàng là hình chiếu của đường xiên xanh.'];
   }),
  activity('Đồng quy ba phân giác',String.raw`d(I,AB)=d(I,BC)=d(I,CA)`,
   'Vì sao ba phân giác trong của một tam giác đồng quy?',
   'Gọi I là giao hai phân giác trong ở A, B. Hạ các đường vuông góc từ I xuống ba cạnh. Hai cặp tam giác vuông có chung cạnh huyền và bằng góc nhọn nên ba khoảng cách bằng nhau.',
   'Điểm trong góc C cách đều hai cạnh của góc nằm trên phân giác trong, do hai tam giác vuông bằng nhau theo cạnh huyền và cạnh góc vuông.',
   ['Hoành độ A',1,5,3],(g,x)=>{
    const A=p(x,4),B=O,C=p(6,0),a=6,b=A.distanceTo(C),c=A.length(),I=A.clone().multiplyScalar(a).addScaledVector(C,c).divideScalar(a+b+c);g.polygon([A,B,C],'ABC');for(const t of [A,B,C])g.edge(t,I,green);g.circle(I,I.y,amber);g.point(I,'I');return ['Bán kính '+fmt(I.y),'Tâm nội tiếp I cách đều ba cạnh.'];
   }),
  activity('Trực tâm',String.raw`AH\perp BC,\ BH\perp CA\Rightarrow CH\perp AB`,
   'Chứng minh ba đường cao đồng quy tại H.',
   'Qua mỗi đỉnh kẻ đường song song với cạnh đối diện tạo tam giác lớn bao ngoài. Từ các hình bình hành, mỗi đỉnh cũ là trung điểm một cạnh mới.',
   'Các đường cao cũ là trung trực của ba cạnh mới. Giao hai trung trực cách đều cả ba đỉnh mới nên thuộc trung trực còn lại.',
   ['Hoành độ A',1,5,2],(g,x)=>{
    const A=p(x,4),B=O,C=p(6,0),H=p(x,x*(6-x)/4);g.polygon([A,B,C],'ABC');for(const [u,v,w] of [[A,B,C],[B,C,A],[C,A,B]])g.edge(u,foot(u,v,w),green);g.point(H,'H');return ['Độ cao của H '+fmt(H.y),'Cả ba đường xanh lục đi qua H.'];
   }),
  activity('Trung tuyến nhỏ hơn nửa tổng hai cạnh',String.raw`2AM<AB+AC`,
   'M là trung điểm BC trong tam giác ABC. So sánh AM với nửa tổng hai cạnh kề.',
   'Lấy D đối xứng A qua M. Hai đường chéo AD và BC của ABDC cắt nhau tại trung điểm mỗi đường, nên BD=AC.',
   'Trong tam giác ABD có AD<AB+BD. Thế AD=2AM và BD=AC được điều phải chứng minh.',
   ['Hoành độ A',1,5,2],(g,x)=>{
    const A=p(x,3),B=O,C=p(6,0),M=mix(B,C),D=mix(A,M,2);g.polygon([A,B,D,C],'ABDC');g.edge(A,D,amber);g.point(M,'M');return [fmt(A.distanceTo(D))+' < '+fmt(A.length()+A.distanceTo(C)),'Đường vàng bằng hai lần trung tuyến.'];
   }),
 ),
 group(8,'shape','Phóng hình, xác suất và trung điểm',
  activity('Phối cảnh tâm vị tự',String.raw`\overrightarrow{OA'}=k\overrightarrow{OA}`,
   'Qua O phóng to một tam giác với tỉ số k dương.',
   'Trên từng tia từ O, đặt đỉnh mới xa gấp k lần đỉnh cũ. Mọi cặp đỉnh tương ứng chia hai tia theo cùng tỉ số.',
   'Theo Thalès đảo các cạnh tương ứng song song, độ dài gấp k lần, các góc giữ nguyên.',
   ['Tỉ số',2,4,2],(g,x)=>{
    const a=[p(1,.4),p(2,0),p(2,1.5)],b=a.map(t=>t.clone().multiplyScalar(x));for(const t of b)g.edge(O,t,green);g.point(O,'O');g.polygon(a,'ABC');g.polygon(b,'DEF',amber);return ['Tỉ số diện tích '+x*x,'D, E, F là ảnh của A, B, C theo cùng thứ tự.'];
   }),
  activity('Sai lệch xác suất thực nghiệm so với lý thuyết',String.raw`e_n=|k/n-1/2|`,
   'Đọc n kết quả đầu của một mẫu tung đồng xu cân đối. Tính chênh lệch giữa tần suất ngửa và xác suất ngửa.',
   'Đếm k lần ngửa trong n lần đã quan sát. Tỉ số k/n mô tả mẫu, còn 1/2 do tính cân đối của đồng xu.',
   'Độ lệch là khoảng cách giữa hai số trên trục số. Nó không nhất thiết giảm sau từng lượt.',
   ['Số lần thử',2,20,9],(g,x)=>{
    const a='11010001000111100101'.slice(0,x);let k=0;g.edge(p(0,5),p(20,5),green);[...a].forEach((d,i)=>{k+=Number(d);g.point(p(i+1,10*k/(i+1)),'',d==='1'?amber:blue);});return [k+'/'+x+' · lệch '+fmt(Math.abs(k/x-.5)),'Dữ liệu cố định để thử lại. Mốc xanh lục là 1/2.'];
   }),
  activity('Định lý Varignon',String.raw`P_{MNPQ}=AC+BD`,
   'M,N,P,Q lần lượt là trung điểm các cạnh của tứ giác lồi ABCD. Nhận dạng hình mới.',
   'MN và QP đều song song với AC và dài bằng nửa AC do định lý đường trung bình. Tương tự NP và MQ đều bằng nửa BD và song song BD.',
   'Vậy MNPQ là hình bình hành, cộng bốn cạnh cho chu vi bằng tổng hai đường chéo cũ.',
   ['Hoành độ C',3,8,6],(g,x)=>{
    const a=[O,p(6,0),p(x,4),p(1,3)];g.polygon(a,'ABCD');g.edge(a[0],a[2],pink);g.edge(a[1],a[3],pink);g.polygon(a.map((t,j)=>mix(t,a[(j+1)%4])),'MNPQ',green);return ['Chu vi '+fmt(Math.hypot(x,4)+Math.hypot(5,3)),'Bốn đỉnh xanh nằm giữa các cạnh ngoài.'];
   }),
 ),
 group(9,'mix','Chi phí và hình học mở rộng',
  activity('Mô hình chi phí bảo hiểm',String.raw`C=F+nc`,
   'Một trăm thiết bị trong tình huống giả định có tổng chi phí quản lý F=20 đơn vị và chi phí bồi hoàn mỗi sự cố c=5. Tính chi phí bình quân nếu có n sự cố.',
   'Chi phí cố định xuất hiện một lần, chi phí biến đổi là 5n. Không cộng bồi hoàn cho cả 100 thiết bị.',
   'Chia tổng 20+5n cho 100 để có bình quân trên một thiết bị. Đây là số liệu giả định dùng học toán.',
   ['Số sự cố',0,10,4],(g,x)=>{
    range(g,0,10,t=>2+t/2);g.point(p(x,2+x/2),'C/100',amber);return ['Bình quân '+fmt(.2+x*.05),'Trục đứng phóng đại mười lần. Chi phí tăng đều theo số sự cố.'];
   }),
  activity('Hệ thức Fuss cho tứ giác hai đường tròn',String.raw`\frac1{(R-d)^2}+\frac1{(R+d)^2}=\frac1{r^2}`,
   'Tứ giác lồi ABCD vừa nội tiếp đường tròn tâm O bán kính R vừa ngoại tiếp đường tròn tâm I bán kính r. Đặt d=OI.',
   'A và C bù nhau nên sin²(A/2)+sin²(C/2)=1. Hạ vuông góc từ I đến các cạnh cho 1/AI²+1/CI²=1/r². Tia AI, CI gặp lại đường tròn ngoài ở F, E. Đây là trung điểm hai cung BD đối nhau, nên EF là đường kính.',
   'Từ AI·IF=CI·IE=R²−d² và IE²+IF²=2(R²+d²) theo trung tuyến IO, suy ra 1/r²=2(R²+d²)/(R²−d²)². Tách phân thức cho công thức Fuss.',
   ['Nửa đáy lớn',2,6,3],(g,x)=>{
    const h=2*Math.sqrt(x),y=(h*h+1-x*x)/(2*h),R=Math.hypot(x,y),I=p(0,h/2),Q=p(0,y);g.polygon([p(-x,0),p(x,0),p(1,h),p(-1,h)],'ABCD');g.circle(Q,R);g.circle(I,h/2,green);g.point(Q,'O');g.point(I,'I');return ['R = '+fmt(R)+' · r = '+fmt(h/2)+' · d = '+fmt(I.distanceTo(Q)),'Hình thang cân với chiều cao bằng trung bình nhân hai đáy.'];
   }),
 ),
 group(10,'shape','Góc, thiết diện và tam giác',
  activity('Góc bù',String.raw`\sin(180^\circ-x)=\sin x,\quad\cos(180^\circ-x)=-\cos x`,
   'Tìm giá trị lượng giác của góc bù với x trên nửa đường tròn đơn vị.',
   'Hai tia đối xứng qua trục tung nên hai điểm tương ứng có chung tung độ, hoành độ đối nhau.',
   'Tung độ là sin, hoành độ là cos. Lấy thương suy ra tan của hai góc đối nhau nếu xác định.',
   ['Góc độ',5,85,35],(g,x)=>{
    const a=polar(1,x*rad),b=p(-a.x,a.y);g.path(seq(181,j=>polar(1,j*rad)));g.edge(p(-1,0),p(1,0));g.edge(O,p(0,1));g.edge(O,a,amber);g.edge(O,b,green);g.edge(a,b,pink);g.point(a,'A');g.point(b,'B');return ['Sin chung '+fmt(a.y),'Đoạn hồng nằm ngang qua hai điểm có cùng tung độ.'];
   }),
  activity('Thiết diện nón',String.raw`z=2+mx,\quad (1-m^2)x^2+y^2-4mx=4`,
   'Cắt nón x²+y²=z² bởi mặt phẳng z=2+mx. Phân loại thiết diện khi m không âm.',
   'Thế z vào phương trình nón và chuyển vế. Nếu m=0 có đường tròn. Nếu 0<m<1, hai hệ số bình phương dương, hoàn thành bình phương cho elip.',
   'Nếu m=1 thì x=(y²−4)/4 cho parabol. Nếu m>1, hai bình phương trái dấu sau tịnh tiến, cho hypebol.',
   ['Độ nghiêng phần mười',0,14,6],(g,x)=>{
    const m=x/10;for(const h of [-6,6]){g.circle(new V(0,0,h),6);for(let j=0;j<12;j++){const q=polar(6,j*Math.PI/6);q.z=h;g.edge(O,q,blue,.35);}}g.face([[-5,-5],[5,-5],[5,5],[-5,5]].map(([a,b])=>new V(a,b,2+m*a)),green);for(const sign of [-1,1]){let path:Point[]=[];for(let j=0;j<=600;j++){const a=j/50-6,z=2+m*a,r=z*z-a*a;if(r>=0&&Math.abs(z)<=6)path.push(new V(a,sign*Math.sqrt(r),z));else if(path.length){g.path(path,amber);path=[];}}g.path(path,amber);}return [x===0?'Đường tròn':x<10?'Elip':x===10?'Parabol':'Hypebol','Chỉ hiển thị phần nón có |z| ≤ 6. Hình có thể bị cắt ở biên.'];
   },true),
  activity('Định lý Napoleon',String.raw`MN=NP=PM`,
   'Dựng ba tam giác đều ngoài ba cạnh tam giác ABC. Chứng minh tâm của chúng tạo thành tam giác đều.',
   'Dùng số phức với A,B,C theo chiều ngược kim đồng hồ. Đặt w=1/2−i√3/6. Tâm trên AB là M=(1−w)A+wB vì tâm nằm trên trung trực và cách AB một đoạn bằng √3/6 lần AB. Tương tự cho N,P trên BC,CA.',
   'Đặt z=−1/2+i√3/2. Thế các tọa độ vào P−N=z(N−M) được đẳng thức theo từng hệ số nhờ z²+z+1=0 và w=(1−z)/3. Hai cạnh liên tiếp bằng nhau và quay 120 độ, nên ba cạnh bằng nhau.',
   ['Đỉnh C',1,5,2],(g,x)=>{
    const a=[O,p(6,0),p(x,4)];g.polygon(a,'ABC');const centers=a.map((u,j)=>{const v=a[(j+1)%3],m=mix(u,v),w=m.clone().addScaledVector(p(v.y-u.y,u.x-v.x),Math.sqrt(3)/2);g.polygon([u,v,w],'',green);return mix(m,w,1/3);});g.polygon(centers,'MNP',amber);return ['Cạnh '+fmt(centers[0].distanceTo(centers[1])),'Ba tâm vàng tạo thành tam giác Napoleon.'];
   }),
 ),
 group(10,'math','Quy nạp và hệ tuyến tính',
  activity('Quy nạp toán học',String.raw`\sum_{j=1}^n (2j-1)=n^2`,
   'Chứng minh tổng n số lẻ đầu tiên bằng n² bằng quy nạp.',
   'Với n=1 ta có 1=1². Giả sử đúng ở k. Để sang k+1 thêm hai dải dài k và một ô góc, tức số lẻ 2k+1.',
   'Tổng mới là k²+2k+1=(k+1)². Từ cơ sở và bước chuyển, kết luận đúng với mọi n nguyên dương.',
   ['Số lớp',1,12,5],(g,x)=>{
    for(let j=0;j<x;j++)for(let k=0;k<x;k++)rectangle(g,j,k,.96,.96,Math.max(j,k)===x-1?amber:blue);return [x*x+' ô · lớp ngoài '+(2*x-1),'Lớp vàng là số lẻ vừa thêm.'];
   }),
  activity('Hệ ba phương trình ba ẩn',String.raw`u+v+w=s,\quad u-v=1,\quad v-w=2`,
   'Giải hệ ba phương trình bậc nhất ba ẩn. Giải thích giao điểm ba mặt phẳng.',
   'Hai phương trình cuối cho v=w+2, u=w+3. Thế vào phương trình đầu được 3w+5=s.',
   'Suy ra w=(s−5)/3 và suy ngược ra v,u duy nhất. Mỗi tọa độ của giao điểm kiểm tra được bằng cách thay vào hệ.',
   ['Tổng s',7,14,10],(g,x)=>{
    const w=(x-5)/3,M=new V(w+3,w+2,w),a=new V(1,1,1);for(const [u,v,c] of [[p(2,-2),new V(0,2,-2),blue],[p(2,2),new V(0,0,2),green],[p(2,0),new V(0,2,2),pink]] as const)g.face([1,2,3,4].map(j=>M.clone().addScaledVector(u,j<=2?1:-1).addScaledVector(v,j===2||j===3?1:-1)),c,.42);g.edge(M.clone().sub(a),M.clone().add(a),amber);g.point(M,'M');return ['M = ('+[w+3,w+2,w].map(fmt).join(', ')+')','Đường vàng là giao hai mặt phẳng cuối.'];
   },true),
 ),
 group(11,'math','Dãy và đồ thị hữu hạn',
  activity('Biến thiên dãy số',String.raw`u_n=n^2-an,\quad u_{n+1}-u_n=2n+1-a`,
   'Xét sự tăng giảm của dãy uₙ với n nguyên dương.',
   'Khai triển (n+1)²−a(n+1) rồi trừ n²−an. Dấu của hiệu bằng dấu của 2n+1−a.',
   'Dãy giảm ở bước n nếu n<(a−1)/2, giữ nguyên nếu bằng, tăng nếu lớn hơn. Không suy kết luận chỉ từ vài điểm đầu.',
   ['Tham số a',1,9,4],(g,x)=>{
    const f=(t:number)=>t*t-x*t;for(let j=1;j<=8;j++){g.point(p(5*j,f(j)),'u'+j);if(j<8)g.edge(p(5*j,f(j)),p(5*j+5,f(j+1)),f(j+1)>f(j)?green:f(j+1)===f(j)?amber:pink);}return ['Ngưỡng '+(x-1)/2,'Xanh là tăng, hồng là giảm và vàng chỉ hai số hạng bằng nhau.'];
   }),
  activity('Bản vẽ kỹ thuật',String.raw`(x,y,z)\mapsto (x,z),\ (x,y),\ (y,z)`,
   'Đọc hình chiếu đứng, bằng và cạnh của khối hộp rộng 5, cao 3, sâu y.',
   'Chiếu vuông góc xuống mặt bản vẽ làm mất tọa độ theo hướng nhìn. Mặt đứng giữ rộng và cao, mặt bằng giữ rộng và sâu.',
   'Mặt cạnh giữ sâu và cao. Đối chiếu kích thước chung của từng cặp hình chiếu để khôi phục ba chiều.',
   ['Chiều sâu',1,6,3],(g,x)=>{
    rectangle(g,0,0,5,3);rectangle(g,0,-1-x,5,x,amber);rectangle(g,6,0,x,3,green);g.point(p(2.5,1.5),'Đứng');g.point(p(2.5,-1-x/2),'Bằng');g.point(p(6+x/2,1.5),'Cạnh');return ['Kích thước 5 × '+x+' × 3','Ô đứng giữ nguyên khi chiều sâu thay đổi.'];
   }),
  activity('Đường đi Euler',String.raw`\#\{v:\deg v\text{ lẻ}\}=0\text{ hoặc }2`,
   'Khi nào một đồ thị hữu hạn liên thông có ít nhất một cạnh có đường đi qua mỗi cạnh đúng một lần?',
   'Mỗi lần vào một đỉnh trong hành trình phải ghép với một lần ra, ngoại trừ đầu và cuối. Do đó có 0 hoặc 2 đỉnh bậc lẻ.',
   'Nếu mọi bậc chẵn, đi theo cạnh chưa dùng tới khi hết lối. Theo tính chẵn chỉ có thể dừng ở điểm đầu. Chèn các chu trình còn lại tại đỉnh chung cho tới khi hết cạnh nhờ liên thông. Nếu có hai đỉnh lẻ, nối tạm chúng, dựng chu trình rồi cắt bỏ cạnh tạm.',
   ['Bước đi',0,5,3],(g,x)=>{
    const a=[O,p(4,0),p(4,4),p(0,4)],w=[0,1,2,3,0,2];for(let j=1;j<w.length;j++)g.edge(a[w[j-1]],a[w[j]],j<=x?amber:blue);a.forEach((v,j)=>g.point(v,'ABCD'[j],w[x]===j?pink:green));return ['Đã đi '+x+'/5 cạnh','Theo A, B, C, D, A, C. Hai đỉnh lẻ là A và C.'];
   }),
  activity('Thuật toán đường đi ngắn nhất',String.raw`d(v)\gets\min(d(v),d(u)+w_{uv})`,
   'Dùng Dijkstra tìm đường ngắn nhất từ A tới D. AB=2, AC=4, BC=1, CD=3, BD=x.',
   'Chốt đỉnh chưa xét có khoảng cách tạm nhỏ nhất. Vì mọi trọng số không âm, đi vòng qua một đỉnh chưa chốt sẽ không rút ngắn khoảng cách ấy. Cập nhật các đỉnh kề.',
   'Sau A và B, d(C)=3, d(D)=2+x. Đi qua C cho ứng viên 6. Lấy nhỏ hơn giữa 2+x và 6, hai đường bằng nhau khi x=4.',
   ['Trọng số BD',1,8,2],(g,x)=>{
    const a=[O,p(3,2),p(3,-2),p(6,0)];for(const [u,v,w,ok] of [[0,1,2,1],[0,2,4,0],[1,2,1,x>=4],[2,3,3,x>=4],[1,3,x,x<=4]] as const){g.edge(a[u],a[v],ok?amber:blue);g.point(mix(a[u],a[v]),String(w));}a.forEach((t,j)=>g.point(t,'ABCD'[j]));return ['d(D) = '+Math.min(2+x,6),'Đường ngắn nhất màu vàng. Thử trọng số 4.'];
   }),
 ),
 group(11,'trig','Cung nghiệm và tổng lượng giác',
  activity('Bất phương trình lượng giác',String.raw`\sin t\ge\sin a\iff a+2k\pi\le t\le\pi-a+2k\pi`,
   'Giải bất phương trình với a từ 0 đến π/2, k nguyên.',
   'Trên đường tròn đơn vị, sin là tung độ. Đường ngang qua điểm góc a cắt đường tròn tại các góc a và π−a, trùng nhau khi a=π/2.',
   'Cung phía trên kể cả hai đầu là nghiệm trong một vòng. Cộng bội nguyên của 2π thu toàn bộ nghiệm.',
   ['Góc ngưỡng',0,90,30],(g,x)=>{
    const u=x*rad,h=Math.sin(u);g.circle(O,1);g.edge(p(-1,h),p(1,h),pink);g.path(seq(101,j=>polar(1,u+(Math.PI-2*u)*j/100)),green);g.point(polar(1,u),'A',amber);if(x<90)g.point(polar(1,Math.PI-u),'B',amber);return [x+'° ≤ t ≤ '+(180-x)+'° trong một vòng','Phần nghiệm nằm trên hoặc tại đường hồng.'];
   }),
  activity('Tổng cos cấp số cộng',String.raw`\sum_{j=1}^n\cos(jt)=\frac{\sin(nt/2)\cos((n+1)t/2)}{\sin(t/2)}`,
   'Cộng cos của n góc cách đều từ t đến nt.',
   'Nhân mỗi số hạng với 2sin(t/2) để được sin((j+1/2)t)−sin((j−1/2)t). Cộng rút gọn còn sin((n+1/2)t)−sin(t/2).',
   'Dùng công thức hiệu sin rồi chia nếu sin(t/2) khác 0. Nếu t là bội 2π, mỗi số hạng bằng 1 nên tổng là n.',
   ['Số hạng',1,14,7],(g,x)=>{
    let a=O;for(let j=1;j<=x;j++){const b=a.clone().add(polar(1,j*Math.PI/6));g.edge(a,b,blue);a=b;}g.edge(O,p(a.x,0),green);g.point(a,'P',amber);g.edge(a,p(a.x,0),pink);return ['Tổng cos = '+fmt(a.x),'Mỗi bước quay thêm 30 độ. Hoành độ cuối là tổng hình chiếu.'];
   }),
 ),
 group(12,'math','Xác suất và ước lượng',
  activity('Cây xác suất Bayes',String.raw`P(A|B)=\frac{0.8p}{0.8p+0.2(1-p)}`,
   'Hai dây chuyền A và C chiếm tỉ lệ p và 1−p. Tỉ lệ đạt nhãn B tương ứng 0,8 và 0,2. Tìm nguồn A khi biết nhãn B.',
   'Hai đường từ gốc tới lá B cho xác suất chung 0,8p và 0,2(1−p). Hai trường hợp loại trừ nhau nên cộng được P(B).',
   'Chia trọng số nhánh A rồi B cho tổng hai nhánh kết thúc bằng B.',
   ['Phần mười của nhóm A',1,9,3],(g,x)=>{
    const a=x/10;for(const k of [1,-1]){const b=k===1?a:1-a,c=k===1?.8:.2,m=p(3,k*2);g.edge(O,m);g.point(m,(k===1?'A ':'C ')+fmt(b));for(const j of [1,-1]){const v=p(7,k*2+j);g.edge(m,v,j===1?amber:blue);g.point(v,(j===1?'B ':'Khác ')+fmt(b*(j===1?c:1-c)));}}return ['P(A | B) = '+fmt(4*a/(1+3*a)),'Thanh trượt tính theo phần mười. Hai lá vàng là hai nguồn của B.'];
   }),
  activity('Phân phối nhị thức',String.raw`P(X=k)=\binom nk p^k(1-p)^{n-k}`,
   'Đếm số lần thành công X trong n phép thử độc lập, mỗi lần có cùng xác suất p.',
   'Mỗi thứ tự xác định với k thành công có xác suất pᵏ(1−p)ⁿ⁻ᵏ vì độc lập. Có C(n,k) cách chọn các vị trí thành công.',
   'Các thứ tự khác nhau loại trừ nhau, cộng xác suất cho công thức. Để mô phỏng chọn p=1/2.',
   ['Số phép thử',2,10,5],(g,x)=>{
    let c=1;for(let j=0;j<=x;j++){const h=c/2**x;g.edge(p(j,0),p(j,h*x*1.5),green,3);g.point(p(j,h*x*1.5),String(j));c*= (x-j)/(j+1);}return ['E(X) = '+x/2,'Các cột rời rạc biểu thị xác suất từng số lần thành công.'];
   }),
  activity('Kế hoạch đầu tư có rủi ro',String.raw`E[X]=pG-(1-p)L`,
   'Trong bài tập giả định, một phương án có thể tăng 6 hoặc giảm 4 điểm với xác suất tăng p. So sánh với phương án luôn tăng 1 điểm.',
   'Nhân mỗi mức thay đổi có dấu với xác suất tương ứng. Kỳ vọng là 6p−4(1−p)=10p−4.',
   'Kỳ vọng bằng 1 tại p=1/2. Mức trung bình bằng nhau vẫn có rủi ro khác nhau vì phương án thứ nhất có thể giảm 4 điểm.',
   ['Xác suất tăng',1,9,4],(g,x)=>{
    g.edge(p(0,1),p(10,1),green);g.edge(p(0,-4),p(10,6));g.point(p(x,x-4),'E',amber);g.point(p(5,1),'M');return ['p = '+x/10+' · Kỳ vọng '+(x-4),'Xác suất theo phần mười. Hai đường gặp nhau ở M.'];
   }),
  activity('Công thức Simpson có sai số',String.raw`I-S=-\frac{(b-a)^5}{2880}f^{(4)}(\xi)`,
   'Với f có đạo hàm cấp bốn liên tục, xấp xỉ tích phân trên [a,b] bằng S=(b−a)[f(a)+4f((a+b)/2)+f(b)]/6.',
   'Nội suy bậc ba H khớp f ở hai đầu và khớp cả giá trị lẫn đạo hàm tại trung điểm m. Đặt w(t)=(t−a)(t−m)²(t−b). Với t khác ba nút, trừ khỏi f−H bội của w để triệt tiêu cả tại t. Dùng Rolle bốn lần kể cả nghiệm kép ở m được f(t)−H(t)=w(t)f⁽⁴⁾(η)/24.',
   'Simpson chính xác cho H vì trên đoạn đối xứng quanh m nó tích phân đúng 1, t−m, (t−m)², (t−m)³. Do w không dương, chặn đạo hàm giữa min và max rồi dùng tính liên tục. Tích phân w là −(b−a)⁵/120 nên thu được sai số đã nêu.',
   ['Độ dài đoạn',1,5,2],(g,x)=>{
    range(g,0,1,t=>t**4);range(g,0,1,t=>1.75*t*t-.75*t,amber);for(const t of [0,.5,1])g.point(p(t,t**4),String(x*t));return ['I − S = '+fmt(-(x**5)/120),'Với f(t)=t⁴ trên [0,b], hai trục được chuẩn hóa theo b và b⁴. Đường vàng nội suy ba nút.'];
   }),
 ),
];
