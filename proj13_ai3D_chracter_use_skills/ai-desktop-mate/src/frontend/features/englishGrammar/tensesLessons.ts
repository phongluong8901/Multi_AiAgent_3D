/**
 * Study Methodology Roadmap & Complete 12 English Tenses + Sequence of Tenses (5 Modules).
 * Strictly zero emojis.
 */

import type { GrammarLessonItem } from './types';

export const TENSES_AND_ROADMAP_LESSONS: GrammarLessonItem[] = [
  {
    id: 'gr-roadmap-method',
    category: 'roadmap',
    level: 'A1-A2',
    order: 1,
    title: 'Phương Pháp & Lộ Trình Học Ngữ Pháp Chuẩn (A1 -> C2)',
    subtitle: 'Xây nền tư duy ngữ pháp gốc theo hệ thống trục Thời gian + Từ loại + Cấu trúc câu (Murphy / Oxford)',
    textbookRef: 'English Grammar in Use (Murphy) & Oxford Practice Grammar',
    studyMethod: [
      'Bước 1 (Khung câu SVO): Mọi câu tiếng Anh chuẩn đều xoay quanh khung Subject (Chủ ngữ) + Verb (Động từ chính) + Object/Complement (Tân ngữ/Bổ ngữ). Không bao giờ dịch từng từ từ tiếng Việt sang.',
      'Bước 2 (Ngôi & Từ loại trước, Thì sau): Nắm chắc 3 ngôi (I/you/he-she-it/we/they), 7 loại đại từ, danh từ đếm được/không đếm được, mạo từ a/an/the và trật tự tính từ OSASCOMP trước khi ghép câu dài.',
      'Bước 3 (Học 12 Thì theo Ma trận 3 Thời × 4 Thể): Thay vì học thuộc lòng 12 công thức rời rạc, chỉ cần hiểu 3 Thời (Quá khứ – Hiện tại – Tương lai) kết hợp 4 Thể (Đơn – Tiếp diễn [be + V-ing] – Hoàn thành [have + V3] – Hoàn thành tiếp diễn [have been + V-ing]).',
      'Bước 4 (Biến đổi & Mở rộng câu): Khi đã vững 12 thì, học nhóm biến đổi câu (Bị động, Gián tiếp, Điều kiện, Câu ước) và nhóm nối câu (Mệnh đề quan hệ, Mệnh đề danh từ/trạng ngữ, Đảo ngữ).',
      'Bước 5 (Vòng lặp 3 chạm: Đọc hiểu -> Nghe mẫu -> Làm 3 câu Drill + Đặt 2 câu của chính mình): Mỗi chuyên đề chỉ cần 15–20 phút nhưng phải đọc to câu ví dụ để não hình thành phản xạ tự nhiên.',
    ],
    coreFormulas: [
      {
        label: 'Khung câu chuẩn SVO (Cốt lõi)',
        structure: 'S + V (chia theo ngôi & thì) + O + Manner + Place + Time',
        exampleEn: 'She writes reports carefully in the office every morning.',
        exampleVi: 'Cô ấy viết báo cáo cẩn thận tại văn phòng mỗi sáng.',
        note: 'Thứ tự cuối câu thường là cách thức, nơi chốn rồi thời gian. Đích đến thường theo sát động từ di chuyển.',
      },
      {
        label: 'Câu với Động từ nối (Linking Verb)',
        structure: 'S + be / seem / become / feel / look + Adjective / Noun',
        exampleEn: 'This grammar roadmap looks very clear and practical.',
        exampleVi: 'Lộ trình ngữ pháp này trông rất rõ ràng và thực tế.',
        note: 'Sau động từ nối dùng Tính từ, không dùng Trạng từ',
      },
      {
        label: 'Cấu trúc Câu hỏi chuẩn (QUASM)',
        structure: '(Question Word) + Auxiliary (do/be/have/modal) + S + Main Verb?',
        exampleEn: 'Why did you choose this study method?',
        exampleVi: 'Tại sao bạn lại chọn phương pháp học này?',
        note: 'Luôn đảo trợ động từ lên trước chủ ngữ trừ câu hỏi chủ ngữ',
      },
    ],
    usageRules: [
      {
        rule: 'Trong mệnh đề trần thuật độc lập thường có một động từ hữu hạn. Ở She has left, has mang thì, còn left là phân từ.',
        exampleEn: 'He is very tired today.',
        exampleVi: 'Hôm nay anh ấy rất mệt. (Không được bỏ "is" như tiếng Việt)',
      },
      {
        rule: 'Học theo cụm chức năng (Chunks) thay vì tách rời từng từ đơn lẻ.',
        exampleEn: 'I am looking forward to hearing from you.',
        exampleVi: 'Tôi rất mong nhận được hồi âm từ bạn.',
      },
    ],
    signalWords: ['S + V + O', 'M-P-T Order', 'QUASM', '3 Thời × 4 Thể', 'Active Recall'],
    referenceTable: {
      title: 'Lộ trình 8 tuần làm chủ toàn bộ Ngữ pháp Tiếng Anh (A1 -> C2)',
      headers: ['Giai đoạn', 'Mục tiêu CEFR', 'Trọng tâm chuyên đề', 'Kết quả đầu ra'],
      rows: [
        ['Tuần 1–2', 'A1 – A2', 'Ngôi, 7 loại Đại từ, Danh từ, Mạo từ a/an/the, Tính từ OSASCOMP, Trạng từ', 'Đặt câu đơn chuẩn xác 100%, không sai chia ngôi & mạo từ'],
        ['Tuần 3–4', 'A2 – B1', 'Toàn bộ 12 Thì tiếng Anh (3×4), Phối hợp thì, So sánh, Giới từ AT/ON/IN', 'Kể chuyện quá khứ, mô tả hiện tại và kế hoạch tương lai trôi chảy'],
        ['Tuần 5–6', 'B1 – B2', 'Modal Verbs, V-ing/To-V, Hòa hợp chủ–vị (SVA), Câu Bị động, Câu Gián tiếp', 'Viết email công việc, bài luận IELTS Task 1 & 2 mạch lạc'],
        ['Tuần 7–8', 'B2 – C2', 'Câu Điều kiện 0-1-2-3-Hỗn hợp, Câu Ước, Giả định, Mệnh đề Quan hệ, Đảo ngữ', 'Đạt độ chính xác học thuật cao, đọc hiểu tài liệu chuyên ngành'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She very smart and hardworking.',
        right: 'She is very smart and hardworking.',
        reason: 'Khi tính từ mô tả chủ ngữ trong câu này, cần động từ nối. Ngoài be, có thể dùng seem hoặc feel tùy nghĩa.',
      },
      {
        wrong: 'I go to school by bus every days.',
        right: 'I go to school by bus every day.',
        reason: 'Every đi với danh từ đếm được số ít. To school nêu đích đến ngay sau go. Có thể đưa Every day lên đầu câu.',
      },
    ],
    quickDrills: [
      {
        prompt: 'Chọn câu đúng trật tự chuẩn tiếng Anh (SVO + M-P-T):',
        options: [
          'He speaks very well English at home.',
          'He speaks English very well at home every day.',
          'He every day speaks English at home very well.',
          'He speaks at home English very well.',
        ],
        answerIndex: 1,
        explanationVi: 'Tân ngữ (English) đứng ngay sau động từ (speaks), tiếp theo là M (very well) -> P (at home) -> T (every day).',
      },
      {
        prompt: 'Trong ma trận 12 thì tiếng Anh, thể Hoàn thành (Perfect) luôn có cấu trúc cốt lõi nào?',
        options: ['be + V-ing', 'have/has/had + V3/ed', 'do/does/did + V-bare', 'will + V-bare'],
        answerIndex: 1,
        explanationVi: 'Mọi thì Hoàn thành đều xây dựng từ trợ động từ HAVE (chia theo thời) + Quá khứ phân từ V3/ed.',
      },
    ],
  },
  {
    id: 'gr-tenses-present',
    category: 'tenses',
    level: 'A1-A2',
    order: 2,
    title: '4 Thì Hiện Tại (Simple, Continuous, Perfect, Perfect Continuous)',
    subtitle: 'Phân biệt bản chất thói quen, đang diễn ra, kết quả tới hiện tại và quá trình kéo dài',
    textbookRef: 'English Grammar in Use – Units 1–14',
    studyMethod: [
      'Phân biệt theo 4 góc nhìn tại mốc HIỆN TẠI: Đơn (sự thật/lặp lại) | Tiếp diễn (đang xảy ra ngay lúc nói) | Hoàn thành (đã làm xong, còn kết quả tới hiện tại) | Hoàn thành tiếp diễn (bắt đầu từ quá khứ và VẪN ĐANG tiếp tục liên tục).',
      'Nhớ quy tắc State Verbs (Động từ trạng thái: know, believe, love, hate, want, own, understand, seem) KHÔNG chia ở thể tiếp diễn.',
    ],
    coreFormulas: [
      {
        label: '1. Hiện tại đơn (Present Simple)',
        structure: '(+) S + V(s/es)  |  (-) S + do/does + not + V-bare  |  (?) Do/Does + S + V-bare?',
        exampleEn: 'Water boils at 100 degrees Celsius, and she studies English every evening.',
        exampleVi: 'Nước sôi ở 100 độ C, và cô ấy học tiếng Anh mỗi tối.',
        note: 'Ngôi thứ 3 số ít (He/She/It) thêm -s/-es (tận cùng o, s, x, z, ch, sh thêm -es)',
      },
      {
        label: '2. Hiện tại tiếp diễn (Present Continuous)',
        structure: '(+) S + am/is/are + V-ing  |  (-) S + am/is/are + not + V-ing  |  (?) Am/Is/Are + S + V-ing?',
        exampleEn: 'Listen! The teacher is explaining the passive voice right now.',
        exampleVi: 'Nghe kìa! Giáo viên đang giảng về câu bị động ngay lúc này.',
        note: 'Cũng dùng cho kế hoạch cá nhân đã chốt lịch ở tương lai gần',
      },
      {
        label: '3. Hiện tại hoàn thành (Present Perfect)',
        structure: '(+) S + have/has + V3/ed  |  (-) S + have/has + not + V3/ed  |  (?) Have/Has + S + V3/ed?',
        exampleEn: 'I have already finished three chapters of Murphy grammar.',
        exampleVi: 'Tôi đã hoàn thành xong ba chương sách ngữ pháp Murphy rồi.',
        note: 'Nhấn mạnh KẾT QUẢ hoặc TRẢI NGHIỆM, không nêu mốc thời gian quá khứ cụ thể',
      },
      {
        label: '4. Hiện tại hoàn thành tiếp diễn (Present Perfect Continuous)',
        structure: '(+) S + have/has + been + V-ing  |  (-) S + have/has + not + been + V-ing',
        exampleEn: 'She has been practicing pronunciation for two hours without stopping.',
        exampleVi: 'Cô ấy đã luyện phát âm liên tục suốt hai tiếng đồng hồ rồi.',
        note: 'Nhấn mạnh TÍNH LIÊN TỤC của hành động kéo dài tới hiện tại',
      },
    ],
    usageRules: [
      {
        rule: 'Hiện tại đơn dùng cho chân lý, thói quen và lịch trình cố định (tàu xe, chuyến bay, thời khóa biểu).',
        exampleEn: 'The train to Hanoi leaves at 7:30 a.m. tomorrow.',
        exampleVi: 'Chuyến tàu đi Hà Nội khởi hành lúc 7:30 sáng mai.',
      },
      {
        rule: 'Hiện tại tiếp diễn + always diễn tả sự phàn nàn về thói quen lặp lại gây khó chịu.',
        exampleEn: 'He is always forgetting his keys!',
        exampleVi: 'Anh ta lúc nào cũng quên chìa khóa!',
      },
      {
        rule: 'Phân biệt Since + mốc thời gian vs For + khoảng thời gian trong Hiện tại hoàn thành.',
        exampleEn: 'We have lived here since 2020 (for six years).',
        exampleVi: 'Chúng tôi đã sống ở đây từ năm 2020 (được 6 năm).',
      },
    ],
    signalWords: ['always / usually / every day', 'now / at the moment / Look!', 'already / just / yet / ever / never', 'since + mốc / for + khoảng', 'so far / recently / all morning'],
    referenceTable: {
      title: 'Đối chiếu 4 Thì Hiện Tại',
      headers: ['Thì', 'Công thức gốc', 'Trọng tâm ý nghĩa', 'Ví dụ điển hình'],
      rows: [
        ['Present Simple', 'V(s/es) / do-does', 'Thói quen, chân lý, lịch trình', 'She works at a bank.'],
        ['Present Continuous', 'am/is/are + V-ing', 'Đang xảy ra lúc nói, tạm thời', 'She is working right now.'],
        ['Present Perfect', 'have/has + V3/ed', 'Kết quả, trải nghiệm, chưa chấm dứt', 'She has written 5 reports today.'],
        ['Present Perf. Cont.', 'have/has been + V-ing', 'Quá trình liên tục từ quá khứ tới nay', 'She has been writing all morning.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I am knowing the answer now.',
        right: 'I know the answer now.',
        reason: '"know" là động từ trạng thái (State Verb), không chia ở thể tiếp diễn.',
      },
      {
        wrong: 'I have seen him yesterday.',
        right: 'I saw him yesterday.',
        reason: 'Có mốc thời gian quá khứ xác định (yesterday) phải dùng Quá khứ đơn, không dùng Hiện tại hoàn thành.',
      },
    ],
    quickDrills: [
      {
        prompt: 'She ___ in London since she graduated in 2021.',
        options: ['lives', 'is living', 'has lived', 'lived'],
        answerIndex: 2,
        explanationVi: 'Có "since + mốc quá khứ (2021)" diễn tả hành động kéo dài tới hiện tại -> Hiện tại hoàn thành (has lived).',
      },
      {
        prompt: 'Why are your hands so dirty? — I ___ my bike all afternoon.',
        options: ['repair', 'have been repairing', 'repaired', 'am repair'],
        answerIndex: 1,
        explanationVi: 'Hành động kéo dài liên tục suốt buổi chiều (all afternoon) để lại dấu vết ở hiện tại -> Present Perfect Continuous.',
      },
      {
        prompt: 'Water ___ at 0 degrees Celsius.',
        options: ['is freezing', 'freezes', 'has frozen', 'freeze'],
        answerIndex: 1,
        explanationVi: 'Chân lý khoa học luôn đúng và chủ ngữ "Water" không đếm được (số ít) -> Hiện tại đơn (freezes).',
      },
    ],
  },
  {
    id: 'gr-tenses-past',
    category: 'tenses',
    level: 'A1-A2',
    order: 3,
    title: '4 Thì Quá Khứ (Simple, Continuous, Perfect, Perfect Continuous)',
    subtitle: 'Làm chủ trục thời gian quá khứ, hành động chen ngang và tiền quá khứ (Quá khứ của quá khứ)',
    textbookRef: 'English Grammar in Use – Units 5, 6, 15, 16, 18',
    studyMethod: [
      'Hãy vẽ một trục thời gian có 2 mốc quá khứ: Hành động xảy ra XONG TRƯỚC một mốc quá khứ dùng Quá khứ hoàn thành (had + V3); hành động ĐANG DIỄN RA tại mốc quá khứ dùng Quá khứ tiếp diễn (was/were + V-ing); hành động CHEN NGANG hoặc kể chuỗi sự việc dùng Quá khứ đơn (V2/ed).',
      'Ghi nhớ quy tắc phát âm đuôi -ed: /ɪd/ sau âm /t, d/ (wanted, needed); /t/ sau âm vô thanh /p, k, f, s, ʃ, tʃ/ (worked, washed); /d/ cho các âm hữu thanh còn lại (played, lived).',
    ],
    coreFormulas: [
      {
        label: '1. Quá khứ đơn (Past Simple)',
        structure: '(+) S + V2/ed  |  (-) S + did not + V-bare  |  (?) Did + S + V-bare?',
        exampleEn: 'We visited Da Nang last summer and took many photos.',
        exampleVi: 'Chúng tôi đã thăm Đà Nẵng mùa hè năm ngoái và chụp nhiều ảnh.',
        note: 'To be quá khứ: I/He/She/It + was; You/We/They + were',
      },
      {
        label: '2. Quá khứ tiếp diễn (Past Continuous)',
        structure: '(+) S + was/were + V-ing  |  (-) S + was/were + not + V-ing',
        exampleEn: 'At 8 p.m. last night, I was reviewing English tenses when you called.',
        exampleVi: 'Lúc 8 giờ tối qua, tôi đang ôn các thì tiếng Anh thì bạn gọi.',
        note: 'Hành động đang diễn ra (Past Cont.) bị hành động ngắn chen vào (Past Simple)',
      },
      {
        label: '3. Quá khứ hoàn thành (Past Perfect)',
        structure: '(+) S + had + V3/ed  |  (-) S + had not (hadn\'t) + V3/ed',
        exampleEn: 'By the time we arrived at the station, the train had already left.',
        exampleVi: 'Vào lúc chúng tôi tới ga, tàu đã rời đi trước đó rồi.',
        note: 'Diễn tả hành động "tiền quá khứ" (xảy ra trước 1 hành động quá khứ khác)',
      },
      {
        label: '4. Quá khứ hoàn thành tiếp diễn (Past Perfect Continuous)',
        structure: '(+) S + had + been + V-ing',
        exampleEn: 'He was exhausted because he had been running for over an hour.',
        exampleVi: 'Anh ấy kiệt sức vì trước đó đã chạy liên tục hơn một tiếng.',
        note: 'Nhấn mạnh quá trình kéo dài trước 1 mốc thời gian trong quá khứ',
      },
      {
        label: 'Thói quen quá khứ (Used to vs Be used to)',
        structure: 'S + used to + V-bare (đã từng)  |  S + be/get used to + V-ing/N (quen với)',
        exampleEn: 'I used to hate grammar, but now I am used to practicing it daily.',
        exampleVi: 'Tôi từng ghét ngữ pháp, nhưng giờ tôi đã quen luyện tập nó hàng ngày.',
      },
    ],
    usageRules: [
      {
        rule: 'Hai hành động xảy ra song song cùng lúc trong quá khứ dùng Past Continuous nối bằng "while".',
        exampleEn: 'While I was cooking dinner, my sister was listening to a podcast.',
        exampleVi: 'Trong khi tôi đang nấu bữa tối, em gái tôi đang nghe podcast.',
      },
      {
        rule: 'Before + Quá khứ đơn, Quá khứ hoàn thành; After + Quá khứ hoàn thành, Quá khứ đơn.',
        exampleEn: 'After she had checked every sentence, she submitted the essay.',
        exampleVi: 'Sau khi kiểm tra kỹ từng câu, cô ấy mới nộp bài luận.',
      },
    ],
    signalWords: ['yesterday / last week / ... ago / in 2019', 'at 8 p.m. yesterday / while / when', 'before / after / by the time / already (trong ngữ cảnh quá khứ)', 'for ... before + QKĐ'],
    referenceTable: {
      title: 'Đối chiếu 4 Thì Quá Khứ',
      headers: ['Thì', 'Công thức', 'Quan hệ thời gian', 'Ví dụ'],
      rows: [
        ['Past Simple', 'V2/ed (did)', 'Xảy ra & chấm dứt ở quá khứ', 'He left at 6 p.m.'],
        ['Past Continuous', 'was/were + V-ing', 'Đang diễn ra tại 1 thời điểm quá khứ', 'He was leaving when I arrived.'],
        ['Past Perfect', 'had + V3/ed', 'Hoàn tất TRƯỚC 1 mốc quá khứ', 'He had left before I arrived.'],
        ['Past Perf. Cont.', 'had been + V-ing', 'Kéo dài liên tục TRƯỚC 1 mốc quá khứ', 'He had been waiting for 2 hours.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Did you went to the meeting yesterday?',
        right: 'Did you go to the meeting yesterday?',
        reason: 'Khi đã mượn trợ động từ "did", động từ chính phải trả về nguyên mẫu không chia (go).',
      },
      {
        wrong: 'I am used to wake up early.',
        right: 'I am used to waking up early.',
        reason: '"be used to" (quen với) đi với V-ing/Danh từ; chỉ "used to" (đã từng) mới đi với V-bare.',
      },
    ],
    quickDrills: [
      {
        prompt: 'When I opened the door, I realized someone ___ my laptop.',
        options: ['steals', 'stole', 'had stolen', 'was stealing'],
        answerIndex: 2,
        explanationVi: 'Hành động lấy cắp xảy ra TRƯỚC thời điểm mở cửa nhận ra (quá khứ đơn) -> Quá khứ hoàn thành (had stolen).',
      },
      {
        prompt: 'What ___ at 9 p.m. last night when the power went out?',
        options: ['did you do', 'were you doing', 'had you done', 'are you doing'],
        answerIndex: 1,
        explanationVi: 'Hành động đang diễn ra tại thời điểm xác định trong quá khứ (9 p.m. last night) -> Past Continuous.',
      },
    ],
  },
  {
    id: 'gr-tenses-future',
    category: 'tenses',
    level: 'B1-B2',
    order: 4,
    title: '4 Thì Tương Lai & Phân Biệt Will / Be Going To',
    subtitle: 'Chọn đúng sắc thái tương lai: quyết định tức thời, dự định có kế hoạch, đang diễn ra hay hoàn tất trước mốc',
    textbookRef: 'English Grammar in Use – Units 19–24',
    studyMethod: [
      'Đừng dùng "will" cho mọi câu tương lai! Phân biệt 4 sắc thái: Quyết định ngay lúc nói / lời hứa / dự đoán cảm tính -> WILL | Dự định sẵn hoặc dự đoán có bằng chứng trước mắt -> BE GOING TO | Đã hẹn/mua vé chắc chắn -> PRESENT CONTINUOUS | Lịch trình tàu xe cố định -> PRESENT SIMPLE.',
      'Ghi nhớ "By + mốc tương lai" (by next Friday, by 2030) là dấu hiệu vàng của Tương lai hoàn thành (will have + V3).',
    ],
    coreFormulas: [
      {
        label: '1. Tương lai đơn (Future Simple)',
        structure: '(+) S + will + V-bare  |  (-) S + will not (won\'t) + V-bare  |  (?) Will + S + V-bare?',
        exampleEn: 'It is cold in here. I will close the window for you.',
        exampleVi: 'Trong này lạnh quá. Tôi sẽ đóng cửa sổ giúp bạn.',
        note: 'Quyết định tức thời tại thời điểm nói, lời hứa, lời đề nghị',
      },
      {
        label: '2. Tương lai gần (Be going to)',
        structure: 'S + am/is/are + going to + V-bare',
        exampleEn: 'Look at those dark clouds! It is going to rain soon.',
        exampleVi: 'Nhìn những đám mây đen kia kìa! Trời sắp mưa rồi.',
        note: 'Dự định có kế hoạch từ trước hoặc dự đoán có căn cứ rõ ràng',
      },
      {
        label: '3. Tương lai tiếp diễn (Future Continuous)',
        structure: 'S + will + be + V-ing',
        exampleEn: 'At 10 a.m. tomorrow, we will be presenting our project to the client.',
        exampleVi: 'Vào lúc 10 giờ sáng mai, chúng tôi sẽ đang thuyết trình dự án với khách hàng.',
        note: 'Hành động đang diễn ra tại 1 thời điểm cụ thể trong tương lai',
      },
      {
        label: '4. Tương lai hoàn thành (Future Perfect)',
        structure: 'S + will + have + V3/ed',
        exampleEn: 'By next month, she will have completed all 22 grammar modules.',
        exampleVi: 'Trước tháng tới, cô ấy sẽ đã hoàn thành toàn bộ 22 chuyên đề ngữ pháp.',
        note: 'Hoàn tất trước 1 mốc thời gian hoặc hành động khác trong tương lai',
      },
      {
        label: '5. Tương lai hoàn thành tiếp diễn (Future Perfect Continuous)',
        structure: 'S + will + have + been + V-ing',
        exampleEn: 'By December, I will have been working at this company for five years.',
        exampleVi: 'Tính đến tháng 12, tôi sẽ đã làm việc liên tục ở công ty này được 5 năm.',
      },
    ],
    usageRules: [
      {
        rule: 'Trong mệnh đề thời gian (when, as soon as, before, after, until) chỉ tương lai: KHÔNG dùng "will", phải dùng Hiện tại đơn hoặc Hiện tại hoàn thành.',
        exampleEn: 'I will call you as soon as I arrive at the airport.',
        exampleVi: 'Tôi sẽ gọi bạn ngay khi tôi tới sân bay. (Không nói: as soon as I will arrive)',
      },
    ],
    signalWords: ['tomorrow / next week / soon / I think / probably', 'at this time tomorrow / at 9 a.m. next Monday', 'by + mốc tương lai / by the time + HTĐ', 'by ... for + khoảng thời gian'],
    referenceTable: {
      title: 'Phân biệt Will – Be going to – Present Continuous – Future Perfect',
      headers: ['Dạng', 'Dùng khi nào', 'Ví dụ chuẩn'],
      rows: [
        ['will + V', 'Quyết định tức thời, lời hứa, dự đoán không căn cứ', 'I think Vietnam will win.'],
        ['be going to + V', 'Kế hoạch có ý định sẵn, dự đoán có dấu hiệu rõ', 'Look out! You are going to fall!'],
        ['be + V-ing', 'Lịch hẹn cá nhân đã sắp xếp cố định (có giờ/địa điểm)', 'I am meeting John at 6 p.m.'],
        ['will be + V-ing', 'Đang diễn ra tại 1 thời điểm cụ thể ở tương lai', 'At 8 p.m. tonight I will be studying.'],
        ['will have + V3', 'Sẽ hoàn tất TRƯỚC 1 mốc tương lai', 'By 2028 I will have graduated.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'When I will finish work, I will text you.',
        right: 'When I finish work, I will text you.',
        reason: 'Mệnh đề trạng ngữ chỉ thời gian bắt đầu bằng when/until/before/after/as soon as không chia "will".',
      },
    ],
    quickDrills: [
      {
        prompt: 'By the time you get home tonight, I ___ dinner.',
        options: ['cook', 'will cook', 'will have cooked', 'am cooking'],
        answerIndex: 2,
        explanationVi: 'Cấu trúc "By the time + Hiện tại đơn, Tương lai hoàn thành (will have + V3)".',
      },
      {
        prompt: 'Don\'t call me between 8 and 9 p.m. tomorrow; I ___ an online exam.',
        options: ['will take', 'will be taking', 'take', 'have taken'],
        answerIndex: 1,
        explanationVi: 'Hành động sẽ ĐANG diễn ra trong một khoảng thời gian cụ thể ở tương lai -> Future Continuous.',
      },
    ],
  },
  {
    id: 'gr-tenses-matrix-sequence',
    category: 'tenses',
    level: 'B1-B2',
    order: 5,
    title: 'Ma Trận 12 Thì & Quy Tắc Phối Hợp Thì (Sequence of Tenses)',
    subtitle: 'Toàn cảnh 12 thì trong 1 bảng chuẩn và 8 công thức phối hợp thì hay ra nhất trong đề thi',
    textbookRef: 'Oxford Practice Grammar & Cambridge Grammar of English',
    studyMethod: [
      'Luôn kiểm tra "Tính đồng bộ thời gian": Quá khứ đi với Quá khứ; Hiện tại đi với Hiện tại hoặc Tương lai. Tránh ghép Quá khứ đơn với Tương lai đơn trong cùng mệnh đề thời gian.',
      'Thuộc lòng 4 liên từ vàng: SINCE (HTHT + since + QKĐ), BY THE TIME (QKĐ -> QKHT; HTĐ -> TLHT), WHILE (song song hoặc đang diễn ra thì chen ngang), BEFORE/AFTER.',
    ],
    coreFormulas: [
      {
        label: 'Phối hợp với SINCE',
        structure: 'S + have/has + V3/ed + since + S + V2/ed (Quá khứ đơn)',
        exampleEn: 'She has improved dramatically since she started reading English books.',
        exampleVi: 'Cô ấy tiến bộ vượt bậc kể từ khi bắt đầu đọc sách tiếng Anh.',
      },
      {
        label: 'Phối hợp với WHEN (Chen ngang vs Nối tiếp)',
        structure: 'When + QKĐ, QKTD (chen ngang)  |  When + QKĐ, QKĐ (nối tiếp)  |  When + QKĐ, QKHT (đã xong trước)',
        exampleEn: 'When the phone rang, I was taking a shower.',
        exampleVi: 'Khi điện thoại reo, tôi đang tắm.',
      },
      {
        label: 'Phối hợp với BY THE TIME',
        structure: 'By the time + QKĐ, QKHT  |  By the time + HTĐ, TLHT',
        exampleEn: 'By the time the ambulance arrived, the driver had already regained consciousness.',
        exampleVi: 'Khi xe cứu thương tới, tài xế đã tỉnh lại trước đó rồi.',
      },
      {
        label: 'Phối hợp với UNTIL / AS SOON AS',
        structure: 'TLĐ (hoặc Mệnh lệnh) + until / as soon as + HTĐ (hoặc HTHT)',
        exampleEn: 'Wait here until the rain stops.',
        exampleVi: 'Hãy đợi ở đây cho đến khi trời tạnh mưa.',
      },
    ],
    usageRules: [
      {
        rule: 'Hai sự việc xảy ra liên tiếp nhau trong quá khứ (A xong rồi tới B ngay lập tức) cùng chia Quá khứ đơn.',
        exampleEn: 'He stood up, picked up his bag, and walked out of the room.',
        exampleVi: 'Anh ấy đứng dậy, cầm túi và bước ra khỏi phòng.',
      },
    ],
    signalWords: ['since', 'while', 'when', 'before', 'after', 'by the time', 'as soon as', 'until / till'],
    referenceTable: {
      title: 'Ma trận 12 Thì Tiếng Anh (3 Thời × 4 Thể)',
      headers: ['Thể \\ Thời', 'Quá khứ (Past)', 'Hiện tại (Present)', 'Tương lai (Future)'],
      rows: [
        ['Đơn (Simple)', 'V2/ed (did)', 'V(s/es) (do/does)', 'will + V-bare'],
        ['Tiếp diễn (Continuous)', 'was/were + V-ing', 'am/is/are + V-ing', 'will be + V-ing'],
        ['Hoàn thành (Perfect)', 'had + V3/ed', 'have/has + V3/ed', 'will have + V3/ed'],
        ['Hoàn thành TD (Perf. Cont.)', 'had been + V-ing', 'have/has been + V-ing', 'will have been + V-ing'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I know him since we were children.',
        right: 'I have known him since we were children.',
        reason: 'Know diễn tả trạng thái kéo dài từ thời thơ ấu đến nay nên dùng have known. Nếu nhìn từ mốc quá khứ, có thể dùng had known. Since chỉ nguyên nhân lại không áp dụng quy tắc này.',
      },
    ],
    quickDrills: [
      {
        prompt: 'We ___ each other since we ___ university in 2018.',
        options: ['haven\'t met / left', 'didn\'t meet / left', 'haven\'t met / have left', 'don\'t meet / leave'],
        answerIndex: 0,
        explanationVi: 'Công thức chuẩn: Hiện tại hoàn thành (haven\'t met) + since + Quá khứ đơn (left).',
      },
      {
        prompt: 'After he ___ his homework, he went out to play football.',
        options: ['finishes', 'had finished', 'has finished', 'will finish'],
        answerIndex: 1,
        explanationVi: 'After + Quá khứ hoàn thành (had finished), Quá khứ đơn (went out).',
      },
    ],
  },
];
