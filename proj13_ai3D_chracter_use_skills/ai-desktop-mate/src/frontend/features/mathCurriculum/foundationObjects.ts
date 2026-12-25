import * as T from 'three';
import type {ResolvedFormulaSim} from './formulaSimResolver';
import type {SandboxRenderResult} from '../masterMathSandbox';

// Mỗi phép đếm dùng trực tiếp các đỉnh, cạnh và mặt của hình.
const forms:Record<string,[string,string,string?]>={
  'Hình tam giác phẳng':['triangle','Đáy','Chiều cao'],
  'Hình vuông phẳng':['square','Cạnh'],
  'Hình chữ nhật phẳng':['rectangle','Chiều dài','Chiều rộng'],
  'Khối hộp chữ nhật':['box','Chiều dài','Chiều cao'],
  'Khối lập phương':['cube','Cạnh'],
  'Khối trụ tròn':['cylinder','Bán kính','Chiều cao'],
  'Khối cầu':['sphere','Bán kính'],
  'Tháng có 31 ngày':['calendar','Tháng','Năm nhuận (0 hoặc 1)'],
  'Dấu hiệu chia hết 2 và 5':['last','Số cần chia','Chọn 1 là 2, 2 là 5'],
  'Dấu hiệu chia hết 3 và 9':['digits','Số cần chia','Chọn 1 là 3, 2 là 9'],
  'Dấu hiệu chia hết cho 4 và 8':['tail','Số cần chia','Chọn 1 là 4, 2 là 8'],
  'Dấu hiệu chia hết cho 11':['alternate','Số cần chia'],
};
export function objectSpec(name:string):ResolvedFormulaSim|null {
  const hit=Object.keys(forms).find(k=>name.startsWith(k));
  if(!hit)return null;
  const [variant,a,b]=forms[hit];
  const days=variant==='calendar',division=hit.startsWith('Dấu hiệu');
  const params=[{key:'x',label:a,min:1,max:days?12:division?9999:8,defaultValue:days?2:division?132:4,step:1}];
  if(b)params.push({key:'y',label:b,min:days?0:1,max:days?1:division?2:8,defaultValue:days?0:division?1:5,step:1});
  return {sandboxKind:'function_3d',sandboxVariant:'object:'+variant,params,preset:{},defaultCamera:'3d',
    sandboxHint:days?'Mỗi cột là một tháng. Cột vàng là tháng đã chọn.':division?'Mỗi thanh xanh là một nhóm đủ. Thanh cam là phần dư.':'Xoay hình để quan sát, kéo thanh trượt để so sánh kích thước.'};
}

export function drawObject(g:T.Group,variant:string,p:Record<string,number>):SandboxRenderResult {
  const x=Math.round(p.x),y=Math.round(p.y||0),v=variant.slice(7);
  const blue=0x4287ec,amber=0xf8a930;
  function mesh(geo:T.BufferGeometry,color=blue,edges=false) {
    const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.42,metalness:.08,side:T.DoubleSide}));
    if(edges)obj.add(new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:0xe2f2ff})));
    g.add(obj);return obj;
  }
  if(v==='calendar'){
    const days=[31,28+y,31,30,31,30,31,31,30,31,30,31];
    days.forEach((d,i)=>{
      const h=(d-26)*.78;
      mesh(new T.BoxGeometry(.45,h,.8),i===x-1?amber:blue).position.set((i-5.5)*.58,h/2-1,0);
    });
    return {headline:'Tháng '+x+' có '+days[x-1]+' ngày',detail:'So sánh phần vượt 26 ngày. '+(y?'Năm nhuận':'Năm thường')+' có '+(365+y)+' ngày.'};
  }
  if(['last','digits','tail','alternate'].includes(v)){
    const d=v==='last'?(y===1?2:5):v==='digits'?(y===1?3:9):v==='tail'?(y===1?4:8):11;
    const digits=String(x).split('').reverse().map(Number);
    const check=v==='last'?x%10:v==='tail'?x%(d===4?100:1000):digits.reduce((sum,n,i)=>sum+(v==='alternate'&&i%2?-n:n),0);
    const q=Math.floor(x/d),r=x%d,n=Math.min(q,9);
    for(let i=0;i<n;i++)mesh(new T.BoxGeometry(.5,3,1)).position.set((i-n/2)*.7,.5,0);
    if(r)mesh(new T.BoxGeometry(.5,3*r/d,1),amber).position.set(n*.35,1.5*r/d-1,0);
    return {headline:x+' = '+q+' × '+d+' + '+r,detail:'Số kiểm tra '+check+(r?' không':'')+' chia hết cho '+d+'. '+(q>9?'Chỉ hiển thị 9 nhóm cuối và phần dư.':'')};
  }
  function label(name:string,x:number,y:number,z:number){
    const anchor=new T.Object3D();
    anchor.position.set(x,y,z);anchor.userData.pointName=name;g.add(anchor);
  }
  const w=x*.56,h=y*.56;
  let detail='6 mặt chữ nhật, 12 cạnh, 8 đỉnh.';
  if(v==='sphere'){
    mesh(new T.SphereGeometry(w*.6,40,26));
    label('O',0,0,0);label('A',w*.6,0,0);
    detail='Mọi điểm trên mặt cách tâm một bán kính. Không có cạnh hay đỉnh.';
  }else if(v==='cylinder'){
    mesh(new T.CylinderGeometry(w*.55,w*.55,h,48),blue,true);
    label('O',0,-h/2,0);label('O′',0,h/2,0);
    detail='Hai đáy hình tròn song song và một mặt xung quanh cong.';
  }else if(v==='triangle'){
    const path=new T.Shape();
    path.moveTo(-w/2,-h/2);path.lineTo(w/2,-h/2);path.lineTo(-w*.15,h/2);path.closePath();
    mesh(new T.ShapeGeometry(path),blue,true);
    path.getPoints().slice(0,3).forEach((pt,i)=>{
      mesh(new T.SphereGeometry(.105),amber).position.set(pt.x,pt.y,0);
      label('ABC'[i],pt.x,pt.y,0);
    });
    detail='3 đỉnh, 3 cạnh. Diện tích = '+x*y/2+'.';
  }else{
    const square=v==='square'||v==='cube';
    const flat=v==='rectangle'||v==='square';
    const height=square?w:h,depth=flat?.015:square?w:1.68;
    mesh(new T.BoxGeometry(w,height,depth),blue,true);
    for(let i=0;i<(flat?4:8);i++){
      const px=[1,2].includes(i%4)?w/2:-w/2;
      const py=flat?(i<2?-height/2:height/2):(i<4?-height/2:height/2);
      label('ABCD'[i%4]+(i<4?'':'′'),px,py,flat||i%4<2?depth/2:-depth/2);
    }
    if(flat)detail='4 góc vuông. Diện tích = '+x*(square?x:y)+'.';
    else if(square)detail='6 mặt vuông, 12 cạnh bằng nhau, 8 đỉnh.';
    else detail+=' Chiều rộng cố định bằng 3.';
  }
  g.children.forEach(o=>o.position.y+=.8);
  const title=Object.keys(forms).find(k=>forms[k][0]===v)!;
  return {headline:title,detail};
}
