/**
 * Additional Curated Exam Drills (A1 -> C2) merged into Lessons 1 - 30
 * so every single one of all 50 Grammar Lessons has >= 4 rigorous drills (200+ total).
 * Strictly zero emojis.
 */

import type { GrammarQuizItem } from './types';

export const EXTRA_GRAMMAR_DRILLS: Record<string, GrammarQuizItem[]> = {
  'gr-roadmap-method': [
    {
      prompt: 'Trong cấu trúc câu trần thuật tiếng Anh chuẩn (SVO), thành phần nào BẮT BUỘC phải có mặt ở mọi câu đầy đủ?',
      options: ['Trạng từ và Giới từ', 'Chủ ngữ (Subject) và Động từ chia thì (Finite Verb)', 'Tính từ và Mạo từ', 'Tân ngữ gián tiếp'],
      answerIndex: 1,
      explanationVi: 'Mọi câu tiếng Anh hoàn chỉnh tối thiểu phải có Chủ ngữ + Động từ chia thì (SV).',
    },
    {
      prompt: 'Khi xác định thì cho câu có cụm "since 2019", bạn cần ưu tiên nghĩ ngay tới nhóm thì nào?',
      options: ['Quá khứ đơn', 'Hiện tại hoàn thành / Hiện tại hoàn thành tiếp diễn', 'Tương lai đơn', 'Hiện tại đơn'],
      answerIndex: 1,
      explanationVi: '"since + mốc thời gian quá khứ" nối quá khứ với hiện tại -> Hiện tại hoàn thành (tiếp diễn).',
    },
  ],
  'gr-tenses-present': [
    {
      prompt: 'Our flight to Singapore ___ at 8:45 a.m. tomorrow according to the airline timetable.',
      options: ['will departing', 'departs', 'has departed', 'departed'],
      answerIndex: 1,
      explanationVi: 'Lịch trình cố định của tàu/xe/máy bay/lớp học dùng Hiện tại đơn (departs) dù có "tomorrow".',
    },
  ],
  'gr-tenses-past': [
    {
      prompt: 'While the engineer ___ the power module, the backup alarm suddenly went off.',
      options: ['inspected', 'was inspecting', 'has inspected', 'had inspected'],
      answerIndex: 1,
      explanationVi: 'Hành động đang diễn ra ("was inspecting") bị một hành động ngắn cắt ngang ("went off").',
    },
    {
      prompt: 'By the time the ambulance arrived, the paramedic ___ first aid for ten minutes.',
      options: ['gave', 'was giving', 'had been giving', 'has been giving'],
      answerIndex: 2,
      explanationVi: 'Nhấn mạnh hành động kéo dài liên tục ("for ten minutes") trước một mốc quá khứ -> Quá khứ hoàn thành tiếp diễn.',
    },
  ],
  'gr-tenses-future': [
    {
      prompt: 'Look at those dark storm clouds gathering overhead! It ___ any minute now.',
      options: ['will rain', 'is going to rain', 'rains', 'will have rained'],
      answerIndex: 1,
      explanationVi: 'Dự đoán có bằng chứng trực quan rõ ràng ngay trước mắt -> "be going to".',
    },
    {
      prompt: 'By the end of next year, the research lab ___ over fifty open-source datasets.',
      options: ['will release', 'will be releasing', 'will have released', 'releases'],
      answerIndex: 2,
      explanationVi: '"By the end of + tương lai" báo hiệu hoàn tất trước mốc tương lai -> Tương lai hoàn thành (will have released).',
    },
  ],
  'gr-tenses-matrix-sequence': [
    {
      prompt: 'As soon as the compiler ___ building the binary, the test runner will start automatically.',
      options: ['will finish', 'finishes', 'finished', 'is finishing'],
      answerIndex: 1,
      explanationVi: 'Trong mệnh đề trạng ngữ chỉ thời gian tương lai (as soon as, when, until), KHÔNG dùng "will" -> chia Hiện tại đơn (finishes).',
    },
    {
      prompt: 'She has been noticeably more confident since she ___ the public speaking club.',
      options: ['joins', 'joined', 'has joined', 'had joined'],
      answerIndex: 1,
      explanationVi: 'Quy tắc phối hợp thì chuẩn: Hiện tại hoàn thành + SINCE + Quá khứ đơn (joined).',
    },
  ],
  'gr-persons-pronouns': [
    {
      prompt: 'The founder designed and coded the entire prototype entirely by ___.',
      options: ['him', 'his', 'himself', 'he'],
      answerIndex: 2,
      explanationVi: '"by oneself" (= một mình, tự làm không ai giúp) dùng đại từ phản thân -> by himself.',
    },
    {
      prompt: 'Between you and ___, this release feels much smoother than version one.',
      options: ['I', 'me', 'mine', 'myself'],
      answerIndex: 1,
      explanationVi: 'Sau giới từ "Between" bắt buộc dùng đại từ TÂN NGỮ ("me", không dùng "I"!).',
    },
  ],
  'gr-nouns-quantifiers': [
    {
      prompt: 'The mentor gave me several helpful ___ of advice before the system design round.',
      options: ['advices', 'pieces', 'informations', 'piece'],
      answerIndex: 1,
      explanationVi: '"advice" không đếm được, không thêm -s; muốn đếm số nhiều phải dùng "pieces of advice".',
    },
    {
      prompt: 'Luckily, we still have ___ minutes left to double-check our calculations.',
      options: ['few', 'a few', 'little', 'a little'],
      answerIndex: 1,
      explanationVi: '"minutes" đếm được số nhiều và mang sắc thái tích cực ("Luckily" — đủ dùng) -> a few.',
    },
  ],
  'gr-articles': [
    {
      prompt: 'She earned ___ MBA degree from ___ university in Melbourne.',
      options: ['a / an', 'an / a', 'an / an', 'a / a'],
      answerIndex: 1,
      explanationVi: '"MBA" phát âm /em-biː-eɪ/ (bắt đầu bằng nguyên âm /e/) -> "an"; "university" phát âm /juː.../ (bắt đầu phụ âm /j/) -> "a".',
    },
    {
      prompt: '___ honesty and ___ perseverance are indispensable traits in scientific research.',
      options: ['The / the', 'A / a', 'Ø / Ø', 'An / Ø'],
      answerIndex: 2,
      explanationVi: 'Danh từ trừu tượng nói chung không xác định dùng mạo từ rỗng (Zero Article Ø).',
    },
  ],
  'gr-adjectives-order': [
    {
      prompt: 'The museum displayed a ___ vase unearthed from an ancient shipwreck.',
      options: ['Chinese porcelain tiny blue', 'tiny blue Chinese porcelain', 'blue tiny porcelain Chinese', 'porcelain tiny blue Chinese'],
      answerIndex: 1,
      explanationVi: 'Trật tự OSASCOMP: Size (tiny) -> Color (blue) -> Origin (Chinese) -> Material (porcelain).',
    },
    {
      prompt: 'The students felt deeply ___ after listening to the astronomer\'s ___ lecture.',
      options: ['inspiring / inspired', 'inspired / inspiring', 'inspired / inspired', 'inspiring / inspiring'],
      answerIndex: 1,
      explanationVi: 'Cảm xúc của người dùng đuôi -ed ("inspired"); tính chất gây cảm xúc của bài giảng dùng đuôi -ing ("inspiring").',
    },
  ],
  'gr-adverbs-position': [
    {
      prompt: 'He is ___ late for standup meetings because he prepares his notes the night before.',
      options: ['seldom', 'never is', 'is seldom', 'hardly ever is'],
      answerIndex: 0,
      explanationVi: 'Trạng từ tần suất ("seldom") đứng SAU động từ to be ("is seldom late").',
    },
  ],
  'gr-comparisons': [
    {
      prompt: 'Of the two algorithms, the binary search tree is ___ faster on sorted inputs.',
      options: ['the', 'much', 'most', 'very'],
      answerIndex: 1,
      explanationVi: 'Nhấn mạnh tính từ so sánh hơn ("faster") dùng "much / far / significantly" (không dùng very).',
    },
  ],
  'gr-verbs-modals': [
    {
      prompt: 'That ___ be Sarah at the door—she texted me from Paris five minutes ago!',
      options: ['mustn\'t', 'can\'t', 'needn\'t', 'shouldn\'t'],
      answerIndex: 1,
      explanationVi: 'Phủ định suy luận chắc chắn gần 100% ở hiện tại ("không thể nào là...") dùng "can\'t" (không dùng mustn\'t).',
    },
  ],
  'gr-gerund-infinitive': [
    {
      prompt: 'I regret ___ you that your application was not selected for this round.',
      options: ['informing', 'to inform', 'inform', 'informed'],
      answerIndex: 1,
      explanationVi: '"regret to inform / to tell" = lấy làm tiếc phải thông báo tin xấu (khác với "regret + V-ing" = hối hận việc đã làm).',
    },
    {
      prompt: 'She stopped ___ a quick coffee before continuing her long drive home.',
      options: ['grabbing', 'to grab', 'grab', 'grabbed'],
      answerIndex: 1,
      explanationVi: '"stop to V" = dừng việc đang làm LẠI ĐỂ làm việc khác ("stop to grab a coffee").',
    },
  ],
  'gr-prepositions-conjunctions': [
    {
      prompt: 'We stayed indoors ___ the torrential downpour flooded the main boulevard.',
      options: ['because of', 'because', 'despite', 'in spite of'],
      answerIndex: 1,
      explanationVi: 'Phía sau là mệnh đề đầy đủ S + V ("the torrential downpour flooded...") chỉ nguyên nhân -> because.',
    },
  ],
  'gr-passive-voice': [
    {
      prompt: 'All sensitive user passwords must ___ before being stored in the database.',
      options: ['encrypt', 'be encrypted', 'have encrypt', 'encrypting'],
      answerIndex: 1,
      explanationVi: 'Bị động với động từ khuyết thiếu: Modal + be + V3 ("must be encrypted").',
    },
    {
      prompt: 'By the time the auditor arrived, the quarterly ledger ___ thoroughly.',
      options: ['had audited', 'had been audited', 'has been audited', 'was auditing'],
      answerIndex: 1,
      explanationVi: 'Quá khứ hoàn thành bị động ("đã được kiểm toán trước khi kiểm toán viên đến"): had been audited.',
    },
  ],
  'gr-reported-speech': [
    {
      prompt: '"Have you ever used WebAssembly?" -> The interviewer asked me ___ WebAssembly.',
      options: ['if I had ever used', 'whether had I ever used', 'if I have ever used', 'that I had ever used'],
      answerIndex: 0,
      explanationVi: 'Tường thuật câu hỏi Yes/No dùng if/whether + S + V (không đảo) và lùi Hiện tại hoàn thành -> Quá khứ hoàn thành.',
    },
  ],
  'gr-conditionals': [
    {
      prompt: 'If I had taken that scholarship in 2019, I ___ fluent in German now.',
      options: ['would have been', 'would be', 'will be', 'am'],
      answerIndex: 1,
      explanationVi: 'Câu điều kiện hỗn hợp (Mixed Conditional 3–2): giả thiết quá khứ (had taken) -> kết quả ở HIỆN TẠI ("now") dùng "would + V0" (would be).',
    },
    {
      prompt: '___ I in your position, I would negotiate for flexible remote days.',
      options: ['Was', 'Were', 'Had', 'Should'],
      answerIndex: 1,
      explanationVi: 'Đảo ngữ câu điều kiện loại 2 với to be: "Were + S + ..." (Were I in your position = If I were...).',
    },
  ],
  'gr-wishes-subjunctive': [
    {
      prompt: 'If only I ___ how to play the violin when I was a child.',
      options: ['learned', 'had learned', 'would learn', 'learn'],
      answerIndex: 1,
      explanationVi: '"If only" ước trái thực tế quá khứ ("when I was a child") -> Quá khứ hoàn thành (had learned).',
    },
  ],
  'gr-relative-clauses': [
    {
      prompt: 'The scientist ___ theory revolutionized quantum optics won the Nobel Prize.',
      options: ['who', 'whom', 'whose', 'which'],
      answerIndex: 2,
      explanationVi: 'Chỉ sự sở hữu ("lý thuyết của nhà khoa học đó") đứng trước danh từ "theory" -> whose.',
    },
    {
      prompt: 'The bridge ___ across the river last year has dramatically eased commuter traffic.',
      options: ['building', 'built', 'which built', 'was built'],
      answerIndex: 1,
      explanationVi: 'Rút gọn mệnh đề quan hệ bị động ("which was built") thành quá khứ phân từ V3 -> built.',
    },
  ],
  'gr-noun-adverb-clauses': [
    {
      prompt: '___ she decides to accept the offer depends largely on the research budget.',
      options: ['If', 'Whether', 'That', 'Which'],
      answerIndex: 1,
      explanationVi: 'Mở đầu mệnh đề danh từ làm CHỦ NGỮ ở đầu câu ("Liệu cô ấy có...") bắt buộc dùng "Whether" (KHÔNG dùng "If" ở đầu câu làm chủ ngữ!).',
    },
  ],
  'gr-inversion-emphasis': [
    {
      prompt: 'It was her calm leadership during the crisis ___ earned everyone\'s respect.',
      options: ['who', 'that', 'what', 'whom'],
      answerIndex: 1,
      explanationVi: 'Câu chẻ nhấn mạnh (Cleft Sentence): It + is/was + [Thành phần nhấn mạnh] + THAT + ...',
    },
  ],
  'gr-questions-tags': [
    {
      prompt: 'I am responsible for preparing the final demo slides, ___?',
      options: ['am not I', 'aren\'t I', 'don\'t I', 'isn\'t it'],
      answerIndex: 1,
      explanationVi: 'Ngoại lệ kinh điển câu hỏi đuôi của "I am": luôn là "aren\'t I?".',
    },
    {
      prompt: 'She rarely misses a morning workout, ___?',
      options: ['doesn\'t she', 'does she', 'is she', 'has she'],
      answerIndex: 1,
      explanationVi: '"rarely" mang nghĩa phủ định ngầm ở vế trước -> phần đuôi phải ở KHẲNG ĐỊNH ("does she?").',
    },
  ],
  'gr-ipa-pronunciation': [
    {
      prompt: 'Từ nào có phần đuôi -s/-es phát âm là /ɪz/?',
      options: ['stops', 'runs', 'washes', 'laughs'],
      answerIndex: 2,
      explanationVi: '"wash" kết thúc bằng âm xuýt /ʃ/ nên thêm -es đọc là /ɪz/ (/ˈwɒʃ.ɪz/).',
    },
  ],
  'gr-irregular-verbs-master': [
    {
      prompt: 'She has ___ over twenty technical articles on machine learning this year.',
      options: ['wrote', 'written', 'write', 'writed'],
      answerIndex: 1,
      explanationVi: 'Hiện tại hoàn thành (has + V3): write - wrote - written.',
    },
  ],
  'gr-phrasal-verbs-core': [
    {
      prompt: 'Scientists will ___ a series of controlled trials to verify the hypothesis.',
      options: ['carry out', 'run out of', 'turn down', 'get over'],
      answerIndex: 0,
      explanationVi: '"carry out" = conduct (tiến hành thử nghiệm / nghiên cứu).',
    },
  ],
  'gr-word-formation': [
    {
      prompt: 'The new cloud backup system operates far more ___ than the manual scripts.',
      options: ['rely', 'reliable', 'reliability', 'reliably'],
      answerIndex: 3,
      explanationVi: 'Bổ nghĩa cho động từ thường "operates" cần trạng từ -> reliably.',
    },
  ],
  'gr-collocations-idioms': [
    {
      prompt: 'Public transit upgrades play a vital role in ___ awareness of low-carbon travel.',
      options: ['rising', 'raising', 'doing', 'making'],
      answerIndex: 1,
      explanationVi: 'Collocation học thuật chuẩn: "raise awareness of sth" (nâng cao nhận thức).',
    },
  ],
  'gr-causative-structures': [
    {
      prompt: 'It was remarkably thoughtful ___ you to summarize all the action items after the call.',
      options: ['for', 'of', 'to', 'with'],
      answerIndex: 1,
      explanationVi: '"thoughtful" (chu đáo) đánh giá tính cách người -> "It was + Adj + OF + sb + to V".',
    },
  ],
  'gr-ielts-cohesion-linking': [
    {
      prompt: '___ the initial skepticism from investors, the open-source model achieved profitability within a year.',
      options: ['Despite of', 'Notwithstanding', 'Although', 'However'],
      answerIndex: 1,
      explanationVi: 'Phía sau là cụm danh từ ("the initial skepticism...") -> dùng giới từ nhượng bộ học thuật "Notwithstanding" (= Despite).',
    },
  ],
  'gr-spoken-discourse-pragmatics': [
    {
      prompt: '"Would you mind reviewing this pull request before 4 p.m.?" — "___! I\'ll look at it right now."',
      options: ['Yes, of course', 'Not at all', 'Yes, I mind', 'No, I wouldn\'t love'],
      answerIndex: 1,
      explanationVi: 'Với "Would you mind...?" (= Bạn có phiền không?), đồng ý giúp phải trả lời PHỦ ĐỊNH: "Not at all / No problem" (= Không phiền chút nào!).',
    },
  ],
};
