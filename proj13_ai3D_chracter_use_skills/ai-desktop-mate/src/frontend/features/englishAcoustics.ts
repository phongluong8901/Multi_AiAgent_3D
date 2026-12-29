// Vẽ từ mẫu PCM thật của bản thu. Cao độ chỉ hiển thị cho khung có tính tuần hoàn rõ.
export function pitch(samples:Float32Array,rate:number){
  let best=0,period=0;
  for(let lag=Math.floor(rate/420);lag<=rate/75;lag++){
    let xy=0,xx=0,yy=0;
    for(let i=0;i<samples.length-lag;i++){
      const x=samples[i],y=samples[i+lag];
      xy+=x*y;xx+=x*x;yy+=y*y;
    }
    const match=2*xy/(xx+yy||1);
    if(xx>.02 && match>best+.001){best=match;period=lag;}
  }
  return best>.65?Math.round(rate/period):0;
}
export async function analyseRecording(blob:Blob,root:HTMLElement){
  const tag=String(Date.now());
  root.dataset.tag=tag;
  root.textContent='Đang đọc tín hiệu…';
  try {
    const offline=new OfflineAudioContext(1,1,12000);
    const audio=await offline.decodeAudioData(await blob.arrayBuffer());
    if(root.dataset.tag!==tag)return;
    const samples=audio.getChannelData(0),n=samples.length;
    const canvas=document.createElement('canvas');
    canvas.width=900;canvas.height=240;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#0b1932';ctx.fillRect(0,0,900,240);
    let last=0,peak=0;
    for(let x=0;x<900;x+=5){
      const pos=Math.floor(x*n/900);
      const chunk=samples.subarray(pos,pos+512);
      let high=0;
      for(const v of chunk)high=Math.max(high,Math.abs(v));
      ctx.fillStyle='#68dacb';ctx.fillRect(x,63-60*high,4,1+120*high);
      const hz=pitch(chunk,12000);
      if(hz){ctx.fillStyle='#ffcb86';ctx.fillRect(x,119-hz*.24,5,4);}
      if(high>peak){peak=high;last=pos;}
    }
    const frame=samples.subarray(last,last+512);
    for(let j=0;j<128;j++){
      let a=0,b=0;
      for(let i=0;i<frame.length;i++){
        const v=frame[i]*(.5-.5*Math.cos(2*Math.PI*i/511)),angle=i*j*Math.PI/256;
        a+=v*Math.cos(angle);b+=v*Math.sin(angle);
      }
      const h=Math.min(88,Math.log1p(Math.hypot(a,b))*20);
      ctx.fillStyle='#97a9ff';ctx.fillRect(j*7,232-h,5,h);
    }
    const caption=document.createElement('small');
    caption.textContent=audio.duration.toFixed(1)+' giây · Sóng âm màu xanh, cao độ ước tính màu cam (75–420 Hz). Phổ 0–3 kHz ở đoạn có biên độ lớn nhất. Dùng để tự so sánh, không chấm âm vị.';
    root.replaceChildren(canvas,caption);
  }catch{if(root.dataset.tag===tag)root.textContent='Máy chưa hỗ trợ phân tích định dạng thu này.';}
}
