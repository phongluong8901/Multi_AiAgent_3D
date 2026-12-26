import {parseExpression} from './expression';
import type {Sketch} from './triangleLab';

export interface LabState {
  mode:string;
  op:string;
  variable:string;
  plot:string;
  solveText:string;
  plotText:string;
  bounds:string[];
  curveBounds:string[];
  sketch:Sketch;
  live:boolean;
  measureText:string;
  pair:number;
}
function valid(s:LabState){
  if(!s||!['plot','construct','solve'].includes(s.mode)||!s.sketch||typeof s.live!=='boolean')return false;
  if(![s.solveText,s.plotText,s.measureText,s.sketch.note].every(x=>typeof x==='string'&&x.length<=12000))return false;
  if(![s.bounds,s.curveBounds].every(arr=>Array.isArray(arr)&&arr.length<=4&&arr.every(x=>typeof x==='string'&&x.length<513)))return false;
  const {points,kind,curves,system}=s.sketch;
  if(system!==undefined&&(typeof system!=='string'||system.length>12000||kind!=='triangle'||curves))return false;
  const count=new Map([['triangle',3],['right',3],['quadrilateral',4],['circle',2],['segment',2]]);
  if(!Array.isArray(points)||points.length!==count.get(kind)||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)))return false;
  if(curves!==undefined){
    if(!Array.isArray(curves)||!curves.length||curves.length>2)return false;
    try{for(const curve of curves)parseExpression(curve,'x');}catch{return false;}
  }
  return Number.isInteger(s.pair)&&s.pair>=0&&s.pair<48;
}

// Lịch sử chỉ chứa phép tính và hình dựng. Không sao chép tệp hoặc hội thoại gia sư.
export function historyOf<T>(first:T){
  const states=[first];
  let at=0,group='',time=0;
  return {
    get canUndo(){return at>0;},
    get canRedo(){return at+1<states.length;},
    visit(state:T){states[at]=state;group='';},
    push(state:T,key='',now=Date.now()){
      if(JSON.stringify(states[at])===JSON.stringify(state))return;
      states.splice(at+1);
      if(key&&group===key&&now-time<650)states[at]=state;
      else{
        states.push(state);
        if(states.length>60)states.shift();
        at=states.length-1;
      }
      group=key;time=now;
    },
    go(delta:-1|1){
      group='';
      at=Math.max(0,Math.min(states.length-1,at+delta));
      return states[at];
    },
  };
}

const icon=(path:string)=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
export const labBar=`
  <div id="ml-work" class="ml-stack">
    <div class="ml-row">
      <button id="ml-live" aria-pressed="true" title="Đồng bộ phương trình, đồ thị và hình dựng">${icon('M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l2-2')}Liên kết</button>
      <span class="ml-spacer"></span>
      <button id="ml-undo" title="Hoàn tác" aria-label="Hoàn tác">${icon('M9 5 4 10l5 5 M4 10h10a6 6 0 0 1 0 12')}</button>
      <button id="ml-redo" title="Làm lại" aria-label="Làm lại">${icon('M15 5l5 5-5 5M20 10H10a6 6 0 0 0 0 12')}</button>
      <button id="ml-pin" title="Lưu một bản trên máy">${icon('M4 4h13l3 3v13H4z M8 4v6h8V4M8 20v-6h8v6')}Lưu</button>
      <select id="ml-saved" aria-label="Mở bài đã lưu"></select>
    </div>
    <div id="ml-book-controls" hidden><small id="ml-saved-name"></small><button id="ml-remove">Xóa bản lưu</button></div>
    <small id="ml-feedback" role="status"></small>
    <div id="ml-inspect" hidden>
      <strong id="ml-summary"></strong>
      <div class="ml-row" id="ml-hits"></div>
      <small id="ml-source"></small>
    </div>
  </div>`;

