import { invoke } from '@tauri-apps/api/core';
import type { PackExecResult } from '../../../core/types';
import type { MathStepProblem } from './mathStepSolverEngine';

export async function mathMcp<T>(method:string, args:Record<string,unknown>):Promise<T> {
  const reply=await invoke<PackExecResult>('pack_execute_skill',{
    toolName:'mcp_math__math_'+method,argsJson:JSON.stringify(args),
  });
  if (!reply.ok) throw Error(reply.summary_text || 'Không gọi được MCP Math.');
  const data=JSON.parse(reply.data_json);
  const value=typeof data==='string'? JSON.parse(data):data;
  if (value.error) throw Error(value.error);
  return value as T;
}

type Attempt = {event_id:string;topic:string;problem:string;passed:boolean;seconds:number;hints:number;time:number};
const key='mate.math.attempts.v2';
const queueKey=key+'.queue';
function read(k:string):Attempt[] {
  try {
    const data=JSON.parse(localStorage.getItem(k)||'[]');
    return Array.isArray(data)?data:[];
  } catch {return [];}
}
function put(k:string,rows:Attempt[]) {
  try {localStorage.setItem(k,JSON.stringify(rows.slice(-2000)));} catch { /* Chế độ riêng tư */ }
}
let syncing:Promise<void>|undefined;
async function flushAttempts(){
  // Lấy lại hàng đợi sau mỗi lần ghi vì nộp đề có thể bổ sung nhiều lượt liên tiếp.
  for(let i=0;i<30;i++){
    const row=read(queueKey)[0];
    if(!row)return;
    const {event_id,topic,problem,passed,seconds,hints,time}=row;
    await mathMcp('record_attempt',{event_id,topic,problem,passed,seconds,hints,recorded_at:Math.floor(time/1000)});
    const rest=read(queueKey).filter(r=>r.event_id!==event_id);
    put(queueKey,rest);
    if(read(queueKey)[0]?.event_id===event_id)return;
  }
}
export function syncStudy():Promise<void>{
  if(!syncing){
    syncing=flushAttempts().catch(()=>{ /* Thử lại khi MCP hoạt động. */ }).finally(()=>{syncing=undefined;});
  }
  return syncing;
}
export function recordPractice(p:Pick<MathStepProblem,'id'|'linkedTopic'|'category'>,passed:boolean,start:number,hints:number) {
  const time=Date.now();
  const entry:Attempt={event_id:crypto.randomUUID(),topic:p.linkedTopic||p.category,problem:p.id,passed,
    seconds:Math.max(0,Math.min(86400,Math.round((time-start)/1000))),hints:Math.min(3,hints),time};
  put(key,[...read(key),entry]);
  put(queueKey,[...read(queueKey),entry]);
  void syncStudy();
}
export function studyStats() {
  const recent=read(key).filter(a=>a.time>Date.now()-30*86400000);
  const groups=new Map<string,{topic:string;correct:number;total:number;last:number}>();
  for(const item of recent){
    const g=groups.get(item.topic)||{topic:item.topic,correct:0,total:0,last:0};
    g.total++;g.correct+=Number(item.passed);g.last=item.time;groups.set(item.topic,g);
  }
  return {recent,pending:read(queueKey).length,groups:[...groups.values()].sort((a,b)=>a.correct/a.total-b.correct/b.total||a.last-b.last)};
}

