/** Tọa độ Descartes theo ô lưới. Phép dựng giữ nguyên dữ kiện khi thay đổi lớp hiển thị. */
type Pt=[number,number];
export type Sketch={kind:string,points:Pt[],curves?:string[],system?:string,note:string,measure?:string,solid?:boolean};
type OnEdit=(drawing:Sketch)=>{curves?:string[],system?:string,note?:string}|undefined;
const distance=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const fmt=(v:number)=>Number(v.toFixed(3));
const presets:Record<string,Pt[]>={
  triangle:[[-7,-4.5],[6,-4.5],[-2,4.5]],right:[[-5,-4],[5,-4],[-5,4]],
  quadrilateral:[[-6,-4],[6,-4],[4,3],[-3,5]],circle:[[0,0],[4,2]],segment:[[-5,-2],[5,4]],
};
export function setupConstruction(host:HTMLElement,update:(data:{points:Pt[];names:string[];kind:string;curves?:string[];system?:string})=>void,edited?:OnEdit){
  host.innerHTML=`<div class="ml-row"><select aria-label="Hình cần dựng">
    <option value="triangle">Tam giác ABC</option><option value="right">Mẫu tam giác vuông</option>
    <option value="quadrilateral">Tứ giác ABCD</option><option value="circle">Đường tròn tâm O</option>
    <option value="segment">Đoạn thẳng AB</option></select><button>Đặt lại hình</button></div>
    <div class="ml-row ml-options">
    <label><input type="checkbox" data-option="snap">Bám số nguyên</label>
    <label hidden><input type="checkbox" data-option="solid">Dựng khối 3D</label>
    <label><input type="checkbox" data-option="names" checked>Tên điểm</label>
    <label><input type="checkbox" data-option="helpers" checked>Đường phụ</label>
    <label><input type="checkbox" data-option="outer">Ngoại tiếp</label>
    <label><input type="checkbox" data-option="inner">Nội tiếp</label></div>
    <svg viewBox="0 0 400 300" aria-label="Dựng hình tương tác">
      <defs><pattern id="ml-grid" width="20" height="20" patternUnits="userSpaceOnUse" y="10"><path d="M20 0H0V20" fill="none" stroke="currentColor" opacity=".16"/></pattern></defs>
      <rect width="400" height="300" fill="url(#ml-grid)"/><path id="ml-axes" d="M0 150H400M200 0V300" stroke="currentColor" opacity=".32"/>
      <path id="ml-ink"/><g id="ml-lines" pointer-events="none"></g><g id="ml-points"></g>
    </svg>
    <small>Kéo điểm hoặc nhập tọa độ. <span id="ml-grid-unit">Mỗi ô = 1</span>, trục y hướng lên. Dùng phím mũi tên để chỉnh từng điểm.</small>
    <div class="ml-coords"></div><output aria-live="polite"></output>`;
  const svg=host.querySelector('svg')!,result=host.querySelector('output')!,select=host.querySelector('select')!;
  const coords=host.querySelector<HTMLElement>('.ml-coords')!;
  const inp=(k:string)=>host.querySelector<HTMLInputElement>('[data-option='+k+']')!;
  let centerX=0,centerY=0,scale=20,curves:string[]|undefined,system:string|undefined;
  const screen=([x,y]:Pt):Pt=>[200+scale*(x-centerX),150-scale*(y-centerY)];
  function fitGrid(){
    const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
    const w=Math.max(...x)-Math.min(...x),h=Math.max(...y)-Math.min(...y);
    scale=curves||system?Math.min(2400,276/(w||.001),176/(h||.001)):20;
    centerX=curves||system?(Math.max(...x)+Math.min(...x))/2:0;
    centerY=curves||system?(Math.max(...y)+Math.min(...y))/2:0;
    const [ox,oy]=screen([0,0]);
    svg.querySelector('#ml-axes')!.setAttribute('d','M0 '+oy+'H400M'+ox+' 0V300');
    const unit=scale<12?10**Math.ceil(Math.log10(12/scale)):scale>=1400?.01:scale>=560?.05:scale>=140?.1:scale>=60?.5:1;
    const step=unit*scale;
    const grid=svg.querySelector('#ml-grid')!;
    grid.setAttribute('width',String(step));grid.setAttribute('height',String(step));
    grid.setAttribute('x',String(ox%step));grid.setAttribute('y',String(oy%step));
    grid.querySelector('path')!.setAttribute('d','M'+step+' 0H0V'+step);
    host.querySelector('#ml-grid-unit')!.textContent='Mỗi ô = '+unit;
  }
  let points:Pt[]=[],names:string[]=[];
  let handles:SVGGElement[]=[],boxes:HTMLInputElement[]=[];
  function render(keep=false){
    const [a,b,c,e]=points;
    let marks='',extra='',warning='';
    const labels=inp('names').checked,helpers=inp('helpers').checked;
    function segment(p:Pt,q:Pt){
      const [x,y]=screen(p),[u,v]=screen(q);
      marks+='<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="#df8a2a" stroke-width="1.7" stroke-dasharray="5 3"/>';
    }
    function circle(p:Pt,r:number,color:string){
      const [x,y]=screen(p);
      if(r>80){warning='Đường tròn vượt khung vì ba điểm gần thẳng hàng.';return;}
      marks+='<circle cx="'+x+'" cy="'+y+'" r="'+scale*r+'" fill="none" stroke="'+color+'" stroke-width="1.7"/>';
    }
    function mark(p:Pt,label:string){
      const [x,y]=screen(p);
      if(x<0||x>400||y<0||y>300){extra+=' · '+label+' ngoài khung';return;}
      marks+='<circle cx="'+x+'" cy="'+y+'" r="4" fill="#129676"/>';
      if(labels)marks+='<text x="'+(x+(x>374?-16:6))+'" y="'+(y+(y<18?16:-7))+'" fill="currentColor" font-size="12" font-weight="700">'+label+'</text>';
    }
    const mid:Pt=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const base=distance(a,b);
    const shape=svg.querySelector('#ml-ink')!;
    shape.setAttribute('d','M'+points.map(p=>screen(p).join(' ')).join(' L')+(c?'Z':''));
    shape.setAttribute('stroke','#4086f5');shape.setAttribute('stroke-width','2');
    shape.setAttribute('fill',c?'#398aed25':'none');
    let answer='';
    if(!c){
      if(select.value==='circle'){
        circle(a,base,'#398aed');
        answer='Bán kính = '+fmt(base)+' · Chu vi = '+fmt(2*Math.PI*base)+' · Diện tích = '+fmt(Math.PI*base**2);
        if(helpers){const q:Pt=[2*a[0]-b[0],2*a[1]-b[1]];segment(a,q);mark(q,'B');}
      }else{
        if(helpers)mark(mid,'M');
        answer='AB = '+fmt(base)+' · M = ('+fmt(mid[0])+', '+fmt(mid[1])+') · '+(a[0]===b[0]?'Đường đứng':'Hệ số góc = '+fmt((b[1]-a[1])/(b[0]-a[0])));
      }
      if(!base)warning='Hai điểm trùng nhau.';
    }else if(e){
      const cross=(p:Pt,q:Pt,r:Pt)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
      const bad=(p:Pt,q:Pt,r:Pt,s:Pt)=>cross(p,q,r)*cross(p,q,s)<0&&cross(r,s,p)*cross(r,s,q)<0;
      if(helpers){segment(a,c);segment(b,e);}
      const area=Math.abs(cross(a,b,c)+cross(a,c,e))/2;
      answer=bad(a,b,c,e)||bad(b,c,e,a)?'Tứ giác tự cắt. Đổi thứ tự các đỉnh.':
        !area||points.some((p,i)=>Math.abs(cross(p,points[(i+1)%4],points[(i+2)%4]))<1e-9)?'Tứ giác suy biến.':
        'Chu vi = '+fmt(base+distance(b,c)+distance(c,e)+distance(e,a))+' · Diện tích = '+fmt(area)+' · AC = '+fmt(distance(a,c))+' · BD = '+fmt(distance(b,e));
    }else{
      const [ax,ay]=a, dx=b[0]-ax,dy=b[1]-ay,ux=c[0]-ax,uy=c[1]-ay;
      const det=dx*uy-dy*ux,area=Math.abs(det)/2;
      if(area<1e-8)answer='Tam giác suy biến. Di chuyển một đỉnh ra khỏi đường thẳng.';
      else{
        const ca=distance(c,a),bc=distance(b,c),per=base+ca+bc;
        const t=(ux*dx+uy*dy)/(base*base);
        const foot:Pt=[ax+t*dx,ay+t*dy];
        const center:Pt=[ax+(base*base*uy-ca*ca*dy)/(2*det),ay+(ca*ca*dx-base*base*ux)/(2*det)];
        if(helpers){
          segment(c,foot);segment(c,mid);
          if(t<0||t>1)segment(foot,t<0?a:b);
          if(distance(foot,mid)<1e-9)mark(foot,'H = M');
          else {mark(foot,'H');mark(mid,'M');}
          mark([(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3],'G');
        }
        if(inp('outer').checked){const r=distance(a,center);circle(center,r,'#9b72e5');mark(center,'O');extra+=' · R = '+fmt(r);}
        if(inp('inner').checked){
          const point:Pt=[(bc*ax+ca*b[0]+base*c[0])/per,(bc*ay+ca*b[1]+base*c[1])/per];
          circle(point,2*area/per,'#17a58d');mark(point,'I');extra+=' · r = '+fmt(2*area/per);
        }
        answer='AB = '+fmt(base)+' · BC = '+fmt(bc)+' · CA = '+fmt(ca)+' · CH = '+fmt(2*area/base)+'\nDiện tích = '+area.toFixed(3)+' · Chu vi = '+fmt(per);
        if(helpers)extra+='\nH là chân đường cao, M là trung điểm AB, G là trọng tâm.';
      }
    }
    svg.querySelector('#ml-lines')!.innerHTML=marks;
    if(!host.hidden)update({points,names,kind:select.value,system:inp('solid').checked?undefined:system,curves:inp('solid').checked?undefined:curves});
    handles.forEach((node,i)=>{
      node.setAttribute('transform','translate('+screen(points[i]).join(' ')+')');
      node.querySelector('text')!.style.display=labels?'':'none';
    });
    if(!keep)boxes.forEach((input,i)=>input.value=String(Number(points[Math.floor(i/2)][i%2].toFixed(9))));
    result.textContent=answer+extra+(warning?'\n'+warning:'');
  }
  function snapshot():Sketch{
    return {kind:select.value,points:points.map(([x,y]):Pt=>[x,y]),curves:curves?.slice(),system,
      note:origin.textContent??'',measure:measure.value,solid:inp('solid').checked};
  }
  function change(keep=false){
    const result=edited?.(snapshot());
    if(result?.note)origin.textContent=result.note;
    if(result?.system)system=result.system;
    if(result?.curves){
      curves=result.curves;
      inp('solid').parentElement!.hidden=false;
    }
    render(keep);
  }
  function limit(j:number){return curves||system?10000:j?6:9;}
  function move(i:number,x:number,y:number){
    origin.textContent='Đã chỉnh điểm. Dùng dữ kiện hiện tại để tính lại.';
    const step=inp('snap').checked?1:scale>600?.001:scale>100?.01:.05;
    const clamp=(v:number,max:number)=>fmt(Math.min(max,Math.max(-max,Math.round(v/step)*step)));
    points[i]=[clamp(x,limit(0)),clamp(y,limit(1))];change();
  }
  function reset(source?:Sketch){
    curves=source?.curves;system=source?.system;
    inp('solid').checked=!!source?.solid;inp('solid').parentElement!.hidden=!curves&&!system;
    const kind=select.value;
    points=(source?.points??presets[kind]).map(([x,y])=>[x,y]);
    fitGrid();
    names=points.map((_,i)=>kind==='circle'?['O','A'][i]:'ABCD'[i]);
    for(const key of ['inner','outer'])inp(key).parentElement!.hidden=points.length!==3;
    const layer=svg.querySelector('#ml-points')!;
    layer.innerHTML=names.map((name,i)=>'<g data-point="'+i+'" tabindex="0" aria-label="Điểm '+name+'"><circle r="10" fill="#235ec7"/><text y="4" text-anchor="middle" font-size="11" fill="white">'+name+'</text></g>').join('');
    handles=Array.from(layer.querySelectorAll<SVGGElement>('[data-point]'));
    coords.innerHTML=names.map(n=>'<label>'+n+'</label>'+['x','y'].map((axis,j)=>'<input aria-label="'+n+' '+axis+'" step="any" type="number" min="'+(-limit(j))+'" max="'+limit(j)+'">').join('')).join('');
    boxes=Array.from(coords.querySelectorAll('input'));
    boxes.forEach((box,i)=>{
      box.oninput=()=>{
        if(!box.value||!box.validity.valid){result.textContent='Tọa độ hợp lệ từ '+box.min+' đến '+box.max+'.';return;}
        origin.textContent='Dữ kiện đã chỉnh theo tọa độ mới.';points[Math.floor(i/2)][i%2]=box.valueAsNumber;fitGrid();change(true);
      };
      box.onblur=()=>render();
    });
    handles.forEach((node,i)=>{
      node.onpointerdown=e=>{e.stopPropagation();node.setPointerCapture(e.pointerId);};
      node.onpointermove=e=>{
        if(!node.hasPointerCapture(e.pointerId))return;
        const xy=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
        move(i,centerX+(xy.x-200)/scale,centerY+(150-xy.y)/scale);
      };
      node.onpointerup=node.onpointercancel=()=>{fitGrid();render();};
      node.onkeydown=e=>{
        if(!e.key.startsWith('Arrow'))return;
        e.preventDefault();e.stopPropagation();
        const h=inp('snap').checked?1:Math.min(.25,5/scale);
        move(i,points[i][0]+(e.key==='ArrowLeft'?-h:e.key==='ArrowRight'?h:0),points[i][1]+(e.key==='ArrowUp'?h:e.key==='ArrowDown'?-h:0));
      };
    });
    render();
  }
  host.querySelectorAll<HTMLInputElement>('input[data-option]').forEach(box=>box.onchange=()=>render());
  reset();
  const bridge=document.createElement('div');
  bridge.className='ml-bridge';
  bridge.innerHTML='<small id="ml-origin"></small><div class="ml-row"><select id="ml-measure" aria-label="Đại lượng cần tính"></select><button id="ml-calculate">Giải từ hình</button><button id="ml-path">Vẽ biên</button></div><small id="ml-geo-error" role="status"></small>';
  host.insertBefore(bridge,svg);
  const measure=bridge.querySelector('select')!,origin=bridge.querySelector('small')!;
  function choices(){
    const items=select.value==='segment'?[['length','Độ dài AB'],['line','Đường thẳng AB']]:
      [['area','Diện tích'],['perimeter','Chu vi'],['length',select.value==='circle'?'Bán kính':'Độ dài AB']];
    if(points.length===3)items.push(['height','Đường cao CH'],['angle','Góc BAC (độ)'],
      ['median','Trung tuyến CM'],['inradius','Bán kính nội tiếp'],['circumradius','Bán kính ngoại tiếp']);
    measure.replaceChildren(...items.map(([value,label])=>new Option(label,value)));
  }
  choices();
  select.onchange=host.querySelector('button')!.onclick=()=>{origin.textContent='';reset();choices();change();};
  return {
    refresh:()=>render(),
    snapshot,
    dragPoint(index:number,x:number,y:number,done:boolean){
      if(!points[index]||(!curves&&!system)||inp('solid').checked)return;
      if(done){fitGrid();render();}
      else move(index,x,y);
    },
    load(data:Sketch){
      select.value=data.kind;reset(data);choices();origin.textContent=data.note;
      if(data.measure&&Array.from(measure.options).some(o=>o.value===data.measure))measure.value=data.measure;
    },
    read(){
      if(boxes.some(b=>!b.value||!b.validity.valid)||/tự cắt|suy biến|trùng nhau/.test(result.textContent||''))throw Error('Kiểm tra lại tọa độ và thứ tự đỉnh.');
      return {kind:select.value,points:points.map(([x,y]):Pt=>[x,y])};
    }
  };
}
