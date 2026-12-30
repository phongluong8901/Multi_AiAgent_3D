import { advanceFall, advanceGlide, clamp, defaults, floorContact, HZ, newDrive, type Dynamics, type Gear } from '../../physics/desktopDynamics';

const fields = [
  ['gravity','gravity','Trọng lực',0.2,1.5,0.01],
  ['bounceFactor','bounce','Hệ số nảy',0,0.75,0.01],
  ['bodyMass','mass','Khối lượng tương đối',0.6,2,0.05],
  ['airDrag','drag','Lực cản không khí',0,1.5,0.01],
  ['drivePower','power','Công suất phụ kiện',0.5,1.8,0.05],
] as const;

const presets = {
  natural: ['Tự nhiên', defaults],
  soft: ['Êm nhẹ', {gravity:0.45,bounceFactor:0.18,bodyMass:0.9,airDrag:0.75,drivePower:1}],
  spring: ['Nảy cao', {gravity:0.65,bounceFactor:0.68,bodyMass:1,airDrag:0.14,drivePower:1.15}],
  heavy: ['Nặng', {gravity:0.78,bounceFactor:0.12,bodyMass:1.45,airDrag:0.36,drivePower:1.25}],
} as const;

export const dynamicsHtml = `
  <section class="studio-subcard dyn-card">
    <div class="studio-subcard-title">Động lực học</div>
    <div class="dyn-presets">${Object.entries(presets).map(([id,[label]]) =>
      `<button type="button" data-motion="${id}">${label}</button>`).join('')}</div>
    ${fields.map(([key,id,label,min,max,step])=>`
      <label class="slider-row">
        <span class="slider-label">${label}<output id="val-${id}" class="slider-val" for="slider-${id}"></output></span>
        <input id="slider-${id}" type="range" min="${min}" max="${max}" step="${step}" value="${defaults[key]}" aria-label="${label}" />
      </label>`).join('')}
    <div class="dyn-preview">
      <label class="slider-label">Thả từ 320 px
        <select id="dyn-gear" aria-label="Phụ kiện mô phỏng">
          <option value="free">Rơi tự do</option>
          <option value="pack">Tên lửa lưng</option>
          <option value="boots">Tên lửa chân</option>
          <option value="wings">Hạ cánh · Cánh robot</option>
          <option value="umbrella">Hạ cánh · Dù</option>
          <option value="rotor">Chong chóng</option>
          <option value="both">Cánh và chong chóng</option>
        </select>
      </label>
      <svg viewBox="0 0 300 76" aria-label="Độ cao theo thời gian" role="img">
        <path d="M3 8H297M3 39H297M3 70H297" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>
        <path id="dyn-line" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <circle id="dyn-hit" r="3.5" cy="70" fill="currentColor"/>
      </svg>
      <div id="dyn-stats" class="slider-label"></div>
      <small id="dyn-tip"></small>
    </div>
  </section>`;

function display(key:keyof Dynamics, v:number) {
  if(key==='gravity') return Math.round(v*HZ*HZ)+' px/s²';
  if(key==='bounceFactor'||key==='drivePower') return Math.round(v*100)+'%';
  return v.toFixed(2)+(key==='bodyMass'?'×':'');
}

export function previewMotion(settings:Dynamics, mode:string) {
  const body={posX:0,posY:0,velX:0,velY:0};
  const drive=newDrive();
  const gear:Gear={ umbrella:mode==='umbrella', pack:mode==='pack', boots:mode==='boots', wings:mode==='wings'||mode==='both', rotor:mode==='rotor'||mode==='both' };
  const samples=[0], dt=1/120, floor=320;
  let hit=0, speed=0, height=0;
  for(let i=1;i<=1200;i++){
    const {posY,velY}=body;
    if(mode==='free') advanceFall(body,settings,dt);
    else advanceGlide(body,drive,gear,settings,1,floor,dt);
    if(body.posY>=floor){
      const c=floorContact(posY,velY,floor,dt,settings);
      if(!hit){
        hit=mode==='free'?i*dt-c.remaining:i*dt;
        speed=(mode==='free'?c.impact:body.velY)*HZ;
      }
      samples.push(floor);
      if(mode!=='free'||!c.rebound) break;
      body.posY=floor;
      body.velY=-c.rebound;
      advanceFall(body,settings,c.remaining);
    }else samples.push(body.posY);
    if(hit) height=Math.max(height,floor-body.posY);
  }
  const top=Math.min(0,...samples);
  const line=samples.map((y,i)=>(i?'L':'M')+(3+294*i/(samples.length-1)).toFixed(1)+' '+(8+62*(y-top)/(floor-top)).toFixed(1)).join('');
  return {hit,speed,height,line,x:3+294*samples.indexOf(floor)/(samples.length-1)};
}

export function syncDynamics(settings:Dynamics) {
  for(const [key,id,,min,max] of fields){
    const value=settings[key]=Number.isFinite(settings[key])?clamp(settings[key],min,max):defaults[key];
    const slider=document.querySelector<HTMLInputElement>('#slider-'+id);
    if(!slider) return;
    slider.value=String(value);
    slider.setAttribute('aria-valuetext',display(key,value));
    document.getElementById('val-'+id)!.textContent=display(key,value);
  }
  for(const [id,[,preset]] of Object.entries(presets)){
    const active=fields.every(([key])=>Math.abs(settings[key]-preset[key])<0.0001);
    document.querySelector('[data-motion="'+id+'"]')?.setAttribute('aria-pressed',String(active));
  }
  const mode=document.querySelector<HTMLSelectElement>('#dyn-gear')!.value;
  const {hit,speed,height,line,x}=previewMotion(settings,mode);
  document.getElementById('dyn-line')!.setAttribute('d',line);
  document.getElementById('dyn-hit')!.setAttribute('cx',String(x));
  document.getElementById('dyn-stats')!.textContent=hit?
    'Chạm đất sau '+hit.toFixed(2)+' s · '+Math.round(speed)+' px/s'+(mode==='free'?' · Nảy '+Math.round(height)+' px':''):'Chưa chạm đất sau 10 s';
  document.getElementById('dyn-tip')!.textContent=mode==='free' ?
    'Hệ số nảy là phần vận tốc giữ lại sau va chạm. Công suất chỉ tác động khi bay.' :
    speed>380 ? 'Hạ cánh mạnh. Thử tăng công suất hoặc giảm khối lượng.' :
    'Đồ thị độ cao theo thời gian. Chọn phụ kiện ở đây chỉ để xem thử.';
}

export function bindDynamics(settings:Dynamics, save:()=>void) {
  for(const [key,id] of fields) {
    const input=document.querySelector<HTMLInputElement>('#slider-'+id)!;
    input.addEventListener('input',()=>{settings[key]=input.valueAsNumber;syncDynamics(settings);});
    input.addEventListener('change',save);
  }
  for(const [id,[,preset]] of Object.entries(presets)){
    document.querySelector('[data-motion="'+id+'"]')!.addEventListener('click',()=>{
      Object.assign(settings,preset);
      syncDynamics(settings);
      save();
    });
  }
  document.getElementById('dyn-gear')!.addEventListener('change',()=>syncDynamics(settings));
  syncDynamics(settings);
}
