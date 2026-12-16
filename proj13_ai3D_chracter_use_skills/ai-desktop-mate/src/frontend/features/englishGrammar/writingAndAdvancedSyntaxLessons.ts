/**
 * C1-C2 Advanced Syntax, Academic Punctuation, Parallelism, Confusable Pairs,
 * IELTS Writing Task 1, Business/Tech Communication & Sentence Transformation (Lessons 41 - 50).
 * Strictly zero emojis.
 */

import type { GrammarLessonItem } from './types';

export const WRITING_AND_ADVANCED_SYNTAX_LESSONS: GrammarLessonItem[] = [
  {
    id: 'gr-unreal-past-as-if',
    category: 'conditionals_wishes',
    level: 'B1-B2',
    order: 41,
    title: 'Quá Khứ Giả Định Mở Rộng: As if / As though · Would rather · It\'s time · Suppose',
    subtitle: 'Quy tắc lùi 1 bậc thì cho tình huống không có thật ở hiện tại (V2/were) và quá khứ (had + V3)',
    textbookRef: 'Advanced Grammar in Use (Cambridge) · Units 39 & 85',
    studyMethod: [
      'Phân biệt ngay WOULD RATHER có 1 chủ ngữ ("I\'d rather STAY home" -> V0) vs có 2 chủ ngữ khác nhau ("I\'d rather YOU STAYED home" -> lùi về V2/ed!).',
      'Với "As if / As though" (như thể là): nếu sự việc CÓ KHẢ NĂNG thật -> chia thì bình thường ("It looks as if it IS going to rain"); nếu TRÁI THỰC TẾ -> lùi thì ("He talks as if he WERE the CEO").',
      'Nhớ cặp "It\'s (high/about) time + S + V2/ed" (đã đến lúc ai đó phải làm gì — dùng quá khứ đơn dù nói về hiện tại!).',
    ],
    coreFormulas: [
      {
        label: '1. WOULD RATHER (1 chủ ngữ vs 2 chủ ngữ)',
        structure: '1 CN: S + would rather + (not) V0  |  2 CN: S1 + would rather + S2 + V2/ed (hiện tại) / had V3 (quá khứ)',
        exampleEn: 'I would rather work remotely today, and I would rather you didn\'t schedule a meeting at noon.',
        exampleVi: 'Hôm nay tôi thích làm từ xa hơn, và tôi muốn bạn đừng đặt lịch họp lúc trưa.',
      },
      {
        label: '2. AS IF / AS THOUGH (Trái thực tế hiện tại vs quá khứ)',
        structure: 'S + V + as if / as though + S + V2/were (trái hiện tại)  |  + had V3 (trái quá khứ)',
        exampleEn: 'He acts as if he owned the entire company. / She looked as though she hadn\'t slept for days.',
        exampleVi: 'Anh ta cư xử như thể mình sở hữu cả công ty. / Cô ấy trông như thể đã mất ngủ nhiều ngày.',
      },
      {
        label: '3. IT\'S (HIGH / ABOUT) TIME (Đã đến lúc phải làm ngay)',
        structure: 'It\'s (high/about) time + S + V2/ed  |  It\'s time (for sb) + to V0',
        exampleEn: 'It\'s high time we upgraded our legacy database to a faster engine.',
        exampleVi: 'Đã quá đến lúc chúng ta nâng cấp cơ sở dữ liệu cũ lên hệ thống nhanh hơn.',
      },
      {
        label: '4. SUPPOSE / SUPPOSING / WHAT IF (Giả sử thì sao?)',
        structure: 'Suppose / What if + S + V(hiện tại: có thể)  |  + V2/ed (giả định khó xảy ra)  |  + had V3 (giả định quá khứ)',
        exampleEn: 'Suppose the primary server crashed right now—how quickly could we fail over?',
        exampleVi: 'Giả sử máy chủ chính sập ngay bây giờ — chúng ta chuyển sang dự phòng nhanh cỡ nào?',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "would rather + V0 + THAN + V0" với "prefer + V-ing + TO + V-ing" (KHÔNG trộn *prefer...than hay *would rather...to!).',
        exampleEn: 'I would rather read documentation than watch long videos. = I prefer reading documentation to watching long videos.',
        exampleVi: 'Tôi thích đọc tài liệu hơn là xem video dài.',
      },
      {
        rule: 'Với "would rather + 1 chủ ngữ" ở QUÁ KHỨ (tiếc đã không làm gì), dùng "would rather have + V3".',
        exampleEn: 'We took the bus, though I would rather have taken the train.',
        exampleVi: 'Chúng tôi đã đi xe buýt, dù tôi thà đi tàu hỏa hơn.',
      },
      {
        rule: 'Sau "It\'s high time" KHÔNG dùng "should" hay "must" — chỉ dùng V2/ed trực tiếp.',
        exampleEn: 'It is about time the team adopted automated testing.',
        exampleVi: 'Đã đến lúc nhóm áp dụng kiểm thử tự động rồi.',
      },
    ],
    signalWords: ['would rather + S2 + V2', 'would rather V0 than V0', 'as if + S + were', 'It\'s high time + S + V2', 'Suppose / What if'],
    referenceTable: {
      title: 'Bảng So Sánh 4 Cấu Trúc Lùi Thì Giả Định (Unreal Past)',
      headers: ['Cấu trúc', 'Trái thực tế Hiện tại', 'Trái thực tế Quá khứ'],
      rows: [
        ['S1 would rather S2 ...', 'V2/ed (didn\'t V0)', 'had + V3 (hadn\'t V3)'],
        ['... as if / as though S ...', 'V2/ed / were', 'had + V3'],
        ['It\'s (high/about) time S ...', 'V2/ed', '(không dùng cho quá khứ)'],
        ['Suppose / What if S ...', 'V2/ed / were', 'had + V3'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I would rather you don\'t tell anyone about the surprise.',
        right: 'I would rather you didn\'t tell anyone about the surprise.',
        reason: 'Có 2 chủ ngữ khác nhau ("I" và "you") -> động từ ở vế sau phải lùi về Quá khứ đơn (didn\'t tell).',
      },
      {
        wrong: 'I prefer coding in TypeScript than JavaScript.',
        right: 'I prefer coding in TypeScript to JavaScript.',
        reason: '"prefer A TO B" đi với giới từ TO; chỉ "would rather A THAN B" mới đi với THAN.',
      },
      {
        wrong: 'It is high time we go home.',
        right: 'It is high time we went home.',
        reason: 'Sau "It\'s high time + S" bắt buộc chia Quá khứ đơn (went).',
      },
    ],
    quickDrills: [
      {
        prompt: 'I would rather you ___ the final figures before sending the press release.',
        options: ['verify', 'verified', 'will verify', 'have verified'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc 2 chủ ngữ "S1 + would rather + S2 + V2/ed" cho mong muốn ở hiện tại/tương lai -> verified.',
      },
      {
        prompt: 'It is high time local authorities ___ stricter air-quality monitoring.',
        options: ['introduce', 'introduced', 'introducing', 'will introduce'],
        answerIndex: 1,
        explanationVi: '"It is high time + S + V2/ed" -> introduced.',
      },
      {
        prompt: 'He spoke about the ancient temple as though he ___ there himself centuries ago.',
        options: ['lived', 'had lived', 'lives', 'has lived'],
        answerIndex: 1,
        explanationVi: 'Giả định trái thực tế trong QUÁ KHỨ ("centuries ago") sau "as though" -> Quá khứ hoàn thành (had lived).',
      },
      {
        prompt: 'Most engineers would rather write clean tests ___ debug outages at 3 a.m.',
        options: ['to', 'than', 'from', 'instead'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc chuẩn: would rather + V0 + THAN + V0.',
      },
    ],
  },
  {
    id: 'gr-impersonal-passive',
    category: 'passive_reported',
    level: 'C1-C2',
    order: 42,
    title: 'Câu Bị Động Khách Quan & Bị Động Đặc Biệt (It is said that / He is believed to have V3)',
    subtitle: 'Vũ khí tăng band IELTS Writing & THPT QG 9+: phân biệt to V0, to be V-ing, to have V3 và bị động 2 tân ngữ',
    textbookRef: 'English Grammar in Use (Murphy) · Unit 45',
    studyMethod: [
      'Với động từ tường thuật ý kiến (say, believe, think, expect, report, allege, estimate), có 2 cách viết bị động khách quan: Cách 1 dùng chủ ngữ giả "It is believed that..."; Cách 2 đưa S2 lên đầu "He is believed TO...".',
      'Quy tắc vàng chọn dạng động từ sau TO (Cách 2): CÙNG thì với động từ tường thuật -> "to V0" (hoặc "to be V-ing" nếu đang tiếp diễn); XẢY RA TRƯỚC động từ tường thuật -> "to have V3"!',
      'Với động từ 2 tân ngữ (give, offer, award, show, teach), ưu tiên đưa TÂN NGỮ NGƯỜI lên làm chủ ngữ bị động để câu tự nhiên nhất.',
    ],
    coreFormulas: [
      {
        label: 'Cách 1: Bị động Chủ ngữ giả (It is + V3 + that...)',
        structure: 'It + is/was + said / believed / reported / estimated + that + S2 + V2',
        exampleEn: 'It is widely believed that early exposure to music boosts spatial reasoning.',
        exampleVi: 'Người ta tin rộng rãi rằng tiếp xúc âm nhạc sớm giúp tăng cường tư duy không gian.',
      },
      {
        label: 'Cách 2a: Đưa S2 lên đầu (CÙNG THÌ -> to V0 / to be V-ing)',
        structure: 'S2 + is/was + said / believed / expected + TO V0  (hoặc TO BE V-ing)',
        exampleEn: 'The new battery is expected to last twice as long. / They are reported to be negotiating a merger.',
        exampleVi: 'Viên pin mới được kỳ vọng bền gấp đôi. / Họ được đưa tin là đang đàm phán sáp nhập.',
      },
      {
        label: 'Cách 2b: Đưa S2 lên đầu (XẢY RA TRƯỚC -> to have V3 / to have been V3)',
        structure: 'S2 + is/was + believed / known / alleged + TO HAVE + V3 (chủ động) / TO HAVE BEEN + V3 (bị động)',
        exampleEn: 'The ancient manuscript is thought to have been written in the 5th century.',
        exampleVi: 'Bản thảo cổ được cho là đã được viết vào thế kỷ thứ 5.',
      },
      {
        label: 'Bị động với V-ing (being V3) & Động từ 2 tân ngữ',
        structure: 'avoid / hate / remember + BEING + V3  |  Sb + be given / offered / awarded + sth',
        exampleEn: 'Nobody likes being interrupted during a presentation. / She was awarded a full scholarship.',
        exampleVi: 'Không ai thích bị ngắt lời khi đang thuyết trình. / Cô ấy đã được trao học bổng toàn phần.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt chính xác chủ động vs bị động trong "to have V3" (đã làm) và "to have been V3" (đã bị/được làm).',
        exampleEn: 'He is believed to have invented the device (tự phát minh) vs The device is believed to have been invented in 1920 (được phát minh).',
        exampleVi: 'Ông ấy được tin là đã phát minh thiết bị vs Thiết bị được tin là đã được phát minh năm 1920.',
      },
      {
        rule: 'Cấu trúc "be supposed to V0" mang 2 nghĩa quan trọng: (1) được cho là (= be said to); (2) có bổn phận / theo lịch phải làm gì.',
        exampleEn: 'The train is supposed to arrive at 7:15, and this film is supposed to be outstanding.',
        exampleVi: 'Chuyến tàu theo lịch sẽ đến lúc 7:15, và bộ phim này nghe nói rất xuất sắc.',
      },
      {
        rule: 'Bị động của câu mệnh lệnh "V0 + O" viết thành "Let + O + be + V3" hoặc "O + should/must + be + V3".',
        exampleEn: 'Submit the form by Friday. -> The form must be submitted by Friday.',
        exampleVi: 'Hãy nộp biểu mẫu trước thứ Sáu. -> Biểu mẫu phải được nộp trước thứ Sáu.',
      },
    ],
    signalWords: ['It is believed that...', 'S + is said to V0', 'S + is thought to have V3', 'to have been V3', 'like/avoid + being V3'],
    referenceTable: {
      title: 'Bảng Quy Đổi 4 Mốc Thời Gian Trong Bị Động Khách Quan',
      headers: ['Câu chủ động gốc', 'Bị động đưa S2 lên đầu (C1–C2)'],
      rows: [
        ['People say he works at NASA.', 'He is said TO WORK at NASA.'],
        ['People say he is working on AI.', 'He is said TO BE WORKING on AI.'],
        ['People say he worked at NASA in 2015.', 'He is said TO HAVE WORKED at NASA in 2015.'],
        ['People think the bridge was built in 1890.', 'The bridge is thought TO HAVE BEEN BUILT in 1890.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'The thief is believed to escape through the window last night.',
        right: 'The thief is believed to have escaped through the window last night.',
        reason: 'Hành động trốn thoát xảy ra TRƯỚC ("last night") thời điểm người ta tin hiện nay ("is believed") -> bắt buộc dùng "to have escaped".',
      },
      {
        wrong: 'It is said him to be a genius.',
        right: 'It is said that he is a genius. (hoặc: He is said to be a genius.)',
        reason: 'Không trộn lẫn Cách 1 ("It is said that...") với Cách 2 ("He is said to...").',
      },
      {
        wrong: 'She hates to interrupting during deep work.',
        right: 'She hates being interrupted during deep work.',
        reason: 'Bị động của V-ing là "being + V3" (being interrupted).',
      },
    ],
    quickDrills: [
      {
        prompt: 'The sunken vessel is believed ___ more than three hundred years ago.',
        options: ['to sink', 'to have sunk', 'to be sinking', 'sinking'],
        answerIndex: 1,
        explanationVi: 'Tàu chìm xảy ra trước thời điểm hiện tại ("300 years ago") ở nghĩa chủ động -> to have sunk.',
      },
      {
        prompt: 'The ancient temple is thought ___ by local artisans during the 11th century.',
        options: ['to build', 'to have built', 'to have been built', 'building'],
        answerIndex: 2,
        explanationVi: 'Ngôi đền "được xây dựng" (bị động) ở quá khứ trước hiện tại -> to have been built.',
      },
      {
        prompt: 'Most users strongly dislike ___ with pop-up ads while reading articles.',
        options: ['interrupting', 'being interrupted', 'to interrupt', 'interrupted'],
        answerIndex: 1,
        explanationVi: 'Sau "dislike" dùng V-ing; mang nghĩa bị động ("bị làm phiền") -> being interrupted.',
      },
      {
        prompt: 'The two tech giants are currently rumored ___ a joint robotics lab.',
        options: ['to be launching', 'to have launched yesterday', 'launching', 'be launched'],
        answerIndex: 0,
        explanationVi: '"currently" chỉ hành động đang diễn ra cùng hiện tại -> to be launching.',
      },
    ],
  },
  {
    id: 'gr-advanced-relative-clauses',
    category: 'clauses_syntax',
    level: 'C1-C2',
    order: 43,
    title: 'Mệnh Đề Quan Hệ Nâng Cao: Prep + Which/Whom · Quantifier + Of Which · Sentential Relative',
    subtitle: 'Các cấu trúc mệnh đề quan hệ C1–C2 giúp bứt phá điểm Grammar Range & Accuracy 8.0+ trong IELTS Writing',
    textbookRef: 'Advanced Grammar in Use (Cambridge) · Units 53–55',
    studyMethod: [
      'Khi đưa giới từ lên TRƯỚC đại từ quan hệ (trang trọng), CHỈ ĐƯỢC DÙNG "whom" (chỉ người) và "which" (chỉ vật) — TUYỆT ĐỐI CẤM "prep + that" hoặc "prep + who"!',
      'Để ghép 2 câu thống kê/liệt kê mượt mà, dùng công thức "Quantifier + of which/whom/whose" (most of which, none of whom, half of which) sau dấu phẩy.',
      'Dùng Mệnh đề quan hệ nối cả câu (", which + V số ít") để bình luận/đánh giá toàn bộ ý của mệnh đề đứng trước.',
    ],
    coreFormulas: [
      {
        label: '1. Giới từ + WHICH / WHOM (văn phong trang trọng, thay where/when)',
        structure: '... + in / on / at / by / for / with + WHICH (vật) / WHOM (người)',
        exampleEn: 'This is the framework on which our entire analytics platform relies. (= which ... relies on)',
        exampleVi: 'Đây là nền tảng mà toàn bộ hệ thống phân tích của chúng tôi dựa vào.',
        note: 'in/at/on which = where/when; for which = why; by which = bằng cách mà.',
      },
      {
        label: '2. Lượng từ + OF WHICH / OF WHOM / OF WHOSE',
        structure: 'Clause, + all / most / many / some / none / two / half / the majority + of which / of whom + V',
        exampleEn: 'We interviewed twenty candidates, most of whom had strong systems backgrounds.',
        exampleVi: 'Chúng tôi phỏng vấn hai mươi ứng viên, phần lớn trong số họ có nền tảng hệ thống vững.',
        note: 'Đừng viết lỗi Comma Splice: *We interviewed 20 candidates, most of them had... (phải đổi "them" -> "whom" hoặc dùng dấu chấm phẩy!).',
      },
      {
        label: '3. Mệnh đề Quan hệ nối CẢ CÂU (Sentential Relative: ", which ...")',
        structure: 'Main Clause, + WHICH + V(luôn chia SỐ ÍT)',
        exampleEn: 'The startup cut its latency by 70%, which significantly boosted customer retention.',
        exampleVi: 'Công ty giảm 70% độ trễ, điều này đã tăng đáng kể tỉ lệ giữ chân khách hàng.',
      },
      {
        label: '4. Danh từ + OF WHICH (thay thế cho WHOSE với đồ vật trang trọng)',
        structure: '... + the + Noun + of which  <=>  whose + Noun',
        exampleEn: 'They released an open-source model, the weights of which are freely downloadable.',
        exampleVi: 'Họ phát hành một mô hình mã nguồn mở mà trọng số của nó có thể tải tự do.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "that" vs "which" sau dấu phẩy: mệnh đề không xác định (có dấu phẩy) KHÔNG BAO GIỜ dùng "that".',
        exampleEn: 'Python, which was created in 1991, dominates modern AI research.',
        exampleVi: 'Python, ngôn ngữ ra đời năm 1991, đang thống trị nghiên cứu AI hiện đại.',
      },
      {
        rule: 'Cụm "in which case" (= trong trường hợp đó) và "by which time" (= tính đến lúc đó) cực kỳ sắc bén trong văn viết C1–C2.',
        exampleEn: 'The primary node may time out, in which case traffic reroutes automatically.',
        exampleVi: 'Nút chính có thể quá thời gian chờ, trong trường hợp đó lưu lượng tự động chuyển hướng.',
      },
      {
        rule: 'KHÔNG tách các cụm động từ gắn chặt (look after, put up with, run out of) khi đưa giới từ lên trước: viết "the kids whom she looks after", không viết *after whom she looks.',
        exampleEn: 'That is the challenge that every startup has to put up with.',
        exampleVi: 'Đó là thử thách mà mọi công ty khởi nghiệp phải chấp nhận.',
      },
    ],
    signalWords: ['in/on/by which', 'to/with whom', 'most of whom', 'none of which', ', which + V(ít)', 'in which case'],
    referenceTable: {
      title: 'Bảng So Sánh Câu Nối Sai (Comma Splice) vs Mệnh Đề Quan Hệ C1–C2',
      headers: ['Câu mắc lỗi phổ biến', 'Câu chuẩn C1–C2'],
      rows: [
        ['I bought three books, two of them are about AI.', 'I bought three books, two of WHICH are about AI.'],
        ['The team has 10 members, all of them work remotely.', 'The team has 10 members, all of WHOM work remotely.'],
        ['The server crashed, that delayed the demo.', 'The server crashed, WHICH delayed the demo.'],
        ['The city in that I grew up has transformed.', 'The city in WHICH I grew up has transformed.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She invited twelve guests, half of them cancelled at the last minute.',
        right: 'She invited twelve guests, half of whom cancelled at the last minute.',
        reason: 'Nối 2 mệnh đề bằng dấu phẩy phải dùng đại từ quan hệ "whom" thay vì đại từ nhân xưng "them".',
      },
      {
        wrong: 'The project on that we collaborated won first prize.',
        right: 'The project on which we collaborated won first prize.',
        reason: 'TUYỆT ĐỐI không đặt "that" ngay sau giới từ ("on that" sai -> dùng "on which").',
      },
      {
        wrong: 'He arrived twenty minutes late, what annoyed the client.',
        right: 'He arrived twenty minutes late, which annoyed the client.',
        reason: 'Đại từ quan hệ thay thế cả mệnh đề trước là ", which", KHÔNG bao giờ dùng ", what".',
      },
    ],
    quickDrills: [
      {
        prompt: 'The journal published fourteen papers this issue, three of ___ focused on climate modeling.',
        options: ['them', 'which', 'whom', 'that'],
        answerIndex: 1,
        explanationVi: 'Nối mệnh đề sau dấu phẩy chỉ vật ("papers") với lượng từ -> "three of which".',
      },
      {
        prompt: 'She submitted the final draft two days early, ___ greatly impressed her supervisor.',
        options: ['that', 'what', 'which', 'who'],
        answerIndex: 2,
        explanationVi: 'Mệnh đề quan hệ nối cả câu phía trước bắt buộc dùng ", which" (chia động từ số ít).',
      },
      {
        prompt: 'The principle ___ this cryptographic protocol is built relies on prime factorization.',
        options: ['on that', 'on which', 'which on', 'in whom'],
        answerIndex: 1,
        explanationVi: 'Động từ "built on" đưa giới từ lên trước đại từ quan hệ chỉ vật -> "on which" (không dùng "on that").',
      },
      {
        prompt: 'The download may fail on slow networks, ___ the app will automatically resume from the last byte.',
        options: ['in that case', 'in which case', 'on which case', 'what case'],
        answerIndex: 1,
        explanationVi: 'Cụm nối quan hệ học thuật chuẩn: ", in which case + Clause" (trong trường hợp đó).',
      },
    ],
  },
  {
    id: 'gr-advanced-inversion-concession',
    category: 'clauses_syntax',
    level: 'C1-C2',
    order: 44,
    title: 'Đảo Ngữ Nâng Cao & Cấu Trúc Nhượng Bộ Đặc Biệt (Only after · So + Adj · Hard as he tried)',
    subtitle: 'Bẫy đảo ngữ vế hai (Only when/after/if) và cấu trúc nhượng bộ đảo tính/trạng từ chuẩn học thuật C1–C2',
    textbookRef: 'Advanced Grammar in Use (Cambridge) · Units 99–100',
    studyMethod: [
      'Ghi nhớ "Quy tắc Vế 2" cực hay bẫy HSG & IELTS: khi "Only after / Only when / Only by / Only if / Not until" đứng đầu câu, TUYỆT ĐỐI KHÔNG đảo ở mệnh đề phụ ngay sau nó — chỉ đảo ở MỆNH ĐỀ CHÍNH phía sau!',
      'Thuộc cấu trúc nhượng bộ đảo cực gọn thay cho Although: "Adj / Adv + AS / THOUGH + S + V" (ví dụ: "Hard as he tried" = Although he tried hard; "Much as I admire him" = Although I admire him much).',
      'Dùng "So + Adj + be + S + that..." hoặc "Such + be + N + that..." để tạo câu nhấn mạnh ấn tượng trong IELTS Writing.',
    ],
    coreFormulas: [
      {
        label: '1. Đảo ngữ Vế Hai: ONLY AFTER / ONLY WHEN / NOT UNTIL',
        structure: 'Only after / Only when / Not until + (Clause/Phrase), + AUX + S + V (đảo ở MỆNH ĐỀ CHÍNH!)',
        exampleEn: 'Not until the tests passed did the engineers celebrate. / Only after reviewing the logs did we find the bug.',
        exampleVi: 'Mãi đến khi kiểm thử vượt qua các kỹ sư mới ăn mừng. / Chỉ sau khi xem log chúng tôi mới tìm thấy lỗi.',
      },
      {
        label: '2. Đảo ngữ Toàn phần với Cụm Phủ Định C1–C2',
        structure: 'Under no circumstances / On no account / In no way / Little + AUX + S + V',
        exampleEn: 'Under no circumstances should private API keys be committed to a public repository.',
        exampleVi: 'Trong bất kỳ hoàn cảnh nào cũng không được đưa khóa API bí mật lên kho mã công khai.',
      },
      {
        label: '3. Đảo ngữ với SO ... THAT và SUCH ... THAT',
        structure: 'So + Adj + be + S + that ...  |  So + Adv + Aux + S + V + that ...  |  Such + be + N + that ...',
        exampleEn: 'So rapid was the adoption of the tool that the servers hit peak capacity within hours.',
        exampleVi: 'Tốc độ đón nhận công cụ nhanh đến mức máy chủ chạm ngưỡng tối đa chỉ sau vài giờ.',
      },
      {
        label: '4. Nhượng bộ Đảo đặc biệt (Adj / Adv / Verb + AS / THOUGH)',
        structure: 'Adj/Adv + as/though + S + V  |  V0 + as + S + may/might  |  Noun(không mạo từ) + as + S + be',
        exampleEn: 'Exhausted though she was, she finished the proof. / Try as he might, he could not unlock the door.',
        exampleVi: 'Dù kiệt sức đến đâu, cô ấy vẫn hoàn thành chứng minh. / Dù cố thế nào, anh ấy vẫn không mở được cửa.',
        note: 'Khi đưa danh từ lên đầu với "as/though", BỎ mạo từ a/an: "Genius as he was, ..." (KHÔNG: *A genius as he was).',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt đảo ngữ với "Were it not for + N" (Điều kiện loại 2) và "Had it not been for + N" (Điều kiện loại 3) = Nếu không nhờ có...',
        exampleEn: 'Had it not been for automated backups, we would have lost three years of data.',
        exampleVi: 'Nếu không nhờ sao lưu tự động, chúng tôi đã mất ba năm dữ liệu.',
      },
      {
        rule: 'Đảo ngữ chỉ nơi chốn (Place Inversion — không cần trợ động từ do/does/did): Cụm giới từ nơi chốn + V + S (khi S là danh từ, không phải đại từ).',
        exampleEn: 'On the top shelf sat a dusty leather notebook. (KHÔNG đảo khi S là đại từ: *On the chair sat he -> On the chair he sat)',
        exampleVi: 'Trên kệ cao nhất đặt một cuốn sổ bọc da phủ bụi.',
      },
      {
        rule: 'Cấu trúc "No matter how + Adj/Adv + S + V" = "However + Adj/Adv + S + V" (Dù... đến mấy đi nữa).',
        exampleEn: 'However complex the theorem seems, a clear visual model unlocks its intuition.',
        exampleVi: 'Dù định lý có vẻ phức tạp đến đâu, một mô hình trực quan rõ ràng vẫn mở khóa trực giác của nó.',
      },
    ],
    signalWords: ['Not until ... did S V', 'Only after ... did S V', 'Under no circumstances', 'So + Adj + was S + that', 'Hard as he tried', 'Had it not been for'],
    referenceTable: {
      title: 'Bảng Kiểm Tra Nhanh Vị Trí Đảo Ngữ (Vế 1 vs Vế 2)',
      headers: ['Cụm mở đầu câu', 'Đảo ở đâu?', 'Ví dụ chuẩn'],
      rows: [
        ['Never / Seldom / Rarely / Little / Under no circumstances', 'Đảo NGAY vế 1', 'Rarely HAVE I seen such a clean proof.'],
        ['Not only ... but also', 'Đảo vế 1 (sau Not only)', 'Not only DID she code it, but she also wrote docs.'],
        ['Only when / Only after / Only if / Not until', 'CHỈ ĐẢO ở vế 2 (mệnh đề chính)', 'Only when the build passed DID we merge the PR.'],
        ['So + Adj / Such + be ... that', 'Đảo vế 1 (trước that)', 'So severe WAS the storm that flights stopped.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Not until did she read the email she realized the mistake.',
        right: 'Not until she read the email did she realize the mistake.',
        reason: 'Với "Not until / Only when / Only after", giữ nguyên trật tự S+V ở mệnh đề phụ đầu và CHỈ ĐẢO ở mệnh đề chính phía sau.',
      },
      {
        wrong: 'A brilliant architect as he was, he missed that constraint.',
        right: 'Brilliant architect as he was, he missed that constraint.',
        reason: 'Trong cấu trúc nhượng bộ "Noun + as/though + S + V", bắt buộc BỎ mạo từ a/an trước danh từ.',
      },
      {
        wrong: 'Under no circumstances you should share your password.',
        right: 'Under no circumstances should you share your password.',
        reason: 'Cụm phủ định "Under no circumstances" ở đầu câu bắt buộc đảo trợ động từ "should" lên trước "you".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Only after the final audit was completed ___ to sign the contract.',
        options: ['the board agreed', 'did the board agree', 'agreed the board', 'had agreed the board'],
        answerIndex: 1,
        explanationVi: '"Only after + Clause" chỉ đảo ngữ ở MỆNH ĐỀ CHÍNH phía sau -> did the board agree.',
      },
      {
        prompt: '___ the initial prototype looked, it proved the core concept in one day.',
        options: ['Although rough', 'Rough as', 'As rough', 'Despite rough'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc nhượng bộ đảo tính từ: "Adj + as/though + S + V" (Rough as the initial prototype looked).',
      },
      {
        prompt: 'So compelling ___ that the committee approved the grant unanimously.',
        options: ['the evidence was', 'was the evidence', 'did the evidence be', 'the evidence is'],
        answerIndex: 1,
        explanationVi: 'Đảo ngữ với "So + Adj + be + S + that" -> So compelling was the evidence that...',
      },
      {
        prompt: 'Under no circumstances ___ unattended inside the cleanroom.',
        options: ['equipment should be left', 'should equipment be left', 'should be left equipment', 'is left equipment'],
        answerIndex: 1,
        explanationVi: 'Cụm phủ định đứng đầu câu kích hoạt đảo ngữ trợ động từ khuyết thiếu -> should equipment be left.',
      },
    ],
  },
  {
    id: 'gr-punctuation-mastery',
    category: 'writing_exam',
    level: 'B1-B2',
    order: 45,
    title: 'Hệ Thống Dấu Câu Chuẩn Tiếng Anh (Comma · Semicolon · Colon · Hyphen) & Sửa Run-on',
    subtitle: 'Tránh 3 lỗi chí mạng trong viết học thuật & SAT/IELTS: Comma Splice, Run-on Sentence và Sentence Fragment',
    textbookRef: 'Oxford Guide to Style & Cambridge Academic Writing',
    studyMethod: [
      'Ghi nhớ định nghĩa 3 lỗi câu chí mạng: Fragment (thiếu S hoặc thiếu V chính), Run-on (2 mệnh đề độc lập dính liền không dấu), Comma Splice (2 mệnh đề độc lập chỉ nối bằng dấu phẩy mà không có FANBOYS).',
      'Thuộc 4 cách sửa Comma Splice hợp lệ: (1) dấu chấm (.); (2) dấu chấm phẩy (;); (3) dấu phẩy + FANBOYS (, and/but/so); (4) biến 1 vế thành mệnh đề phụ (Although/Because...).',
      'Dùng dấu hai chấm (:) sau một mệnh đề hoàn chỉnh để giới thiệu danh sách, giải thích hoặc kết luận trọng tâm.',
    ],
    coreFormulas: [
      {
        label: '1. Dấu phẩy (Comma) với FANBOYS & Mệnh đề phụ mở đầu',
        structure: 'Clause 1, + for/and/nor/but/or/yet/so + Clause 2  |  Because/If/When + Clause 1, + Clause 2',
        exampleEn: 'Although the deadline was tight, the team shipped on time, and clients praised the polish.',
        exampleVi: 'Mặc dù hạn chót gấp, nhóm vẫn giao hàng đúng hạn, và khách hàng khen ngợi độ chỉn chu.',
      },
      {
        label: '2. Dấu chấm phẩy (Semicolon ";") — Cầu nối 2 mệnh đề độc lập có liên hệ gần',
        structure: 'Independent Clause 1; Independent Clause 2  |  Clause 1; however/therefore/moreover, Clause 2',
        exampleEn: 'The algorithm uses more memory; however, it cuts query time by ninety percent.',
        exampleVi: 'Thuật toán dùng nhiều bộ nhớ hơn; tuy nhiên, nó cắt giảm 90% thời gian truy vấn.',
      },
      {
        label: '3. Dấu hai chấm (Colon ":") — Giới thiệu danh sách hoặc giải thích rõ',
        structure: 'Complete Sentence: list / explanation / quote (KHÔNG đặt dấu hai chấm ngay sau động từ/giới từ!)',
        exampleEn: 'The audit revealed one critical issue: the token expiry check was bypassed.',
        exampleVi: 'Cuộc kiểm toán phát hiện một vấn đề nghiêm trọng: bước kiểm tra hết hạn token đã bị bỏ qua.',
        note: 'KHÔNG viết: *We need: a server, a database, and a cache. (bỏ dấu : ngay sau động từ "need").',
      },
      {
        label: '4. Dấu gạch nối (Hyphen "-") trong Tính từ ghép đứng TRƯỚC danh từ',
        structure: 'well-known author (trước N) vs The author is well known (sau be — bỏ gạch nối)',
        exampleEn: 'A state-of-the-art model requires well-structured training data.',
        exampleVi: 'Một mô hình tối tân đòi hỏi dữ liệu huấn luyện có cấu trúc tốt.',
      },
    ],
    usageRules: [
      {
        rule: 'Oxford Comma (dấu phẩy trước "and" trong liệt kê ≥ 3 mục) giúp loại bỏ hiểu nhầm nghĩa tuyệt đối trong văn bản kỹ thuật và học thuật.',
        exampleEn: 'We invited the mentors, Jane, and Carlos. (rõ ràng 3 nhóm người khác nhau)',
        exampleVi: 'Chúng tôi mời các cố vấn, Jane, và Carlos.',
      },
      {
        rule: 'Dấu gạch ngang dài (Em-dash "—") dùng theo cặp để tách cụm giải thích nổi bật giữa câu, mạnh hơn dấu ngoặc đơn.',
        exampleEn: 'Three core metrics—latency, accuracy, and cost—determine production readiness.',
        exampleVi: 'Ba chỉ số cốt lõi — độ trễ, độ chính xác và chi phí — quyết định độ sẵn sàng vận hành.',
      },
      {
        rule: 'Phân biệt "it\'s" (= it is / it has — CÓ dấu nháy) với tính từ sở hữu "its" (của nó — KHÔNG dấu nháy!).',
        exampleEn: 'It\'s impressive how the drone adjusts its altitude automatically.',
        exampleVi: 'Thật ấn tượng khi chiếc flycam tự động điều chỉnh độ cao của nó.',
      },
    ],
    signalWords: ['Comma + FANBOYS', '; however,', 'Complete Clause: explanation', 'it\'s vs its', 'well-known N vs is well known'],
    referenceTable: {
      title: 'Bảng Sửa 3 Lỗi Câu Nặng Nhất Trong Writing (Fragment · Run-on · Comma Splice)',
      headers: ['Loại lỗi', 'Ví dụ SAI', 'Cách sửa ĐÚNG'],
      rows: [
        ['Sentence Fragment', 'Because the network dropped during upload.', 'The build failed because the network dropped during upload.'],
        ['Run-on Sentence', 'She finished the proof he checked the numbers.', 'She finished the proof, and he checked the numbers.'],
        ['Comma Splice', 'Traffic doubled, therefore, we scaled out.', 'Traffic doubled; therefore, we scaled out.'],
        ['Colon sai vị trí', 'The kit includes: cables, sensors, and manuals.', 'The kit includes three items: cables, sensors, and manuals.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'The battery lasts all day, however, charging takes two hours.',
        right: 'The battery lasts all day; however, charging takes two hours.',
        reason: 'Lỗi Comma Splice: trước trạng từ nối "however" cần dấu chấm phẩy (;) hoặc dấu chấm (.).',
      },
      {
        wrong: 'Every language has it\'s own unique rhythm.',
        right: 'Every language has its own unique rhythm.',
        reason: 'Tính từ sở hữu "its" KHÔNG có dấu nháy đơn ("it\'s" chỉ là viết tắt của it is / it has).',
      },
      {
        wrong: 'Although the weather was freezing.',
        right: 'Although the weather was freezing, the marathon continued.',
        reason: 'Lỗi Sentence Fragment: mệnh đề phụ bắt đầu bằng "Although" không thể đứng một mình làm câu hoàn chỉnh.',
      },
    ],
    quickDrills: [
      {
        prompt: 'Câu nào ĐÚNG chuẩn dấu câu tiếng Anh?',
        options: [
          'The server overloaded, therefore, requests timed out.',
          'The server overloaded; therefore, requests timed out.',
          'The server overloaded therefore requests timed out.',
          'The server overloaded: therefore, requests timed out.',
        ],
        answerIndex: 1,
        explanationVi: 'Nối 2 mệnh đề độc lập bằng trạng từ liên kết "therefore" dùng mẫu: Clause 1; therefore, Clause 2.',
      },
      {
        prompt: 'Chọn câu sử dụng dấu hai chấm (:) ĐÚNG ngữ pháp:',
        options: [
          'Our goals include: speed, safety, and clarity.',
          'We focus on three pillars: speed, safety, and clarity.',
          'Because we prioritize: speed, safety, and clarity.',
          'She went to: London, Paris, and Berlin.',
        ],
        answerIndex: 1,
        explanationVi: 'Trước dấu hai chấm (:) phải là một mệnh đề hoàn chỉnh ("We focus on three pillars"), không đặt ngay sau động từ/giới từ.',
      },
      {
        prompt: 'The company announced ___ quarterly earnings, and ___ clear that cloud revenue led growth.',
        options: ['it\'s / its', 'its / it\'s', 'its\' / it\'s', 'it\'s / it\'s'],
        answerIndex: 1,
        explanationVi: '"its quarterly earnings" (sở hữu của nó — không nháy); "it\'s clear" (= it is clear — có nháy).',
      },
      {
        prompt: 'Chọn câu KHÔNG mắc lỗi Sentence Fragment:',
        options: [
          'Whereas the older model consumed twice as much power.',
          'Having checked every single dependency before release.',
          'Because the unit tests failed, we postponed the deployment.',
          'Which made the entire user interface noticeably smoother.',
        ],
        answerIndex: 2,
        explanationVi: 'Chỉ câu C có đủ mệnh đề phụ + mệnh đề chính hoàn chỉnh ("we postponed the deployment"); 3 câu kia đều thiếu mệnh đề chính.',
      },
    ],
  },
  {
    id: 'gr-parallelism-dangling',
    category: 'writing_exam',
    level: 'C1-C2',
    order: 46,
    title: 'Cấu Trúc Song Song (Parallelism) & Tránh Lỗi Phân Từ Treo (Dangling Modifiers)',
    subtitle: 'Tiêu chuẩn vàng của văn phong học thuật SAT, GMAT và IELTS Writing 8.0: đồng nhất dạng từ và khớp chủ ngữ phân từ',
    textbookRef: 'Cambridge Academic English & SAT Writing Standards',
    studyMethod: [
      'Quy tắc Cấu trúc Song song: mọi thành phần nối bằng "and / or / but / than / both...and / not only...but also / either...or" PHẢI cùng một dạng ngữ pháp (cùng V-ing, cùng to-V, cùng Adj, hoặc cùng cụm danh từ).',
      'Quy tắc Kiểm tra Phân từ Treo (Dangling Modifier): khi câu mở đầu bằng cụm "V-ing / V3 / Having V3 / To V..., [Chủ ngữ]", hãy hỏi NGAY: [Chủ ngữ] đứng ngay sau dấu phẩy có thực sự là người thực hiện hành động đó không?',
      'Nếu không khớp chủ ngữ (ví dụ: *"Walking to work, the rain started"* — mưa không biết đi bộ!), phải sửa ngay chủ ngữ sau dấu phẩy thành "I" ("Walking to work, I got caught in the rain").',
    ],
    coreFormulas: [
      {
        label: '1. Song song trong Liệt kê (A, B, and C cùng từ loại)',
        structure: 'V-ing, V-ing, and V-ing  |  Adj, Adj, and Adj  |  to V1, (to) V2, and (to) V3',
        exampleEn: 'The course teaches students to analyze data, build models, and communicate findings clearly.',
        exampleVi: 'Khóa học dạy học viên phân tích dữ liệu, xây dựng mô hình và trình bày kết quả rõ ràng.',
      },
      {
        label: '2. Song song với Cặp Liên từ Tương quan (Correlative Conjunctions)',
        structure: 'both X and Y  |  either X or Y  |  neither X nor Y  |  not only X but also Y (X và Y đối xứng 100%)',
        exampleEn: 'The redesign improved not only page load speed but also mobile accessibility.',
        exampleVi: 'Bản thiết kế lại không chỉ cải thiện tốc độ tải trang mà còn nâng cao khả năng tiếp cận di động.',
      },
      {
        label: '3. Khớp Chủ ngữ với Mệnh đề Phân từ (Chống Dangling Modifier)',
        structure: 'V-ing / V3 / Having V3 ..., + [ĐÚNG CHỦ NGỮ thực hiện / chịu hành động đó] + V',
        exampleEn: 'Having analyzed the telemetry logs, the engineers pinpointed the memory leak.',
        exampleVi: 'Sau khi phân tích nhật ký đo lường, các kỹ sư đã xác định chính xác điểm rò rỉ bộ nhớ.',
      },
      {
        label: '4. Song song trong So sánh (So sánh đúng đối tượng tương đương)',
        structure: 'The speed of Model A is higher than THAT of Model B (dùng THAT/THOSE tránh so sánh khập khiễng)',
        exampleEn: 'The climate of Da Lat is cooler than that of Ho Chi Minh City. (KHÔNG: *cooler than Ho Chi Minh City)',
        exampleVi: 'Khí hậu Đà Lạt mát mẻ hơn khí hậu Thành phố Hồ Chí Minh.',
      },
    ],
    usageRules: [
      {
        rule: 'Khi so sánh hai thuộc tính của hai vật, bắt buộc dùng "that of" (số ít) hoặc "those of" (số nhiều) để không so sánh "tốc độ" với "chiếc xe".',
        exampleEn: 'The salaries of senior engineers here exceed those of managers in smaller firms.',
        exampleVi: 'Mức lương của kỹ sư cấp cao ở đây vượt quá mức lương của quản lý ở các công ty nhỏ hơn.',
      },
      {
        rule: 'Với "not only ... but also", đặt động từ chung TRƯỚC "not only" nếu cả 2 vế cùng chung động từ ("She writes not only clean code but also clear docs").',
        exampleEn: 'Good mentors focus not only on technical accuracy but also on clear reasoning.',
        exampleVi: 'Cố vấn giỏi không chỉ chú trọng độ chính xác kỹ thuật mà còn cả lập luận rõ ràng.',
      },
      {
        rule: 'Cụm mở đầu "To + V0, ..." cũng phải khớp chủ ngữ: *"To pass the exam, daily practice is needed"* (lệch chủ ngữ) -> *"To pass the exam, candidates must practice daily."*',
        exampleEn: 'To maximize battery lifespan, users should avoid leaving laptops plugged in at 100% indefinitely.',
        exampleVi: 'Để tối đa hóa tuổi thọ pin, người dùng nên tránh cắm sạc 100% liên tục.',
      },
    ],
    signalWords: ['not only X but also Y', 'both X and Y', 'than that of / those of', 'V-ing..., [Matching Subject]', 'Dangling Modifier'],
    referenceTable: {
      title: 'Bảng Nhận Diện & Sửa Lỗi Song Song và Phân Từ Treo',
      headers: ['Lỗi sai', 'Câu SAI', 'Câu ĐÚNG chuẩn học thuật'],
      rows: [
        ['Lệch dạng liệt kê', 'She enjoys hiking, swimming, and to read.', 'She enjoys hiking, swimming, and reading.'],
        ['Lệch cặp not only', 'He not only fixed the bug but also the UI.', 'He fixed not only the bug but also the UI.'],
        ['Phân từ treo', 'Driving down the highway, a deer appeared.', 'Driving down the highway, we saw a deer appear.'],
        ['So sánh khập khiễng', 'My phone\'s camera is sharper than Tom.', 'My phone\'s camera is sharper than Tom\'s (camera).'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Running late for the train, my briefcase fell open.',
        right: 'Running late for the train, I dropped my briefcase and it fell open.',
        reason: 'Lỗi Dangling Modifier: chiếc cặp ("my briefcase") không thể tự "chạy trễ tàu"!',
      },
      {
        wrong: 'The app is fast, reliable, and has an intuitive design.',
        right: 'The app is fast, reliable, and intuitive.',
        reason: 'Liệt kê 3 tính chất cần đồng nhất cả 3 là tính từ (fast, reliable, intuitive).',
      },
      {
        wrong: 'The population of Tokyo is larger than London.',
        right: 'The population of Tokyo is larger than that of London.',
        reason: 'Phải so sánh "dân số Tokyo" với "dân số London" (that of London), không so dân số với thành phố.',
      },
    ],
    quickDrills: [
      {
        prompt: 'Walking through the botanical garden, ___.',
        options: [
          'the fragrant orchids immediately caught our attention',
          'we immediately noticed the fragrant orchids',
          'there were dozens of fragrant orchids blooming',
          'the camera captured the fragrant orchids',
        ],
        answerIndex: 1,
        explanationVi: 'Chủ ngữ đứng ngay sau dấu phẩy phải là người thực hiện hành động "Walking" -> "we immediately noticed...".',
      },
      {
        prompt: 'The internship helped her sharpen her coding skills, collaborate across time zones, and ___.',
        options: ['presenting confidently', 'present confidently', 'confident presentations', 'to presenting confidently'],
        answerIndex: 1,
        explanationVi: 'Song song 3 động từ nguyên mẫu sau "helped her": sharpen, collaborate, and present.',
      },
      {
        prompt: 'The fuel efficiency of modern hybrid cars is significantly higher than ___ of older sedans.',
        options: ['those', 'that', 'it', 'which'],
        answerIndex: 1,
        explanationVi: 'Thay thế cho danh từ số ít "the fuel efficiency" trong so sánh song song -> "that of".',
      },
      {
        prompt: 'Effective technical writing requires not only precision ___ conciseness.',
        options: ['and also', 'but also', 'or also', 'as well'],
        answerIndex: 1,
        explanationVi: 'Cặp liên từ song song chuẩn: not only [Noun] but also [Noun].',
      },
    ],
  },
  {
    id: 'gr-confusable-words',
    category: 'pronunciation_vocab',
    level: 'B1-B2',
    order: 47,
    title: 'Bộ Từ Dễ Gây Nhầm Lẫn Kinh Điển (Say/Tell · Borrow/Lend · Rise/Raise · Affect/Effect)',
    subtitle: 'Phân biệt triệt để 10 cặp từ người học Việt Nam hay dùng lẫn lộn nhất trong nói, viết và bài thi',
    textbookRef: 'Oxford Learner\'s Pocket Word Skills · Confusable Words',
    studyMethod: [
      'Với cặp Nội động từ vs Ngoại động từ (rise/raise, lie/lay, sit/set): tự hỏi "có TÂN NGỮ theo sau không?" — "Prices RISE" (tự tăng, không O) vs "They RAISE prices" (làm tăng cái gì, có O).',
      'Với cặp 2 chiều trao đổi (borrow/lend, remember/remind, rob/steal): nhớ rõ hướng chuyển — "borrow FROM" (mượn từ ai) vs "lend TO" (cho ai mượn); "steal + VẬT" vs "rob + NGƯỜI/NGÂN HÀNG".',
      'Với cặp từ loại (affect/effect, advise/advice, practice/practise): "affect" là ĐỘNG từ (tác động), "effect" là DANH từ (hiệu ứng/tác động).',
    ],
    coreFormulas: [
      {
        label: '1. SAY / TELL / SPEAK / TALK',
        structure: 'say (sth) TO sb  |  tell sb (sth)  |  speak + Ngôn ngữ / to sb  |  talk TO/WITH sb ABOUT sth',
        exampleEn: 'She told me the schedule, and he said to us that he speaks three languages.',
        exampleVi: 'Cô ấy nói cho tôi lịch trình, và anh ấy nói với chúng tôi rằng anh nói được ba thứ tiếng.',
        note: 'Collocations cố định với TELL: tell the truth, tell a lie, tell a story, tell the difference, tell the time.',
      },
      {
        label: '2. BORROW vs LEND & RISE vs RAISE',
        structure: 'borrow sth FROM sb (đi mượn)  |  lend sb sth / lend sth TO sb (cho mượn)  |  rise (tự tăng) vs raise + O (nâng lên)',
        exampleEn: 'Could you lend me your charger? (= May I borrow your charger from you?) / Costs rose after suppliers raised rates.',
        exampleVi: 'Bạn cho tôi mượn sạc được không? / Chi phí tăng lên sau khi nhà cung cấp nâng giá.',
      },
      {
        label: '3. AFFECT (V) vs EFFECT (N) & REMEMBER vs REMIND',
        structure: 'affect + O (động từ)  |  have an effect ON + O (danh từ)  |  remember (tự nhớ) vs remind sb TO V / OF sth (nhắc ai)',
        exampleEn: 'Sleep affects memory (= has an effect on memory). / Remind me to back up the files so I remember to do it.',
        exampleVi: 'Giấc ngủ ảnh hưởng đến trí nhớ. / Hãy nhắc tôi sao lưu tệp để tôi nhớ làm.',
      },
      {
        label: '4. ROB vs STEAL & WIN vs BEAT & JOB vs WORK',
        structure: 'steal + Vật (tiền/xe)  |  rob + Nơi/Người (of sth)  |  win + Giải/Trận  |  beat + Đối thủ  |  a job (đếm được) vs work (KĐĐ)',
        exampleEn: 'Our team beat the defending champions to win the trophy. / She found a rewarding job with flexible work.',
        exampleVi: 'Đội chúng tôi đánh bại đương kim vô địch để giành cúp. / Cô ấy tìm được công việc xứng đáng với khối lượng linh hoạt.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "economic" (thuộc kinh tế) vs "economical" (tiết kiệm); "historic" (mang tầm lịch sử) vs "historical" (thuộc về môn/thời kỳ lịch sử).',
        exampleEn: 'The moon landing was a historic moment documented in historical archives.',
        exampleVi: 'Cuộc đổ bộ lên mặt trăng là khoảnh khắc mang tầm lịch sử được lưu trong hồ sơ lịch sử.',
      },
      {
        rule: 'Phân biệt "sensible" (hợp lý, khôn ngoan) vs "sensitive" (nhạy cảm, dễ tổn thương).',
        exampleEn: 'It is sensible to encrypt sensitive customer data.',
        exampleVi: 'Mã hóa dữ liệu khách hàng nhạy cảm là việc làm hợp lý.',
      },
      {
        rule: 'Phân biệt "bring" (mang TỚI chỗ người nói) vs "take" (mang ĐI KHỎI chỗ người nói).',
        exampleEn: 'Please bring your ID when you come here, and take this receipt with you when you leave.',
        exampleVi: 'Hãy mang theo CCCD khi bạn tới đây, và cầm biên lai này theo khi rời đi.',
      },
    ],
    signalWords: ['tell sb vs say to sb', 'borrow from vs lend to', 'rise vs raise + O', 'affect (V) vs effect (N)', 'win prize vs beat opponent', 'sensible vs sensitive'],
    referenceTable: {
      title: 'Bảng Đối Chiếu 8 Cặp Từ Hay Nhầm Nhất Trong Bài Thi',
      headers: ['Từ A', 'Cách dùng Từ A', 'Từ B', 'Cách dùng Từ B'],
      rows: [
        ['say', 'say sth (to sb) — nhấn mạnh lời nói', 'tell', 'tell sb sth — luôn có người nghe'],
        ['borrow', 'đi mượn (borrow sth from sb)', 'lend', 'cho mượn (lend sb sth / lend sth to sb)'],
        ['rise (rose-risen)', 'tự tăng/mọc (KHÔNG tân ngữ)', 'raise (-ed)', 'nâng lên/nuôi/gây quỹ (CÓ tân ngữ)'],
        ['affect (V)', 'tác động lên (affect health)', 'effect (N)', 'tác động/hiệu quả (effect on health)'],
        ['remember', 'tự mình nhớ (remember to do)', 'remind', 'nhắc nhở ai / gợi nhớ (remind sb of/to)'],
        ['win', 'thắng giải/trận/cuộc thi', 'beat', 'đánh bại ĐỐI THỦ / kỷ lục'],
        ['steal', 'lấy trộm VẬT (steal a wallet)', 'rob', 'cướp NGƯỜI/ĐỊA ĐIỂM (rob a bank)'],
        ['sensible', 'hợp lý, sáng suốt', 'sensitive', 'nhạy cảm, dễ bị ảnh hưởng'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Can you borrow me your textbook for two days?',
        right: 'Can you lend me your textbook for two days? (hoặc: Can I borrow your textbook?)',
        reason: 'Người cho mượn là "lend", người đi mượn là "borrow" — KHÔNG bao giờ nói *borrow me.',
      },
      {
        wrong: 'Poor sleep has a negative affect on focus and will effect your grades.',
        right: 'Poor sleep has a negative effect on focus and will affect your grades.',
        reason: 'Sau tính từ "negative" cần DANH TỪ "effect"; sau "will" cần ĐỘNG TỪ "affect".',
      },
      {
        wrong: 'Our school won the rival team 3-1 yesterday.',
        right: 'Our school beat the rival team 3-1 yesterday. (hoặc: won the match)',
        reason: 'Với đối thủ ("the rival team"), phải dùng "beat"; "win" chỉ đi với giải thưởng hoặc trận đấu.',
      },
    ],
    quickDrills: [
      {
        prompt: 'The charity organized a marathon to ___ funds for rural libraries.',
        options: ['rise', 'raise', 'arise', 'rose'],
        answerIndex: 1,
        explanationVi: 'Có tân ngữ "funds" (gây quỹ) -> dùng ngoại động từ "raise" (raise funds).',
      },
      {
        prompt: 'This photo always ___ me of our summer hackathon in Da Nang.',
        options: ['remembers', 'reminds', 'recalls', 'memorizes'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc "remind sb OF sth" = gợi cho ai nhớ về điều gì.',
      },
      {
        prompt: 'Prolonged stress can severely ___ immune function and have a lasting ___ on mood.',
        options: ['effect / affect', 'affect / effect', 'affect / affect', 'effect / effect'],
        answerIndex: 1,
        explanationVi: 'Sau "can" cần động từ "affect"; sau "a lasting" cần danh từ "effect".',
      },
      {
        prompt: 'Choosing a well-tested open standard is a ___ engineering decision when handling ___ medical records.',
        options: ['sensitive / sensible', 'sensible / sensitive', 'sensible / sensible', 'sensitive / sensitive'],
        answerIndex: 1,
        explanationVi: '"sensible decision" (quyết định hợp lý/khôn ngoan); "sensitive medical records" (hồ sơ y tế nhạy cảm).',
      },
    ],
  },
  {
    id: 'gr-ielts-task1-trends',
    category: 'writing_exam',
    level: 'B1-B2',
    order: 48,
    title: 'Ngữ Pháp Viết IELTS Writing Task 1: Mô Tả Xu Hướng, Số Liệu & Biểu Đồ',
    subtitle: '5 cấu trúc biến đổi mô tả tăng/giảm, phân biệt giới từ số liệu (by / to / of / at) và ngôn ngữ so sánh biểu đồ',
    textbookRef: 'Cambridge IELTS Academic Writing Task 1 · Grammar Framework',
    studyMethod: [
      'Luôn viết câu Overview (Tổng quan 2 xu hướng lớn nhất) KHÔNG chứa số liệu chi tiết, mở đầu bằng "Overall, it is clear that...".',
      'Thuộc 4 cấu trúc biến đổi câu mô tả xu hướng để không lặp cấu trúc: (1) S + V + Adv; (2) There was a + Adj + N + in S; (3) S + witnessed/experienced a + Adj + N; (4) Thời gian + saw a + Adj + N.',
      'Phân biệt sống còn 4 giới từ số liệu: "rise TO 80%" (đạt mốc cuối 80%), "rise BY 20%" (tăng thêm lượng chênh lệch 20%), "a rise OF 20%" (danh từ đi với OF), "remain stable AT 40%" (giữ ở mức 40%).',
    ],
    coreFormulas: [
      {
        label: '1. Cặp cấu trúc V + Adv <=> There was + a + Adj + N',
        structure: 'Sales rose sharply from 20% to 60%.  <=>  There was a sharp rise of 40% in sales.',
        exampleEn: 'Solar generation increased dramatically between 2015 and 2025, reaching a peak of 42%.',
        exampleVi: 'Sản lượng điện mặt trời tăng mạnh từ 2015 đến 2025, đạt đỉnh 42%.',
      },
      {
        label: '2. Cấu trúc nâng band: S + witnessed / experienced / saw + a + Adj + N',
        structure: 'Đối tượng / Năm + witnessed / saw / underwent + a steady decline / dramatic surge + in...',
        exampleEn: 'The period from 2018 to 2023 saw a twofold increase in electric vehicle registrations.',
        exampleVi: 'Giai đoạn 2018–2023 chứng kiến mức tăng gấp đôi về đăng ký xe điện.',
      },
      {
        label: '3. Quy tắc 4 Giới từ Số liệu (TO · BY · OF · AT)',
        structure: 'V + TO [mốc mới]  |  V + BY [độ chênh lệch]  |  Noun + OF [độ chênh lệch]  |  stand/peak/remain AT [mốc]',
        exampleEn: 'Exports grew from $10M to $15M (rose by $5M / saw a rise of $5M) before leveling off at $15M.',
        exampleVi: 'Xuất khẩu tăng từ 10 triệu lên 15 triệu USD (tăng thêm 5 triệu) trước khi chững lại ở mức 15 triệu.',
      },
      {
        label: '4. Cấu trúc So sánh & Tỉ lệ phần trăm (Account for / Respectively / Twice as high)',
        structure: 'X accounted for 35%  |  ... at 40% and 25%, respectively  |  X was twice as high as Y',
        exampleEn: 'Housing and food accounted for 42% and 24% of household spending, respectively.',
        exampleVi: 'Nhà ở và thực phẩm lần lượt chiếm 42% và 24% chi tiêu hộ gia đình.',
      },
    ],
    usageRules: [
      {
        rule: 'Chọn đúng thì cho Task 1: dữ liệu quá khứ (2000–2020) -> Quá khứ đơn; biểu đồ không có năm -> Hiện tại đơn; dự báo tương lai (2035) -> "is projected / predicted / expected to V0".',
        exampleEn: 'Renewable energy is projected to overtake coal by 2035.',
        exampleVi: 'Năng lượng tái tạo được dự báo sẽ vượt than đá vào năm 2035.',
      },
      {
        rule: 'Đưa cụm phân từ nối cuối câu (", reaching / peaking at / followed by") để tạo câu phức gọn ghẽ thay vì câu đơn rời rạc.',
        exampleEn: 'Coal use fell steadily over the decade, hitting a low of 12% in 2024.',
        exampleVi: 'Mức dùng than giảm đều trong thập kỷ, chạm đáy 12% vào năm 2024.',
      },
      {
        rule: 'Với bản đồ (Maps) & quy trình (Process): dùng Bị động hiện tại (Process: "The beans are roasted and ground") và Quá khứ/Hiện tại hoàn thành bị động (Maps: "A new bridge has been constructed").',
        exampleEn: 'Once the glass bottles are sorted by color, they are crushed into fine pieces.',
        exampleVi: 'Sau khi chai thủy tinh được phân loại theo màu, chúng được nghiền thành mảnh nhỏ.',
      },
    ],
    signalWords: ['rose TO vs rose BY', 'a rise OF', 'peaked AT', 'witnessed a surge in', 'accounted for', 'respectively', 'is projected to'],
    referenceTable: {
      title: 'Bảng Từ Vựng & Giới Từ Số Liệu Chuẩn IELTS Task 1',
      headers: ['Xu hướng', 'Động từ (Verb)', 'Danh từ (Noun)', 'Giới từ đi kèm'],
      rows: [
        ['Tăng mạnh', 'surge, soar, rocket, jump', 'a surge, a sharp rise, a jump', 'from X to Y / by Z (V) / of Z (N)'],
        ['Giảm mạnh', 'plummet, plunge, drop sharply', 'a sharp drop, a steep decline', 'from X to Y / by Z (V) / of Z (N)'],
        ['Ổn định / Chững', 'remain stable, level off, plateau', 'a period of stability', 'at [mốc số liệu]'],
        ['Dao động', 'fluctuate', 'a fluctuation', 'between X and Y / around X'],
        ['Đạt đỉnh / Chạm đáy', 'peak, reach a peak / hit a low', 'a peak / a trough', 'peak AT / reach a peak OF'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'The figure increased from 20% to 50%, which was an increase by 30%.',
        right: 'The figure increased from 20% to 50%, which was an increase of 30%.',
        reason: 'Động từ đi với BY ("increased by 30%"), còn DANH TỪ đi với OF ("an increase of 30%").',
      },
      {
        wrong: 'Sales peaked to 1,200 units in December.',
        right: 'Sales peaked at 1,200 units in December. (hoặc: reached a peak of 1,200 units)',
        reason: 'Động từ "peak" luôn đi với giới từ AT ("peak at"), còn danh từ "a peak" đi với OF.',
      },
      {
        wrong: 'It is predicted that car sales will increased in 2035.',
        right: 'Car sales are projected to increase by 2035.',
        reason: 'Sau "will" hoặc "to" dùng nguyên mẫu V0 (increase); ưu tiên mẫu "S + be projected to V0".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Between 2015 and 2020, online retail revenue grew from $20M to $35M, representing a rise ___ $15M.',
        options: ['by', 'to', 'of', 'at'],
        answerIndex: 2,
        explanationVi: '"a rise" là DANH TỪ -> đi với giới từ OF chỉ lượng tăng thêm ($15M).',
      },
      {
        prompt: 'After three years of steady growth, tourist arrivals peaked ___ 4.5 million in 2019.',
        options: ['to', 'by', 'at', 'of'],
        answerIndex: 2,
        explanationVi: 'Động từ "peak" luôn đi với giới từ AT (peaked at 4.5 million).',
      },
      {
        prompt: 'Wind and solar power accounted for 28% and 19% of national electricity output, ___.',
        options: ['accordingly', 'respectively', 'separately', 'comparatively'],
        answerIndex: 1,
        explanationVi: '"respectively" (= lần lượt tương ứng) đặt cuối câu khi liệt kê 2 đối tượng ứng với 2 số liệu.',
      },
      {
        prompt: 'By 2040, the proportion of urban residents in the region ___ to exceed 75%.',
        options: ['projects', 'is projected', 'was projected', 'projecting'],
        answerIndex: 1,
        explanationVi: 'Dự báo tương lai chuẩn Task 1 dùng thể bị động: "is projected / expected to V0".',
      },
    ],
  },
  {
    id: 'gr-business-tech-writing',
    category: 'writing_exam',
    level: 'B1-B2',
    order: 49,
    title: 'Ngữ Pháp Email Công Sở Chuẩn Mực & Phỏng Vấn Kỹ Thuật (Khung STAR)',
    subtitle: 'Viết email ngắn gọn, lịch sự, tránh mệnh lệnh thô cứng và trả lời phỏng vấn bằng động từ hành động chuẩn thì',
    textbookRef: 'Business Grammar Builder (Macmillan) · Workplace Communication',
    studyMethod: [
      'Trong Email công sở, mở đầu trực tiếp mục đích ("I am writing regarding..." / "Following up on..."), dùng Modal lịch sự ("Could you please...?" thay vì "Send me..."), và chốt bằng hành động rõ thời hạn ("By Friday at 5 p.m.").',
      'Khi trả lời phỏng vấn theo khung STAR: Situation & Task dùng Quá khứ đơn/tiếp diễn; Action dùng Động từ hành động mạnh (architected, streamlined, resolved); Result dùng con số cụ thể + Present Perfect nếu tác động còn đến nay.',
      'Tránh cấu trúc thừa chữ và bị động rườm rà trong báo cáo kỹ thuật ("It was decided by us to fix..." -> "We resolved...").',
    ],
    coreFormulas: [
      {
        label: '1. Mở đầu & Nhờ hỗ trợ lịch sự trong Email',
        structure: 'I am writing to follow up on...  |  Would you mind + V-ing...?  |  Could you possibly + V0...?',
        exampleEn: 'I am writing to follow up on the API specification. Could you please share the updated schema by Thursday?',
        exampleVi: 'Tôi viết thư để theo dõi bản đặc tả API. Bạn vui lòng chia sẻ lược đồ cập nhật trước thứ Năm nhé?',
      },
      {
        label: '2. Nêu rủi ro & Đề xuất giải pháp chuyên nghiệp (Diplomatic Softening)',
        structure: 'One potential risk is that...  |  It might be worth + V-ing...  |  To mitigate this, I propose that we + V0',
        exampleEn: 'One potential risk is higher memory usage; to mitigate this, I propose that we add lazy loading.',
        exampleVi: 'Một rủi ro tiềm ẩn là tăng tiêu thụ bộ nhớ; để giảm thiểu, tôi đề xuất chúng ta thêm tải lười.',
      },
      {
        label: '3. Khung STAR Phỏng vấn Kỹ thuật (Situation -> Task -> Action -> Result)',
        structure: 'When [Past]..., I was tasked with [V-ing]. I [Action Verb V2]..., which reduced/improved [Metric] by [%].',
        exampleEn: 'When checkout latency spiked, I profiled the queries and added composite indexes, which cut response time by 65%.',
        exampleVi: 'Khi độ trễ thanh toán tăng vọt, tôi đo hiệu năng truy vấn và thêm chỉ mục kết hợp, giúp giảm 65% thời gian phản hồi.',
      },
      {
        label: '4. Đính kèm & Kết thúc Email chuẩn quốc tế',
        structure: 'Please find attached + Noun  |  Should you have any questions, please feel free to reach out.',
        exampleEn: 'Please find attached the Q3 performance report. Should you need any clarification, please let me know.',
        exampleVi: 'Vui lòng xem báo cáo hiệu suất Quý 3 đính kèm. Nếu cần làm rõ thêm, xin cứ báo tôi biết.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "attached" (tính từ/quá khứ phân từ): "Please find attached the report" hoặc "I have attached the report" (KHÔNG viết *I am attach the report).',
        exampleEn: 'I have attached the architecture diagram for your review.',
        exampleVi: 'Tôi đã đính kèm sơ đồ kiến trúc để bạn xem xét.',
      },
      {
        rule: 'Dùng đảo ngữ điều kiện loại 1 ("Should you have any questions, ...") ở cuối email nghe cực kỳ chuyên nghiệp và lịch sự.',
        exampleEn: 'Should any blockers arise during integration, please ping our channel immediately.',
        exampleVi: 'Nếu có trở ngại nào phát sinh trong lúc tích hợp, vui lòng nhắn ngay vào kênh nhóm chúng tôi.',
      },
      {
        rule: 'Khi nói về kinh nghiệm làm việc còn tiếp diễn tới hiện tại dùng Hiện tại hoàn thành ("I have worked as a backend engineer for 3 years"); dự án cũ đã kết thúc dùng Quá khứ đơn.',
        exampleEn: 'I have built desktop AI tools for two years, and last year I led the migration to Rust.',
        exampleVi: 'Tôi đã xây dựng công cụ AI máy tính được hai năm, và năm ngoái tôi dẫn dắt quá trình chuyển sang Rust.',
      },
    ],
    signalWords: ['follow up on', 'Please find attached', 'Should you have any questions', 'propose that we + V0', 'reduced latency by %', 'STAR Framework'],
    referenceTable: {
      title: 'Bảng Nâng Cấp Câu Email Quá Trực Diện Lên Chuyên Nghiệp',
      headers: ['Cách viết thô / dễ gây mất thiện cảm', 'Cách viết công sở chuyên nghiệp'],
      rows: [
        ['Send me the report today.', 'Could you please send over the report by the end of the day?'],
        ['You made a mistake in the numbers.', 'Could we double-check the figures in Table 2? They seem slightly off.'],
        ['Why haven\'t you replied?', 'Just gently following up on my previous email regarding the release date.'],
        ['I can\'t come to the meeting.', 'Unfortunately, I have a scheduling conflict; could we move it to 3 p.m.?'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I look forward to hear from you and discuss about the next steps.',
        right: 'I look forward to hearing from you and discussing the next steps.',
        reason: '"look forward to" + V-ing (hearing, discussing) và "discuss" không đi kèm "about".',
      },
      {
        wrong: 'Please find attach the invoice.',
        right: 'Please find attached the invoice. (hoặc: The invoice is attached.)',
        reason: 'Cần quá khứ phân từ mang nghĩa bị động "attached" (được đính kèm), không dùng động từ nguyên mẫu "attach".',
      },
      {
        wrong: 'I am working at this company since 2022.',
        right: 'I have been working at this company since 2022.',
        reason: 'Hành động bắt đầu trong quá khứ ("since 2022") kéo dài đến hiện tại phải dùng Hiện tại hoàn thành (tiếp diễn).',
      },
    ],
    quickDrills: [
      {
        prompt: '___ you require any additional benchmark logs, please do not hesitate to contact me.',
        options: ['Would', 'Should', 'Had', 'Were'],
        answerIndex: 1,
        explanationVi: 'Đảo ngữ câu điều kiện loại 1 cực lịch sự trong email công sở: "Should you require..." (= If you require...).',
      },
      {
        prompt: 'Please find ___ the updated deployment checklist for Friday\'s release.',
        options: ['attach', 'attaching', 'attached', 'attachment'],
        answerIndex: 2,
        explanationVi: 'Cụm email chuẩn cố định: "Please find attached + [tài liệu]".',
      },
      {
        prompt: 'To prevent further downtime, I strongly recommend that the team ___ automated rollbacks.',
        options: ['enables', 'enable', 'enabled', 'enabling'],
        answerIndex: 1,
        explanationVi: 'Thức giả định sau "recommend that": động từ luôn ở nguyên mẫu không chia (enable).',
      },
      {
        prompt: 'I ___ distributed backend systems for four years, and in 2024 I ___ our telemetry pipeline.',
        options: ['am building / redesign', 'have built / redesigned', 'built / have redesigned', 'have been building / have redesigned'],
        answerIndex: 1,
        explanationVi: 'Kinh nghiệm kéo dài 4 năm tới nay dùng Hiện tại hoàn thành ("have built"); mốc cụ thể "in 2024" dùng Quá khứ đơn ("redesigned").',
      },
    ],
  },
  {
    id: 'gr-sentence-transformation',
    category: 'writing_exam',
    level: 'B1-B2',
    order: 50,
    title: 'Masterclass Viết Lại Câu Đồng Nghĩa (15 Khuôn Biến Đổi Chắc Chắn Gặp Trong Đề Thi)',
    subtitle: 'Tổng hợp toàn bộ công thức quy đổi 2 chiều chuẩn xác: Quá khứ <-> Hiện tại hoàn thành, Spend <-> Take, Although <-> Despite, No sooner <-> Hardly',
    textbookRef: 'Cambridge FCE / CAE Use of English & THPT QG Transformation',
    studyMethod: [
      'Khi viết lại câu đồng nghĩa, luôn bảo toàn 3 yếu tố: ĐÚNG THÌ thời gian, ĐÚNG NGHĨA logic (khẳng định/phủ định), và ĐÚNG TỪ LOẠI của từ gợi ý.',
      'Thuộc lòng cặp quy đổi số 1 (gặp gần như mọi đề thi): "S + last + V2 + ... ago" <=> "S + haven\'t/hasn\'t + V3 + for..." <=> "The last time S + V2 was ... ago" <=> "It is + [thời gian] + since S + last + V2".',
      'Thuộc bộ quy đổi Thời gian: "S + spend + time + V-ing" <=> "It takes + sb + time + to V0" (nhớ: spend + V-ing, take + to V0!).',
    ],
    coreFormulas: [
      {
        label: '1. Bộ 4 câu tương đương: Lần cuối làm gì (Past Simple <-> Present Perfect)',
        structure: 'S last V2 ... ago  =  S haven\'t/hasn\'t V3 for ...  =  The last time S V2 was ... ago  =  It\'s [time] since S last V2',
        exampleEn: 'I last visited Hue five years ago. = I haven\'t visited Hue for five years.',
        exampleVi: 'Lần cuối tôi thăm Huế là năm năm trước. = Tôi đã không thăm Huế được năm năm rồi.',
      },
      {
        label: '2. Bộ câu tương đương: Bắt đầu làm gì (Started V-ing <-> Have V3 for/since)',
        structure: 'S + started / began + V-ing + [time] ago  <=>  S + have/has + V3 / been V-ing + for [time]',
        exampleEn: 'She started learning Python three years ago. = She has been learning Python for three years.',
        exampleVi: 'Cô ấy bắt đầu học Python ba năm trước. = Cô ấy đã học Python được ba năm.',
      },
      {
        label: '3. Bộ câu tương đương: SPEND + V-ing <=> IT TAKES + to V0',
        structure: 'S + spend(s)/spent + [time/money] + V-ing  <=>  It takes/took + sb + [time] + to V0',
        exampleEn: 'He spent two hours solving the proof. = It took him two hours to solve the proof.',
        exampleVi: 'Anh ấy mất hai tiếng để giải bài chứng minh.',
      },
      {
        label: '4. Bộ câu tương đương: So sánh nhất <-> Chưa từng (Never ... such / comparative)',
        structure: 'This is the most [Adj] N I have ever V3  <=>  I have never V3 a more [Adj] N / such a(n) [Adj] N',
        exampleEn: 'This is the clearest textbook I have ever read. = I have never read a clearer textbook than this one.',
        exampleVi: 'Đây là cuốn giáo trình rõ ràng nhất tôi từng đọc.',
      },
    ],
    usageRules: [
      {
        rule: 'Quy đổi Nguyên nhân & Nhượng bộ (Mệnh đề <-> Cụm danh từ): "Because + S + V" <=> "Because of + N/V-ing"; "Although + S + V" <=> "Despite / In spite of + N/V-ing".',
        exampleEn: 'Although the weather was stormy, we arrived on time. = Despite the stormy weather, we arrived on time.',
        exampleVi: 'Mặc dù trời bão, chúng tôi vẫn đến đúng giờ.',
      },
      {
        rule: 'Quy đổi Vừa mới ... thì ...: "As soon as S1 had V3, S2 V2" <=> "No sooner had S1 V3 THAN S2 V2" <=> "Hardly had S1 V3 WHEN S2 V2".',
        exampleEn: 'No sooner had the bell rung than the students rushed out. = Hardly had the bell rung when the students rushed out.',
        exampleVi: 'Chuông vừa reo thì học sinh đã ùa ra ngoài.',
      },
      {
        rule: 'Quy đổi "If ... not" <=> "Unless": khi bỏ "not" ở vế điều kiện, PHẢI giữ nguyên ý nghĩa logic của vế chính.',
        exampleEn: 'If you do not back up your code, you may lose work. = Unless you back up your code, you may lose work.',
        exampleVi: 'Trừ khi bạn sao lưu mã nguồn, bạn có thể mất công sức.',
      },
    ],
    signalWords: ['last V2 <-> haven\'t V3', 'started <-> have V3 for', 'spend + V-ing <-> take + to V', 'Although <-> Despite', 'No sooner...than <-> Hardly...when'],
    referenceTable: {
      title: 'Bảng 8 Khuôn Viết Lại Câu Đồng Nghĩa Ra Thi Nhiều Nhất',
      headers: ['Câu gốc', 'Câu viết lại đồng nghĩa chuẩn'],
      rows: [
        ['S last V2 ... ago', 'S haven\'t / hasn\'t + V3 + for ...'],
        ['S started V-ing ... ago', 'S have / has + V3 (been V-ing) + for ...'],
        ['S spent [time] V-ing', 'It took + sb + [time] + to V0'],
        ['Although + S + V', 'Despite / In spite of + Noun / V-ing / the fact that...'],
        ['Because + S + V', 'Because of / Due to / Owing to + Noun / V-ing'],
        ['Too + Adj + to V0', 'Not + [Antonym Adj] + enough + to V0 / So + Adj + that + cannot'],
        ['The most Adj N I\'ve ever V3', 'I have never V3 a more Adj N (such a Adj N)'],
        ['Why don\'t we + V0?', 'He suggested + V-ing / suggested that we (should) + V0'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'It took me three hours writing the essay.',
        right: 'It took me three hours to write the essay. (hoặc: I spent three hours writing the essay.)',
        reason: '"spend" đi với V-ing, còn "take" BẮT BUỘC đi với to-V.',
      },
      {
        wrong: 'I haven\'t seen him since five years.',
        right: 'I haven\'t seen him for five years. (hoặc: since 2021)',
        reason: 'FOR + khoảng thời gian (five years); SINCE + mốc thời gian cụ thể (2021, last summer).',
      },
      {
        wrong: 'Unless you don\'t study harder, you will fail.',
        right: 'Unless you study harder, you will fail.',
        reason: '"Unless" bản thân đã mang nghĩa phủ định (= If ... not), KHÔNG thêm "don\'t" ngay sau Unless.',
      },
    ],
    quickDrills: [
      {
        prompt: 'Chọn câu ĐỒNG NGHĨA với: "She last updated her portfolio two years ago."',
        options: [
          'She hasn\'t updated her portfolio for two years.',
          'She didn\'t update her portfolio for two years.',
          'She has updated her portfolio for two years.',
          'She hasn\'t updated her portfolio since two years.',
        ],
        answerIndex: 0,
        explanationVi: 'Khuôn quy đổi chuẩn: S + last + V2 + [time] ago <=> S + hasn\'t/haven\'t + V3 + FOR + [time].',
      },
      {
        prompt: 'Chọn câu ĐỒNG NGHĨA với: "It took the engineers four days to migrate the database."',
        options: [
          'The engineers spent four days to migrate the database.',
          'The engineers spent four days migrating the database.',
          'The engineers used four days migrating the database.',
          'Migrating the database spent four days for the engineers.',
        ],
        answerIndex: 1,
        explanationVi: 'It took sb + time + to V0 <=> S + spent + time + V-ing (spent four days migrating).',
      },
      {
        prompt: 'Chọn câu ĐỒNG NGHĨA với: "This is the most intuitive math simulator I have ever tried."',
        options: [
          'I have never tried a more intuitive math simulator than this one.',
          'I never tried a more intuitive math simulator before.',
          'This math simulator is more intuitive than I ever try.',
          'I have ever tried a less intuitive math simulator than this one.',
        ],
        answerIndex: 0,
        explanationVi: 'So sánh nhất + Present Perfect <=> Present Perfect phủ định ("have never tried") + so sánh hơn.',
      },
      {
        prompt: 'Chọn câu ĐỒNG NGHĨA với: "If we don\'t optimize the shader, frame rates will drop."',
        options: [
          'Unless we don\'t optimize the shader, frame rates will drop.',
          'Unless we optimize the shader, frame rates will drop.',
          'Unless we optimize the shader, frame rates won\'t drop.',
          'If only we optimize the shader, frame rates will drop.',
        ],
        answerIndex: 1,
        explanationVi: 'Đổi "If ... don\'t" -> "Unless" (bỏ don\'t) và giữ nguyên vế chính ("frame rates will drop").',
      },
    ],
  },
];
