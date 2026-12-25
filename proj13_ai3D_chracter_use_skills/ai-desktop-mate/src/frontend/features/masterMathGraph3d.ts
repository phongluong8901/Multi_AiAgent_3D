/** Chòm sao kiến thức. Dùng chung dữ liệu đã lọc với bản đồ hai chiều. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  getLessonFormulaSheet,
  type MathLessonItem,
} from './masterMathCurriculum';
import type { SandboxTheme } from './masterMathSandbox';

export interface GraphCategoryDef {
  id: string;
  label: string;
  colorHex: number;
  cssColor: string;
}

export const GRAPH_CATEGORIES: GraphCategoryDef[] = [
  { id: 'area', label: 'Diện tích', colorHex: 0x2563eb, cssColor: '#2563eb' },
  { id: 'perimeter', label: 'Chu vi', colorHex: 0x0ea5e9, cssColor: '#0ea5e9' },
  { id: 'volume', label: 'Thể tích & 3D', colorHex: 0x059669, cssColor: '#059669' },
  { id: 'identities', label: 'Hằng đẳng thức', colorHex: 0xd97706, cssColor: '#d97706' },
  { id: 'trig', label: 'Lượng giác', colorHex: 0x9333ea, cssColor: '#9333ea' },
  { id: 'calculus', label: 'Đạo hàm & Tích phân', colorHex: 0xe11d48, cssColor: '#e11d48' },
  { id: 'triangle', label: 'Hình Tam giác', colorHex: 0x16a34a, cssColor: '#16a34a' },
  { id: 'circle', label: 'Góc & Đường tròn', colorHex: 0x0284c7, cssColor: '#0284c7' },
  { id: 'equations', label: 'PT & Đại số', colorHex: 0x4f46e5, cssColor: '#4f46e5' },
  { id: 'inequalities', label: 'Bất đẳng thức', colorHex: 0xea580c, cssColor: '#ea580c' },
  { id: 'number_theory', label: 'Số học', colorHex: 0x0d9488, cssColor: '#0d9488' },
  { id: 'combinatorics', label: 'Tổ hợp & Xác suất', colorHex: 0xc026d3, cssColor: '#c026d3' },
  { id: 'stem_ai', label: 'STEM & AI', colorHex: 0x06b6d4, cssColor: '#06b6d4' },
];

export interface GraphSearchMatch {
  lesson: MathLessonItem;
  categoryId: string;
  categoryLabel: string;
  categoryColor: string;
  formulaCount: number;
  matchedFormulaName?: string;
}

export function classifyLessonCategories(lesson: MathLessonItem): { primary: string; all: Set<string> } {
  const sheet = getLessonFormulaSheet(lesson);
  const fullText = `${lesson.id} ${lesson.title} ${lesson.branchSubLabel} ${lesson.formulaTeX} ${sheet
    .map((e) => `${e.name} ${e.tex}`)
    .join(' ')}`.toLowerCase();
  const titleLow = `${lesson.id} ${lesson.title}`.toLowerCase();

  const all = new Set<string>();

  if (
    titleLow.includes('stem-') ||
    titleLow.includes('linear-prog') ||
    titleLow.includes('statistics') ||
    titleLow.includes('hyperbolic-series') ||
    fullText.includes('gradient') ||
    fullText.includes('entropy') ||
    fullText.includes('trị riêng') ||
    fullText.includes('fourier') ||
    fullText.includes('svd')
  ) {
    all.add('stem_ai');
  }
  if (
    fullText.includes('diện tích') ||
    titleLow.includes('area') ||
    titleLow.includes('rect') ||
    titleLow.includes('heron') ||
    titleLow.includes('rhombus') ||
    titleLow.includes('trapezoid') ||
    titleLow.includes('parallelogram') ||
    titleLow.includes('quadrilaterals') ||
    titleLow.includes('hexagon') ||
    titleLow.includes('circle') ||
    titleLow.includes('ellipse') ||
    titleLow.includes('box-3d') ||
    titleLow.includes('cone-cyl') ||
    titleLow.includes('solids-complete') ||
    titleLow.includes('sphere-cavalieri')
  ) {
    all.add('area');
  }
  if (
    fullText.includes('chu vi') ||
    fullText.includes('độ dài cung') ||
    titleLow.includes('rect') ||
    titleLow.includes('polyline') ||
    titleLow.includes('hexagon') ||
    titleLow.includes('parallelogram') ||
    titleLow.includes('rhombus') ||
    titleLow.includes('trapezoid') ||
    titleLow.includes('quadrilaterals') ||
    titleLow.includes('triangle-area') ||
    titleLow.includes('circle-complete') ||
    titleLow.includes('g5-geo-circle') ||
    titleLow.includes('ellipse') ||
    titleLow.includes('area-volume-arc') ||
    titleLow.includes('box-3d') ||
    titleLow.includes('thales')
  ) {
    all.add('perimeter');
  }
  if (
    fullText.includes('thể tích') ||
    fullText.includes('hình chóp') ||
    fullText.includes('hình nón') ||
    fullText.includes('hình trụ') ||
    fullText.includes('hình cầu') ||
    fullText.includes('lăng trụ') ||
    fullText.includes('mặt cầu') ||
    fullText.includes('oxyz') ||
    titleLow.includes('solid') ||
    titleLow.includes('box-3d') ||
    titleLow.includes('pyramid') ||
    titleLow.includes('prism') ||
    titleLow.includes('unit-area-vol') ||
    titleLow.includes('cone-cyl') ||
    titleLow.includes('sphere') ||
    titleLow.includes('simson-ratio') ||
    titleLow.includes('euler-poly') ||
    titleLow.includes('skew-lines') ||
    titleLow.includes('point-plane') ||
    titleLow.includes('revolution') ||
    titleLow.includes('area-volume-arc') ||
    titleLow.includes('space-')
  ) {
    all.add('volume');
  }
  if (
    fullText.includes('hằng đẳng thức') ||
    titleLow.includes('-id') ||
    titleLow.includes('diff-sq') ||
    titleLow.includes('sq-diff') ||
    titleLow.includes('cubes') ||
    titleLow.includes('binomial') ||
    titleLow.includes('factoring')
  ) {
    all.add('identities');
  }
  if (fullText.includes('lượng giác') || titleLow.includes('trig') || fullText.includes('\\sin') || fullText.includes('\\cos')) {
    all.add('trig');
  }
  if (
    fullText.includes('đạo hàm') ||
    fullText.includes('tích phân') ||
    fullText.includes('nguyên hàm') ||
    fullText.includes('vi phân') ||
    fullText.includes('giới hạn') ||
    titleLow.includes('calc') ||
    titleLow.includes('derivative') ||
    titleLow.includes('integral') ||
    titleLow.includes('revolution') ||
    titleLow.includes('diff-eq') ||
    titleLow.includes('squeeze')
  ) {
    all.add('calculus');
  }
  if (
    fullText.includes('tam giác') ||
    titleLow.includes('tri') ||
    titleLow.includes('pythagoras') ||
    titleLow.includes('thales') ||
    titleLow.includes('ceva') ||
    titleLow.includes('menelaus') ||
    titleLow.includes('stewart') ||
    titleLow.includes('euler-line') ||
    titleLow.includes('heron')
  ) {
    all.add('triangle');
  }
  if (
    fullText.includes('đường tròn') ||
    fullText.includes('hình tròn') ||
    fullText.includes('góc nội tiếp') ||
    fullText.includes('phương tích') ||
    fullText.includes('ptolemy') ||
    fullText.includes('elip') ||
    fullText.includes('nghịch đảo') ||
    titleLow.includes('circle') ||
    titleLow.includes('inscribed') ||
    titleLow.includes('tangent-chord') ||
    titleLow.includes('harmonic') ||
    titleLow.includes('simson-miquel') ||
    titleLow.includes('inversion') ||
    titleLow.includes('radical-axis') ||
    titleLow.includes('mixtilinear') ||
    titleLow.includes('symmedian')
  ) {
    all.add('circle');
  }
  if (
    fullText.includes('bất đẳng thức') ||
    fullText.includes('am-gm') ||
    fullText.includes('cauchy-schwarz') ||
    fullText.includes('hölder') ||
    fullText.includes('schur') ||
    fullText.includes('jensen') ||
    titleLow.includes('ineq') ||
    titleLow.includes('engel') ||
    titleLow.includes('abel')
  ) {
    all.add('inequalities');
  }
  if (
    fullText.includes('đồng dư') ||
    fullText.includes('nguyên tố') ||
    fullText.includes('fermat') ||
    fullText.includes('euler') && lesson.branch === 'algebra' ||
    fullText.includes('ưcln') ||
    titleLow.includes('imo-nt') ||
    titleLow.includes('euclid-gcd') ||
    titleLow.includes('crt') ||
    titleLow.includes('wilson') ||
    titleLow.includes('prime') ||
    titleLow.includes('div-rem') ||
    titleLow.includes('powers')
  ) {
    all.add('number_theory');
  }
  if (
    fullText.includes('xác suất') ||
    fullText.includes('tổ hợp') ||
    fullText.includes('catalan') ||
    fullText.includes('dirichlet') ||
    fullText.includes('ramsey') ||
    fullText.includes('bayes') ||
    fullText.includes('tứ phân vị') ||
    fullText.includes('markov') ||
    titleLow.includes('comb') ||
    titleLow.includes('prob') ||
    titleLow.includes('grouped-stats') ||
    titleLow.includes('venn') ||
    titleLow.includes('stars-bars') ||
    titleLow.includes('normal-dist')
  ) {
    all.add('combinatorics');
  }
  if (
    all.size === 0 ||
    fullText.includes('phương trình') ||
    fullText.includes('hàm số') ||
    fullText.includes('ma trận') ||
    titleLow.includes('alg-')
  ) {
    all.add('equations');
  }

  // Pick crisp primary hub by priority
  let primary = 'equations';
  if (titleLow.includes('stem-') || titleLow.includes('linear-prog') || titleLow.includes('hyperbolic-series') || titleLow.includes('statistics')) primary = 'stem_ai';
  else if (titleLow.includes('trig')) primary = 'trig';
  else if (titleLow.includes('calc') || titleLow.includes('integral') || titleLow.includes('derivative') || titleLow.includes('differential') || titleLow.includes('revolution') || titleLow.includes('diff-eq') || titleLow.includes('squeeze')) primary = 'calculus';
  else if (titleLow.includes('solid') || titleLow.includes('box-3d') || titleLow.includes('pyramid') || titleLow.includes('prism') || titleLow.includes('space-') || titleLow.includes('unit-area-vol') || titleLow.includes('cone-cyl') || titleLow.includes('oxyz') || titleLow.includes('sphere') || titleLow.includes('point-plane') || titleLow.includes('skew-lines') || titleLow.includes('simson-ratio') || titleLow.includes('euler-poly')) primary = 'volume';
  else if (titleLow.includes('-id') || titleLow.includes('diff-sq') || titleLow.includes('sq-diff') || titleLow.includes('cubes') || titleLow.includes('factoring')) primary = 'identities';
  else if (titleLow.includes('ineq') || titleLow.includes('amgm') || titleLow.includes('cauchy-schwarz') || titleLow.includes('engel') || titleLow.includes('schur') || titleLow.includes('jensen') || titleLow.includes('holder') || titleLow.includes('abel')) primary = 'inequalities';
  else if (titleLow.includes('imo-nt') || titleLow.includes('nt-') || titleLow.includes('fermat') || titleLow.includes('euclid-gcd') || titleLow.includes('euler-totient') || titleLow.includes('crt') || titleLow.includes('wilson') || titleLow.includes('prime')) primary = 'number_theory';
  else if (titleLow.includes('imo-comb') || titleLow.includes('comb') || titleLow.includes('prob') || titleLow.includes('grouped-stats') || titleLow.includes('bayes') || titleLow.includes('catalan') || titleLow.includes('dirichlet') || titleLow.includes('stars-bars') || titleLow.includes('normal-dist') || titleLow.includes('venn')) primary = 'combinatorics';
  else if (titleLow.includes('rect') || titleLow.includes('polyline') || titleLow.includes('hexagon')) primary = 'perimeter';
  else if (titleLow.includes('area') || titleLow.includes('rhombus') || titleLow.includes('trapezoid') || titleLow.includes('parallelogram')) primary = 'area';
  else if (titleLow.includes('circle') || titleLow.includes('cyclic') || titleLow.includes('inscribed') || titleLow.includes('tangent-chord') || titleLow.includes('power-point') || titleLow.includes('ptolemy') || titleLow.includes('ellipse') || titleLow.includes('conic') || titleLow.includes('inversion') || titleLow.includes('harmonic') || titleLow.includes('radical-axis') || titleLow.includes('simson-miquel') || titleLow.includes('mixtilinear') || titleLow.includes('nine-point') || titleLow.includes('symmedian')) primary = 'circle';
  else if (titleLow.includes('tri') || titleLow.includes('symmetry') || titleLow.includes('vectors-basics') || titleLow.includes('pythagoras') || titleLow.includes('thales') || titleLow.includes('ceva') || titleLow.includes('menelaus') || titleLow.includes('stewart') || titleLow.includes('euler-line') || titleLow.includes('heron') || titleLow.includes('quad')) primary = 'triangle';
  else if (all.has('area')) primary = 'area';
  else if (all.has('perimeter')) primary = 'perimeter';

  all.add(primary);
  return { primary, all };
}

type Pos = { x:number; y:number; depth:number };
type Star = {
  world:THREE.Vector3; screen:Pos; color:string;
  lesson?:MathLessonItem; category:GraphCategoryDef; count:number;
};
type Bounds={x:number;y:number;w:number;h:number};
const tau=2*Math.PI;
const slots=[
  [-12.6,2,1],[-9.2,7.7,-2],[12.4,2.3,0],[-5.5,2.4,2],
  [8.6,7.5,-1],[4.1,-7.8,-2],[-12,-4,-1],[12.6,-4,1],
  [-.6,7,-3],[-4.4,-7.8,1],[5.6,2.2,2],[5.4,-3,-1],[-5.3,-3,1],
];
const tones=['#5498ff','#49dafa','#35e6ba','#ffbf56','#bd8aff','#ff7798','#7ddd80','#55baff','#8b90ff','#ff9167','#64eddc','#f790ef','#5bcdff'];
const origin=new THREE.Vector3();
const makeStar=(world:THREE.Vector3,category:GraphCategoryDef,color:string,count:number,lesson?:MathLessonItem):Star=>
  ({world,screen:{x:0,y:0,depth:0},color,category,count,lesson});

/** Vẽ nền một lần khi kích thước hoặc chủ đề thay đổi. Hạt bụi có vị trí ổn định khi lọc bài. */
function paintSky(ctx:CanvasRenderingContext2D,w:number,h:number,dark:boolean){
  let seed=7301;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  ctx.fillStyle=dark?'#040919':'#0c1735';ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  function cloud(x:number,y:number,size:number,color:string){
    const g=ctx.createRadialGradient(x,y,0,x,y,size);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.fillRect(x-size,y-size,size*2,size*2);
  }
  cloud(w*.22,h*.26,w*.48,'#33267868');cloud(w*.75,h*.62,w*.5,'#044a785f');
  cloud(w*.45,h*.81,w*.33,'#44228342');
  for(let i=0;i<250;i++){
    const t=random(),y=.72-.52*t+.11*Math.sin(t*6.28);
    cloud(w*t,h*(y+(random()-.5)*.35),w*(.025+random()*.11),t<.5?'#4823a00d':'#087fd30c');
  }
  for(let i=0;i<Math.min(5000,w*h/195);i++){
    const x=random()*w,y=random()*h,r=.18+.86*random()**5;
    ctx.fillStyle='rgba(189,217,255,'+(.14+random()*.62)+')';
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
    if(i%93===0){
      cloud(x,y,6,'#6fbfff88');ctx.fillRect(x-3,y,6,.55);ctx.fillRect(x,y-3,.55,6);
    }
  }
  ctx.globalCompositeOperation='source-over';
}

