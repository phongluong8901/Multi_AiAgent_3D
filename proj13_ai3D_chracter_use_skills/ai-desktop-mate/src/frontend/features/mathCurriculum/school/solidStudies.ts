import {V,O,mix,seq,amber,green,blue,pink,tau,type Point,type Diagram} from '../diagram';
import type {Axis} from '../sceneKit';
import {study,type Study,type Rule} from './study';

// Giữ dạng căn chính xác cho hai bán kính của đa giác cạnh x.
const bases=[
 {n:3,name:'tam giác đều',r:'sqrt(3)*x/6',R:'sqrt(3)*x/3',area:'sqrt(3)*x^2/4'},
 {n:4,name:'hình vuông',r:'x/2',R:'x/sqrt(2)',area:'x^2'},
 {n:6,name:'lục giác đều',r:'sqrt(3)*x/2',R:'x',area:'3*sqrt(3)*x^2/2'},
 {n:8,name:'bát giác đều',r:'(1+sqrt(2))*x/2',R:'x/sqrt(2-sqrt(2))',area:'2*(1+sqrt(2))*x^2'}
];
const axes:[Axis,Axis]=[['Cạnh đáy x',2,6,4],['Chiều cao y',3,9,6]];
function ring(n:number,x:number,h=0){
 const radius=x/(2*Math.sin(Math.PI/n));
 return seq(n,i=>new V(radius*Math.sin(tau*(i-.5)/n),h,radius*Math.cos(tau*(i-.5)/n)));
}
function shell(g:Diagram,a:Point[],b:Point[],focus:string){
 const top=b.length===1;
 for(let j=0;j<a.length;j++){
  const k=(j+1)%a.length,u=top?b[0]:b[j],v=top?u:b[k];
  const c=focus==='skin'||focus==='all'||focus==='one'&&!j?green:blue;
  g.face([a[j],a[k],v,u],c,c===green?.49:.09);
  g.edge(a[j],a[k],focus==='edges'?amber:blue);
  if(!top)g.edge(u,v,focus==='edges'?amber:blue);
  g.edge(a[j],u,['edges','legs'].includes(focus)?amber:c);
 }
 if(['base','all','volume'].includes(focus)){
  g.face(a,amber,.48);if(!top)g.face(b,amber,.48);
 }
 if(focus==='volume')for(let t=1;t<6;t++)g.face(a.map((p,i)=>mix(p,top?b[0]:b[i],t/6)),green,.18);
 g.point(a[0],'A');g.point(a[1],'B');
 g.point(b[0],top?'S':'A′',green);
}
function segment(g:Diagram,p:Point,q:Point,u:string,v:string){
 g.edge(p,q,amber,2.3);if(u)g.point(p,u,green);if(v)g.point(q,v,pink);
}
const pack:Study[]=[];
for(const {n,name,r,R,area} of bases){
 const base='Chia đáy thành '+n+' tam giác có đáy x và chiều cao là bán kính nội tiếp '+r+'. ';
 const cut='Cắt vuông góc với cạnh AB qua tâm O của đáy. M là trung điểm AB. ';
 const face='sqrt(y^2+('+r+')^2)',leg='sqrt(y^2+('+R+')^2)';
 const common={axes,space:true,topic:'space_3d' as const};
 const prism:Rule[]=[
  ['Diện tích toàn phần',n+'*x*y+2*('+area+')',base+'Cộng diện tích hai đáy với '+n+' hình chữ nhật kích thước x và y.'],
  ['Tổng độ dài các cạnh','2*'+n+'*x+'+n+'*y','Hai đáy có tổng cộng '+2*n+' cạnh dài x, còn '+n+' cạnh bên dài y.'],
  ['Thể tích','('+area+')*y',base+'Mọi lát cắt song song với đáy có cùng diện tích. Nhân diện tích đáy với chiều cao.'],
  ['Diện tích xung quanh',n+'*x*y','Trải các mặt bên thành một dải rộng y và dài bằng chu vi '+n+'x.'],
  ['Thể tích nửa dưới','('+area+')*y/2','Cắt ở nửa chiều cao cho hai lăng trụ bằng nhau, mỗi khối có chiều cao y/2.'],
  ['Khoảng cách từ tâm đáy đến đỉnh mặt trên','sqrt(y^2+('+R+')^2)','Trong tam giác vuông OAA′, OA là bán kính ngoại tiếp đáy và AA′ = y. Cộng bình phương hai cạnh góc vuông.'],
  ['Diện tích tiết diện qua trục và một đỉnh',(n===3?'('+R+'+'+r+')':'2*('+R+')')+'*y','Tiết diện là hình chữ nhật cao y. '+(n===3?'Đáy là đường cao tam giác, bằng tổng hai bán kính.':'Đáy nối hai đỉnh đối diện nên bằng hai lần bán kính ngoại tiếp.')],
  ['Bán kính cầu ngoại tiếp','sqrt(('+R+')^2+y^2/4)','Trung điểm trục cách hai đáy cùng một khoảng y/2. Khoảng cách đến mọi đỉnh có hình chiếu ngang bằng bán kính ngoại tiếp đáy.']
 ];
 pack.push({...common,grade:n<=4?7:8,level:'advanced',slug:'prism'+n,title:'Lăng trụ đứng đáy '+name,
  given:'Lăng trụ đứng có hai đáy là '+name+' cạnh x. Cạnh bên dài y.',warning:'Phân biệt tâm đáy với trung điểm trục của lăng trụ.',
  rules:prism,draw(g,x,y,i){
   const a=ring(n,x),b=ring(n,x,y),h=new V(0,y,0),c=mix(O,h);
   shell(g,a,b,['all','edges','volume','skin','','','',''][i]);
   if(i===4)shell(g,a,ring(n,x,y/2),'volume');
   if(i===5){segment(g,O,b[0],'O','');g.edge(O,a[0],green);}
   if(i===6){
    const p=n===3?mix(a[1],a[2]):a[n/2],q=p.clone().add(h);
    g.polygon([a[0],p,q,b[0]],'',amber);g.point(p,'D');g.point(q,'D′');
   }
   if(i===7){g.ball(c,c.distanceTo(a[0]));segment(g,c,a[0],'I','');}
   if(i<4)segment(g,O,h,'O','O′');
  }
 });
 pack.push({...common,grade:n<=4?8:9,level:'advanced',slug:'pyramid'+n,title:'Chóp đều đáy '+name,
  given:'Đáy là '+name+' cạnh x, đỉnh S nằm ngay trên tâm O, SO = y.',warning:'Trung đoạn đi tới trung điểm một cạnh đáy, cạnh bên đi tới đỉnh đáy.',
  rules:[
   ['Trung đoạn SM',face,cut+'Tam giác SOM vuông tại O, với OM là bán kính nội tiếp đáy.'],
   ['Cạnh bên SA',leg,'Nối O với A. Tam giác SOA vuông tại O và OA là bán kính ngoại tiếp của '+name+'.'],
   ['Diện tích một mặt bên','x*'+face+'/2',cut+'SM là đường cao của tam giác SAB. Nhân SM với AB rồi chia đôi.'],
   ['Diện tích xung quanh',n+'*x*'+face+'/2','Các mặt bên là '+n+' tam giác bằng nhau, mỗi tam giác có đáy x và đường cao SM.'],
   ['Diện tích toàn phần','('+area+')+'+n+'*x*'+face+'/2',base+'Diện tích toàn phần còn gồm '+n+' mặt bên, mỗi mặt có đường cao SM.'],
   ['Tổng độ dài các cạnh',n+'*(x+'+leg+')','Mỗi đỉnh của đáy '+name+' ứng với một cạnh bên và một cạnh đáy theo chiều đi quanh đáy.'],
   ['Thể tích','('+area+')*y/3',base+'Khối chóp có thể tích bằng một phần ba lăng trụ cùng đáy, cùng chiều cao.'],
   ['Diện tích lát cắt ở nửa chiều cao','('+area+')/4','Phép vị tự tâm S tỉ số 1/2 biến đáy thành lát cắt. Diện tích nhân với bình phương tỉ số.'],
   ['Thể tích chóp nhỏ ở nửa chiều cao','('+area+')*y/24','Lát cắt song song đáy ở nửa chiều cao giảm diện tích bốn lần và chiều cao hai lần. Dùng công thức thể tích chóp nhỏ.']
  ],
  draw(g,x,y,i){
   const a=ring(n,x),s=new V(0,y,0),m=mix(a[0],a[1]);
   shell(g,a,[s],['','','one','skin','all','edges','volume','',''][i]);
   g.edge(O,s,green);g.point(O,'O',green);
   if(i<5){
    const p=i===1?a[0]:m;
    g.face([O,p,s],pink);g.edge(O,p,pink);segment(g,s,p,'',i===1?'':'M');
   }
   if(i>=7){
    const b=ring(n,x/2,y/2);g.polygon(b,'',amber);
    if(i===8)shell(g,b,[s],'volume');
   }
  }
 });
 const half='sqrt(y^2+('+r+')^2/4)',edge='sqrt(y^2+('+R+')^2/4)';
 pack.push({...common,grade:11,level:'advanced',slug:'frustum'+n,title:'Chóp cụt đều đáy '+name,
  given:'Hai đáy là '+name+' đồng dạng, cạnh x và x/2. Khoảng cách giữa hai đáy là y.',warning:'Chiều cao chóp lớn là 2y. Cạnh bên và đường cao mặt bên có hình chiếu khác nhau.',
  rules:[
   ['Thể tích chóp cụt','7*('+area+')*y/12','Kéo dài cạnh bên tới S. Tỉ số đồng dạng 1/2 cho hai chóp cao 2y và y. Lấy thể tích chóp lớn trừ 1/8 của nó.'],
   ['Chiều cao mặt bên',half,cut+'Hình chiếu ngang giữa hai trung điểm dài bằng hiệu hai bán kính nội tiếp, tức nửa bán kính lớn. Dùng Pythagore.'],
   ['Độ dài cạnh bên',edge,'Hình chiếu cạnh bên dài bằng nửa bán kính ngoại tiếp đáy '+name+'. Ghép với chiều cao y thành hai cạnh góc vuông.'],
   ['Diện tích xung quanh','3*'+n+'*x*'+half+'/4','Có '+n+' hình thang cân. Trung bình hai đáy hình thang là 3x/4, nhân với đường cao mặt bên.'],
   ['Diện tích toàn phần','5*('+area+')/4+3*'+n+'*x*'+half+'/4',base+'Đáy nhỏ bằng 1/4 đáy lớn. Cộng hai đáy với diện tích các hình thang bên.'],
   ['Tổng cạnh','3*'+n+'*x/2+'+n+'*'+edge,'Cộng hai chu vi '+n+'x và '+n+'x/2 với độ dài của '+n+' cạnh bên.'],
   ['Diện tích thiết diện giữa hai đáy','9*('+area+')/16','Cạnh giữa bằng trung bình hai cạnh tương ứng, tức 3x/4. Diện tích nhân 9/16.']
  ],
  draw(g,x,y,i){
   const a=ring(n,x),b=ring(n,x/2,y);shell(g,a,b,['volume','','','skin','all','edges',''][i]);
   if(i===1||i===2){
    const p=i===1?mix(a[0],a[1]):a[0],q=i===1?mix(b[0],b[1]):b[0],h=q.clone();h.y=0;
    g.face([p,h,q],pink,.45);g.edge(h,q,green);g.edge(p,h,green);g.point(h,'H',green);
    segment(g,p,q,i===1?'M':'',i===1?'M′':'');
   }else if(i===6)g.polygon(ring(n,.75*x,y/2),'',amber);
   else segment(g,O,new V(0,y,0),'O','O′');
  }
 });
}
export const solidStudies=pack.map(study);
