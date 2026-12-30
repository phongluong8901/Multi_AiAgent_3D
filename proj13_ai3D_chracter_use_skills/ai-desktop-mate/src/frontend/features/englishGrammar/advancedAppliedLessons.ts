/**
 * Advanced Applied English Grammar, Pronunciation (IPA), Phrasal Verbs,
 * Word Formation, Collocations, Causative, IELTS Academic Cohesion & Pragmatics (Lessons 23 - 30).
 * Strictly zero emojis.
 */

import type { GrammarLessonItem } from './types';

export const ADVANCED_APPLIED_GRAMMAR_LESSONS: GrammarLessonItem[] = [
  {
    id: 'gr-ipa-pronunciation',
    category: 'pronunciation_vocab',
    level: 'A1-A2',
    order: 23,
    title: 'Bảng Phiên Âm Quốc Tế IPA 44 Âm, Trọng Âm Từ & Đuôi -s/-es, -ed',
    subtitle: 'Phân biệt nguyên âm ngắn/dài, phụ âm hữu thanh/vô thanh, quy tắc nhấn trọng âm và phát âm đuôi chuẩn Cambridge',
    textbookRef: 'English Pronunciation in Use (Cambridge) · Units 1–28',
    studyMethod: [
      'Đặt nhẹ 2 ngón tay lên cổ họng để phân biệt phụ âm hữu thanh (rung cổ họng: /b, d, g, v, z, ð/) và vô thanh (không rung: /p, t, k, f, s, θ/).',
      'Bấm trực tiếp từng ký hiệu trên Bảng IPA Tương Tác ngay bên dưới để nghe mẫu và nhại theo từng cặp âm tối thiểu (ship /ʃɪp/ vs sheep /ʃiːp/).',
      'Học thuộc 3 nhóm phát âm đuôi -ed và -s/-es theo đúng nguyên lý đồng hóa hữu thanh – vô thanh (không học vẹt câu thần chú sai ngữ âm).',
    ],
    coreFormulas: [
      {
        label: 'Quy tắc phát âm đuôi -ed (3 cách)',
        structure: '/ɪd/ sau /t, d/  |  /t/ sau vô thanh /p, k, f, s, ʃ, tʃ/  |  /d/ sau các âm hữu thanh & nguyên âm còn lại',
        exampleEn: 'wanted /ˈwɒn.tɪd/ • watched /wɒtʃt/ • played /pleɪd/',
        exampleVi: 'muốn • đã xem • đã chơi',
        note: 'Ngoại lệ tính từ đọc /ɪd/: naked, wicked, learned (uyên bác), aged (cao tuổi), beloved.',
      },
      {
        label: 'Quy tắc phát âm đuôi -s / -es (3 cách)',
        structure: '/ɪz/ sau âm xuýt /s, z, ʃ, ʒ, tʃ, dʒ/  |  /s/ sau vô thanh /p, t, k, f, θ/  |  /z/ sau hữu thanh & nguyên âm còn lại',
        exampleEn: 'watches /ˈwɒtʃ.ɪz/ • stops /stɒps/ • runs /rʌnz/',
        exampleVi: 'đồng hồ / xem • dừng lại • chạy',
        note: 'Kiểm tra âm cuối của phiên âm IPA, KHÔNG nhìn chữ cái cuối (ví dụ: laughs kết thúc bằng /f/ nên đọc /lɑːfs/).',
      },
      {
        label: 'Quy tắc Trọng âm từ 2 âm tiết (N/Adj vs Verb)',
        structure: 'Danh từ & Tính từ 2 âm tiết -> thường nhấn âm 1  |  Động từ 2 âm tiết -> thường nhấn âm 2',
        exampleEn: 'PREsent (món quà, N) vs preSENT (trình bày, V); REcord (N) vs reCORD (V)',
        exampleVi: 'Danh từ nhấn âm đầu, động từ nhấn âm hai',
        note: 'Ngoại lệ hay thi: maCHINE, hoTEL, adVICE (N nhấn âm 2); VIsit, OPen, HAPpen (V nhấn âm 1).',
      },
      {
        label: 'Hậu tố quyết định Trọng âm (rơi ngay trước hậu tố)',
        structure: '-tion, -sion, -ic, -ial, -ity -> trọng âm rơi vào âm tiết NGAY TRƯỚC hậu tố',
        exampleEn: 'in-for-MA-tion • e-co-NO-mic • u-ni-VER-si-ty',
        exampleVi: 'thông tin • thuộc kinh tế • đại học',
        note: 'Các hậu tố -ee, -eer, -ese, -ique, -oo nhận trọng âm CHÍNH NÓ (employEE, engiNEER, VietnaMESE).',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt Nguyên âm ngắn và Nguyên âm dài (dấu hai chấm "ː"): kéo dài hơi và giữ căng khẩu hình giúp tránh nhầm nghĩa hoàn toàn.',
        exampleEn: 'Please sit in this seat and leave your live demo running.',
        exampleVi: 'Xin mời ngồi vào chiếc ghế này và để bản trình diễn trực tiếp chạy.',
      },
      {
        rule: 'Nối âm (Linking Consonant to Vowel): khi từ trước kết thúc bằng phụ âm và từ sau bắt đầu bằng nguyên âm, nối liền chúng trong 1 hơi.',
        exampleEn: 'Turn_it_off right_away and pick_up_a cup_of tea.',
        exampleVi: 'Tắt nó đi ngay lập tức và lấy một tách trà.',
      },
      {
        rule: 'Âm Schwa /ə/ (âm yếu phổ biến nhất tiếng Anh): mọi nguyên âm không mang trọng âm thường rút gọn nhẹ về /ə/ để tạo nhịp điệu tự nhiên.',
        exampleEn: 'a-BOUT /əˈbaʊt/ • ba-NA-na /bəˈnɑː.nə/ • pro-BLEM /ˈprɒb.ləm/',
        exampleVi: 'về • quả chuối • vấn đề',
      },
    ],
    signalWords: ['IPA 44 âm', '/ɪd/ - /t/ - /d/', '/ɪz/ - /s/ - /z/', '-tion/-ic nhấn trước nó', '-ee/-eer nhấn chính nó', 'Schwa /ə/'],
    referenceTable: {
      title: 'Bảng So Sánh 3 Nhóm Đuôi -ed & -s/-es Chuẩn Thi THPT QG / IELTS',
      headers: ['Đuôi', 'Âm cuối gốc (IPA)', 'Cách đọc', 'Ví dụ chuẩn'],
      rows: [
        ['-ed (Nhóm 1)', '/t/, /d/', '/ɪd/', 'needed, decided, wanted, started'],
        ['-ed (Nhóm 2)', '/p, k, f, s, ʃ, tʃ, θ/', '/t/', 'stopped, worked, laughed, washed, watched'],
        ['-ed (Nhóm 3)', 'Các âm hữu thanh & nguyên âm', '/d/', 'played, lived, called, cleaned, used'],
        ['-s/-es (Nhóm 1)', '/s, z, ʃ, ʒ, tʃ, dʒ/', '/ɪz/', 'boxes, buses, washes, changes, judges'],
        ['-s/-es (Nhóm 2)', '/p, t, k, f, θ/', '/s/', 'books, stops, cats, roofs, myths'],
        ['-s/-es (Nhóm 3)', 'Các âm hữu thanh & nguyên âm', '/z/', 'bags, dogs, plays, pens, dreams'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Đọc "laughed" là /lɑːfɪd/ hoặc "worked" là /wɜːkɪd/',
        right: 'laughed /lɑːft/ • worked /wɜːkt/',
        reason: 'Đuôi -ed chỉ đọc thêm 1 âm tiết /ɪd/ khi âm cuối gốc là /t/ hoặc /d/; mọi trường hợp khác chỉ bật nhẹ /t/ hoặc /d/.',
      },
      {
        wrong: 'Bỏ quên phụ âm cuối (ending sounds): đọc "like, life, line, light" giống hệt nhau',
        right: 'Phát âm rõ /k/, /f/, /n/, /t/ ở cuối mỗi từ',
        reason: 'Trong tiếng Anh, phụ âm cuối mang thông tin phân biệt nghĩa từ và thì ngữ pháp (work vs worked, book vs books).',
      },
      {
        wrong: 'Nhấn trọng âm bằng nhau ở mọi âm tiết kiểu tiếng Việt',
        right: 'Nhấn cao giọng, dài và rõ hơn vào đúng âm mang dấu phẩy trên (ˈ) trong phiên âm IPA',
        reason: 'Tiếng Anh là ngôn ngữ nhịp trọng âm (stress-timed); sai trọng âm khiến người bản xứ rất khó nhận diện từ.',
      },
    ],
    quickDrills: [
      {
        prompt: 'Từ nào có phần gạch chân đuôi -ed phát âm KHÁC các từ còn lại?',
        options: ['wanted', 'decided', 'started', 'watched'],
        answerIndex: 3,
        explanationVi: '"watched" kết thúc bằng âm vô thanh /tʃ/ nên đọc là /t/; 3 từ còn lại kết thúc bằng /t, d/ nên đọc là /ɪd/.',
      },
      {
        prompt: 'Từ nào có trọng âm rơi vào âm tiết KHÁC so với các từ còn lại?',
        options: ['economic', 'information', 'engineer', 'university'],
        answerIndex: 2,
        explanationVi: '"engineer" (/ˌen.dʒɪˈnɪər/) nhấn âm cuối (hậu tố -eer); các từ còn lại nhấn âm ngay trước -ic/-tion/-ity (âm thứ 3).',
      },
      {
        prompt: 'Âm cuối của từ "laughs" được phát âm là gì?',
        options: ['/ɪz/', '/z/', '/s/', '/t/'],
        answerIndex: 2,
        explanationVi: '"laugh" kết thúc bằng âm vô thanh /f/ (không nhìn chữ gh), nên thêm -s đọc là /s/ (/lɑːfs/).',
      },
    ],
  },
  {
    id: 'gr-irregular-verbs-master',
    category: 'verbs_modals',
    level: 'A1-A2',
    order: 24,
    title: 'Động Từ Bất Quy Tắc (Irregular Verbs) Phân Nhóm Quy Luật Nhớ Nhanh',
    subtitle: 'Thay vì học thuộc lòng 360 từ rời rạc, gom 90% động từ bất quy tắc vào 5 khuôn âm thanh AAA, ABB, ABC, ABA và i-a-u',
    textbookRef: 'Oxford Practice Grammar · Appendix Irregular Verbs',
    studyMethod: [
      'Đọc thành tiếng bộ 3 cột (V1 - V2 - V3) theo nhịp 3 phách (sing - sang - sung) để não ghi nhớ bằng vần điệu thay vì chữ viết.',
      'Ưu tiên nhớ 5 nhóm quy luật trước: nhóm giữ nguyên 3 cột (AAA), nhóm i-a-u, nhóm -ought/-aught, nhóm đổi nguyên âm giữa (ABB), và nhóm đuôi -en (ABC).',
      'Luyện đặt ngay 1 câu Quá khứ đơn (V2) và 1 câu Hiện tại hoàn thành (have/has + V3) với mỗi động từ hay sai như lie/lay, rise/raise, find/found.',
    ],
    coreFormulas: [
      {
        label: 'Nhóm 1 (AAA): Cả 3 cột giống hệt nhau',
        structure: 'V1 = V2 = V3 (thường kết thúc bằng -t hoặc -d)',
        exampleEn: 'cut - cut - cut • put - put - put • cost - cost - cost • hit - hit - hit',
        exampleVi: 'cắt • đặt • tốn giá • đánh trúng',
        note: 'Đặc biệt: read - read - read viết giống nhau nhưng V2/V3 đọc là /red/ (như màu đỏ)!',
      },
      {
        label: 'Nhóm 2 (i - a - u): Đổi nguyên âm theo vòng tròn',
        structure: 'V1 chứa /ɪ/ -> V2 chứa /æ/ -> V3 chứa /ʌ/',
        exampleEn: 'begin - began - begun • drink - drank - drunk • sing - sang - sung • swim - swam - swum',
        exampleVi: 'bắt đầu • uống • hát • bơi',
      },
      {
        label: 'Nhóm 3 (ABB -ought / -aught): V2 = V3 cực thông dụng',
        structure: 'V2 = V3 kết thúc bằng -ought hoặc -aught (đọc /ɔːt/)',
        exampleEn: 'buy - bought - bought • bring - brought - brought • think - thought - thought • teach - taught - taught',
        exampleVi: 'mua • mang đến • suy nghĩ • dạy học',
      },
      {
        label: 'Nhóm 4 (ABC đuôi -en / -n): V3 thêm -en hoặc -n',
        structure: 'V1 -> V2 (đổi nguyên âm) -> V3 (thêm -en / -n)',
        exampleEn: 'write - wrote - written • speak - spoke - spoken • choose - chose - chosen • drive - drove - driven',
        exampleVi: 'viết • nói • lựa chọn • lái xe',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt bộ ba hay bẫy thi nhất: lie - lay - lain (nằm, nội động từ) vs lay - laid - laid (đặt/để cái gì, ngoại động từ) vs lie - lied - lied (nói dối).',
        exampleEn: 'She lay on the sofa after she had laid her keys on the table.',
        exampleVi: 'Cô ấy nằm lên ghế sofa sau khi đã đặt chìa khóa lên bàn.',
      },
      {
        rule: 'Phân biệt find - found - found (tìm thấy) vs found - founded - founded (thành lập công ty/trường học).',
        exampleEn: 'The company was founded in 2010 and quickly found global customers.',
        exampleVi: 'Công ty được thành lập năm 2010 và nhanh chóng tìm thấy khách hàng toàn cầu.',
      },
      {
        rule: 'Phân biệt fall - fell - fallen (ngã/rơi) vs feel - felt - felt (cảm thấy).',
        exampleEn: 'He fell on the stairs and felt a sharp pain in his ankle.',
        exampleVi: 'Anh ấy bị ngã trên cầu thang và cảm thấy đau nhói ở mắt cá chân.',
      },
    ],
    signalWords: ['AAA (cut/put/cost)', 'i-a-u (sing-sang-sung)', '-ought/-aught', 'lie-lay-lain vs lay-laid-laid', 'find-found vs found-founded'],
    referenceTable: {
      title: 'Bảng 5 Khuôn Quy Luật Nhớ Nhanh Động Từ Bất Quy Tắc Trọng Tâm',
      headers: ['Khuôn quy luật', 'V1 (Nguyên thể)', 'V2 (Quá khứ đơn)', 'V3 (Quá khứ phân từ)'],
      rows: [
        ['AAA (Giữ nguyên)', 'cut / cost / set / let', 'cut / cost / set / let', 'cut / cost / set / let'],
        ['ABA (V1 = V3)', 'come / become / run', 'came / became / ran', 'come / become / run'],
        ['i -> a -> u', 'begin / drink / ring / sink', 'began / drank / rang / sank', 'begun / drunk / rung / sunk'],
        ['ABB (-ought/-aught)', 'bring / buy / catch / teach', 'brought / bought / caught / taught', 'brought / bought / caught / taught'],
        ['ABB (đổi ngắn)', 'keep / sleep / feel / leave', 'kept / slept / felt / left', 'kept / slept / felt / left'],
        ['ABC (-ew / -own)', 'know / grow / throw / fly', 'knew / grew / threw / flew', 'known / grown / thrown / flown'],
        ['ABC (-en)', 'break / speak / take / write', 'broke / spoke / took / wrote', 'broken / spoken / taken / written'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I have went to Da Nang twice. / She has wrote three emails.',
        right: 'I have gone to Da Nang twice. / She has written three emails.',
        reason: 'Sau have/has/had và câu bị động be + V3 BẮT BUỘC dùng cột 3 (V3), không bao giờ dùng cột 2 (V2).',
      },
      {
        wrong: 'The university was found in 1956.',
        right: 'The university was founded in 1956.',
        reason: '"find - found - found" là tìm thấy; "found - founded - founded" mới là thành lập (động từ có quy tắc).',
      },
      {
        wrong: 'It costed me fifty dollars yesterday.',
        right: 'It cost me fifty dollars yesterday.',
        reason: '"cost" thuộc nhóm AAA (cost - cost - cost), không bao giờ thêm -ed.',
      },
    ],
    quickDrills: [
      {
        prompt: 'This tech startup was ______ in 2018 by three former university classmates.',
        options: ['find', 'found', 'founded', 'finding'],
        answerIndex: 2,
        explanationVi: 'Mang nghĩa "được thành lập" phải dùng động từ có quy tắc found -> founded (câu bị động was founded).',
      },
      {
        prompt: 'By the time we arrived, the concert had already ______.',
        options: ['began', 'begin', 'begun', 'begined'],
        answerIndex: 2,
        explanationVi: 'Thì Quá khứ hoàn thành (had + V3): khuôn i-a-u cho begin - began - begun.',
      },
      {
        prompt: 'Yesterday he was exhausted, so he ______ down for an hour.',
        options: ['lied', 'laid', 'lay', 'lain'],
        answerIndex: 2,
        explanationVi: 'Quá khứ đơn (V2) của nội động từ "lie" (nằm xuống) là "lay" (lie - lay - lain).',
      },
    ],
  },
  {
    id: 'gr-phrasal-verbs-core',
    category: 'pronunciation_vocab',
    level: 'B1-B2',
    order: 25,
    title: 'Cụm Động Từ (Phrasal Verbs) Cốt Lõi & Quy Tắc Tách / Không Tách',
    subtitle: 'Làm chủ vị trí tân ngữ đại từ (turn it off vs *turn off it), cụm 3 thành phần và 20 cụm động từ ra thi nhiều nhất',
    textbookRef: 'English Phrasal Verbs in Use (Cambridge) · Units 1–12',
    studyMethod: [
      'Nắm quy tắc vàng về đại từ tân ngữ (it, them, him, her): với cụm động từ TÁCH ĐƯỢC (separable), đại từ BẮT BUỘC đặt ở GIỮA động từ và tiểu từ (turn it off).',
      'Học cụm động từ theo tiểu từ mang nghĩa gợi ý: UP (hoàn tất/tăng: use up, speed up), OFF (ngắt/trì hoãn: put off, call off), OUT (hết/khám phá: run out of, figure out).',
      'Học theo cặp đồng nghĩa học thuật để nâng band IELTS Writing (put off = postpone, come up with = devise, carry out = conduct).',
    ],
    coreFormulas: [
      {
        label: 'Loại 1: Cụm động từ Tách được (Separable)',
        structure: 'V + Particle + Noun  HOẶC  V + Noun + Particle  |  V + Pronoun + Particle (BẮT BUỘC)',
        exampleEn: 'Turn off the light = Turn the light off = Turn it off (KHÔNG viết: Turn off it)',
        exampleVi: 'Tắt đèn đi / Tắt nó đi',
        note: 'Các cụm tách được phổ biến: turn on/off, put off, bring up, figure out, carry out, set up, give up, look up.',
      },
      {
        label: 'Loại 2: Cụm động từ Không tách được (Inseparable)',
        structure: 'V + Preposition + Noun / Pronoun (KHÔNG tách đại từ vào giữa)',
        exampleEn: 'She looks after her younger brother. -> She looks after him.',
        exampleVi: 'Cô ấy chăm sóc em trai mình.',
        note: 'Các cụm không tách được phổ biến: look after, look for, run into, get over, deal with, rely on, go through.',
      },
      {
        label: 'Loại 3: Cụm động từ 3 thành phần (3-Part Phrasal Verbs)',
        structure: 'V + Adverb + Preposition + Object (luôn không tách)',
        exampleEn: 'We cannot put up with this delay any longer. / She came up with a brilliant solution.',
        exampleVi: 'Chúng ta không thể chịu đựng sự trì hoãn này lâu hơn nữa. / Cô ấy nghĩ ra một giải pháp xuất sắc.',
      },
      {
        label: 'Loại 4: Cụm nội động từ (Intransitive — không cần tân ngữ)',
        structure: 'S + V + Particle (không có tân ngữ phía sau)',
        exampleEn: 'The legacy server broke down at midnight, so traffic slowed down.',
        exampleVi: 'Máy chủ cũ bị hỏng lúc nửa đêm nên lưu lượng đã chậm lại.',
      },
    ],
    usageRules: [
      {
        rule: 'Trong IELTS Speaking & giao tiếp công sở, dùng Phrasal Verbs giúp câu tự nhiên; trong IELTS Writing trang trọng, ưu tiên động từ đơn tương đương.',
        exampleEn: 'Speaking: We had to call off the meeting.  |  Writing: The meeting had to be cancelled.',
        exampleVi: 'Nói: Chúng tôi phải hủy cuộc họp. | Viết học thuật: Cuộc họp đã phải bị hủy bỏ.',
      },
      {
        rule: 'Phân biệt nghĩa khác nhau của cùng 1 gốc động từ khi đổi tiểu từ (ví dụ: PUT).',
        exampleEn: 'put off (hoãn) • put out (dập lửa) • put up with (chịu đựng) • put forward (đề xuất)',
        exampleVi: 'Chỉ đổi 1 tiểu từ phía sau là nghĩa thay đổi hoàn toàn.',
      },
      {
        rule: 'Động từ sau cụm động từ kết thúc bằng giới từ (look forward to, be used to, get round to) BẮT BUỘC chia V-ing.',
        exampleEn: 'I look forward to hearing from you soon.',
        exampleVi: 'Tôi rất mong sớm nhận được hồi âm từ bạn.',
      },
    ],
    signalWords: ['turn it off', 'put off = postpone', 'carry out = conduct', 'put up with = tolerate', 'come up with', 'look forward to + V-ing'],
    referenceTable: {
      title: 'Bảng 12 Cụm Động Từ Vàng Quy Đổi Sang Từ Học Thuật (IELTS / TOEIC)',
      headers: ['Phrasal Verb', 'Từ học thuật tương đương', 'Nghĩa tiếng Việt', 'Tách được?'],
      rows: [
        ['carry out', 'conduct / execute', 'tiến hành (nghiên cứu, kế hoạch)', 'Có'],
        ['put off', 'postpone / delay', 'trì hoãn', 'Có'],
        ['call off', 'cancel', 'hủy bỏ', 'Có'],
        ['figure out', 'determine / solve', 'tìm ra lời giải, hiểu ra', 'Có'],
        ['bring about', 'cause / trigger', 'gây ra, dẫn đến thay đổi', 'Có'],
        ['set up', 'establish / configure', 'thiết lập, thành lập', 'Có'],
        ['come up with', 'devise / propose', 'nảy ra (ý tưởng, giải pháp)', 'Không (3 phần)'],
        ['put up with', 'tolerate / endure', 'chịu đựng', 'Không (3 phần)'],
        ['run out of', 'exhaust / deplete', 'cạn kiệt, hết sạch', 'Không (3 phần)'],
        ['look into', 'investigate / examine', 'điều tra, xem xét kỹ', 'Không'],
        ['get over', 'recover from / overcome', 'vượt qua (bệnh, cú sốc)', 'Không'],
        ['turn down', 'reject / decline', 'từ chối (lời mời, đề nghị)', 'Có'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Please pick up it from the floor. / Turn off it now.',
        right: 'Please pick it up from the floor. / Turn it off now.',
        reason: 'Khi tân ngữ là ĐẠI TỪ (it, them, me, him, her) trong cụm động từ tách được, bắt buộc đặt đại từ ở giữa.',
      },
      {
        wrong: 'I am looking forward to meet you next Monday.',
        right: 'I am looking forward to meeting you next Monday.',
        reason: '"to" trong "look forward to" là giới từ (không phải to-V), nên theo sau bắt buộc là V-ing hoặc danh từ.',
      },
      {
        wrong: 'We need to deal this problem immediately.',
        right: 'We need to deal with this problem immediately.',
        reason: '"deal with" (xử lý) luôn phải đi kèm giới từ "with" trước tân ngữ.',
      },
    ],
    quickDrills: [
      {
        prompt: 'The outdoor launch event had to be ______ due to the sudden storm.',
        options: ['called off', 'carried out', 'looked after', 'turned up'],
        answerIndex: 0,
        explanationVi: '"call off" = cancel (hủy bỏ); sự kiện ngoài trời phải bị hủy vì cơn bão bất ngờ.',
      },
      {
        prompt: 'Your phone is ringing loudly during the lecture. Please ______!',
        options: ['turn off it', 'turn it off', 'turning off it', 'it turn off'],
        answerIndex: 1,
        explanationVi: 'Cụm động từ tách được "turn off" đi với đại từ "it" bắt buộc đặt đại từ ở giữa: "turn it off".',
      },
      {
        prompt: 'The engineering team ______ an innovative caching strategy to halve server costs.',
        options: ['put up with', 'ran out of', 'came up with', 'got over'],
        answerIndex: 2,
        explanationVi: '"come up with" = nghĩ ra / đề xuất (ý tưởng, chiến lược sáng tạo).',
      },
    ],
  },
  {
    id: 'gr-word-formation',
    category: 'pronunciation_vocab',
    level: 'B1-B2',
    order: 26,
    title: 'Cấu Tạo Từ (Word Formation): Tiền Tố, Hậu Tố & 4 Vị Trí Từ Loại',
    subtitle: 'Nhận diện nhanh Danh – Động – Tính – Trạng qua hậu tố và chọn đúng từ loại trong 3 giây ở đề thi TOEIC / THPT QG',
    textbookRef: 'Oxford Word Skills & Murphy Grammar · Word Building',
    studyMethod: [
      'Xác định TỪ LOẠI cần điền dựa vào từ đứng ngay trước và ngay sau chỗ trống (ví dụ: a/an/the + [Adj] + [Noun]; Adv + Adj/Verb).',
      'Ghi nhớ bảng hậu tố đặc trưng cho 4 từ loại chính: Danh (-tion, -ment, -ity, -ness), Động (-ize, -ify, -ate, -en), Tính (-al, -ive, -ous, -able, -ful), Trạng (-ly).',
      'Cẩn thận các từ "giả dạng trạng từ" thực chất là TÍNH TỪ: friendly, costly, timely, likely, lively, daily, lonely.',
    ],
    coreFormulas: [
      {
        label: 'Vị trí Danh từ (Noun)',
        structure: 'Mạo từ (a/an/the) / Tính từ sở hữu / Giới từ / Lượng từ + (Adj) + NOUN',
        exampleEn: 'The rapid development of artificial intelligence requires strict regulation.',
        exampleVi: 'Sự phát triển nhanh chóng của trí tuệ nhân tạo đòi hỏi quy định chặt chẽ.',
        note: 'Hậu tố Danh từ: -tion/-sion, -ment, -ity, -ness, -ance/-ence, -ship, -er/-or/-ist.',
      },
      {
        label: 'Vị trí Tính từ (Adjective)',
        structure: 'Be / Linking Verbs (seem, become, feel, remain) + ADJ  |  ADJ + Noun',
        exampleEn: 'The new interface feels remarkably intuitive and responsive.',
        exampleVi: 'Giao diện mới mang lại cảm giác trực quan và phản hồi cực kỳ nhanh nhạy.',
        note: 'Hậu tố Tính từ: -al, -ive, -ous, -ful/-less, -able/-ible, -ic, -ant/-ent.',
      },
      {
        label: 'Vị trí Trạng từ (Adverb)',
        structure: 'V + ADV  |  ADV + ADJ  |  ADV + V3/V-ing  |  ADV, S + V',
        exampleEn: 'The system performs reliably even under extraordinarily heavy loads.',
        exampleVi: 'Hệ thống vận hành đáng tin cậy ngay cả dưới tải cực kỳ lớn.',
      },
      {
        label: 'Tiền tố phủ định & đảo nghĩa (Negative Prefixes)',
        structure: 'un- (phổ biến) | in-/im- (trước m,p) | il- (trước l) | ir- (trước r) | dis- | mis- (sai)',
        exampleEn: 'impossible • illegal • irregular • disagree • misunderstand • unreliable',
        exampleVi: 'bất khả thi • bất hợp pháp • bất quy tắc • không đồng ý • hiểu nhầm • không đáng tin',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt danh từ chỉ NGƯỜI (-er/-or/-ee/-ist) và danh từ chỉ VẬT/QUÁ TRÌNH (-tion/-ment/-ity).',
        exampleEn: 'The employer interviewed ten applicants for the employment opportunity.',
        exampleVi: 'Nhà tuyển dụng đã phỏng vấn mười ứng viên cho cơ hội việc làm.',
      },
      {
        rule: 'Chú ý những tính từ có đuôi -ly (không phải trạng từ) — không dùng trực tiếp để bổ nghĩa động từ thường.',
        exampleEn: 'She greeted us in a friendly way. (KHÔNG viết: *She greeted us friendly)',
        exampleVi: 'Cô ấy chào chúng tôi một cách thân thiện.',
      },
      {
        rule: 'Cặp trạng từ dễ nhầm nghĩa: hard (chăm chỉ) vs hardly (hầu như không); late (muộn) vs lately (gần đây); high (cao) vs highly (rất/đánh giá cao).',
        exampleEn: 'She works hard and is highly respected, so she hardly ever misses a deadline.',
        exampleVi: 'Cô ấy làm việc chăm chỉ và rất được kính trọng, nên hầu như không bao giờ trễ hạn.',
      },
    ],
    signalWords: ['-tion/-ment/-ity (N)', '-ize/-ify/-ate (V)', '-al/-ive/-ous/-able (Adj)', '-ly (Adv)', 'im-/il-/ir-/un-', 'hard vs hardly'],
    referenceTable: {
      title: 'Bảng Chuyển Đổi Gia Đình Từ (Word Family) Chuẩn IELTS / TOEIC',
      headers: ['Verb (Động từ)', 'Noun (Danh từ)', 'Adjective (Tính từ)', 'Adverb (Trạng từ)'],
      rows: [
        ['decide', 'decision', 'decisive', 'decisively'],
        ['create', 'creation / creativity', 'creative', 'creatively'],
        ['analyze', 'analysis / analyst', 'analytical', 'analytically'],
        ['succeed', 'success', 'successful', 'successfully'],
        ['rely (on)', 'reliability', 'reliable', 'reliably'],
        ['economy -> economize', 'economy / economics', 'economic / economical', 'economically'],
        ['vary', 'variety / variation', 'various / variable', 'variously'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'We need an economic car to save fuel.',
        right: 'We need an economical car to save fuel.',
        reason: '"economic" = thuộc về nền kinh tế (economic growth); "economical" = tiết kiệm chi phí/nhiên liệu.',
      },
      {
        wrong: 'He studied hardly all semester to pass the exam.',
        right: 'He studied hard all semester to pass the exam.',
        reason: '"hardly" mang nghĩa phủ định (hầu như KHÔNG); trạng từ của chăm chỉ vẫn là "hard".',
      },
      {
        wrong: 'The decision was completely success.',
        right: 'The decision was completely successful. (hoặc: a complete success)',
        reason: 'Sau trạng từ "completely" cần một TÍNH TỪ ("successful"), không dùng danh từ trần "success".',
      },
    ],
    quickDrills: [
      {
        prompt: 'The software update brought a ______ improvement in battery life.',
        options: ['signify', 'significance', 'significant', 'significantly'],
        answerIndex: 2,
        explanationVi: 'Giữa mạo từ "a" và danh từ "improvement" cần một TÍNH TỪ bổ nghĩa -> "significant".',
      },
      {
        prompt: 'Hybrid vehicles are much more ______ than traditional SUVs for daily commuting.',
        options: ['economic', 'economical', 'economy', 'economize'],
        answerIndex: 1,
        explanationVi: 'Nghĩa "tiết kiệm nhiên liệu/chi phí" phải dùng tính từ "economical" (không dùng economic).',
      },
      {
        prompt: 'Because of the heavy fog, the pilot could ______ see the runway.',
        options: ['hard', 'hardly', 'hardness', 'harden'],
        answerIndex: 1,
        explanationVi: 'Sương mù dày đặc khiến phi công "hầu như không thể" thấy đường băng -> dùng trạng từ phủ định "hardly".',
      },
    ],
  },
  {
    id: 'gr-collocations-idioms',
    category: 'pronunciation_vocab',
    level: 'B1-B2',
    order: 27,
    title: 'Collocations Kinh Điển (Make / Do / Take / Have / Get) & Idioms Giao Tiếp',
    subtitle: 'Kết hợp từ tự nhiên như người bản xứ — chìa khóa đạt tiêu chí Lexical Resource 7.5+ trong IELTS Speaking & Writing',
    textbookRef: 'English Collocations in Use (Cambridge) · Units 1–18',
    studyMethod: [
      'Tuyệt đối không dịch từng chữ tiếng Việt sang tiếng Anh (tránh *do a mistake, *open the light, *heavy rain -> đúng là make a mistake, turn on the light, heavy rain).',
      'Phân biệt cốt lõi MAKE (tạo ra kết quả mới: make a decision, make progress) vs DO (thực hiện hành động/nhiệm vụ: do research, do homework, do business).',
      'Khi học 1 danh từ mới, luôn học kèm 1 động từ + 1 tính từ hay đi chung với nó (ví dụ: strike a balance, pose a threat, strong coffee, heavy traffic).',
    ],
    coreFormulas: [
      {
        label: 'MAKE vs DO (Cặp bẫy kinh điển nhất)',
        structure: 'MAKE + kết quả/lựa chọn (decision, mistake, effort, progress)  |  DO + công việc/nhiệm vụ (research, harm, business, favor)',
        exampleEn: 'We did extensive research before making a final decision.',
        exampleVi: 'Chúng tôi đã thực hiện nghiên cứu sâu rộng trước khi đưa ra quyết định cuối cùng.',
      },
      {
        label: 'TAKE / PAY / CATCH / KEEP Collocations',
        structure: 'take responsibility / take advantage of / pay attention / catch sight of / keep in mind',
        exampleEn: 'Please keep in mind that you should take full advantage of automated tests.',
        exampleVi: 'Xin hãy ghi nhớ rằng bạn nên tận dụng tối đa các bài kiểm thử tự động.',
      },
      {
        label: 'Collocations Học thuật IELTS (Verb + Noun)',
        structure: 'pose a threat • bridge the gap • strike a balance • address an issue • allocate resources',
        exampleEn: 'Policymakers must strike a balance between innovation and data privacy.',
        exampleVi: 'Các nhà hoạch định chính sách phải đạt được sự cân bằng giữa đổi mới và quyền riêng tư dữ liệu.',
      },
      {
        label: 'Idioms Giao tiếp & Công sở tự nhiên',
        structure: 'on the same page • cut corners • a blessing in disguise • break the ice • hit the nail on the head',
        exampleEn: 'Let us have a quick standup so everyone is on the same page before we ship.',
        exampleVi: 'Hãy họp nhanh để mọi người cùng hiểu thống nhất trước khi phát hành.',
      },
    ],
    usageRules: [
      {
        rule: 'Tính từ đi với danh từ theo thói quen cố định: dùng "heavy rain/traffic" (KHÔNG dùng *strong rain), dùng "strong coffee/argument" (KHÔNG dùng *heavy coffee).',
        exampleEn: 'Heavy rain caused heavy traffic, so I needed a cup of strong coffee.',
        exampleVi: 'Mưa lớn gây kẹt xe nặng, nên tôi cần một tách cà phê đậm.',
      },
      {
        rule: 'Trong IELTS Writing Task 2, dùng Academic Collocations (pose a risk, exert pressure, raise awareness), tránh lạm dụng Idioms quá suồng sã như "raining cats and dogs".',
        exampleEn: 'Public campaigns play a pivotal role in raising environmental awareness.',
        exampleVi: 'Các chiến dịch cộng đồng đóng vai trò then chốt trong việc nâng cao nhận thức môi trường.',
      },
      {
        rule: 'Phân biệt "pay a visit / pay attention / pay a compliment" (đều dùng PAY dù không liên quan tiền bạc).',
        exampleEn: 'Pay close attention to edge cases when reviewing pull requests.',
        exampleVi: 'Hãy chú ý kỹ các trường hợp biên khi rà soát mã nguồn.',
      },
    ],
    signalWords: ['make a decision/mistake', 'do research/harm', 'heavy rain/traffic', 'strong coffee', 'strike a balance', 'pose a threat'],
    referenceTable: {
      title: 'Bảng So Sánh Nhanh MAKE – DO – TAKE – PAY – HAVE',
      headers: ['Động từ', 'Cụm Collocations chuẩn', 'Nghĩa tiếng Việt'],
      rows: [
        ['MAKE', 'a decision, a mistake, progress, an effort, sense, a profit', 'quyết định, mắc lỗi, tiến bộ, nỗ lực, có lý, sinh lời'],
        ['DO', 'research, business, harm/good, a favor, homework, your best', 'nghiên cứu, kinh doanh, gây hại/lợi, giúp đỡ, làm hết sức'],
        ['TAKE', 'measures, action, responsibility, into account, part in', 'thực hiện biện pháp, chịu trách nhiệm, cân nhắc, tham gia'],
        ['PAY', 'attention to, a visit, a tribute, a fine, a compliment', 'chú ý đến, ghé thăm, tưởng nhớ, nộp phạt, khen ngợi'],
        ['POSE / RAISE', 'pose a threat/risk/challenge; raise awareness/funds/questions', 'đặt ra mối đe dọa; nâng cao nhận thức / gây quỹ'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I made a lot of research and did many mistakes.',
        right: 'I did a lot of research and made many mistakes.',
        reason: 'Bị đảo ngược hoàn toàn: research đi với DO, còn mistakes đi với MAKE.',
      },
      {
        wrong: 'Big rain and strong traffic made us late.',
        right: 'Heavy rain and heavy traffic made us late.',
        reason: 'Cả mưa lớn và giao thông đông đúc đều kết hợp tự nhiên với tính từ "heavy".',
      },
      {
        wrong: 'We must take a decision quickly.',
        right: 'We must make a decision quickly.',
        reason: 'Collocation chuẩn phổ biến nhất trong cả Anh-Anh và Anh-Mỹ là "make a decision".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Before launching the drug, scientists had to ______ years of clinical research.',
        options: ['make', 'do', 'take', 'pay'],
        answerIndex: 1,
        explanationVi: 'Collocation chuẩn: "do research" (hoặc conduct research), không dùng make research.',
      },
      {
        prompt: 'Unregulated plastic waste ______ a serious threat to marine ecosystems.',
        options: ['does', 'makes', 'poses', 'catches'],
        answerIndex: 2,
        explanationVi: 'Cụm học thuật kinh điển: "pose a threat/risk to sth" (đặt ra mối đe dọa cho...).',
      },
      {
        prompt: 'We should not ______ on security testing just to meet a tight deadline.',
        options: ['cut corners', 'break the ice', 'call it a day', 'pull a leg'],
        answerIndex: 0,
        explanationVi: '"cut corners" = làm tắt, cắt xén quy trình để tiết kiệm thời gian/chi phí nhưng làm giảm chất lượng.',
      },
    ],
  },
  {
    id: 'gr-causative-structures',
    category: 'passive_reported',
    level: 'B1-B2',
    order: 28,
    title: 'Thể Nhờ Bảo (Causative: Have/Get sth done, Make/Let/Help) & Giả Chủ Ngữ',
    subtitle: 'Phân biệt chủ động vs bị động trong cấu trúc nhờ vả, bắt buộc (make/let) và cấu trúc It is + adj + (for/of sb) + to V',
    textbookRef: 'English Grammar in Use (Murphy) · Units 46, 55 & 98',
    studyMethod: [
      'Kiểm tra xem tân ngữ sau HAVE/GET là NGƯỜI (chủ động) hay VẬT (bị động): "have someone DO" (V0) vs "get someone TO DO" (to-V), còn với VẬT cả hai đều dùng V3 ("have/get something DONE").',
      'Nhớ cặp Make/Let + O + V0 (chủ động), nhưng khi chuyển sang BỊ ĐỘNG thì "be made TO V" (có TO!) và "let" đổi thành "be allowed to V".',
      'Phân biệt "It is + adj + OF sb + to V" (tính cách người: kind, polite, careless, brave) vs "FOR sb + to V" (tính chất sự việc: important, necessary, easy).',
    ],
    coreFormulas: [
      {
        label: 'Thể nhờ bảo BỊ ĐỘNG (nhờ ai làm gì cho vật của mình)',
        structure: 'S + have / get + something + V3/ed (+ by sb)',
        exampleEn: 'I had my laptop repaired yesterday. / She is getting her hair cut.',
        exampleVi: 'Hôm qua tôi đã mang máy tính đi sửa. / Cô ấy đang đi cắt tóc.',
        note: 'Cấu trúc này cũng diễn tả sự cố ngoài ý muốn: "He had his wallet stolen on the bus."',
      },
      {
        label: 'Thể nhờ bảo CHỦ ĐỘNG (nhờ ai làm việc gì)',
        structure: 'S + have + sb + V0 (nguyên thể)  |  S + get + sb + to V',
        exampleEn: 'The manager had the designer update the banner. = The manager got the designer to update the banner.',
        exampleVi: 'Quản lý đã nhờ nhà thiết kế cập nhật ảnh bìa.',
      },
      {
        label: 'MAKE / LET / HELP (bắt buộc, cho phép, giúp đỡ)',
        structure: 'make / let + O + V0  |  be made + to V (bị động!)  |  help + O + (to) V0',
        exampleEn: 'They made us wait for an hour. -> We were made to wait for an hour.',
        exampleVi: 'Họ bắt chúng tôi đợi một giờ. -> Chúng tôi bị bắt phải đợi một giờ.',
      },
      {
        label: 'Cấu trúc Giả chủ ngữ (It is + Adj + for/of sb + to V)',
        structure: 'It is + adj (việc) + FOR sb + to V  |  It is + adj (tính cách) + OF sb + to V',
        exampleEn: 'It is essential for engineers to write tests. / It was very kind of you to help.',
        exampleVi: 'Kỹ sư viết kiểm thử là rất thiết yếu. / Bạn thật tốt bụng khi đã giúp đỡ.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt nghĩa hoàn toàn khác giữa "I cut my hair" (tự mình cầm kéo cắt) và "I had my hair cut" (ra tiệm nhờ thợ cắt).',
        exampleEn: 'She painted the room herself, whereas he had his room painted by professionals.',
        exampleVi: 'Cô ấy tự sơn phòng, trong khi anh ấy thuê thợ chuyên nghiệp sơn phòng cho mình.',
      },
      {
        rule: 'Cấu trúc giả tân ngữ (Dummy object IT): S + find / consider / make + it + Adj + to V.',
        exampleEn: 'Interactive visuals make it far easier to grasp abstract formulas.',
        exampleVi: 'Hình ảnh trực quan tương tác khiến việc nắm bắt các công thức trừu tượng dễ dàng hơn nhiều.',
      },
      {
        rule: 'Động từ "want / need + V-ing" mang nghĩa bị động tương đương "need to be V3".',
        exampleEn: 'This legacy database needs optimizing. (= needs to be optimized)',
        exampleVi: 'Cơ sở dữ liệu cũ này cần được tối ưu hóa.',
      },
    ],
    signalWords: ['have sb V0', 'get sb to V', 'have/get sth V3', 'be made to V', 'It is kind OF you', 'find it + adj + to V'],
    referenceTable: {
      title: 'Bảng Đối Chiếu 4 Cấu Trúc Nhờ Bảo & Bắt Buộc Hay Ra Thi',
      headers: ['Động từ', 'Chủ động (Tân ngữ NGƯỜI)', 'Bị động (Tân ngữ VẬT / Chủ ngữ bị tác động)', 'Ví dụ'],
      rows: [
        ['HAVE', 'have + sb + V0', 'have + sth + V3', 'have Tom fix it / have it fixed'],
        ['GET', 'get + sb + to V', 'get + sth + V3', 'get Tom to fix it / get it fixed'],
        ['MAKE', 'make + sb + V0', 'sb + be made + to V', 'make him sign / he was made to sign'],
        ['LET', 'let + sb + V0', 'sb + be allowed + to V', 'let her go / she was allowed to go'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I will get the mechanic check the brakes.',
        right: 'I will get the mechanic to check the brakes. (hoặc: have the mechanic check)',
        reason: 'Với tân ngữ chỉ người, "have" đi với V0 còn "get" BẮT BUỘC đi với to-V.',
      },
      {
        wrong: 'The interns were made stay late yesterday.',
        right: 'The interns were made to stay late yesterday.',
        reason: 'Ở dạng bị động của "make", bắt buộc phải khôi phục "to" trước động từ (be made to V).',
      },
      {
        wrong: 'It was very generous for him to donate all his prize money.',
        right: 'It was very generous of him to donate all his prize money.',
        reason: '"generous" (hào phóng) đánh giá tính cách của con người, nên phải dùng "of him" thay vì "for him".',
      },
    ],
    quickDrills: [
      {
        prompt: 'We are going to have the entire office ______ next weekend.',
        options: ['repaint', 'repainted', 'repainting', 'to repaint'],
        answerIndex: 1,
        explanationVi: 'Tân ngữ "the entire office" là VẬT (được sơn lại) -> dùng thể nhờ bảo bị động: have + sth + V3 (repainted).',
      },
      {
        prompt: 'She finally got her brother ______ her move the heavy bookshelf.',
        options: ['help', 'helping', 'to help', 'helped'],
        answerIndex: 2,
        explanationVi: 'Thể nhờ bảo chủ động với GET + tân ngữ NGƯỜI bắt buộc dùng to-V: get sb to V.',
      },
      {
        prompt: 'All passengers were made ______ their electronic devices during takeoff.',
        options: ['turn off', 'turning off', 'to turn off', 'turned off'],
        answerIndex: 2,
        explanationVi: 'Bị động của "make" phải khôi phục "to": be made to turn off.',
      },
    ],
  },
  {
    id: 'gr-ielts-cohesion-linking',
    category: 'prepositions_conj',
    level: 'C1-C2',
    order: 29,
    title: 'Liên Kết Học Thuật (Cohesion), Danh Từ Hóa (Nominalization) & Hedging IELTS 7.5+',
    subtitle: 'Nâng cấp câu đơn thành văn phong học thuật C1–C2 nhờ chuyển đổi từ loại, trạng từ nối và ngôn ngữ rào chắn khách quan',
    textbookRef: 'Cambridge Grammar for IELTS · Units 22–25',
    studyMethod: [
      'Không nhồi nhét từ nối cơ học đầu mọi câu ("Firstly... Furthermore... Moreover..."). Thay vào đó hãy dùng phép quy chiếu (this trend, such measures) và mệnh đề quan hệ nối tiếp.',
      'Luyện Danh từ hóa (Nominalization): biến cụm động từ/tính từ thành cụm danh từ cô đọng ("Prices rose sharply" -> "The sharp rise in prices").',
      'Dùng ngôn ngữ Rào chắn (Hedging: tend to, may well, arguably, it is plausible that) để lập luận khách quan, tránh khẳng định tuyệt đối kiểu "all/always/never".',
    ],
    coreFormulas: [
      {
        label: 'Danh từ hóa (Nominalization) tăng mật độ thông tin học thuật',
        structure: 'S + V + Adv  ==>  The + Adj + Nominalized Noun + of ... + V',
        exampleEn: 'Urban populations expanded rapidly. -> The rapid expansion of urban populations strained housing supply.',
        exampleVi: 'Sự mở rộng nhanh chóng của dân số đô thị đã gây áp lực lên nguồn cung nhà ở.',
      },
      {
        label: 'Liên kết Nhượng bộ & Tương phản C1–C2',
        structure: 'Notwithstanding / Despite + N/V-ing  |  Albeit + Adj/Adv/Phrase  |  Whereas / While + Clause',
        exampleEn: 'The policy achieved measurable success, albeit at a considerable fiscal cost.',
        exampleVi: 'Chính sách đã đạt thành công đo lường được, dù với chi phí tài khóa đáng kể.',
        note: '"Albeit" (mặc dù) KHÔNG đi với mệnh đề đầy đủ S+V; chỉ đi với cụm tính từ/trạng từ/giới từ.',
      },
      {
        label: 'Ngôn ngữ Rào chắn (Academic Hedging)',
        structure: 'tend to + V0  |  is likely to / may well + V0  |  It is widely argued that ...',
        exampleEn: 'Excessive screen time may well impair concentration among adolescents.',
        exampleVi: 'Thời gian dùng màn hình quá mức rất có thể làm suy giảm khả năng tập trung ở thanh thiếu niên.',
      },
      {
        label: 'Phép Quy chiếu Tóm gọn (Shell Nouns: This + Noun)',
        structure: 'Câu 1 (nêu hiện tượng).  This phenomenon / trend / shift / predicament + V ...',
        exampleEn: 'Housing costs have doubled in five years. This trend has forced young families into suburban areas.',
        exampleVi: 'Chi phí nhà ở tăng gấp đôi trong năm năm. Xu hướng này buộc các gia đình trẻ phải ra vùng ngoại ô.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt dấu câu của Liên từ (although/whereas — nối 2 mệnh đề bằng dấu phẩy) vs Trạng từ liên kết (however/nevertheless/consequently — đứng sau dấu chấm hoặc dấu chấm phẩy, theo sau là dấu phẩy).',
        exampleEn: 'Costs rose sharply; nevertheless, customer retention remained stable.',
        exampleVi: 'Chi phí tăng mạnh; tuy nhiên, tỉ lệ giữ chân khách hàng vẫn ổn định.',
      },
      {
        rule: 'Cấu trúc "Not only ... but also" và "Given that / Provided that" tạo câu phức có chiều sâu nguyên nhân – điều kiện.',
        exampleEn: 'Given that renewable costs are falling, solar power is increasingly viable.',
        exampleVi: 'Xét thấy chi phí năng lượng tái tạo đang giảm, điện mặt trời ngày càng khả thi.',
      },
      {
        rule: 'Tránh lỗi nối phẩy (Comma Splice): KHÔNG nối hai mệnh đề độc lập chỉ bằng dấu phẩy và "however".',
        exampleEn: 'Đúng: Sales fell; however, profits rose. (KHÔNG viết: *Sales fell, however, profits rose.)',
        exampleVi: 'Doanh số giảm; tuy nhiên, lợi nhuận vẫn tăng.',
      },
    ],
    signalWords: ['albeit + Adj/Phrase', 'notwithstanding + N', 'this phenomenon/trend', 'tend to / may well', 'nevertheless;', 'given that'],
    referenceTable: {
      title: 'Bảng Chuyển Đổi Câu Band 6.0 Lên Văn Phong Học Thuật Band 8.0+',
      headers: ['Mức Band 6.0 (Cơ bản)', 'Mức Band 8.0+ (Học thuật C1–C2)', 'Kỹ thuật áp dụng'],
      rows: [
        ['People use cars too much, so air gets dirty.', 'Excessive reliance on private vehicles exacerbates urban air pollution.', 'Nominalization + Academic Collocation'],
        ['This idea is good, even though it is expensive.', 'This proposal is promising, albeit financially demanding.', 'Albeit + Adjective Phrase'],
        ['AI will definitely destroy all jobs.', 'Automation is likely to reshape numerous routine occupations.', 'Academic Hedging'],
        ['Also, schools should teach coding.', 'Equally vital is integrating computational thinking into school curricula.', 'Fronting + Cohesion'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'The method is effective, albeit it takes a long time.',
        right: 'The method is effective, albeit time-consuming. (hoặc: although it takes a long time)',
        reason: '"albeit" không theo sau bởi mệnh đề chủ-vị đầy đủ; nó chỉ đi với tính từ, trạng từ hoặc cụm giới từ.',
      },
      {
        wrong: 'The budget was tight, however, the team delivered on time.',
        right: 'The budget was tight; however, the team delivered on time.',
        reason: 'Lỗi Comma Splice: "however" là trạng từ liên kết, trước nó phải là dấu chấm (.) hoặc chấm phẩy (;).',
      },
      {
        wrong: 'Despite of the economic downturn, startups kept hiring.',
        right: 'Despite the economic downturn, startups kept hiring. (hoặc: In spite of ...)',
        reason: '"Despite" KHÔNG BAO GIỜ đi với "of".',
      },
    ],
    quickDrills: [
      {
        prompt: 'The prototype performed impressively, ______ under controlled laboratory conditions.',
        options: ['although', 'albeit', 'however', 'whereas'],
        answerIndex: 1,
        explanationVi: 'Phía sau là cụm giới từ "under controlled laboratory conditions" (không có S+V) -> dùng "albeit".',
      },
      {
        prompt: 'Chọn câu ĐÚNG về dấu câu (không mắc lỗi Comma Splice):',
        options: [
          'The plan looked simple, however, execution proved complex.',
          'The plan looked simple; however, execution proved complex.',
          'The plan looked simple, nevertheless execution proved complex.',
          'Although the plan looked simple, but execution proved complex.',
        ],
        answerIndex: 1,
        explanationVi: 'Trước trạng từ nối "however" phải dùng dấu chấm phẩy (;) hoặc dấu chấm (.), và sau nó là dấu phẩy (,).',
      },
      {
        prompt: 'Câu nào thể hiện văn phong Hedging (khách quan học thuật) chuẩn nhất trong IELTS Writing?',
        options: [
          'Social media definitely ruins every teenager on earth.',
          'Social media never helps students learn anything.',
          'Prolonged social media use may well disrupt sleep patterns among adolescents.',
          'Everybody knows social media is totally terrible.',
        ],
        answerIndex: 2,
        explanationVi: '"may well" là cấu trúc rào chắn học thuật (hedging) tránh khái quát hóa cực đoan.',
      },
    ],
  },
  {
    id: 'gr-spoken-discourse-pragmatics',
    category: 'clauses_syntax',
    level: 'C1-C2',
    order: 30,
    title: 'Ngữ Pháp Giao Tiếp Tự Nhiên: Ellipsis, Substitution, Fronting & Lịch Sự Bản Xứ',
    subtitle: 'Cách người bản xứ rút gọn câu thông minh (so/neither/one/do), đảo vế nhấn mạnh và nói lịch sự trong giao tiếp & phỏng vấn',
    textbookRef: 'Advanced Grammar in Use (Cambridge) · Units 62–65 & 99',
    studyMethod: [
      'Để tránh lặp từ nặng nề trong Speaking & Writing, thay danh từ đếm được bằng "one/ones", thay động từ bằng trợ động từ "do/does/did", và thay cả mệnh đề bằng "so/not".',
      'Học cách rút gọn tinh tế (Ellipsis) sau to-infinitive ("I would love to", không cần lặp lại toàn bộ động từ phía sau).',
      'Áp dụng "Past Tense for Politeness" (I was wondering if..., Did you want...?) để hỏi hoặc nhờ vả cực kỳ lịch sự trong môi trường làm việc quốc tế.',
    ],
    coreFormulas: [
      {
        label: 'Substitution: Thay thế bằng ONE / ONES & DO / DOES / DID',
        structure: 'Danh từ đếm được -> one / ones  |  Cụm động từ -> do / does / did (so)',
        exampleEn: 'This model is faster than the previous one, and it consumes less power than the old version did.',
        exampleVi: 'Mô hình này nhanh hơn bản trước, và tiêu thụ ít điện hơn phiên bản cũ đã từng.',
      },
      {
        label: 'Substitution mệnh đề bằng SO / NOT',
        structure: 'think / hope / suppose / believe / expect + SO (đồng ý)  |  hope / suppose + NOT (phủ định)',
        exampleEn: 'Will the build pass before lunch? — I hope so! / I am afraid not.',
        exampleVi: 'Bản build sẽ chạy qua trước bữa trưa chứ? — Tôi hy vọng thế! / Tôi e là không.',
      },
      {
        label: 'Ellipsis (Tỉnh lược) sau To-V và Trợ động từ',
        structure: 'S + V + to (bỏ động từ đã nhắc)  |  So + Aux + S (đồng tình khẳng định)  |  Neither/Nor + Aux + S (phủ định)',
        exampleEn: 'I meant to call her, though I did not manage to. — Neither did I.',
        exampleVi: 'Tôi định gọi cho cô ấy nhưng lại không xoay xở kịp. — Tôi cũng không.',
      },
      {
        label: 'Ngôn ngữ Lịch sự & Mềm hóa (Polite Distancing)',
        structure: 'I was wondering if you could ...  |  Would you mind + V-ing ...?  |  It might be worth + V-ing',
        exampleEn: 'I was wondering if you could review my architecture draft when you have a moment.',
        exampleVi: 'Tôi tự hỏi liệu bạn có thể xem giúp bản nháp kiến trúc của tôi khi có chút thời gian không.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "I do not think so" (phủ định động từ think) với "I hope not" (KHÔNG nói *I do not hope so!).',
        exampleEn: 'Is it going to rain? — I hope not, though I am afraid so.',
        exampleVi: 'Trời sắp mưa phải không? — Hy vọng là không, nhưng tôi e là có đấy.',
      },
      {
        rule: 'Fronting (Đưa cụm nhấn mạnh lên đầu câu để tạo kịch tính trong kể chuyện hoặc thuyết trình).',
        exampleEn: 'Far more concerning was the sudden drop in server throughput.',
        exampleVi: 'Điều đáng lo ngại hơn nhiều chính là sự sụt giảm đột ngột về thông lượng máy chủ.',
      },
      {
        rule: 'Với "Would you mind + V-ing...?", trả lời "No, not at all" mới có nghĩa là ĐỒNG Ý (không phiền)!',
        exampleEn: 'Would you mind sharing your screen? — Not at all, go ahead!',
        exampleVi: 'Bạn có phiền chia sẻ màn hình không? — Không phiền chút nào, mời bạn!',
      },
    ],
    signalWords: ['one / ones', 'I hope so / I hope not', 'So do I / Neither did I', 'I was wondering if...', 'Would you mind + V-ing'],
    referenceTable: {
      title: 'Bảng So Sánh Phản Hồi Tự Nhiên C1–C2 vs Cách Nói Sách Vở',
      headers: ['Tình huống', 'Cách nói khô cứng / lặp từ', 'Cách nói bản xứ tự nhiên (Ellipsis / Politeness)'],
      rows: [
        ['Từ chối lịch sự', 'No, I do not want to join.', 'I would love to, but I am tied up right now.'],
        ['Đồng tình phủ định', 'I also did not understand it.', 'Neither did I. / Nor did I.'],
        ['Đưa góp ý trong team', 'Your design is wrong. Change it.', 'It might be worth simplifying the navigation flow.'],
        ['Nhờ đồng nghiệp giúp', 'Can you send me the file now?', 'I was wondering if you could send over the file when convenient.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Will the deadline be moved? — I do not hope so.',
        right: 'Will the deadline be moved? — I hope not.',
        reason: 'Động từ "hope" không dùng phủ định trước nó để thay thế mệnh đề; luôn dùng "I hope not".',
      },
      {
        wrong: 'I have never visited Japan. — So have not I.',
        right: 'I have never visited Japan. — Neither have I. (hoặc: I have not either.)',
        reason: '"So + Aux + S" chỉ dùng cho đồng tình KHẲNG ĐỊNH; đồng tình PHỦ ĐỊNH phải dùng "Neither/Nor + Aux + S".',
      },
      {
        wrong: 'Would you mind to open the window?',
        right: 'Would you mind opening the window?',
        reason: 'Khi hỏi ý kiến về một hành động sau mind, dùng V-ing. Cũng có thể dùng mệnh đề như Do you mind if I sit here?',
      },
    ],
    quickDrills: [
      {
        prompt: '"Do you think the deployment will fail tonight?" — "I sincerely ______!"',
        options: ['do not hope so', 'hope not', 'not hope', 'am not hoping so'],
        answerIndex: 1,
        explanationVi: 'Phủ định mệnh đề thay thế với động từ "hope" luôn dùng "I hope not" (không nói "do not hope so").',
      },
      {
        prompt: '"She has never missed a single sprint review." — "______."',
        options: ['So have I', 'Neither have I', 'Neither do I', 'So did I'],
        answerIndex: 1,
        explanationVi: 'Đồng tình với câu phủ định ("never") ở thì Hiện tại hoàn thành ("has") -> "Neither have I".',
      },
      {
        prompt: 'I ______ if you could walk me through the new onboarding flow.',
        options: ['am wonder', 'was wondering', 'wondered to', 'have wonder'],
        answerIndex: 1,
        explanationVi: '"I was wondering if you could..." là cấu trúc quá khứ tiếp diễn dùng để nhờ vả cực kỳ lịch sự.',
      },
    ],
  },
];
