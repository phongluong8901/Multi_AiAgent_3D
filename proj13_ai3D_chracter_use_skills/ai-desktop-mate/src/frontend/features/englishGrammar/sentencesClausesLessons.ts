/**
 * Complete Sentence Transformations, Clauses & Advanced Syntax (8 Textbook Modules):
 * Passive Voice (12 Tenses + Special), Reported Speech, Conditionals, Wishes & Subjunctive,
 * Relative Clauses, Noun/Adverb/Participle Clauses, Inversion & Clefts, Tag Questions & Exclamations.
 * Strictly zero emojis.
 */

import type { GrammarLessonItem } from './types';

export const SENTENCES_AND_CLAUSES_LESSONS: GrammarLessonItem[] = [
  {
    id: 'gr-passive-voice',
    category: 'passive_reported',
    level: 'B1-B2',
    order: 15,
    title: 'Câu Bị Động Chuẩn (Passive Voice) — Bảng 12 Thì & 5 Dạng Đặc Biệt',
    subtitle: 'Quy trình 4 bước chuyển Chủ động -> Bị động, công thức BE + V3/ed mọi thì và bị động tường thuật/nhờ vả',
    textbookRef: 'English Grammar in Use – Units 42–46',
    studyMethod: [
      'Bản chất duy nhất của MỌI câu bị động trên đời: S + BE (chia đúng theo thì của câu gốc) + V3/ed (+ by O). Chỉ cần biết chia động từ TO BE theo 12 thì là viết được mọi câu bị động.',
      'Quy trình 4 bước: (1) Đưa Tân ngữ (O) lên làm Chủ ngữ mới -> (2) Chia BE theo thì gốc và ngôi của chủ ngữ mới -> (3) Đổi động từ chính thành V3/ed -> (4) Đưa chủ ngữ cũ ra sau "by" (BỎ by people / by someone / by them / by him nếu không cụ thể).',
    ],
    coreFormulas: [
      {
        label: 'Công thức Bị động tổng quát',
        structure: 'S (tân ngữ gốc) + BE (chia theo thì) + V3/ed + (Place) + (by O) + (Time)',
        exampleEn: 'English is spoken by millions of people all over the world.',
        exampleVi: 'Tiếng Anh được nói bởi hàng triệu người trên toàn thế giới.',
        note: 'Thứ tự cuối câu bị động: Nơi chốn -> by O -> Thời gian',
      },
      {
        label: 'Bị động với Modal Verbs',
        structure: 'S + Modal (can/must/should/will...) + be + V3/ed',
        exampleEn: 'All safety guidelines must be followed strictly in the laboratory.',
        exampleVi: 'Mọi hướng dẫn an toàn phải được tuân thủ nghiêm ngặt trong phòng thí nghiệm.',
      },
      {
        label: 'Bị động nhờ vả (Causative Form)',
        structure: 'S + have / get + something + V3/ed (nhờ ai làm gì cho mình)',
        exampleEn: 'I had my laptop repaired yesterday (by a technician).',
        exampleVi: 'Hôm qua tôi đã đi sửa máy tính xách tay.',
      },
      {
        label: 'Bị động tường thuật (Reporting Passive)',
        structure: 'It is said/believed/reported that S + V  |  S + is/are said/believed + to V / to have V3',
        exampleEn: 'He is believed to have discovered a new proof for the theorem.',
        exampleVi: 'Người ta tin rằng anh ấy đã phát hiện một cách chứng minh mới cho định lý.',
        note: 'Dùng "to have V3" khi hành động sau xảy ra TRƯỚC động từ tường thuật',
      },
    ],
    usageRules: [
      {
        rule: 'Nội động từ (happen, occur, arrive, sleep, die, seem, belong) KHÔNG CÓ tân ngữ nên KHÔNG BAO GIỜ chia bị động.',
        exampleEn: 'The accident happened suddenly at midnight.',
        exampleVi: 'Vụ tai nạn xảy ra đột ngột lúc nửa đêm. (Không viết: was happened)',
      },
    ],
    signalWords: ['be + V3/ed', 'being + V3/ed (tiếp diễn)', 'been + V3/ed (hoàn thành)', 'have/get sth V3', 'is said to V'],
    referenceTable: {
      title: 'Bảng Công Thức Câu Bị Động Chuẩn Theo Các Thì & Modal',
      headers: ['Thì / Cấu trúc', 'Chủ động (Active)', 'Bị động (Passive)'],
      rows: [
        ['Hiện tại đơn', 'S + V(s/es) + O', 'S + am/is/are + V3/ed'],
        ['Hiện tại tiếp diễn', 'S + am/is/are + V-ing + O', 'S + am/is/are + being + V3/ed'],
        ['Hiện tại hoàn thành', 'S + have/has + V3/ed + O', 'S + have/has + been + V3/ed'],
        ['Quá khứ đơn', 'S + V2/ed + O', 'S + was/were + V3/ed'],
        ['Quá khứ tiếp diễn', 'S + was/were + V-ing + O', 'S + was/were + being + V3/ed'],
        ['Quá khứ hoàn thành', 'S + had + V3/ed + O', 'S + had + been + V3/ed'],
        ['Tương lai đơn', 'S + will + V + O', 'S + will + be + V3/ed'],
        ['Tương lai gần', 'S + am/is/are going to + V + O', 'S + am/is/are going to + be + V3/ed'],
        ['Tương lai hoàn thành', 'S + will have + V3/ed + O', 'S + will have + been + V3/ed'],
        ['Modal Verbs', 'S + can/must/should + V + O', 'S + can/must/should + be + V3/ed'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'The bridge is building right now.',
        right: 'The bridge is being built right now.',
        reason: 'Cây cầu không tự xây mà ĐANG ĐƯỢC xây -> Hiện tại tiếp diễn bị động (is being built).',
      },
      {
        wrong: 'What was happened to your car?',
        right: 'What happened to your car?',
        reason: '"happen" là nội động từ, không bao giờ chia ở dạng bị động.',
      },
    ],
    quickDrills: [
      {
        prompt: 'A new metro line ___ in the city center at the moment.',
        options: ['is constructing', 'is being constructed', 'has constructed', 'was constructed'],
        answerIndex: 1,
        explanationVi: 'Tuyến metro đang được xây dựng (at the moment + bị động) -> Hiện tại tiếp diễn bị động (is being constructed).',
      },
      {
        prompt: 'She went to the salon to have her hair ___.',
        options: ['cut', 'cutting', 'to cut', 'cuts'],
        answerIndex: 0,
        explanationVi: 'Cấu trúc bị động nhờ vả: have + something + V3/ed (cut - cut - cut).',
      },
    ],
  },
  {
    id: 'gr-reported-speech',
    category: 'passive_reported',
    level: 'B1-B2',
    order: 16,
    title: 'Câu Gián Tiếp / Tường Thuật (Reported Speech)',
    subtitle: '3 Quy tắc vàng (Đổi ngôi – Lùi 1 thì – Đổi trạng từ) cho câu kể, câu hỏi và câu mệnh lệnh',
    textbookRef: 'English Grammar in Use – Units 47–48',
    studyMethod: [
      'Khi động từ tường thuật ở QUÁ KHỨ (said, told, asked), áp dụng đúng 3 bước: (1) Đổi Đại từ & Tính từ sở hữu theo người nói/người nghe -> (2) Lùi 1 bậc thì về quá khứ -> (3) Đổi trạng từ thời gian/nơi chốn (today -> that day, tomorrow -> the next day, here -> there).',
      'Khi tường thuật câu hỏi (Yes/No hoặc Wh-): ĐƯA TRẬT TỰ VỀ CÂU KHẲNG ĐỊNH (S + V), KHÔNG đảo trợ động từ và KHÔNG dùng dấu chấm hỏi.',
    ],
    coreFormulas: [
      {
        label: 'Tường thuật Câu kể (Statements)',
        structure: 'S + said (that) / told + O + (that) + S + V (lùi thì)',
        exampleEn: 'She told me that she had finished the project the day before.',
        exampleVi: 'Cô ấy nói với tôi rằng cô ấy đã hoàn thành dự án ngày hôm trước.',
      },
      {
        label: 'Tường thuật Câu hỏi Yes/No & Wh-',
        structure: 'S + asked (+ O) + if / whether / Wh-word + S + V (không đảo ngữ)',
        exampleEn: 'He asked me where I lived and whether I enjoyed my job.',
        exampleVi: 'Anh ấy hỏi tôi sống ở đâu và liệu tôi có thích công việc của mình không.',
      },
      {
        label: 'Tường thuật Mệnh lệnh / Yêu cầu / Khuyên',
        structure: 'S + told / asked / advised / warned + O + (not) + to V',
        exampleEn: 'The doctor advised him not to drink coffee late at night.',
        exampleVi: 'Bác sĩ khuyên anh ấy không nên uống cà phê khuya.',
      },
    ],
    usageRules: [
      {
        rule: 'KHÔNG lùi thì khi: động từ tường thuật ở Hiện tại/Tương lai (says, has told), câu diễn tả chân lý hiển nhiên (The earth orbits the sun), hoặc câu điều kiện loại 2, 3.',
        exampleEn: 'The teacher said that water freezes at zero degrees.',
        exampleVi: 'Giáo viên nói rằng nước đóng băng ở 0 độ.',
      },
    ],
    signalWords: ['now -> then', 'today -> that day', 'yesterday -> the day before', 'tomorrow -> the next day', 'this -> that', 'here -> there'],
    referenceTable: {
      title: 'Bảng Lùi Thì Chuẩn Trong Câu Tường Thuật',
      headers: ['Câu trực tiếp (Direct)', 'Câu gián tiếp (Reported)', 'Ví dụ đổi'],
      rows: [
        ['Present Simple (V1)', 'Past Simple (V2)', '"I work" -> she worked'],
        ['Present Continuous', 'Past Continuous', '"I am reading" -> he was reading'],
        ['Present Perfect / Past Simple', 'Past Perfect (had V3)', '"I saw / have seen" -> she had seen'],
        ['will / can / may', 'would / could / might', '"I will go" -> he would go'],
        ['must (bắt buộc)', 'had to', '"You must stop" -> I had to stop'],
        ['would / could / should / might / had V3', 'Giữ nguyên không lùi', '"I should study" -> he should study'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She asked me where did I live.',
        right: 'She asked me where I lived.',
        reason: 'Trong câu hỏi gián tiếp, mệnh đề sau Wh-word luôn giữ trật tự khẳng định (S + V), bỏ trợ động từ "did".',
      },
    ],
    quickDrills: [
      {
        prompt: '"Where are you going?" -> He asked me where ___.',
        options: ['was I going', 'I was going', 'am I going', 'I am going'],
        answerIndex: 1,
        explanationVi: 'Tường thuật câu hỏi: giữ trật tự S + V (không đảo) và lùi thì Hiện tại tiếp diễn -> Quá khứ tiếp diễn (I was going).',
      },
      {
        prompt: 'The teacher reminded us that the Earth ___ around the Sun.',
        options: ['revolved', 'revolves', 'had revolved', 'was revolving'],
        answerIndex: 1,
        explanationVi: 'Chân lý khoa học / sự thật hiển nhiên KHÔNG lùi thì trong câu tường thuật -> giữ nguyên Hiện tại đơn (revolves).',
      },
      {
        prompt: '"Don\'t forget to back up the database," she told him. -> She reminded him ___ the database.',
        options: ['to back up', 'backing up', 'not to back up', 'backed up'],
        answerIndex: 0,
        explanationVi: 'Tường thuật lời nhắc nhở: remind + O + to V (to back up).',
      },
    ],
  },
  {
    id: 'gr-conditionals',
    category: 'conditionals_wishes',
    level: 'B1-B2',
    order: 17,
    title: 'Câu Điều Kiện (Loại 0, 1, 2, 3, Hỗn Hợp) & Đảo Ngữ Điều Kiện',
    subtitle: 'Phân biệt chính xác 5 loại câu điều kiện chuẩn học thuật và 3 công thức đảo ngữ bỏ IF',
    textbookRef: 'English Grammar in Use – Units 38–40',
    studyMethod: [
      'Cứ lùi 1 bậc thì để giảm độ có thật: Loại 0 (luôn đúng 100%: HTĐ -> HTĐ) | Loại 1 (có thể xảy ra ở hiện tại/tương lai: HTĐ -> will V) | Loại 2 (TRÁI với hiện tại: QKĐ/were -> would V) | Loại 3 (TRÁI với quá khứ: QKHT -> would have V3).',
      'Khi muốn viết sang trọng (IELTS / C1-C2), bỏ IF và đảo trợ động từ lên đầu câu: Loại 1 -> Should + S + V; Loại 2 -> Were + S + (to V); Loại 3 -> Had + S + V3.',
    ],
    coreFormulas: [
      {
        label: 'Loại 0 & Loại 1 (Có thật)',
        structure: 'L0: If + HTĐ, HTĐ  ||  L1: If + HTĐ, S + will/can/may + V-bare',
        exampleEn: 'If you study consistently, you will master English grammar.',
        exampleVi: 'Nếu bạn học đều đặn, bạn sẽ làm chủ ngữ pháp tiếng Anh.',
      },
      {
        label: 'Loại 2 (Không có thật ở Hiện tại)',
        structure: 'If + S + V2/ed (to be dùng WERE cho mọi ngôi), S + would/could + V-bare',
        exampleEn: 'If I were you, I would practice shadowing every morning.',
        exampleVi: 'Nếu tôi là bạn, tôi sẽ luyện shadowing mỗi sáng.',
      },
      {
        label: 'Loại 3 (Không có thật ở Quá khứ)',
        structure: 'If + S + had + V3/ed, S + would/could + have + V3/ed',
        exampleEn: 'If they had left earlier, they wouldn\'t have missed the flight.',
        exampleVi: 'Nếu họ rời đi sớm hơn, họ đã không bị lỡ chuyến bay.',
      },
      {
        label: 'Điều kiện Hỗn hợp (Mixed 3-2) & Đảo ngữ bỏ IF',
        structure: 'If + had V3 (quá khứ), S + would V (hiện tại)  ||  Should / Were / Had + S + ...',
        exampleEn: 'Had I learned English seriously in school, I would speak fluently now.',
        exampleVi: 'Giá như hồi đi học tôi học tiếng Anh nghiêm túc, thì giờ tôi đã nói trôi chảy rồi.',
      },
    ],
    usageRules: [
      {
        rule: 'Unless = If ... not (Trừ phi / Nếu không); But for / Without + Noun = Nếu không có... (hay dùng trong loại 2 & 3).',
        exampleEn: 'Without your help, we could not have completed the project on time.',
        exampleVi: 'Nếu không có sự giúp đỡ của bạn, chúng tôi đã không thể hoàn thành dự án đúng hạn.',
      },
    ],
    signalWords: ['Unless = If...not', 'Provided that / As long as', 'Were I you', 'Had + S + V3', 'But for + Noun'],
    referenceTable: {
      title: 'Bảng Tổng Hợp 5 Loại Câu Điều Kiện & Đảo Ngữ',
      headers: ['Loại', 'Mệnh đề IF', 'Mệnh đề chính', 'Đảo ngữ bỏ IF'],
      rows: [
        ['Loại 0 (Chân lý)', 'Present Simple', 'Present Simple', '—'],
        ['Loại 1 (Có thật TL)', 'Present Simple', 'will / can / may + V', 'Should + S + V-bare, ...'],
        ['Loại 2 (Trái HT)', 'Past Simple (were)', 'would / could + V', 'Were + S + (to V), ...'],
        ['Loại 3 (Trái QK)', 'Past Perfect (had V3)', 'would / could + have V3', 'Had + S + V3/ed, ...'],
        ['Hỗn hợp (3 -> 2)', 'Past Perfect (had V3)', 'would + V (now/today)', 'Had + S + V3, S + would V now'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'If I would have enough money, I would buy a house.',
        right: 'If I had enough money, I would buy a house.',
        reason: 'Không bao giờ đặt "would" trong mệnh đề IF của câu điều kiện loại 2/3.',
      },
    ],
    quickDrills: [
      {
        prompt: '___ she known about the traffic jam, she would have taken the subway.',
        options: ['If', 'Should', 'Were', 'Had'],
        answerIndex: 3,
        explanationVi: 'Đảo ngữ câu điều kiện loại 3 (thay cho If she had known) -> Had + S + V3.',
      },
      {
        prompt: 'If I ___ a map with me now, we wouldn\'t be lost.',
        options: ['have', 'had', 'had had', 'would have'],
        answerIndex: 1,
        explanationVi: 'Giả định trái với hiện tại (now) -> Câu điều kiện loại 2 -> Past Simple (had).',
      },
    ],
  },
  {
    id: 'gr-wishes-subjunctive',
    category: 'conditionals_wishes',
    level: 'B1-B2',
    order: 18,
    title: 'Câu Ước (Wish / If only) & Thức Giả Định (Subjunctive Mood)',
    subtitle: 'Diễn đạt mong ước trái thực tế, cấu trúc It\'s high time / Would rather và giả định học thuật C1-C2',
    textbookRef: 'English Grammar in Use – Units 34, 41',
    studyMethod: [
      'Câu ước WISH / IF ONLY lùi thì hệt như Câu điều kiện: Ước cho Hiện tại -> dùng Quá khứ đơn (V2/were); Ước cho Quá khứ (hối tiếc) -> dùng Quá khứ hoàn thành (had V3); Ước cho Tương lai (phàn nàn/mong đổi) -> dùng would/could + V.',
      'Thức Giả định học thuật (Subjunctive): Sau suggest / recommend / insist / demand / it is vital/essential + THAT + S + (should) + V-BARE (luôn nguyên mẫu dù chủ ngữ là he/she/it!).',
    ],
    coreFormulas: [
      {
        label: '3 Dạng Câu Ước (Wish / If only)',
        structure: 'HT: S + wish + S + V2/were  |  QK: S + wish + S + had V3  |  TL: S + wish + S + would/could V',
        exampleEn: 'I wish I spoke English fluently, and I wish I had practiced earlier.',
        exampleVi: 'Tôi ước mình nói tiếng Anh trôi chảy, và ước gì mình đã luyện sớm hơn.',
      },
      {
        label: 'It\'s (high/about) time & Would rather',
        structure: 'It\'s high time + S + V2/ed  ||  S1 + would rather + S2 + V2 (HT) / had V3 (QK)',
        exampleEn: 'It is high time we upgraded our study schedule.',
        exampleVi: 'Đã đến lúc chúng ta nâng cấp lịch học của mình rồi.',
      },
      {
        label: 'Thức Giả Định (Mandative Subjunctive — C1/C2)',
        structure: 'suggest / recommend / insist / demand / essential / vital + that + S + (not) + V-bare',
        exampleEn: 'The committee recommended that every candidate submit the form by Friday.',
        exampleVi: 'Hội đồng kiến nghị rằng mọi thí sinh phải nộp đơn trước thứ Sáu.',
        note: 'Chú ý: "every candidate submit" (không thêm -s!) và phủ định dùng "not submit" (không dùng doesn\'t)',
      },
    ],
    usageRules: [
      {
        rule: 'Không dùng "I wish I would..." cho chính bản thân mình (dùng "could" thay thế: I wish I could fly).',
        exampleEn: 'I wish it would stop raining so we could go outside.',
        exampleVi: 'Tôi ước trời ngừng mưa để chúng ta có thể ra ngoài.',
      },
    ],
    signalWords: ['wish / if only', 'It\'s high time + S + V2', 'would rather + S + V2', 'suggest / insist / vital + that + S + V-bare'],
    referenceTable: {
      title: 'Bảng Tổng Hợp Câu Ước & Thức Giả Định',
      headers: ['Cấu trúc', 'Thời gian', 'Động từ theo sau'],
      rows: [
        ['wish / if only (trái hiện tại)', 'Hiện tại', 'V2/ed (were cho mọi ngôi)'],
        ['wish / if only (tiếc quá khứ)', 'Quá khứ', 'had + V3/ed'],
        ['wish / if only (mong tương lai)', 'Tương lai', 'would / could + V-bare'],
        ['It\'s (high/about) time + S', 'Hiện tại (nhắc nhở)', 'V2/ed (không dùng HTĐ)'],
        ['suggest / demand / essential + that + S', 'Học thuật trang trọng', '(should) + V-bare / (should) be + V3'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'It is essential that he attends the briefing.',
        right: 'It is essential that he attend (hoặc should attend) the briefing.',
        reason: 'Trong thức giả định sau "It is essential that", động từ luôn để nguyên mẫu không chia -s (attend).',
      },
    ],
    quickDrills: [
      {
        prompt: 'The professor insisted that every student ___ the reference book.',
        options: ['reads', 'read', 'is reading', 'has read'],
        answerIndex: 1,
        explanationVi: 'Thức giả định (Subjunctive) sau "insisted that": động từ luôn là nguyên mẫu V-bare (read) cho mọi ngôi.',
      },
      {
        prompt: 'I wish I ___ so much coffee last night; I could barely sleep.',
        options: ['didn\'t drink', 'hadn\'t drunk', 'wouldn\'t drink', 'don\'t drink'],
        answerIndex: 1,
        explanationVi: 'Ước trái với thực tế trong QUÁ KHỨ ("last night") dùng Quá khứ hoàn thành: wish + S + had(n\'t) + V3.',
      },
      {
        prompt: 'It is high time the government ___ stricter cybersecurity laws.',
        options: ['passes', 'passed', 'will pass', 'has passed'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc "It is high time + S + V2/ed" luôn lùi về quá khứ đơn dù mang nghĩa hiện tại/tương lai.',
      },
    ],
  },
  {
    id: 'gr-relative-clauses',
    category: 'clauses_syntax',
    level: 'B1-B2',
    order: 19,
    title: 'Mệnh Đề Quan Hệ (Relative Clauses) & 3 Cách Rút Gọn Chuẩn',
    subtitle: 'Chọn đúng who/whom/which/that/whose/where/when và rút gọn thành V-ing, V3/ed hoặc to-V',
    textbookRef: 'English Grammar in Use – Units 92–97',
    studyMethod: [
      'Phân biệt 2 loại mệnh đề quan hệ: Xác định (không có dấu phẩy, được dùng THAT) và Không xác định (có dấu phẩy bao quanh danh từ riêng / sở hữu / this-that, TUYỆT ĐỐI CẤM dùng THAT).',
      '3 Quy tắc rút gọn mệnh đề quan hệ cực nhanh: Nghĩa Chủ động -> bỏ đại từ + V-ing | Nghĩa Bị động -> bỏ đại từ + V3/ed | Sau "the first / the last / the only / so sánh nhất" -> dùng to V (chủ động) hoặc to be V3 (bị động).',
    ],
    coreFormulas: [
      {
        label: 'Đại từ & Trạng từ quan hệ',
        structure: 'who (người, S/O) | whom (người, O) | which (vật) | whose (+ Noun, sở hữu) | where / when / why',
        exampleEn: 'The engineer whose design won the award works in Berlin.',
        exampleVi: 'Kỹ sư có thiết kế đoạt giải làm việc tại Berlin.',
      },
      {
        label: 'Giới từ + Đại từ quan hệ',
        structure: 'Preposition + whom (người) / which (vật) — KHÔNG dùng "that" sau giới từ',
        exampleEn: 'This is the textbook from which I learned English syntax.',
        exampleVi: 'Đây là cuốn giáo trình mà từ đó tôi đã học cú pháp tiếng Anh.',
      },
      {
        label: '3 Cách Rút gọn Mệnh đề Quan hệ',
        structure: 'Chủ động -> V-ing  |  Bị động -> V3/ed  |  the first/last/only/so sánh nhất -> to V / to be V3',
        exampleEn: 'The students studying in the library read books written in English.',
        exampleVi: 'Các sinh viên đang học trong thư viện đọc những cuốn sách được viết bằng tiếng Anh.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "where" (= in/at/on which, sau đó là S+V đầy đủ) và "which" (làm Chủ ngữ hoặc Tân ngữ trực tiếp của động từ).',
        exampleEn: 'This is the city where I was born (= in which I was born) vs This is the city which attracts millions of tourists.',
        exampleVi: 'Đây là thành phố nơi tôi sinh ra vs Đây là thành phố thu hút hàng triệu du khách.',
      },
    ],
    signalWords: ['who / whom / which / that / whose', 'Dấu phẩy -> CẤM dùng THAT', 'Giới từ + whom/which', 'the first/only + to V', 'V-ing (chủ động) / V3 (bị động)'],
    referenceTable: {
      title: 'Bảng Rút Gọn Mệnh Đề Quan Hệ Chuẩn',
      headers: ['Dạng đầy đủ', 'Dạng rút gọn', 'Ví dụ'],
      rows: [
        ['Chủ động (who/which + V)', 'V-ing', 'The girl who is sitting there -> The girl sitting there'],
        ['Bị động (who/which + be + V3)', 'V3/ed', 'The report which was sent -> The report sent'],
        ['Sau the first/last/only/superlative', 'to V / to be V3', 'He was the first person to arrive.'],
        ['Cụm giới từ / Tính từ', 'Bỏ who/which + be', 'The book on the desk is mine.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Hanoi, that is the capital of Vietnam, has a rich history.',
        right: 'Hanoi, which is the capital of Vietnam, has a rich history.',
        reason: 'Mệnh đề quan hệ không xác định (sau dấu phẩy) không bao giờ dùng "that".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Neil Armstrong was the first human ___ on the Moon.',
        options: ['walking', 'walked', 'to walk', 'who walking'],
        answerIndex: 2,
        explanationVi: 'Sau số thứ tự "the first" rút gọn mệnh đề quan hệ chủ động bằng "to V" (to walk).',
      },
      {
        prompt: 'The museum ___ we visited last weekend was designed by a famous architect.',
        options: ['where', 'which', 'what', 'whose'],
        answerIndex: 1,
        explanationVi: 'Động từ "visited" thiếu tân ngữ trực tiếp (visited the museum) nên phải dùng đại từ quan hệ "which" (không dùng where).',
      },
    ],
  },
  {
    id: 'gr-noun-adverb-clauses',
    category: 'clauses_syntax',
    level: 'B1-B2',
    order: 20,
    title: 'Mệnh Đề Danh Từ, Mệnh Đề Trạng Ngữ & Mệnh Đề Phân Từ (Participle Clauses)',
    subtitle: 'Cấu trúc So...that vs Such...that, Too...to vs Enough và rút gọn câu đồng chủ ngữ nâng band viết C1',
    textbookRef: 'Oxford Practice Grammar & Cambridge Grammar (C1)',
    studyMethod: [
      'Mệnh đề Danh từ (What/That/Whether + S + V) đóng vai trò như 1 danh từ khổng lồ làm Chủ ngữ (chia V số ít!) hoặc Tân ngữ: "What you practice daily determines your fluency."',
      'Mệnh đề Phân từ (Participle Clauses) chỉ được rút gọn khi HAI MỆNH ĐỀ CÓ CÙNG CHỦ NGỮ: Chủ động -> V-ing / Having V3 (xảy ra trước); Bị động -> V3/ed / Having been V3.',
    ],
    coreFormulas: [
      {
        label: 'Mệnh đề Danh từ (Noun Clauses)',
        structure: 'That / What / Whether / Wh- + S + V (+ V_chính số ít)',
        exampleEn: 'Whether we finish early depends on how well we collaborate.',
        exampleVi: 'Việc chúng ta có xong sớm hay không phụ thuộc vào mức độ phối hợp tốt ra sao.',
      },
      {
        label: 'Cấu trúc Kết quả (So...that vs Such...that)',
        structure: 'so + Adj/Adv + that + S + V  ||  such + (a/an) + Adj + Noun + that + S + V',
        exampleEn: 'It was such a clear explanation that everyone understood immediately.',
        exampleVi: 'Đó là một lời giải thích rõ ràng đến mức mọi người hiểu ngay lập tức.',
      },
      {
        label: 'Too...to vs Enough...to',
        structure: 'too + Adj/Adv + (for sb) + to V  ||  Adj/Adv + enough + to V  |  enough + Noun + to V',
        exampleEn: 'She is experienced enough to lead the entire engineering team.',
        exampleVi: 'Cô ấy đủ kinh nghiệm để dẫn dắt toàn bộ đội kỹ sư.',
        note: 'Chú ý vị trí ENOUGH: đứng SAU Tính từ/Trạng từ, nhưng đứng TRƯỚC Danh từ',
      },
      {
        label: 'Mệnh đề Phân từ (Participle Clauses — C1)',
        structure: 'V-ing / Having V3 (chủ động)  |  V3/ed (bị động), S + V (cùng chủ ngữ)',
        exampleEn: 'Having reviewed all twelve tenses, he scored 100% on the mock test.',
        exampleVi: 'Sau khi đã ôn xong toàn bộ 12 thì, anh ấy đạt 100% ở bài thi thử.',
      },
    ],
    usageRules: [
      {
        rule: 'Tránh lỗi Dangling Participle (lệch chủ ngữ): Chủ ngữ của mệnh đề chính phải chính là chủ thể thực hiện hành động của V-ing / V3 ở đầu câu.',
        exampleEn: 'Built in 1911, the Hanoi Opera House remains an iconic landmark.',
        exampleVi: 'Được xây dựng năm 1911, Nhà hát Lớn Hà Nội vẫn là biểu tượng nổi tiếng.',
      },
    ],
    signalWords: ['so + Adj + that', 'such + (a/an) Adj N + that', 'Adj + enough', 'enough + Noun', 'Having + V3, S + V'],
    referenceTable: {
      title: 'Phân Biệt So...that / Such...that / Too...to / Enough',
      headers: ['Cấu trúc', 'Từ đứng ngay sau', 'Ví dụ chuẩn'],
      rows: [
        ['so ... that', 'Adj / Adv / many / much / few / little', 'The test was so hard that nobody passed.'],
        ['such ... that', '(a/an) + Adj + Noun', 'It was such a hard test that nobody passed.'],
        ['too ... to', 'Adj / Adv (nghĩa phủ định: quá... không thể)', 'He is too young to drive a car.'],
        ['... enough to', 'Adj/Adv + enough | enough + Noun', 'He is old enough to drive; he has enough money.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'He is enough tall to reach the top shelf.',
        right: 'He is tall enough to reach the top shelf.',
        reason: '"enough" đứng SAU tính từ/trạng từ (tall enough) và chỉ đứng TRƯỚC danh từ (enough time).',
      },
    ],
    quickDrills: [
      {
        prompt: '___ all the instructions carefully, she began assembling the robot.',
        options: ['Read', 'Having read', 'To reading', 'Being read'],
        answerIndex: 1,
        explanationVi: 'Hai mệnh đề cùng chủ ngữ "she", hành động đọc hướng dẫn xảy ra xong TRƯỚC khi lắp ráp (chủ động) -> Having read.',
      },
      {
        prompt: '___ from space, the Earth looks like a vibrant blue marble.',
        options: ['Seeing', 'Seen', 'Having seen', 'To see'],
        answerIndex: 1,
        explanationVi: 'Chủ ngữ "the Earth" mang nghĩa BỊ ĐỘNG (được nhìn từ vũ trụ) -> dùng phân từ quá khứ "Seen".',
      },
      {
        prompt: '___ makes this framework stand out is its zero-config developer experience.',
        options: ['That', 'Which', 'What', 'Who'],
        answerIndex: 2,
        explanationVi: 'Mệnh đề danh từ làm chủ ngữ mang nghĩa "điều mà / thứ mà" dùng "What" (= the thing that).',
      },
    ],
  },
  {
    id: 'gr-inversion-emphasis',
    category: 'clauses_syntax',
    level: 'C1-C2',
    order: 21,
    title: 'Câu Đảo Ngữ (Inversion) & Câu Chẻ Nhấn Mạnh (Cleft Sentences)',
    subtitle: '10 cấu trúc đảo ngữ phủ định đầu câu (Never, Hardly...when, No sooner...than, Not only) và câu chẻ It is...that',
    textbookRef: 'Cambridge Grammar for IELTS & Advanced Grammar in Use',
    studyMethod: [
      'Quy tắc vàng của Đảo ngữ phủ định: Hễ đưa Trạng từ mang nghĩa phủ định/hạn chế (Never, Rarely, Seldom, Little, Not only, Hardly, No sooner, Only after/when/by) lên ĐẦU CÂU, phần mệnh đề chính lập tức đảo trợ động từ như câu hỏi: Trạng từ phủ định + Aux (do/did/have/had/modal) + S + V.',
      'Nhớ cặp liên từ cứng không bao giờ tách rời: Hardly / Scarcely ... WHEN ...; No sooner ... THAN ... (Vừa mới ... thì ...).',
    ],
    coreFormulas: [
      {
        label: 'Đảo ngữ với Trạng từ phủ định đầu câu',
        structure: 'Never / Rarely / Seldom / Little / Under no circumstances + Aux + S + V',
        exampleEn: 'Never have I seen such a well-structured grammar studio.',
        exampleVi: 'Chưa bao giờ tôi thấy một hệ thống ngữ pháp có cấu trúc tốt như vậy.',
      },
      {
        label: 'Đảo ngữ Vừa mới... thì... (Hardly / No sooner)',
        structure: 'Hardly/Scarcely + had + S + V3 + when + S + V2  ||  No sooner + had + S + V3 + than + S + V2',
        exampleEn: 'No sooner had the bell rung than the students rushed out.',
        exampleVi: 'Chuông vừa mới reo thì các học sinh đã ùa ra ngoài.',
      },
      {
        label: 'Đảo ngữ Not only... but also & Only after/when',
        structure: 'Not only + Aux + S + V, but S + also + V  ||  Only after + clause/N + Aux + S + V',
        exampleEn: 'Only after practicing for months did she realize how logical grammar is.',
        exampleVi: 'Chỉ sau nhiều tháng luyện tập cô ấy mới nhận ra ngữ pháp logic đến nhường nào.',
        note: 'Với Only after / Only when / Only if: Đảo ngữ nằm ở MỆNH ĐỀ CHÍNH phía sau!',
      },
      {
        label: 'Câu Chẻ Nhấn Mạnh (Cleft Sentences)',
        structure: 'It is / was + [Thành phần nhấn mạnh] + that / who + ...',
        exampleEn: 'It was consistent daily practice that helped him reach C1.',
        exampleVi: 'Chính sự luyện tập đều đặn mỗi ngày đã giúp anh ấy đạt trình độ C1.',
      },
    ],
    usageRules: [
      {
        rule: 'Đảo ngữ với So / Such ở đầu câu: "So + Adj + be + S + that ..." và "Such + be + Noun + that ...".',
        exampleEn: 'So compelling was his argument that everyone agreed immediately.',
        exampleVi: 'Lập luận của anh ấy thuyết phục đến mức mọi người đồng ý ngay lập tức.',
      },
    ],
    signalWords: ['Never / Seldom / Rarely', 'Not only ... but also', 'Hardly ... when', 'No sooner ... than', 'Only after / Only by', 'It is/was ... that'],
    referenceTable: {
      title: 'Bảng 8 Cấu Trúc Đảo Ngữ C1-C2 Hay Dùng Nhất',
      headers: ['Từ kích hoạt đầu câu', 'Cấu trúc đảo ngữ', 'Nghĩa tiếng Việt'],
      rows: [
        ['Never / Rarely / Seldom / Little', '+ Aux + S + V', 'Chưa bao giờ / Hiếm khi / Ít khi'],
        ['Not only ... but also', 'Not only + Aux + S + V, but S also V', 'Không những... mà còn...'],
        ['Hardly / Scarcely ... when', 'Hardly + had + S + V3 + when + S + V2', 'Vừa mới... thì...'],
        ['No sooner ... than', 'No sooner + had + S + V3 + than + S + V2', 'Vừa mới... thì...'],
        ['Only after / Only when / Only if', '+ Mệnh đề phụ + Aux + S + V (đảo ở vế sau)', 'Chỉ sau khi / Chỉ khi... mới...'],
        ['Not until + Mốc/Mệnh đề', '+ Aux + S + V (đảo ở vế sau)', 'Mãi cho đến khi... mới...'],
        ['Under no circumstances / At no time', '+ Aux + S + V', 'Trong bất kỳ hoàn cảnh nào cũng không'],
        ['So + Adj / Such + be', 'So + Adj + be + S + that ...', 'Quá... đến mức mà...'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'No sooner had he arrived when it started to rain.',
        right: 'No sooner had he arrived than it started to rain.',
        reason: '"No sooner" luôn đi với "than" (vì sooner là so sánh hơn); chỉ "Hardly / Scarcely" mới đi với "when".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Not only ___ the exam, but she also won the top scholarship.',
        options: ['she passed', 'did she pass', 'she did pass', 'passed she'],
        answerIndex: 1,
        explanationVi: '"Not only" đứng đầu câu bắt buộc đảo trợ động từ quá khứ đơn lên trước chủ ngữ -> did she pass.',
      },
      {
        prompt: 'No sooner had we deployed the hotfix ___ traffic returned to normal.',
        options: ['when', 'than', 'then', 'that'],
        answerIndex: 1,
        explanationVi: 'Cặp đảo ngữ cứng: No sooner + had + S + V3 + THAN + S + V2 (vừa mới... thì...).',
      },
      {
        prompt: 'Little ___ that the small side project would attract millions of users.',
        options: ['they knew', 'did they know', 'knew they', 'had they know'],
        answerIndex: 1,
        explanationVi: 'Trạng từ mang nghĩa phủ định "Little" đứng đầu câu kích hoạt đảo ngữ: Little + did + S + V0.',
      },
    ],
  },
  {
    id: 'gr-questions-tags',
    category: 'clauses_syntax',
    level: 'A1-A2',
    order: 22,
    title: 'Các Loại Câu Hỏi, Câu Hỏi Đuôi (Tag Questions) & Câu Cảm Thán',
    subtitle: 'Quy tắc vế trước khẳng định -> đuôi phủ định, 10 ngoại lệ Câu hỏi đuôi và câu cảm thán What / How',
    textbookRef: 'English Grammar in Use – Units 49–52',
    studyMethod: [
      'Quy tắc cốt lõi Câu hỏi đuôi (Tag Questions): Vế trước KHẲNG ĐỊNH (+) -> Đuôi PHỦ ĐỊNH (-); Vế trước PHỦ ĐỊNH (-) -> Đuôi KHẲNG ĐỊNH (+). Luôn dùng ĐẠI TỪ NHÂN XƯNG (he, she, it, they) ở phần đuôi, không lặp lại danh từ.',
      'Chú ý các từ mang nghĩa phủ định ngầm (seldom, rarely, hardly, never, little, few, nobody, nothing): Vế trước có các từ này được coi là PHỦ ĐỊNH -> phần đuôi phải ở KHẲNG ĐỊNH!',
    ],
    coreFormulas: [
      {
        label: 'Câu hỏi đuôi cơ bản (Tag Questions)',
        structure: 'S + V (+), Aux + n\'t + pronoun?  ||  S + Aux + not + V (-), Aux + pronoun?',
        exampleEn: 'She speaks English fluently, doesn\'t she?',
        exampleVi: 'Cô ấy nói tiếng Anh trôi chảy, phải không?',
      },
      {
        label: 'Câu hỏi gián tiếp lịch sự (Embedded Questions)',
        structure: 'Could you tell me / Do you know + Wh-word / if + S + V (không đảo ngữ)?',
        exampleEn: 'Could you tell me what time the library closes?',
        exampleVi: 'Bạn có thể cho tôi biết mấy giờ thư viện đóng cửa không?',
      },
      {
        label: 'Câu Cảm thán (Exclamations)',
        structure: 'What + (a/an) + Adj + Noun (+ S + V)!  ||  How + Adj/Adv + S + V!',
        exampleEn: 'What an inspiring lesson this is! / How clearly she explains grammar!',
        exampleVi: 'Thật là một bài học truyền cảm hứng! / Cô ấy giảng ngữ pháp rõ ràng biết bao!',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt Câu hỏi chủ ngữ (Who called you? — không mượn do/does/did) và Câu hỏi tân ngữ (Who did you call?).',
        exampleEn: 'Who wrote this textbook? — Raymond Murphy did.',
        exampleVi: 'Ai đã viết cuốn giáo trình này? — Raymond Murphy.',
      },
    ],
    signalWords: ['I am -> aren\'t I?', 'Let\'s -> shall we?', 'Mệnh lệnh -> will you?', 'Nobody -> they', 'Nothing -> it', 'What + (a/an) Adj N!'],
    referenceTable: {
      title: 'Bảng 8 Trường Hợp Đặc Biệt Của Câu Hỏi Đuôi',
      headers: ['Vế đầu câu', 'Phần đuôi chuẩn', 'Ví dụ'],
      rows: [
        ['I am ... (khẳng định)', 'aren\'t I?', 'I am right, aren\'t I?'],
        ['Let\'s + V ... (rủ rê)', 'shall we?', 'Let\'s review the tenses, shall we?'],
        ['Câu mệnh lệnh (Open / Don\'t...)', 'will you?', 'Close the door, will you?'],
        ['Everyone / Someone / Nobody / Everybody', 'dùng đại từ THEY', 'Nobody called, did they?'],
        ['Nothing / Everything / Something', 'dùng đại từ IT', 'Nothing is impossible, is it?'],
        ['This / That (chỉ vật)', 'dùng đại từ IT', 'That is your book, isn\'t it?'],
        ['There is / There are', 'isn\'t there / aren\'t there?', 'There are 12 tenses, aren\'t there?'],
        ['I think / believe + S2 + V2', 'chia đuôi theo S2 + V2', 'I think she will pass, won\'t she?'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I am on time today, amn\'t I?',
        right: 'I am on time today, aren\'t I?',
        reason: 'Không tồn tại dạng viết tắt "amn\'t I"; dạng chuẩn của "I am" ở câu hỏi đuôi là "aren\'t I?".',
      },
      {
        wrong: 'He rarely makes mistakes, doesn\'t he?',
        right: 'He rarely makes mistakes, does he?',
        reason: '"rarely" đã mang nghĩa phủ định nên phần đuôi phải là khẳng định (does he?).',
      },
    ],
    quickDrills: [
      {
        prompt: 'Let\'s practice this grammar dialogue together, ___?',
        options: ['will we', 'shall we', 'don\'t we', 'aren\'t we'],
        answerIndex: 1,
        explanationVi: 'Câu rủ rê bắt đầu bằng "Let\'s..." luôn có câu hỏi đuôi cố định là "shall we?".',
      },
      {
        prompt: 'Nobody has solved that riddle yet, ___?',
        options: ['hasn\'t they', 'have they', 'has he', 'haven\'t they'],
        answerIndex: 1,
        explanationVi: '"Nobody" mang nghĩa phủ định (nên đuôi khẳng định) và đại từ thay thế trong tag question là "they" -> have they?',
      },
    ],
  },
];
