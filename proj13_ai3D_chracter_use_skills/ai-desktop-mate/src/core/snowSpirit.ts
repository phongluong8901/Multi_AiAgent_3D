import * as THREE from 'three';

const SNOWMAN_MELT_START_KEY = 'mate_snowman_melt_start_hour';
const SNOWMAN_MELT_END_KEY = 'mate_snowman_melt_end_hour';
const DEFAULT_MELT_START_HOUR = 8; // Bắt đầu tan từ 8:00 sáng
const DEFAULT_MELT_END_HOUR = 24; // Tan hoàn toàn vào cuối ngày (24:00)

function readHourStorage(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = Number(localStorage.getItem(key));
    if (Number.isFinite(raw)) {
      return Math.max(min, Math.min(max, Math.round(raw)));
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

let meltStartHour = readHourStorage(SNOWMAN_MELT_START_KEY, DEFAULT_MELT_START_HOUR, 0, 23);
let meltEndHour = Math.max(
  meltStartHour + 1,
  readHourStorage(SNOWMAN_MELT_END_KEY, DEFAULT_MELT_END_HOUR, 1, 24)
);
let meltScheduleVersion = 0;

export function getSnowmanMeltSchedule(): { startHour: number; endHour: number } {
  return { startHour: meltStartHour, endHour: meltEndHour };
}

export function setSnowmanMeltSchedule(
  startHour: number,
  endHour: number
): { startHour: number; endHour: number } {
  const safeStart = Math.max(0, Math.min(23, Math.round(startHour)));
  const safeEnd = Math.max(safeStart + 1, Math.min(24, Math.round(endHour)));
  meltStartHour = safeStart;
  meltEndHour = safeEnd;
  meltScheduleVersion += 1;
  try {
    localStorage.setItem(SNOWMAN_MELT_START_KEY, String(safeStart));
    localStorage.setItem(SNOWMAN_MELT_END_KEY, String(safeEnd));
  } catch {
    // ignore storage errors
  }
  return { startHour: safeStart, endHour: safeEnd };
}

export function computeSnowmanMeltProgress(
  now: number,
  startHour: number = meltStartHour,
  endHour: number = meltEndHour
): number {
  const local = new Date(now);
  const currentHour = local.getHours() + local.getMinutes() / 60;
  if (currentHour <= startHour) return 0;
  if (currentHour >= endHour) return 1;
  return THREE.MathUtils.clamp((currentHour - startHour) / Math.max(1, endHour - startHour), 0, 1);
}

// Chỉ tạo lưới một lần. Mỗi phút, tính lại bề mặt từ tọa độ gốc để không tích lũy sai số.
function snowMass(parent: THREE.Group, material: THREE.Material) {
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const positions = geo.getAttribute('position');
  const unit = positions.clone();
  const mesh = new THREE.Mesh(geo, material);
  parent.add(mesh);
  return (r: number, y: number, thaw: number) => {
    mesh.position.y = y;
    mesh.visible = r > 0.2;
    if (!mesh.visible) return;
    for (let i = 0; i < positions.count; i++) {
      const u = unit.getX(i), v = unit.getY(i), w = unit.getZ(i);
      const angle = Math.atan2(w, u);
      const lobes = Math.sin(3 * angle + v) + 0.5 * Math.cos(5 * angle - v * 2);
      const skin = (0.012 + 0.058 * thaw) * lobes * (1 - v*v);
      const radius = r * (1 + skin + thaw * Math.max(0,-v) * 0.32);
      const dent = thaw * r * (1 - v*v) * (0.11 + 0.08 * u + 0.048 * lobes);
      positions.setXYZ(i, u * radius, Math.max(y > 0 ? -y : -r, v * r - dent), w * radius);
    }
    positions.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };
}

export class SnowSpirit extends THREE.Group {
  private readonly reshape: (day: number) => void;
  private readonly animateWater: (seconds: number) => void;
  private minute = -1;
  private appliedScheduleVersion = -1;
  constructor(size: number) {
    super();
    this.name = 'snowman';
    this.scale.setScalar(size);
    const material = (color: number) => new THREE.MeshStandardMaterial({color, roughness:0.72});
    const snow = material(0xeaf7ff), ink = material(0x20203e), berry = material(0xde3552);
    const wood = material(0x915337), gold = material(0xffbd52);
    const ice = new THREE.MeshBasicMaterial({color:0x83dff9, transparent:true, opacity:0.81, depthWrite:false});
    const glint = new THREE.MeshBasicMaterial({color:0xe4ffff});
    const piece = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, x=0,y=0,z=0) => {
      const node = new THREE.Mesh(geometry,mat);
      node.position.set(x,y,z);
      parent.add(node);
      return node;
    };
    const group = (parent: THREE.Group) => {
      const g = new THREE.Group();
      parent.add(g);
      return g;
    };
    const ball = (r:number) => new THREE.SphereGeometry(r,12,10);
    const lower = snowMass(this,snow);
    const head = group(this);
    const upper = snowMass(head,snow);
    const hat = group(this);
    piece(hat,new THREE.CylinderGeometry(10.6,10.8,1.5,32),ink);
    piece(hat,new THREE.CylinderGeometry(6.8,7.2,8.5,24),ink,0,4.6);
    piece(hat,new THREE.CylinderGeometry(7.18,7.32,2.2,24),berry,0,2.25);
    piece(hat,ball(1.25),gold,3.8,2.3,6);
    const scarf = group(this);
    piece(scarf,new THREE.TorusGeometry(8.8,2.2,12,36),berry).rotation.x = Math.PI/2;
    const tail = piece(scarf,new THREE.CapsuleGeometry(1.95,7,5,10),berry,5,-4.3,8.6);
    tail.rotation.z = 0.38;
    tail.rotation.x = -0.44;
    const nose = piece(this,new THREE.ConeGeometry(1.9,7,16),material(0xff7929));
    nose.rotation.x = Math.PI/2;
    const sides = [-1,1].map(side => {
      const arm = group(this);
      piece(arm,new THREE.CylinderGeometry(0.66,1,12,8),wood);
      piece(arm,new THREE.CylinderGeometry(0.48,0.64,4.5,8),wood,-side*1.2,4.3).rotation.z = side*0.64;
      const eye = piece(head,ball(1.32),ink);
      piece(eye,ball(.38),glint,-.34,.4,1.12);
      const cheek = piece(head,ball(1.25),material(0xff9c9c));
      const button = piece(this,ball(1.29),ink);
      return {side,arm,eye,cheek,button};
    });
    const water = group(this);
    const shape = new THREE.Shape();
    for (let i=0; i<=72; i++) {
      const a = i*Math.PI/36, radius = 19 + Math.sin(a*3)*1.9 + Math.cos(5*a);
      const x = Math.cos(a)*radius, y = Math.sin(a)*radius*.74;
      if (i) shape.lineTo(x,y); else shape.moveTo(x,y);
    }
    const pool = piece(water,new THREE.ShapeGeometry(shape),ice);
    pool.rotation.x = -Math.PI/2 + .24;
    for (const [x,z,r] of [[10,8,3],[-13,3,2.5],[-8,9,1.35]]) {
      piece(water,ball(1),glint,x,.25+z*.25,z).scale.set(r,.36,.7);
    }
    const drop = piece(this,ball(.78),ice);
    drop.scale.y = 1.4;
    const ripple = piece(this,new THREE.RingGeometry(.8,1,20),glint);
    ripple.rotation.x = -1.15;
    const smooth = (n:number, start:number, end:number) => THREE.MathUtils.smoothstep(n,start,end);
    const mix = THREE.MathUtils.lerp;
    let height = 0, dropSide = 0, melt = 0;
    this.reshape = t => {
      melt = smooth(t,0,.98);
      const r = 14.6 - 10.7 * smooth(t,.02,.98);
      const h = 10.3 - 10.3 * smooth(t,.32,.96);
      const center = r * (1 - melt*.43);
      lower(r,center,melt);
      height = center + r;
      const faceY = height + h*.64 - 1;
      head.position.set(-melt*1.5,faceY,0);
      head.rotation.z = melt*.2;
      upper(h,0,melt*.75);
      const fall = smooth(t,.65,.88);
      hat.rotation.z = -.13 - fall*.47;
      hat.position.set(mix(-1,8,fall),mix(faceY+h*.9,7.1,fall),-1);
      const slip = smooth(t,.42,.82);
      scarf.position.set(-slip*3.6,mix(height-2,2.4,slip),slip*2);
      scarf.rotation.z = .07 + .19*Math.sin(slip*Math.PI);
      tail.rotation.x = -.44 - 1.12*slip;
      // Giữ đầu khăn ở cổ khi phần đuôi trượt dần xuống vũng nước.
      tail.position.set(0, -3.5, 0).applyEuler(tail.rotation);
      tail.position.x += 3.8;
      tail.position.z += 7.8;
      const loose = smooth(t,.62,.78);
      nose.position.set(mix(-melt*1.5,6,loose),mix(faceY,2.7,loose),mix(h+2,9,loose));
      nose.rotation.z = loose*.8;
      nose.rotation.y = loose*1.2;
      for (const {side,arm,eye,cheek,button} of sides) {
        const armFall = smooth(t,.26,.68);
        arm.position.set(side*mix(r,14,armFall),mix(center+6,1.85,armFall),1);
        arm.rotation.z = -side*mix(.84,1.5,armFall);
        eye.position.set(side*h*.36,h*.21,h*.925);
        eye.visible = h > 3;
        cheek.position.set(side*h*.57,-h*.04,h*.80);
        cheek.visible = h > 5;
        const off = smooth(t,.32+side*.08,.6+side*.08);
        button.position.set(side*6.2*off,mix(center+side*3.1,2,off),mix(r*.97,12,off));
      }
      water.visible = t>.04;
      water.position.y = .38;
      water.scale.setScalar(Math.sqrt(melt)*1.22);
      dropSide = -r-1;
    };
    this.animateWater = seconds => {
      const phase = (seconds*.66)%1;
      const active = melt>.46 && melt<.93;
      drop.visible = active && phase<.55;
      ripple.visible = active && phase>=.55;
      if (drop.visible) drop.position.set(dropSide,mix(height*.65,2,(phase/.55)**2),4);
      if (ripple.visible) {
        ripple.position.set(dropSide,1.75,4);
        ripple.scale.setScalar(Math.sin((phase-.55)/.45*Math.PI)*2.25);
      }
    };
    this.updateTime(Date.now(),0);
  }

  updateTime(now:number, seconds:number) {
    const minute = Math.floor(now/60000);
    if (minute !== this.minute || meltScheduleVersion !== this.appliedScheduleVersion) {
      this.minute = minute;
      this.appliedScheduleVersion = meltScheduleVersion;
      this.reshape(computeSnowmanMeltProgress(now));
    }
    this.animateWater(seconds);
  }
}
