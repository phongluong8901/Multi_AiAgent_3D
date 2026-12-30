import {trackByTitle} from './deepStudy';
import { everydayContrasts } from './everydayContrasts';
import type { GrammarLessonItem, GrammarQuizItem } from './types';

type Example = { en:string; vi:string; focus:string };
export type Comparison = { scope?:string; left:Example; right:Example; why:string; exception:string };
function sample(raw:string,vi:string):Example {
  const focus=raw.match(/\[([^\]]+)\]/)?.[1];
  if(!focus) throw new Error('Thiếu trọng tâm ví dụ '+raw);
  return {en:raw.replace('['+focus+']',focus),vi,focus};
}
function pair([a,vi,b,vj,why,exception]:string[]):Comparison {
  return {left:sample(a,vi),right:sample(b,vj),why,exception};
}
export const comparisons = new Map<string,Comparison>();
const base = `gr-roadmap-method|I [know] the rule.|Tôi biết quy tắc.|I [can use] it in a conversation.|Tôi vận dụng được trong hội thoại.|Nhận ra và tự tạo câu là hai kỹ năng. Thử nói mà không nhìn mẫu.|Thuộc tên thì chưa đảm bảo chọn đúng thì trong ngữ cảnh.
gr-tenses-present|I [work] here every summer.|Hè nào tôi cũng làm ở đây.|I [am working] here this week.|Tuần này tôi đang làm ở đây.|Hiện tại đơn nêu thói quen, tiếp diễn làm nổi bật khoảng thời gian tạm thời.|Always vẫn đi với tiếp diễn khi nhấn mạnh hành vi lặp lại gây khó chịu.
gr-tenses-past|I [was reading] when the lights went out.|Tôi đang đọc thì mất điện.|I [had finished] before the lights went out.|Tôi đã đọc xong trước lúc mất điện.|Một hành động đang diễn ra ở mốc quá khứ khác với việc đã xong trước mốc đó.|Khi before đã làm rõ thứ tự, quá khứ đơn cũng có thể đủ.
gr-tenses-future|I [will answer] the phone.|Để tôi nghe máy.|I [am meeting] our client at ten.|Tôi đã hẹn gặp khách lúc mười giờ.|Will phù hợp với quyết định ngay lúc nói. Tiếp diễn hay dùng cho lịch đã sắp xếp.|Will cũng dùng để dự đoán hoặc hứa, không chỉ cho quyết định tức thời.
gr-tenses-matrix-sequence|Call me when you [arrive].|Gọi tôi khi bạn đến.|Tell me when you [will arrive].|Cho tôi biết bạn sẽ đến lúc nào.|When ở câu đầu chỉ thời điểm thực hiện hành động. Câu sau hỏi thông tin về tương lai.|Không bỏ will máy móc sau mọi when.
gr-persons-pronouns|This is [my] seat.|Đây là chỗ của tôi.|This seat is [mine].|Chỗ này là của tôi.|My bổ nghĩa cho danh từ. Mine đứng thay cả cụm sở hữu.|His có cùng dạng ở hai vị trí.
gr-nouns-quantifiers|There are [fewer] chairs.|Có ít ghế hơn.|There is [less] space.|Có ít không gian hơn.|Fewer đếm từng đơn vị, less đo lượng.|Less than ten minutes xem thời gian như một lượng.
gr-articles|She joined [a] union.|Cô ấy gia nhập một công đoàn.|It took [an] hour.|Việc đó mất một giờ.|Union mở đầu bằng /j/. Hour có h câm nên mở đầu bằng âm nguyên âm.|Chọn theo âm của từ ngay sau, kể cả tính từ như an old house.
gr-adjectives-order|She wore a [beautiful old] coat.|Cô ấy mặc chiếc áo khoác cũ rất đẹp.|She wore a [dark blue] coat.|Cô ấy mặc áo xanh đậm.|Ý kiến thường đứng trước tuổi. Dark ở đây bổ nghĩa cho màu blue.|Không chèn and vào giữa hai phần của một màu như dark blue.
gr-adverbs-position|He works [hard].|Anh ấy làm việc chăm chỉ.|He [hardly] works.|Anh ấy gần như không làm việc.|Hard mô tả cách làm. Hardly phủ định gần hết mức độ.|Late là muộn, lately lại là gần đây.
gr-comparisons|Today is [colder] than yesterday.|Hôm nay lạnh hơn hôm qua.|This is [the coldest] day so far.|Đây là ngày lạnh nhất tính đến nay.|So sánh hơn đặt hai giá trị cạnh nhau. So sánh nhất chọn cực trị trong nhóm.|Good biến đổi thành better và best.
gr-verbs-modals|You [must not] enter.|Bạn bị cấm vào.|You [do not have to] enter.|Bạn không bắt buộc phải vào.|Cấm một hành động khác với gỡ bỏ nghĩa vụ.|Need not cũng diễn tả không cần thiết.
gr-gerund-infinitive|I stopped [talking].|Tôi ngừng nói.|I stopped [to talk].|Tôi dừng việc đang làm để nói chuyện.|V-ing là hoạt động chấm dứt. To V cho biết mục đích dừng.|Sau enjoy dùng V-ing, không suy rộng hai kiểu của stop.
gr-prepositions-conjunctions|We waited [for] two hours.|Chúng tôi đợi hai giờ.|We have been here [since] noon.|Chúng tôi ở đây từ trưa.|For chỉ độ dài, since chỉ mốc bắt đầu.|Since còn có nghĩa vì khi nối mệnh đề nêu lý do.
gr-passive-voice|A technician [fixed] the printer.|Kỹ thuật viên sửa máy in.|The printer [was fixed] yesterday.|Máy in đã được sửa hôm qua.|Chọn chủ thể thực hiện hoặc vật chịu tác động làm chủ ngữ.|Không chuyển động từ nội động như arrive sang bị động theo mẫu này.
gr-reported-speech|She [said] she was ready.|Cô ấy nói đã sẵn sàng.|She [told] me she was ready.|Cô ấy nói với tôi đã sẵn sàng.|Tell thường cần người nhận khi thuật lại lời. Say dùng to nếu nêu người nhận.|Tell the truth là cụm dùng được mà không cần nêu người nghe.
gr-conditionals|If I [have] time, I will help.|Nếu có thời gian tôi sẽ giúp.|If I [had] time, I would help.|Giá có thời gian thì tôi sẽ giúp.|Quá khứ ở giả định tạo khoảng cách với thực tế hiện tại.|Will có thể đứng sau if khi diễn tả sự sẵn lòng.
gr-wishes-subjunctive|I wish I [knew] the answer.|Ước gì tôi biết đáp án.|I wish I [had checked] the answer.|Ước gì lúc đó tôi đã kiểm tra đáp án.|Knew trái hiện tại, had checked tiếc về việc quá khứ.|Dùng hope cho kết quả tương lai còn có thể xảy ra.
gr-relative-clauses|The book [that] I bought is here.|Cuốn tôi mua ở đây.|This book, [which] I bought yesterday, is new.|Cuốn này tôi mua hôm qua và còn mới.|Mệnh đề đầu xác định cuốn nào. Phần giữa dấu phẩy chỉ thêm thông tin.|Có thể lược đại từ tân ngữ ở câu đầu, không lược which ở câu sau.
gr-noun-adverb-clauses|I wonder [whether] she agrees.|Tôi tự hỏi cô ấy có đồng ý không.|I will call [if] she agrees.|Tôi sẽ gọi nếu cô ấy đồng ý.|Whether mở câu hỏi có hoặc không. If ở câu sau đặt điều kiện.|If cũng có thể mở câu hỏi gián tiếp, nhưng dùng whether trước to V.
gr-inversion-emphasis|I [rarely see] him.|Tôi hiếm khi gặp anh ấy.|Rarely [do I see] him.|Hiếm lắm tôi mới gặp anh ấy.|Đưa trạng từ hạn định lên đầu làm đảo trợ động từ và chủ ngữ.|Khi đã có trợ động từ như have thì đảo chính nó.
gr-questions-tags|You are ready, [aren't you]?|Bạn sẵn sàng rồi nhỉ?|You never drive, [do you]?|Bạn không bao giờ lái xe nhỉ?|Never đã mang nghĩa phủ định nên đuôi trở lại khẳng định.|Đuôi thường dùng với I am là aren't I.
gr-ipa-pronunciation|I [read] every day.|Ngày nào tôi cũng đọc.|I [read] it yesterday.|Tôi đã đọc nó hôm qua.|Read hiện tại /riːd/, quá khứ /red/. Mốc thời gian quyết định cách đọc.|Dạng quá khứ phân từ trong have read cũng đọc /red/.
gr-irregular-verbs-master|He [went] home.|Anh ấy đã về nhà.|He has [gone] home.|Anh ấy đã về nhà rồi.|Went là quá khứ đơn, gone đi sau have hoặc has.|Has been to thường hàm ý đã đến và quay về.
gr-phrasal-verbs-core|Please [turn it off].|Hãy tắt nó đi.|Please [look after it].|Hãy trông nom nó.|Turn off tách được và it nằm giữa. Look after giữ nguyên cụm.|Với danh từ, turn off the light và turn the light off đều được.
gr-word-formation|We need your [advice].|Chúng tôi cần lời khuyên của bạn.|Please [advise] us.|Hãy tư vấn cho chúng tôi.|Advice là danh từ kết thúc /s/. Advise là động từ kết thúc /z/.|Nói a piece of advice khi cần đếm một lời khuyên.
gr-collocations-idioms|We [made] a decision.|Chúng tôi đã quyết định.|We [did] the research.|Chúng tôi đã thực hiện nghiên cứu.|Động từ đi cùng danh từ tạo thành cụm quen dùng, dịch từng chữ dễ sai.|Conduct research trang trọng hơn do research.
gr-causative-structures|I [repaired] my bike.|Tôi tự sửa xe.|I [had my bike repaired].|Tôi nhờ người sửa xe.|Have + vật + V3 nhấn vào kết quả do người khác làm.|Have + người + động từ nguyên mẫu nhấn vào người được giao việc.
gr-ielts-cohesion-linking|It was late. [However], we stayed.|Đã muộn. Tuy vậy, chúng tôi ở lại.|[Although] it was late, we stayed.|Mặc dù muộn, chúng tôi vẫn ở lại.|However nối ý giữa hai câu. Although dẫn mệnh đề phụ.|Không nối hai mệnh đề độc lập chỉ bằng dấu phẩy trước however.
gr-spoken-discourse-pragmatics|[Pass] me the file, please.|Chuyển tôi tệp đó nhé.|[Could you send] me the file?|Bạn có thể gửi tệp cho tôi được không?|Câu cầu khiến ngắn gọn. Câu hỏi với could thường giảm mức áp đặt.|Ngữ điệu và quan hệ người nói vẫn ảnh hưởng độ lịch sự.
gr-stative-dynamic-verbs|I [think] it works.|Tôi cho rằng nó hoạt động.|I [am thinking] about the offer.|Tôi đang cân nhắc đề nghị.|Think nêu quan điểm hoặc quá trình suy nghĩ.|Không áp dụng quy tắc cấm tiếp diễn cho mọi nghĩa của một động từ.
gr-used-to-would|I [used to work] nights.|Tôi từng làm ca đêm.|I [am used to working] nights.|Tôi quen làm ca đêm.|Used to V nêu thói quen cũ. Be used to có to là giới từ.|Get used to diễn tả quá trình dần quen.
gr-perception-linking-verbs|I saw her [cross] the road.|Tôi chứng kiến cô ấy đi qua đường.|I saw her [crossing] the road.|Tôi thấy cô ấy đang qua đường.|Nguyên mẫu nhìn hành động như một toàn thể, V-ing tập trung vào diễn tiến.|Ở bị động dùng she was seen to cross.
gr-five-sentence-patterns|They [gave] me a book.|Họ tặng tôi sách.|They [called] me a friend.|Họ gọi tôi là bạn.|A book là vật được trao. A friend mô tả chính me.|Thử đồng nhất hai thành phần sau động từ để nhận ra bổ ngữ.
gr-sva-mastery|The number of users [is] rising.|Số người dùng đang tăng.|A number of users [are] waiting.|Một số người dùng đang chờ.|The number chỉ một con số. A number of chỉ nhiều người.|Không chọn động từ chỉ theo danh từ gần nhất.
gr-determiners-complete|We have [a few] seats.|Chúng tôi còn vài chỗ.|We have [few] seats.|Chúng tôi còn rất ít chỗ.|A few nhấn vào phần còn có, few nhấn vào sự thiếu hụt.|Với lượng không đếm được, đối chiếu a little và little.
gr-compound-double-possessive|This is [a photo of Mai].|Đây là ảnh chụp Mai.|This is [a photo of Mai's].|Đây là một ảnh thuộc về Mai.|Of Mai thường chỉ người trong ảnh. Of Mai's chỉ quan hệ sở hữu.|Người sở hữu ảnh cũng có thể xuất hiện trong ảnh.
gr-so-such-too-enough|It was [so] cold that we left.|Trời lạnh đến mức chúng tôi về.|It was [such] a cold day that we left.|Đó là một ngày lạnh đến mức chúng tôi về.|So bổ nghĩa cho tính từ, such dẫn cụm danh từ.|Dùng so many và so much khi nhấn mạnh lượng.
gr-dependent-prepositions|I agree [with] you.|Tôi đồng ý với bạn.|I agree [to] the terms.|Tôi chấp nhận các điều khoản.|With nêu người cùng quan điểm, to nêu điều được chấp nhận.|Agree on thường chỉ vấn đề đã thống nhất.
gr-purpose-result-precaution|I wrote it down [so that] I could remember.|Tôi ghi lại để nhớ.|I wrote it down [in case] I forgot.|Tôi ghi lại phòng khi quên.|So that nêu mục đích. In case nêu rủi ro khiến ta chuẩn bị trước.|If đặt điều kiện, không tự mang nghĩa phòng xa.
gr-unreal-past-as-if|He looks as if he [is] tired.|Có vẻ anh ấy mệt.|He talks as if he [owned] the place.|Anh ấy nói cứ như thể nơi này thuộc về mình.|Hiện tại cho suy đoán có cơ sở, quá khứ có thể đánh dấu giả định.|As if không buộc mọi động từ phải lùi thì.
gr-impersonal-passive|She is said [to live] here.|Nghe nói cô ấy sống ở đây.|She is said [to have left].|Nghe nói cô ấy đã đi rồi.|To have + V3 đánh dấu sự việc xảy ra trước lời tường thuật.|Thì của is said và thời gian của sự việc được kể là hai mốc riêng.
gr-advanced-relative-clauses|The person [to whom] I spoke agreed.|Người tôi nói chuyện cùng đã đồng ý.|The person [I spoke to] agreed.|Người tôi nói chuyện cùng đã đồng ý.|Giới từ đứng trước whom tạo sắc thái trang trọng, cuối mệnh đề tự nhiên hơn trong hội thoại.|Không dùng that ngay sau giới từ được đưa lên trước.
gr-advanced-inversion-concession|[Although] she was tired, she stayed.|Dù mệt, cô ấy ở lại.|Tired [as] she was, she stayed.|Mệt là thế, cô ấy vẫn ở lại.|Đưa tính từ lên trước as tạo nhấn mạnh nhượng bộ.|As ở đầu mệnh đề bình thường cũng có thể mang nghĩa vì.
gr-punctuation-mastery|[Let's eat], Mai!|Mai ơi, ăn thôi!|[Let's eat lunch], Mai!|Mai ơi, ăn trưa thôi!|Dấu phẩy tách tên người được gọi khỏi thành phần câu.|Bỏ dấu phẩy trước tên có thể khiến tên trở thành tân ngữ.
gr-parallelism-dangling|[Walking home], I saw a rainbow.|Đang đi về, tôi thấy cầu vồng.|[As I walked home], a rainbow appeared.|Khi tôi đi về, cầu vồng xuất hiện.|Chủ thể ngầm của walking phải là chủ ngữ mệnh đề chính.|Nếu hai chủ thể khác nhau, viết rõ chủ ngữ trong mệnh đề phụ.
gr-confusable-words|May I [borrow] your pen?|Tôi mượn bút của bạn được không?|Could you [lend] me your pen?|Bạn cho tôi mượn bút được không?|Borrow nhìn từ phía người nhận. Lend nhìn từ phía người cho mượn.|Rent thường có trả tiền, khác với borrow.
gr-ielts-task1-trends|Sales rose [by] 20 units.|Doanh số tăng thêm 20 đơn vị.|Sales rose [to] 120 units.|Doanh số tăng lên mức 120 đơn vị.|By chỉ độ biến thiên. To chỉ giá trị cuối.|Từ 100 lên 120 là tăng 20%, nhưng từ 200 lên 220 chỉ tăng 10%.
gr-business-tech-writing|[Can you] check this today?|Bạn kiểm tra việc này hôm nay được chứ?|[Would you mind] checking this today?|Bạn có phiền kiểm tra việc này hôm nay không?|Sau can là nguyên mẫu, sau mind là V-ing.|No, not at all là lời nhận giúp khi trả lời câu hỏi có mind.
gr-sentence-transformation|We postponed the trip [because] it rained.|Chúng tôi hoãn chuyến đi vì trời mưa.|We postponed the trip [because of] the rain.|Chúng tôi hoãn chuyến đi vì mưa.|Because dẫn mệnh đề, because of dẫn cụm danh từ.|Khi viết lại nhớ giữ cả quan hệ nguyên nhân và thời gian.
practice-0-0|I am [interested] in science.|Tôi hứng thú với khoa học.|Science is [interesting].|Khoa học rất thú vị.|Interested mô tả người cảm nhận. Interesting mô tả thứ gợi hứng thú.|Người cũng có thể interesting nếu họ làm người khác chú ý.
practice-1-0|Please [read] the paragraph.|Hãy đọc đoạn văn.|Please [read aloud] so everyone can hear.|Hãy đọc to để mọi người nghe thấy.|Read chưa xác định đọc thầm hay thành tiếng. Aloud làm rõ yêu cầu.|Allowed đồng âm với aloud nhưng có nghĩa được phép.
practice-2-0|The printer is [near] the door.|Máy in ở gần cửa.|The printer is [next to] the door.|Máy in ở ngay cạnh cửa.|Near chỉ khoảng cách ngắn. Next to nhấn vào vị trí sát bên.|Nearly là gần như, không dùng thay near để chỉ vị trí.
practice-0-1|Let's meet [at] noon.|Gặp nhau lúc trưa nhé.|Let's meet [on] Friday.|Gặp nhau thứ Sáu nhé.|At cho thời điểm cụ thể, on cho ngày cụ thể.|Không thêm giới từ trước next Friday trong cách nói thông thường.
practice-1-1|[Each student] has a role.|Mỗi học viên có một vai trò.|[All students] have a role.|Tất cả học viên đều có vai trò.|Each xét từng cá nhân nên dùng số ít. All students là số nhiều.|All the information vẫn đi với động từ số ít vì information không đếm được.
practice-2-1|Can we meet [in] the morning?|Ta gặp buổi sáng được chứ?|Can we meet [on] Monday morning?|Ta gặp sáng thứ Hai được chứ?|Buổi nói chung đi với in. Buổi gắn với một ngày cụ thể đi với on.|Nói this morning mà không thêm in hay on.
practice-0-2|Please submit it [by] Friday.|Hãy nộp chậm nhất vào thứ Sáu.|The portal stays open [until] Friday.|Cổng nhận bài mở đến thứ Sáu.|By đặt hạn cho hành động hoàn tất, until chỉ trạng thái kéo dài.|Not until Friday thường có nghĩa phải đến thứ Sáu mới xảy ra.
practice-1-2|What [do we do] next?|Tiếp theo ta làm gì?|Do you know what [we do] next?|Bạn biết tiếp theo ta làm gì không?|Câu hỏi trực tiếp đảo trợ động từ, câu hỏi lồng giữ thứ tự chủ ngữ rồi động từ.|Who called giữ nguyên vì who là chủ ngữ.
practice-2-2|We [sent] it yesterday.|Hôm qua chúng tôi gửi rồi.|We [have already sent] it.|Chúng tôi đã gửi rồi.|Yesterday đặt sự việc vào mốc quá khứ đã khép lại. Hiện tại hoàn thành nhấn kết quả đến hiện tại.|Trong tiếng Anh Mỹ, already cũng thường đi với quá khứ đơn.
practice-0-3|The rate rose from 10% [to] 15%.|Tỷ lệ tăng từ 10% lên 15%.|The rate rose [by] five percentage points.|Tỷ lệ tăng thêm năm điểm phần trăm.|Chênh lệch tuyệt đối là 5 điểm phần trăm. Mức tăng tương đối là 50%.|Không viết tăng 5% khi muốn nói từ 10% lên 15%.
practice-1-3|I suggest [revising] the opening.|Tôi đề nghị sửa đoạn mở đầu.|I suggest [that you revise] the opening.|Tôi đề nghị bạn sửa đoạn mở đầu.|V-ing nêu việc cần làm. Mệnh đề với that nêu rõ người làm.|Tránh suggest you to revise. Với advise có thể nói advise you to revise.
practice-2-3|I hope [to hear] from you.|Tôi hy vọng nhận được tin bạn.|I look forward to [hearing] from you.|Tôi mong nhận được tin bạn.|To sau hope mở đầu nguyên mẫu, to sau look forward là giới từ.|Có thể dùng danh từ sau look forward to như your reply.
practice-0-4|The results [suggest] a link.|Kết quả gợi ý có mối liên hệ.|The results [establish] a link.|Kết quả xác lập được mối liên hệ.|Suggest thận trọng hơn establish, phù hợp khi bằng chứng còn hạn chế.|Ngay cả một liên hệ thống kê rõ cũng chưa tự chứng minh quan hệ nhân quả.
practice-1-4|[If I had known], I would have waited.|Nếu biết lúc đó, tôi đã đợi.|[Had I known], I would have waited.|Giá mà biết lúc đó, tôi đã đợi.|Đảo had lên đầu thay cho if trong điều kiện trái quá khứ.|Không giữ cả if lẫn đảo ngữ.
practice-2-4|We can start [provided that] you agree.|Chúng ta có thể bắt đầu với điều kiện bạn đồng ý.|We cannot start [unless] you agree.|Chúng ta không thể bắt đầu trừ khi bạn đồng ý.|Provided that nêu điều kiện cho phép. Unless nêu ngoại lệ của mệnh đề phủ định.|Hai câu gần nghĩa trong hội thoại, nhưng điều kiện đủ và điều kiện cần không luôn tương đương.
practice-0-5|[Despite] the small sample, the pattern persisted.|Dù mẫu nhỏ, xu hướng vẫn duy trì.|[Although] the sample was small, the pattern persisted.|Mặc dù mẫu nhỏ, xu hướng vẫn duy trì.|Despite đi với cụm danh từ. Although mở mệnh đề có động từ.|Có thể dùng despite the fact that trước mệnh đề đầy đủ.
practice-1-5|We require that she [submit] a report.|Chúng tôi yêu cầu cô ấy nộp báo cáo.|We know that she [submits] a report every month.|Chúng tôi biết cô ấy nộp báo cáo hằng tháng.|Submit là giả định thức sau yêu cầu. Submits tường thuật thói quen.|Trong tiếng Anh Anh cũng gặp should submit sau yêu cầu.
practice-2-5|[Only the reviewer] noticed the error.|Chỉ người rà soát phát hiện lỗi.|Only then [did we notice] the error.|Chỉ lúc đó chúng tôi mới phát hiện lỗi.|Only bổ nghĩa cho chủ ngữ thì giữ trật tự thường. Only then đầu câu kích hoạt đảo trợ động từ.|Sau did phải dùng notice, không dùng noticed.`;
for(const line of base.split('\n')){
  const [id,...data]=line.split('|');
  comparisons.set(id,pair(data));
}
const lexical = `borrow/lend|May I [borrow] your dictionary?|Tôi mượn từ điển của bạn được chứ?|Could you [lend] me your dictionary?|Bạn cho tôi mượn từ điển được chứ?|Người nhận borrow something from someone. Người cho lend something to someone.|Trong lend me a book, không thêm to trước me.|Can I lend your pen from you?
say/tell|She [said] hello to us.|Cô ấy chào chúng tôi.|She [told] us the news.|Cô ấy báo tin cho chúng tôi.|Say tập trung lời được nói. Tell thường nêu người tiếp nhận ngay sau động từ.|Say to someone, nhưng tell someone. Tell a story không cần nêu người nghe.|She said us the news.
speak/talk|I [speak] English at work.|Tôi nói tiếng Anh ở chỗ làm.|We [talk] about our plans.|Chúng tôi trò chuyện về kế hoạch.|Speak dùng khi nêu ngôn ngữ. Talk thường gợi trao đổi hai chiều.|Speak to và talk to đều có thể dùng với một người, tùy sắc thái.|I can speak in the English fluently.
affect/effect|Noise can [affect] sleep.|Tiếng ồn có thể ảnh hưởng giấc ngủ.|Noise has an [effect] on sleep.|Tiếng ồn có tác động lên giấc ngủ.|Affect thường là động từ tác động. Effect thường là danh từ chỉ kết quả.|Effect cũng là động từ trang trọng trong effect change, nghĩa là tạo ra thay đổi.|Noise has an affect on sleep.
economic/economical|We study [economic] growth.|Chúng tôi nghiên cứu tăng trưởng kinh tế.|The new engine is [economical].|Động cơ mới tiết kiệm nhiên liệu.|Economic liên quan đến nền kinh tế. Economical nhấn mạnh ít tốn nguồn lực.|Economic còn có thể chỉ tính khả thi về chi phí. Hãy chú ý danh từ đi kèm.|The report measures economical growth in GDP.
listen/hear|I can [hear] the rain.|Tôi nghe thấy tiếng mưa.|I often [listen to] the rain.|Tôi hay lắng nghe tiếng mưa.|Hear chỉ tiếp nhận âm thanh. Listen nhấn vào sự chú ý chủ động.|Listen có thể đứng một mình. Nếu nêu đối tượng thì thường cần to.|I listen the rain every night.
bring/take|Please [bring] it here.|Hãy mang nó đến đây.|Please [take] it there.|Hãy mang nó đến đó.|Bring hướng về điểm nhìn, take thường rời điểm nhìn.|Khi nói với người ở đích đến, có thể lấy vị trí người ấy làm mốc cho bring.|Please bring here it.
rise/raise|Prices [rose] in May.|Giá tăng vào tháng Năm.|The store [raised] its prices.|Cửa hàng tăng giá.|Rise diễn tả tự tăng. Raise có tác nhân làm thứ khác tăng và cần tân ngữ trong nghĩa này.|Các dạng chia là rise, rose, risen và raise, raised, raised.|Prices raised by ten percent.
accept/refuse|I [accepted] the invitation.|Tôi nhận lời mời.|I [refused] the invitation.|Tôi từ chối lời mời.|Hai động từ chỉ quyết định ngược nhau trước cùng một lời mời.|Có thể refuse to go. Khi nhận lời làm gì, thường nói agree to go.|I accepted to join the team.
read|I [read] before bed every night.|Tối nào tôi cũng đọc trước khi ngủ.|Last night I [read] two chapters.|Tối qua tôi đọc hai chương.|Hiện tại đọc /riːd/, quá khứ đọc /red/. Xác định mốc thời gian trước khi phát âm.|Trong have read, phân từ cũng đọc /red/. Giọng tổng hợp có thể cần cả câu để chọn âm.|Last night I readed two chapters.
lead|I [lead] a small team.|Tôi dẫn dắt một nhóm nhỏ.|The pipe was made of [lead].|Ống được làm bằng chì.|Động từ dẫn dắt đọc /liːd/, danh từ kim loại chì đọc /led/.|Quá khứ của động từ viết led, đồng âm với kim loại lead.|Yesterday I lead the team.
wind|The [wind] is strong today.|Hôm nay gió mạnh.|Please [wind] the clock.|Hãy lên dây cót đồng hồ.|Danh từ gió có âm /wɪnd/. Động từ quấn hoặc lên dây cót đọc /waɪnd/.|Dạng quá khứ wound của wind đọc /waʊnd/, khác danh từ vết thương /wuːnd/.|Please winded the clock.
their/there/they're|[Their] train is late.|Tàu của họ đến muộn.|[They're] waiting over there.|Họ đang đợi ở đằng kia.|Their chỉ sở hữu. They're rút gọn they are. There chỉ nơi chốn hoặc mở cấu trúc tồn tại.|Ba từ thường đồng âm. Thử thay bằng they are trước khi chọn cách viết.|Their waiting over there.
right/write|Turn [right] at the corner.|Rẽ phải ở góc đường.|Please [write] your name.|Hãy viết tên bạn.|Cả hai thường đọc /raɪt/. Right chỉ phía phải hoặc sự đúng, write là viết.|Trong write, w câm. Rite cũng đồng âm nhưng mang nghĩa nghi thức.|Please right your name on the form.
see/sea|I can [see] the lighthouse.|Tôi nhìn thấy ngọn hải đăng.|The [sea] is calm.|Biển lặng.|Cùng đọc /siː/. Sau can cần động từ see, sau the ở đây cần danh từ sea.|See còn có nghĩa hiểu trong I see. Không chọn nghĩa chỉ dựa vào âm.|I can sea the lighthouse.
schedule|[Schedule] a meeting for Friday.|Hãy đặt lịch họp vào thứ Sáu.|Our [schedule] is full.|Lịch của chúng ta đã kín.|Schedule dùng được như động từ đặt lịch hoặc danh từ lịch trình. Anh Anh thường có /ʃ/ ở đầu, Anh Mỹ thường là /sk/.|Biến thể /sk/ cũng xuất hiện ở Anh. Khác giọng không làm đổi nghĩa.|Our schedule are full.
either/neither|[Either] answer is acceptable.|Câu trả lời nào trong hai câu cũng được.|[Neither] answer is acceptable.|Cả hai câu trả lời đều không được.|Either cho phép chọn một trong hai, neither loại cả hai. Either có thể bắt đầu bằng /iː/ hoặc /aɪ/.|Không phân định cứng hai cách đọc theo quốc gia. Dùng either…or và neither…nor.|Neither answer are acceptable.
advertisement/advertising|I saw an [advertisement] for a course.|Tôi thấy một quảng cáo về khóa học.|She works in [advertising].|Cô ấy làm trong ngành quảng cáo.|Advertisement đếm được. Advertising thường chỉ hoạt động hoặc lĩnh vực. Advertisement thường nhấn âm hai ở Anh và âm đầu ở Mỹ.|Ad là dạng ngắn đếm được, như two ads. Không đếm lĩnh vực bằng advertisings.|I saw an advertising for a course.
live/leave|We [live] near the station.|Chúng tôi sống gần nhà ga.|We [leave] at six.|Chúng tôi khởi hành lúc sáu giờ.|Live nghĩa sống đọc /lɪv/. Leave đọc /liːv/. Chú ý chất nguyên âm và giữ âm cuối /v/.|Live trong live music là tính từ đọc /laɪv/.|We lives near the station.
full/fool|The room is [full].|Phòng đã đầy.|Do not [fool] yourself.|Đừng tự lừa mình.|Full đọc /fʊl/ với nguyên âm lỏng hơn. Fool đọc /fuːl/. Cả hai đều kết thúc bằng /l/.|Fool có thể làm danh từ hoặc động từ. Dùng full of khi mô tả vật chứa đầy thứ gì.|The room is full of peoples.
ship/sheep|The [ship] reached the port.|Con tàu đã tới cảng.|The [sheep] crossed the field.|Con cừu băng qua cánh đồng.|Ship /ʃɪp/ và sheep /ʃiːp/ khác nguyên âm. So cả vị trí lưỡi lẫn độ dài.|Số nhiều của sheep vẫn là sheep, còn ships có đuôi /s/.|Two sheeps crossed the field.`;
export const wordPairs = new Map<string,Comparison>();
const legacyRows = lexical.split('\n').map(line=>line.split('|'));
export const vocabularyLessons:GrammarLessonItem[]=[...legacyRows,...everydayContrasts].map(([words,...data],index)=>{
  const id='usage-'+words.split('/').join('-');
  const entry=pair(data);
  comparisons.set(id,entry);
  for (const word of words.split('/'))wordPairs.set(word,entry);
  const {left,right,why,exception}=entry;
  const wrong=data[6];
  const repairs=[
    'May I borrow your pen?','She told us the news.','I can speak English fluently.',
    'Noise has an effect on sleep.','The report measures economic growth in GDP.',
    'I listen to the rain every night.','Please bring it here.','Prices rose by ten percent.',
    'I agreed to join the team.','Last night I read two chapters.','Yesterday I led the team.',
    'Please wind the clock.',"They\'re waiting over there.",'Please write your name on the form.',
    'I can see the lighthouse.','Our schedule is full.','Neither answer is acceptable.',
    'I saw an advertisement for a course.','We live near the station.','The room is full of people.',
    'Two sheep crossed the field.'
  ];
  const correction=data[7] ?? repairs[index];
  const reason=data[8] ?? [
    'Dùng borrow khi chủ ngữ nhận bút từ người khác.', 'Tell nhận tân ngữ us trực tiếp.',
    'Khi nói về khả năng sử dụng ngôn ngữ, cụm chuẩn là speak English.', 'Sau an cần danh từ effect mang nghĩa tác động.',
    'Economic growth là tăng trưởng kinh tế.', 'Thêm to trước đối tượng lắng nghe.',
    'Đặt it ngay sau bring và trước here.', 'Giá tự tăng nên dùng rose.',
    'Khi nhận lời làm việc gì, dùng agree to V.', 'Quá khứ vẫn viết read và đọc /red/.',
    'Quá khứ của lead là led.', 'Sau please dùng động từ nguyên mẫu wind.',
    'Cần chủ ngữ và trợ động từ they are.', 'Động từ viết là write, chữ w câm.',
    'Can đi với động từ see.', 'Schedule số ít đi với is.', 'Neither answer là cụm số ít.',
    'Một mẫu quảng cáo là an advertisement.', 'Sau we dùng live.', 'People là số nhiều chỉ người ở đây. Peoples mang nghĩa các dân tộc.',
    'Sheep giữ nguyên ở số nhiều.'
  ][index];
  return {
    id,order:69+index,category:'pronunciation_vocab',
    level:everydayContrasts[index-legacyRows.length]?.[10] ??
      ([0,1,2,5,6,9,12,13,14,18,19,20].includes(index)?'A1-A2':'B1-B2'),
    title:words.split('/').join(' · '),subtitle:why,textbookRef:'English Studio',
    studyMethod:['Nghe từng câu rồi thử nói lại mà không nhìn chữ.', 'Thay chủ ngữ hoặc thời gian và giải thích vì sao bạn chọn từ đó.'],
    coreFormulas:[left,right].map((s,i)=>({label:i?'Cách dùng thứ hai':'Cách dùng thứ nhất',structure:s.focus,exampleEn:s.en,exampleVi:s.vi})),
    usageRules:[{rule:why,exampleEn:left.en,exampleVi:left.vi},{rule:exception,exampleEn:right.en,exampleVi:right.vi}],
    signalWords:words.split('/'),commonMistakes:[{wrong,right:correction,reason}],
    quickDrills:[{prompt:'Sửa lỗi trong câu “'+wrong+'”',options:[wrong,correction],answerIndex:1,explanationVi:reason}]
  };
});

