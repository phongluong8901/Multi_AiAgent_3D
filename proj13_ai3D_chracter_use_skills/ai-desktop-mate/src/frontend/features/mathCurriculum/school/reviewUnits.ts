import {V,blue,green,pink,amber,seq,mix,polar,rad,O,valueText} from '../diagram';
import {rectangle,range} from '../sceneKit';
import type {Unit} from './reasoningUnit';

// Mọi trục số dùng tọa độ tương đối so với mốc trái để hai vạch gần nhau vẫn đọc được.
export const primaryReview:Unit[]=[
 {grade:1,slug:'span',title:'Đo bằng gang tay và que ngắn',geometry:true,
  given:'Một gang tay dài đúng hai que giống nhau. Dải giấy đỏ dài x gang, dải xanh dài y gang. Ghép hai dải sát nhau.',
  warning:'Đặt liên tiếp từ đầu dải, không để hở và không chồng hai que.',axes:[['Gang đỏ x',1,5,3],['Gang xanh y',1,4,2]],
  rules:[
   ['Số que phủ dải đỏ','q=x+x','Mỗi gang được thay bằng một cặp que.','Đếm một que của mỗi cặp rồi đếm các que còn lại.',x=>2*x],
   ['Số gang cả dải','n=x+y','Đơn vị đo hai dải giống nhau.','Đếm tiếp từ chỗ ghép đến hết dải xanh.',(x,y)=>x+y],
   ['Số que cả dải','Q=(x+y)+(x+y)','Mỗi gang trên cả dải cần hai que.','Có bao nhiêu gang thì có bấy nhiêu cặp que.',(x,y)=>2*(x+y)]
  ],draw(g,x,y,i){
   for(let j=0;j<x+y;j++){
    rectangle(g,j*2,0,1.98,1,j<x?pink:green);
    if(i===1)g.point(new V(2*j+1,.5),String(j+1));
    else if(!i?j<x:true)for(let k=0;k<2;k++)rectangle(g,2*j+k,-.7,.93,.4,amber);
   }
  }},
 {grade:2,slug:'neighbors',title:'Số liền trước, liền sau và tròn trăm',given:'Có x trăm và y đơn vị, không có chục. Gọi số đó là N.',
  warning:'Số liền trước của một số tròn trăm kết thúc bằng hai chữ số 9.',axes:[['Trăm x',1,9,4],['Đơn vị y',0,9,0]],
  rules:[
   ['Số ngay trước N','a=100x+y-1','Viết N bằng số trăm và đơn vị.','Lùi đúng một vạch trên tia số.',(x,y)=>100*x+y-1],
   ['Số ngay sau N','b=100x+y+1','Vạch bên phải hơn vạch đang đứng một đơn vị.','Cộng một vào N.',(x,y)=>100*x+y+1],
   ['Khoảng cách tới trăm tiếp theo','d=100-y','Từ x trăm tới trăm kế tiếp có 100 bước.','Đã đi y bước nên bớt y khỏi 100.',(_,y)=>100-y]
  ],draw(g,x,y,i,v){
   const n=100*x+y;
   if(i===2){
    for(let j=0;j<100;j++)rectangle(g,j%10,-Math.floor(j/10),.88,.88,j<y?blue:amber);
    g.point(new V(10,-4),String(v),amber);
   }else{
    g.edge(new V(-3,0),new V(3,0));
    for(let j=-2;j<=2;j++)g.point(new V(j,0),String(n+j),n+j===v?amber:j?blue:green);
   }
  }},
 {grade:3,slug:'roman',title:'Đọc đồng hồ bằng số La Mã',given:'Kim giờ chỉ đúng x giờ sáng, sau y giờ vẫn chưa qua 12 giờ. I là 1, V là 5 và X là 10.',
  warning:'IV là 4, IX là 9. Chữ I đứng trước V hoặc X thì bớt một.',axes:[['Giờ x',1,9,4],['Thêm y giờ',1,3,2]],
  rules:[
   ['Giờ sau khi chờ','h=x+y','Đọc chữ trên mặt đồng hồ rồi đi theo chiều kim quay.','Mỗi lần qua một số là thêm một giờ.',(x,y)=>x+y],
   ['Số giờ còn lại tới XII','t=12-(x+y)','XII là mười hai, đồng hồ đã chỉ x+y.','Đếm các khoảng từ vạch mới đến XII.',(x,y)=>12-x-y]
  ],draw(g,x,y,i){
   const at=(j:number)=>polar(4,(3-j)*Math.PI/6);
   g.circle(O,4);'I II III IV V VI VII VIII IX X XI XII'.split(' ').forEach((n,j)=>g.point(at(j+1),n,blue));
   g.edge(O,at(x),green);g.edge(O,at(x+y),amber,2);
   const a=i?x+y:x,b=i?12:x+y;
   g.path(seq(61,j=>at(a+(b-a)*j/60).multiplyScalar(.8)),pink);
  }},
 {grade:4,slug:'odd',title:'Số chẵn, số lẻ và ghép cặp',given:'Có x thẻ xanh và y thẻ đỏ. Mỗi cặp cần hai thẻ.',
  warning:'Chữ số hàng đơn vị quyết định chẵn lẻ trong hệ thập phân.',axes:[['Xanh x',1,12,7],['Đỏ y',1,12,5]],
  rules:[
   ['Số thẻ xanh lẻ ra','r=x-2\\lfloor x/2\\rfloor','Chia số thẻ xanh cho hai và lấy thương nguyên.','Trừ số thẻ đã ghép. Còn 0 nếu chẵn, 1 nếu lẻ.',x=>x%2],
   ['Số thẻ dư khi gộp','s=(x+y)\\bmod 2','Hai thẻ dư của hai nhóm lẻ ghép thành một cặp.','Tổng chỉ lẻ khi đúng một nhóm lẻ.',(x,y)=>(x+y)%2],
   ['Số cặp sau khi gộp','p=\\lfloor(x+y)/2\\rfloor','Mỗi cặp lấy đi đúng hai thẻ.','Thương nguyên khi chia tổng cho hai đếm đủ các cặp.',(x,y)=>Math.floor((x+y)/2)]
  ],draw(g,x,y,i){
   const n=i?x+y:x;
   for(let j=0;j<n;j++){
    const col=Math.floor(j/2)%6,row=Math.floor(j/12),a=new V(col*1.8,-row*2.7-j%2);
    if(j%2)g.edge(a,a.clone().add(new V(0,1)),i===2?amber:green,2);
    g.point(a,'',j===n-1&&n%2?amber:j<x?blue:pink);
   }
  }},
 {grade:5,slug:'tenths',title:'Làm tròn số thập phân dương',given:'Số thập phân gồm x phần mười và y phần trăm của một đơn vị. Gọi N=(10x+y)/100.',
  warning:'Làm tròn trực tiếp từ N. Làm tròn hai lần có thể làm đổi kết quả.',axes:[['Số phần mười x',10,39,19],['Số phần trăm y',0,9,6]],
  rules:[
   ['Làm tròn tới phần mười','a=\\lfloor 10N+0.5\\rfloor/10','Hai mốc kề cách 0,1. Chữ số y cho biết đã qua nửa khoảng chưa.','Nếu y từ 5 trở lên, tăng số phần mười lên một.',(x,y)=>(x+Number(y>=5))/10],
   ['Làm tròn tới đơn vị','b=\\lfloor N+0.5\\rfloor','So phần lẻ với 0,50.','Chọn số nguyên gần nhất, đúng nửa thì chọn số lớn hơn.',(x,y)=>Math.floor((10*x+y+50)/100)],
   ['Sai số khi làm tròn tới phần mười','d=|N-a|','Khoảng cách đến hai đầu theo đơn vị phần trăm là y và 10−y.','Lấy khoảng cách nhỏ hơn rồi chia 100.',(_,y)=>Math.min(y,10-y)/100]
  ],draw(g,x,y,i,v){
   const n=(x*10+y)/100,d=i===1?1:.1,a=i===1?Math.floor(n):x/10,p=new V((n-a)/d*10,0);
   g.edge(O,new V(10,0));g.edge(new V(5,-.8),new V(5,.8),pink);
   for(let j=0;j<=10;j++)g.point(new V(j,0),j%5?'':valueText(a+d*j/10),blue,.52);
   g.point(p,'N='+valueText(n),amber);g.edge(p,new V((i===2?y>=5:v>a)?10:0,0),green,2);
  }}
];

