import type { Unit } from './grammarExpansion';

export const trackNames=["Sắc thái nghĩa","Ngoại lệ","Cú pháp nâng cao","Giao tiếp và hàm ý","Liên kết diễn ngôn","Anh Anh và Anh Mỹ","Viết học thuật","Lỗi người Việt hay gặp","Viết lại câu","Ngữ pháp và logic"] as const;
export type DeepUnit = Unit & { track:number; also:string[] };
// Mỗi bài so sánh hai ngữ cảnh. Chỉ chấp nhận các cách điền thay thế được duyệt cho vế đầu.
export const deepUnits:Record<string,DeepUnit>={
  'deep-like': {track:0, level:'A1', cat:'adj_adv', title:"Thích và muốn ngay", also:["enjoy"], pairs:[[
    "like + N", "I [like] apple juice.", "Tôi thích nước ép táo.",
    "would like + N", "I [would like] some apple juice now.", "Giờ tôi muốn uống nước ép táo.",
    "Like nói về sở thích. Would like nêu mong muốn lúc này.", "I'd like rút gọn would, không phải had.",
    "likes", "I đi với like."
  ]]},
  'deep-near': {track:0, level:'A2', cat:'adj_adv', title:"Ở gần và ở ngay cạnh", also:["close to"], pairs:[[
    "near + N", "We live [near] the museum.", "Ta sống gần bảo tàng.",
    "next to + N", "We live [next to] the museum.", "Ta sống sát bên bảo tàng.",
    "Near chỉ khoảng cách nhỏ. Next to ngụ ý liền kề.", "Nearby thường không đứng trực tiếp trước the museum như giới từ.",
    "nearly to", "Dùng near hoặc close to trước địa điểm."
  ]]},
  'deep-few': {track:0, level:'B1', cat:'adj_adv', title:"Một ít hay gần như hết", also:["some"], pairs:[[
    "a few + N số nhiều", "I have [a few] coins left.", "Tôi vẫn còn vài đồng.",
    "few + N số nhiều", "I have [few] coins left.", "Tôi chẳng còn mấy đồng.",
    "A few nhấn phần còn lại. Few nhìn từ phía thiếu hụt.", "Quite a few lại chỉ một số lượng đáng kể.",
    "a little", "Coins đếm được."
  ]]},
  'deep-likely': {track:0, level:'B2', cat:'adj_adv', title:"Độ chắc của dự báo", also:["will probably rise"], pairs:[[
    "be likely to + V", "Our costs [are likely to rise].", "Chi phí có khả năng tăng.",
    "be bound to + V", "Our costs [are bound to rise].", "Chi phí gần như chắc chắn tăng.",
    "Likely cho phép nghi ngờ. Bound to thể hiện niềm tin rất mạnh.", "Be bound by a rule nói về sự ràng buộc.",
    "is likely to rise", "Costs chia số nhiều."
  ]]},
  'deep-concede': {track:0, level:'C1', cat:'adj_adv', title:"Công nhận một phần", also:["could well help"], pairs:[[
    "may well + V, but …", "The change [may well help], but it costs more.", "Thay đổi này rất có thể hữu ích nhưng tốn hơn.",
    "may as well + V", "We [may as well try] it while it is free.", "Nhân lúc miễn phí ta thử cũng được.",
    "May well đánh giá khả năng. May as well đề xuất khi không có lựa chọn tốt hơn.", "May well không hứa kết quả.",
    "may well helps", "Sau may giữ nguyên mẫu."
  ]]},
  'deep-reserve': {track:0, level:'C2', cat:'adj_adv', title:"Phủ nhận có giới hạn", also:["not fully convinced"], pairs:[[
    "not entirely + Adj", "I am [not entirely convinced] by this account.", "Tôi chưa hoàn toàn tin lời kể này.",
    "not … in the least", "I am [not in the least convinced] by this account.", "Tôi chẳng tin lời kể này chút nào.",
    "Entirely để ngỏ mức đồng tình. In the least phủ nhận cả mức tối thiểu.", "Lời nói giảm có thể hàm ý mạnh hơn mặt chữ.",
    "not entire convinced", "Dùng trạng từ trước phân từ."
  ]]},
  'deep-article': {track:1, level:'A1', cat:'nouns_articles', title:"Mạo từ theo âm đầu", also:["one hour"], pairs:[[
    "an + nguyên âm đầu", "We waited for [an hour].", "Chúng tôi đợi một giờ.",
    "a + phụ âm đầu", "She wears [a uniform].", "Cô mặc đồng phục.",
    "Hour câm h, uniform bắt đầu bằng âm /j/.", "Chữ u không quyết định một mình. So sánh an umbrella.",
    "a hour", "Hour mở đầu bằng nguyên âm."
  ]]},
  'deep-plural': {track:1, level:'A2', cat:'nouns_articles', title:"Danh từ chỉ đồ đôi", also:[], pairs:[[
    "a pair of + N + is", "This pair of jeans [is] mine.", "Chiếc quần bò này là của tôi.",
    "jeans + are", "These jeans [are] mine.", "Quần bò này là của tôi.",
    "Chủ ngữ ở câu đầu có trung tâm là pair.", "Two pairs of jeans đi với are.",
    "are", "Pair số ít."
  ]]},
  'deep-state': {track:1, level:'B1', cat:'nouns_articles', title:"Trạng thái và hành động", also:["believe"], pairs:[[
    "think + clause", "I [think] the plan is sound.", "Tôi cho rằng kế hoạch ổn.",
    "be thinking about + N", "I [am thinking about] the plan.", "Tôi đang cân nhắc kế hoạch.",
    "Think nêu ý kiến thường ở thể đơn. Thinking about diễn tả quá trình.", "Không cấm tiếp diễn với mọi nghĩa của think.",
    "thinks", "Dùng nguyên mẫu với I."
  ]]},
  'deep-future': {track:1, level:'B2', cat:'nouns_articles', title:"Will trong mệnh đề if", also:["are willing to wait"], pairs:[[
    "if + will + V", "If you [will wait] here, I'll get the keys.", "Nếu bạn chịu đợi ở đây tôi sẽ đi lấy chìa.",
    "if + present", "If the rain [stops], we'll leave.", "Nếu mưa tạnh ta sẽ đi.",
    "Will biểu thị sự sẵn lòng, còn stops nêu điều kiện dự báo.", "Không bỏ will máy móc khi nó nêu thiện chí.",
    "will waits", "Will đi với nguyên mẫu."
  ]]},
  'deep-agreement': {track:1, level:'C1', cat:'nouns_articles', title:"Số nhiều theo nghĩa", also:["are still"], pairs:[[
    "a number of + N + V số nhiều", "A number of seats [remain] empty.", "Một số ghế vẫn trống.",
    "the number of + N + V số ít", "The number of seats [remains] unchanged.", "Số ghế vẫn không đổi.",
    "A number of lượng hóa seats. The number chỉ một con số.", "Danh từ gần động từ chưa chắc là trung tâm.",
    "remains", "A number of seats là nhiều ghế."
  ]]},
  'deep-inversion': {track:1, level:'C2', cat:'nouns_articles', title:"Khi nào only không đảo", also:["Mira alone noticed"], pairs:[[
    "only + chủ ngữ", "[Only Mira noticed] the change.", "Chỉ Mira nhận ra thay đổi.",
    "only after + thời gian + aux + S", "Only after noon [did Mira notice] the change.", "Mãi sau trưa Mira mới nhận ra thay đổi.",
    "Only bổ nghĩa chủ ngữ giữ trật tự kể. Trạng ngữ hạn định đầu câu kéo trợ động từ lên trước.", "Only yesterday có thể là cụm đứng riêng trong lời đáp.",
    "Only did Mira notice", "Trong câu này only giới hạn người nhận ra."
  ]]},
  'deep-parts': {track:2, level:'A1', cat:'clauses_syntax', title:"Nhận diện vị ngữ", also:["feels tired"], pairs:[[
    "S + be + Adj", "My brother [is tired].", "Anh tôi mệt.",
    "S + V + O", "My brother [needs rest].", "Anh tôi cần nghỉ.",
    "Tired mô tả chủ ngữ qua be, rest là tân ngữ của needs.", "Trong câu mệnh lệnh như Rest now chủ ngữ thường ẩn.",
    "tired", "Câu kể này cần động từ nối."
  ]]},
  'deep-recipient': {track:2, level:'A2', cat:'clauses_syntax', title:"Hai vị trí người nhận", also:["handed me a ticket"], pairs:[[
    "V + người + vật", "Kim [gave me a ticket].", "Kim đưa tôi một vé.",
    "V + vật + to + người", "Kim [gave a ticket to me].", "Kim đưa một vé cho tôi.",
    "Cả hai truyền cùng sự việc. Phần cuối thường nhận trọng tâm.", "Explain dùng explain it to me, tránh explain me it.",
    "gave I a ticket", "Dùng đại từ tân ngữ me làm người nhận."
  ]]},
  'deep-subject': {track:2, level:'B1', cat:'clauses_syntax', title:"Ai thực hiện hành động phụ", also:["asked Lan if she would call"], pairs:[[
    "ask + O + to V", "I [asked Lan to call] the nurse.", "Tôi nhờ Lan gọi y tá.",
    "promise + O + that-clause", "I [promised Lan that I would call] the nurse.", "Tôi hứa với Lan rằng tôi sẽ gọi y tá.",
    "Sau ask người được nhờ gọi. Mệnh đề sau promise nói rõ người hứa sẽ gọi.", "Để rõ chủ thể có thể dùng I promised Lan that I would call.",
    "asked Lan call", "Ask cần to trước động từ khi nhờ ai làm."
  ]]},
  'deep-attachment': {track:2, level:'B2', cat:'clauses_syntax', title:"Cụm giới từ bổ nghĩa cho đâu", also:["a boy who had a telescope"], pairs:[[
    "V + O + with + N", "I saw [a boy with a telescope].", "Tôi thấy một cậu bé có kính thiên văn.",
    "using + N, S + V", "[Using a telescope], I saw a boy.", "Tôi dùng kính thiên văn nhìn thấy cậu bé.",
    "With có thể gắn vào danh từ hoặc hành động nhìn. Đưa using ra đầu để xác định người dùng.", "Câu đầu có hai cách đọc khi thiếu ngữ cảnh.",
    "a boy who have a telescope", "A boy ở ngôi ba số ít."
  ]]},
  'deep-absolute': {track:2, level:'C1', cat:'clauses_syntax', title:"Mệnh đề tuyệt đối có chủ thể riêng", also:["With the doors locked"], pairs:[[
    "N + V3, S + V", "[The doors now locked], we went upstairs.", "Sau khi cửa đã khóa, chúng tôi lên lầu.",
    "Having V3, S + V", "[Having locked the doors], we went upstairs.", "Khóa cửa xong chúng tôi lên lầu.",
    "Doors là chủ thể của locked. Having locked nhận chủ thể we.", "Câu đầu không khẳng định ai khóa cửa.",
    "The doors been locked", "Cần having trước been trong cụm hoàn thành."
  ]]},
  'deep-binding': {track:2, level:'C2', cat:'clauses_syntax', title:"Quan hệ giữa đại từ và tiền ngữ", also:["held herself responsible"], pairs:[[
    "S + V + that + S + reflexive", "Linh said that Mai [blamed herself].", "Linh nói Mai tự trách mình.",
    "S + V + that + S + object pronoun", "Linh said that Mai [blamed her].", "Linh nói Mai trách một người nữ khác.",
    "Herself quy về Mai trong mệnh đề gần. Her có thể chỉ Linh hoặc người khác.", "Không tự gán her cho danh từ nữ đầu tiên khi thiếu ngữ cảnh.",
    "blamed she", "She là đại từ chủ ngữ. Muốn nói Mai tự trách thì dùng herself."
  ]]},
  'deep-request': {track:3, level:'A1', cat:'clauses_syntax', title:"Xin phép và nhờ giúp", also:["May I borrow","Could I borrow"], pairs:[[
    "Can I + V?", "[Can I borrow] your pen?", "Tôi mượn bút bạn được không?",
    "Can you + V?", "[Can you lend] me your pen?", "Bạn cho tôi mượn bút được không?",
    "Đổi chủ ngữ làm đổi hướng chuyển vật.", "Borrow from và lend to đi theo hai hướng khác nhau.",
    "Can I to borrow", "Sau can không có to."
  ]]},
  'deep-invite': {track:3, level:'A2', cat:'clauses_syntax', title:"Gợi ý chung và lời mời", also:["Why don't we meet","How about meeting"], pairs:[[
    "Shall we + V?", "[Shall we meet] at six?", "Ta gặp lúc sáu nhé?",
    "Would you like to V?", "[Would you like to meet] at six?", "Bạn muốn gặp lúc sáu không?",
    "Shall we đề nghị quyết định chung, would you like hỏi mong muốn.", "How about đi với V-ing.",
    "Shall we meeting", "Shall cần nguyên mẫu."
  ]]},
  'deep-mind': {track:3, level:'B1', cat:'clauses_syntax', title:"Trả lời lời xin phép", also:["shutting"], pairs:[[
    "Would you mind + V-ing?", "Would you mind [closing] the door?", "Bạn đóng cửa giúp được không?",
    "Do you mind if + S + V?", "Do you mind if [I close] the door?", "Tôi đóng cửa có phiền bạn không?",
    "Câu đầu nhờ người nghe làm, câu sau xin phép người nói làm.", "No, go ahead nghĩa là không phiền, cứ làm.",
    "to close", "Mind nhận V-ing khi theo sau bằng hành động."
  ]]},
  'deep-soften': {track:3, level:'B2', cat:'clauses_syntax', title:"Lùi thì để giảm áp lực", also:["I wondered if","I was wondering whether"], pairs:[[
    "I was wondering if …", "[I was wondering if] you could help today.", "Tôi muốn hỏi liệu hôm nay bạn giúp được không.",
    "I need + O + to V", "I [need you to help] today.", "Hôm nay tôi cần bạn giúp.",
    "Tiếp diễn quá khứ tạo khoảng cách lịch sự với yêu cầu hiện tại.", "Trong tình huống khẩn cấp lời trực tiếp có thể phù hợp hơn.",
    "I was wonder if", "Sau was ở thể tiếp diễn cần wondering."
  ]]},
  'deep-criticism': {track:3, level:'C1', cat:'clauses_syntax', title:"Lời phê bình gián tiếp", also:["could have told"], pairs:[[
    "might have + V3", "You [might have told] me sooner!", "Lẽ ra bạn nên báo tôi sớm hơn chứ!",
    "might have + V3", "They [might have told] him already.", "Có thể họ đã báo anh ấy rồi.",
    "Ngôi hai và giọng bực cho cách đọc trách móc. Câu sau suy đoán.", "Không thể suy ra giọng trách chỉ bằng công thức.",
    "might have tell", "Dùng phân từ told."
  ]]},
  'deep-irony': {track:3, level:'C2', cat:'clauses_syntax', title:"Lời khen và ý mỉa", also:["What a great start"], pairs:[[
    "What + a + Adj + N!", "Another delay. [What a brilliant start]!", "Lại chậm. Khởi đầu tuyệt thật đấy!",
    "What + a + Adj + N!", "We won twice. [What a brilliant start]!", "Ta thắng hai trận. Khởi đầu thật tuyệt!",
    "Cùng cấu trúc cảm thán nhưng sự việc trước đó đổi cách hiểu.", "Không quy mọi lời khen thành mỉa mai nếu thiếu giọng nói và ngữ cảnh.",
    "What brilliant a start", "What đứng trước cả cụm danh từ."
  ]]},
  'deep-reference': {track:4, level:'A1', cat:'writing_exam', title:"Nhắc lại người vừa nêu", also:["The teacher"], pairs:[[
    "a + N → he/she", "I met a new teacher. [She] smiled.", "Tôi gặp một cô giáo mới. Cô ấy mỉm cười.",
    "a + N → the + N", "I met a teacher and a nurse. [The teacher] smiled.", "Tôi gặp giáo viên và y tá. Giáo viên mỉm cười.",
    "Dùng đại từ khi người đọc biết rõ ai được nói tới.", "Nếu có hai ứng viên phù hợp nên lặp danh từ.",
    "Her", "Chỗ trống làm chủ ngữ."
  ]]},
  'deep-sequence': {track:4, level:'A2', cat:'writing_exam', title:"Thứ tự sự kiện", also:["Afterwards","Afterward","Next"], pairs:[[
    "First … Then …", "First we ate. [Then] we left.", "Ta ăn trước rồi mới đi.",
    "While + S + V", "[While we ate], it rained.", "Trời mưa trong lúc ta ăn.",
    "Then nối tiếp, while cho hai việc chồng thời gian.", "Then cũng chỉ một thời điểm đã biết.",
    "Then did", "Trong câu kể trung tính, giữ trật tự chủ ngữ rồi động từ quá khứ."
  ]]},
  'deep-ellipsis': {track:4, level:'B1', cat:'writing_exam', title:"Chung chủ ngữ trong câu kể", also:["and she sat down","and took a seat"], pairs:[[
    "S + V (quá khứ) + and + V (quá khứ)", "Mai opened the window [and sat down].", "Mai mở cửa sổ rồi ngồi xuống.",
    "S + V + and + S + V", "Mai opened the window [and Nam sat down].", "Mai mở cửa sổ rồi Nam ngồi xuống.",
    "Chủ thể không đổi cho phép bỏ lần nhắc thứ hai. Đổi người thì phải nêu chủ ngữ mới.", "Có thể lặp she để nhấn. Câu mệnh lệnh ẩn you vì lý do khác.",
    "and sit down", "Hai hành động nối tiếp đều được kể ở quá khứ."
  ]]},
  'deep-contrast': {track:4, level:'B2', cat:'writing_exam', title:"Nối hai câu tương phản", also:["Nevertheless","Nonetheless","Even so"], pairs:[[
    "S + V. However, S + V", "The fare fell. [However], demand stayed low.", "Giá vé giảm. Tuy nhiên nhu cầu vẫn thấp.",
    "Although + clause, clause", "[Although the fare fell], demand stayed low.", "Dù giá vé giảm, nhu cầu vẫn thấp.",
    "However liên kết hai phát ngôn, although tạo mệnh đề phụ.", "Không dùng however như but giữa hai câu chỉ ngăn bằng dấu phẩy.",
    "Although", "Ở đây cần từ nối độc lập trước dấu phẩy."
  ]]},
  'deep-cohesion': {track:4, level:'C1', cat:'writing_exam', title:"Quy chiếu cả một sự việc", also:["which concerned"], pairs:[[
    "S + V, which + V", "Sales fell, [which worried] investors.", "Doanh số giảm, điều này khiến nhà đầu tư lo.",
    "This + summary noun", "Sales fell. [This decline] worried investors.", "Doanh số giảm. Sự sụt giảm ấy khiến nhà đầu tư lo.",
    "Which nhìn lại cả vế, danh từ tóm lược nói rõ điều đang được nhắc.", "Không dùng that thay which sau dấu phẩy trong mẫu này.",
    "that worried", "Vế bổ sung cần which."
  ]]},
  'deep-headline': {track:4, level:'C2', cat:'writing_exam', title:"Dùng mệnh đề wh làm tiêu đề", also:["What the data show","What the data reveals"], pairs:[[
    "What + S + V", "[What the data reveal] — A closer look at rent.", "Dữ liệu cho thấy gì — Xem kỹ giá thuê.",
    "What-clause + be + focus", "What the data reveal [is a gap] between districts.", "Điều dữ liệu cho thấy là chênh lệch giữa các quận.",
    "Tiêu đề dẫn chủ đề, câu chẻ giả bổ sung tiêu điểm sau be.", "Tiêu đề dạng mệnh đề không cần đảo như câu hỏi trực tiếp. Data có thể chia số ít theo quy ước khác.",
    "What the data reveals us", "Reveal a result to someone, không dùng reveal us ở đây."
  ]]},
  'deep-spelling': {track:5, level:'A1', cat:'writing_exam', title:"Chính tả Anh và Mỹ", also:[], pairs:[[
    "favourite + colour", "My [favourite] colour is green.", "Màu tôi thích nhất là xanh lá.",
    "favorite + color", "My [favorite] color is green.", "Màu ưa thích của tôi là xanh lá.",
    "Anh Anh hay giữ ou, Anh Mỹ thường bỏ u trong favourite và colour.", "Không áp quy tắc bỏ u cho mọi từ. Giữ nhất quán trong bài viết.",
    "favourit", "Cả hai dạng chuẩn đều tận cùng bằng e."
  ]]},
  'deep-weekend': {track:5, level:'A2', cat:'writing_exam', title:"Giới từ với cuối tuần", also:["on the weekend","on weekends","at weekends"], pairs:[[
    "at + the weekend", "We rest [at the weekend].", "Chúng tôi nghỉ vào cuối tuần.",
    "on + the weekend", "We rest [on the weekend].", "Chúng tôi nghỉ dịp cuối tuần.",
    "At thường gặp ở Anh, on phổ biến ở Mỹ.", "This weekend thường không cần at hoặc on.",
    "on weekend", "Ở đây chỉ cuối tuần nói chung."
  ]]},
  'deep-perfect': {track:5, level:'B1', cat:'writing_exam', title:"Tin mới với already", also:["already ate"], pairs:[[
    "have + already + V3", "We [have already eaten] lunch.", "Chúng tôi đã ăn trưa rồi.",
    "already + V2", "We [already ate] lunch.", "Chúng tôi ăn trưa rồi.",
    "Hoàn thành phổ biến ở Anh với kết quả hiện tại. Quá khứ đơn cũng tự nhiên ở Mỹ.", "Nếu nêu yesterday cho sự kiện đã kết thúc, chọn quá khứ đơn.",
    "have already ate", "Sau have dùng eaten."
  ]]},
  'deep-participle': {track:5, level:'B2', cat:'writing_exam', title:"Got và gotten", also:["has gotten colder","has become colder"], pairs:[[
    "have got + comparative", "It [has got colder] lately.", "Gần đây trời trở lạnh hơn.",
    "have gotten + comparative", "It [has gotten colder] lately.", "Dạo này trời lạnh hơn.",
    "Với nghĩa thay đổi trạng thái, got thông dụng ở Anh và gotten ở Mỹ.", "Have got chỉ sở hữu không tự động đổi thành have gotten.",
    "has get colder", "Cần phân từ sau has."
  ]]},
  'deep-collective': {track:5, level:'C1', cat:'writing_exam', title:"Danh từ tập hợp", also:["are preparing"], pairs:[[
    "team + is", "The team [is preparing] for the final.", "Đội đang chuẩn bị cho trận chung kết.",
    "team + are", "The team [are packing their bags].", "Các thành viên đang xếp hành lý.",
    "Số ít nhìn tập thể như một đơn vị. Anh Anh còn cho phép số nhiều khi nhấn thành viên.", "Trong văn Mỹ thường viết team members nếu muốn nói riêng từng người.",
    "is prepare", "Tiếp diễn cần V-ing."
  ]]},
  'deep-mandate': {track:5, level:'C2', cat:'writing_exam', title:"Giả định sau yêu cầu", also:["should be present"], pairs:[[
    "insist that + S + V", "They insist that Jo [be present].", "Họ yêu cầu Jo phải có mặt.",
    "insist that + S + should + V", "They insist that Jo [should be present].", "Họ nhất quyết yêu cầu Jo có mặt.",
    "Giả định nguyên mẫu phổ biến ở Mỹ. Dạng should cũng thông dụng ở Anh.", "Insist that Jo is present có thể là quả quyết Jo đang có mặt.",
    "to be present", "Mệnh đề đã có chủ ngữ Jo cần động từ phù hợp."
  ]]},
  'deep-formal': {track:6, level:'A1', cat:'writing_exam', title:"Chọn chủ ngữ trong mô tả", also:["has got"], pairs:[[
    "S + V + quantity", "Our class [has] thirty learners.", "Lớp chúng tôi có ba mươi học viên.",
    "there + be + quantity", "There [are] thirty learners in our class.", "Có ba mươi học viên trong lớp.",
    "Has lấy lớp làm chủ đề, there are giới thiệu số lượng.", "Sau there đếm người, tránh there is trong báo cáo số nhiều.",
    "has having", "Trong mẫu sở hữu này, dùng has trực tiếp trước số lượng."
  ]]},
  'deep-data': {track:6, level:'A2', cat:'writing_exam', title:"Đơn vị đo và thời gian", also:["from twenty to thirty"], pairs:[[
    "rise from A to B", "Sales rose [from 20 to 30] units.", "Doanh số tăng từ 20 lên 30 sản phẩm.",
    "rise by + amount", "Sales rose [by 10] units.", "Doanh số tăng thêm 10 sản phẩm.",
    "To nêu đích, by nêu lượng thay đổi.", "Tăng từ 20 lên 30 là tăng 50 phần trăm, không phải 10 phần trăm.",
    "by 20 to 30", "Đặt from trước giá trị xuất phát."
  ]]},
  'deep-report': {track:6, level:'B1', cat:'writing_exam', title:"Phân biệt nguồn và kết luận", also:["According to this report"], pairs:[[
    "according to + N", "[According to the report], costs fell.", "Theo báo cáo, chi phí giảm.",
    "S + reporting verb + clause", "The report [states that] costs fell.", "Báo cáo nêu chi phí đã giảm.",
    "According to nêu nguồn, states dẫn nội dung nguồn nói.", "Với ý kiến riêng thường dùng in my view.",
    "According the report", "Giữ to sau according."
  ]]},
  'deep-caution': {track:6, level:'B2', cat:'writing_exam', title:"Tương quan và nhân quả", also:["is related to","is linked to"], pairs:[[
    "be associated with", "Sleep duration [is associated with] test scores.", "Thời gian ngủ có liên hệ với điểm thi.",
    "cause + N", "Less sleep [causes] lower scores.", "Thiếu ngủ gây điểm thấp hơn.",
    "Associated with báo quan hệ. Causes đòi căn cứ nhân quả mạnh hơn.", "Không suy ra nguyên nhân chỉ từ tương quan.",
    "is associated to", "Cụm dùng để báo mối liên hệ là associated with."
  ]]},
  'deep-nominal': {track:6, level:'C1', cat:'writing_exam', title:"Danh hóa và tác nhân", also:[], pairs:[[
    "N + of + N + by + agent", "[The rejection of the plan] by the panel delayed work.", "Việc hội đồng bác kế hoạch làm chậm công việc.",
    "S + V + O", "The panel [rejected the plan] and work slowed.", "Hội đồng bác kế hoạch và công việc chậm lại.",
    "Danh hóa đưa hành động lên làm chủ đề. Động từ nêu rõ ai thực hiện.", "Bỏ by the panel có thể che mất trách nhiệm.",
    "The reject of the plan", "Sau the cần danh từ rejection."
  ]]},
  'deep-evidence': {track:6, level:'C2', cat:'writing_exam', title:"Giới hạn kết luận nghiên cứu", also:["cannot exclude"], pairs:[[
    "cannot rule out + N", "We [cannot rule out] bias.", "Chúng tôi chưa thể loại trừ sai lệch.",
    "find no evidence of + N", "We [found no evidence of] bias.", "Chúng tôi không tìm thấy dấu hiệu sai lệch.",
    "Không thể loại trừ khác với đã phát hiện. Không thấy bằng chứng cũng chưa chứng minh không có.", "Nêu rõ giới hạn độ nhạy và kích thước mẫu nếu chúng ảnh hưởng kết luận.",
    "cannot ruling out", "Động từ trần sau cannot."
  ]]},
  'deep-age': {track:7, level:'A1', cat:'clauses_syntax', title:"Diễn đạt tuổi trong tiếng Anh", also:["am 19"], pairs:[[
    "be + age", "I [am nineteen] years old.", "Tôi mười chín tuổi.",
    "at + age", "I moved here [at nineteen].", "Tôi chuyển tới đây năm mười chín tuổi.",
    "Tiếng Việt có thể bỏ động từ, tiếng Anh dùng be để nêu tuổi.", "Không cần years old trong I'm nineteen.",
    "have nineteen", "Không chuyển từng chữ từ cách diễn đạt tuổi dùng have."
  ]]},
  'deep-transport': {track:7, level:'A2', cat:'clauses_syntax', title:"Đi bằng phương tiện", also:["on a bus"], pairs:[[
    "by + phương tiện", "She travels [by bus].", "Cô đi bằng xe buýt.",
    "on + determiner + N", "She is [on the bus].", "Cô đang ở trên xe buýt.",
    "By nêu phương tiện, on the nêu vị trí trên chuyến cụ thể.", "Đi bộ dùng on foot. Ô tô thường dùng in the car.",
    "with bus", "Ở đây cần phương thức đi lại không có mạo từ."
  ]]},
  'deep-discuss': {track:7, level:'B1', cat:'clauses_syntax', title:"Động từ nhận tân ngữ trực tiếp", also:["talked about the budget"], pairs:[[
    "discuss + N", "We [discussed the budget] yesterday.", "Hôm qua ta thảo luận ngân sách.",
    "talk + about + N", "We [talked about the budget] yesterday.", "Hôm qua ta nói về ngân sách.",
    "Không dịch giới từ về thành about sau discuss.", "Danh từ discussion lại có thể đi với about hoặc on.",
    "discussed about the budget", "Discuss đã nhận tân ngữ trực tiếp."
  ]]},
  'deep-two-links': {track:7, level:'B2', cat:'clauses_syntax', title:"Tránh ghép thừa liên từ", also:["Though it was raining","Even though it was raining"], pairs:[[
    "although + S + V, S + V", "[Although it was raining], we kept playing.", "Dù trời đang mưa chúng tôi vẫn chơi.",
    "S + V, but + S + V", "It was raining, [but we kept playing].", "Trời đang mưa nhưng chúng tôi vẫn chơi.",
    "Cặp mặc dù … nhưng của tiếng Việt thường chỉ cần một liên từ trong tiếng Anh.", "Vẫn dùng được still trong mệnh đề chính để nhấn mạnh.",
    "Despite it was raining", "Sau despite dùng danh từ hoặc V-ing trong mẫu này."
  ]]},
  'deep-topic': {track:7, level:'C1', cat:'clauses_syntax', title:"Tránh lặp chủ ngữ khi dịch", also:["requires revision"], pairs:[[
    "subject + finite verb", "The proposal we discussed [needs revision].", "Đề xuất vừa bàn cần sửa.",
    "topic, pronoun + verb", "That proposal, [it needs work].", "Đề xuất ấy à, nó còn phải sửa.",
    "Văn viết đặt needs sau cả cụm chủ ngữ. Khẩu ngữ có thể nhắc lại bằng đại từ.", "Không gắn nhãn sai cho kết cấu tách chủ đề trong lời nói.",
    "it need revision", "Văn viết ở đây cần một chủ ngữ với needs."
  ]]},
  'deep-negation': {track:7, level:'C2', cat:'clauses_syntax', title:"Dịch khó có thể và không thể không", also:["can scarcely deny"], pairs:[[
    "can hardly + V", "We [can hardly deny] the impact.", "Ta khó lòng phủ nhận tác động.",
    "cannot help + V-ing", "We [cannot help noticing] the impact.", "Ta không thể không nhận thấy tác động.",
    "Hardly phủ định gần hết, cannot help V-ing biểu thị không tránh được.", "Không dùng can't hardly trong văn chuẩn để dịch khó có thể.",
    "can hardly denying", "Modal đi cùng động từ trần."
  ]]},
  'deep-ownership': {track:8, level:'A1', cat:'writing_exam', title:"Viết lại quan hệ sở hữu", also:["belongs to me"], pairs:[[
    "possessive pronoun", "This coat [is mine].", "Áo này của tôi.",
    "belong to + object", "This coat [belongs to me].", "Áo này thuộc về tôi.",
    "Hai cách giữ nguyên chủ sở hữu. Mine thay cả my coat.", "Belong ở nghĩa sở hữu thường dùng thể đơn.",
    "is my", "Không để my đứng một mình."
  ]]},
  'deep-cost': {track:8, level:'A2', cat:'writing_exam', title:"Đổi chủ thể khi nói giá", also:["cost me £10"], pairs:[[
    "item + cost + money", "The bag [cost me ten pounds].", "Túi khiến tôi tốn mười bảng.",
    "person + pay + money + for", "I [paid ten pounds for] the bag.", "Tôi trả mười bảng mua túi.",
    "Đổi chủ ngữ từ vật sang người và giữ số tiền.", "Cost dạng quá khứ vẫn là cost trong nghĩa giá tiền.",
    "costed me ten pounds", "Costed thường chỉ việc tính dự toán."
  ]]},
  'deep-voice': {track:8, level:'B1', cat:'writing_exam', title:"Giữ tác nhân khi đổi sang bị động", also:[], pairs:[[
    "agent + verb + object", "A local artist [painted] the sign.", "Một họa sĩ địa phương vẽ tấm biển.",
    "object + be + V3 + by", "The sign [was painted by] a local artist.", "Tấm biển do một họa sĩ địa phương vẽ.",
    "Đưa đối tượng lên trước, giữ mốc quá khứ trên was.", "Nếu bài yêu cầu giữ đủ thông tin, không bỏ by a local artist.",
    "was paint", "Chủ ngữ đầu thực hiện hành động."
  ]]},
  'deep-despite': {track:8, level:'B2', cat:'writing_exam', title:"Nhượng bộ khi đổi loại cụm", also:["Though we were tired","Even though we were tired","In spite of being tired"], pairs:[[
    "although + clause", "[Although we were tired], we finished.", "Dù mệt chúng tôi đã hoàn thành.",
    "despite + V-ing", "[Despite being tired], we finished.", "Mặc dù mệt chúng tôi vẫn làm xong.",
    "Đổi although sang despite cần chuyển mệnh đề thành danh ngữ hoặc V-ing.", "Vẫn giữ được mệnh đề sau despite the fact that.",
    "Despite we were tired", "Không đặt mệnh đề trực tiếp sau despite."
  ]]},
  'deep-front': {track:8, level:'C1', cat:'writing_exam', title:"Đưa trạng ngữ phủ định lên đầu", also:["had not met"], pairs:[[
    "S + had never + V3", "I [had never met] her before that night.", "Trước đêm ấy tôi chưa từng gặp cô.",
    "Never + had + S + V3", "[Never had I met] her before that night.", "Chưa từng có lần nào tôi gặp cô trước đêm ấy.",
    "Đảo had để nhấn, không đổi thì hay thời điểm.", "Nếu never ở vị trí giữa thì không đảo.",
    "never had meet", "Cần phân từ met sau had."
  ]]},
  'deep-cause': {track:8, level:'C2', cat:'writing_exam', title:"Đảo điều kiện không mất thời gian quy chiếu", also:["But for","Without"], pairs:[[
    "if + past perfect", "[If it had not been for] the grant, we would have closed.", "Nếu không nhờ khoản tài trợ thì ta đã đóng cửa.",
    "had + S + not + been for", "[Had it not been for] the grant, we would have closed.", "Không nhờ khoản tài trợ thì ta đã phải đóng cửa.",
    "Giữ nguyên yếu tố đã ngăn hệ quả và dạng would have.", "Were it not for thường nói về hiện tại, cần kiểm tra lại mốc khi chuyển đổi.",
    "Had not it been for", "Not đứng sau it trong mẫu đảo này."
  ]]},
  'deep-place': {track:9, level:'A1', cat:'clauses_syntax', title:"Vị trí và chuyển động", also:["is inside"], pairs:[[
    "in + place", "The cat [is in] the box.", "Mèo ở trong hộp.",
    "into + place", "The cat [jumps into] the box.", "Mèo nhảy vào hộp.",
    "In chỉ trạng thái, into nhấn vượt ranh giới đi vào.", "Sau một số động từ chuyển động có thể dùng in khi nghĩa đã rõ.",
    "is into inside", "Chỉ cần một giới từ vị trí."
  ]]},
  'deep-permission': {track:9, level:'A2', cat:'clauses_syntax', title:"Nghĩa của phủ định với must", also:["are not allowed to park"], pairs:[[
    "must not + V", "You [must not park] here.", "Bạn bị cấm đỗ xe tại đây.",
    "do not have to + V", "You [do not have to park] here.", "Bạn không bắt buộc đỗ xe ở đây.",
    "Cấm hành động khác với bỏ nghĩa vụ thực hiện.", "Needn't trong Anh Anh cũng diễn tả không cần.",
    "must not to park", "Sau must dùng nguyên mẫu trần."
  ]]},
  'deep-memory': {track:9, level:'B1', cat:'clauses_syntax', title:"Thứ tự giữa nhớ và làm", also:["did not forget to feed"], pairs:[[
    "remember + to V", "I [remembered to feed] the cat.", "Tôi đã nhớ cho mèo ăn.",
    "remember + V-ing", "I [remember feeding] the cat.", "Tôi nhớ mình đã cho mèo ăn.",
    "To feed là nhiệm vụ được nhớ để làm. Feeding là ký ức về việc đã xảy ra.", "Quá khứ của remember không tự quyết định cách chọn bổ ngữ.",
    "remembered feed", "Cần chọn to V hoặc V-ing theo nghĩa."
  ]]},
  'deep-focus': {track:9, level:'B2', cat:'clauses_syntax', title:"Only giới hạn người hay đối tượng?", also:["An alone"], pairs:[[
    "only + S", "[Only An] read the draft.", "Chỉ An đọc bản nháp.",
    "only + O", "An read [only the draft].", "An chỉ đọc bản nháp.",
    "Đặt only trước người để giới hạn người, trước vật để giới hạn vật.", "Trong lời nói, trọng âm còn có thể đổi tiêu điểm.",
    "Only An have", "An số ít không đi với have trong hiện tại hoàn thành."
  ]]},
  'deep-scope': {track:9, level:'C1', cat:'clauses_syntax', title:"Không phải tất cả và không ai", also:["Not every applicant"], pairs:[[
    "not all + N", "[Not all applicants] passed.", "Không phải mọi ứng viên đều đỗ.",
    "none of + N", "[None of the applicants] passed.", "Không ứng viên nào đỗ.",
    "Not all để ngỏ số người đỗ, kể cả không ai. None xác định bằng không.", "Câu đầu thường gợi có người đỗ nhưng không kéo theo điều ấy về logic.",
    "Not all applicant", "Sau all trong nghĩa này cần số nhiều."
  ]]},
  'deep-counterfact': {track:9, level:'C2', cat:'clauses_syntax', title:"Việc đã làm và nghĩa vụ không tồn tại", also:[], pairs:[[
    "need not have + V3", "We [need not have paid] the fee.", "Ta đã nộp phí dù không cần.",
    "did not need to + V", "We [did not need to pay] the fee.", "Ta không cần nộp phí.",
    "Need not have paid cho biết đã trả. Didn't need to pay chỉ cho biết không có nghĩa vụ.", "Muốn khẳng định không trả cần thêm and we didn't.",
    "need not have pay", "Sau have cần phân từ paid."
  ]]},
};

export const deepList=Object.entries(deepUnits).map(([key,unit])=>({id:'core-'+key,...unit}));
export const trackByTitle=new Map(deepList.map(unit=>[unit.title,unit]));