// Dùng camera phối cảnh và OrbitControls cho cả máy không mở được thêm ngữ cảnh WebGL.
// Chấm sáng, nhãn và vùng nhấn dùng chung phép chiếu theo pixel CSS.
export class MasterMathGraph3D {
  private readonly camera=new THREE.PerspectiveCamera(43,1,.1,200);
  private readonly controls:OrbitControls;
  private readonly ctx:CanvasRenderingContext2D;
  private readonly sky=document.createElement('canvas');
  private readonly scratch=new THREE.Vector3();
  private readonly sprites=new Map<string,HTMLCanvasElement>();
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private hubStars:Star[]=[];
  private lessons:Star[]=[];
  private labels:{star:Star;box:Bounds}[]=[];
  private hovered?:Star;
  private start?:{x:number;y:number};
  private focus?:{target:THREE.Vector3;eye:THREE.Vector3};
  private activeCategory='all';
  private selected='';
  private completed=new Set<string>();
  private visible=false;
  private frame=0;
  private last=0;
  private phase=0;
  private dark=true;
  private moving=!this.reduced.matches;
  private names=true;
  private home=true;
  private width=0;
  private height=0;
  private dpr=1;

  constructor(private canvas:HTMLCanvasElement,private callbacks:{
    onSelectLesson?:(lesson:MathLessonItem,openImmediately?:boolean)=>void;
    onSelectCategory?:(catId:string)=>void;
    onHoverChange?:(info:{title:string;subtitle:string;x:number;y:number}|null)=>void;
  }){
    this.ctx=canvas.getContext('2d')!;
    this.controls=new OrbitControls(this.camera,canvas);
    this.controls.minDistance=4;this.controls.maxDistance=130;
    this.controls.enableDamping=true;this.controls.dampingFactor=.14;
    this.controls.addEventListener('start',()=>{this.focus=undefined;this.home=false;this.hover();});
    this.controls.addEventListener('change',()=>this.schedule());
    const button=(name:string)=>canvas.parentElement!.querySelector<HTMLButtonElement>('[data-orbit="'+name+'"]')!;
    button('center').onclick=()=>this.resetCamera();
    for(const key of ['in','out']){
      button(key).onclick=()=>{
        this.home=false;this.focus=undefined;
        this.camera.position.sub(this.controls.target).multiplyScalar(key==='in'?.8:1.25).add(this.controls.target);
        this.controls.update();
      };
    }
    const sync=()=>{
      button('names').setAttribute('aria-pressed',String(this.names));
      button('motion').setAttribute('aria-pressed',String(this.moving));
      button('motion').textContent=this.moving?'Dừng chuyển động':'Bật chuyển động';
      this.schedule();
    };
    button('motion').onclick=()=>{this.moving=!this.moving;sync();};
    button('names').onclick=()=>{this.names=!this.names;sync();};
    sync();
    this.bindPointer();
    new ResizeObserver(()=>{if(this.visible)this.resize();}).observe(canvas.parentElement!);
  }

