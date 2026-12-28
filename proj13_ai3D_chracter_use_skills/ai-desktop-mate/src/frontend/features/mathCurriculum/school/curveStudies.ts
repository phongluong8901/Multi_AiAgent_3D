import {parseExpression,evaluate} from '../expression';
import {blue,amber,pink,green,V,seq,type Diagram} from '../diagram';
import {show} from './isolate';
import {study,type Study,type Rule} from './study';

// Mỗi dòng có ba công thức kiểm tra độc lập được bằng sai phân và tích phân số.
// Trên [1,3], f dương, khả vi và f'(x) khác 0 cho các giá trị x đã chọn.
type Curve=[id:string,label:string,f:string,derivative:string,primitive:string,squarePrimitive:string,proof:string,integrate:string,square:string];
export const curves:Curve[]=[
 ['root','Căn bậc hai','sqrt(x)','1/(2*sqrt(x))','2*x*sqrt(x)/3','x^2/2',
  'Đạo hàm hai vế f² = t cho 2ff′ = 1.','Viết căn thành lũy thừa 1/2 và tăng số mũ lên 3/2.','Bình phương căn dương trả lại t.'],
 ['invroot','Nghịch đảo căn','1/sqrt(x)','-1/(2*x*sqrt(x))','2*sqrt(x)','ln(x)',
  'Viết f = t^(−1/2), nhân số mũ rồi hạ một bậc.','Đạo hàm của hai lần căn t là nghịch đảo căn t.','Bình phương cho 1/t và t luôn dương.'],
 ['reciprocal','Hàm nghịch đảo','1/x','-1/x^2','ln(x)','-1/x',
  'Lấy đạo hàm của t f(t) = 1, suy ra f + tf′ = 0.','Trên trục dương, đạo hàm ln t bằng 1/t.','Tích phân t mũ âm hai có nguyên hàm −1/t.'],
 ['invsquare','Nghịch đảo bình phương','1/x^2','-2/x^3','-1/x','-1/(3*x^3)',
  'Đưa mẫu lên tử thành lũy thừa bậc −2 và dùng quy tắc lũy thừa.','Đạo hàm −1/t là 1/t².','Nâng số mũ −4 lên −3 và chia cho −3.'],
 ['cube','Hàm bậc ba','x^3','3*x^2','x^4/4','x^7/7',
  'Trong (t + h)³ − t³, chia cho h rồi cho h về 0, chỉ còn 3t².','Tăng bậc từ ba lên bốn và chia hệ số cho bốn.','Bình phương cho t⁶ nên nguyên hàm là t⁷/7.'],
 ['parabola','Parabol tịnh tiến','x^2+1','2*x','x^3/3+x','x^5/5+2*x^3/3+x',
  'Hằng số 1 không đổi, đạo hàm t² là 2t.','Lấy nguyên hàm riêng của t² và 1 rồi cộng.','Khai triển bình phương thành t⁴ + 2t² + 1 rồi tích phân từng hạng.'],
 ['log','Logarit tự nhiên','ln(x)','1/x','x*ln(x)-x','x*(ln(x)^2-2*ln(x)+2)',
  'Đạo hàm exp(f(t)) = t cho exp(f)f′ = 1.','Tích phân từng phần với u = ln t và dv = dt. Phần còn lại là tích phân của 1.','Tích phân từng phần với u = ln² t, dv = dt cho t ln² t trừ hai lần nguyên hàm của ln t.'],
 ['exp','Tăng trưởng mũ','exp(x)','exp(x)','exp(x)','exp(2*x)/2',
  'Tách exp(t) khỏi thương sai phân, dùng giới hạn (exp(h) − 1)/h bằng 1.','Hàm mũ cơ số e là nguyên hàm của chính nó.','Bình phương thành exp(2t), chia hai để bù đạo hàm hàm trong.'],
 ['decay','Suy giảm mũ','exp(-x)','-exp(-x)','-exp(-x)','-exp(-2*x)/2',
  'Hàm trong −t có đạo hàm −1, nhân với hàm mũ ban đầu.','Lấy đối của exp(−t) để triệt dấu âm do hàm trong.','Đổi biến u = −2t trong tích phân exp(−2t).'],
 ['sin','Sin nửa góc','sin(x/2)','cos(x/2)/2','-2*cos(x/2)','(x-sin(x))/2',
  'Đạo hàm sin là cos rồi nhân với đạo hàm t/2.','Đặt u = t/2, khi đó dt = 2du và nguyên hàm sin u là −cos u.','Hạ bậc sin²(t/2) thành (1 − cos t)/2.'],
 ['cos','Cosin nửa góc','cos(x/2)','-sin(x/2)/2','2*sin(x/2)','(x+sin(x))/2',
  'Đạo hàm cos là đối của sin rồi nhân hệ số 1/2.','Đổi biến t/2 thành u rồi lấy hai lần nguyên hàm cos u.','Hạ bậc cos²(t/2) thành (1 + cos t)/2.'],
 ['tan','Tang một phần tư góc','tan(x/4)','1/(4*cos(x/4)^2)','-4*ln(cos(x/4))','4*tan(x/4)-x',
  'Dùng quy tắc thương cho sin u / cos u, sau đó nhân với u′ = 1/4.','Đặt u = cos(t/4) dương, tử số sin(t/4) dt trở thành −4du.','Dùng tan² u = 1/cos² u − 1 rồi lấy nguyên hàm hai vế.'],
 ['ratio','Phân thức bậc nhất','x/(1+x)','1/(1+x)^2','x-ln(1+x)','x-2*ln(1+x)-1/(1+x)',
  'Theo quy tắc thương, tử mới là (1 + t) − t = 1.','Chia tử cho mẫu được 1 − 1/(1 + t).','Bình phương dạng 1 − 1/(1 + t) rồi tích phân ba hạng.'],
 ['radical','Căn của tổng bình phương','sqrt(1+x^2)','x/sqrt(1+x^2)','(x*sqrt(1+x^2)+ln(x+sqrt(1+x^2)))/2','x+x^3/3',
  'Đạo hàm f² = 1 + t² cho 2ff′ = 2t.','Tích phân từng phần cho I = tf − I + ∫dt/f. Kiểm tra ln(t + f) có đạo hàm (1 + t/f)/(t + f) = 1/f, rồi chia hai.','Bình phương triệt căn nên chỉ cần tích phân 1 + t².'],
 ['logistic','Đường cong logistic','1/(1+exp(-x))','exp(-x)/(1+exp(-x))^2','ln(1+exp(x))','ln(1+exp(x))-1/(1+exp(-x))',
  'Đạo hàm nghịch đảo và đạo hàm exp(−t) tạo hai dấu âm triệt nhau.','Nhân tử mẫu với exp(t). Tử mới chính là đạo hàm của mẫu 1 + exp(t).','Từ f′ = f(1 − f) suy ra f² = f − f′. Trừ f khỏi nguyên hàm của f.'],
 ['atan','Phân thức bậc hai','1/(1+x^2)','-2*x/(1+x^2)^2','atan(x)','(atan(x)+x/(1+x^2))/2',
  'Đạo hàm mẫu là 2t, lấy đối rồi chia cho bình phương mẫu.','Đặt t = tan u với u trong (0, π/2). Vi phân dt triệt 1 + t², còn u = arctan t.','Thay t = tan u được tích phân cos² u. Hạ bậc và dùng sin u cos u = t/(1 + t²).']
];
const at=(s:string,v:string)=>s.replace(/\bx\b/g,v);
const delta=(s:string)=>'('+at(s,'y')+')-('+s+')';
const format=(s:string,x='x')=>show(parseExpression(s,'xy'),{x,y:'y',z:'z'});
const axes:Study['axes']=[['Mốc trái x',1.25,1.75,1.5,.25],['Mốc phải y',2,3,2.5,.25]];
const lessons:Study[]=[];
for(const [slug,label,f,d,F,Q,why,how,square] of curves){
 const tree=parseExpression(f,'x'),deriv=parseExpression(d,'x');
 const value=(x:number)=>evaluate(tree,{x}),slope=(x:number)=>evaluate(deriv,{x});
 const fy=at(f,'y'),diff=delta(f),area=delta(F),dx='(y-x)';
 const sec='('+diff+')/'+dx,tangent='('+f+')+('+d+')*'+dx;
 const given='Xét f(t) = '+at(f,'t')+' trên [x, y] thuộc [1, 3]. A và B ứng với x và y.';
 const property='Vì f liên tục, dùng F(y) − F(x) với F(t) = '+at(F,'t')+'. ';
 const warning='x và y là hai hoành độ, tung độ tương ứng là f(x) và f(y). Góc đo bằng radian.';
 function graph(g:Diagram,x:number,y:number,i:number,v:number,integral:boolean){
  const a=value(x),b=value(y),m=slope(x),t=a+m*(y-x);
  const vertical=4/Math.max(a,b,integral?0:Math.abs(t)),horizontal=6/(y-x);
  const p=(u:number,z:number)=>new V((u-x)*horizontal,z*vertical);
  const A=p(x,a),B=p(y,b),T=p(y,t),X=p(x,0),Y=p(y,0);
  const line=(u:number,w:number,c=green)=>g.edge(p(x,u),p(y,w),c,1.8);
  line(0,0,blue);g.path([A,X],blue,.65);g.path([B,Y],blue,.65);
  const curve=seq(81,j=>{const u=x+(y-x)*j/80;return p(u,value(u));});
  g.path(curve,green);
  g.point(A,'A',green);g.point(B,'B',green);g.point(X,'x',blue,.6);g.point(Y,'y',blue,.6);
  if(!integral){
   if(i===1||i===5)line(a,b,pink);
   if(i!==1){line(a,t,amber);if(Math.abs(T.y-B.y)>.35)g.point(T,'T',amber);}
   if(i<=1){g.path([A,p(y,a),i===0?T:B],amber);g.face([A,p(y,a),i===0?T:B],amber);}
   if(i===2)g.edge(Y,T,amber,2);
   if(i===3)g.edge(T,B,pink,3);
   if(i===4){g.edge(p(y,a),T,amber,3);line(a,a,blue);}
   if(i===5)g.face([A,T,B],pink,.5);
  }else{
   if(i===1)g.polygon([X,Y,p(y,v),p(x,v)],'',amber);
   if(i===2||i===3){line(a,b,amber);g.face([X,Y,B,A],amber);}
   if(i===4)line(value((x+y)/2),value((x+y)/2),amber);
   for(let j=1;j<curve.length;j++){
    const l=curve[j-1],r=curve[j];
    const h=(u:number)=>i===3?a+(b-a)*u/6:i===4?value((x+y)/2):0;
    g.face([l,r,new V(r.x,h(r.x)*vertical),new V(l.x,h(l.x)*vertical)],i>=3?pink:green,.34);
   }
  }
 }
 const rules:Rule[]=[
  ['Đạo hàm tại x',d,why,"f'(x)="+format(d)],
  ['Hệ số góc cát tuyến AB',sec,'Tung độ thay đổi '+diff+'. Chia cho độ tăng hoành độ y − x khác 0.'],
  ['Tung độ tiếp tuyến tại A khi t = y',tangent,why+' Đi từ A thêm y − x theo phương ngang, tung độ tăng f′(x)(y − x).'],
  ['Sai số có dấu của xấp xỉ tuyến tính','('+fy+')-('+tangent+')',why+' Trừ tung độ trên tiếp tuyến khỏi tung độ thật tại B.'],
  ['Vi phân ứng với bước y − x','('+d+')*'+dx,why+' Nhân hệ số góc tiếp tuyến với bước dịch ngang để được độ tăng tuyến tính.'],
  ['Chênh lệch hệ số góc cát tuyến và tiếp tuyến',sec+'-('+d+')',why+' Độ tăng trung bình trên đoạn trừ đi tốc độ tức thời tại đầu trái.']
 ];
 lessons.push({grade:11,slug:'slope'+slug,title:label,axes,topic:'calculus',given,warning,rules,
  draw:(g,x,y,i,v)=>graph(g,x,y,i,v,false),level:'advanced'});
 const trap=dx+'*(('+f+')+('+fy+'))/2';
 lessons.push({grade:12,slug:'area'+slug,title:label+' trên đoạn',axes,topic:'calculus',given,warning,level:'advanced',spaceAt:[5],
  rules:[
   ['Diện tích dưới đồ thị',area,how+' '+property+'Hàm dương nên đây cũng là diện tích.',String.raw`\int_{x}^{y} ${format(f,'t')}\,dt=${format(area)}`],
   ['Giá trị trung bình','('+area+')/'+dx,how+' '+property+'Chia diện tích cho chiều rộng để tìm chiều cao hình chữ nhật tương đương.'],
   ['Diện tích hình thang dưới dây AB',trap,'Hai cạnh song song dài f(x) và f(y), cách nhau y − x. Lấy trung bình hai độ dài nhân khoảng cách.'],
   ['Sai số có dấu của quy tắc hình thang','('+area+')-('+trap+')',how+' '+property+'Trừ diện tích dưới dây AB khỏi tích phân chính xác.'],
   ['Sai số có dấu của quy tắc trung điểm','('+area+')-'+dx+'*('+at(f,'((x+y)/2)')+')',how+' '+property+'Trừ diện tích chữ nhật có chiều cao bằng giá trị hàm ở giữa đoạn.'],
   ['Thể tích quay quanh trục ngang','pi*('+delta(Q)+')',square+' Diện tích đĩa tại t là πf(t)². Lấy hiệu nguyên hàm của f² ở hai đầu rồi nhân π.']
  ],draw(g,x,y,i,v){
   if(i!==5)return graph(g,x,y,i,v,true);
   const scale=2/Math.max(value(x),value(y));
   const atSlice=(u:number)=>new V(0,5*u,0);
   g.edge(atSlice(-.1),atSlice(1.1),blue);
   for(let j=0;j<=16;j++){
    const u=j/16,r=scale*value(x+(y-x)*u),p=atSlice(u);
    g.circle(p,r,j===8?amber:green,false);
    if(j===8){g.face(seq(48,k=>new V(r*Math.cos(k*Math.PI/24),p.y,r*Math.sin(k*Math.PI/24))),amber,.55);
     g.edge(p,new V(r,p.y,0),amber,2);g.point(new V(r,p.y,0),'f(t)');}
   }
   g.point(atSlice(0),'x');g.point(atSlice(1),'y');
  }
 });
}
export const curveStudies=lessons.map(study);