export const secondaryReview:Unit[]=[
 {grade:6,slug:'negative',title:'Thứ tự của số thập phân âm',given:'Hai vị trí trên trục số là A=−x/10 và B=−y/10, với x lớn hơn y.',
  warning:'Trên trục số, điểm bên phải biểu thị số lớn hơn, kể cả khi cả hai số âm.',axes:[['x',10,20,14],['y',1,9,7]],
  rules:[
   ['Số lớn hơn','\\max(-x/10,-y/10)=-y/10','Chia x>y cho 10 giữ nguyên thứ tự.','Đổi dấu hai vế đảo chiều thứ tự.',(_,y)=>-y/10],
   ['Khoảng cách AB','AB=(x-y)/10','B ở bên phải A.','Lấy tọa độ B trừ tọa độ A.',(x,y)=>(x-y)/10],
   ['Tọa độ điểm đối của A','-(-x/10)=x/10','Hai điểm đối nhau qua 0 cách đều 0.','Đổi dấu của A để được điểm bên phải.',x=>x/10]
  ],draw(g,x,y,i){
   const a=new V(-x,0),b=new V(-y,0),c=new V(x,0);
   g.edge(new V(-21,0),new V(i===2?21:2,0));g.point(O,'0');
   g.point(a,'A='+(-x/10),blue);g.point(b,'B='+(-y/10),i===0?amber:green);
   if(i===1)g.edge(a,b,amber,2);
   if(i===2){g.point(c,"A′",amber);g.path(seq(81,j=>polar(x,j*Math.PI/80)),green);}
  }},
 {grade:7,slug:'median',title:'Trọng tâm và ba đường trung tuyến',geometry:true,
  given:'Tam giác ABC có đáy BC=2y và chiều cao 3x. M, N, P lần lượt là trung điểm BC, CA, AB. G là giao AM và BN.',
  warning:'Tỉ số 2 : 1 tính từ đỉnh đến trung điểm, không chia trung tuyến thành hai nửa.',axes:[['Một phần ba chiều cao x',1,5,3],['Nửa đáy y',2,8,6]],
  rules:[
   ['Diện tích tam giác GBC','S_{GBC}=xy','MN là đường trung bình nên MN song song AB và MN=AB/2. Hai tam giác GAB và GMN đồng dạng, do đó AG=2GM, BG=2GN. Lặp với AM và CP cho cùng điểm chia AM nên ba trung tuyến đồng quy.','G cách BC bằng một phần ba chiều cao vì GM/AM=1/3. Dùng đáy BC=2y.',(x,y)=>x*y],
   ['Diện tích tam giác GBM','S_{GBM}=xy/2','Từ MN song song AB và MN bằng nửa AB, suy ra GM/GA=1/2 nên G cách BC một khoảng x.','BM=y, nhân với chiều cao x rồi chia hai.',(x,y)=>x*y/2],
   ['Diện tích phần ngoài GBC trong ABC','S_{GAB}+S_{GAC}=2xy','Đường trung bình MN cho AG/GM=2. GBC có chiều cao bằng một phần ba chiều cao ABC.','Lấy diện tích ABC bằng 3xy trừ diện tích GBC bằng xy.',(x,y)=>2*x*y]
  ],draw(g,x,y,i){
   const A=new V(-y/3,3*x),B=new V(-y,0),C=new V(y,0),M=mix(B,C),N=mix(A,C),P=mix(A,B),G=mix(M,A,1/3);
   g.polygon([A,B,C],'ABC');g.edge(A,M);g.edge(B,N);g.edge(C,P);g.edge(M,N,green);
   for(const [k,p] of Object.entries({G,M,N,P}))g.point(p,k,amber);
   if(i===2){g.face([G,A,B],amber,.6);g.face([G,A,C],amber,.6);}
   else g.face([G,B,i?M:C],amber,.6);
  }},
 {grade:8,slug:'distribute',title:'Chia đa thức nhiều biến cho đơn thức',given:'Xét P=6u²v+4uv² và D=2uv. Thay u=x, v=y đều dương.',
  warning:'Chia mọi hạng tử cho cùng đơn thức. Khi tính thương bằng phép chia số, D phải khác 0.',axes:[['x',1,6,3],['y',1,6,4]],
  rules:[
   ['Giá trị thương','P/D=3u+2v','Đặt 2uv làm nhân tử chung. Hai phần của hình chữ nhật có cùng chiều cao 2uv, các chiều rộng là 3u và 2v.','Chia diện tích cho chiều cao thu được tổng hai chiều rộng.',(x,y)=>3*x+2*y],
   ['Thương của hạng tử đầu','6u^2v/(2uv)=3u','Hệ số 6 chia 2 bằng 3.','Khử một thừa số u và một thừa số v còn 3u.',x=>3*x],
   ['Thương của hạng tử sau','4uv^2/(2uv)=2v','Viết 4uv² thành (2uv)(2v).','Khử chiều cao chung 2uv để thu được 2v.',(_,y)=>2*y]
  ],draw(g,x,y,i){
   const h=2*x*y;rectangle(g,0,0,3*x,h,i===2?blue:amber);rectangle(g,3*x,0,2*y,h,i===1?blue:green);
   g.point(new V(1.5*x,0),'3u');g.point(new V(3*x+y,0),'2v');g.point(new V(0,h/2),'2uv');
   if(!i)g.edge(new V(0,h),new V(3*x+2*y,h),amber,2);
  }},
 {grade:9,slug:'excluded',title:'Phương trình tích và nghiệm bị loại',given:'Cho hai số dương x, y. Xét đa thức P(t)=(t−x)(t+y).',
  warning:'Ghi điều kiện t khác x trước khi rút gọn phân thức. Điểm trống vẫn bị loại sau khi khử.',axes:[['x',1,5,3],['y',1,5,2]],
  rules:[
   ['Tổng nghiệm của P(t)=0','(t-x)(t+y)=0\\Rightarrow t_1+t_2=x-y','Tích bằng 0 khi một thừa số bằng 0.','Hai nghiệm khác dấu là x và −y. Cộng chúng lại.',(x,y)=>x-y],
   ['Nghiệm của P(t)/(t−x)=0','\\frac{P(t)}{t-x}=0\\iff t=-y','Điều kiện là t khác x. Trên miền này vế trái bằng t+y.','Nghiệm −y âm nên thỏa điều kiện.',(_,y)=>-y],
   ['Tung độ điểm trống sau rút gọn','h=x+y','Đồ thị của thương trùng đường thẳng z=t+y ngoại trừ t=x.','Thế t=x vào đường thẳng kéo dài để tìm tung độ điểm bị bỏ.',(x,y)=>x+y]
  ],draw(g,x,y,i){
   const a=-y-1,b=x+1;g.edge(new V(a,0),new V(b,0));g.edge(new V(0,-2),new V(0,4));
   g.point(new V(-y,0),'−y',green);
   if(!i){range(g,a,b,t=>(t-x)*(t+y)/(x+y));g.point(new V(x,0),'x',amber);}
   else{
    const p=new V(x,x+y);g.edge(new V(a,-1),new V(x-.14,x+y-.14),green);g.edge(new V(x+.14,x+y+.14),new V(b,b+y),green);
    g.circle(p,.19,pink);g.point(new V(x,0),'x',blue);
    if(i===2){g.edge(new V(0,x+y),new V(x-.2,x+y),amber);g.point(new V(0,x+y),'h',amber);}
   }
  }},
 {grade:10,slug:'vertex',title:'Trục đối xứng và đỉnh của tam thức',given:'Cho f(t)=t²−2xt+y. Biến độc lập trên đồ thị là t.',
  warning:'Giá trị nhỏ nhất là tung độ đỉnh. Hoành độ cho biết điểm đạt giá trị đó.',axes:[['x',-4,4,2],['y',-3,6,3]],
  rules:[
   ['Hoành độ đỉnh','t_0=-b/(2a)=x','Viết f(t)=(t−x)²+y−x².','Bình phương bằng 0 duy nhất tại t=x.',x=>x],
   ['Giá trị nhỏ nhất','\\min f=y-x^2','Ta có f(t)−(y−x²)=(t−x)² không âm.','Tại t=x xảy ra dấu bằng.',(x,y)=>y-x*x],
   ['Điểm đối xứng của t=1 qua trục','t^{\\prime}=2x-1','Hai hoành độ đối xứng có trung bình cộng bằng x.','Giải (1+t′)/2=x và kiểm tra f(1)=f(t′).',x=>2*x-1]
  ],draw(g,x,y,i){
   const m=y-x*x,r=i===2?Math.max(2,Math.abs(1-x)+.3):2.5;
   range(g,x-r,x+r,t=>(t-x)**2+m);
   g.edge(new V(x,m-1),new V(x,m+r*r),i?green:amber);g.point(new V(x,m),'I',amber);
   if(i===1)g.edge(new V(x-r,m),new V(x+r,m),amber);
   if(i===2){const p=new V(1,1-2*x+y),q=new V(2*x-1,p.y);g.edge(p,q,pink);g.point(p,x===1?'P=Q':'P');if(x!==1)g.point(q,'Q',green);}
  }}
];

