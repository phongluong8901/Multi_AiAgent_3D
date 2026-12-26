import * as T from 'three';
export const V=T.Vector3;
export type Point=T.Vector3;
export const O=new V(),rad=Math.PI/180,tau=2*Math.PI;
export const blue=0x428cff,green=0x16c6aa,amber=0xffa63d,pink=0xef6087,purple=0xa184ff;
export const valueText=(v:number)=>Math.abs(v)<1e-12?'0':String(Number(v.toPrecision(6)));
export const polar=(r:number,t:number)=>new V(r*Math.cos(t),r*Math.sin(t));
export const mix=(p:Point,q:Point,u=.5)=>p.clone().lerp(q,u);
export function seq(n:number,fn:(i:number)=>Point){return Array.from({length:n},(_,i)=>fn(i));}

// Vẽ theo đơn vị toán học, sau đó căn toàn cảnh một lần. Giữ tọa độ nhãn đồng bộ khi co giãn.
export class Diagram {
  private readonly bounds=new T.Box3();
  private readonly sphere=new T.SphereGeometry(1,16,12);
  private readonly rod=new T.CylinderGeometry(1,1,1,10);
  private readonly materials=new Map<number,T.MeshStandardMaterial>();
  private readonly nodes:T.Mesh[]=[];
  private readonly rods:T.Mesh[]=[];
  constructor(public group:T.Group){}
  private material(color:number){
    let m=this.materials.get(color);
    if(!m){m=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.32,roughness:.34});this.materials.set(color,m);}
    return m;
  }
  point(at:Point,name='',color=amber,size=1){
    this.bounds.expandByPoint(at);
    const mesh=new T.Mesh(this.sphere,this.material(color));
    mesh.position.copy(at);mesh.scale.setScalar(size);mesh.userData.pointName=name;
    this.group.add(mesh);this.nodes.push(mesh);
  }
  edge(a:Point,b:Point,color=blue,width=1){
    this.bounds.expandByPoint(a).expandByPoint(b);
    const v=b.clone().sub(a),length=v.length();
    if(length<1e-10)return;
    const mesh=new T.Mesh(this.rod,this.material(color));
    mesh.position.copy(mix(a,b));mesh.scale.set(width,length,width);
    mesh.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
    this.group.add(mesh);this.rods.push(mesh);
  }
  path(ps:Point[],color=blue,opacity=1){
    if(ps.length<2)return;
    for(const pt of ps)this.bounds.expandByPoint(pt);
    const geo=new T.BufferGeometry().setFromPoints(ps);
    this.group.add(new T.Line(geo,new T.LineBasicMaterial({color,transparent:opacity<1,opacity})));
  }
  face(ps:Point[],color=blue,opacity=.24){
    const data:number[]=[];
    for(let i=2;i<ps.length;i++)for(const p of [ps[0],ps[i-1],ps[i]]){
      this.bounds.expandByPoint(p);data.push(p.x,p.y,p.z);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
    this.group.add(new T.Mesh(geo,new T.MeshBasicMaterial({color,opacity,transparent:true,side:T.DoubleSide,depthWrite:false})));
  }
  polygon(ps:Point[],names='',color=blue){
    this.face(ps,color);
    ps.forEach((p,i)=>{
      this.edge(p,ps[(i+1)%ps.length],color);
      if(names[i])this.point(p,names[i],color);
    });
  }
  circle(c:Point,r:number,color=blue,vertical=true,ry=r){
    this.path(seq(121,i=>{
      const t=i*tau/120;
      return c.clone().add(new V(r*Math.cos(t),vertical?ry*Math.sin(t):0,vertical?0:ry*Math.sin(t)));
    }),color);
  }
  ball(c:Point,r:number){
    if(r<=0)return;
    const shell=new T.Mesh(new T.SphereGeometry(r,40,30),new T.MeshBasicMaterial({color:blue,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide}));
    shell.position.copy(c);this.group.add(shell);
    this.circle(c,r);this.circle(c,r,blue,false);
    for(let i=-3;i<=3;i++)this.circle(c.clone().add(new V(0,r*i/4,0)),r*Math.sqrt(1-i*i/16),blue,false);
  }
  fit(space:boolean,view?:{center:Point,scale:number}){
    if(this.bounds.isEmpty())return;
    const center=view?.center??this.bounds.getCenter(new V()),span=this.bounds.getSize(new V());
    const k=view?view.scale:space?Math.min(10/Math.max(.001,span.length()),7.8/Math.max(.001,span.y)):Math.min(10/Math.max(.001,span.x),6.8/Math.max(.001,span.y));
    for(const obj of this.group.children){
      obj.position.sub(center).multiplyScalar(k);obj.position.y+=space?1.05:.82;
      obj.scale.multiplyScalar(k);
    }
    for(const m of this.nodes)m.scale.multiplyScalar(.107/k);
    for(const m of this.rods){m.scale.x*=.031/k;m.scale.z*=.031/k;}
    return {center,scale:k};
  }
}
