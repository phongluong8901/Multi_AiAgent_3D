import { colors, colorAt, drawWheel, landingAngle, limit, parseEntries, pickIndex, topics } from './luckyWheelModel';
import './luckyWheel.css';

const icon = (paths:string) => '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">'+paths+'</svg>';
const spinIcon = icon('<path d="M20 11a8 8 0 1 0-2.4 6M20 4v7h-7"/>');
const cross = icon('<path d="M6 6l12 12M6 18L18 6"/>');
const dice = icon('<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 8h.2M16 8h.2M12 12h.2M8 16h.2M16 16h.2" stroke-width="2.8"/>');
const sparkle = icon('<path d="M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4ZM19 2v6m-3-3h6"/>');
const disk = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#ffd26c" d="M7 31c10 4 17 2 21-3a15 15 0 1 1 26 0c-2 3-5 5-9 6 7 9-2 19-16 19C16 53 6 44 7 31Z"/><path fill="#ff8c40" d="M53 21l9 4-10 5q-5-5 1-9"/><circle cx="45" cy="20" r="2.7" fill="#251a39"/><path fill="#ffaf4d" d="M15 36q7 3 15 0c13-4 13 9 1 10q-13 1-16-10"/></svg>';
const html = `
<header class="lw-top"><span class="lw-logo">${sparkle}</span><strong>Vòng quay may mắn</strong>
  <button type="button" class="lw-close" title="Đóng (Esc)" aria-label="Đóng">${cross}</button>
</header>
<div class="lw-layout">
  <section class="lw-stage">
    <div class="lw-orbit"><canvas width="1080" height="1080" aria-label="Vòng quay"></canvas>
      <div class="lw-hub">${disk}</div>
      <svg class="lw-pin" viewBox="0 0 48 54" aria-hidden="true"><path d="M7 22A18 18 0 1 1 41 22L27 49Q24 54 21 49Z" fill="#ff735e" stroke="#fff" stroke-width="4"/><circle cx="24" cy="18" r="6" fill="#fff"/></svg>
    </div>
    <output aria-live="polite"></output>
    <button class="lw-spin" type="button">${spinIcon}<span>Quay ngay</span></button>
  </section>
  <section class="lw-config">
    <div class="lw-row"><label for="lw-topic">Chủ đề</label><button class="lw-suggest" type="button">${dice}Gợi ý</button></div>
    <select id="lw-topic"></select>
    <div class="lw-row"><strong>Danh sách <small></small></strong><button class="lw-edit" type="button">Chỉnh sửa</button></div>
    <div class="lw-options"></div>
    <textarea maxlength="2400" hidden aria-label="Mỗi dòng một lựa chọn" placeholder="Mỗi dòng một lựa chọn"></textarea>
    <div class="lw-hint" role="status"></div>
    <div class="lw-row lw-foot"><label><input type="checkbox">Không lặp lại</label>
    <button class="lw-reset" type="button" title="Đặt lại lượt quay">${spinIcon}Đặt lại</button></div>
  </section>
</div>`;

interface StoredGame { topic:number; lists:string[]; unique:boolean; history:string[] }
const key = 'mate.wheel.v1';
function load():StoredGame {
  const state = {topic:0,lists:topics.map(t=>t.items.join('\n')),unique:false,history:[] as string[]};
  try {
    const input = JSON.parse(localStorage.getItem(key) || '{}');
    if (Number.isInteger(input.topic) && topics[input.topic]) state.topic = input.topic;
    state.lists = state.lists.map((v,i)=>typeof input.lists?.[i] === 'string' ? input.lists[i].slice(0,2400) : v);
    state.unique = input.unique === true;
    if (Array.isArray(input.history)) state.history = input.history.filter((v:unknown)=>typeof v==='string').slice(-24);
  } catch { /* Lần đầu mở hoặc bộ nhớ bị khóa. */ }
  return state;
}

