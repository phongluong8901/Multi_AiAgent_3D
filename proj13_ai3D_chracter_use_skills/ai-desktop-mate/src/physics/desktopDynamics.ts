/** Vận tốc cũ của desktop là px/nhịp 60 Hz. Đổi sang px/s tại biên mô phỏng. */
export const HZ = 60;
export const defaults = { gravity: 0.68, bounceFactor: 0.42, bodyMass: 1, airDrag: 0.48, drivePower: 1 };
export type Dynamics = typeof defaults;
export type Gear = { pack: boolean; boots: boolean; wings: boolean; rotor: boolean; umbrella?: boolean };
export type Motion = { posX:number; posY:number; velX:number; velY:number };

export function clamp(v:number, low:number, high:number) {
  return Math.min(high, Math.max(low, v));
}

export function newDrive() {
  return { time:0, phase:0, rpm:0, wingLoad:0, pitch:0, pack:0, boots:0 };
}
export type Drive = ReturnType<typeof newDrive>;

// Nghiệm chính xác của dv/dt = a - k v, kể cả khi không có lực cản.
function travel(dt:number, k:number) {
  return k > 1e-7 ? -Math.expm1(-k * dt) / k : dt;
}
function drop(dt:number, k:number, g:number) {
  return k > 1e-7 ? g * (dt - travel(dt,k)) / k : 0.5 * g * dt * dt;
}

export function launchVelocity(dx:number, dy:number, seconds:number, settings:Dynamics) {
  const k = settings.airDrag / settings.bodyMass;
  const scale = HZ * travel(seconds, k);
  return { x:dx / scale, y:(dy - drop(seconds,k,settings.gravity*HZ*HZ)) / scale };
}

export function advanceFall(body:Motion, settings:Dynamics, dt:number) {
  const k = settings.airDrag / settings.bodyMass;
  const g = settings.gravity * HZ * HZ;
  const t = travel(dt,k);
  body.posX += body.velX * HZ * t;
  body.posY += body.velY * HZ * t + drop(dt,k,g);
  body.velX *= 1 - k*t;
  body.velY += (g/HZ - k*body.velY) * t;
}

// Tính giao với sàn bên trong bước thời gian, tránh dùng vận tốc sau khi xuyên sàn.
export function floorContact(startY:number, startVy:number, floor:number, dt:number, settings:Dynamics) {
  const k = settings.airDrag / settings.bodyMass;
  const g = settings.gravity * HZ * HZ;
  let lo=0, hi=dt;
  for (let i=0; i<16; i++) {
    const mid=(lo+hi)/2;
    if (startY + startVy*HZ*travel(mid,k) + drop(mid,k,g) < floor) lo=mid;
    else hi=mid;
  }
  const impact=Math.max(0,startVy+(g/HZ-k*startVy)*travel(hi,k));
  const rebound=impact*settings.bounceFactor;
  // Bỏ qua cú nảy thấp hơn khoảng 1,5 px để không rung khi nghỉ.
  return { impact, rebound:rebound*rebound > 3*settings.gravity ? rebound : 0, remaining:dt-hi };
}

// Năng lực động cơ giới hạn gia tốc của bộ điều khiển bay tới cửa sổ.
export function poweredAcceleration(command:number, settings:Dynamics) {
  const g = settings.gravity * HZ * HZ;
  const capacity = 5400 * settings.drivePower / settings.bodyMass;
  const thrust = clamp(g-command,0,capacity);
  return { acceleration:g-thrust, throttle:1.4*thrust/capacity };
}

/** Tích phân theo giây, trục Y dương hướng xuống. Các phụ kiện chia tải khi cùng hoạt động. */
export function advanceGlide(body:Motion, drive:Drive, gear:Gear, settings:Dynamics,
                             direction:number, surface:number, seconds:number) {
  const g=settings.gravity*HZ*HZ;
  const k=settings.airDrag/settings.bodyMass;
  const strength=settings.drivePower/settings.bodyMass;
  const count=Math.max(1,Math.ceil(seconds*120));
  const dt=seconds/count;
  const packCap=gear.pack ? 5000*strength : 0;
  const bootCap=gear.boots ? 5400*strength : 0;
  const rotorCap=gear.rotor ? 3900*strength : 0;
  const wingCap=gear.wings ? 3700*strength : 0;
  const passive = !gear.rotor && !gear.pack && !gear.boots;
  const total=packCap+bootCap+rotorCap+wingCap;
  for (let i=0;i<count;i++) {
    drive.time+=dt;
    const vx=body.velX*HZ, vy=body.velY*HZ;
    const altitude=Math.max(0,surface-body.posY);
    const flare=1-clamp(altitude/155,0,1);
    const cruise=gear.pack ? clamp((2.65-drive.time)/1.3,0,1) : 0;
    const sink=gear.boots ? 152 : gear.pack ? 175 : gear.wings && gear.rotor ? 74 : gear.rotor ? 102 : 120;
    const targetVy=(sink*(1-0.72*flare))*(1-cruise) - cruise*32;
    const demand=clamp((g+(vy-targetVy)*8-k*vy)/Math.max(1,total),0,1);
    // Cánh quạt cần thời gian lên vòng tua, lực nâng tỉ lệ bình phương tốc độ quay.
    drive.rpm+=(Math.sqrt(demand)-drive.rpm)*(-Math.expm1(-dt/0.105));
    drive.wingLoad+=(demand-drive.wingLoad)*(-Math.expm1(-dt/0.055));
    drive.phase=(drive.phase+dt*(15+14*drive.wingLoad))%(2*Math.PI);
    const stroke=1-0.65*Math.cos(drive.phase);
    const lift=rotorCap*drive.rpm**2 + wingCap*drive.wingLoad*stroke;
    const vertical=packCap*demand;
    const forward=direction*cruise*640;
    // Vectơ phản lực không vượt lực đẩy tối đa của ba lô.
    const budget=Math.sqrt(Math.max(0,packCap**2-vertical**2));
    const horizontal=clamp((forward-vx)*4.5,-budget,budget);
    drive.pitch=Math.atan2(Math.abs(horizontal),vertical);
    drive.pack=packCap ? 1.4*Math.hypot(horizontal,vertical)/packCap : 0;
    drive.boots=gear.boots ? 1.4*demand : 0;
    const steer=gear.pack ? 0 : gear.boots ? -vx*5*demand : -vx*(gear.wings ? 1.6 : 2.2);
    const ax=horizontal+steer-k*vx;
    // Landing gear dissipates downward momentum and cannot propel a takeoff.
    const drag = gear.umbrella && vy > 0 ? (vy / 110) ** 2 * g / settings.bodyMass : 0;
    const rawAy = g-lift-vertical-bootCap*demand-k*vy-drag;
    const ay = passive || drag > 0 ? Math.max(rawAy, -Math.max(0, vy)/Math.max(dt, 1e-6)) : rawAy;
    body.posX+=(vx+ax*dt*0.5)*dt;
    body.posY+=(vy+ay*dt*0.5)*dt;
    body.velX=(vx+ax*dt)/HZ;
    body.velY=(vy+ay*dt)/HZ;
  }
}
