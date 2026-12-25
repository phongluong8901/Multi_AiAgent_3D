export function organizeDock(dock: HTMLElement, refresh: () => void, play: () => void) {
  if (dock.querySelector('.dock-extra')) return;
  const get = (key: string) => dock.querySelector<HTMLButtonElement>('#dock-btn-' + key)!;
  const left = dock.querySelector<HTMLElement>('.dock-wing-left')!;
  const right = dock.querySelector<HTMLElement>('.dock-wing-right')!;
  const extra = document.createElement('div');
  extra.className = 'dock-extra';
  extra.id = 'dock-extra';
  dock.append(extra);
  const make = (title: string, shape: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dock-btn';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + shape + '</svg>';
    return b;
  };
  const wheel = make('Vòng quay may mắn', '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M6 6l12 12M6 18L18 6"/>');
  wheel.id = 'dock-btn-wheel';
  wheel.addEventListener('click', play);
  const study = make('Học','<path d="M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7"/>');
  study.id = 'dock-btn-study';
  const games = make('Trò chơi','<path d="M7 6h10q4 0 5 11-1 5-6-1H8q-5 6-6 1Q3 6 7 6zM6 11h4M8 9v4m7-1h.1m2.9-2h.1"/>');
  games.id = 'dock-btn-games';
  const chat = get('chat'), studio = get('studio'), edge = get('edge-peek'), rollers = get('rollers');
  edge.innerHTML = make(edge.title, '<path d="M21 3v18M2 12q5 2 7-1a5 5 0 1 1 9-3l2 2-3 1q2 9-7 9-7 0-8-8z" fill="#fcd34d" stroke="#d48115"/><circle cx="15" cy="7" r=".6" stroke="#182338"/>').innerHTML;
  for (const [key, title] of Object.entries({
    left:'Dashboard',anim:'Quản lý hoạt ảnh', 'pc-control':'Điều khiển máy tính',
    'live-web':'Live Web Studio', 'slam':'SLAM', english:'Tiếng Anh', 'master-math':'Toán',
    books:'Sách & Sách nói',
    tarot:'Tarot',p2p:'Đấu hai máy',map:'Bản đồ','voice-siri':'Giọng nói · Ctrl+Space'
  })) {
    get(key).title = title;
    get(key).setAttribute('aria-label', title);
  }
  const groups: [HTMLButtonElement, HTMLButtonElement[]][] = [
    [chat, [get('voice-siri')]],
    [studio, ['pc-control','left','anim','slam','live-web'].map(get)],
    [study, [get('english'),get('master-math'),get('books')]],
    [games, [get('tarot'),get('p2p'),wheel]]
  ];
  const names:Record<string,string> = {
    'voice-siri':'Giọng nói', 'pc-control':'Máy tính', left:'Dashboard', anim:'Hoạt ảnh',
    slam:'SLAM','live-web':'Live Web', english:'Tiếng Anh','master-math':'Toán',books:'Sách & Nói',
    tarot:'Tarot',p2p:'Đấu đôi',wheel:'Vòng quay'
  };
  extra.setAttribute('role','group');
  let selected: HTMLButtonElement | null = null;
  function select(btn: HTMLButtonElement | null) {
    selected = btn;
    for (const [key, items] of groups) {
      key.setAttribute('aria-expanded', String(btn === key));
      for (const item of items) item.hidden = key !== btn;
    }
    extra.hidden = !btn;
    if (btn) {
      extra.setAttribute('aria-label',btn.title);
      const center=btn.offsetLeft+btn.offsetWidth/2 + (btn.offsetParent===dock ? 0 : btn.parentElement!.offsetLeft);
      extra.dataset.center=String(center);
    }
    refresh();
  }
  for (const [btn, items] of groups) {
    for (const item of items) {
      const label=document.createElement('span');
      label.className='dock-caption';
      label.textContent=names[item.id.slice(9)];
      item.append(label);
    }
    extra.append(...items);
    btn.setAttribute('aria-controls', extra.id);
    btn.addEventListener('click', () => select(selected === btn ? null : btn));
  }
  extra.addEventListener('click', e => {
    if ((e.target as Element).closest('button')) select(null);
  });
  for (const button of [get('map'),edge,rollers].filter(Boolean)) button.addEventListener('click',()=>select(null));
  left.replaceChildren(chat,studio,study);
  right.replaceChildren(...[get('map'),edge,rollers,games].filter(Boolean));
  chat.title = 'Chat nhanh và giọng nói';
  studio.title = 'Cài đặt và công cụ';
  select(null);
  new MutationObserver(() => {
    if (selected && !dock.classList.contains('is-expanded')) select(null);
  }).observe(dock,{attributes:true,attributeFilter:['class']});
}
