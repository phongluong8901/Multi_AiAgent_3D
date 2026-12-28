import type { GrammarLessonItem } from './englishGrammar/types';

// Mỗi tình huống gắn một điểm ngữ pháp với mục đích giao tiếp cụ thể.
// Câu mẫu dùng chung cho nghe, điền từ, hội thoại và phiếu bài tập.
const rows = [
  ['practice-0-0','A1','Tự giới thiệu','Hi, my name is Alex.','Xin chào, mình là Alex.','I [am] interested in biology.','Mình quan tâm đến sinh học.','is|are','I + am + tính từ','Chủ ngữ I đi với am. Interested in diễn tả điều bạn quan tâm.','Giới thiệu bản thân và hỏi người mới gặp về sở thích của họ.','Meet someone new'],
  ['practice-1-0','A1','Hướng dẫn đầu giờ','Please open your books.','Các em mở sách ra nhé.','[Read] the first line aloud, please.','Em hãy đọc to dòng đầu tiên.','Reads|Reading','V nguyên mẫu + bổ ngữ','Câu yêu cầu trực tiếp bắt đầu bằng động từ nguyên mẫu. Please giúp lời đề nghị nhẹ nhàng hơn.','Soạn ba chỉ dẫn ngắn cho hoạt động mở đầu.','Give classroom instructions'],
  ['practice-2-0','A1','Đón đồng nghiệp mới','This is our meeting room.','Đây là phòng họp của chúng ta.','The desks [are] near the window.','Các bàn làm việc ở gần cửa sổ.','is|am','N số nhiều + are','Desks là danh từ số nhiều nên dùng are.','Giới thiệu hai vị trí trong văn phòng cho đồng nghiệp mới.','Welcome a new colleague'],
  ['practice-0-1','A2','Hẹn học nhóm','Our group meets on Fridays.','Nhóm mình gặp nhau vào thứ Sáu hằng tuần.','Can we meet [at] three on Friday?','Mình gặp nhau lúc ba giờ thứ Sáu được không?','on|in','at + giờ, on + ngày','Dùng at trước giờ cụ thể, on trước ngày trong tuần.','Hẹn nhóm một giờ cụ thể và gợi ý địa điểm dự phòng.','Arrange a study session'],
  ['practice-1-1','A2','Chia nhóm trong lớp','There are four groups today.','Hôm nay lớp có bốn nhóm.','Each group [needs] a speaker.','Mỗi nhóm cần một người trình bày.','need|needing','Each + N số ít + V số ít','Each xét riêng từng nhóm nên động từ thêm s ở hiện tại đơn.','Phân vai và cho biết thời gian thảo luận của từng nhóm.','Organise a group activity'],
  ['practice-2-1','A2','Đặt lịch họp','I am free on Tuesday.','Tôi rảnh vào thứ Ba.','Are you available [on] Thursday morning?','Bạn có rảnh sáng thứ Năm không?','at|in','on + ngày + buổi','Khi nêu rõ ngày của một buổi, dùng on thay cho in.','Mời đồng nghiệp họp, ghi rõ ngày giờ và mục đích.','Schedule a meeting'],
  ['practice-0-2','B1','Xin gia hạn bài tập','I have been ill since Monday.','Em bị ốm từ thứ Hai đến nay.','Would it be possible [to submit] my report on Friday?','Em có thể nộp báo cáo vào thứ Sáu được không ạ?','submit|submitting','Would it be possible + to V?','Sau possible, dùng động từ nguyên mẫu có to để nói rõ đề nghị.','Viết email cho giảng viên, nêu lý do và đề xuất hạn nộp mới.','Ask a lecturer for an extension'],
  ['practice-1-2','B1','Kiểm tra mức độ hiểu','Let us check the instructions together.','Chúng ta cùng kiểm tra lại hướng dẫn nhé.','Can you tell me what we [do] next?','Em có thể nói xem tiếp theo chúng ta làm gì không?','do we do|doing','Can you tell me + wh-word + S + V?','Câu hỏi gián tiếp giữ trật tự trần thuật. Không đảo trợ động từ lần nữa.','Viết ba câu hỏi kiểm tra xem học viên đã hiểu nhiệm vụ chưa.','Check student understanding'],
  ['practice-2-2','B1','Cập nhật tiến độ','We finished the first draft yesterday.','Hôm qua chúng tôi đã hoàn thành bản nháp đầu tiên.','We [have received] three replies so far.','Đến nay chúng tôi đã nhận được ba phản hồi.','received yesterday|has received','S + have/has + V3 + so far','So far nối quá khứ với hiện tại. We đi với have.','Viết cập nhật tiến độ gồm việc đã xong, vướng mắc và bước tiếp theo.','Give a project update'],
  ['practice-0-3','B2','Trình bày dữ liệu','Attendance rose from 60% to 75%.','Tỷ lệ tham dự tăng từ 60% lên 75%.','Attendance increased [by] 15 percentage points.','Tỷ lệ tham dự tăng 15 điểm phần trăm.','to|at','increase by + mức tăng','By chỉ phần chênh lệch. To chỉ giá trị cuối. Chênh lệch ở đây là 15 điểm phần trăm.','Tóm tắt một biểu đồ và phân biệt mức tăng với giá trị cuối.','Present survey findings'],
  ['practice-1-3','B2','Phản hồi bài viết','Your examples support the main idea.','Các ví dụ của em làm rõ ý chính.','I suggest [adding] a clearer conclusion.','Thầy cô đề nghị em thêm phần kết rõ hơn.','to add|add','suggest + V-ing','Khi theo sau suggest trực tiếp bằng một hoạt động, dùng V-ing.','Nhận xét một bài viết, nêu điểm mạnh và một cách cải thiện cụ thể.','Give constructive feedback'],
  ['practice-2-3','B2','Theo dõi sau cuộc họp','Thank you for sharing the revised timeline.','Cảm ơn bạn đã chia sẻ lịch trình điều chỉnh.','I look forward to [receiving] your confirmation.','Tôi mong nhận được xác nhận của bạn.','receive|received','look forward to + V-ing','To trong cụm này là giới từ nên đi với danh từ hoặc V-ing.','Viết email sau cuộc họp, xác nhận người phụ trách và hạn xử lý.','Follow up after a client meeting'],
  ['practice-0-4','C1','Phản biện nghiên cứu','The study draws on a single campus.','Nghiên cứu chỉ lấy dữ liệu từ một cơ sở đào tạo.','The results should [be interpreted] with caution.','Cần thận trọng khi diễn giải kết quả.','interpret|being interpreted','should + be + V3','Results là đối tượng được diễn giải nên cần dạng bị động sau should.','Viết phản biện nêu giới hạn mẫu và hướng kiểm chứng tiếp theo.','Peer review a research paper'],
  ['practice-1-4','C1','Điều chỉnh giáo án','Some learners needed more time.','Một số học viên cần nhiều thời gian hơn.','Had I known earlier, I [would have adjusted] the pace.','Nếu biết sớm hơn, tôi đã điều chỉnh tốc độ dạy.','will adjust|would adjust','Had + S + V3, S + would have + V3','Đảo ngữ thay cho if trong điều kiện trái thực tế ở quá khứ.','Viết nhật ký sau tiết dạy và nêu một thay đổi nếu được dạy lại.','Reflect on a lesson with a colleague'],
  ['practice-2-4','C1','Đàm phán phạm vi','We can deliver the first phase in June.','Chúng tôi có thể bàn giao giai đoạn đầu vào tháng Sáu.','We can proceed provided that both parties [agree] on the scope.','Chúng ta có thể tiếp tục với điều kiện hai bên thống nhất phạm vi.','agrees|agreeing','provided that + S + V','Provided that đặt điều kiện. Both parties là chủ ngữ số nhiều.','Đề xuất phương án bàn giao theo giai đoạn kèm điều kiện rõ ràng.','Negotiate project scope'],
  ['practice-0-5','C2','Bảo vệ luận điểm','The sample was small, but the pattern persisted.','Mẫu tuy nhỏ nhưng xu hướng vẫn lặp lại.','Small [though] the sample was, the trend was consistent.','Dù mẫu nhỏ, xu hướng vẫn nhất quán.','despite|however','Adjective + though + S + V','Đưa tính từ lên trước though để nhấn mạnh điều được nhượng bộ. Despite cần cụm danh từ.','Viết đoạn bảo vệ kết luận trước hai phản biện về phương pháp.','Defend a thesis at a seminar'],
  ['practice-1-5','C2','Thảo luận tiêu chí chấm','Teachers need a shared standard.','Giáo viên cần một chuẩn chung.','It is essential that each assessor [apply] the same criteria.','Điều cốt yếu là mỗi giám khảo áp dụng cùng tiêu chí.','applying|to apply','It is essential that + S + V nguyên mẫu','Trong giả định thức chỉ yêu cầu, động từ giữ nguyên dạng kể cả với chủ ngữ số ít.','Soạn đề xuất chuẩn hóa cách chấm và giải thích ngoại lệ.','Moderate assessment standards'],
  ['practice-2-5','C2','Giải trình quyết định','The figures were revised after the review.','Các số liệu được điều chỉnh sau đợt rà soát.','Only after the review [did we identify] the discrepancy.','Chỉ sau khi rà soát chúng tôi mới phát hiện chênh lệch.','we identified|we did identify','Only after … + trợ động từ + S + V','Khi trạng ngữ hạn định đứng đầu, đảo trợ động từ ở mệnh đề chính.','Viết bản giải trình cho lãnh đạo, tách dữ kiện khỏi suy luận và đề xuất hành động.','Brief the leadership team'],
];

