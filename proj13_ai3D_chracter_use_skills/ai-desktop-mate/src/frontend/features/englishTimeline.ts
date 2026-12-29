// Trục thời gian minh họa cách người nói nhìn sự việc, không suy thời từ một từ khóa.
export const subjects = ['I','She','He','We','They','You','Mai','My friends'];
export const actions = [
  ['write','writes','wrote','written','writing','a report','viết báo cáo'],
  ['read','reads','read','read','reading','a novel','đọc tiểu thuyết'],
  ['prepare','prepares','prepared','prepared','preparing','dinner','chuẩn bị bữa tối'],
  ['build','builds','built','built','building','a model','làm mô hình'],
  ['practise','practises','practised','practised','practising','the piano','tập đàn'],
  ['study','studies','studied','studied','studying','English','học tiếng Anh'],
  ['take','takes','took','taken','taking','photos','chụp ảnh'],
  ['make','makes','made','made','making','coffee','pha cà phê'],
  ['draw','draws','drew','drawn','drawing','a map','vẽ bản đồ'],
  ['paint','paints','painted','painted','painting','the room','sơn phòng'],
  ['clean','cleans','cleaned','cleaned','cleaning','the kitchen','dọn bếp'],
  ['edit','edits','edited','edited','editing','a video','dựng video']
];
export const viewpoints = ['Đơn','Tiếp diễn','Hoàn thành','Hoàn thành tiếp diễn'];
export const periods = ['Quá khứ','Hiện tại','Tương lai'];
export const frames = [
  ['yesterday','Sự việc được đặt trong một khoảng thời gian đã kết thúc.','Không dùng hiện tại hoàn thành với mốc đã khép như yesterday.'],
  ['at six yesterday','Nhìn vào giữa quá trình ở một mốc đã qua.','Không kết luận được sự việc đã hoàn tất hay chưa.'],
  ['before the meeting started','Nhìn từ lúc cuộc họp bắt đầu về sự việc trước đó.','Khi before đã làm rõ thứ tự, quá khứ đơn cũng có thể phù hợp.'],
  ['for an hour before the meeting started','Nhấn vào thời lượng tích lũy trước một mốc quá khứ.','Hành động có thể vừa dừng trước mốc ấy.'],
  ['every weekend','Thói quen lặp lại, không nhất thiết đang xảy ra lúc nói.','Với he, she và danh từ số ít, chia động từ chính khi không có trợ động từ.'],
  ['right now','Nhìn vào diễn biến ở hiện tại.','Động từ trạng thái như know thường dùng thì đơn.'],
  ['this week','Nhìn lại kết quả hoặc trải nghiệm trong tuần vẫn còn mở.','Khi chọn một ngày đã qua làm mốc, thường chuyển về quá khứ đơn.'],
  ['for an hour','Quá trình kéo đến hiện tại hoặc vừa dừng và vẫn còn dấu hiệu.','For đo khoảng thời gian. Since chỉ điểm bắt đầu.'],
  ['tomorrow','Người nói dự báo hoặc quyết định về tương lai.','Kế hoạch đã thu xếp cũng có thể diễn đạt bằng hiện tại tiếp diễn.'],
  ['at six tomorrow','Hình dung một thời điểm tương lai ở giữa quá trình.','At six chỉ mốc quan sát, không nhất thiết là giờ bắt đầu.'],
  ['by noon tomorrow','Nhìn từ trưa mai về kết quả có trước hoặc đúng hạn.','By đặt hạn chót. Until mô tả sự kéo dài tới mốc đó.'],
  ['for an hour by noon tomorrow','Tính thời lượng tích lũy đến mốc trưa mai.','Không nhất thiết kết thúc vào đúng trưa.']
];
export function compose(si:number,ai:number,time:number,form:number,customObject?:string) {
  const subject=subjects[si], [base,third,past,part,ing,object]=actions[ai];
  const single=[1,2,6].includes(si), tense=Math.floor(time/4), aspect=time%4;
  const be=tense===0?(single||!si?'was':'were'):tense===1?(single?'is':si?'are':'am'):'be';
  const have=tense===0?'had':tense===1&&single?'has':'have';
  let verb=[base,be+' '+ing,have+' '+part,have+' been '+ing][aspect];
  if (tense===2) verb='will '+verb;
  else if (!aspect) verb=form?(tense===0?'did':single?'does':'do')+' '+base:!tense?past:single?third:base;
  const [aux,...rest]=verb.split(' ');
  const lower=si===0||si===6?subject:subject.toLowerCase();
  const chunks=form===2?[aux[0].toUpperCase()+aux.slice(1),lower,rest.join(' ')]:[subject,form===1?[aux,'not',...rest].join(' '):verb];
  chunks.push(customObject||object,frames[time][0]);
  return {chunks, sentence:chunks.join(' ')+(form===2?'?':'.'), verbIndex:form===2?2:1};
}
export function matchesSample(input:string,word:string) {
  return input.trim().toLowerCase()===word.toLowerCase();
}

// Giữ bổ ngữ người học nhập, chỉ thay cụm động từ. Từ chối dạng chưa nhận diện
// để không ghép mốc thời gian mâu thuẫn hoặc đổi sai trợ động từ.
export function parseTimeline(raw:string){
  const clean=raw.trim().replace(/[.]$/,'').replace(/\s+/g,' ');
  if(!clean||/[?.!,;:]|\b(?:until|since|last|ago|yesterday|tomorrow|today|every|now|already|when|if|before|after|that|and|because|next|by|for|in|at|on)\b/i.test(clean))return;
  const si=subjects.findIndex(s=>clean.toLowerCase().startsWith(s.toLowerCase()+' '));
  if(si<0)return;
  const rest=clean.slice(subjects[si].length+1);
  for(let ai=0;ai<actions.length;ai++){
    const values=actions[ai];
    const candidates=[values[[1,2,6].includes(si)?1:0],values[2]];
    const first=rest.split(' ')[0].toLowerCase();
    const object=rest.slice(first.length+1);
    if(candidates.includes(first)&&/^[a-z]+(?:[ '’-][a-z]+){0,8}$/i.test(object))
      return {si,ai,object,time:first===values[2]&&first!==values[0]?0:4};
  }
}