  public setFilter(category:string,matches:GraphSearchMatch[]){
    this.hover();
    const changed=this.activeCategory!==category;
    this.activeCategory=category;
    this.lessons=[];this.hubStars=[];
    const single=category!=='all';
    GRAPH_CATEGORIES.forEach((cat,index)=>{
      const items=single?category===cat.id?matches:[]:matches.filter(m=>m.categoryId===cat.id);
      if(!items.length)return;
      const center=single?origin.clone():new THREE.Vector3(...slots[index]);
      const color=tones[index]||cat.cssColor;
      this.hubStars.push(makeStar(center,cat,color,items.length));
      items.forEach((match,i)=>{
        const angle=i*2.39996+index*1.74;
        const f=Math.sqrt((i+.65)/items.length);
        const r=single?2.2+7*f:.68+f*Math.min(2.25,.64+Math.sqrt(items.length)*.17);
        const pos=new THREE.Vector3(r*Math.cos(angle)*(single?1.4:1.12),r*Math.sin(angle)*.89,r*Math.sin(angle*1.6)*.53);
        this.lessons.push(makeStar(pos.add(center),cat,color,match.formulaCount,match.lesson));
      });
    });
    this.focus=undefined;
    if(changed||!this.home)this.resetCamera();
    this.schedule();
  }
  public setProgressState(ids:Set<string>,selected?:string){
    this.completed=new Set(ids);this.selected=selected??'';this.schedule();
  }
  public focusLesson(id:string){
    const node=this.lessons.find(n=>n.lesson?.id===id);
    if(!node)return;
    this.selected=id;this.home=false;
    const target=node.world;
    this.focus={target,eye:target.clone().add(new THREE.Vector3(0,1,this.activeCategory==='all'?11:19))};
    this.schedule();
  }
  public resetCamera(){
    this.home=true;this.focus=undefined;
    this.controls.target.set(0,0,0);
    this.camera.position.set(0,0,Math.max(this.height<430?33:30,42/this.camera.aspect));
    this.controls.update();this.schedule();
  }
  public setTheme(theme:SandboxTheme){
    if(this.dark===(theme==='dark'))return;
    this.dark=theme==='dark';this.refreshSky();
  }
  private refreshSky(){
    if(!this.width||!this.height)return;
    this.sky.width=this.canvas.width;this.sky.height=this.canvas.height;
    const ctx=this.sky.getContext('2d')!;
    ctx.scale(this.dpr,this.dpr);paintSky(ctx,this.width,this.height,this.dark);this.schedule();
  }
  public resize(){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if(!w||!h||w===this.width&&h===this.height&&dpr===this.dpr)return;
    this.width=w;this.height=h;this.dpr=dpr;
    this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
    this.refreshSky();if(this.home)this.resetCamera();
  }
  public setVisible(show:boolean){
    this.visible=show;
    if(show){this.resize();this.schedule();}
    else{this.hover();cancelAnimationFrame(this.frame);this.frame=0;}
  }
  private schedule(){
    if(this.visible&&!this.frame)this.frame=requestAnimationFrame(this.tick);
  }
  private tick=(time:number)=>{
    this.frame=0;
    if(!this.visible)return;
    const dt=Math.min(60,time-this.last);
    if(this.moving&&dt<32&&!this.start&&!this.focus&&!this.hovered){this.schedule();return;}
    this.last=time;
    if(this.focus){
      const t=this.reduced.matches?1:1-Math.exp(-dt/120);
      this.controls.target.lerp(this.focus.target,t);this.camera.position.lerp(this.focus.eye,t);
      if(this.camera.position.distanceTo(this.focus.eye)<.012)this.focus=undefined;
    }
    if(this.moving&&!this.hovered&&!this.start){
      this.phase+=dt/1000;
      if(this.home){
        const radius=this.camera.position.length();
        this.camera.position.set(Math.sin(this.phase*.21)*.115,Math.sin(this.phase*.27)*.066,1).setLength(radius);
      }
    }
    this.controls.update();this.camera.updateMatrixWorld();
    if(this.width&&this.height)this.draw();
    if(this.focus||this.moving&&!this.hovered)this.schedule();
  };