const storage='mate.math.lab.v1';
export function mountHistory(host:HTMLElement,read:()=>LabState,restore:(s:LabState)=>void){
  const button=(id:string)=>host.querySelector<HTMLButtonElement>('#ml-'+id)!;
  const undo=button('undo'),redo=button('redo'),saved=host.querySelector<HTMLSelectElement>('#ml-saved')!;
  const info=host.querySelector<HTMLElement>('#ml-feedback')!;
  const history=historyOf(read());
  const manage=host.querySelector<HTMLElement>('#ml-book-controls')!,remove=button('remove');
  let opened='';
  function manageItem(item?:LabState){
    manage.hidden=!item;
    opened=item?JSON.stringify(item):'';
    host.querySelector<HTMLElement>('#ml-saved-name')!.textContent=item?'Bản lưu · '+(item.mode==='construct'?item.sketch.points.length+' điểm':item.mode==='plot'?item.plotText:item.solveText).slice(0,34):'';
    delete remove.dataset.confirm;
    remove.textContent='Xóa bản lưu';
  }
  remove.onclick=()=>{
    if(!remove.dataset.confirm){
      remove.dataset.confirm='true';remove.textContent='Xác nhận xóa';
      window.setTimeout(()=>{delete remove.dataset.confirm;remove.textContent='Xóa bản lưu';},4000);
      return;
    }
    try{
      const items=list(),index=items.findIndex(s=>JSON.stringify(s)===opened);
      if(index<0)throw Error();
      items.splice(index,1);
      localStorage.setItem(storage,JSON.stringify(items));
      manageItem();reload();info.textContent='Đã xóa bản lưu. Bài đang mở vẫn được giữ lại.';
    }catch{info.textContent='Chưa xóa được bản lưu.';}
  };
  function refresh(){undo.disabled=!history.canUndo;redo.disabled=!history.canRedo;}
  function go(delta:-1|1){manageItem();restore(history.go(delta));info.textContent='';refresh();}
  undo.onclick=()=>go(-1);redo.onclick=()=>go(1);
  function list():LabState[]{
    const parsed=JSON.parse(localStorage.getItem(storage)??'[]');
    if(!Array.isArray(parsed)||!parsed.every(valid))throw Error('Dữ liệu lưu không hợp lệ.');
    return parsed;
  }
  function reload(){
    saved.replaceChildren(new Option('Mở bài',''));
    try{
      const items=list();
      items.forEach((s,i)=>{
        const name=s.mode==='construct'?s.sketch.points.map(([x,y])=>'('+x+', '+y+')').join(' '):s.mode==='solve'?s.solveText:s.plotText;
        saved.add(new Option((i+1)+' · '+name.slice(0,80),String(i)));
      });
      saved.disabled=!items.length;
    }catch{info.textContent='Không đọc được sổ bài trên máy.';}
  }
  button('pin').onclick=()=>{
    try{
      const s=read(),items=list();
      if(!valid(s))throw Error('Kiểm tra dữ liệu và cận trước khi lưu.');
      if(items.some(item=>JSON.stringify(item)===JSON.stringify(s)))throw Error('Bản này đã có trong sổ.');
      if(items.length>=50)throw Error('Đã lưu 50 bài. Hãy xóa bớt trước khi lưu thêm.');
      localStorage.setItem(storage,JSON.stringify([s,...items]));
      reload();info.textContent='Đã lưu trên máy · '+(items.length+1)+' bài.';
    }catch(err){info.textContent=err instanceof Error?err.message:'Không lưu được bài.';}
  };
  saved.onchange=()=>{
    if(!saved.value)return;
    try{
      const item=list()[Number(saved.value)];
      if(!item)throw Error();
      restore(item);history.push(read());refresh();manageItem(item);info.textContent='';
    }catch{info.textContent='Không mở được bản này.';}
    saved.value='';
  };
  refresh();reload();
  return {
    visit:()=>history.visit(read()),
    record:(key='')=>{manageItem();history.push(read(),key);refresh();info.textContent='';}
  };
}
