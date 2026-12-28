import {V,O,polar,rad,blue,pink,green,amber,seq,mix} from '../diagram';
import {fixed} from '../sceneKit';
import {sector} from './figures';
import type {Unit} from './reasoningUnit';

export const planeUnits:Unit[]=[
{
 grade:3,slug:'squareTurn',geometry:true,title:'Góc vuông và phép quay một phần tư vòng',
 axes:[['Số lần quay x',1,12,5],fixed],
 given:'Tia OA ban đầu hướng sang phải. Mỗi bước quay ngược chiều kim đồng hồ một góc vuông.',
 warning:'Bốn góc vuông tạo thành một vòng. Quay xong một vòng thì hướng không đổi.',
 rules:[
  ['Số vòng trọn vẹn','x=4q+r,\\quad 0\\le r<4','Gộp bốn bước liên tiếp thành một vòng.',
   'Chia x cho 4. Thương nguyên q đếm số nhóm đủ bốn bước.',x=>Math.floor(x/4),x=>'Thương nguyên của '+x+' : 4'],
  ['Số góc vuông lẻ sau các vòng trọn','r=x-4q','Mỗi vòng trọn đã dùng bốn góc vuông.',
   'Bỏ đi 4q bước. Nếu còn từ bốn bước trở lên thì vẫn ghép được thêm một vòng, trái với cách chọn q.',x=>x%4,x=>x+' − '+4*Math.floor(x/4)],
  ['Số bước tối thiểu để trở về hướng ban đầu','r=0\\Rightarrow k=0,\\quad r>0\\Rightarrow k=4-r',
   'Bỏ các vòng trọn, tia còn lệch r góc vuông. Nếu r bằng 0, tia đã ở hướng ban đầu.',
   'Nếu còn lệch, chỉ được quay tiếp cùng chiều nên phải bù đủ bốn góc vuông.',x=>(4-x%4)%4,x=>x%4?'4 − '+x%4:'Đã về hướng ban đầu'],
  ['Số lần tia nằm ngang sau các bước','x=2h+s,\\quad 0\\le s<2',
   'Sau bước thứ nhất tia đứng, sau bước thứ hai tia ngang. Quy luật lặp lại sau từng cặp bước.',
   'Mỗi cặp có một lần nằm ngang. Bước lẻ cuối cùng chỉ tạo hướng đứng.',x=>Math.floor(x/2),x=>'Số cặp trong '+x+' bước']
 ],
 draw(g,x,_y,i){
  for(let j=0;j<4;j++){
   const e=polar(3,j*Math.PI/2);
   g.edge(O,e,blue);g.point(e,['Phải','Trên','Trái','Dưới'][j],blue);
  }
  g.path([new V(.55,0),new V(.55,.55),new V(0,.55)],amber);
  for(let j=0;j<x;j++){
   const c=i===0?j<4*Math.floor(x/4):i===1?j>=x-x%4:i===3?j%2===1:false;
   const r=1.1+j*.12;
   g.path(seq(25,k=>polar(r,(j+k/24)*Math.PI/2)),c?amber:green);
  }
  if(i===2&&x%4)sector(g,(4-x%4)*90,x*90,2.7,pink);
  g.edge(O,polar(2.9,x*Math.PI/2),amber,2);g.point(O,'O');
 }
},
{
 grade:3,slug:'radius',geometry:true,title:'Đường tròn, bán kính và đường kính',topic:'circle',
 axes:[['Bán kính x (cm)',2,9,5],fixed],
 given:'Đường tròn tâm O có bán kính x. A và B là hai đầu đường kính. M là trung điểm OA.',
 warning:'Chỉ đoạn nối hai điểm của đường tròn đi qua tâm mới là đường kính.',
 rules:[
  ['Đường kính AB (cm)','AB=OA+OB=2x','Hai đoạn OA và OB đều là bán kính nên dài bằng nhau.',
   'O nằm giữa A và B, do đó chiều dài AB là tổng hai bán kính.',x=>x+x,x=>x+' + '+x],
  ['Độ dài OM (mm)','OM=5x','Chiều dài OA là 10x milimét vì mỗi xăng-ti-mét gồm 10 milimét.',
   'M chia OA thành hai đoạn bằng nhau nên OM bằng một nửa 10x.',x=>5*x,x=>10*x+' : 2'],
  ['Độ dài MB (mm)','MB=15x','Thứ tự các điểm là A, M, O, B. Từ M đến B phải qua O.',
   'Cộng OM là 5x milimét với OB là 10x milimét.',x=>15*x,x=>5*x+' + '+10*x],
  ['Đường kính mới khi tăng bán kính 1 cm','D=2(x+1)','Tăng mỗi bán kính thêm 1 cm, tâm giữ nguyên.',
   'Hai đầu đường kính cùng lùi ra xa tâm nên đường kính dài thêm 2 cm.',x=>2*(x+1),x=>'2 × '+(x+1)]
 ],
 draw(g,x,_y,i){
  const a=new V(-x,0),b=new V(x,0),m=mix(a,O);
  g.circle(O,x);g.edge(a,b);g.edge(O,new V(0,x),green);
  if(i===3){g.circle(O,x+1,green);g.edge(new V(-x-1,0),new V(x+1,0),amber,2);}
  else g.edge(i?m:a,i===1?O:b,amber,2.2);
  for(const [p,label] of [[a,'A'],[m,'M'],[O,'O'],[b,'B']] as const)g.point(p,label);
  g.point(new V(0,x),x+' cm',green);
 }
},
{
 grade:4,slug:'adjacent',geometry:true,title:'Góc nhọn, vuông, tù và bẹt',
 axes:[['Góc AOM (độ)',10,80,35,5],fixed],
 given:'A, O, B thẳng hàng theo thứ tự đó, OC vuông góc AB. OM nằm trong góc AOC, góc AOM bằng x độ.',
 warning:'Chỉ cộng trực tiếp hai góc kề nhau khi tia chung nằm trong góc cần tìm.',
 rules:[
  ['Số đo góc MOC','\\angle MOC=90^\\circ-x','Góc AOC là góc vuông và OM chia góc này thành hai phần không chồng nhau.',
   'Trừ góc AOM khỏi 90°. Phần còn lại nhỏ hơn 90° nên là góc nhọn.',x=>90-x,x=>'90° − '+x+'°'],
  ['Số đo góc tù MOB','\\angle MOB=180^\\circ-x','Hai tia OA và OB đối nhau nên góc AOB là góc bẹt.',
   'Trừ x khỏi 180°. Vì 0 < x < 90, góc còn lại lớn hơn 90° và nhỏ hơn 180°.',x=>180-x,x=>'180° − '+x+'°'],
  ['Số đo góc giữa OM và tia đối của OC','\\angle MOD=90^\\circ+x','Gọi OD là tia đối của OC. Góc AOD cũng là góc vuông.',
   'Góc nhỏ MOD ghép từ MOA và AOD. Tổng nhỏ hơn 180° vì x nhỏ hơn 90°.',x=>90+x,x=>x+'° + 90°'],
  ['Hiệu số đo hai góc MOB và AOM','d=180^\\circ-2x','Góc MOB đã nhỏ hơn góc bẹt x độ.',
   'Muốn lấy hiệu với AOM phải trừ tiếp x độ. Do x nhỏ hơn 90 nên hiệu dương.',x=>180-2*x,x=>'180° − '+2*x+'°']
 ],
 draw(g,x,_y,i){
  sector(g,[90-x,180-x,90+x,180-2*x][i],[x,x,-90,x][i],2.5,green);
  for(const [t,n] of [[0,'A'],[x,'M'],[90,'C'],[180,'B'],[-90,'D']] as const){
   const p=polar(3.4,t*rad);g.edge(O,p,n==='M'?amber:blue);g.point(p,n);
  }
  if(i===3)g.edge(O,polar(3.4,(180-x)*rad),pink);
  g.point(O,'O');g.path([new V(.55,0),new V(.55,.55),new V(0,.55)],amber);
 }
},
{
 grade:4,slug:'orthogonal',geometry:true,title:'Hai đường song song và hai đường vuông góc',
 axes:[['Đường ngang x',2,5,3],['Đường dọc y',2,6,4]],
 given:'Trên giấy kẻ ô, có x đường thẳng ngang và y đường thẳng dọc phân biệt. Mỗi đường đi suốt lưới.',
 warning:'Hai đường song song không có giao điểm. Đếm ô cần đếm khoảng giữa các đường.',
 rules:[
  ['Số cặp đường vuông góc','P=x\\times y','Một đường ngang vuông góc với từng đường dọc, cho y cặp.',
   'Lặp cho x đường ngang. Mỗi cặp chỉ có một đường ngang nên không đếm trùng.',(x,y)=>x*y,(x,y)=>x+' × '+y],
  ['Số đường song song với đường ngang đầu tiên','s=x-1','Các đường ngang còn lại cùng hướng và không gặp đường ngang đầu tiên.',
   'Loại chính đường đã chọn và toàn bộ đường dọc. Chỉ còn x − 1 đường.',x=>x-1,x=>x+' − 1'],
  ['Số góc vuông tại các giao điểm','G=4xy','Có xy giao điểm, vì cứ một đường ngang và một đường dọc cho một điểm.',
   'Hai đường vuông góc tạo bốn góc vuông ở mỗi giao điểm, kể cả ở rìa lưới.',(x,y)=>4*x*y,(x,y)=>'4 × '+x*y],
  ['Số ô nhỏ giữa các đường','N=(x-1)(y-1)','Giữa x đường ngang có x − 1 dải, giữa y đường dọc có y − 1 dải.',
   'Mỗi cặp dải khác hướng cắt nhau thành đúng một ô nhỏ.',(x,y)=>(x-1)*(y-1),(x,y)=>(x-1)+' × '+(y-1)]
 ],
 draw(g,x,y,i){
  for(let a=0;a<x;a++)g.edge(new V(-.55,a),new V(y-.45,a),i===1?a?amber:pink:blue,1.25);
  for(let b=0;b<y;b++)g.edge(new V(b,-.55),new V(b,x-.45),green);
  for(let a=0;a<x;a++)for(let b=0;b<y;b++){
   if(i===0)g.point(new V(b,a));
   if(i===2)for(const u of [-.2,.2])for(const v of [-.2,.2])
    g.path([new V(b+u,a),new V(b+u,a+v),new V(b,a+v)],amber);
   if(i===3&&a<x-1&&b<y-1)g.point(new V(b+.5,a+.5),'',amber,1.5);
  }
 }
},
{
 grade:7,slug:'equidistant',geometry:true,topic:'triangle',title:'Đường trung trực và quỹ tích điểm cách đều',
 axes:[['Nửa đáy x',2,7,4],['Khoảng cách đến đáy y',2,7,3]],
 given:'M là trung điểm AB, MA = x. P và Q thuộc đường vuông góc AB tại M, nằm khác phía và PM = QM = y.',
 warning:'Chỉ biết một đường qua trung điểm chưa đủ kết luận đó là đường trung trực.',
 rules:[
  ['Hiệu khoảng cách PA và PB','PA-PB=0','Xét hai tam giác PMA và PMB. MA = MB, PM chung, hai góc tại M đều vuông.',
   'Theo cạnh – góc – cạnh, hai tam giác bằng nhau. Suy ra PA = PB. Chiều đảo cũng đúng vì nếu PA = PB thì hai tam giác bằng nhau theo ba cạnh, hai góc kề bù tại M bằng nhau nên đều vuông.',()=>0,()=>'PA − PB'],
  ['Độ dài PA','PA=PB=\\sqrt{x^2+y^2}','Vì PM vuông góc với AM, bình phương cạnh huyền bằng tổng hai bình phương cạnh góc vuông.',
   'Thay AM = x và PM = y. Độ dài dương nên lấy căn bậc hai không âm. Đây là phần mở rộng dùng định lý Pythagore.',Math.hypot,(x,y)=>'√('+x*x+' + '+y*y+')'],
  ['Diện tích tứ giác APBQ','S=2xy','Đường chéo AB chia APBQ thành hai tam giác chung đáy AB dài 2x.',
   'Mỗi tam giác có chiều cao y nên diện tích là xy. Hai miền ở khác phía AB, cộng lại được 2xy.',(x,y)=>2*x*y,(x,y)=>2*x+' × '+y],
  ['Chu vi APBQ','P_{APBQ}=4\\sqrt{x^2+y^2}','Các tam giác vuông quanh M có hai cạnh góc vuông tương ứng bằng x và y.',
   'Bốn cạnh huyền bằng nhau, mỗi cạnh dài căn của x² + y² theo Pythagore. Cộng bốn cạnh.',(x,y)=>4*Math.hypot(x,y),(x,y)=>'4 × √'+(x*x+y*y)]
 ],
 draw(g,x,y,i){
  const a=new V(-x,0),b=new V(x,0),p=new V(0,y),q=new V(0,-y);
  g.edge(a,b);g.edge(p,q,green);g.point(O,'M');
  if(i>=2)g.polygon([a,p,b,q],'APBQ',i===3?amber:green);
  else{
   g.face([a,p,O],amber);if(!i)g.face([b,p,O],green);
   g.edge(a,p,amber,2);g.edge(b,p,i?blue:amber,2);g.point(a,'A');g.point(b,'B');g.point(p,'P');g.point(q,'Q');
  }
  g.path([new V(.5,0),new V(.5,.5),new V(0,.5)],pink);
  for(const s of [-1,1])g.edge(new V(s*x/2,-.2),new V(s*x/2,.2),amber);
 }
}];
