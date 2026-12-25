/** Dựng hình trong hệ tọa độ phẳng. Chiếu lên cạnh đáy để xác định chân đường cao. */
export function setupConstruction(host:HTMLElement){
  host.innerHTML=`<h3>Dựng tam giác</h3><p>Kéo các đỉnh hoặc dùng phím mũi tên. Mỗi ô lưới bằng một đơn vị.</p>
    <svg viewBox="0 0 400 300" aria-label="Tam giác tương tác">
    <defs><pattern id="ml-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="currentColor" opacity=".18"/></pattern></defs>
    <rect width="400" height="300" fill="url(#ml-grid)"/>
    <polygon fill="#398aed25" stroke="#4086f5" stroke-width="2"/>
    <path id="ml-height" stroke="#dc8a19" stroke-width="2" stroke-dasharray="5 3" fill="none"/>
    <circle id="ml-center" r="4" fill="#18a579"/>
    ${['A','B','C'].map((x,i)=>'<g data-point="'+i+'" tabindex="0" aria-label="Đỉnh '+x+'"><circle r="10" fill="#235ec7"/><text y="4" text-anchor="middle" font-size="11" fill="white">'+x+'</text></g>').join('')}</svg>
    <output></output><button>Đặt lại hình</button>`;
  const svg=host.querySelector('svg')!,result=host.querySelector('output')!;
  const nodes=Array.from(svg.querySelectorAll('g'));
  const initial=()=>[[60,240],[320,240],[160,60]];
  let points=initial();
  function render(){
    nodes.forEach((node,i)=>node.setAttribute('transform','translate('+points[i].join(' ')+')'));
    const [[a,b],[x,y],[u,v]]=points;
    const base=Math.hypot(x-a,y-b),area=Math.abs((x-a)*(v-b)-(u-a)*(y-b))/800;
    const t=base?((u-a)*(x-a)+(v-b)*(y-b))/(base*base):0;
    svg.querySelector('polygon')!.setAttribute('points',points.map(p=>p.join(',')).join(' '));
    svg.querySelector('#ml-height')!.setAttribute('d','M'+u+' '+v+' L'+(a+t*(x-a))+' '+(b+t*(y-b))+' L'+a+' '+b);
    const center=svg.querySelector('#ml-center')!;
    center.setAttribute('cx',String((a+x+u)/3));center.setAttribute('cy',String((b+y+v)/3));
    result.textContent=area?'Đáy AB = '+(base/20).toFixed(2)+' · Cao = '+(40*area/base).toFixed(2)+' · Diện tích = '+area.toFixed(3)+'\nĐiểm xanh là trọng tâm. Đường nét đứt đi qua chân đường cao.':'Hình suy biến. Hãy tách ba đỉnh khỏi cùng một đường thẳng.';
  }
  function move(i:number,x:number,y:number){
    points[i]=[Math.max(14,Math.min(386,x)),Math.max(14,Math.min(286,y))];render();
  }
  nodes.forEach((node,i)=>{
    node.onpointerdown=e=>node.setPointerCapture(e.pointerId);
    node.onpointermove=e=>{
      if(!node.hasPointerCapture(e.pointerId))return;
      const xy=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
      move(i,Math.round(xy.x),Math.round(xy.y));
    };
    node.onkeydown=e=>{
      if(!e.key.startsWith('Arrow'))return;
      e.preventDefault();e.stopPropagation();
      move(i,points[i][0]+(e.key==='ArrowLeft'?-5:e.key==='ArrowRight'?5:0),points[i][1]+(e.key==='ArrowUp'?-5:e.key==='ArrowDown'?5:0));
    };
  });
  host.querySelector('button')!.onclick=()=>{points=initial();render();};
  render();
}
