import type { Camera, Group, Object3D, Vector3 } from 'three';

type Rect = {x:number, y:number, w:number, h:number};
const overlaps=(a:Rect,b:Rect)=>a.x<b.x+b.w+2 && a.x+a.w+2>b.x && a.y<b.y+b.h+2 && a.y+a.h+2>b.y;
const key='mate.math.labels.v1';

/** Chiếu điểm trong hệ tọa độ mô hình ra màn hình, giữ cỡ chữ khi xoay và thu phóng. */
export class PointLabels {
  private anchors=new Map<string,Vector3>();
  private original:Object3D[]=[];
  private enabled=true;
  private canvas:HTMLCanvasElement|null;
  constructor(view:HTMLCanvasElement, refresh:()=>void){
    this.canvas=view.parentElement?.querySelector<HTMLCanvasElement>('#mm-point-overlay')??null;
    const button=view.parentElement?.querySelector<HTMLButtonElement>('#btn-mm-point-labels');
    if(!button)return;
    try{this.enabled=localStorage.getItem(key)!=='off';}catch{/* phiên riêng tư */}
    const sync=()=>{
      button.setAttribute('aria-pressed',String(this.enabled));
      button.title=this.enabled?'Ẩn tên điểm':'Hiện tên điểm';
      this.original.forEach(o=>o.visible=this.enabled);
    };
    sync();
    button.onclick=()=>{
      this.enabled=!this.enabled;
      try{localStorage.setItem(key,this.enabled?'on':'off');}catch{/* lưu trong phiên */}
      sync();refresh();
    };
  }
  reset(){this.anchors.clear();this.original=[];}
  add(points:Record<string,Vector3>){
    for(const [name,point] of Object.entries(points))this.anchors.set(name,point);
  }
  collect(group:Group){
    if(!this.canvas)return;
    group.traverse(obj=>{
      const {pointName,caption}=obj.userData;
      if(pointName)this.anchors.set(pointName,obj.position);
      if(typeof caption!=='string'||!/^([A-Z][0-9₀-₉'′*x]?|AV)$/.test(caption))return;
      if(this.anchors.has(caption))obj.visible=false;
      else {this.original.push(obj);obj.visible=this.enabled;}
    });
  }
  paint(camera:Camera, group:Group, dark:boolean){
    const canvas=this.canvas;
    if(!canvas)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(window.devicePixelRatio||1,2);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    if(!this.enabled||!this.anchors.size)return;
    const points:{x:number,y:number,name:string}[]=[];
    for(const [name,v] of this.anchors){
      const p=v.clone().applyMatrix4(group.matrixWorld).project(camera);
      if(!(Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&Math.abs(p.z)<=1))continue;
      const x=(1+p.x)*w/2,y=(1-p.y)*h/2;
      const same=points.find(q=>Math.hypot(q.x-x,q.y-y)<3);
      if(same)same.name+=' / '+name;
      else points.push({x,y,name});
    }
    const busy:Rect[]=[{x:w-96,y:0,w:96,h:39},...points.map(p=>({x:p.x-4,y:p.y-4,w:8,h:8}))];
    ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const {x,y,name} of points){
      const width=Math.max(22,Math.ceil(ctx.measureText(name).width)+12);
      let box:Rect|undefined;
      for(const radius of [15,31,48]){
        for(const angle of [-1,-3,1,3,0,4,-2,2]){
          const dx=Math.cos(angle*Math.PI/4),dy=Math.sin(angle*Math.PI/4);
          const candidate={x:x+dx*(radius+width*.35)-width/2,y:y+dy*(radius+5)-10,w:width,h:20};
          if(candidate.x<2||candidate.x+width>w-2||candidate.y<2||candidate.y>h-23||busy.some(b=>overlaps(candidate,b)))continue;
          box=candidate;break;
        }
        if(box)break;
      }
      if(!box)continue;
      busy.push(box);
      const u=box.x+width/2,v=box.y+10;
      ctx.strokeStyle=dark?'#b9d8ff':'#385986';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
      ctx.fillStyle=dark?'#d9edff':'#19488f';
      ctx.beginPath();ctx.arc(x,y,2.4,0,2*Math.PI);ctx.fill();
      ctx.fillStyle=dark?'rgba(16,34,60,.95)':'rgba(255,255,255,.96)';
      ctx.beginPath();ctx.roundRect(box.x,box.y,width,20,7);ctx.fill();
      ctx.strokeStyle=dark?'#587aa8':'#a6bad7';ctx.stroke();
      ctx.fillStyle=dark?'#f4f8ff':'#122f58';ctx.fillText(name,u,v);
    }
  }
}
