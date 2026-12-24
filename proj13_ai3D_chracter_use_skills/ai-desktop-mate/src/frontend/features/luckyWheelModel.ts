export const topics = [
  {title:'Hôm nay ăn gì?', items:['Phở bò','Cơm tấm','Bún chả','Mì Quảng','Bánh mì','Cơm gà','Bún bò','Bánh cuốn']},
  {title:'Uống gì nhỉ?', items:['Trà đào','Cà phê sữa','Trà sữa','Sinh tố','Nước cam','Matcha']},
  {title:'Đi đâu chơi?', items:['Rạp phim','Công viên','Hồ bơi','Dạo phố','Bảo tàng','Nhà sách']},
  {title:'Tối nay làm gì?', items:['Đọc sách','Vẽ tranh','Nấu ăn','Xem phim','Đi bộ','Chơi game']},
  {title:'Nghỉ 5 phút', items:['Giãn cơ','Nghe nhạc','Uống nước','Đi dạo','Nhìn ra xa','Hít thở']},
  {title:'Tự tạo', items:[]},
];

export const colors = ['#ae99ff','#ffcd79','#84dfc6','#ff99ab','#91c6ff','#ffd993','#c6a6ff','#91e1da','#ffab89'];
export const colorAt = (i:number,n:number) => colors[i===n-1 && i%colors.length===0 ? 3 : i%colors.length];
export const limit = 24;
export function parseEntries(lines:string) {
  const seen = new Set<string>();
  const entries:string[] = [];
  for (const line of lines.split(/\r?\n/)) {
    const name = line.trim().normalize('NFC');
    const key = name.toLocaleLowerCase('vi');
    if (!name || seen.has(key)) continue;
    seen.add(key);
    entries.push(name);
  }
  return entries;
}

export function pickIndex(indices:number[]) {
  if (!indices.length) throw Error('Danh sách trống');
  const range = 2**32;
  const random = new Uint32Array(1);
  do { crypto.getRandomValues(random); } while (random[0] >= range - range % indices.length);
  return indices[random[0] % indices.length];
}

// Con trỏ cố định ở 12 giờ, tâm ô đầu tiên ở góc 0.
export function landingAngle(current:number, index:number, count:number) {
  return current + 5*360 + ((360-index*360/count-current%360+360)%360);
}

export function drawWheel(canvas:HTMLCanvasElement, items:string[], removed:Set<number>) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const n = items.length;
  ctx.resetTransform();
  ctx.clearRect(0,0,1080,1080);
  ctx.translate(540,540);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0,0,538,0,2*Math.PI);
  ctx.fill();
  const step = 2*Math.PI / n;
  for(let i=0;i<n;i++) {
    ctx.save();
    const angle = -Math.PI/2+i*step;
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.arc(0,0,536,-step/2,step/2);
    ctx.closePath();
    const c = colorAt(i,n);
    const color = ctx.createRadialGradient(0,0,125,0,0,540);
    color.addColorStop(0,c);
    color.addColorStop(.85,c);
    color.addColorStop(1,c+'d8');
    ctx.fillStyle = removed.has(i) ? '#413d54' : color;
    ctx.fill();
    ctx.strokeStyle = '#f8f9ff';
    ctx.lineWidth=5;
    ctx.stroke();
    ctx.fillStyle = removed.has(i) ? '#948fa8' : '#211c36';
    const fontSize = Math.min(45,Math.floor(945/n));
    ctx.font = '700 '+fontSize+'px "Segoe UI",system-ui,sans-serif';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.translate(330,0);
    if (Math.cos(angle)<-0.001) ctx.rotate(Math.PI);
    const label = Array.from(items[i]);
    const short = label.length>16 ? label.slice(0,15).join('')+'…' : items[i];
    ctx.fillText(short,0,0,316);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0,0,508,0,Math.PI*2);
  ctx.strokeStyle = '#ffffff52';
  ctx.lineWidth=3;
  ctx.stroke();
  for (let i=0;i<n;i++) {
    const a=(i+.5)*step;
    ctx.beginPath();
    ctx.arc(509*Math.sin(a),-509*Math.cos(a),10,0,Math.PI*2);
    ctx.fillStyle='#ffffff';
    ctx.fill();
    ctx.strokeStyle='#ffffff';
    ctx.lineWidth=4;
    ctx.stroke();
  }
}
