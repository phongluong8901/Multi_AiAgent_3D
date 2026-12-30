import type { GrammarLessonItem } from './types';
import {focusByRow} from './formulaFocus';
import type {Comparison} from './usageContrasts';

// Đối chiếu theo từng dòng trong giáo trình cũ, giữ nguyên thứ tự công thức và chỉ số ôn.
const contexts:Record<string,[example:string,meaning:string,note:string][]>={
  'gr-roadmap-method': [
    ["[Yesterday] she wrote quietly at home.","Hôm qua cô viết lặng lẽ ở nhà.","Đưa thời gian lên đầu để dựng bối cảnh."],
    ["She [looked at] the chart.","Cô nhìn biểu đồ.","Look at chỉ hành động, look + Adj mô tả vẻ ngoài."],
    ["[Who chose] this topic?","Ai chọn đề tài này?","Hỏi chủ ngữ thường không dùng did."],
  ],
  'gr-tenses-present': [
    ["Water [is boiling] in the kettle.","Nước trong ấm đang sôi.","Phân biệt hiện tượng trước mắt với tính chất chung."],
    ["The course [starts] tomorrow.","Khóa học bắt đầu ngày mai.","Lịch chính thức có thể dùng hiện tại đơn."],
    ["I [finished] chapter two yesterday.","Hôm qua tôi đọc xong chương hai.","Mốc đã khép như yesterday thường chọn quá khứ đơn."],
    ["I [have known] her for years.","Tôi biết cô ấy nhiều năm rồi.","Với trạng thái know dùng hoàn thành đơn."],
  ],
  'gr-tenses-past': [
    ["[Did] they visit Hue?","Họ có thăm Huế không?","Did mang dấu hiệu quá khứ, visit giữ nguyên mẫu."],
    ["I [heard] a knock while I was studying.","Tôi nghe tiếng gõ khi đang học.","Sự kiện ngắn có thể chen vào một hoạt động dài."],
    ["After we ate, we [left].","Ăn xong ta đi.","After đã làm rõ thứ tự nên không bắt buộc dùng had eaten."],
    ["She [had written] six pages by noon.","Đến trưa cô đã viết sáu trang.","Nhấn số trang đã xong thì dùng hoàn thành đơn."],
    ["I [am used to] sharing a room.","Tôi quen ở chung phòng.","To là giới từ khi nói đã quen."],
  ],
  'gr-tenses-future': [
    ["I've decided. I [am going to] sell it.","Tôi quyết rồi. Tôi định bán nó.","Going to thường gợi ý định có trước lúc nói."],
    ["I think it [will] rain next week.","Tôi nghĩ tuần tới sẽ mưa.","Will cũng dự báo được, không cần dấu hiệu ngay trước mắt."],
    ["The plane [lands] at ten.","Máy bay hạ cánh lúc mười giờ.","Lịch giờ cố định khác hoạt động đang diễn ra tại mốc đó."],
    ["I'll [finish] at six.","Tôi sẽ xong lúc sáu giờ.","At xác định giờ, by đặt hạn chót."],
    ["By June I [will have owned] it for a year.","Đến tháng Sáu tôi sẽ sở hữu nó tròn năm.","Own chỉ sở hữu thường không dùng tiếp diễn."],
  ],
  'gr-tenses-matrix-sequence': [
    ["He [had lived] there since 2010 when we met.","Lúc gặp tôi anh đã sống ở đó từ 2010.","Mốc nhìn quá khứ cho phép had lived trước since."],
    ["When I arrived, she [opened] the door.","Khi tôi tới cô mở cửa.","Hai quá khứ đơn có thể kể hai việc nối tiếp."],
    ["By the time you [arrive], I'll be asleep.","Lúc bạn tới tôi sẽ ngủ rồi.","Sau by the time chỉ tương lai thường dùng hiện tại."],
    ["I wonder when he [will return].","Tôi tự hỏi khi nào anh về.","When mở câu hỏi gián tiếp có thể dùng will."],
  ],
  'gr-persons-pronouns': [
    ["[He and I] joined the club.","Anh ấy và tôi tham gia câu lạc bộ.","Đứng ở vị trí chủ ngữ dùng I, không dùng me."],
    ["That is [your] notebook.","Đó là vở của bạn.","Your cần danh từ theo sau, yours thay cả cụm."],
    ["They taught [each other].","Họ dạy lẫn nhau.","Each other chỉ tác động qua lại, không phải tự dạy."],
    ["Everyone [has] their own key.","Ai cũng có chìa khóa riêng.","Their chỉ người chưa rõ giới nhưng everyone vẫn chia số ít."],
  ],
  'gr-nouns-quantifiers': [
    ["We saw three [sheep].","Chúng tôi thấy ba con cừu.","Sheep giữ nguyên dạng số nhiều."],
    ["The [children's] shoes are wet.","Giày bọn trẻ ướt.","Số nhiều không tận cùng s vẫn thêm 's."],
    ["We have [little] time left.","Ta gần như hết giờ.","Bỏ a đổi sắc thái từ còn chút sang gần hết."],
  ],
  'gr-articles': [
    ["It was [a European] city.","Đó là thành phố châu Âu.","European mở đầu bằng âm phụ âm /j/."],
    ["[The sun] has set.","Mặt trời lặn rồi.","Có thể dùng the ngay lần đầu khi đối tượng đã xác định."],
    ["[The music] upstairs woke me.","Tiếng nhạc trên lầu đánh thức tôi.","Nhạc cụ thể có the dù music không đếm được."],
  ],
  'gr-adjectives-order': [
    ["The dog [sniffed carefully].","Chó đánh hơi kỹ.","Một hành động nhận trạng từ, động từ nối thường nhận tính từ."],
    ["The lake was [cold and dark].","Hồ lạnh và tối.","Tính từ sau be thường nối bằng and thay vì xếp chồng."],
    ["The hotel has five [stars].","Khách sạn có năm sao.","Khi không làm tính từ ghép, danh từ đếm được trở lại số nhiều."],
  ],
  'gr-adverbs-position': [
    ["She gave a [calm] reply.","Cô trả lời bình tĩnh.","Calm bổ nghĩa cho danh từ, calmly cho hành động."],
    ["She [often arrives] early.","Cô thường đến sớm.","Trước động từ thường, sau be là vị trí trung tính."],
    ["He went [to work by train] yesterday.","Hôm qua anh đi làm bằng tàu.","Đích đến thường theo sát động từ chuyển động."],
  ],
  'gr-comparisons': [
    ["It takes [half as long as] before.","Chỉ tốn nửa thời gian trước.","Mất nửa thời gian không có nghĩa tốc độ giảm một nửa."],
    ["This bag is [a little heavier] than mine.","Túi này nặng hơn túi tôi chút ít.","A little làm giảm chênh lệch, much làm tăng."],
    ["That was [my best] result.","Đó là kết quả tốt nhất của tôi.","Từ sở hữu thay the trước so sánh nhất."],
    ["It is getting [darker and darker].","Trời càng lúc càng tối.","Một tính chất tăng dần khác hai đại lượng cùng biến đổi."],
  ],
  'gr-verbs-modals': [
    ["You [needn't] print the ticket.","Bạn không cần in vé.","Needn't bỏ nghĩa vụ, mustn't cấm."],
    ["He [had to leave] at noon.","Anh buộc phải đi lúc trưa.","Nghĩa vụ trước đây dùng had to, còn must have left thường là suy luận."],
  ],
  'gr-gerund-infinitive': [
    ["I suggest [that we wait].","Tôi đề nghị ta đợi.","Suggest cũng đi với mệnh đề, tránh suggest someone to V."],
    ["We [failed to unlock] it.","Chúng tôi không mở được khóa.","Fail to và manage to dùng cùng loại bổ ngữ nhưng trái kết quả."],
    ["She [stopped to rest].","Cô dừng lại để nghỉ.","To rest là mục đích dừng, không phải việc bị ngừng."],
    ["Either the twins or Jo [is] coming.","Cặp song sinh hoặc Jo sẽ đến.","Với either … or thường hòa hợp theo chủ ngữ gần nhất."],
  ],
  'gr-prepositions-conjunctions': [
    ["We meet [next Friday].","Ta gặp thứ Sáu tới.","Trước next Friday không cần on."],
    ["We left [because it snowed].","Ta đi vì tuyết rơi.","Because dẫn mệnh đề, because of dẫn danh ngữ."],
    ["[Although it was late], we stayed.","Tuy muộn ta vẫn ở lại.","Although nhận mệnh đề đầy đủ, despite thường nhận cụm danh từ."],
    ["[Not only did] he sing, but he also danced.","Anh không chỉ hát mà còn nhảy.","Đưa not only lên đầu mệnh đề gây đảo ở vế đầu."],
  ],
  'gr-passive-voice': [
    ["The parcel [arrived] yesterday.","Bưu kiện tới hôm qua.","Arrive không có tân ngữ trực tiếp để chuyển sang bị động."],
    ["It [should have been checked] earlier.","Đáng lẽ phải kiểm tra trước đó.","Thêm have been khi nhìn lại việc đã qua."],
    ["I [repaired] my own laptop.","Tôi tự sửa máy tính.","Chủ động trực tiếp khác thu xếp người khác sửa."],
    ["She is said [to live] here.","Nghe nói cô sống đây.","To live đồng thời với lời kể. To have lived nhìn lại."],
  ],
  'gr-reported-speech': [
    ["She said the Earth [orbits] the Sun.","Cô nói Trái Đất quay quanh Mặt Trời.","Điều còn đúng cho phép giữ thì."],
    ["He asked [whether I agreed].","Anh hỏi tôi đồng ý không.","Câu hỏi có hoặc không cần if hoặc whether, không đảo."],
    ["He told us [to wait].","Anh bảo ta chờ.","Phủ định yêu cầu bằng not to wait."],
  ],
  'gr-conditionals': [
    ["If you heat ice, it [melts].","Làm nóng thì băng tan.","Quy luật chung dùng hiện tại ở cả hai vế."],
    ["If she [was] ill yesterday, that explains it.","Nếu hôm qua cô ốm thì dễ hiểu.","Giả thiết sự việc có thật chưa rõ khác If I were you."],
    ["If I had slept, I [would feel] better now.","Nếu đã ngủ tôi giờ sẽ khỏe hơn.","Kết quả hiện tại có thể theo điều kiện quá khứ."],
    ["[Should you need] a lift, call.","Nếu cần đi nhờ hãy gọi.","Should đảo cho điều kiện khả dĩ, had đảo cho quá khứ giả định."],
  ],
  'gr-wishes-subjunctive': [
    ["I [hope] she arrives soon.","Tôi mong cô sớm đến.","Hope hướng tới khả năng thực tế, wish + quá khứ nhấn thực tại khác mong muốn."],
    ["It is time [to go].","Đến giờ đi rồi.","Không có chủ thể mới thì dùng to V được."],
    ["They suggested that we [should wait].","Họ đề nghị ta đợi.","Should cũng được dùng bên cạnh dạng giả định nguyên mẫu."],
  ],
  'gr-relative-clauses': [
    ["The tree [whose branches] fell is old.","Cây bị rụng cành đã già.","Whose cũng chỉ quan hệ sở hữu với vật."],
    ["The town I grew [up in] is small.","Thị trấn tôi lớn lên khá nhỏ.","Giữ giới từ cuối câu khi lược đại từ tân ngữ."],
    ["The files [sent yesterday] are ready.","Các tệp gửi hôm qua đã sẵn sàng.","V3 chỉ bị động, V-ing thường chỉ chủ động."],
  ],
  'gr-noun-adverb-clauses': [
    ["I wonder [if] he's free.","Tôi tự hỏi anh rảnh không.","If có thể dẫn câu hỏi gián tiếp nhưng thường tránh làm chủ ngữ câu."],
    ["It was [so clear that] we agreed.","Rõ đến mức ta đồng ý.","So trực tiếp trước tính từ, such cần danh ngữ trong mẫu này."],
    ["He has [enough time] to help.","Anh có đủ thời gian giúp.","Enough đứng trước danh từ và sau tính từ."],
    ["[While checking] the file, I noticed a gap.","Khi kiểm tra tệp tôi thấy chỗ thiếu.","While checking gợi đồng thời, having checked gợi trước đó."],
  ],
  'gr-inversion-emphasis': [
    ["I [have never seen] it before.","Tôi chưa từng thấy nó.","Never giữa câu không gây đảo ngữ."],
    ["[Hardly had] we sat down when it rang.","Vừa ngồi xuống thì chuông reo.","Hardly ghép when, no sooner ghép than."],
    ["[Only Jo knew] the answer.","Chỉ Jo biết đáp án.","Only giới hạn chủ ngữ không đảo."],
    ["[What I need] is a break.","Điều tôi cần là nghỉ một chút.","Câu chẻ giả đưa thông tin mới ra cuối."],
  ],
  'gr-questions-tags': [
    ["Nobody called, [did they]?","Chẳng ai gọi nhỉ?","Nobody mang nghĩa phủ định nên đuôi khẳng định."],
    ["[What time does] it open?","Mấy giờ mở cửa?","Câu hỏi trực tiếp cần does, gián tiếp giữ thứ tự trần thuật."],
    ["[How beautifully] she sings!","Cô hát hay quá!","How nhấn trạng từ hoặc tính từ, what dẫn cụm danh từ."],
  ],
  'gr-ipa-pronunciation': [
    ["He [needed] help.","Anh đã cần giúp.","Needed thêm âm tiết /ɪd/ sau /d/, khác với played /d/."],
    ["She [fixes] bikes.","Cô sửa xe.","Sau âm /s/ trong fix, đuôi thêm âm tiết /ɪz/."],
    ["Please [record] the talk.","Hãy ghi âm buổi nói chuyện.","Record là động từ thường nhấn âm hai, danh từ nhấn âm đầu."],
    ["We study [biology].","Ta học sinh học.","Biology nhấn âm hai. Không đoán trọng âm chỉ bằng số âm tiết."],
  ],
  'gr-irregular-verbs-master': [
    ["She [cut] the rope yesterday.","Cô cắt dây hôm qua.","Cut có ba dạng giống nhau, nhận biết thì nhờ ngữ cảnh."],
    ["The concert [began] late.","Hòa nhạc bắt đầu muộn.","Began là quá khứ, sau has dùng begun."],
    ["I [brought] my lunch.","Tôi mang bữa trưa theo.","Brought từ bring, bought từ buy."],
    ["He [wrote] twice.","Anh đã viết hai lần.","Wrote đứng trong quá khứ đơn, sau have dùng written."],
  ],
  'gr-phrasal-verbs-core': [
    ["Please [turn it down].","Vặn nhỏ giúp nhé.","Cụm tách được đặt đại từ ngắn giữa hai phần."],
    ["She [looks after him].","Cô chăm sóc anh.","Look after giữ after trước tân ngữ, khác turn it off."],
    ["We look forward [to seeing] you.","Mong sớm gặp bạn.","To là giới từ nên theo sau được bằng V-ing."],
    ["The plane [took off].","Máy bay cất cánh.","Take off chỉ cất cánh không cần tân ngữ, nghĩa cởi đồ thì có."],
  ],
  'gr-word-formation': [
    ["They [developed] a tool.","Họ đã phát triển công cụ.","Động từ cần chia theo thời, danh từ development thì không."],
    ["It was a [remarkable] result.","Đó là kết quả đáng chú ý.","Trước danh từ dùng tính từ, trước tính từ thường dùng trạng từ."],
    ["The network is [reliable].","Mạng ổn định.","Sau be mô tả chủ ngữ dùng reliable."],
    ["She [dislikes] noise.","Cô ghét tiếng ồn.","Tiền tố phủ định phải học theo từ, không hoán đổi tùy ý."],
  ],
  'gr-collocations-idioms': [
    ["We [made a decision].","Chúng tôi đã quyết định.","Do research nhưng make a decision."],
    ["Please [bear in mind] the deadline.","Nhớ thời hạn nhé.","Bear in mind và keep in mind tương đương."],
    ["We [reached an agreement].","Chúng tôi đi tới thỏa thuận.","Reach an agreement không cần to trước agreement."],
    ["We are [on the same wavelength].","Chúng ta hiểu ý nhau.","Thành ngữ thân mật nên cân nhắc bối cảnh."],
  ],
  'gr-causative-structures': [
    ["We [got the roof repaired].","Ta đã thuê sửa mái.","Get thường thân mật hơn have."],
    ["She [got him to sign].","Cô thuyết phục anh ký.","Get cần to, have chỉ người làm thường dùng nguyên mẫu trần."],
    ["I [was made to wait].","Tôi bị bắt đợi.","Sau made bị động phải khôi phục to."],
    ["It was kind [of her] to call.","Cô thật tốt khi gọi.","Of đánh giá người, for thường chỉ chủ thể hành động."],
  ],
  'gr-ielts-cohesion-linking': [
    ["Costs [fell sharply].","Chi phí giảm mạnh.","Dùng động từ và trạng từ khi muốn nêu hành động trực tiếp."],
    ["[Although] costly, it worked.","Tuy đắt nhưng hiệu quả.","Albeit thường đi với thành phần rút gọn, although nhận được mệnh đề đầy đủ."],
    ["The results [may indicate] a trend.","Kết quả có thể gợi xu hướng.","May giảm cam kết về kết luận, không chứng minh nguyên nhân."],
    ["[These findings] need checking.","Các phát hiện này cần kiểm tra.","Danh từ sau these làm rõ điều được nhắc lại."],
  ],
  'gr-spoken-discourse-pragmatics': [
    ["I prefer the small [ones].","Tôi thích những cái nhỏ.","Ones thay danh từ số nhiều đếm được."],
    ["Will it rain? I hope [not].","Sắp mưa à? Mong là không.","I hope not thay cho mệnh đề phủ định."],
    ["I wanted to help but couldn't [do so].","Tôi muốn giúp nhưng không làm được.","Do so thay cụm động từ chỉ hành động, không thay mọi trạng thái."],
    ["[Could you] check this now?","Bạn kiểm tra ngay giúp được chứ?","Yêu cầu ngắn vẫn có thể lịch sự tùy ngữ điệu."],
  ],
  'gr-stative-dynamic-verbs': [
    ["Our team [includes] Jo.","Nhóm chúng tôi có Jo.","Include và consist of diễn đạt thành phần theo hai cấu trúc khác nhau."],
    ["I [think] you're right.","Tôi nghĩ bạn đúng.","Ý kiến thường dùng thể đơn, cân nhắc chủ động có thể dùng tiếp diễn."],
    ["He [is tasting] the sauce.","Anh đang nếm xốt.","Tasting là hành động, tastes good mô tả vị."],
    ["She [is patient].","Cô kiên nhẫn.","Is being patient nhấn cách cư xử tạm thời."],
  ],
  'gr-used-to-would': [
    ["[Did you use to] live here?","Trước bạn sống đây à?","Trong bài viết chuẩn dùng use sau did."],
    ["She is used to [noise].","Cô quen tiếng ồn.","Sau be used to có thể là danh từ."],
    ["I [got used to] early starts.","Tôi đã quen dậy sớm.","Got used to nhấn quá trình thích nghi đã qua."],
    ["We [used to own] a boat.","Trước đây chúng tôi có thuyền.","Would kể hành động lặp, ít dùng cho trạng thái sở hữu cũ."],
  ],
  'gr-perception-linking-verbs': [
    ["I heard her [sing] the whole song.","Tôi nghe cô hát trọn bài.","Nguyên mẫu trần gợi trọn sự việc."],
    ["I saw them [running].","Tôi thấy họ đang chạy.","V-ing không khẳng định đã thấy trọn hành động."],
    ["They [saw her leave].","Họ thấy cô rời đi.","Chủ động với see bỏ to, khi đổi sang was seen to leave thì giữ to."],
    ["He explained it [clearly].","Anh giải thích rõ ràng.","Trạng từ bổ nghĩa cho hành động khác tính từ sau động từ nối."],
  ],
  'gr-five-sentence-patterns': [
    ["The bell [rang].","Chuông reo.","Ring ở đây không cần tân ngữ."],
    ["The soup [became cold].","Súp nguội đi.","Cold mô tả chủ ngữ qua became, không nhận hành động."],
    ["I explained the rule [to Mai].","Tôi giải thích quy tắc cho Mai.","Không phải động từ nào cũng đảo người nhận lên trước vật được."],
    ["We [painted the door red].","Chúng tôi sơn cửa đỏ.","Red mô tả kết quả ở tân ngữ, không phải cách sơn."],
  ],
  'gr-sva-mastery': [
    ["The teacher and her students [are] here.","Cô giáo cùng học sinh đang ở đây.","And thường tạo chủ ngữ số nhiều. Along with không có tác dụng đó."],
    ["Neither Joe nor his friends [were] ready.","Joe và bạn đều chưa sẵn sàng.","Nếu hai vế khác số, thường chia theo vế gần."],
    ["The number of errors [has fallen].","Số lỗi đã giảm.","The number là trung tâm số ít, a number of errors là nhiều lỗi."],
    ["Ten years [is] a long time.","Mười năm là quãng dài.","Coi thời lượng là một khối có thể dùng số ít."],
  ],
  'gr-determiners-complete': [
    ["I need [another] pen.","Tôi cần thêm một bút.","Another thêm một vật, the other nêu vật còn lại đã biết."],
    ["[Both options] work.","Cả hai cách đều được.","Both nhận số nhiều. Neither option thường nhận số ít."],
    ["I read [all the pages].","Tôi đọc hết các trang.","All đứng trước the, whole thường đứng sau the."],
    ["[None of] the seats was free.","Không ghế nào trống.","None of nhận nhóm xác định. Với nhóm số nhiều cũng có thể gặp were."],
  ],
  'gr-compound-double-possessive': [
    ["The wait lasted [two hours].","Phải đợi hai giờ.","Sau động từ chỉ khoảng thời gian, hours ở số nhiều."],
    ["It is [a day's] work.","Mất một ngày làm.","Thời gian số ít thêm 's, số nhiều tận cùng s chỉ thêm dấu nháy."],
    ["[Lan's and Mai's] desks differ.","Bàn của Lan và của Mai khác nhau.","Sở hữu riêng cần đánh dấu mỗi người."],
    ["He is a friend [of hers].","Anh ấy là một người bạn của cô.","Sau of trong sở hữu kép dùng đại từ sở hữu."],
  ],
  'gr-so-such-too-enough': [
    ["There were [so few] chairs that we stood.","Ít ghế tới mức phải đứng.","Few và many dùng so trực tiếp dù có danh từ phía sau."],
    ["It was [such bad weather] that we stayed.","Thời tiết xấu tới mức ta ở lại.","Không thêm a trước weather."],
    ["It was [too noisy for me] to sleep.","Quá ồn khiến tôi không ngủ được.","For chỉ ai chịu ảnh hưởng của ngưỡng too."],
    ["There are [enough seats].","Có đủ ghế.","Enough đứng trước danh từ, sau tính từ."],
  ],
  'gr-dependent-prepositions': [
    ["She's responsible [to] the board.","Cô chịu trách nhiệm trước hội đồng.","Responsible to nêu người quản lý, for nêu công việc."],
    ["The rain prevented us [from leaving].","Mưa khiến chúng tôi không đi được.","Sau giới từ from dùng V-ing."],
    ["Demand [for] tickets grew.","Nhu cầu vé tăng.","Danh từ demand thường đi với for. Demand a refund dùng động từ trực tiếp."],
    ["They agreed [on] a price.","Họ thống nhất giá.","Agree on nêu vấn đề, with nêu người hoặc quan điểm, to nêu đề xuất."],
  ],
  'gr-purpose-result-precaution': [
    ["I came [to help].","Tôi đến để giúp.","Chủ thể trùng nhau có thể dùng to V chỉ mục đích."],
    ["We whispered [so that] he could sleep.","Ta nói nhỏ để anh ngủ được.","Khi chủ thể khác nên dùng mệnh đề có chủ ngữ rõ."],
    ["I'll call [if] I need help.","Tôi sẽ gọi nếu cần giúp.","If đợi điều kiện xảy ra, in case thường chuẩn bị trước."],
    ["He wrote it down [lest he forget].","Anh ghi lại kẻo quên.","Lest đã mang ý tránh việc không mong muốn nên thường không thêm not."],
  ],
  'gr-unreal-past-as-if': [
    ["I'd rather [you waited].","Tôi muốn bạn đợi hơn.","Đổi chủ thể sau would rather thường dùng quá khứ cho mong muốn hiện tại."],
    ["It looks [as if it is] going to rain.","Có vẻ sắp mưa.","As if cho phép thì thực khi nhận định khả tín."],
    ["It's time [for us to leave].","Đến lúc chúng ta đi.","For + người + to V là lựa chọn khác với quá khứ giả định."],
    ["Suppose she [had refused].","Giả sử lúc đó cô đã từ chối.","Had V3 đưa giả định về trước mốc đang xét."],
  ],
  'gr-impersonal-passive': [
    ["People [believe] the story.","Mọi người tin câu chuyện.","Chủ động nêu nguồn khi trách nhiệm phát ngôn quan trọng."],
    ["He is believed [to be hiding].","Người ta tin anh đang trốn.","To be V-ing nhấn quá trình đồng thời."],
    ["It is said he [was born] here.","Nghe nói anh sinh ở đây.","Sau that có thể chia thì thay vì dùng nguyên mẫu hoàn thành."],
    ["She dislikes [being watched].","Cô không thích bị nhìn.","V-ing bị động cần being trước V3."],
  ],
  'gr-advanced-relative-clauses': [
    ["This is the chair I [sat on].","Đây là ghế tôi ngồi.","Nếu đưa giới từ lên trước thì dùng on which, không dùng on that."],
    ["I read ten books, two [of which] were short.","Tôi đọc mười sách, hai cuốn ngắn.","Vật dùng which, người dùng whom sau of."],
    ["He resigned, [which] surprised me.","Anh từ chức, điều đó làm tôi ngạc nhiên.","Which có thể chỉ cả mệnh đề trước."],
    ["We saw a hall [whose roof] had fallen.","Ta thấy hội trường sập mái.","Whose có thể dùng cho vật thay of which."],
  ],
  'gr-advanced-inversion-concession': [
    ["I [didn't leave until] noon.","Mãi trưa tôi mới đi.","Not until trong câu thường không làm đảo."],
    ["We [must never] share passwords.","Tuyệt đối không chia sẻ mật khẩu.","Never đứng sau modal không kéo modal lên đầu."],
    ["[Such was] the heat that we stopped.","Nóng đến nỗi ta phải dừng.","Such đi cùng danh ngữ, so thường đi với tính từ."],
    ["[Although tired], he kept going.","Dù mệt anh vẫn tiếp tục.","Although đứng trước tính từ, khác trật tự tired though he was."],
  ],
  'gr-punctuation-mastery': [
    ["We stayed [because it rained].","Chúng tôi ở lại vì mưa.","Mệnh đề lý do ở sau thường không cần dấu phẩy."],
    ["We tried, [but] it failed.","Ta thử nhưng không thành.","But nối hai mệnh đề sau dấu phẩy, however cần cách ngắt khác."],
    ["We need [two things:] time and money.","Ta cần hai thứ là thời gian và tiền.","Dùng dấu hai chấm sau phần dẫn hoàn chỉnh, tránh ngắt giữa động từ và bổ ngữ."],
    ["The guide is [up to date].","Hướng dẫn đã cập nhật.","Cụm sau be thường bỏ gạch nối của an up-to-date guide."],
  ],
  'gr-parallelism-dangling': [
    ["She likes [reading and writing].","Cô thích đọc và viết.","Giữ các thành phần phối hợp cùng dạng."],
    ["He [both designed and built] it.","Anh vừa thiết kế vừa xây.","Đặt both ngay trước hai động từ song song."],
    ["[After I checked] the logs, the fault was obvious.","Sau khi tôi kiểm tra nhật ký, lỗi trở nên rõ.","Nêu rõ I để tránh hiểu lỗi tự kiểm tra."],
    ["My score exceeds [hers].","Điểm tôi cao hơn điểm cô.","So điểm với điểm, không so trực tiếp với người."],
  ],
  'gr-confusable-words': [
    ["She [said to me] that it was late.","Cô nói với tôi rằng đã muộn.","Say cần to trước người nghe, tell nhận người trực tiếp."],
    ["May I [borrow] your notes?","Tôi mượn ghi chú được không?","Người nhận borrow, người đưa lend."],
    ["The change had [an effect on] costs.","Thay đổi tác động tới chi phí.","Effect thường là danh từ, nhưng effect change là động từ trang trọng."],
    ["Our team [won the match].","Đội tôi thắng trận.","Win đi với giải hoặc trận, beat đi với đối thủ."],
  ],
  'gr-ielts-task1-trends': [
    ["There was [a sharp fall] in sales.","Doanh số giảm mạnh.","Danh từ dùng tính từ, động từ thường nhận trạng từ."],
    ["Output [doubled] in May.","Sản lượng tăng gấp đôi tháng Năm.","Gấp đôi là tăng 100 phần trăm, không phải tăng 200 phần trăm."],
    ["Costs fell [by] five dollars.","Chi phí giảm năm đô.","By cho độ thay đổi, to cho đích."],
    ["A and B rose by 2% and 5% [respectively].","A và B tăng lần lượt hai và năm phần trăm.","Respectively ghép đúng thứ tự hai danh sách."],
  ],
  'gr-business-tech-writing': [
    ["I'm writing [to confirm] the date.","Tôi viết để xác nhận ngày.","Nêu mục đích bằng to V, không dùng for confirm."],
    ["We cut delays [by caching] results.","Ta giảm trễ bằng cách lưu kết quả.","By V-ing chỉ biện pháp, to V nêu mục đích."],
    ["We fixed it [after the test failed].","Ta sửa sau khi thử nghiệm thất bại.","After nêu thứ tự, không đủ để khẳng định nguyên nhân."],
    ["[If you need] details, please ask.","Nếu cần chi tiết cứ hỏi.","If ở đầu không đảo. Should you need trang trọng hơn."],
  ],
  'gr-sentence-transformation': [
    ["I [haven't seen] Jo since May.","Từ tháng Năm tôi chưa gặp Jo.","Since nêu mốc, for nêu khoảng."],
    ["She [has studied] here for a year.","Cô học đây một năm rồi.","Study cho phép cả hoàn thành đơn và tiếp diễn tùy trọng tâm."],
    ["She spent an hour [reading].","Cô dành một giờ đọc sách.","Spend time đi với V-ing. It takes dùng to V."],
    ["I have [never read] a better book.","Chưa từng đọc sách hay hơn.","Never + so sánh hơn có thể diễn đạt ý cực cấp."],
  ],
  'practice-0-0': [
    ["I am interested [in art].","Tôi quan tâm nghệ thuật.","Sau interested dùng in + danh từ hoặc V-ing."],
  ],
  'practice-1-0': [
    ["Could you [read aloud]?","Bạn đọc to giúp nhé?","Câu hỏi modal lịch sự hơn chỉ dẫn trực tiếp."],
  ],
  'practice-2-0': [
    ["There are desks [by the door].","Có bàn gần cửa.","There are giới thiệu vật mới, the desks chỉ vật đã biết."],
  ],
  'practice-0-1': [
    ["Let's meet [on Friday].","Gặp thứ Sáu nhé.","On với ngày nhưng at với giờ."],
  ],
  'practice-1-1': [
    ["Both groups [need] time.","Cả hai nhóm cần thời gian.","Each group chia số ít, both groups chia số nhiều."],
  ],
  'practice-2-1': [
    ["Does Monday [work for you]?","Thứ Hai tiện cho bạn không?","Work là động từ thường nên câu hỏi cần does."],
  ],
  'practice-0-2': [
    ["Could I [submit it later]?","Tôi nộp muộn hơn được không?","Không cộng thêm to sau could."],
  ],
  'practice-1-2': [
    ["[What should we do] next?","Tiếp theo ta nên làm gì?","Câu hỏi trực tiếp đảo should thay vì giữ thứ tự gián tiếp."],
  ],
  'practice-2-2': [
    ["We [received] two replies yesterday.","Hôm qua ta nhận hai phản hồi.","So far gắn với hiện tại, yesterday chốt quá khứ."],
  ],
  'practice-0-3': [
    ["The rate rose [by 10 percentage points].","Tỉ lệ tăng mười điểm phần trăm.","Từ 20% lên 30% tăng mười điểm, tương đương tăng 50%."],
  ],
  'practice-1-3': [
    ["I suggest [you add] a title.","Tôi đề nghị bạn thêm tiêu đề.","Có thể dùng mệnh đề thay V-ing sau suggest."],
  ],
  'practice-2-3': [
    ["We look forward [to your reply].","Ta mong hồi âm.","To nhận danh từ hoặc V-ing khi là giới từ."],
  ],
  'practice-0-4': [
    ["We should [interpret] the results carefully.","Ta nên diễn giải kết quả cẩn thận.","Chủ động sau should dùng nguyên mẫu, bị động cần be + V3."],
  ],
  'practice-1-4': [
    ["[If I had known], I would have stayed.","Nếu đã biết thì tôi đã ở lại.","Dạng có if không đảo had."],
  ],
  'practice-2-4': [
    ["We may proceed [as long as] both sides agree.","Ta có thể tiếp tục miễn đôi bên đồng ý.","As long as cũng có thể chỉ thời lượng khi đổi ngữ cảnh."],
  ],
  'practice-0-5': [
    ["[Although the sample was small], the trend persisted.","Mặc dù mẫu nhỏ, xu hướng vẫn còn.","Although giữ trật tự thông thường, though cho phép nhấn tính từ đầu câu."],
  ],
  'practice-1-5': [
    ["It is vital that everyone [should agree].","Mọi người nhất trí là điều thiết yếu.","Should là một lựa chọn bên cạnh giả định nguyên mẫu."],
  ],
  'practice-2-5': [
    ["We found it [only after checking].","Chúng tôi chỉ tìm ra sau khi kiểm tra.","Only after ở cuối câu không gây đảo."],
  ],
};
export const rowPairs=new Map<string,Comparison[]>();
export function registerContexts(l:GrammarLessonItem){
  const contextsForLesson=contexts[l.id];
  if(!contextsForLesson)return [];
  const pairs=contextsForLesson.map(([en,vi,exception],i)=>{
    const f=l.coreFormulas[i],focus=en.match(/\[(.+?)\]/)![1];
    return {left:{en:f.exampleEn,vi:f.exampleVi,focus:focusByRow[l.id][i]},
      right:{en:en.replace('['+focus+']',focus),vi,focus},
      why:f.note||l.subtitle,exception,scope:l.title+' · '+f.label};
  });
  rowPairs.set(l.id,pairs);
  return pairs;
}
