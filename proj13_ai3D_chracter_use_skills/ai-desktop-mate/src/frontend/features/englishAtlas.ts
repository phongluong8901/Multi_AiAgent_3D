import {stage as grammarStage} from './englishGrammar/grammarCatalog';
import { PerspectiveCamera, Vector3 } from 'three';
import { ENGLISH_GRAMMAR_LESSONS as lessons, GRAMMAR_CATEGORIES as groups } from './englishGrammar';
import type { Attempt } from './englishReview';

const names=['Lộ trình','Các thì','Đại từ','Danh từ','Tính từ','Động từ','Bị động','Điều kiện','Mệnh đề','Giới từ','Từ & âm','Viết câu'];
const ids=['roadmap','tenses','persons_pronouns','nouns_articles','adj_adv','verbs_modals','passive_reported','conditionals_wishes','clauses_syntax','prepositions_conj','pronunciation_vocab','writing_exam'];
// Đường nối biểu diễn quan hệ kiến thức gợi ý, không khóa quyền học.
const edges=[[0,2],[0,3],[0,10],[3,4],[3,9],[2,5],[5,1],[5,6],[1,6],[1,7],[9,8],[7,8],[8,11],[4,11],[10,11],[6,11]];
const palette=['#71ecff','#8dbeff','#c1a6ff','#7bdeff','#ffb7ec','#a7a0ff','#ffc4ad','#fdbb8c','#8aefd3','#83ceff','#eb9eff','#ffd685'];
const points=[[.10,.50],[.55,.16],[.25,.16],[.28,.56],[.46,.76],[.41,.34],[.69,.41],[.82,.14],[.79,.67],[.51,.54],[.19,.84],[.88,.86]];
type Node={x:number;y:number;r:number;key:number;label:string;hint:string};
type Options={category:string;topic:number;matches:number[];history:Attempt[];pick:(category:string,topic:number)=>void};
export function drawAtlas(canvas:HTMLCanvasElement,hint:HTMLElement,opts:Options){
  const ctx=canvas.getContext('2d')!;
  const camera=new PerspectiveCamera(46,1,.1,300);
  const attempts=new Map<string,boolean>();
  for(const a of opts.history)if(a.skill==='Ngữ pháp'&&!attempts.has(a.target))attempts.set(a.target,a.ok);
  const status=lessons.map(l=>{
    const results=l.quickDrills.map(d=>attempts.get(d.prompt));
    return results.includes(false)?2:results.includes(true)?1:0;
  });
  const cluster=ids.indexOf(opts.category);
  const groupsHere=ids.map(id=>opts.matches.filter(i=>lessons[i].category===id));
  let width=0,height=0,yaw=0,tilt=0,zoom=1;
  let hits:Node[]=[],hot:Node|undefined;
  let drag:{x:number;y:number;a:number;b:number;moved:boolean}|undefined;
  const label=cluster<0?'Chọn một chòm sao để xem các bài học. Kéo để xoay.':'Chọn ngôi sao để mở bài phía dưới. Kéo để xoay.';
  hint.textContent=label;
  const phase=(j:number)=>Math.sin(j*433.18+1.5)*.5+.5;
  const hue=(i:number)=>['#b1ceff','#50f4bd','#ffb961'][status[i]];
  function glow(x:number,y:number,r:number,color:string,alpha:string){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color+alpha);g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function pin(x:number,y:number,r:number,color:string){
    glow(x,y,r*3.5,color,'78');
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
    ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(x-r*.16,y-r*.16,r*.48,0,2*Math.PI);ctx.fill();
  }
  function path(a:Vector3,b:Vector3,color:string){
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.stroke();
  }
  function paint(){
    if(!width||!height)return;
    hits=[];
    const narrow=width<620;
    const coef=Math.tan(23*Math.PI/180)*10;
    camera.aspect=width/height;camera.position.z=10/zoom;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const project=(x:number,y:number,z:number)=>{
      const v=new Vector3((2*x-1)*coef*camera.aspect,(1-2*y)*coef,z);
      v.applyAxisAngle(new Vector3(0,1,0),yaw).applyAxisAngle(new Vector3(1,0,0),tilt).project(camera);
      return new Vector3((1+v.x)*width/2,(1-v.y)*height/2,v.z);
    };
    ctx.fillStyle='#060d22';ctx.fillRect(0,0,width,height);
    glow(width*.25,height*.2,width*.54,'#2356ab','55');
    glow(width*.7,height*.7,width*.47,'#653ad7','45');
    for(let i=0;i<490;i++){
      const x=(phase(i*17+26)*width+yaw*12+width*4)%width,y=phase(i*i+867)*height;
      ctx.fillStyle=i%9?'#b2d6ff4d':'#fff9';ctx.fillRect(x,y,i%9?1:1.6,1.5);
    }
    function labelAt(p:Vector3,key:number,title:string,full:string,color:string,sub:string,maxWidth:number){
      const hover=hot?.key===key,active=cluster>=0&&opts.topic===key;
      if(hover||active){
        ctx.beginPath();ctx.arc(p.x,p.y,13,0,Math.PI*2);ctx.strokeStyle=color;ctx.stroke();
      }
      pin(p.x,p.y,hover||active?7:5,color);
      ctx.font=(narrow?'600 12px':'600 13px')+' "Segoe UI",sans-serif';
      let short=title;
      while(short.length>2&&ctx.measureText(short).width>maxWidth-10)short=short.slice(0,-1);
      if(short!==title)short+='…';
      const w=ctx.measureText(short).width+16,h=sub?38:23;
      ctx.fillStyle='#0d1936ee';ctx.beginPath();ctx.roundRect(p.x-w/2,p.y+13,w,h,7);ctx.fill();
      ctx.textAlign='center';ctx.fillStyle=hover||active?color:'#ebf7ff';ctx.fillText(short,p.x,p.y+29);
      if(sub){ctx.font='11px "Segoe UI",sans-serif';ctx.fillStyle=color;ctx.fillText(sub,p.x,p.y+44);}
      hits.push({x:p.x,y:p.y,r:w/2,key,label:title,hint:full});
    }
    if(cluster<0){
      const pos=points.map(([x,y],j)=>narrow?project(((j%3)+.5)/3,(Math.floor(j/3)+.36)/4,(phase(j)-.5)*.55):
        project(x,y,(phase(j)-.5)*1.05));
      for(const [a,b] of edges)if(groupsHere[a].length&&groupsHere[b].length)path(pos[a],pos[b],'#84bcff4a');
      groupsHere.forEach((items,j)=>{
        if(!items.length)return;
        const p=pos[j],color=palette[j];
        glow(p.x,p.y,narrow?45:72,color,'37');
        for(const [k,i] of items.entries()){
          const a=k*2.4+j,dist=13+Math.sqrt(k)*4;
          const q=new Vector3(p.x+Math.cos(a)*dist,p.y+Math.sin(a)*dist*.76,0);
          path(p,q,color+'55');pin(q.x,q.y,1.9,hue(i));
        }
      });
      groupsHere.forEach((items,j)=>{
        if(!items.length)return;
        const tried=items.filter(i=>status[i]).length,weak=items.filter(i=>status[i]===2).length;
        labelAt(pos[j],j,names[j],groups.find(g=>g.id===ids[j])!.label+' · '+tried+'/'+items.length+' đã luyện · '+weak+' cần ôn',palette[j],tried+'/'+items.length+' bài',narrow?width/3-14:108);
      });
    }else{
      const items=opts.matches;
      const cols=Math.max(1,Math.min(items.length,Math.floor(width/145)));
      const rows=Math.ceil(items.length/cols);
      const pos=items.map((i,j)=>{
        const row=Math.floor(j/cols),col=j%cols;
        const count=Math.min(cols,items.length-row*cols);
        return project(((row%2?count-col-1:col)+.5)/count,(row+.37)/rows,(phase(i)-.5)*.42);
      });
      for(let i=1;i<pos.length;i++)path(pos[i-1],pos[i],'#a8dcff5c');
      items.forEach((key,i)=>{
        const l=lessons[key];
        labelAt(pos[i],key,l.title.replace(/^\d+[.)]\s*/,''),l.title+' · '+grammarStage(l)+' · '+l.quickDrills.length+' câu',hue(key),'',width/cols-20);
      });
    }
    if(!hits.length){ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText('Không có bài phù hợp',width/2,height/2);}
  }
  let frame=0;
  const resize=new ResizeObserver(()=>{
    if(width===canvas.clientWidth)return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
    width=canvas.clientWidth;
    if(!width)return;
    const nextHeight=cluster<0?(width<620?446:410):Math.max(260,Math.ceil(opts.matches.length/Math.max(1,Math.floor(width/145)))*86);
    height=nextHeight;
    const ratio=Math.min(devicePixelRatio,2);
    canvas.style.height=height+'px';canvas.width=width*ratio;canvas.height=height*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);paint();
    });
  });
  resize.observe(canvas);
  function hit(ev:PointerEvent){
    return hits.find(n=>Math.abs(n.x-ev.offsetX)<Math.max(17,n.r)&&ev.offsetY>n.y-15&&ev.offsetY<n.y+(cluster<0?51:36));
  }
  canvas.onpointerdown=ev=>{
    canvas.setPointerCapture(ev.pointerId);
    drag={x:ev.clientX,y:ev.clientY,a:yaw,b:tilt,moved:false};
  };
  canvas.onpointermove=ev=>{
    if(drag){
      const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
      if(Math.hypot(dx,dy)>4)drag.moved=true;
      if(drag.moved){yaw=drag.a+dx*.007;tilt=drag.b+dy*.007;paint();}
    }else{
      const n=hit(ev);
      if(n?.key===hot?.key)return;
      hot=n;hint.textContent=n?.hint||label;canvas.style.cursor=n?'pointer':'grab';paint();
    }
  };
  canvas.onpointerup=ev=>{
    const n=hit(ev),click=drag&&!drag.moved;drag=undefined;
    if(click&&n)opts.pick(cluster<0?ids[n.key]:opts.category,cluster<0?groupsHere[n.key][0]:n.key);
  };
  canvas.onpointercancel=()=>{drag=undefined;};
  canvas.onpointerleave=()=>{hot=undefined;hint.textContent=label;paint();};
  canvas.parentElement!.querySelectorAll<HTMLButtonElement>('[data-camera]').forEach(b=>b.onclick=()=>{
    const step=Number(b.dataset.camera);
    if(!step){zoom=1;yaw=0;tilt=0;}else zoom=Math.min(1.8,Math.max(.6,zoom+step*.15));
    paint();
  });
  return ()=>{cancelAnimationFrame(frame);resize.disconnect();};
}
