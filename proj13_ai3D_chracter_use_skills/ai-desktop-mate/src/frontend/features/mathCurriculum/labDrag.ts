import * as T from 'three';

type PlaneView={center:T.Vector3,scale:number};
type Handle=(index:number,x:number,y:number,done:boolean)=>void;

// Giao tia nhìn với mặt phẳng Oxy. Giữ phép chiếu ổn định suốt một lần kéo,
// kể cả khi Lab vẽ lại toàn bộ đối tượng và thay đổi kích thước hình.
export function bindLabDrag(canvas:HTMLCanvasElement,camera:T.Camera,group:T.Group,send:Handle){
  const controller=new AbortController();
  const options={signal:controller.signal,capture:true};
  const ray=new T.Raycaster(),plane=new T.Plane();
  let drag:{id:number,index:number,view:PlaneView,offset:T.Vector3,last:T.Vector3,changed:boolean}|undefined;
  function project(e:PointerEvent){
    const r=canvas.getBoundingClientRect();
    const cursor=new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
    ray.setFromCamera(cursor,camera);
    plane.set(new T.Vector3(0,0,1),0).applyMatrix4(group.matrixWorld);
    if(Math.abs(ray.ray.direction.dot(plane.normal))<.08)return;
    const hit=ray.ray.intersectPlane(plane,new T.Vector3());
    if(hit)return group.worldToLocal(hit);
  }
  function nearest(e:PointerEvent){
    const r=canvas.getBoundingClientRect();
    let best=17,index=-1;
    const nodes=group.children.filter(o=>o.userData.pointName);
    nodes.forEach((node,i)=>{
      const p=node.getWorldPosition(new T.Vector3()).project(camera);
      const d=Math.hypot(r.left+(p.x+1)*r.width/2-e.clientX,r.top+(1-p.y)*r.height/2-e.clientY);
      if(d<best){best=d;index=i;}
    });
    if(index>=0)return {index,position:nodes[index].position.clone()};
  }
  canvas.addEventListener('pointerdown',e=>{
    const view:PlaneView|undefined=group.userData.labView;
    if(!view||drag||e.button!==0||!e.isPrimary)return;
    const target=nearest(e),at=project(e);
    if(!target||!at)return;
    e.preventDefault();e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    group.userData.lockedView=view;
    drag={id:e.pointerId,index:target.index,view,offset:target.position.sub(at),last:at,changed:false};
    canvas.style.cursor='grabbing';
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(!drag){
      if(group.userData.labView)canvas.style.cursor=nearest(e)?'grab':'';
      return;
    }
    if(e.pointerId!==drag.id)return;
    e.stopImmediatePropagation();
    const p=project(e);
    if(!p||!group.userData.labView)return;
    p.add(drag.offset);p.y-=.82;
    p.divideScalar(drag.view.scale).add(drag.view.center);
    drag.last=p;drag.changed=true;
    send(drag.index,p.x,p.y,false);
  },options);
  function finish(e:PointerEvent){
    if(!drag||e.pointerId!==drag.id)return;
    e.stopImmediatePropagation();
    const {index,changed,last}=drag;
    drag=undefined;delete group.userData.lockedView;
    canvas.style.cursor='';
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(changed&&group.userData.labView)send(index,last.x,last.y,true);
  }
  canvas.addEventListener('pointerup',finish,options);
  canvas.addEventListener('pointercancel',finish,options);
  canvas.addEventListener('lostpointercapture',finish,options);
  return ()=>controller.abort();
}
