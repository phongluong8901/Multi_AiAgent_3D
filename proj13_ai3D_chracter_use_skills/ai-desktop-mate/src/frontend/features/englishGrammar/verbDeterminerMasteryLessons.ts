/**
 * Core Verb Patterns, Determiners, Intensity Modifiers & Dependent Prepositions (Lessons 31 - 40).
 * Follows English Grammar in Use (Murphy) & Oxford Practice Grammar (A2 - C1).
 * Strictly zero emojis.
 */

import type { GrammarLessonItem } from './types';

export const VERB_DETERMINER_MASTERY_LESSONS: GrammarLessonItem[] = [
  {
    id: 'gr-stative-dynamic-verbs',
    category: 'verbs_modals',
    level: 'B1-B2',
    order: 31,
    title: 'Động Từ Trạng Thái vs Hành Động (Stative vs Dynamic Verbs)',
    subtitle: 'Phân biệt động từ KHÔNG chia tiếp diễn và 8 động từ đổi nghĩa ngoạn mục khi chuyển sang V-ing',
    textbookRef: 'English Grammar in Use (Murphy) · Unit 4',
    studyMethod: [
      'Nhớ 4 nhóm động từ trạng thái (Stative) KHÔNG dùng dạng tiếp diễn (-ing): Tư duy (know, believe, understand), Cảm xúc (love, hate, prefer), Sở hữu (have, own, belong), Giác quan/Trạng thái (seem, consist, contain).',
      'Khi thấy "think, have, see, taste, smell, look, weigh, be" chia tiếp diễn, hãy kiểm tra ngay xem nó đang diễn tả HÀNH ĐỘNG tạm thời hay không (ví dụ: "I think" = tôi cho rằng vs "I am thinking of" = tôi đang cân nhắc).',
      'Thay thế câu sai "I am knowing / I am having a car" bằng thì đơn tương ứng ("I know / I have a car").',
    ],
    coreFormulas: [
      {
        label: 'Nhóm Trạng thái thuần túy (KHÔNG chia tiếp diễn)',
        structure: 'S + know / believe / understand / belong / own / consist / contain (thì đơn)',
        exampleEn: 'This architecture consists of three independent microservices. (KHÔNG: *is consisting)',
        exampleVi: 'Kiến trúc này bao gồm ba vi dịch vụ độc lập.',
      },
      {
        label: 'THINK & HAVE: Đổi nghĩa giữa Trạng thái và Hành động',
        structure: 'think (tin rằng) vs be thinking of (đang cân nhắc)  |  have (sở hữu) vs be having (đang ăn/tổ chức)',
        exampleEn: 'I think Python is clean, and I am thinking of learning Rust next month.',
        exampleVi: 'Tôi cho rằng Python gọn gàng, và tôi đang cân nhắc học Rust tháng tới.',
      },
      {
        label: 'SEE / TASTE / SMELL / LOOK: Giác quan tự nhiên vs Chủ động kiểm tra',
        structure: 'The soup tastes great (trạng thái) vs The chef is tasting the soup (hành động nếm thử)',
        exampleEn: 'The coffee smells amazing while the barista is smelling the fresh beans.',
        exampleVi: 'Cà phê có mùi thơm tuyệt vời trong lúc thợ pha chế đang ngửi thử hạt mới.',
      },
      {
        label: 'BE + Adj (bản chất) vs BE BEING + Adj (cư xử tạm thời)',
        structure: 'He is selfish (tính cách cố hữu) vs He is being selfish today (hôm nay bỗng dưng ích kỷ)',
        exampleEn: 'She is usually patient, so I am surprised she is being impatient right now.',
        exampleVi: 'Cô ấy thường rất kiên nhẫn, nên tôi ngạc nhiên khi lúc này cô ấy lại đang thiếu kiên nhẫn.',
      },
    ],
    usageRules: [
      {
        rule: 'Với thì Hoàn thành tiếp diễn, động từ trạng thái (know, own, love, be) phải lùi về Hiện tại hoàn thành đơn.',
        exampleEn: 'I have known him for ten years. (KHÔNG viết: *I have been knowing him)',
        exampleVi: 'Tôi đã quen biết anh ấy được mười năm.',
      },
      {
        rule: '"See" ở dạng tiếp diễn mang nghĩa "hẹn hò" hoặc "gặp gỡ theo lịch hẹn" (see a doctor / see a client).',
        exampleEn: 'I am seeing the dentist at 4 p.m. today.',
        exampleVi: 'Chiều nay lúc 4 giờ tôi có hẹn khám nha sĩ.',
      },
      {
        rule: '"Weigh" và "measure" chỉ chia tiếp diễn khi chủ ngữ là NGƯỜI đang thực hiện thao tác cân/đo.',
        exampleEn: 'The parcel weighs 2 kg, and the clerk is weighing it again.',
        exampleVi: 'Bưu kiện nặng 2 kg, và nhân viên đang cân lại nó.',
      },
    ],
    signalWords: ['know / believe / own', 'consist of / belong to', 'think vs be thinking', 'have vs be having', 'be being + adj'],
    referenceTable: {
      title: 'Bảng 6 Động Từ Hai Mặt (Trạng Thái vs Hành Động)',
      headers: ['Động từ', 'Nghĩa Trạng thái (Thì đơn)', 'Nghĩa Hành động (Tiếp diễn)'],
      rows: [
        ['have', 'sở hữu (I have a car)', 'đang ăn/uống/tổ chức (I am having dinner)'],
        ['think', 'quan điểm (I think it works)', 'đang suy nghĩ/cân nhắc (I am thinking about it)'],
        ['see', 'nhìn thấy/hiểu (I see what you mean)', 'gặp theo hẹn/hẹn hò (I am seeing my mentor)'],
        ['taste / smell', 'có vị/có mùi (It tastes sweet)', 'đang nếm/ngửi thử (She is tasting the sauce)'],
        ['look', 'trông có vẻ (You look tired)', 'đang nhìn vào (She is looking at the chart)'],
        ['be', 'bản chất cố định (He is polite)', 'cư xử tạm thời (He is being unusually rude)'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I am knowing the answer to this equation.',
        right: 'I know the answer to this equation.',
        reason: '"know" là động từ trạng thái nhận thức, không chia ở thì tiếp diễn.',
      },
      {
        wrong: 'We have been owning this house since 2015.',
        right: 'We have owned this house since 2015.',
        reason: '"own" chỉ sở hữu là động từ trạng thái -> dùng Hiện tại hoàn thành đơn.',
      },
      {
        wrong: 'This box is containing fragile electronics.',
        right: 'This box contains fragile electronics.',
        reason: '"contain" và "consist of" luôn dùng ở thì đơn.',
      },
    ],
    quickDrills: [
      {
        prompt: 'She ___ three languages fluently, and she ___ of learning Japanese next.',
        options: ['is knowing / thinks', 'knows / is thinking', 'knows / thinks', 'is knowing / is thinking'],
        answerIndex: 1,
        explanationVi: '"know" là trạng thái (knows); "be thinking of" là đang cân nhắc hành động (is thinking).',
      },
      {
        prompt: 'We ___ this studio apartment since we graduated in 2020.',
        options: ['have been owning', 'are owning', 'have owned', 'were owning'],
        answerIndex: 2,
        explanationVi: '"own" là động từ trạng thái sở hữu nên dùng Hiện tại hoàn thành đơn (have owned).',
      },
      {
        prompt: 'The sauce ___ slightly salty; let me see why the chef ___ it again.',
        options: ['is tasting / tastes', 'tastes / is tasting', 'tastes / tastes', 'is tasting / is tasting'],
        answerIndex: 1,
        explanationVi: 'Nước sốt "có vị" mặn là trạng thái (tastes); đầu bếp "đang nếm thử" là hành động (is tasting).',
      },
      {
        prompt: 'Normally Tom is calm, so I wonder why he ___ so stubborn today.',
        options: ['is', 'is being', 'was being', 'has been being'],
        answerIndex: 1,
        explanationVi: 'Chỉ hành vi cư xử khác thường tạm thời hôm nay -> dùng "is being + adj".',
      },
    ],
  },
  {
    id: 'gr-used-to-would',
    category: 'verbs_modals',
    level: 'B1-B2',
    order: 32,
    title: 'Used to / Be used to / Get used to / Would (Thói Quen & Sự Thích Nghi)',
    subtitle: 'Chấm dứt nhầm lẫn 4 cấu trúc giống mặt chữ nhưng khác hoàn toàn thì và dạng động từ theo sau (V0 vs V-ing)',
    textbookRef: 'English Grammar in Use (Murphy) · Units 18 & 61',
    studyMethod: [
      'Tách bạch 2 thế giới: "USED TO + V0" (chỉ quá khứ — đã từng làm nhưng nay bỏ rồi) vs "BE / GET USED TO + V-ing/Noun" (tính từ "used" = quen với, dùng được cả Quá khứ, Hiện tại, Tương lai!).',
      'Nhớ bẫy câu phủ định/nghi vấn của "used to": sau "did / didn\'t" BỎ chữ "d" -> "Did you use to...?" / "I didn\'t use to...".',
      'Phân biệt "USED TO" (dùng được cho CẢ hành động và trạng thái quá khứ) với "WOULD" (CHỈ dùng cho hành động lặp lại quá khứ, KHÔNG dùng cho trạng thái như live, own, love!).',
    ],
    coreFormulas: [
      {
        label: '1. USED TO + V0 (Đã từng làm / từng tồn tại trong quá khứ)',
        structure: '(+) S + used to + V0  |  (-) S + didn\'t use to + V0  |  (?) Did + S + use to + V0?',
        exampleEn: 'There used to be a cinema here, but I didn\'t use to go there often.',
        exampleVi: 'Trước đây từng có một rạp chiếu phim ở đây, nhưng tôi không hay đi lắm.',
      },
      {
        label: '2. BE USED TO + V-ing / Noun (Đã quen với việc gì)',
        structure: 'S + am/is/are/was/were + used to + V-ing / Noun',
        exampleEn: 'She is used to working under tight deadlines in international teams.',
        exampleVi: 'Cô ấy đã quen với việc làm việc dưới áp lực thời hạn gấp trong các nhóm quốc tế.',
      },
      {
        label: '3. GET USED TO + V-ing / Noun (Đang dần làm quen với việc gì)',
        structure: 'S + get (chia thì) + used to + V-ing / Noun',
        exampleEn: 'It took him two months to get used to driving on the left in London.',
        exampleVi: 'Anh ấy mất hai tháng để dần quen với việc lái xe bên trái ở London.',
      },
      {
        label: '4. WOULD + V0 (Kể lại thói quen hành động quá khứ — KHÔNG dùng cho trạng thái)',
        structure: 'S + would + V0 (chỉ động từ hành động: walk, visit, play)',
        exampleEn: 'Every summer, my grandfather would tell us stories on the porch.',
        exampleVi: 'Mỗi mùa hè, ông tôi vẫn thường kể chuyện cho chúng tôi nghe ngoài hiên.',
        note: 'KHÔNG viết: *I would live in Hanoi (phải dùng: I used to live in Hanoi).',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt nhanh với câu bị động "be used to V0" (= được sử dụng ĐỂ làm gì, "to" là chỉ mục đích!).',
        exampleEn: 'This script is used to automate backups. (được dùng để) vs I am used to automating backups. (đã quen với)',
        exampleVi: 'Đoạn mã này được dùng để tự động sao lưu. vs Tôi đã quen với việc tự động sao lưu.',
      },
      {
        rule: '"Used to" chỉ dùng cho QUÁ KHỨ; muốn nói thói quen HIỆN TẠI thì dùng Hiện tại đơn + usually (KHÔNG dùng *I use to go).',
        exampleEn: 'I usually wake up at 6 a.m. (KHÔNG viết: *I use to wake up at 6 a.m.)',
        exampleVi: 'Tôi thường thức dậy lúc 6 giờ sáng.',
      },
      {
        rule: 'Để bắt đầu kể thói quen quá khứ với "would", thường cần một mốc thời gian quá khứ rõ ràng (When I was a kid, Every weekend...).',
        exampleEn: 'When we were students, we would stay up late preparing for contests.',
        exampleVi: 'Hồi còn là sinh viên, chúng tôi hay thức khuya ôn thi.',
      },
    ],
    signalWords: ['used to + V0', 'didn\'t use to + V0', 'be used to + V-ing', 'get used to + V-ing', 'be used to V0 (bị động mục đích)'],
    referenceTable: {
      title: 'Bảng Đối Chiếu 4 Cấu Trúc + Bẫy Bị Động "Be Used To"',
      headers: ['Cấu trúc', 'Loại từ sau "to"', 'Nghĩa tiếng Việt', 'Ví dụ chuẩn'],
      rows: [
        ['S + used to + V0', 'V0 (nguyên thể)', 'Đã từng (quá khứ, nay hết)', 'I used to live in Hue.'],
        ['S + be used to + V-ing/N', 'V-ing / Danh từ', 'Đã quen với', 'I am used to living alone.'],
        ['S + get used to + V-ing/N', 'V-ing / Danh từ', 'Đang dần quen với', 'You will get used to waking up early.'],
        ['S (vật) + be used to + V0', 'V0 (mục đích)', 'Được dùng để làm gì', 'A compass is used to draw circles.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I am used to wake up early every day.',
        right: 'I am used to waking up early every day.',
        reason: 'Trong "be used to" (quen với), "to" là GIỚI TỪ nên động từ sau nó bắt buộc thêm -ing.',
      },
      {
        wrong: 'Did she used to play the violin?',
        right: 'Did she use to play the violin?',
        reason: 'Đã có trợ động từ "Did" ở đầu câu thì "use" phải trở về nguyên thể (bỏ -d).',
      },
      {
        wrong: 'When I was young, I would have long hair.',
        right: 'When I was young, I used to have long hair.',
        reason: '"have long hair" là trạng thái, KHÔNG dùng "would"; phải dùng "used to".',
      },
    ],
    quickDrills: [
      {
        prompt: 'After moving to Tokyo, she quickly got used to ___ the subway during rush hour.',
        options: ['take', 'taking', 'took', 'taken'],
        answerIndex: 1,
        explanationVi: '"get used to + V-ing" (dần quen với việc đi tàu điện ngầm) -> taking.',
      },
      {
        prompt: 'A laser thermometer is used ___ surface temperature without contact.',
        options: ['measuring', 'to measure', 'measure', 'measured'],
        answerIndex: 1,
        explanationVi: 'Chủ ngữ là VẬT ("thermometer") mang nghĩa bị động "được dùng ĐỂ đo" -> be used to + V0 (to measure).',
      },
      {
        prompt: 'Did your family ___ in the countryside before moving to the capital?',
        options: ['used to live', 'use to live', 'used to living', 'use to living'],
        answerIndex: 1,
        explanationVi: 'Câu hỏi với trợ động từ "Did" phải bỏ -d: "Did + S + use to + V0?".',
      },
      {
        prompt: 'Câu nào SAI ngữ pháp khi kể về quá khứ?',
        options: [
          'He used to own a vintage bookstore.',
          'Every Friday, he would play chess with his neighbor.',
          'He would own a vintage bookstore near the river.',
          'He didn\'t use to drink coffee in college.',
        ],
        answerIndex: 2,
        explanationVi: '"own" là động từ trạng thái (sở hữu), KHÔNG được dùng với "would" cho quá khứ — phải dùng "used to".',
      },
    ],
  },
  {
    id: 'gr-perception-linking-verbs',
    category: 'verbs_modals',
    level: 'B1-B2',
    order: 33,
    title: 'Động Từ Tri Giác (Perception Verbs) & Hệ Thống Động Từ Nối (Linking Verbs)',
    subtitle: 'Phân biệt sắc thái V0 (chứng kiến toàn bộ) vs V-ing (bắt gặp đang diễn ra) và chọn đúng Adj sau động từ nối',
    textbookRef: 'English Grammar in Use (Murphy) · Units 67 & 99',
    studyMethod: [
      'Ghi nhớ quy tắc máy ảnh cho động từ tri giác (see, watch, hear, notice, feel): thấy TRỌN VẸN từ đầu tới cuối -> V0; đi ngang bắt gặp ĐANG DIỄN RA -> V-ing.',
      'Nhớ công thức bị động của động từ tri giác: nếu chủ động là "V0" thì sang bị động BẮT BUỘC khôi phục "to" (was seen TO enter), còn "V-ing" giữ nguyên (was seen entering).',
      'Thuộc danh sách 10 Động từ nối (be, seem, appear, become, get, feel, look, sound, smell, taste, remain, stay) -> theo sau là TÍNH TỪ, không phải trạng từ.',
    ],
    coreFormulas: [
      {
        label: 'Động từ tri giác + O + V0 (Toàn bộ hành động từ đầu đến cuối)',
        structure: 'S + see / watch / hear / notice / feel + O + V0',
        exampleEn: 'I watched the technician replace the battery from start to finish.',
        exampleVi: 'Tôi đã xem kỹ thuật viên thay pin từ đầu đến cuối.',
      },
      {
        label: 'Động từ tri giác + O + V-ing (Bắt gặp 1 khoảnh khắc đang diễn ra)',
        structure: 'S + see / hear / catch / smell / notice + O + V-ing',
        exampleEn: 'As I walked past the studio, I heard someone practicing the piano.',
        exampleVi: 'Khi đi ngang qua phòng tập, tôi nghe thấy ai đó đang luyện đàn piano.',
      },
      {
        label: 'Bị động của Động từ tri giác (Khôi phục "to")',
        structure: 'S + be + seen / heard / noticed + TO V0 (từ V0)  |  + V-ing (từ V-ing)',
        exampleEn: 'The suspect was seen to leave the building at 11 p.m.',
        exampleVi: 'Nghi phạm đã bị nhìn thấy rời khỏi tòa nhà lúc 11 giờ đêm.',
      },
      {
        label: 'Động từ nối (Linking Verbs) + Tính từ (KHÔNG dùng Trạng từ)',
        structure: 'S + seem / look / sound / feel / smell / taste / remain / grow + ADJ',
        exampleEn: 'Your proposal sounds convincing, and the team remained calm during the outage.',
        exampleVi: 'Đề xuất của bạn nghe rất thuyết phục, và cả nhóm vẫn giữ bình tĩnh trong sự cố.',
      },
    ],
    usageRules: [
      {
        rule: 'Khi dùng dạng bị động của chính hành động được chứng kiến (nghe/thấy cái gì BỊ làm), dùng V3/ed sau tân ngữ.',
        exampleEn: 'We heard our team\'s name announced over the loudspeaker.',
        exampleVi: 'Chúng tôi nghe tên đội mình được xướng lên qua loa phóng thanh.',
      },
      {
        rule: 'Phân biệt động từ đó khi là Linking Verb (+ Adj) vs Action Verb (+ Adv): "look angry" (trông giận dữ) vs "look angrily at me" (nhìn tôi một cách giận dữ).',
        exampleEn: 'She looked calm when she looked carefully at the test results.',
        exampleVi: 'Cô ấy trông bình tĩnh khi xem xét cẩn thận kết quả kiểm tra.',
      },
      {
        rule: 'Cấu trúc "smell / sound / look + LIKE + Noun" vs "+ Adj" (không có like trước tính từ đơn).',
        exampleEn: 'That sounds great! (= Adj) vs That sounds like a great plan! (= like + Noun phrase)',
        exampleVi: 'Nghe tuyệt đấy! vs Nghe giống một kế hoạch tuyệt vời đấy!',
      },
    ],
    signalWords: ['see/hear/watch + O + V0', 'see/hear + O + V-ing', 'be seen to V0', 'seem/sound/remain + Adj', 'look like + Noun'],
    referenceTable: {
      title: 'Bảng Đối Chiếu 3 Dạng Động Từ Sau Động Từ Tri Giác (See / Hear / Watch)',
      headers: ['Dạng sau tân ngữ O', 'Ý nghĩa ngữ pháp', 'Ví dụ chuẩn'],
      rows: [
        ['V0 (nguyên mẫu)', 'Chủ động — chứng kiến trọn vẹn toàn bộ hành động', 'I saw him lock the door and walk away.'],
        ['V-ing (hiện tại phân từ)', 'Chủ động — bắt gặp một phần đang diễn ra', 'I saw him locking the door when I arrived.'],
        ['V3/ed (quá khứ phân từ)', 'Bị động — chứng kiến vật/người bị tác động', 'I saw the door locked by the guard.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Your idea sounds brilliantly to me.',
        right: 'Your idea sounds brilliant to me.',
        reason: '"sound" là động từ nối (linking verb), cần tính từ "brilliant", không dùng trạng từ "brilliantly".',
      },
      {
        wrong: 'He was heard sing in the hallway.',
        right: 'He was heard to sing in the hallway. (hoặc: was heard singing)',
        reason: 'Khi chuyển "hear sb + V0" sang bị động, bắt buộc thêm "to" trước động từ nguyên mẫu.',
      },
      {
        wrong: 'It smells like delicious in this kitchen.',
        right: 'It smells delicious in this kitchen.',
        reason: '"like" đi với danh từ ("smells like fresh bread"), KHÔNG đứng trước tính từ đơn ("delicious").',
      },
    ],
    quickDrills: [
      {
        prompt: 'Walking past the lab, I noticed the robotic arm ___ smoothly along the track.',
        options: ['moved', 'moving', 'to move', 'moves'],
        answerIndex: 1,
        explanationVi: 'Đi ngang qua bắt gặp hành động đang diễn ra -> notice + O + V-ing (moving).',
      },
      {
        prompt: 'Despite intense questioning, the witness remained ___ throughout the hearing.',
        options: ['calmly', 'calm', 'calmness', 'more calmly'],
        answerIndex: 1,
        explanationVi: '"remain" là động từ nối (linking verb) -> bắt buộc đi với tính từ "calm".',
      },
      {
        prompt: 'The security guard was seen ___ the main gate just before midnight.',
        options: ['close', 'to close', 'closed', 'closes'],
        answerIndex: 1,
        explanationVi: 'Bị động của động từ tri giác "see sb V0" phải khôi phục "to" -> be seen to close.',
      },
      {
        prompt: 'I suddenly heard my name ___ from the back of the auditorium.',
        options: ['call', 'calling', 'called', 'to call'],
        answerIndex: 2,
        explanationVi: 'Tên tôi "được gọi" (mang nghĩa bị động) -> hear + O + V3 (called).',
      },
    ],
  },
  {
    id: 'gr-five-sentence-patterns',
    category: 'clauses_syntax',
    level: 'A1-A2',
    order: 34,
    title: '5 Mẫu Câu Cơ Bản Tiếng Anh (SV · SVO · SVC · SVOO · SVOC)',
    subtitle: 'Khung xương của mọi câu tiếng Anh chuẩn: phân biệt nội/ngoại động từ, tân ngữ trực tiếp/gián tiếp và bổ ngữ',
    textbookRef: 'Oxford Practice Grammar · Basic Sentence Patterns',
    studyMethod: [
      'Mọi câu tiếng Anh dù dài 50 từ đều rút gọn về 1 trong 5 khung xương: SV, SVO, SVC, SVOO, hoặc SVOC.',
      'Phân biệt Ngoại động từ (Transitive — BẮT BUỘC có tân ngữ O: discuss, reach, enter, marry, attend) với Nội động từ (Intransitive — không có O trực tiếp: arrive, happen, sleep, rise).',
      'Khi đảo vị trí 2 tân ngữ trong mẫu SVOO (give/send/buy/make), nhớ chọn đúng giới từ TO (hướng tới người nhận: give, send, teach) hoặc FOR (làm hộ/mua hộ: buy, make, cook, book).',
    ],
    coreFormulas: [
      {
        label: 'Mẫu 1 & 2: S + V (Nội động từ) và S + V + O (Ngoại động từ)',
        structure: 'SV: The server crashed.  |  SVO: Engineers fixed the server.',
        exampleEn: 'Unexpected errors happen (SV), so developers write unit tests (SVO).',
        exampleVi: 'Lỗi bất ngờ vẫn xảy ra, vì vậy lập trình viên viết kiểm thử đơn vị.',
      },
      {
        label: 'Mẫu 3: S + V + C (Bổ ngữ Chủ ngữ — Subject Complement)',
        structure: 'S + Linking Verb + Noun / Adjective (mô tả chính chủ ngữ S)',
        exampleEn: 'Clean documentation is an asset, and it stays useful for years.',
        exampleVi: 'Tài liệu rõ ràng là một tài sản, và nó vẫn hữu ích trong nhiều năm.',
      },
      {
        label: 'Mẫu 4: S + V + IO + DO (2 Tân ngữ: Gián tiếp + Trực tiếp)',
        structure: 'S + V + Người + Vật  <=>  S + V + Vật + TO / FOR + Người',
        exampleEn: 'She sent me the report. = She sent the report to me. / He bought her a book. = He bought a book for her.',
        exampleVi: 'Cô ấy gửi tôi báo cáo. / Anh ấy mua tặng cô ấy một cuốn sách.',
      },
      {
        label: 'Mẫu 5: S + V + O + OC (Bổ ngữ Tân ngữ — Object Complement)',
        structure: 'S + make / find / consider / keep / call / elect + O + Adj / Noun',
        exampleEn: 'The shortcut made our workflow faster and kept the code clean.',
        exampleVi: 'Phím tắt làm quy trình của chúng tôi nhanh hơn và giữ mã nguồn sạch sẽ.',
      },
    ],
    usageRules: [
      {
        rule: 'Các động từ "explain, suggest, describe, mention, introduce, report" KHÔNG dùng mẫu SVOO (*explain me the rule); bắt buộc dùng TO: explain sth TO sb.',
        exampleEn: 'Could you explain this theorem to me? (KHÔNG viết: *explain me this theorem)',
        exampleVi: 'Bạn có thể giải thích định lý này cho tôi không?',
      },
      {
        rule: 'Các ngoại động từ "discuss, enter, marry, reach, approach, emphasize" đi THẲNG với tân ngữ, KHÔNG thêm giới từ dư (*discuss about, *enter into a room).',
        exampleEn: 'Let us discuss the roadmap before we reach a final agreement.',
        exampleVi: 'Hãy thảo luận về lộ trình trước khi chúng ta đạt được thỏa thuận cuối cùng.',
      },
      {
        rule: 'Nội động từ (happen, occur, arrive, exist, consist, die) KHÔNG BAO GIỜ chia được ở thể bị động (*was happened).',
        exampleEn: 'The outage occurred at 2 a.m. (KHÔNG viết: *The outage was occurred)',
        exampleVi: 'Sự cố mất kết nối đã xảy ra lúc 2 giờ sáng.',
      },
    ],
    signalWords: ['SV / SVO / SVC / SVOO / SVOC', 'give sth TO sb', 'buy sth FOR sb', 'explain sth TO sb', 'discuss + O (no about)'],
    referenceTable: {
      title: 'Bảng Phân Loại Động Từ Dễ Sai Giới Từ (TO vs FOR vs Trực tiếp)',
      headers: ['Nhóm động từ', 'Động từ tiêu biểu', 'Cấu trúc chuẩn'],
      rows: [
        ['Dùng TO (trao chuyển)', 'give, send, lend, offer, show, teach, tell', 'V + sb + sth  HOẶC  V + sth + TO + sb'],
        ['Dùng FOR (làm giúp)', 'buy, make, cook, find, book, build, order', 'V + sb + sth  HOẶC  V + sth + FOR + sb'],
        ['CHỈ dùng TO (cấm SVOO)', 'explain, suggest, describe, report, introduce', 'V + sth + TO + sb (KHÔNG đảo ngược)'],
        ['Ngoại động từ KHÔNG giới từ', 'discuss, reach, enter, marry, attend, emphasize', 'V + O trực tiếp (bỏ about/to/into/with)'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Can you explain me how this algorithm works?',
        right: 'Can you explain to me how this algorithm works?',
        reason: '"explain" không nhận tân ngữ gián tiếp đứng ngay sau; bắt buộc dùng "explain (sth) to sb".',
      },
      {
        wrong: 'We will discuss about the budget tomorrow.',
        right: 'We will discuss the budget tomorrow.',
        reason: '"discuss" là ngoại động từ đi thẳng với tân ngữ (chỉ danh từ "a discussion about" mới có "about").',
      },
      {
        wrong: 'A strange bug was happened on the server.',
        right: 'A strange bug happened on the server.',
        reason: '"happen" là nội động từ, không bao giờ có thể bị động.',
      },
    ],
    quickDrills: [
      {
        prompt: 'The mentor kindly explained the complex proof ___ the entire study group.',
        options: ['for', 'to', 'at', 'with'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc bắt buộc: explain something TO someone.',
      },
      {
        prompt: 'In the meeting, the directors will ___ next quarter\'s expansion plan.',
        options: ['discuss about', 'discuss on', 'discuss', 'discuss with'],
        answerIndex: 2,
        explanationVi: '"discuss" là ngoại động từ đi trực tiếp với tân ngữ, không thêm "about".',
      },
      {
        prompt: 'Good lighting and ergonomic chairs keep developers ___ during long sessions.',
        options: ['comfortably', 'comfortable', 'comfort', 'comforting'],
        answerIndex: 1,
        explanationVi: 'Mẫu câu 5 (SVOC): keep + Object + Adjective (comfortable).',
      },
      {
        prompt: 'He booked a quiet conference room ___ the visiting clients.',
        options: ['to', 'for', 'at', 'into'],
        answerIndex: 1,
        explanationVi: '"book" (đặt phòng giúp ai) thuộc nhóm động từ dùng giới từ FOR (book sth for sb).',
      },
    ],
  },
  {
    id: 'gr-sva-mastery',
    category: 'verbs_modals',
    level: 'B1-B2',
    order: 35,
    title: 'Hòa Hợp Chủ – Vị Chuyên Sâu (15 Quy Tắc Subject-Verb Agreement & Bẫy Thi)',
    subtitle: 'Giải quyết triệt để mọi bẫy chia động từ số ít/số nhiều: as well as, neither...nor, phân số, a/the number of, danh từ tập hợp',
    textbookRef: 'Oxford Practice Grammar & Cambridge Grammar · SVA Rules',
    studyMethod: [
      'Luôn gạch chân ĐẦU CỤM CHỦ NGỮ chính (Head Noun) trước giới từ "of/in/with": trong "The list of items IS long", chủ ngữ thật là "The list" (số ít), không phải "items"!',
      'Chia làm 2 quy tắc cặp liên từ: nhóm đi theo S1 (as well as, together with, along with, accompanied by) vs nhóm đi theo S2 gần động từ nhất (either...or, neither...nor, not only...but also).',
      'Thuộc lòng cặp đối lập: "A number of + N số nhiều -> V SỐ NHIỀU" (nhiều...) vs "The number of + N số nhiều -> V SỐ ÍT" (con số...).',
    ],
    coreFormulas: [
      {
        label: 'Nhóm chia theo S1 (Chủ ngữ thứ nhất)',
        structure: 'S1 + as well as / along with / together with / accompanied by + S2 + V(chia theo S1)',
        exampleEn: 'The manager, along with two engineers, is attending the summit.',
        exampleVi: 'Người quản lý cùng với hai kỹ sư đang tham dự hội nghị.',
      },
      {
        label: 'Nhóm chia theo S2 (Chủ ngữ gần động từ nhất)',
        structure: 'Either S1 or S2  |  Neither S1 nor S2  |  Not only S1 but also S2 + V(chia theo S2)',
        exampleEn: 'Neither the teacher nor the students were informed about the room change.',
        exampleVi: 'Cả giáo viên lẫn các học sinh đều không được báo về việc đổi phòng.',
      },
      {
        label: 'A number of vs The number of & Phân số / Phần trăm',
        structure: 'A number of + Ns + V(nhiều)  |  The number of + Ns + V(ít)  |  50% / Half of + N -> chia theo N',
        exampleEn: 'A number of bugs were fixed, so the number of complaints has dropped. / Half of the data is missing.',
        exampleVi: 'Nhiều lỗi đã được sửa nên số lượng phàn nàn đã giảm. / Một nửa dữ liệu bị thiếu.',
      },
      {
        label: 'Đại từ bất định, V-ing chủ ngữ & Đơn vị đo lường -> LUÔN SỐ ÍT',
        structure: 'Everyone/Nobody/Each/Every + V(ít)  |  V-ing / To-V + V(ít)  |  Tiền/Thời gian/Khoảng cách + V(ít)',
        exampleEn: 'Ten kilometers is a long run, and building reliable software takes patience.',
        exampleVi: 'Mười ki-lô-mét là một chặng chạy dài, và xây dựng phần mềm tin cậy cần sự kiên nhẫn.',
      },
    ],
    usageRules: [
      {
        rule: 'Cấu trúc "The + Adjective" chỉ một nhóm người trong xã hội (the rich, the elderly, the unemployed) LUÔN chia động từ SỐ NHIỀU.',
        exampleEn: 'The elderly often need more accessible healthcare services.',
        exampleVi: 'Người cao tuổi thường cần các dịch vụ y tế dễ tiếp cận hơn.',
      },
      {
        rule: 'Danh từ luôn ở dạng số nhiều: police, people, cattle, goods, scissors, trousers -> V SỐ NHIỀU (nhưng "a pair of scissors IS").',
        exampleEn: 'The police are investigating the incident. / This pair of glasses costs $80.',
        exampleVi: 'Cảnh sát đang điều tra vụ việc. / Chiếc kính này có giá 80 đô la.',
      },
      {
        rule: 'Môn học, bệnh tật, quốc gia tận cùng bằng -s (physics, mathematics, economics, news, measles, the United States) LUÔN chia SỐ ÍT.',
        exampleEn: 'The news about the scholarship is truly encouraging.',
        exampleVi: 'Tin tức về suất học bổng thực sự rất đáng khích lệ.',
      },
    ],
    signalWords: ['S1 as well as S2 -> S1', 'Neither S1 nor S2 -> S2', 'A number of (nhiều)', 'The number of (ít)', 'The + Adj (nhiều)', 'News/Physics (ít)'],
    referenceTable: {
      title: 'Bảng Tra Nhanh 8 Bẫy Hòa Hợp Chủ – Vị Thường Gặp Trong Đề Thi',
      headers: ['Cấu trúc chủ ngữ', 'Chia động từ', 'Ví dụ chuẩn'],
      rows: [
        ['S1 + as well as / along with + S2', 'Theo S1', 'The CEO, as well as the directors, IS here.'],
        ['Neither S1 nor S2 / Either S1 or S2', 'Theo S2', 'Neither the coach nor the players WERE ready.'],
        ['A number of + N(số nhiều)', 'Số nhiều', 'A number of applicants HAVE passed.'],
        ['The number of + N(số nhiều)', 'Số ít', 'The number of applicants HAS doubled.'],
        ['Fraction / % / Some / All + of + N', 'Theo N sau "of"', '60% of the water IS polluted / 60% of students ARE here.'],
        ['Each / Every + N1 and N2', 'Số ít', 'Every boy and girl HAS a textbook.'],
        ['The + Adjective (the poor, the young)', 'Số nhiều', 'The unemployed DESERVE retraining support.'],
        ['Tiền / Thời gian / Khoảng cách (1 tổng)', 'Số ít', 'Five million dollars IS a huge investment.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'The professor, together with his assistants, are conducting the experiment.',
        right: 'The professor, together with his assistants, is conducting the experiment.',
        reason: 'Cụm "together with..." chỉ là phần bổ sung; chủ ngữ chính là "The professor" (số ít).',
      },
      {
        wrong: 'The number of remote workers have risen sharply.',
        right: 'The number of remote workers has risen sharply.',
        reason: '"The number of" nhấn mạnh con số duy nhất -> luôn chia động từ số ít (has).',
      },
      {
        wrong: 'Neither the laptops nor the projector were working.',
        right: 'Neither the laptops nor the projector was working.',
        reason: 'Với "neither...nor", động từ chia theo chủ ngữ gần nó nhất ("the projector" — số ít).',
      },
    ],
    quickDrills: [
      {
        prompt: 'The lead architect, along with four junior engineers, ___ presenting the blueprint today.',
        options: ['are', 'is', 'were', 'have been'],
        answerIndex: 1,
        explanationVi: 'Chia theo chủ ngữ thứ nhất S1 ("The lead architect" — số ít) -> is.',
      },
      {
        prompt: 'Two-thirds of the forest area ___ been restored over the past decade.',
        options: ['have', 'has', 'are', 'were'],
        answerIndex: 1,
        explanationVi: 'Phân số + of + danh từ không đếm được ("the forest area") -> chia số ít (has).',
      },
      {
        prompt: 'Neither the designer nor the developers ___ happy with the outdated color palette.',
        options: ['is', 'was', 'were', 'has been'],
        answerIndex: 2,
        explanationVi: 'Với "neither...nor", chia theo S2 gần động từ nhất ("the developers" — số nhiều) -> were.',
      },
      {
        prompt: 'Three hours of uninterrupted deep work ___ far more productive than a whole distracted day.',
        options: ['are', 'is', 'were', 'have been'],
        answerIndex: 1,
        explanationVi: 'Khoảng thời gian gộp thành một đơn vị tổng thể ("Three hours") -> chia động từ số ít (is).',
      },
    ],
  },
  {
    id: 'gr-determiners-complete',
    category: 'nouns_articles',
    level: 'B1-B2',
    order: 36,
    title: 'Hạn Định Từ Toàn Tập: Another / Other / Others · Both / Either / Neither · Each / Every',
    subtitle: 'Giải mã bộ hạn định từ hay bẫy nhất trong TOEIC Part 5 và THPT QG bằng sơ đồ đếm số lượng (2 vs ≥3)',
    textbookRef: 'English Grammar in Use (Murphy) · Units 88–91',
    studyMethod: [
      'Luôn hỏi: đang nói tới ĐÚNG 2 đối tượng (dùng Both / Either / Neither) hay TỪ 3 ĐỐI TƯỢNG TRỞ LÊN (dùng All / Any / None)?',
      'Thuộc bảng 5 chữ OTHER: another (+ N ít = một cái khác bất kỳ), other (+ N nhiều/không đếm được), the other (cái còn lại duy nhất trong 2 cái), others (những cái khác — không có N sau), the others (tất cả những cái còn lại).',
      'Phân biệt EACH (từng cá thể riêng lẻ, dùng được cho 2 người, có thể đứng "each of") vs EVERY (nhóm ≥ 3 nói chung, KHÔNG dùng *every of -> phải là every one of).',
    ],
    coreFormulas: [
      {
        label: 'Bộ 5 biến thể của OTHER (Bẫy kinh điển)',
        structure: 'another + N(ít)  |  other + N(nhiều)  |  the other (+ N ít: cái còn lại)  |  others (đại từ)  |  the others (tất cả phần còn lại)',
        exampleEn: 'I have two pens: one is blue and the other is black. Some students prefer math; others love literature.',
        exampleVi: 'Tôi có hai cây bút: một cây xanh và cây còn lại màu đen. Một số học sinh thích toán; những bạn khác thích văn.',
      },
      {
        label: 'Cho ĐÚNG 2 đối tượng: BOTH / EITHER / NEITHER',
        structure: 'Both + N(nhiều) + V(nhiều)  |  Either / Neither + N(ít) + V(ít)  |  Either/Neither of + the + N(nhiều) + V(ít)',
        exampleEn: 'Both options are viable, whereas neither proposal meets the deadline.',
        exampleVi: 'Cả hai phương án đều khả thi, trong khi không đề xuất nào kịp hạn chót.',
      },
      {
        label: 'EACH vs EVERY & ALL vs WHOLE',
        structure: 'Each (+ N ít / of + the Ns)  |  Every (+ N ít / one of + the Ns)  |  the whole + N(ít) vs all the + N(nhiều/KĐĐ)',
        exampleEn: 'She read the whole book in one sitting, and every chapter was captivating.',
        exampleVi: 'Cô ấy đọc trọn cả cuốn sách trong một lần, và chương nào cũng lôi cuốn.',
      },
      {
        label: 'NONE OF vs NO',
        structure: 'No + Noun (đứng trước danh từ)  |  None (đứng một mình) / None of + the + Noun',
        exampleEn: 'There is no time left. / None of the backup servers failed during the test.',
        exampleVi: 'Không còn thời gian nữa. / Không máy chủ dự phòng nào bị lỗi trong bài kiểm thử.',
      },
    ],
    usageRules: [
      {
        rule: '"Another" vẫn có thể đứng trước số lượng + danh từ số nhiều khi coi đó là 1 khối thời gian/tiền/khoảng cách ("another 5 minutes", "another two chapters").',
        exampleEn: 'Could you give us another ten minutes to finalize the slides?',
        exampleVi: 'Bạn có thể cho chúng tôi thêm mười phút nữa để hoàn thiện bản trình chiếu không?',
      },
      {
        rule: 'Phân biệt vị trí mạo từ với ALL và WHOLE: "all the day" (all đứng TRƯỚC the) vs "the whole day" (whole đứng SAU the).',
        exampleEn: 'He worked the whole afternoon to fix all the remaining edge cases.',
        exampleVi: 'Anh ấy làm việc trọn cả buổi chiều để sửa toàn bộ các trường hợp biên còn lại.',
      },
      {
        rule: 'KHÔNG dùng "both ... not" cho phủ định hoàn toàn cả 2; hãy dùng "neither" ("Neither of them came", không nói *Both of them didn\'t come).',
        exampleEn: 'Neither of the candidates had prior experience with Rust.',
        exampleVi: 'Cả hai ứng viên đều chưa từng có kinh nghiệm với Rust.',
      },
    ],
    signalWords: ['another + N(ít)', 'other + N(nhiều)', 'the other (cái còn lại)', 'both/either/neither (2)', 'the whole + N(ít)', 'every one of'],
    referenceTable: {
      title: 'Bảng Phân Biệt Nhanh 5 Dạng ANOTHER / OTHER / OTHERS',
      headers: ['Từ', 'Theo sau bởi danh từ?', 'Ý nghĩa chính xác', 'Ví dụ'],
      rows: [
        ['another', 'Có (+ N số ít)', 'Một cái khác nữa (chưa xác định)', 'Would you like another cup of tea?'],
        ['other', 'Có (+ N số nhiều / KĐĐ)', 'Những cái khác (chưa xác định)', 'Do you have other questions?'],
        ['the other', 'Có (+ N ít hoặc nhiều)', 'Cái/những cái còn lại (đã xác định)', 'Where is the other shoe?'],
        ['others', 'KHÔNG (= other + Ns)', 'Những người/vật khác nói chung', 'Some people agreed, while others objected.'],
        ['the others', 'KHÔNG (= the other + Ns)', 'Toàn bộ những cái còn lại trong tập', 'Two boys left; the others stayed behind.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Some people prefer coffee, while other prefer tea.',
        right: 'Some people prefer coffee, while others prefer tea.',
        reason: 'Khi không có danh từ theo sau, phải dùng đại từ "others" (có -s).',
      },
      {
        wrong: 'Every of the students received a certificate.',
        right: 'Every one of the students (hoặc: Each of the students) received a certificate.',
        reason: '"Every" không đi trực tiếp với "of"; phải thêm "one" (every one of) hoặc đổi sang "each of".',
      },
      {
        wrong: 'She spent whole the weekend refactoring the app.',
        right: 'She spent the whole weekend refactoring the app.',
        reason: 'Mạo từ "the" đứng TRƯỚC "whole" (the whole weekend), ngược với "all" (all the weekend).',
      },
    ],
    quickDrills: [
      {
        prompt: 'We tested two prototypes: one was fast but noisy, while ___ was silent and efficient.',
        options: ['another', 'other', 'the other', 'others'],
        answerIndex: 2,
        explanationVi: 'Trong đúng 2 bản mẫu, cái còn lại đã xác định duy nhất -> dùng "the other".',
      },
      {
        prompt: 'Some developers prefer dark themes, whereas ___ work better with light backgrounds.',
        options: ['another', 'other', 'others', 'the other'],
        answerIndex: 2,
        explanationVi: 'Không có danh từ theo sau và chỉ nhóm khác nói chung -> đại từ "others".',
      },
      {
        prompt: '___ of the two solutions satisfies all security requirements, so we must redesign.',
        options: ['None', 'Neither', 'Both', 'All'],
        answerIndex: 1,
        explanationVi: 'Phủ định cho ĐÚNG 2 phương án ("two solutions") với động từ số ít "satisfies" -> Neither.',
      },
      {
        prompt: 'The team spent ___ afternoon debugging the memory leak.',
        options: ['whole the', 'the whole', 'all whole', 'every'],
        answerIndex: 1,
        explanationVi: 'Trật tự chuẩn: the + whole + danh từ đếm được số ít ("the whole afternoon").',
      },
    ],
  },
  {
    id: 'gr-compound-double-possessive',
    category: 'nouns_articles',
    level: 'B1-B2',
    order: 37,
    title: 'Danh Từ Ghép (Compound Nouns) & Sở Hữu Cách Nâng Cao (\'s vs of · Double Possessive)',
    subtitle: 'Quy tắc bỏ -s ở danh từ bổ nghĩa ("a five-star hotel"), sở hữu chung/riêng và sở hữu kép "a friend of mine"',
    textbookRef: 'English Grammar in Use (Murphy) · Units 80–81',
    studyMethod: [
      'Trong danh từ ghép (N1 + N2), N1 đóng vai trò như TÍNH TỪ bổ nghĩa cho N2 -> N1 luôn để ở SỐ ÍT (a shoe shop, a three-hour flight, a ten-dollar bill).',
      'Phân biệt sở hữu CHUNG (Tom and Jerry\'s house — 1 ngôi nhà chung) vs sở hữu RIÊNG (Tom\'s and Jerry\'s cars — 2 chiếc xe riêng).',
      'Khi dùng "a/this/that + N + of + ...", phía sau "of" phải là ĐẠI TỪ SỞ HỮU hoặc DANH TỪ CÓ \'s (a friend of mine / a colleague of Lan\'s).',
    ],
    coreFormulas: [
      {
        label: 'Danh từ ghép & Tính từ ghép chỉ số đo (KHÔNG thêm -s ở phần bổ nghĩa)',
        structure: 'Số đếm - Đơn vị (số ít) + Noun  |  Noun1 (số ít) + Noun2 (chính)',
        exampleEn: 'We booked a five-star hotel for a three-day conference. (KHÔNG: *five-stars, *three-days)',
        exampleVi: 'Chúng tôi đặt khách sạn năm sao cho hội nghị ba ngày.',
      },
      {
        label: 'Sở hữu cách \'s (Người/Động vật/Thời gian) vs OF (Đồ vật/Khái niệm)',
        structure: 'Người/Thời gian + \'s  |  The + N1 + of + the + N2 (đồ vật)',
        exampleEn: 'today\'s agenda • two weeks\' notice • the roof of the building • the core of the issue',
        exampleVi: 'chương trình hôm nay • thông báo trước 2 tuần • mái của tòa nhà • cốt lõi của vấn đề',
      },
      {
        label: 'Sở hữu Chung vs Sở hữu Riêng',
        structure: 'A and B\'s + N (chung 1 vật)  |  A\'s and B\'s + Ns (mỗi người 1 vật riêng)',
        exampleEn: 'Minh and Nam\'s startup (1 công ty chung) vs Minh\'s and Nam\'s laptops (2 máy tính riêng).',
        exampleVi: 'Công ty chung của Minh và Nam vs Hai chiếc laptop riêng của Minh và Nam.',
      },
      {
        label: 'Sở hữu kép (Double Possessive)',
        structure: 'a / an / this / that / some + Noun + of + mine / yours / hers / John\'s',
        exampleEn: 'That brilliant idea of yours saved us days of work. / She is a close friend of my sister\'s.',
        exampleVi: 'Ý tưởng xuất sắc đó của bạn đã tiết kiệm cho chúng tôi nhiều ngày làm việc.',
      },
    ],
    usageRules: [
      {
        rule: 'Danh từ số nhiều đã có -s ở cuối chỉ thêm dấu nháy đơn (\'): "the students\' dorm", nhưng số nhiều bất quy tắc thêm \'s: "children\'s books", "men\'s shoes".',
        exampleEn: 'The children\'s library is right next to the teachers\' lounge.',
        exampleVi: 'Thư viện thiếu nhi nằm ngay cạnh phòng nghỉ giáo viên.',
      },
      {
        rule: 'Có thể lược bỏ danh từ quen thuộc sau \'s khi nói về nhà riêng hoặc cửa tiệm quen thuộc (at the doctor\'s, at my uncle\'s, at the baker\'s).',
        exampleEn: 'I left my umbrella at my brother\'s last night.',
        exampleVi: 'Tối qua tôi để quên ô ở nhà anh trai mình.',
      },
      {
        rule: 'Khi chuyển số đo thành VỊ NGỮ (không đứng trước danh từ), đơn vị trở lại số nhiều bình thường: "a 20-minute break" vs "the break is 20 minutes long".',
        exampleEn: 'It was a two-hour exam, meaning the exam lasted two hours.',
        exampleVi: 'Đó là bài thi hai tiếng, nghĩa là bài thi kéo dài hai tiếng đồng hồ.',
      },
    ],
    signalWords: ['a five-star hotel', 'a two-hour flight', 'children\'s vs students\'', 'a friend of mine', 'today\'s / two weeks\''],
    referenceTable: {
      title: 'Bảng Quy Tắc Viết Đúng Danh Từ Ghép & Sở Hữu Cách',
      headers: ['Trường hợp', 'Sai thường gặp', 'Đúng chuẩn ngữ pháp'],
      rows: [
        ['Tính từ ghép số đo', 'a ten-minutes break', 'a ten-minute break'],
        ['Danh từ bổ nghĩa', 'a shoes store / teethbrush', 'a shoe store / toothbrush'],
        ['Sở hữu số nhiều -s', 'my parent\'s house (2 bố mẹ)', 'my parents\' house'],
        ['Sở hữu bất quy tắc', 'childrens\' toys', 'children\'s toys'],
        ['Sở hữu kép', 'a friend of me / a friend of John', 'a friend of mine / a friend of John\'s'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She won a ten-thousands-dollar scholarship.',
        right: 'She won a ten-thousand-dollar scholarship.',
        reason: 'Cả cụm "ten-thousand-dollar" đóng vai trò tính từ bổ nghĩa cho "scholarship" nên không thêm -s.',
      },
      {
        wrong: 'He is an old colleague of me.',
        right: 'He is an old colleague of mine.',
        reason: 'Cấu trúc sở hữu kép bắt buộc dùng đại từ sở hữu (mine, yours, his, hers, ours, theirs).',
      },
      {
        wrong: 'The building\'s roof was damaged by the storm.',
        right: 'The roof of the building was damaged by the storm.',
        reason: 'Với đồ vật/kiến trúc vô tri, tiếng Anh chuẩn học thuật ưu tiên dùng "of" thay vì \'s.',
      },
    ],
    quickDrills: [
      {
        prompt: 'After a ___ flight across the Pacific, the team finally landed in Tokyo.',
        options: ['twelve-hours', 'twelve-hour', 'twelve hour\'s', 'twelves-hour'],
        answerIndex: 1,
        explanationVi: 'Cụm tính từ ghép nối bằng gạch ngang đứng trước danh từ "flight" luôn để số ít -> twelve-hour.',
      },
      {
        prompt: 'I met an old university friend of ___ at the AI conference yesterday.',
        options: ['me', 'my', 'mine', 'myself'],
        answerIndex: 2,
        explanationVi: 'Cấu trúc sở hữu kép (Double Possessive): a/an + N + of + đại từ sở hữu (mine).',
      },
      {
        prompt: 'Employees must give at least ___ notice before resigning.',
        options: ['two week\'s', 'two weeks\'', 'two weeks', 'a two-weeks'],
        answerIndex: 1,
        explanationVi: 'Sở hữu cách với danh từ thời gian số nhiều tận cùng bằng -s -> đặt dấu nháy sau s (two weeks\').',
      },
      {
        prompt: 'The ___ playground was newly renovated with softer rubber tiles.',
        options: ['childrens\'', 'children\'s', 'childs\'', 'children'],
        answerIndex: 1,
        explanationVi: '"children" là số nhiều bất quy tắc (không có -s) nên thêm \'s -> children\'s.',
      },
    ],
  },
  {
    id: 'gr-so-such-too-enough',
    category: 'adj_adv',
    level: 'B1-B2',
    order: 38,
    title: 'So / Such / Too / Enough / Quite / Rather & 4 Khuôn Chuyển Đổi Câu Đồng Nghĩa',
    subtitle: 'Làm chủ vị trí "enough" (sau Adj, trước Noun), phân biệt "so vs such" và chuyển đổi qua lại 4 cấu trúc cực nhanh',
    textbookRef: 'English Grammar in Use (Murphy) · Units 102–104',
    studyMethod: [
      'Nhớ công thức vị trí ENOUGH bằng câu thần chú ngắn: "Tính trước – Danh sau" (tall ENOUGH, ENOUGH money).',
      'Phân biệt SO và SUCH trong 1 giây: SO đi với Tính/Trạng từ đứng riêng (so fast); SUCH đi với CỤM DANH TỪ (such a fast car). Ngoại lệ duy nhất: so many / so much / so few / so little + Noun!',
      'Luyện quy đổi 4 chiều cho cùng 1 ý nghĩa: "too heavy to lift" = "not light enough to lift" = "so heavy that I cannot lift it" = "such a heavy box that I cannot lift it".',
    ],
    coreFormulas: [
      {
        label: '1. SO ... THAT (với Tính từ / Trạng từ / many / much / few / little)',
        structure: 'S + V + so + Adj/Adv + that + Clause  |  so + many/much/few/little + Noun + that',
        exampleEn: 'The algorithm ran so fast that it finished in milliseconds. / There were so many requests that the server slowed down.',
        exampleVi: 'Thuật toán chạy nhanh đến nỗi hoàn tất trong vài mili-giây.',
      },
      {
        label: '2. SUCH ... THAT (với Cụm Danh từ)',
        structure: 'S + V + such + (a/an) + Adj + Noun + that + Clause',
        exampleEn: 'It was such a clear explanation that every student grasped the proof immediately.',
        exampleVi: 'Đó là một lời giải thích rõ ràng đến mức mọi học sinh hiểu ngay chứng minh.',
      },
      {
        label: '3. TOO ... TO (quá... đến mức KHÔNG THỂ — mang nghĩa phủ định ngầm)',
        structure: 'S + V + too + Adj/Adv + (for sb) + to V0',
        exampleEn: 'The equation was too complex for beginners to solve without a hint.',
        exampleVi: 'Phương trình quá phức tạp để người mới có thể giải mà không có gợi ý.',
        note: 'KHÔNG lặp lại tân ngữ ở cuối nếu trùng chủ ngữ (*The box is too heavy to lift it -> bỏ "it"!).',
      },
      {
        label: '4. ENOUGH ... TO (đủ... để làm gì — Tính trước, Danh sau)',
        structure: 'Adj/Adv + ENOUGH + (for sb) + to V0  |  ENOUGH + Noun + (for sb) + to V0',
        exampleEn: 'She is experienced enough to lead the project, and we have enough budget to hire two engineers.',
        exampleVi: 'Cô ấy đủ kinh nghiệm để dẫn dắt dự án, và chúng tôi có đủ ngân sách để tuyển hai kỹ sư.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt sắc thái: "fairly" (khá, mức vừa) < "quite" (khá/hoàn toàn với adj cực độ như quite impossible) < "rather" (khá — thường mang sắc thái bất ngờ hoặc tiêu cực: rather cold, rather expensive) < "pretty" (khá, văn nói).',
        exampleEn: 'The test was rather challenging, yet quite fair overall.',
        exampleVi: 'Bài kiểm tra khá thử thách, nhưng nhìn chung khá công bằng.',
      },
      {
        rule: 'Nâng cấp C1 với "so + Adj + a/an + N (ít) + that" (văn phong trang trọng tương đương "such a/an + Adj + N").',
        exampleEn: 'It was so compelling an argument that nobody could refute it.',
        exampleVi: 'Đó là một lập luận thuyết phục đến mức không ai có thể bác bỏ.',
      },
      {
        rule: 'Cẩn thận không dùng "too" khi chỉ muốn khen tích cực ("very"): nói "You are very kind" (KHÔNG nói *You are too kind trừ khi mang ý khách sáo "quá mức tôi xứng đáng").',
        exampleEn: 'This coffee is very hot (tốt) vs This coffee is too hot to drink (quá nóng không uống được).',
        exampleVi: 'Cà phê rất nóng (khen) vs Cà phê quá nóng không uống được (quá mức tiêu cực).',
      },
    ],
    signalWords: ['so + Adj/Adv + that', 'such + (a/an) + Adj + N + that', 'so many/much + N', 'Adj + enough', 'enough + Noun', 'too + Adj + to V'],
    referenceTable: {
      title: 'Bảng Chuyển Đổi 4 Chiều Đồng Nghĩa (Thi THPT QG / IELTS / TOEIC)',
      headers: ['Cấu trúc', 'Câu mẫu chuẩn cùng 1 nghĩa'],
      rows: [
        ['too ... to', 'The box is too heavy for him to carry.'],
        ['not ... enough to', 'The box is not light enough for him to carry.'],
        ['so ... that', 'The box is so heavy that he cannot carry it.'],
        ['such ... that', 'It is such a heavy box that he cannot carry it.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'We don\'t have time enough, and he is not enough tall.',
        right: 'We don\'t have enough time, and he is not tall enough.',
        reason: 'Nhớ quy tắc "Tính trước – Danh sau": Adj + enough, nhưng enough + Noun.',
      },
      {
        wrong: 'It was such a good weather that we went hiking.',
        right: 'It was such good weather that we went hiking.',
        reason: '"weather" là danh từ KHÔNG đếm được -> không dùng "a/an" sau "such".',
      },
      {
        wrong: 'This problem is too hard to solve it.',
        right: 'This problem is too hard to solve.',
        reason: 'Khi chủ ngữ ("This problem") đã là tân ngữ của động từ "solve", KHÔNG lặp lại đại từ "it" ở cuối.',
      },
    ],
    quickDrills: [
      {
        prompt: 'There was ___ noise in the hall that we could barely hear the speaker.',
        options: ['such many', 'so much', 'such a much', 'too many'],
        answerIndex: 1,
        explanationVi: '"noise" không đếm được và có lượng từ "much" -> bắt buộc dùng "so much" (không dùng such much).',
      },
      {
        prompt: 'They were ___ dedicated volunteers that the shelter opened a week ahead of schedule.',
        options: ['so', 'such', 'such a', 'too'],
        answerIndex: 1,
        explanationVi: '"dedicated volunteers" là cụm danh từ SỐ NHIỀU -> dùng "such" (không có a/an).',
      },
      {
        prompt: 'Is your laptop ___ to run local 3D simulations smoothly?',
        options: ['enough powerful', 'powerful enough', 'too powerful', 'so powerful'],
        answerIndex: 1,
        explanationVi: '"enough" đứng SAU tính từ ("powerful enough") và đi với "to V".',
      },
      {
        prompt: 'The documentary was ___ moving a story that half the audience teared up.',
        options: ['such', 'so', 'too', 'very'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc C1 trang trọng: "so + Adj + a/an + N(ít) + that" (so moving a story that...).',
      },
    ],
  },
  {
    id: 'gr-dependent-prepositions',
    category: 'prepositions_conj',
    level: 'B1-B2',
    order: 39,
    title: 'Giới Từ Phụ Thuộc (Dependent Prepositions: Adj + Prep · Verb + Prep · Noun + Prep)',
    subtitle: 'Hệ thống hóa 45 cụm kết hợp giới từ cố định chắc chắn xuất hiện trong TOEIC, THPT QG và IELTS Writing',
    textbookRef: 'English Grammar in Use (Murphy) · Units 129–136',
    studyMethod: [
      'Gom cụm theo GIỚI TỪ đích thay vì học rải rác: nhóm OF (capable of, aware of, fond of, proud of, consist of), nhóm FOR (responsible for, famous for, apologize for), nhóm ON (keen on, rely on, insist on, focus on), nhóm TO (similar to, addicted to, solution to, access to).',
      'Nhớ quy tắc bất biến: mọi động từ đứng ngay sau giới từ đều phải thêm -ING (insist on going, apologize for being late, capable of solving).',
      'Phân biệt các cụm đổi nghĩa khi đổi giới từ: good AT (giỏi môn gì) vs good FOR (tốt cho sức khỏe); agree WITH (người) vs agree TO (đề nghị) vs agree ON (một điểm chung).',
    ],
    coreFormulas: [
      {
        label: 'Nhóm Tính từ + Giới từ cốt lõi (Adj + Prep + N/V-ing)',
        structure: 'capable/aware/proud OF  |  keen/dependent ON  |  responsible/famous FOR  |  interested/successful IN  |  similar/dedicated TO',
        exampleEn: 'Every engineer is responsible for writing clean code and aware of security risks.',
        exampleVi: 'Mỗi kỹ sư chịu trách nhiệm viết mã sạch và nhận thức rõ rủi ro bảo mật.',
      },
      {
        label: 'Nhóm Động từ + Giới từ cốt lõi (Verb + Prep + N/V-ing)',
        structure: 'rely/depend/insist/focus ON  |  apologize TO sb FOR sth  |  accuse sb OF  |  prevent sb FROM  |  succeed IN',
        exampleEn: 'Automated checks prevent minor typos from reaching production.',
        exampleVi: 'Kiểm tra tự động ngăn các lỗi chính tả nhỏ lọt lên môi trường thật.',
      },
      {
        label: 'Nhóm Danh từ + Giới từ học thuật (Noun + Prep)',
        structure: 'solution/key/access/damage TO  |  demand/reason/need FOR  |  rise/increase/drop IN  |  impact/effect ON',
        exampleEn: 'There is growing demand for affordable housing and wider access to clean water.',
        exampleVi: 'Nhu cầu nhà ở vừa túi tiền và khả năng tiếp cận nước sạch đang ngày càng tăng.',
      },
      {
        label: 'Cặp đổi nghĩa khi đổi giới từ (Bẫy nâng cao)',
        structure: 'agree WITH sb / TO a plan / ON a date  |  shout AT (giận dữ) vs shout TO (gọi to để nghe rõ)',
        exampleEn: 'I agree with you on the timeline, so I agree to the revised proposal.',
        exampleVi: 'Tôi đồng tình với bạn về tiến độ, nên tôi chấp thuận đề xuất đã chỉnh sửa.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "consist of" (chủ động = bao gồm) với "be composed of / be made up of" (bị động): KHÔNG bao giờ viết *is consisted of!',
        exampleEn: 'The exam consists of four sections. = The exam is composed of four sections.',
        exampleVi: 'Kỳ thi bao gồm bốn phần.',
      },
      {
        rule: 'Cặp "marry / engaged / divorce": "get married TO sb" (có TO), nhưng ngoại động từ "marry sb" (KHÔNG có with/to!).',
        exampleEn: 'She married David in 2022. = She has been married to David since 2022.',
        exampleVi: 'Cô ấy kết hôn với David năm 2022.',
      },
      {
        rule: 'Cụm "reason FOR + Noun" nhưng "the reason WHY + Clause" (không viết *the reason because).',
        exampleEn: 'The main reason for the delay was a broken dependency.',
        exampleVi: 'Lý do chính cho sự chậm trễ là một thư viện phụ thuộc bị lỗi.',
      },
    ],
    signalWords: ['capable/aware OF', 'responsible FOR', 'insist/rely ON', 'prevent FROM', 'solution/access TO', 'impact/effect ON'],
    referenceTable: {
      title: 'Bảng Tra 5 Nhóm Giới Từ Phụ Thuộc Tần Suất Cao Nhất',
      headers: ['Giới từ', 'Tính từ (Adj +)', 'Động từ (Verb +)', 'Danh từ (Noun +)'],
      rows: [
        ['OF', 'aware, capable, proud, fond, tired, guilty', 'consist, accuse sb, remind sb, approve', 'lack, advantage, cause, awareness'],
        ['FOR', 'responsible, famous, suitable, eager, grateful', 'apologize, apply, account, compensate', 'demand, need, reason, preference'],
        ['ON', 'keen, dependent, based, focused', 'rely, depend, insist, concentrate, congratulate', 'impact, effect, emphasis, ban'],
        ['TO', 'similar, addicted, dedicated, accustomed, allergic', 'belong, object, contribute, lead, adapt', 'solution, key, access, damage, threat'],
        ['FROM', 'different, absent, safe, free', 'prevent, prohibit, suffer, recover, benefit', 'protection, relief, departure'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Our team is consisted of five engineers.',
        right: 'Our team consists of five engineers. (hoặc: is made up of)',
        reason: '"consist of" luôn dùng ở thể CHỦ ĐỘNG, không bao giờ chia bị động.',
      },
      {
        wrong: 'She is very good in mathematics and keen at coding.',
        right: 'She is very good at mathematics and keen on coding.',
        reason: 'Giới từ cố định: good AT (giỏi môn gì) và keen ON (yêu thích).',
      },
      {
        wrong: 'We need a practical solution for this problem.',
        right: 'We need a practical solution to this problem.',
        reason: 'Các danh từ "solution, key, answer, approach, access" đi với giới từ TO.',
      },
    ],
    quickDrills: [
      {
        prompt: 'Strict validation rules prevent invalid payloads ___ corrupting the database.',
        options: ['to', 'from', 'of', 'against'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc cố định: prevent + sb/sth + FROM + V-ing (ngăn cản khỏi làm gì).',
      },
      {
        prompt: 'Rural communities still lack reliable access ___ high-speed broadband.',
        options: ['for', 'with', 'to', 'in'],
        answerIndex: 2,
        explanationVi: 'Danh từ "access" luôn đi với giới từ TO (access to sth).',
      },
      {
        prompt: 'She insisted ___ reviewing every single slide before the keynote.',
        options: ['in', 'on', 'at', 'to'],
        answerIndex: 1,
        explanationVi: 'Động từ "insist" đi với giới từ ON + V-ing (insist on doing sth).',
      },
      {
        prompt: 'Heavy industry has had a profound impact ___ regional air quality.',
        options: ['to', 'for', 'on', 'in'],
        answerIndex: 2,
        explanationVi: 'Danh từ "impact / effect / influence" luôn đi với giới từ ON.',
      },
    ],
  },
  {
    id: 'gr-purpose-result-precaution',
    category: 'prepositions_conj',
    level: 'B1-B2',
    order: 40,
    title: 'Mệnh Đề Mục Đích, Kết Quả & Dự Phòng (In Order To · So That · In Case · Lest)',
    subtitle: 'Phân biệt chính xác "in case vs if", rút gọn cùng chủ ngữ bằng "in order (not) to" và tránh bẫy "lest + V0"',
    textbookRef: 'English Grammar in Use (Murphy) · Units 64 & 114',
    studyMethod: [
      'Cùng chủ ngữ -> rút gọn thành cụm động từ nguyên mẫu: "in order (not) to / so as (not) to + V0". Khác chủ ngữ -> dùng mệnh đề: "so that / in order that + S + can/could/will/would + V0".',
      'Phân biệt sống còn IN CASE vs IF: "Take an umbrella IN CASE it rains" (mang sẵn TỪ BÂY GIỜ để phòng hờ) vs "Open the umbrella IF it rains" (chỉ mở KHI trời đổ mưa).',
      'Nhớ "in case" KHÔNG đi với "will" cho tương lai (dùng Hiện tại đơn: in case it rains) và "in case of + Noun" (= phòng khi có sự cố...).',
    ],
    coreFormulas: [
      {
        label: '1. Cụm chỉ Mục đích (Cùng chủ ngữ — khẳng định & phủ định)',
        structure: 'to / in order to / so as to + V0  |  in order NOT to / so as NOT to + V0',
        exampleEn: 'He spoke slowly so as not to confuse the international guests.',
        exampleVi: 'Anh ấy nói chậm để không làm các vị khách quốc tế bối rối.',
        note: 'KHÔNG viết *not to V một mình chỉ mục đích phủ định -> bắt buộc dùng "in order not to" hoặc "so as not to".',
      },
      {
        label: '2. Mệnh đề chỉ Mục đích (Dùng được cho cả cùng & khác chủ ngữ)',
        structure: 'so that / in order that + S + can/will/may (hiện tại) hoặc could/would/might (quá khứ) + V0',
        exampleEn: 'We documented every API endpoint so that new developers could onboard quickly.',
        exampleVi: 'Chúng tôi viết tài liệu cho từng API để lập trình viên mới có thể bắt nhịp nhanh chóng.',
      },
      {
        label: '3. Mệnh đề Dự phòng IN CASE & Cụm IN CASE OF',
        structure: 'S + V + in case + S + V (Hiện tại đơn / Quá khứ đơn, KHÔNG dùng will)  |  In case of + Noun',
        exampleEn: 'Save your work frequently in case the power goes out. / In case of fire, use the stairs.',
        exampleVi: 'Hãy lưu bài thường xuyên phòng khi mất điện. / Trong trường hợp hỏa hoạn, hãy dùng cầu thang bộ.',
      },
      {
        label: '4. Cấu trúc C1–C2: LEST (kẻo / để khỏi) & FOR FEAR OF / THAT',
        structure: 'lest + S + (should) + V0 (nguyên thể giả định)  |  for fear of + V-ing/N',
        exampleEn: 'She double-checked every citation lest an error undermine her thesis.',
        exampleVi: 'Cô ấy kiểm tra kỹ từng trích dẫn kẻo một sai sót làm suy yếu luận văn.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "so that" (chỉ MỤC ĐÍCH — đứng liền nhau) với "so ... that" (chỉ KẾT QUẢ — có Adj/Adv xen giữa).',
        exampleEn: 'I left early so that I could catch the train (mục đích) vs I was so tired that I fell asleep (kết quả).',
        exampleVi: 'Tôi đi sớm để kịp tàu vs Tôi mệt đến nỗi ngủ thiếp đi.',
      },
      {
        rule: 'Khi dùng "in case" ở quá khứ để nói lý do làm sẵn việc gì, chia Quá khứ đơn hoặc should + V0.',
        exampleEn: 'I brought a spare charger in case my laptop ran out of battery.',
        exampleVi: 'Tôi đã mang theo sạc dự phòng phòng khi laptop hết pin.',
      },
      {
        rule: '"For + V-ing" diễn tả CÔNG DỤNG chung của đồ vật (a knife is for cutting), còn "to + V0" diễn tả MỤC ĐÍCH của hành động cụ thể (I used the knife to cut bread).',
        exampleEn: 'This tool is used for profiling memory; I ran it to find a leak.',
        exampleVi: 'Công cụ này dùng để đo bộ nhớ; tôi đã chạy nó để tìm lỗi rò rỉ.',
      },
    ],
    signalWords: ['in order not to + V0', 'so as not to + V0', 'so that + S + could', 'in case + Present (no will)', 'in case of + N', 'lest + S + V0'],
    referenceTable: {
      title: 'Bảng Phân Biệt Nhanh IF vs IN CASE vs IN CASE OF vs LEST',
      headers: ['Cấu trúc', 'Theo sau bởi', 'Nghĩa & Thời điểm hành động'],
      rows: [
        ['if', 'Mệnh đề S + V', 'Điều kiện: chỉ làm hành động chính KHI việc kia xảy ra'],
        ['in case', 'Mệnh đề S + V (không will)', 'Phòng hờ: làm sẵn hành động chính TRƯỚC để đề phòng'],
        ['in case of', 'Danh từ / V-ing', 'Trong trường hợp xảy ra sự cố... (biển báo, hướng dẫn)'],
        ['lest', 'S + (should) + V0', 'Kẻo mà / để tránh khỏi (văn phong học thuật C1–C2)'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Take a jacket in case it will rain later.',
        right: 'Take a jacket in case it rains later.',
        reason: 'Sau "in case" chỉ dự phòng tương lai dùng Hiện tại đơn, KHÔNG dùng "will".',
      },
      {
        wrong: 'She tiptoed out of the room not to wake the baby.',
        right: 'She tiptoed out of the room so as not to (hoặc: in order not to) wake the baby.',
        reason: 'Không đặt "not to V" trần để chỉ mục đích phủ định; bắt buộc thêm "in order" hoặc "so as".',
      },
      {
        wrong: 'We left a spare key with the neighbor if we locked ourselves out.',
        right: 'We left a spare key with the neighbor in case we locked ourselves out.',
        reason: 'Gửi sẵn chìa khóa TRƯỚC để phòng hờ sự cố -> bắt buộc dùng "in case", không dùng "if".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Write down the confirmation number ___ you need to contact support later.',
        options: ['in case', 'in case of', 'unless', 'so as to'],
        answerIndex: 0,
        explanationVi: 'Phía sau là mệnh đề đầy đủ ("you need...") mang nghĩa ghi sẵn phòng hờ -> dùng "in case".',
      },
      {
        prompt: 'He lowered his voice ___ disturb the students studying nearby.',
        options: ['not to', 'so as not to', 'in order that not', 'for not'],
        answerIndex: 1,
        explanationVi: 'Chỉ mục đích phủ định cùng chủ ngữ: bắt buộc dùng "so as not to / in order not to + V0".',
      },
      {
        prompt: '___ an emergency, press the red button beside the exit door.',
        options: ['In case', 'In case of', 'So that', 'Lest'],
        answerIndex: 1,
        explanationVi: 'Phía sau là danh từ ("an emergency") -> dùng cụm giới từ "In case of".',
      },
      {
        prompt: 'She backed up the archive on two separate drives lest a hardware failure ___ the records.',
        options: ['destroys', 'destroy', 'destroyed', 'destroying'],
        answerIndex: 1,
        explanationVi: 'Sau "lest" dùng thức giả định nguyên mẫu không chia (hoặc should + V0) -> destroy.',
      },
    ],
  },
];