export const library = rows.map(([id,level,title,intro,translation,gap,meaning,distractors,structure,why,task,scenario],i)=>{
  const answer = gap.match(/\[(.+?)\]/)![1];
  const sample = gap.replace('['+answer+']',answer);
  const prompt = gap.replace('['+answer+']','______');
  const options = distractors.split('|');
  const answerIndex = (i+Math.floor(i/3))%3;
  options.splice(answerIndex,0,answer);
  return { id,level,title,intro,translation,prompt,sample,answer,options,answerIndex,meaning,structure,why,task,scenario };
});

export const appliedLessons: GrammarLessonItem[] = library.map((p,i)=>{
  const meanings = [library[(i+3)%library.length].meaning,library[(i+12)%library.length].meaning];
  const pos = (p.answerIndex+1)%3;
  meanings.splice(pos,0,p.meaning);
  return {
    id:p.id, category:'writing_exam',level:p.level.startsWith('A')?'A1-A2':p.level.startsWith('B')?'B1-B2':'C1-C2',order:51+i,
    title:p.title,subtitle:p.scenario,textbookRef:'English Studio',
    studyMethod:['Nghe câu dẫn và đọc nhại câu mẫu.',p.task],
    coreFormulas:[{label:p.title,structure:p.structure,exampleEn:p.sample,exampleVi:p.meaning}],
    usageRules:[{rule:p.why,exampleEn:p.sample,exampleVi:p.meaning}],
    signalWords:[p.answer],
    commonMistakes:p.options.filter(opt=>opt!==p.answer).map(opt=>({wrong:p.prompt.replace('______',opt),right:p.sample,reason:p.why})),
    quickDrills:[{prompt:p.prompt,options:p.options,answerIndex:p.answerIndex,explanationVi:p.why},
      {prompt:'Chọn nghĩa phù hợp · '+p.sample,options:meanings,answerIndex:pos,explanationVi:p.meaning+' '+p.why}]
  };
});
