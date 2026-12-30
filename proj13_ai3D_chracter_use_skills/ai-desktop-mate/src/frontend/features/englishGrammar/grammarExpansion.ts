import {deepUnits} from './deepStudy';
import type { GrammarCategoryId } from './types';

export const levels = ['A1','A2','B1','B2','C1','C2'] as const;
export type Stage = typeof levels[number];
// Dấu ngoặc vuông chỉ đúng phần cần nghe, so sánh và điền vào chỗ trống.
type Pair = [
  formA:string, exampleA:string, meaningA:string,
  formB:string, exampleB:string, meaningB:string,
  why:string, exception:string, wrongFocus:string, correction:string
];
export type Unit = { level:Stage; cat:Exclude<GrammarCategoryId,'all'>; title:string; pairs:Pair[] };
export const units: Record<string,Unit> = {
  'offer': {level:'A1', cat:'verbs_modals', title:"Mời dùng một thứ hay mời cùng làm?", pairs:[
    [
      "Would you like + N?", "[Would you like] some tea?", "Bạn dùng chút trà nhé?",
      "Would you like + to V?", "Would you like [to join] us?", "Bạn có muốn tham gia cùng chúng tôi không?",
      "Sau would like có thể là thứ được mời hoặc to kèm hành động.", "Lời mời thường dùng some dù ở dạng hỏi. Any vẫn được nếu hỏi mở về lựa chọn.",
      "Would you likes", "Sau would dùng like nguyên mẫu."
    ]
  ]},
  'imperative': {level:'A1', cat:'clauses_syntax', title:"Chỉ dẫn và ngăn làm việc gì", pairs:[
    [
      "V + …", "[Keep] the door open.", "Hãy để cửa mở.",
      "Don't + V", "[Don't lock] the door.", "Đừng khóa cửa.",
      "Người nghe là chủ ngữ ngầm. Dùng động từ nguyên mẫu cho cả hai dạng.", "Với be cũng nói Don't be late. Có thể thêm please để làm dịu yêu cầu.",
      "Keeps", "Mệnh lệnh trực tiếp không thêm s."
    ]
  ]},
  'degree': {level:'A1', cat:'adj_adv', title:"Very, really và quite", pairs:[
    [
      "very + adj", "The lake is [very cold].", "Hồ rất lạnh.",
      "quite + adj", "The lake is [quite cold].", "Hồ khá lạnh.",
      "Very nhấn mạnh tính chất. Quite với tính từ có thang độ thường nhẹ hơn trong tiếng Anh Anh.", "Quite với impossible có thể mang nghĩa hoàn toàn. Không suy ra một mức cố định.",
      "cold very", "Đặt từ chỉ mức độ trước cold."
    ],
    [
      "really + V", "I [really like] this song.", "Tôi rất thích bài này.",
      "really + adj", "This song is [really good].", "Bài này hay thật.",
      "Really bổ nghĩa được cho cả động từ và tính từ. Very không trực tiếp bổ nghĩa cho like.", "Có thể đặt very much ở cuối câu với like.",
      "very like", "Dùng really like hoặc like ... very much."
    ]
  ]},
  'ability': {level:'A1', cat:'verbs_modals', title:"Có thể làm gì ở hiện tại và quá khứ?", pairs:[
    [
      "can + V", "I [can swim] now.", "Giờ tôi biết bơi.",
      "could + V", "I [could swim] at five.", "Năm tuổi tôi đã biết bơi.",
      "Can nói về khả năng hiện tại. Could với mốc quá khứ nói về khả năng đã có.", "Với một lần vượt khó thành công cụ thể thường dùng managed to.",
      "can to swim", "Can đi trực tiếp với động từ nguyên mẫu."
    ],
    [
      "cannot + V", "She [cannot drive] yet.", "Cô ấy chưa biết lái xe.",
      "couldn't + V", "She [couldn't drive] last year.", "Năm ngoái cô ấy chưa biết lái xe.",
      "Cannot và can't cùng nghĩa. Couldn't là dạng rút gọn của could not.", "Có thể dùng couldn't cho cả lần thất bại cụ thể trong quá khứ.",
      "doesn't can drive", "Không dùng trợ động từ do trước can."
    ]
  ]},
  'past-be': {level:'A1', cat:'tenses', title:"Was và were theo chủ ngữ", pairs:[
    [
      "I/he/she/it + was", "I [was] at home yesterday.", "Hôm qua tôi ở nhà.",
      "you/we/they + were", "You [were] at school yesterday.", "Hôm qua bạn ở trường.",
      "I dùng was khi kể chuyện có thật. You dùng were kể cả khi chỉ một người.", "Trong giả định trái thực tế có thể gặp If I were you.",
      "were", "Đây là lời kể sự thật với I."
    ],
    [
      "Was + S ...?", "[Was] she ill on Monday?", "Thứ Hai cô ấy ốm à?",
      "S + were not", "They [weren't] ill on Monday.", "Thứ Hai họ không ốm.",
      "Đảo was hoặc were khi hỏi. Đặt not sau be khi phủ định.", "Không dùng did với be làm động từ chính trong câu hỏi quá khứ thông thường.",
      "Did be", "Đưa was lên trước she."
    ]
  ]},
  'there': {level:'A1', cat:'clauses_syntax', title:"Giới thiệu sự vật với there", pairs:[
    [
      "There is + N số ít", "[There is] a café nearby.", "Gần đây có một quán cà phê.",
      "There are + N số nhiều", "[There are] two cafés nearby.", "Gần đây có hai quán cà phê.",
      "Dùng there để đưa sự vật mới vào câu. Chọn is hoặc are theo cụm danh từ.", "Trong hội thoại có thể nghe there's trước danh sách. Khi viết với danh từ số nhiều nên dùng there are.",
      "There are", "A café là số ít."
    ],
    [
      "Is there + N ...?", "[Is there] a bank on this street?", "Phố này có ngân hàng nào không?",
      "The + N + is + nơi chốn", "The bank [is opposite] the park.", "Ngân hàng đối diện công viên.",
      "Hỏi sự tồn tại khác với định vị một nơi đã biết.", "There trong The bank is there chỉ địa điểm và có thể được nhấn giọng.",
      "Does there is", "Đảo is lên trước there."
    ]
  ]},
  'present-be': {level:'A1', cat:'tenses', title:"Am, is và are trong câu đơn", pairs:[
    [
      "I am / he, she, it is", "I [am] ready.", "Tôi sẵn sàng rồi.",
      "you, we, they are", "We [are] ready.", "Chúng tôi sẵn sàng rồi.",
      "Chọn dạng be theo ngôi. She is ready dùng is vì she là ngôi ba số ít.", "You luôn đi với are trong hiện tại đơn chuẩn, dù chỉ một người.",
      "is", "I dùng am."
    ],
    [
      "Is + S ...?", "[Is] he busy today?", "Hôm nay anh ấy bận à?",
      "S + are not", "They [aren't] busy today.", "Hôm nay họ không bận.",
      "Đưa be lên trước chủ ngữ khi hỏi. Dùng am not, isn't hoặc aren't khi phủ định.", "Với I, dạng rút gọn phổ biến là I'm not.",
      "Does is", "Không thêm does vào câu hỏi với is."
    ]
  ]},
  'preference': {level:'A1', cat:'verbs_modals', title:"Like, love và hate với hoạt động", pairs:[
    [
      "love + V-ing", "We love [cycling] together.", "Chúng tôi rất thích đạp xe cùng nhau.",
      "hate + V-ing", "We hate [waiting] in traffic.", "Chúng tôi ghét chờ trong dòng xe.",
      "Like, love và hate đi cùng V-ing khi đánh giá một hoạt động.", "Các động từ này cũng có thể đi với to V. Không coi to V là sai trong mọi ngữ cảnh.",
      "cycle", "Không dùng động từ trần ngay sau love trong câu này."
    ]
  ]},
  'advice': {level:'A2', cat:'verbs_modals', title:"Khuyên nên làm hoặc nên tránh", pairs:[
    [
      "should + V", "You [should save] a copy.", "Bạn nên lưu một bản.",
      "shouldn't + V", "You [shouldn't delete] the original.", "Bạn không nên xóa bản gốc.",
      "Should gợi ý hành động tốt. Shouldn't khuyên tránh một việc.", "Trong The train should arrive soon, should diễn đạt dự đoán có căn cứ.",
      "should to save", "Sau should không có to."
    ]
  ]},
  'movement': {level:'A2', cat:'prepositions_conj', title:"Lộ trình và hướng di chuyển", pairs:[
    [
      "across + bề mặt", "We walked [across] the square.", "Chúng tôi đi bộ băng qua quảng trường.",
      "through + không gian", "We walked [through] the tunnel.", "Chúng tôi đi bộ xuyên qua đường hầm.",
      "Across nhấn mạnh từ bên này sang bên kia. Through nhìn đường đi từ bên trong.", "Một khu rừng có thể được nhìn như một vùng trên bản đồ hoặc một không gian bao quanh người đi.",
      "across of", "Chọn một giới từ theo cách nhìn đường đi."
    ],
    [
      "along + tuyến", "She ran [along] the canal.", "Cô ấy chạy dọc con kênh.",
      "into + đích bên trong", "She ran [into] the station.", "Cô ấy chạy vào nhà ga.",
      "Along theo chiều dài. Into đánh dấu chuyển từ ngoài vào trong.", "Enter đã mang nghĩa đi vào nên thường theo trực tiếp bởi nơi đến.",
      "along of", "Along đi trực tiếp với danh từ chỉ tuyến."
    ]
  ]},
  'desire': {level:'A2', cat:'verbs_modals', title:"Sở thích và mong muốn cụ thể", pairs:[
    [
      "like + V-ing", "I like [making] soup.", "Tôi thích nấu súp.",
      "would like + to V", "I'd like [to make] soup tonight.", "Tối nay tôi muốn nấu súp.",
      "Like mô tả sở thích. Would like nêu mong muốn ở tình huống cụ thể.", "Like to V cũng diễn tả thói quen hoặc lựa chọn có chủ đích.",
      "make", "Like cần danh động từ hoặc to V cho hoạt động này."
    ],
    [
      "want + to V", "I [want to book] a table.", "Tôi muốn đặt bàn.",
      "would like + N", "[I'd like] a table for two, please.", "Cho tôi xin bàn hai người.",
      "Want nêu ý muốn trực tiếp. I'd like thường mềm hơn khi yêu cầu dịch vụ.", "Want không mặc định bất lịch sự khi kể kế hoạch cá nhân.",
      "want book", "Dùng to khi nối want với hành động của cùng chủ ngữ."
    ]
  ]},
  'deduction': {level:'B1', cat:'verbs_modals', title:"Suy luận từ bằng chứng hiện tại", pairs:[
    [
      "must be + bổ ngữ", "All the lights are off. The shop [must be] closed.", "Đèn đều tắt. Chắc cửa hàng đã đóng.",
      "can't be + bổ ngữ", "People are still shopping. It [can't be] closed.", "Mọi người vẫn mua hàng. Không thể đã đóng cửa được.",
      "Must be là kết luận mạnh. Can't be bác bỏ một khả năng dựa trên dấu hiệu.", "Mustn't thường là cấm đoán. Đừng tự động dùng nó làm phủ định suy luận.",
      "must is", "Be không chia sau must."
    ]
  ]},
  'forecast': {level:'B1', cat:'verbs_modals', title:"Dự đoán và độ chắc chắn", pairs:[
    [
      "may / might + V", "It [might rain] tonight.", "Đêm nay có thể mưa.",
      "will probably + V", "It [will probably rain] tonight.", "Đêm nay nhiều khả năng sẽ mưa.",
      "May và might để ngỏ khả năng. Will probably nghiêng về khả năng có mưa.", "May và might không có tỉ lệ phần trăm cố định. Phủ định thường đặt probably trước won't.",
      "might rains", "Sau might dùng rain."
    ]
  ]},
  'past-answer': {level:'B1', cat:'clauses_syntax', title:"Đáp ngắn về quá khứ", pairs:[
    [
      "Did ...? Yes, S did.", "Did you call? Yes, I [did].", "Bạn đã gọi à? Rồi.",
      "Was ...? No, S wasn't.", "Was Kim there? No, she [wasn't].", "Kim ở đó à? Không.",
      "Lặp trợ động từ của câu hỏi và đổi ngôi cho phù hợp.", "Với Were you late? một người trả lời Yes, I was. Một nhóm trả lời Yes, we were.",
      "did called", "Did thay cho cả hành động trong câu đáp ngắn."
    ]
  ]},
  'speculation': {level:'B2', cat:'verbs_modals', title:"Suy đoán về một việc đang diễn ra", pairs:[
    [
      "might be + V-ing", "The line is busy. Jo [might be talking] to a client.", "Máy đang bận. Có thể Jo đang nói chuyện với khách.",
      "must be + V-ing", "I can hear Jo's voice. Jo [must be talking] to someone.", "Tôi nghe tiếng Jo. Chắc Jo đang nói chuyện với ai đó.",
      "Mức tin cậy thay đổi theo bằng chứng. Be và V-ing giữ điểm nhìn đang diễn ra.", "Với động từ trạng thái thường dùng might know. Can't be talking diễn đạt suy luận loại trừ.",
      "might talking", "Cần be để tạo thể tiếp diễn."
    ]
  ]},
  'mixed-future': {level:'C1', cat:'conditionals_wishes', title:"Điều kiện quá khứ và hệ quả tương lai", pairs:[
    [
      "If + had V3, would be V-ing", "If I had accepted, I [would be flying] tomorrow.", "Nếu đã nhận lời thì mai tôi sẽ đang trên chuyến bay.",
      "If + had V3, would have V3", "If I had accepted, I [would have flown] yesterday.", "Nếu đã nhận lời thì hôm qua tôi đã bay.",
      "Thời điểm hệ quả quyết định dùng tiếp diễn tương lai giả định hay hoàn thành quá khứ.", "Would have V3 cũng có thể nhìn từ một hạn chót trong tương lai. Hãy đọc mốc quy chiếu.",
      "would flying", "Tiếp diễn sau would cần be."
    ]
  ]},
  'story': {level:'C1', cat:'passive_reported', title:"Đổi điểm nhìn trong đoạn kể", pairs:[
    [
      "S + was V3, then S + V2", "I [was stopped] at the gate. I showed my pass and went in.", "Tôi bị chặn ở cổng. Tôi trình thẻ rồi vào.",
      "S + V2 + O, then S + V2", "A guard [stopped me] at the gate. She checked my pass and let me in.", "Một bảo vệ chặn tôi ở cổng. Cô ấy kiểm tra thẻ rồi cho tôi vào.",
      "Bị động giữ người kể làm chủ đề. Chủ động cho phép theo sát hành động của người gác.", "Nếu trách nhiệm của người hành động quan trọng, nêu rõ tác nhân bằng by hoặc dùng chủ động.",
      "was stop", "Sau was cần phân từ stopped."
    ]
  ]},
  'get-passive': {level:'C1', cat:'passive_reported', title:"Get, be và bị động giữ giới từ", pairs:[
    [
      "get + V3", "Our request [got turned down] twice.", "Yêu cầu của chúng tôi bị từ chối hai lần.",
      "be + V3", "Our request [was rejected] twice.", "Yêu cầu của chúng tôi bị bác hai lần.",
      "Get nhấn sự việc xảy ra và thường mang giọng hội thoại. Be trung tính hơn.", "Get promoted cũng có thể là sự kiện tốt. Get không luôn hàm ý bất lợi.",
      "got turn down", "Dùng phân từ turned và giữ down."
    ],
    [
      "S + be + V3 + giới từ", "Every complaint [was dealt with] promptly.", "Mọi khiếu nại đều được xử lý nhanh chóng.",
      "S + V + giới từ + O", "The team [dealt with] every complaint promptly.", "Nhóm xử lý nhanh mọi khiếu nại.",
      "Khi tân ngữ của deal with thành chủ ngữ, with vẫn phải ở lại.", "Không phải cụm chỉ nơi chốn nào cũng chuyển sang bị động tự nhiên. Xét quan hệ của động từ với giới từ.",
      "was dealt", "Deal mang nghĩa xử lý cần with ở đây."
    ]
  ]},
  'telling': {level:'C2', cat:'clauses_syntax', title:"Giới hạn dự đoán với no telling", pairs:[
    [
      "There is no telling + wh-clause", "[There is no telling] how long the repairs will take.", "Không tài nào đoán được sửa chữa sẽ mất bao lâu.",
      "It remains to be seen + whether", "[It remains to be seen] whether the repairs will last.", "Còn phải chờ xem việc sửa chữa có bền không.",
      "No telling nhấn mạnh tính khó đoán. Remains to be seen trì hoãn kết luận.", "Trong câu hỏi gián tiếp dùng thứ tự trần thuật, không đảo will lên trước chủ ngữ.",
      "There is no tell", "Sau no trong cấu trúc này cần telling."
    ]
  ]},
  'demand': {level:'C2', cat:'nouns_articles', title:"Lượng nhỏ và sắc thái đánh giá", pairs:[
    [
      "little demand for + N", "There is [little demand for] paper maps here.", "Ở đây hầu như không có nhu cầu về bản đồ giấy.",
      "a little demand for + N", "There is [a little demand for] paper maps here.", "Ở đây vẫn có chút nhu cầu về bản đồ giấy.",
      "Little nhấn sự thiếu hụt. A little thừa nhận một lượng nhỏ.", "Demands ở số nhiều có thể là những yêu cầu cụ thể. Little or no demand không loại trừ mức bằng không.",
      "few demand for", "Demand chỉ mức nhu cầu là không đếm được."
    ]
  ]},
  'how-article': {level:'C2', cat:'clauses_syntax', title:"Mạo từ sau cụm chỉ mức độ", pairs:[
    [
      "how + adj + a/an + N + S + V", "I hadn't realised [how patient a mentor] Lan was.", "Tôi không nhận ra Lan là người hướng dẫn kiên nhẫn đến thế.",
      "what + a/an + adj + N + S + V", "I hadn't realised [what a patient mentor] Lan was.", "Tôi chưa nhận ra Lan là một người hướng dẫn kiên nhẫn biết bao.",
      "How nhấn mức độ tính từ nên đặt tính từ trước mạo từ. What đưa vào cả cụm danh từ.", "Với danh từ số nhiều dùng what patient mentors they were, bỏ a.",
      "how a patient mentor", "Cụm how patient đứng trước a."
    ]
  ]},
  'surprise': {level:'C2', cat:'writing_exam', title:"Danh hóa phản ứng và đổi trọng tâm", pairs:[
    [
      "N + come as a surprise to + người", "The cancellation [came as a surprise to] our guests.", "Việc hủy sự kiện khiến khách mời bất ngờ.",
      "N + surprise + O", "The cancellation [surprised] our guests.", "Việc hủy sự kiện đã làm khách mời ngạc nhiên.",
      "Cụm danh từ dễ thêm mức độ như a complete surprise. Động từ trực tiếp gọn hơn.", "Trong come as no surprise, no thay thế mạo từ a.",
      "came as a surprise", "Cần to trước người cảm thấy bất ngờ."
    ]
  ]},
  'whatsoever': {level:'C2', cat:'nouns_articles', title:"Nhấn mạnh phủ định tuyệt đối", pairs:[
    [
      "no + N + whatsoever", "We found [no evidence whatsoever] of tampering.", "Chúng tôi hoàn toàn không tìm thấy bằng chứng can thiệp.",
      "not + the slightest + N", "We didn't find [the slightest trace] of glue.", "Chúng tôi không tìm thấy chút dấu keo nào.",
      "Whatsoever đứng sau cụm bị phủ định. The slightest dùng mức nhỏ nhất để phủ định toàn thang.", "Whatsoever cũng đi với any trong câu hỏi nhấn mạnh. Không ghép didn't với no trong văn viết chuẩn.",
      "no whatsoever evidence", "Đặt whatsoever sau evidence."
    ]
  ]},
  'height': {level:'C2', cat:'prepositions_conj', title:"Đỉnh điểm của một giai đoạn", pairs:[
    [
      "at the height of + N", "The bridge closed [at the height of] the storm.", "Cầu đóng đúng lúc bão mạnh nhất.",
      "at its height", "The storm was [at its height] when the bridge closed.", "Bão đang ở đỉnh điểm khi cầu đóng.",
      "Of nêu rõ sự việc. Its dẫn ngược về sự việc đã biết.", "At a height of đi với số đo độ cao, không chỉ đỉnh điểm diễn biến.",
      "at the height in", "Dùng the trước height và of trước tên sự việc."
    ]
  ]},
  'counterweight': {level:'C2', cat:'conditionals_wishes', title:"Điều kiện loại trừ một yếu tố", pairs:[
    [
      "Were it not for + N", "[Were it not for] the reef, waves would reach the road.", "Nếu không nhờ rạn san hô, sóng sẽ tràn tới đường.",
      "Had it not been for + N", "[Had it not been for] the reef, waves would have reached the road.", "Nếu khi đó không nhờ rạn san hô, sóng đã tràn tới đường.",
      "Were loại bỏ yếu tố ở hiện tại. Had been nhìn lại yếu tố đã ngăn một hệ quả.", "Khi đảo trợ động từ thì bỏ if. Với if, viết if it were not for.",
      "Were not it for", "Not đứng sau chủ ngữ it trong lối đảo này."
    ]
  ]},
  'stance': {level:'C2', cat:'verbs_modals', title:"Nhượng bộ và dè dặt khi phản biện", pairs:[
    [
      "S + may well V, but …", "The plan [may well work], but it ignores costs.", "Kế hoạch rất có thể khả thi, nhưng lại bỏ qua chi phí.",
      "It could be argued that …", "[It could be argued] that the plan ignores costs.", "Có thể lập luận rằng kế hoạch bỏ qua chi phí.",
      "May well công nhận khả năng trước khi phản biện. Bị động vô nhân xưng giảm mức cam kết của người viết.", "May as well thường nêu lựa chọn hợp lý khi không có phương án tốt hơn.",
      "may well works", "Không chia work sau may."
    ]
  ]},
  'alternative': {level:'C2', cat:'verbs_modals', title:"Không có lựa chọn tốt hơn", pairs:[
    [
      "might as well + V", "We [might as well walk] since the bus has gone.", "Xe đã đi rồi, ta đi bộ cũng được.",
      "might well + V", "We [might well walk] home if the weather improves.", "Rất có thể chúng ta sẽ đi bộ về nếu trời đẹp lên.",
      "As well biến suy đoán thành gợi ý thực dụng. May as well cũng dùng được.", "Might as well have walked có thể là nhận xét chua chát về việc đã qua.",
      "might as well to walk", "As well không làm thay đổi dạng nguyên mẫu sau might."
    ]
  ]},
  'scope': {level:'C2', cat:'clauses_syntax', title:"Phạm vi phủ định với necessarily", pairs:[
    [
      "not necessarily + adj", "A higher price is [not necessarily better].", "Giá cao hơn chưa chắc tốt hơn.",
      "necessarily + adj", "A failed safety check is [necessarily disqualifying] under this rule.", "Theo quy định này, trượt kiểm tra an toàn tất yếu dẫn tới bị loại.",
      "Not necessarily phủ nhận tính tất yếu. Necessarily xác nhận hệ quả bắt buộc.", "Không thể suy từ not necessarily better ra necessarily worse.",
      "not necessary better", "Cần trạng từ necessarily bổ nghĩa cho better."
    ]
  ]},
  'many-a': {level:'C2', cat:'nouns_articles', title:"Nhấn số lượng bằng danh từ số ít", pairs:[
    [
      "many a + N số ít + V số ít", "[Many a traveller has] missed this turn.", "Đã có biết bao lữ khách bỏ lỡ chỗ rẽ này.",
      "many + N số nhiều + V số nhiều", "[Many travellers have] missed this turn.", "Nhiều lữ khách đã bỏ lỡ chỗ rẽ này.",
      "Many a xét từng người với sắc thái văn chương. Many thông thường đi với số nhiều.", "Dùng many an trước nguyên âm như many an hour.",
      "Many a traveller have", "Danh từ trung tâm traveller ở số ít."
    ]
  ]},
  'concession': {level:'C2', cat:'clauses_syntax', title:"Nhượng bộ rút gọn và lý do giới hạn", pairs:[
    [
      "although + V3", "[Although revised] twice, the draft still lacked detail.", "Dù đã sửa hai lần, bản thảo vẫn thiếu chi tiết.",
      "in that + clause", "The draft improved [in that] it cited primary sources.", "Bản thảo tiến bộ ở chỗ đã dẫn nguồn sơ cấp.",
      "Although dẫn điều trái kỳ vọng. In that giới hạn nhận xét vào một khía cạnh.", "Chủ ngữ ngầm của revised phải là đối tượng được sửa. Giữ mệnh đề đầy đủ nếu đổi chủ ngữ.",
      "Although was revised", "Khi lược chủ ngữ của bị động này, lược luôn was."
    ]
  ]},
  'nor': {level:'C2', cat:'clauses_syntax', title:"Thêm một phủ định và đảo ngữ", pairs:[
    [
      "negative clause, nor + aux + S", "She did not reply, [nor did she] call back.", "Cô ấy không trả lời, cũng chẳng gọi lại.",
      "and + S + not ... either", "She did not reply, [and she did not] call back either.", "Cô ấy không trả lời và cũng không gọi lại.",
      "Nor ở đầu mệnh đề thứ hai kéo trợ động từ lên trước chủ ngữ. And giữ thứ tự thông thường.", "Khi nor chỉ nối hai danh từ như neither tea nor coffee thì không đảo ngữ.",
      "nor she did", "Đảo did lên trước she sau nor."
    ]
  ]},
  'nonfinite': {level:'C2', cat:'passive_reported', title:"Hoàn thành bị động trong mệnh đề phi hữu hạn", pairs:[
    [
      "having been + V3", "[Having been warned] twice, he changed course.", "Sau khi được cảnh báo hai lần, anh ấy đổi hướng.",
      "to have been + V3", "He appears [to have been warned] twice.", "Có vẻ anh ấy đã được cảnh báo hai lần.",
      "Having been mở mệnh đề phụ về việc xảy ra trước. To have been làm bổ ngữ cho appears.", "Không dùng cụm mở đầu nếu chủ ngữ mệnh đề chính không phải người nhận cảnh báo.",
      "Having be warned", "Sau having dùng been trước phân từ bị động."
    ]
  ]},
  'as-if': {level:'C2', cat:'clauses_syntax', title:"So sánh giả định dạng rút gọn", pairs:[
    [
      "as if + to V", "He raised a hand [as if to object].", "Anh giơ tay như thể định phản đối.",
      "as if + V-ing", "He tilted his head [as if listening].", "Anh nghiêng đầu như thể đang lắng nghe.",
      "To V hướng tới hành động sắp làm. V-ing gợi hành động đang diễn ra.", "Nếu đổi chủ thể, giữ mệnh đề đầy đủ như as if someone had called him.",
      "as if to objecting", "To ở đây mở đầu động từ nguyên mẫu."
    ]
  ]},
  'negative-emphasis': {level:'C2', cat:'clauses_syntax', title:"Phủ định nhấn mạnh và tiêu điểm", pairs:[
    [
      "Not a + N + aux + S + V", "[Not a word did he say] during lunch.", "Suốt bữa trưa anh không nói một lời.",
      "not ... in the least", "He was [not in the least] worried.", "Anh không hề lo lắng chút nào.",
      "Đưa tân ngữ phủ định lên đầu tạo đảo ngữ. Cụm in the least bổ nghĩa cho mức độ.", "Nếu chính cụm phủ định là chủ ngữ, không đảo như Not a word was spoken.",
      "Not a word he said", "Tân ngữ được đưa lên đầu câu trần thuật nên cần did trước he."
    ]
  ]},
  'can-question': {level:'A1', cat:'verbs_modals', title:"Đề nghị giúp và nhờ người khác", pairs:[
    [
      "Can I + V …?", "[Can I carry] your bag?", "Tôi xách túi giúp bạn nhé?",
      "Can you + V …?", "[Can you carry] my bag?", "Bạn xách túi giúp tôi nhé?",
      "Người làm hành động là chủ ngữ sau can. Đổi I sang you làm đổi vai người giúp.", "Can I cũng có thể xin phép như Can I leave early? Hãy xét ai được lợi từ hành động.",
      "Do I can carry", "Đảo can trực tiếp, không dùng do."
    ]
  ]},
  'quantity-there': {level:'A2', cat:'nouns_articles', title:"There với danh từ chỉ lượng", pairs:[
    [
      "There is + N không đếm được", "[There is] milk in the fridge.", "Trong tủ lạnh có sữa.",
      "There are + a lot of + N số nhiều", "[There are] a lot of bottles in the fridge.", "Trong tủ lạnh có nhiều chai.",
      "Xét danh từ sau a lot of. Với milk vẫn dùng there is a lot of milk.", "Khi đếm các phần riêng, dùng two bottles of milk và chia theo bottles.",
      "There are", "Milk ở đây chỉ chất lỏng không đếm được."
    ]
  ]},
  'there-modal': {level:'B1', cat:'clauses_syntax', title:"Sự tồn tại và mức độ chắc chắn", pairs:[
    [
      "There + modal + be", "There [may be] a spare key upstairs.", "Trên gác có thể có chìa khóa dự phòng.",
      "There + be + no + N", "There [is no] spare key here.", "Ở đây không có chìa khóa dự phòng.",
      "May be chỉ khả năng. No đứng trước danh từ để phủ nhận sự tồn tại.", "Maybe viết liền là trạng từ, như Maybe there is a key.",
      "may is", "Sau may giữ nguyên be."
    ]
  ]},
  'seem': {level:'B2', cat:'clauses_syntax', title:"Nêu nhận định về điều quan sát được", pairs:[
    [
      "There seems to be + N số ít", "There [seems to be] a leak.", "Hình như có chỗ rò.",
      "There appear to be + N số nhiều", "There [appear to be] two leaks.", "Dường như có hai chỗ rò.",
      "Seem và appear làm nhẹ kết luận. Trong văn viết, chia động từ theo cụm danh từ sau be.", "Với It seems that there are two leaks, seems chia theo it.",
      "seem to be", "A leak là số ít nên dùng seems."
    ]
  ]},
  'shall': {level:'A2', cat:'verbs_modals', title:"Shall I và shall we", pairs:[
    [
      "Shall I + V …?", "[Shall I open] the window?", "Để tôi mở cửa sổ nhé?",
      "Shall we + V …?", "[Shall we open] the windows?", "Chúng ta mở các cửa sổ nhé?",
      "Shall I đề nghị mình làm, shall we gợi ý cùng làm hoặc cùng quyết định.", "Trong tiếng Anh Mỹ, người nói cũng hay dùng Should we hoặc Why don't we cho gợi ý.",
      "Shall I to open", "Không dùng to sau shall."
    ]
  ]},
  'lets': {level:'A2', cat:'clauses_syntax', title:"Cùng làm và tự đề nghị", pairs:[
    [
      "Let's + V", "[Let's check] the address.", "Mình cùng kiểm tra địa chỉ nhé.",
      "Let me + V", "[Let me check] the address.", "Để tôi kiểm tra địa chỉ.",
      "Let's bao gồm người nghe. Let me xin nhận phần việc về mình.", "Phủ định gợi ý thường dùng Let's not rush.",
      "Let's to check", "Let đi với động từ trần sau tân ngữ."
    ]
  ]},
  'ought': {level:'B1', cat:'verbs_modals', title:"Ought to khi đưa lời khuyên", pairs:[
    [
      "S + ought to + V", "We [ought to thank] the volunteers.", "Chúng ta nên cảm ơn các tình nguyện viên.",
      "S + should + V", "We [should thank] our hosts.", "Chúng ta nên cảm ơn chủ nhà.",
      "Ought cần to. Should trực tiếp đi với động từ nguyên mẫu và phổ biến hơn trong hội thoại.", "Có thể lược phần sau to khi nghĩa đã rõ, như Yes, we ought to.",
      "ought thank", "Giữ to trong ought to thank."
    ]
  ]},
  'dare': {level:'B2', cat:'verbs_modals', title:"Dare như động từ thường và tình thái", pairs:[
    [
      "S + dare(s) to V", "He [dares to disagree] in public.", "Anh ấy dám công khai bất đồng.",
      "S + dare not + V", "He [dare not disagree] in public.", "Anh ấy không dám công khai bất đồng.",
      "Dạng thường chia theo ngôi. Dạng tình thái phủ định không thêm s và không cần do.", "He doesn't dare to disagree cũng đúng. Sau don't dare đôi khi bỏ to.",
      "dares disagreeing", "Dare với nghĩa có can đảm không dùng V-ing làm bổ ngữ ở đây."
    ]
  ]},
  'dare-question': {level:'C1', cat:'verbs_modals', title:"Chất vấn hay dự đoán với dare", pairs:[
    [
      "How dare + S + V!", "[How dare you interrupt] her!", "Sao anh dám ngắt lời cô ấy!",
      "I dare say + clause", "[I dare say] she will finish soon.", "Tôi đoán cô ấy sẽ xong sớm.",
      "How dare thể hiện phẫn nộ. I dare say là cụm cố định nêu phỏng đoán.", "Dare someone to do something lại là thách ai làm việc gì.",
      "How do dare you interrupt", "Dare ở đây tự đảo lên trước you."
    ]
  ]},
  'ought-negative': {level:'C2', cat:'verbs_modals', title:"Phủ định và chất vấn với ought", pairs:[
    [
      "ought not to + V", "They [ought not to disclose] the names.", "Họ không nên tiết lộ tên.",
      "Oughtn't + S + to V …?", "[Oughtn't they to disclose] the costs?", "Chẳng phải họ nên công khai chi phí sao?",
      "Not theo ngay ought. Khi hỏi rút gọn, đưa oughtn't lên trước chủ ngữ.", "Trong hội thoại thường gặp Shouldn't they disclose …? với động từ trần.",
      "ought not disclose to", "Đặt to ngay trước disclose."
    ]
  ]},
  'need-question': {level:'C2', cat:'verbs_modals', title:"Need trong câu hỏi tu từ", pairs:[
    [
      "Need + S + V …?", "[Need I remind] you of our agreement?", "Tôi có cần nhắc anh về thỏa thuận của ta không?",
      "Do + S + need to V …?", "[Do I need to sign] both copies?", "Tôi có cần ký cả hai bản không?",
      "Need tình thái cho phép đảo trực tiếp trong câu hỏi trang trọng. Need thông thường cần do và to.", "Needn't have signed hàm ý đã ký dù không cần. Didn't need to sign tự nó không xác nhận có ký hay chưa.",
      "Need I to remind", "Need tình thái nối trực tiếp với remind."
    ]
  ]},
  'warning': {level:'C2', cat:'clauses_syntax', title:"Cảnh cáo và giao trách nhiệm", pairs:[
    [
      "Don't you + V!", "[Don't you touch] that switch!", "Cấm con đụng vào công tắc đó!",
      "Let + O + V", "[Let them decide] who should lead.", "Cứ để họ quyết định ai nên dẫn dắt.",
      "You nêu đích danh người bị cảnh cáo. Let chuyển quyền quyết định sang người khác.", "Don't you …? cũng có thể là câu hỏi phủ định. Ngữ điệu và ngữ cảnh quyết định.",
      "Don't you to touch", "Sau don't và chủ ngữ nhấn mạnh dùng động từ trần."
    ]
  ]},
  'imperative-condition': {level:'C1', cat:'clauses_syntax', title:"Mệnh lệnh với hệ quả ngầm", pairs:[
    [
      "V … and + clause", "[Press this button and] the screen will light up.", "Nhấn nút này thì màn hình sẽ sáng.",
      "V … or + clause", "[Save now or] you will lose your changes.", "Lưu ngay kẻo mất các thay đổi.",
      "And dẫn hệ quả nếu thực hiện. Or nêu hệ quả nếu bỏ qua.", "Trong Mix and serve, and chỉ nối hai bước, không mở một hệ quả có chủ ngữ.",
      "Presses this button and", "Mệnh lệnh dùng dạng nguyên mẫu press."
    ]
  ]},
  'reciprocal': {level:'B2', cat:'persons_pronouns', title:"Tương hỗ và tự tác động", pairs:[
    [
      "each other / one another", "The partners blamed [each other].", "Hai cộng sự đổ lỗi cho nhau.",
      "themselves", "The partners blamed [themselves].", "Các cộng sự tự trách mình.",
      "Mỗi người tác động tới người kia khi dùng each other. Themselves hướng về chính chủ thể.", "Không có quy tắc bắt buộc phải đổi sang one another khi có hơn hai người.",
      "each others", "Each other không nhận s số nhiều."
    ]
  ]},
  'one-ones': {level:'B1', cat:'persons_pronouns', title:"Thay danh từ đếm được bằng one và ones", pairs:[
    [
      "adj + one", "I prefer the [green one].", "Tôi thích cái màu xanh lá hơn.",
      "adj + ones", "I prefer the [green ones].", "Tôi thích những cái màu xanh lá hơn.",
      "One thay cho danh từ đếm được số ít đã rõ. Ones thay cho số nhiều.", "Không dùng one thay một lượng không đếm được như water khi không quy chiếu đến chai hoặc loại.",
      "one green", "Đặt tính từ trước từ thay thế one."
    ]
  ]},
  'linking': {level:'A2', cat:'verbs_modals', title:"Cảm giác và cách thực hiện", pairs:[
    [
      "linking verb + adj", "The soup [smells wonderful].", "Món súp thơm tuyệt.",
      "action verb + adv", "The chef [sniffed carefully] before tasting it.", "Đầu bếp ngửi kỹ trước khi nếm.",
      "Sau động từ nối, tính từ mô tả chủ ngữ. Với hành động, trạng từ mô tả cách làm.", "Một động từ như smell có thể mang vai trò khác khi chủ ngữ chủ động ngửi vật gì.",
      "smell wonderful", "Soup là số ít, dùng smells rồi đến tính từ mô tả mùi."
    ]
  ]},
  ...deepUnits,
};