export function createLuckyWheel(onClose:()=>void) {
  const el = document.createElement('div');
  el.id = 'lucky-wheel';
  el.hidden = true;
  el.setAttribute('role','dialog');
  el.setAttribute('aria-label','Vòng quay may mắn');
  el.innerHTML = html;
  (document.getElementById('app-ui') || document.body).append(el);
  const get = <T extends HTMLElement>(query:string) => el.querySelector<T>(query)!;
  const topic = get<HTMLSelectElement>('select'), wheel = get<HTMLCanvasElement>('canvas');
  const edit = get<HTMLButtonElement>('.lw-edit'), spin = get<HTMLButtonElement>('.lw-spin');
  const editor = get<HTMLTextAreaElement>('textarea'), unique = get<HTMLInputElement>('input');
  const output = get('output'), hint = get('.lw-hint'), options = get('.lw-options');
  const data = load();
  let items:string[] = [], angle = 0, busy = false, stored = true;
  let rotation: Animation | undefined;
  const reduced = () => window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  const save = () => {
    try {localStorage.setItem(key,JSON.stringify(data)); stored = true;}
    catch {stored=false;}
  };
  const eligible = () => items.map((_,i)=>i).filter(i=>!data.unique || !data.history.includes(items[i]));
  const reset = () => {
    data.history = [];
    angle = 0;
    wheel.style.transform = '';
    save();
    render();
  };
  function render() {
    const source = data.lists[data.topic];
    items = parseEntries(source);
    const displayed = items.slice(0,limit);
    const valid = items.length>=2 && items.length<=limit;
    const remaining = eligible();
    const exhausted = valid && !remaining.length;
    const excluded = new Set(displayed.map((_,i)=>i).filter(i=>!remaining.includes(i)));
    drawWheel(wheel,displayed,excluded);
    options.replaceChildren();
    displayed.forEach((text,i)=>{
      const row = document.createElement('div');
      row.className = excluded.has(i) ? 'lw-excluded' : '';
      row.style.setProperty('--swatch', colorAt(i,displayed.length));
      const name = document.createElement('span');
      name.textContent = text;
      name.title = text;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.innerHTML = cross;
      remove.setAttribute('aria-label','Bỏ ' + text);
      remove.disabled = busy;
      remove.onclick = () => {
        if (busy) return;
        data.lists[data.topic] = items.filter((_,j)=>i!==j).join('\n');
        editor.value = data.lists[data.topic];
        reset();
      };
      row.append(name,remove);
      options.append(row);
    });
    const latest = data.history[data.history.length-1];
    output.textContent = latest || (valid ? topics[data.topic].title : 'Thêm lựa chọn của bạn');
    output.title = output.textContent;
    output.classList.toggle('lw-result',Boolean(latest));
    get('small').textContent = String(items.length);
    spin.disabled = busy || !valid || exhausted;
    get('.lw-spin span').textContent = latest ? 'Quay tiếp' : 'Quay ngay';
    const duplicate = source.split(/\r?\n/).filter(s=>s.trim()).length > items.length;
    hint.textContent = !stored ? 'Chưa lưu được trên thiết bị.'
      : !valid ? 'Nhập từ 2 đến 24 lựa chọn khác nhau.'
      : exhausted ? 'Đã quay hết. Đặt lại để chơi tiếp.'
      : duplicate ? 'Các dòng trùng chỉ tính một lần.'
      : !editor.hidden ? 'Mỗi dòng một lựa chọn · Ctrl + Enter để lưu'
      : data.unique ? 'Còn ' + remaining.length + ' lựa chọn'
      : data.history.length > 1 ? 'Lượt trước · ' + data.history[data.history.length-2]
      : '';
  }
  function editing(open:boolean) {
    options.hidden=open;
    editor.hidden=!open;
    edit.textContent=open?'Xong':'Chỉnh sửa';
    if(open) editor.focus();
    render();
  }
  function selectTopic(i:number) {
    data.topic=i;
    topic.selectedIndex=i;
    editor.value=data.lists[i];
    reset();
    editing(!editor.value.trim() || items.length>limit || items.length<2);
  }
  function celebrate() {
    if (reduced() || el.hidden) return;
    for (let i=0;i<32;i++) {
      const confetti = document.createElement('i');
      confetti.className='lw-confetti';
      confetti.style.background=colors[i%colors.length];
      get('.lw-orbit').append(confetti);
      const x = (Math.random()-.5)*360;
      const motion = confetti.animate([
        {transform:'translate(0,0)',opacity:1},
        {transform:'translate('+x*.7+'px,-'+(50+Math.random()*115)+'px) rotate(180deg)',offset:.36,opacity:1},
        {transform:'translate('+x+'px,175px) rotate(590deg)',opacity:0}
      ],{duration:850+Math.random()*400,easing:'ease-out'});
      motion.onfinish=()=>confetti.remove();
    }
  }
  const config = get('.lw-config');
  function finish(index:number) {
    if (!busy) return;
    rotation = undefined;
    busy=false;
    config.inert=false;
    angle = angle%360;
    wheel.style.transform='rotate('+angle+'deg)';
    data.history.push(items[index]);
    data.history=data.history.slice(-24);
    save();
    render();
    celebrate();
  }
  spin.onclick = () => {
    if (busy || spin.disabled) return;
    const index=pickIndex(eligible());
    const from=angle;
    angle = landingAngle(angle,index,items.length);
    editing(false);
    busy=true;
    config.inert=true;
    spin.disabled=true;
    get('.lw-spin span').textContent='Đang quay…';
    output.textContent='Chờ một chút…';
    rotation=wheel.animate([{transform:'rotate('+from+'deg)'},{transform:'rotate('+angle+'deg)'}],
      {duration:reduced()?0:3850,easing:'cubic-bezier(.14,.73,.13,1)'});
    rotation.onfinish=()=>finish(index);
  };
  topics.forEach(t=>topic.add(new Option(t.title)));
  topic.onchange=()=>selectTopic(topic.selectedIndex);
  get('.lw-suggest').onclick=()=>selectTopic(pickIndex(topics.map((_,i)=>i).filter(i=>i!==data.topic && i!==topics.length-1)));
  get('.lw-reset').onclick=reset;
  unique.onchange=()=>{data.unique=unique.checked;reset();};
  edit.onclick=()=>editing(Boolean(editor.hidden));
  editor.oninput=()=>{
    data.lists[data.topic]=editor.value;
    reset();
  };
  editor.onkeydown=e=>{
    if (e.key==='Enter' && e.ctrlKey) {e.preventDefault();editing(false);}
  };
  get('.lw-close').onclick=onClose;
  unique.checked=data.unique;
  topic.selectedIndex=data.topic;
  editor.value=data.lists[data.topic];
  editing(!editor.value.trim());
  return {
    el,
    open() {
      el.hidden=false;
      if(!busy) render();
      if (!editor.hidden) editor.focus({preventScroll:true});
    },
    close() {
      el.hidden=true;
      rotation?.finish();
    }
  };
}