const positive=(n:number)=>((n%360)+360)%360;
export const upperReview:Unit[]=[
 {grade:11,slug:'chasles',title:'Hệ thức Chasles cho góc lượng giác',geometry:true,
  given:'Từ OA quay x độ tới OB, sau đó quay y độ tới OC. Chiều dương ngược kim đồng hồ.',
  warning:'Hai số đo cùng tia đầu và tia cuối có thể chênh nhau nhiều vòng. Các cung được tách theo bán kính để nhìn rõ thứ tự.',
  axes:[['Góc x (°)',-270,270,240,15],['Góc y (°)',-270,270,150,15]],
  rules:[
   ['Tổng góc quay có hướng','(OA,OC)\\equiv x+y\\pmod{360^\\circ}','Ghi số đo liên tục trên đường tròn, không đặt lại về 0 sau vòng đầu. Phép quay thứ hai cộng thêm y vào số đo x.','Tổng hành trình có dấu là x+y. Mọi cách quay có cùng tia cuối chỉ khác một số nguyên lần 360°.',(x,y)=>x+y],
   ['Đại diện trong [0°,360°)','r=x+y-360\\lfloor(x+y)/360\\rfloor','Đặt k là phần nguyên dưới của (x+y)/360. Khi đó 360k ≤ x+y < 360(k+1).','Trừ 360k cho cả ba vế cho đại diện duy nhất trong khoảng yêu cầu.',(x,y)=>positive(x+y)],
   ['Góc nhỏ giữa OA và OC','m=\\min(r,360-r)','Gọi r là đại diện không âm nhỏ nhất của tổng x+y theo môđun 360°. Hai cung bù thành một vòng.','So sánh độ dài hai cung và chọn số đo không quá 180°.',(x,y)=>Math.min(positive(x+y),positive(-x-y))]
  ],draw(g,x,y,i){
   const r=positive(x+y),arc=(a:number,b:number,h:number,c:number)=>g.path(seq(121,j=>polar(h,(a+j*b/120)*rad)),c);
   g.circle(O,1);g.point(O,'O');
   const labels=new Map<number,string>();
   for(const [a,n] of [[0,'A'],[x,'B'],[x+y,'C']] as const){
    const k=positive(a);labels.set(k,labels.has(k)?labels.get(k)+'='+n:n);g.edge(O,polar(1,a*rad));
   }
   labels.forEach((n,k)=>g.point(polar(1,k*rad),n));
   if(!i){arc(0,x,.55,green);arc(x,y,.78,pink);}
   else arc(0,i===2&&r>180?r-360:r,.8,amber);
  }},
 {grade:12,slug:'bary',title:'Trung điểm và trọng tâm trong Oxyz',geometry:true,
  given:'Cho A=(x,0,0), B=(0,y,0), C=(0,0,6). M là trung điểm AB và G là trọng tâm ABC.',
  warning:'Trọng tâm tam giác chia tổng tọa độ cho 3. Đừng dùng công thức trung điểm cho ba đỉnh.',
  axes:[['Hoành độ x',1,8,6],['Tung độ y',1,8,4]],
  rules:[
   ['Khoảng cách OM','M=(x/2,y/2,0),\\quad OM=\\sqrt{x^2+y^2}/2','Vì MA và MB là hai vectơ đối nhau nên 2OM=OA+OB theo phép cộng vectơ. Suy ra tọa độ M là trung bình từng cặp tọa độ.','Lấy căn tổng bình phương ba tọa độ M.',(x,y)=>Math.hypot(x,y)/2],
   ['Khoảng cách OG','G=(x/3,y/3,2),\\quad OG=\\sqrt{x^2+y^2+36}/3','Trên trung tuyến CM có CG bằng hai phần ba CM. Do đó G=(C+2M)/3=(A+B+C)/3.','Cộng bình phương ba tọa độ G rồi lấy căn.',(x,y)=>Math.hypot(x,y,6)/3],
   ['Độ dài trung tuyến CM','CM=\\sqrt{(x^2+y^2)/4+36}','M thuộc mặt phẳng Oxy, còn OC vuông góc mặt phẳng này.','Tam giác COM vuông tại O. Dùng CM²=OM²+OC².',(x,y)=>Math.hypot(x/2,y/2,6)]
  ],draw(g,x,y,i){
   const A=new V(x,0,0),B=new V(0,y,0),C=new V(0,0,6),M=mix(A,B),G=mix(M,C,1/3);
   g.polygon([A,B,C],'ABC');for(const p of [A,B,C])g.edge(O,p,green);
   g.point(O,'O');g.point(M,'M');g.point(G,'G');g.edge(C,M,i===2?amber:green,i===2?2:1);
   if(i<2)g.edge(O,i?G:M,amber,2);
  },space:true}
];
export const reviewUnits=[...primaryReview,...secondaryReview,...upperReview];
