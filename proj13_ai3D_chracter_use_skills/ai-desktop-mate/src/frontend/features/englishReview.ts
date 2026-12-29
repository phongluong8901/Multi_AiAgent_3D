import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';
import { invoke } from '@tauri-apps/api/core';
export type Attempt = { day:string; skill:string; target:string; ok:boolean; answer:string };
export type Review = Attempt & { card?:Card; due:string; step:number; errors:number; updated:number };
const key='english.studio.review.v1';
const engine=fsrs({enable_fuzz:false,enable_short_term:false});
const when=(day:string)=>new Date(day+'T12:00:00Z');
export function adaptive(){
  try{return localStorage.getItem(key+'.algorithm')!=='classic';}catch{return false;}
}
export function setAdaptive(on:boolean){
  localStorage.setItem(key+'.algorithm',on?'fsrs':'classic');
}
export function retention(r:Review,day:string){
  if(!r.card)return 0;
  return engine.get_retrievability(r.card,when(day),false);
}
let rows:Review[]=[];
let synced=false;
let pending=Promise.resolve();
function parse(raw:string) {
  const data:unknown=JSON.parse(raw);
  if(!Array.isArray(data)) return [];
  return data.filter((r):r is Review=>r && typeof r.ok==='boolean' && Number.isFinite(r.updated)
    && Number.isInteger(r.step) && Number.isInteger(r.errors)
    && ['day','due','skill','target','answer'].every(k=>typeof r[k]==='string'));
}
function restore(raw:string) {
  const list=new Map<string,Review>();
  for(const r of [...rows,...parse(raw)].sort((a,b)=>b.updated-a.updated)){
    const id=JSON.stringify([r.skill,r.target]);
    if(!list.has(id)) list.set(id,r);
  }
  rows=Array.from(list.values()).slice(0,1000);
}
function persist(){
  const payload=JSON.stringify(rows);
  try{ localStorage.setItem(key,payload); }catch{ /* SQLite vẫn có thể ghi. */ }
  if(synced) pending=pending.then(async()=>{
    await invoke('english_lab_memory',{payload});
  }).catch(()=>{ synced=false; });
}
export async function restoreReviews(history:Attempt[]){
  let cached:string|null=null;
  try{cached=localStorage.getItem(key);restore(cached||'[]');}catch{ /* Khôi phục từ SQLite. */ }
  if(!cached&&!rows.length)for(const a of history.slice().reverse())schedule(a,false);
  try {
    const raw=await invoke<string>('english_lab_memory',{payload:null});
    if(typeof raw!=='string')return;
    restore(raw);
    synced=true;
    if(JSON.stringify(rows)!==raw && (cached||history.length))persist();
    else try{ localStorage.setItem(key,JSON.stringify(rows)); }catch{ /* Khôi phục từ SQLite. */ }
  }catch{ /* Bản web vẫn dùng bộ nhớ cục bộ. */ }
}
export function offsetDay(day:string,delta:number){
  const date=new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
}
// Một lần sửa đúng trong cùng ngày không được bỏ qua cả ba mốc.
export function schedule(item:Attempt,save=true) {
  const i=rows.findIndex(r=>r.skill===item.skill && r.target===item.target);
  if(i<0 && item.ok)return;
  const old=rows[i];
  if(item.ok && old.ok && old.due>item.day)return;
  if(old)rows.splice(i,1);
  const step=item.ok?Math.min(4,old.step+1):0;
  if(adaptive()){
    const now=when(item.day);
    const card=engine.next(old?.card||createEmptyCard(now),now,item.ok?Rating.Good:Rating.Again).card;
    // Lỗi mới xuất hiện ngay trong hàng chờ. Sau khi sửa đúng mới hẹn lại theo FSRS.
    rows.unshift({...item,step,card,errors:(old?.errors||0)+Number(!item.ok),
      due:item.ok?card.due.toISOString().slice(0,10):item.day,updated:save?Date.now():now.getTime()});
  }else if(step<=3)rows.unshift({...item,step,errors:(old?.errors||0)+Number(!item.ok),
    due:offsetDay(item.day,[0,1,3,7][step]),updated:save?Date.now():Date.parse(item.day)});
  rows.length=Math.min(rows.length,1000);
  if(save)persist();
}
export function reviewList(){
  return rows.slice().sort((a,b)=>a.due.localeCompare(b.due)||b.errors-a.errors);
}
export function calendar(history:Attempt[],day:string){
  const grid=Array.from({length:35},(_,i)=>{
    const d=offsetDay(day,i-34),n=history.filter(a=>a.day===d).length;
    return '<span data-intensity="'+Math.min(4,Math.ceil(n/3))+'" title="'+d+' · '+n+' lượt"></span>';
  });
  return '<div class="el-calendar" aria-label="Hoạt động 35 ngày">'+grid.join('')+'</div>';
}