  private project(at:THREE.Vector3):Pos{
    const p=this.scratch.copy(at).project(this.camera);
    return {x:(p.x+1)*this.width/2,y:(1-p.y)*this.height/2,depth:p.z};
  }
  private glow(p:Pos,r:number,color:string){
    let tile=this.sprites.get(color);
    if(!tile){
      tile=document.createElement('canvas');tile.width=128;tile.height=128;
      const c=tile.getContext('2d')!,g=c.createRadialGradient(64,64,0,64,64,64);
      for(const [s,a] of [[0,'ff'],[.13,'b0'],[.32,'57'],[.6,'1b'],[1,'00']] as const)g.addColorStop(s,color+a);
      c.fillStyle=g;c.fillRect(0,0,128,128);this.sprites.set(color,tile);
    }
    this.ctx.drawImage(tile,p.x-r,p.y-r,2*r,2*r);
  }
  private draw(){
    const c=this.ctx,w=this.width,h=this.height;
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    c.drawImage(this.sky,0,0,w,h);
    this.labels=[];
    if(!this.lessons.length){
      c.fillStyle='#daeaff';c.font='600 15px system-ui';c.textAlign='center';
      c.fillText('Không có bài phù hợp với bộ lọc',w/2,h/2);return;
    }
    const single=this.activeCategory!=='all';
    const hubMap=new Map<string,Star>();
    for(const star of this.hubStars){star.screen=this.project(star.world);hubMap.set(star.category.id,star);}
    for(const star of this.lessons)star.screen=this.project(star.world);
    const center=this.project(origin);
    const valid=(p:Pos)=>Math.abs(p.depth)<1;
    const ring=(p:Pos,r:number,color:string,ry=r,angle=0)=>{
      c.strokeStyle=color;c.beginPath();c.ellipse(p.x,p.y,r,ry,angle,0,tau);c.stroke();
    };
    const dot=(p:Pos,r:number,color:string)=>{
      c.fillStyle=color;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();
    };
    const zoom=Math.min(2,Math.max(.72,Math.min(w/800,h/550)*31/this.camera.position.distanceTo(this.controls.target)));
    c.globalCompositeOperation='lighter';c.lineWidth=1;
    if(valid(center)){
      for(const hub of this.hubStars){
        if(single||!valid(hub.screen))continue;
        const p=hub.screen,dx=p.x-center.x,dy=p.y-center.y;
        const hx=center.x+dx*.52-dy*.21,hy=center.y+dy*.52+dx*.21;
        const path=c.createLinearGradient(center.x,center.y,p.x,p.y);
        path.addColorStop(0,'#79baff70');path.addColorStop(.6,hub.color+'42');path.addColorStop(1,hub.color+'ab');
        c.strokeStyle=path;c.beginPath();c.moveTo(center.x,center.y);c.quadraticCurveTo(hx,hy,p.x,p.y);c.stroke();
        const t=(this.phase*.11+Math.abs(hub.world.x*.61))%1,s=1-t;
        this.glow({x:s*s*center.x+2*s*t*hx+t*t*p.x,y:s*s*center.y+2*s*t*hy+t*t*p.y,depth:0},4,hub.color);
      }
      if(!single){
        this.glow(center,90*zoom,'#4353ff');this.glow(center,46*zoom,'#43bfff');
        for(let j=0;j<3;j++)ring(center,34*zoom,'#7cc8ff96',11*zoom,this.phase*.09+j*Math.PI/3);
        ring(center,19*zoom,'#cfefffaa');dot(center,12*zoom,'#fcffff');
      }
    }
    for(const star of this.lessons){
      const hub=hubMap.get(star.category.id)!,p=star.screen;
      if(!valid(p)||!valid(hub.screen))continue;
      const hot=this.hovered===star||star.lesson!.id===this.selected;
      c.strokeStyle=hot?'#81edffee':star.color+(this.hovered===hub?'80':single?'3c':'44');
      c.lineWidth=hot?1.6:.7;c.beginPath();c.moveTo(hub.screen.x,hub.screen.y);c.lineTo(p.x,p.y);c.stroke();
    }
    c.lineWidth=1;
    for(const hub of this.hubStars){
      const p=hub.screen;
      if(!valid(p))continue;
      const r=(single?14:this.hovered===hub?11:8)*zoom;
      this.glow(p,7*r,hub.color);this.glow(p,2.3*r,hub.color);
      ring(p,r*1.5,hub.color+'c0');
      ring(p,r*2.6,hub.color+'dc',r*.72,hub.world.y*.19+this.phase*.08);
      c.globalCompositeOperation='source-over';
      const sphere=c.createRadialGradient(p.x-r*.28,p.y-r*.4,r*.07,p.x,p.y,r);
      sphere.addColorStop(0,'#ffffff');sphere.addColorStop(.48,hub.color);sphere.addColorStop(1,'#172953');
      c.fillStyle=sphere;c.beginPath();c.arc(p.x,p.y,r,0,tau);c.fill();
      ring(p,r,hub.color);c.globalCompositeOperation='lighter';
    }
    const sorted=this.lessons.filter(s=>valid(s.screen)).sort((a,b)=>b.screen.depth-a.screen.depth);
    for(const star of sorted){
      const p=star.screen,chosen=star.lesson!.id===this.selected,hot=this.hovered===star;
      const dense=hubMap.get(star.category.id)!.count>55&&!single;
      const r=(hot||chosen?5:single?3.9:dense?1.85:2.55)*zoom;
      const color=chosen?'#6eeaff':this.completed.has(star.lesson!.id)?'#49ffc5':star.color;
      if(hot||chosen){
        this.glow(p,5*r,color);ring(p,2*r,'#ffffff');
        ring(p,r*(2.9+.27*Math.sin(this.phase*3)),color+'88');
      }
      c.globalAlpha=.7;this.glow(p,r*3.7,color);c.globalAlpha=1;
      c.globalCompositeOperation='source-over';
      dot(p,r,color);dot(p,r*.57,'#effaff');
      c.globalCompositeOperation='lighter';
    }
    c.globalCompositeOperation='source-over';
    if(!this.names)return;
    const selected=sorted.find(s=>s.lesson!.id===this.selected);
    const label=(star:Star)=>{
      const p=star.screen;
      if(!valid(p)||p.x<0||p.x>w||p.y<0||p.y>h)return;
      const name=star.lesson?.title||star.category.label;
      const limit=w<500?16:27;
      const txt=star.lesson&&name.length>limit?name.slice(0,limit-1)+'…':name;
      const size=w<640||h<430?10:12;
      c.font='600 '+size+'px system-ui';
      const width=Math.ceil(c.measureText(txt).width)+26;
      const offset=star.lesson?15:Math.max(16,zoom*18);
      for(const dy of [offset,-offset-23,offset+26,-offset-49,offset+52,-offset-75]){
        const b={x:Math.min(w-width-6,Math.max(6,p.x-width/2)),y:p.y+dy,w:width,h:23};
        if(b.y<6||b.y>h-67||b.y<47&&b.x+width>w-340)continue;
        if(selected&&selected!==star&&Math.abs(selected.screen.y-b.y-11)<24&&Math.abs(selected.screen.x-b.x-width/2)<width/2+12)continue;
        if(star.lesson&&sorted.some(n=>Math.abs(n.screen.y-b.y-11)<15&&Math.abs(n.screen.x-b.x-width/2)<width/2+5))continue;
        if(this.labels.some(({box:a})=>a.x<b.x+b.w+4&&a.x+a.w+4>b.x&&a.y<b.y+27&&a.y+27>b.y))continue;
        if(this.hubStars.some(({screen:q})=>Math.abs(q.y-b.y-11)<20&&Math.abs(q.x-b.x-width/2)<width/2+7))continue;
        if(Math.abs(dy)>offset+23){
          c.strokeStyle=star.color+'bb';c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x,b.y+11);c.stroke();
        }
        this.labels.push({box:b,star});
        c.fillStyle=this.hovered===star?'#244472':'#0b1634ee';
        c.strokeStyle=star.color+(this.hovered===star?'ff':'92');
        c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,9);c.fill();c.stroke();
        dot({x:b.x+10,y:b.y+11.5,depth:0},3,star.color);
        c.textAlign='left';c.textBaseline='middle';c.fillStyle='#f2f7ff';
        c.fillText(txt,b.x+17,b.y+11.5);break;
      }
    };
    this.hubStars.forEach(label);
    if(selected&&(single||!this.home||sorted.length<12))label(selected);
    if(single||sorted.length<12||this.camera.position.distanceTo(this.controls.target)<16){
      const cap=Math.min(13,Math.ceil(w*h/53000));
      for(const star of sorted.reverse()){
        if(this.labels.length>=cap+this.hubStars.length)break;
        if(star!==selected)label(star);
      }
    }
  }

  private pick(e:MouseEvent){
    const rect=this.canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    for(const {star,box:b} of this.labels)if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return star;
    let best:Star|undefined,distance=Infinity;
    for(const s of [...this.hubStars,...this.lessons]){
      const p=s.screen;
      if(Math.abs(p.depth)>=1)continue;
      const d=Math.hypot(x-p.x,y-p.y);
      if(d<distance&&d<(s.lesson?10:15)){best=s;distance=d;}
    }
    return best;
  }
  private hover(star?:Star,e?:MouseEvent){
    this.hovered=star;this.schedule();
    this.canvas.style.cursor=star?'pointer':'grab';
    if(!star||!e){this.callbacks.onHoverChange?.(null);return;}
    const rect=this.canvas.getBoundingClientRect();
    const lesson=star.lesson;
    this.callbacks.onHoverChange?.({
      title:lesson?'Lớp '+lesson.grade+' · '+lesson.title:star.category.label,
      subtitle:lesson?star.count+' công thức · '+(this.completed.has(lesson.id)?'Đã học':'Chưa học')+' · Nháy đúp để mở':
        star.count+' bài trong cụm · '+(this.activeCategory==='all'?'Xem các bài liên quan':'Về toàn cảnh'),
      x:e.clientX-rect.left,y:e.clientY-rect.top,
    });
  }
  private bindPointer(){
    this.canvas.addEventListener('pointerdown',e=>{this.start={x:e.clientX,y:e.clientY};this.hover();});
    this.canvas.addEventListener('pointermove',e=>{if(!this.start)this.hover(this.pick(e),e);});
    this.canvas.addEventListener('pointerup',e=>{
      const down=this.start;this.start=undefined;
      if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)return;
      const star=this.pick(e);
      if(star?.lesson)this.callbacks.onSelectLesson?.(star.lesson,false);
      else if(star)this.callbacks.onSelectCategory?.(star.category.id);
    });
    this.canvas.addEventListener('dblclick',e=>{
      const star=this.pick(e);
      if(star?.lesson)this.callbacks.onSelectLesson?.(star.lesson,true);
    });
    this.canvas.addEventListener('pointerleave',()=>this.hover());
    this.canvas.addEventListener('pointercancel',()=>{this.start=undefined;this.hover();});
  }
}