// Giữ nguyên các chỉ số cũ để tiến độ đã lưu vẫn trỏ đúng câu.
export function comparisonDrills(entry:Comparison): GrammarQuizItem[] {
  const {left,right,why,exception}=entry;
  const unit=trackByTitle.get(entry.scope||'');
  if(unit){
    // Hai vế có thể đều đúng. Đối chiếu riêng với lỗi đã biên soạn.
    const [, , , , , , , ,bad,reason]=unit.pairs[0];
    return [
      {prompt:unit.title+' · Sửa câu · '+left.en.replace(left.focus,bad),
        options:[left.en,left.en.replace(left.focus,bad)],answerIndex:0,explanationVi:reason},
      {prompt:unit.title+' · Cụm nào xuất hiện trong câu “'+right.en.replace(right.focus,'______')+'” theo mẫu '+unit.pairs[0][3]+'?',
        options:[bad===right.focus?left.focus:bad,right.focus],answerIndex:1,explanationVi:why+' '+exception}
    ];
  }
  const questions:GrammarQuizItem[]=[];
  if(left.vi!==right.vi) {
    for(const [i,current] of [left,right].entries()) {
      questions.push({prompt:'Ghép với bản dịch trong bài “'+current.vi+'”',options:[left.en,right.en],answerIndex:i,explanationVi:why});
    }
  }
  for(const [current,other] of [[left,right],[right,left]]) {
    if(current.focus.toLowerCase()===other.focus.toLowerCase())continue;
    questions.push({prompt:'Khôi phục câu mẫu · '+current.en.replace(current.focus,'______')+' · '+current.vi,
      options:[current.focus,other.focus],answerIndex:0,explanationVi:current.en+' — '+why+' '+exception});
  }
  if(entry.scope)for(const q of questions)q.prompt=entry.scope+' · '+q.prompt;
  return questions;
}
