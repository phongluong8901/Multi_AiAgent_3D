/**
 * Complete Parts of Speech & Core Building Blocks (9 Textbook Modules):
 * Persons & Pronouns, Nouns & Quantifiers, Articles, Adjectives & OSASCOMP,
 * Adverbs, Comparisons, Verbs & Modals, Gerund/Infinitive & SVA, Prepositions & Conjunctions.
 * Strictly zero emojis.
 */

import type { GrammarLessonItem } from './types';

export const PARTS_OF_SPEECH_LESSONS: GrammarLessonItem[] = [
  {
    id: 'gr-persons-pronouns',
    category: 'persons_pronouns',
    level: 'A1-A2',
    order: 6,
    title: 'Hệ Thống 3 Ngôi (1st/2nd/3rd Person) & 7 Loại Đại Từ (Pronouns)',
    subtitle: 'Nắm trọn bảng 5 cột Đại từ nhân xưng, Sở hữu, Phản thân, Chỉ định, Bất định & quy tắc chia ngôi',
    textbookRef: 'English Grammar in Use – Units 82–91',
    studyMethod: [
      'Luôn phân biệt 3 ngôi: Ngôi 1 (người nói: I / We), Ngôi 2 (người nghe: You), Ngôi 3 (người/vật được nhắc tới: He, She, It / They). Chỉ riêng NGÔI THỨ 3 SỐ ÍT (He, She, It, danh từ số ít) mới thêm -s/-es ở Hiện tại đơn và dùng does / is / has.',
      'Đừng nhầm Tính từ sở hữu (my, his, their — BẮT BUỘC có danh từ phía sau) với Đại từ sở hữu (mine, his, theirs — ĐỨNG MỘT MÌNH thay thế cả cụm danh từ).',
    ],
    coreFormulas: [
      {
        label: 'Chủ ngữ vs Tân ngữ',
        structure: 'Subject Pronoun (đứng trước V)  |  Object Pronoun (đứng sau V hoặc Giới từ)',
        exampleEn: 'She invited him and me to her birthday party.',
        exampleVi: 'Cô ấy đã mời anh ấy và tôi tới tiệc sinh nhật của cô ấy.',
        note: 'Sau giới từ (for, with, between, to) luôn dùng Tân ngữ (between you and me)',
      },
      {
        label: 'Tính từ sở hữu vs Đại từ sở hữu',
        structure: 'Possessive Adj + Noun  =  Possessive Pronoun (không có Noun)',
        exampleEn: 'This is my notebook; yours is on the desk.',
        exampleVi: 'Đây là quyển vở của tôi; quyển của bạn ở trên bàn.',
      },
      {
        label: 'Đại từ phản thân (Reflexive Pronouns)',
        structure: 'S + V + myself / yourself / himself / herself / itself / ourselves / yourselves / themselves',
        exampleEn: 'He taught himself programming by reading documentation.',
        exampleVi: 'Anh ấy tự học lập trình bằng cách đọc tài liệu.',
        note: 'by + Đại từ phản thân = một mình, tự làm (by myself = alone)',
      },
      {
        label: 'Đại từ chỉ định & Đại từ bất định',
        structure: 'this/that (số ít) | these/those (số nhiều)  ||  someone/anyone/no one/everyone + V (số ít)',
        exampleEn: 'Everyone needs a clear grammar system to learn faster.',
        exampleVi: 'Mọi người đều cần một hệ thống ngữ pháp rõ ràng để học nhanh hơn.',
        note: 'Mọi đại từ bất định đuôi -one / -body / -thing luôn chia động từ SỐ ÍT',
      },
    ],
    usageRules: [
      {
        rule: 'Ngôi thứ 3 số ít (He, She, It, Lan, the dog) chia to be = IS/WAS, trợ động từ = DOES/HAS, động từ thường thêm -s/-es.',
        exampleEn: 'My sister speaks French, and she has a certificate.',
        exampleVi: 'Chị gái tôi nói tiếng Pháp và chị ấy có chứng chỉ.',
      },
      {
        rule: 'Phân biệt "each other" (lẫn nhau giữa 2 người) và "one another" (lẫn nhau giữa 3 người trở lên) — Đại từ tương hỗ.',
        exampleEn: 'The two friends always support each other.',
        exampleVi: 'Hai người bạn luôn ủng hộ lẫn nhau.',
      },
    ],
    signalWords: ['Ngôi 1: I / We', 'Ngôi 2: You', 'Ngôi 3 số ít: He / She / It', 'Ngôi 3 số nhiều: They', 'by myself', 'everyone + V(s/es)'],
    referenceTable: {
      title: 'Bảng Chuẩn 3 Ngôi × 5 Dạng Đại Từ (Thuộc Lòng)',
      headers: ['Ngôi & Số', 'Chủ ngữ', 'Tân ngữ', 'Tính từ sở hữu (+N)', 'Đại từ sở hữu', 'Phản thân'],
      rows: [
        ['Ngôi 1 số ít', 'I', 'me', 'my', 'mine', 'myself'],
        ['Ngôi 2 (ít/nhiều)', 'you', 'you', 'your', 'yours', 'yourself / yourselves'],
        ['Ngôi 3 số ít (nam)', 'he', 'him', 'his', 'his', 'himself'],
        ['Ngôi 3 số ít (nữ)', 'she', 'her', 'her', 'hers', 'herself'],
        ['Ngôi 3 số ít (vật)', 'it', 'it', 'its', '—', 'itself'],
        ['Ngôi 1 số nhiều', 'we', 'us', 'our', 'ours', 'ourselves'],
        ['Ngôi 3 số nhiều', 'they', 'them', 'their', 'theirs', 'themselves'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Between you and I, this test is difficult.',
        right: 'Between you and me, this test is difficult.',
        reason: 'Sau giới từ "between" phải dùng đại từ Tân ngữ (me), không dùng đại từ Chủ ngữ (I).',
      },
      {
        wrong: 'Everyone have finished their work.',
        right: 'Everyone has finished their work.',
        reason: 'Đại từ bất định "Everyone / Somebody / Nothing" luôn chia động từ ở ngôi thứ 3 SỐ ÍT (has).',
      },
    ],
    quickDrills: [
      {
        prompt: 'My laptop is slower than ___.',
        options: ['your', 'yours', 'you', 'yourself'],
        answerIndex: 1,
        explanationVi: 'Cần Đại từ sở hữu đứng một mình thay cho "your laptop" -> yours.',
      },
      {
        prompt: 'Nobody ___ where the keys were left.',
        options: ['know', 'knows', 'are knowing', 'have known'],
        answerIndex: 1,
        explanationVi: '"Nobody" là đại từ bất định luôn chia động từ ở ngôi thứ 3 số ít -> knows.',
      },
    ],
  },
  {
    id: 'gr-nouns-quantifiers',
    category: 'nouns_articles',
    level: 'A1-A2',
    order: 7,
    title: 'Danh Từ (Nouns), Số Nhiều, Sở Hữu Cách & Lượng Từ (Quantifiers)',
    subtitle: 'Phân biệt Danh từ đếm được / không đếm được, danh từ bất quy tắc và chọn đúng much/many/few/little',
    textbookRef: 'English Grammar in Use – Units 69–71, 81, 85–88',
    studyMethod: [
      'Danh từ không đếm được (Uncountable: information, advice, furniture, luggage, equipment, knowledge, news, traffic, homework) KHÔNG BAO GIỜ thêm -s/-es và KHÔNG đi trực tiếp với a/an. Muốn đếm phải dùng đơn vị đo: a piece of advice / two pieces of information.',
      'Ghi nhớ cặp sắc thái cực hay ra thi: "a few / a little" (một ít, đủ dùng — tích cực) vs "few / little" (rất ít, gần như không có — tiêu cực).',
    ],
    coreFormulas: [
      {
        label: 'Quy tắc Danh từ số nhiều',
        structure: 'N + s  |  (-s, -ss, -sh, -ch, -x, -z) + es  |  (phụ âm + y) -> -ies  |  (-f/-fe) -> -ves',
        exampleEn: 'Two boxes of fresh tomatoes and three loaves of bread are on the shelf.',
        exampleVi: 'Hai thùng cà chua tươi và ba ổ bánh mì ở trên kệ.',
        note: 'Bất quy tắc: child->children, person->people, mouse->mice, tooth->teeth, foot->feet, criterion->criteria, datum->data',
      },
      {
        label: 'Sở hữu cách (\'s vs of)',
        structure: 'Người/Động vật/Thời gian: N + \'s (số nhiều có s chỉ thêm \')  |  Vật vô tri: the N1 of N2',
        exampleEn: 'The students\' results were announced after a two weeks\' delay.',
        exampleVi: 'Kết quả của các học sinh đã được công bố sau hai tuần trì hoãn.',
      },
      {
        label: 'Lượng từ cho Đếm được vs Không đếm được',
        structure: 'Đếm được (số nhiều): many, (a) few, several  |  Không đếm được: much, (a) little, a great deal of',
        exampleEn: 'We have a little time left, so we can review a few more questions.',
        exampleVi: 'Chúng ta còn một chút thời gian, nên có thể ôn thêm vài câu hỏi nữa.',
      },
    ],
    usageRules: [
      {
        rule: 'News, measles và tên môn học như physics thường đi với động từ số ít. Politics chỉ quan điểm chính trị có thể đi với số nhiều, như Her politics are progressive.',
        exampleEn: 'The news about the scholarship is very encouraging.',
        exampleVi: 'Tin tức về học bổng rất đáng khích lệ.',
      },
      {
        rule: 'Some dùng trong câu khẳng định & lời mời/đề nghị lịch sự; Any dùng trong câu phủ định & nghi vấn.',
        exampleEn: 'Would you like some tea? — No, I don\'t have any time right now.',
        exampleVi: 'Bạn có muốn uống chút trà không? — Không, hiện giờ tôi không có thời gian.',
      },
    ],
    signalWords: ['a piece of advice/information', 'many / few / a few (+ Ns)', 'much / little / a little (+ N không đếm được)', 'both / either / neither'],
    referenceTable: {
      title: 'Bảng Phân Loại Lượng Từ Chuẩn (Quantifiers)',
      headers: ['Lượng từ', 'Đi với danh từ', 'Sắc thái / Ngữ cảnh', 'Ví dụ'],
      rows: [
        ['many / a large number of', 'Đếm được số nhiều', 'Nhiều', 'many students'],
        ['much / a great deal of', 'Không đếm được', 'Nhiều (chủ yếu phủ định/hỏi)', 'not much money'],
        ['a lot of / plenty of', 'Cả 2 loại', 'Nhiều (dùng tự nhiên câu khẳng định)', 'a lot of books / water'],
        ['a few / a little', 'a few (+Ns) | a little (+N-un)', 'Một ít (đủ dùng, tích cực)', 'a few friends / a little hope'],
        ['few / little', 'few (+Ns) | little (+N-un)', 'Rất ít (không đủ, tiêu cực)', 'few people know / little time'],
        ['each / every', 'Đếm được số ít', 'Mỗi / Mọi (chia V số ít)', 'every student has a card'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'He gave me many useful advices and informations.',
        right: 'He gave me a lot of useful advice and information.',
        reason: '"advice" và "information" là danh từ không đếm được, không bao giờ thêm -s và không dùng "many".',
      },
    ],
    quickDrills: [
      {
        prompt: 'Hurry up! We have very ___ time before the exam starts.',
        options: ['few', 'a few', 'little', 'many'],
        answerIndex: 2,
        explanationVi: '"time" không đếm được và mang nghĩa tiêu cực (rất ít, không đủ -> phải vội) -> little.',
      },
      {
        prompt: 'Mathematics ___ my favorite subject throughout high school.',
        options: ['were', 'are', 'was', 'have been'],
        answerIndex: 2,
        explanationVi: 'Tên môn học tận cùng bằng -s (Mathematics, Physics) là danh từ số ít -> chia động từ số ít (was).',
      },
    ],
  },
  {
    id: 'gr-articles',
    category: 'nouns_articles',
    level: 'A1-A2',
    order: 8,
    title: 'Mạo Từ Chuẩn (Articles: A / An / The / Zero Article Ø)',
    subtitle: 'Quy tắc phát âm a/an, 12 trường hợp bắt buộc dùng THE và 10 trường hợp KHÔNG dùng mạo từ',
    textbookRef: 'English Grammar in Use – Units 72–78',
    studyMethod: [
      'A / AN phụ thuộc vào ÂM ĐỌC (nguyên âm /a, e, i, o, u/ theo phiên âm IPA), KHÔNG phụ thuộc chữ cái viết: "an hour" (/aʊər/ — âm h câm), "an honest man", "an MBA" (/em/) nhưng "a university" (/juː/), "a European" (/jʊə/), "a one-way street" (/wʌn/).',
      'Hỏi 1 câu duy nhất trước khi đặt THE: "Cả người nói và người nghe đều BIẾT ĐÍCH XÁC đang nói đến đối tượng nào chưa?" Nếu CÓ -> dùng THE; nếu nhắc chung chung lần đầu -> dùng A/AN (số ít) hoặc Ø (số nhiều / không đếm được).',
    ],
    coreFormulas: [
      {
        label: 'Mạo từ không xác định (A / AN)',
        structure: 'a + âm phụ âm  |  an + âm nguyên âm (chỉ dùng với Danh từ đếm được SỐ ÍT)',
        exampleEn: 'She is an honest engineer who graduated from a university in Tokyo.',
        exampleVi: 'Cô ấy là một kỹ sư trung thực tốt nghiệp từ một trường đại học ở Tokyo.',
      },
      {
        label: 'Mạo từ xác định (THE)',
        structure: 'the + Danh từ đã xác định (số ít, số nhiều hoặc không đếm được)',
        exampleEn: 'I bought a book yesterday. The book is the best guide on English syntax.',
        exampleVi: 'Hôm qua tôi mua một cuốn sách. Cuốn sách đó là tài liệu hay nhất về cú pháp tiếng Anh.',
      },
      {
        label: 'Mạo từ rỗng (Zero Article Ø)',
        structure: 'Ø + Danh từ số nhiều / Không đếm được nói chung chung, bữa ăn, môn học, thể thao',
        exampleEn: 'Ø Music helps Ø students relax after Ø dinner.',
        exampleVi: 'Âm nhạc giúp học sinh thư giãn sau bữa tối.',
      },
    ],
    usageRules: [
      {
        rule: 'Bắt buộc dùng THE trước: vật duy nhất (the sun, the earth), so sánh nhất (the tallest), số thứ tự (the first), nhạc cụ (play the piano), sông/biển/đại dương/dãy núi/quần đảo (the Mekong, the Pacific, the Alps), quốc gia số nhiều hoặc có Republic/Kingdom/States (the USA, the UK), the + Tính từ chỉ nhóm người (the rich, the elderly).',
        exampleEn: 'The Himalayas are the highest mountain range in the world.',
        exampleVi: 'Dãy Himalaya là dãy núi cao nhất trên thế giới.',
      },
      {
        rule: 'KHÔNG dùng THE trước: tên ngôn ngữ (English), môn học (History), thể thao (play football), bữa ăn chung (have breakfast), phương tiện đi lại sau "by" (by car, by train), hồ đơn & đỉnh núi đơn (Mount Everest, Lake Baikal).',
        exampleEn: 'They go to school by bus and play basketball after class.',
        exampleVi: 'Họ đi học bằng xe buýt và chơi bóng rổ sau giờ học.',
      },
    ],
    signalWords: ['an hour / an MBA', 'a university / a uniform', 'play the piano (nhạc cụ)', 'play Ø football (thể thao)', 'go to Ø bed / school (đúng mục đích)'],
    referenceTable: {
      title: 'Bảng Đối Chiếu Nhanh: A / AN vs THE vs Ø',
      headers: ['Nhóm danh từ', 'Dùng mạo từ nào?', 'Ví dụ chuẩn'],
      rows: [
        ['Nghề nghiệp / Lần đầu nhắc (số ít)', 'A / AN', 'a doctor, an architect'],
        ['Vật duy nhất / So sánh nhất / Số thứ tự', 'THE', 'the moon, the best, the second floor'],
        ['Nhạc cụ sau "play"', 'THE', 'play the guitar, play the violin'],
        ['Thể thao / Môn học / Ngôn ngữ', 'Ø (Không dùng)', 'play tennis, study physics, speak English'],
        ['Sông, biển, đại dương, dãy núi, sa mạc', 'THE', 'the Nile, the Sahara, the Andes'],
        ['Đỉnh núi đơn, hồ đơn, thành phố, châu lục', 'Ø (Không dùng)', 'Mount Fuji, Hoan Kiem Lake, Asia'],
        ['Nơi chốn đúng chức năng vs tới thăm', 'Ø (đúng mục đích) | THE (tới thăm)', 'go to hospital (bị bệnh) vs go to the hospital (thăm bệnh)'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She wants to study at an university in the Vietnam.',
        right: 'She wants to study at a university in Vietnam.',
        reason: '"university" phát âm bắt đầu bằng phụ âm /j/ nên dùng "a"; tên quốc gia số ít (Vietnam) không dùng "the".',
      },
    ],
    quickDrills: [
      {
        prompt: 'It took us ___ hour to reach ___ Pacific Ocean.',
        options: ['a / the', 'an / the', 'an / Ø', 'the / Ø'],
        answerIndex: 1,
        explanationVi: '"hour" có âm h câm (/aʊər/) -> dùng "an"; đại dương (Pacific Ocean) bắt buộc dùng "the".',
      },
      {
        prompt: 'My brother can play ___ guitar very well, and he also plays ___ chess.',
        options: ['the / the', 'Ø / the', 'the / Ø', 'a / Ø'],
        answerIndex: 2,
        explanationVi: 'Chơi nhạc cụ dùng "play the guitar"; chơi môn thể thao/trò chơi không dùng mạo từ "play Ø chess".',
      },
    ],
  },
  {
    id: 'gr-adjectives-order',
    category: 'adj_adv',
    level: 'A1-A2',
    order: 9,
    title: 'Tính Từ (Adjectives), Trật Tự OSASCOMP & Tính Từ Đuôi -ed / -ing',
    subtitle: 'Sắp xếp nhiều tính từ đứng trước danh từ đúng chuẩn người bản xứ và phân biệt boring vs bored',
    textbookRef: 'English Grammar in Use – Units 98–99',
    studyMethod: [
      'Thuộc cụm thần chú OSASCOMP khi có nhiều tính từ trước danh từ: Opinion (Ý kiến) -> Size (Kích cỡ) -> Age (Tuổi) -> Shape (Hình dáng) -> Color (Màu sắc) -> Origin (Xuất xứ) -> Material (Chất liệu) -> Purpose (Mục đích).',
      'Mẹo phân biệt -ing và -ed: Đuôi -ING diễn tả BẢN CHẤT GÂY RA (a boring movie = bộ phim gây chán); đuôi -ED diễn tả CẢM XÚC BỊ TÁC ĐỘNG (I am bored = tôi cảm thấy chán).',
    ],
    coreFormulas: [
      {
        label: '2 Vị trí chính của Tính từ',
        structure: '1) Adj + Noun (bổ nghĩa danh từ)  |  2) S + Linking Verb (be, seem, feel, look, taste, sound, become) + Adj',
        exampleEn: 'That soup smells delicious, and the waiter is very polite.',
        exampleVi: 'Món súp đó có mùi thơm ngon, và người phục vụ rất lịch sự.',
      },
      {
        label: 'Trật tự tính từ OSASCOMP',
        structure: 'Determiner + Opinion + Size + Age + Shape + Color + Origin + Material + Purpose + NOUN',
        exampleEn: 'She bought a beautiful small old round brown Italian wooden coffee table.',
        exampleVi: 'Cô ấy mua một chiếc bàn cà phê gỗ Ý màu nâu hình tròn cũ nhỏ xinh đẹp.',
      },
      {
        label: 'Tính từ ghép (Compound Adjectives)',
        structure: 'Number-SingularNoun (a five-star hotel)  |  Adv/Adj-V3 (well-known)  |  Adj-V-ing (good-looking)',
        exampleEn: 'We stayed at a five-star hotel during our three-day trip.',
        exampleVi: 'Chúng tôi ở khách sạn 5 sao trong chuyến đi 3 ngày.',
        note: 'Danh từ bên trong tính từ ghép có dấu gạch nối luôn ở SỐ ÍT (three-day, không có -s)',
      },
    ],
    usageRules: [
      {
        rule: 'Sau đại từ bất định (something, anything, nothing, someone), tính từ ĐỨNG SAU đại từ đó.',
        exampleEn: 'I want to learn something useful today.',
        exampleVi: 'Hôm nay tôi muốn học điều gì đó hữu ích.',
      },
    ],
    signalWords: ['OSASCOMP', 'be / seem / look / feel / smell / taste + Adj', '-ing (gây ra) vs -ed (cảm thấy)', 'something + Adj'],
    referenceTable: {
      title: 'Bảng Trật Tự Tính Từ OSASCOMP Chuẩn Sách',
      headers: ['Thứ tự', 'Chữ viết tắt', 'Ý nghĩa', 'Ví dụ'],
      rows: [
        ['1', 'O — Opinion', 'Ý kiến, đánh giá', 'lovely, beautiful, useful, expensive'],
        ['2', 'S — Size', 'Kích thước', 'big, small, tall, tiny, huge'],
        ['3', 'A — Age', 'Tuổi tác, độ mới', 'old, young, modern, ancient, new'],
        ['4', 'S — Shape', 'Hình dáng', 'round, square, triangular, flat'],
        ['5', 'C — Color', 'Màu sắc', 'red, blue, white, golden, dark'],
        ['6', 'O — Origin', 'Nguồn gốc, quốc tịch', 'Vietnamese, Japanese, French'],
        ['7', 'M — Material', 'Chất liệu', 'wooden, silk, leather, plastic, metal'],
        ['8', 'P — Purpose', 'Mục đích (thường là V-ing/N)', 'sleeping (bag), running (shoes), coffee (table)'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I am very interesting in English literature.',
        right: 'I am very interested in English literature.',
        reason: 'Diễn tả cảm xúc của người ("tôi cảm thấy hứng thú") phải dùng đuôi -ed (interested).',
      },
      {
        wrong: 'It was a two-hours meeting.',
        right: 'It was a two-hour meeting.',
        reason: 'Danh từ trong tính từ ghép nối bằng gạch ngang luôn giữ nguyên dạng số ít (two-hour).',
      },
    ],
    quickDrills: [
      {
        prompt: 'She wore a ___ dress to the ceremony.',
        options: ['silk red gorgeous', 'gorgeous red silk', 'red gorgeous silk', 'silk gorgeous red'],
        answerIndex: 1,
        explanationVi: 'Theo OSASCOMP: Opinion (gorgeous) -> Color (red) -> Material (silk).',
      },
      {
        prompt: 'The long lecture was so ___ that half of the audience felt ___.',
        options: ['bored / boring', 'boring / bored', 'boring / boring', 'bored / bored'],
        answerIndex: 1,
        explanationVi: 'Bài giảng gây chán (boring) khiến khán giả cảm thấy chán (bored).',
      },
    ],
  },
  {
    id: 'gr-adverbs-position',
    category: 'adj_adv',
    level: 'B1-B2',
    order: 10,
    title: 'Trạng Từ (Adverbs), Phân Loại & 3 Vị Trí Chuẩn Trong Câu',
    subtitle: 'Phân biệt Tính từ vs Trạng từ, trật tự M-P-T và các cặp dễ nhầm (hard/hardly, late/lately)',
    textbookRef: 'English Grammar in Use – Units 100–101, 109–110',
    studyMethod: [
      'Trạng từ bổ nghĩa cho 3 thứ: Động từ thường (run quickly), Tính từ (extremely fast), hoặc cả một Trạng từ/Câu khác (Surprisingly, he passed).',
      'Vị trí trạng từ tần suất (always, usually, often, sometimes, rarely, never): Đứng SAU động từ to be/trợ động từ và ĐỨNG TRƯỚC động từ thường.',
    ],
    coreFormulas: [
      {
        label: 'Cách thành lập Trạng từ cách thức',
        structure: 'Adjective + -ly (careful -> carefully, happy -> happily, simple -> simply)',
        exampleEn: 'She answered every interview question calmly and confidently.',
        exampleVi: 'Cô ấy trả lời mọi câu hỏi phỏng vấn một cách bình tĩnh và tự tin.',
        note: 'Ngoại lệ KHÔNG thêm -ly: good -> well; fast -> fast; hard -> hard; late -> late; early -> early',
      },
      {
        label: 'Vị trí Trạng từ Tần suất',
        structure: 'S + be / Aux + Adv(tần suất) + ...  |  S + Adv(tần suất) + V(thường)',
        exampleEn: 'He is always punctual, and he rarely misses a deadline.',
        exampleVi: 'Anh ấy luôn đúng giờ và hiếm khi trễ hạn.',
      },
      {
        label: 'Trật tự cuối câu M-P-T',
        structure: 'Manner (Cách thức) -> Place (Nơi chốn) -> Time (Thời gian)',
        exampleEn: 'The team worked enthusiastically at the lab all weekend.',
        exampleVi: 'Nhóm đã làm việc hăng say tại phòng lab suốt cuối tuần.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt các cặp trạng từ có -ly đổi hoàn toàn nghĩa: hard (chăm chỉ/mạnh) vs hardly (hầu như không); late (trễ) vs lately (gần đây); near (gần) vs nearly (suýt/gần như).',
        exampleEn: 'He worked hard all year, so he hardly failed any quizzes.',
        exampleVi: 'Anh ấy học chăm chỉ cả năm nên hầu như không trượt bài kiểm tra nào.',
      },
    ],
    signalWords: ['good -> well', 'fast / hard / late (giữ nguyên)', 'hardly = hầu như không', 'lately = gần đây', 'M-P-T'],
    referenceTable: {
      title: 'Bảng Cặp Từ Dễ Nhầm Giữa Tính Từ & Trạng Từ',
      headers: ['Từ gốc', 'Nghĩa (Adj / Adv giữ nguyên)', 'Dạng có -ly', 'Nghĩa dạng có -ly'],
      rows: [
        ['hard', 'chăm chỉ, cứng, mạnh', 'hardly', 'hầu như không (mang nghĩa phủ định)'],
        ['late', 'muộn, trễ', 'lately', 'gần đây (= recently, hay đi với HTHT)'],
        ['near', 'gần (khoảng cách)', 'nearly', 'gần như, suýt nữa (= almost)'],
        ['high', 'cao (độ cao vật lý)', 'highly', 'rất, cực kỳ (highly recommended)'],
        ['free', 'miễn phí', 'freely', 'tự do, thoải mái (speak freely)'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She speaks English very good and works hardly.',
        right: 'She speaks English very well and works hard.',
        reason: 'Bổ nghĩa động từ thường "speaks" dùng trạng từ "well"; làm việc chăm chỉ là "work hard" (không phải "hardly").',
      },
    ],
    quickDrills: [
      {
        prompt: 'I have ___ seen him ___ because he moved to another city.',
        options: ['hard / late', 'hardly / lately', 'hardly / late', 'hard / lately'],
        answerIndex: 1,
        explanationVi: '"hardly" = hầu như không; "lately" = gần đây (đi với Hiện tại hoàn thành).',
      },
      {
        prompt: 'She ___ arrives at the office before 8 a.m. to plan her tasks.',
        options: ['always', 'always is', 'is always', 'never does'],
        answerIndex: 0,
        explanationVi: 'Trạng từ tần suất (always, usually, often) đứng TRƯỚC động từ thường (arrives) và SAU động từ to be.',
      },
      {
        prompt: 'The soup tastes ___; did you add fresh herbs to it?',
        options: ['wonderfully', 'wonderful', 'wonder', 'more wonderfully'],
        answerIndex: 1,
        explanationVi: '"taste" là động từ nối (linking verb) nên theo sau bắt buộc là TÍNH TỪ ("wonderful"), không dùng trạng từ.',
      },
    ],
  },
  {
    id: 'gr-comparisons',
    category: 'adj_adv',
    level: 'B1-B2',
    order: 11,
    title: 'Các Cấp Độ So Sánh (Bằng, Hơn, Nhất, So Sánh Kép & Gấp Bội)',
    subtitle: 'Làm chủ toàn bộ cấu trúc so sánh chuẩn học thuật, bất quy tắc và so sánh đồng tiến The..., the...',
    textbookRef: 'English Grammar in Use – Units 105–108',
    studyMethod: [
      'Phân biệt Tính từ ngắn (1 âm tiết: tall, big; hoặc 2 âm tiết tận cùng -y, -le, -ow, -er: happy, clever, simple) thêm -er/-est với Tính từ dài (>= 2 âm tiết: expensive, modern) dùng more / the most.',
      'Để nhấn mạnh mức độ so sánh hơn, đặt "much / far / a lot / significantly" (nhiều hơn hẳn) hoặc "a bit / slightly" (hơn một chút) ngay trước tính từ so sánh hơn.',
    ],
    coreFormulas: [
      {
        label: 'So sánh bằng & Không bằng',
        structure: 'as + Adj/Adv + as  |  not as/so + Adj/Adv + as  |  the same + (Noun) + as',
        exampleEn: 'This algorithm is twice as fast as the previous version.',
        exampleVi: 'Thuật toán này nhanh gấp đôi phiên bản trước.',
        note: 'So sánh gấp bội: half / twice / three times + as + Adj/Adv + as',
      },
      {
        label: 'So sánh hơn (Comparative)',
        structure: 'Adj/Adv ngắn + -er + than  |  more/less + Adj/Adv dài + than',
        exampleEn: 'Learning systematically is far more effective than cramming overnight.',
        exampleVi: 'Học có hệ thống hiệu quả hơn hẳn so với học nhồi nhét qua đêm.',
      },
      {
        label: 'So sánh nhất (Superlative)',
        structure: 'the + Adj/Adv ngắn + -est  |  the most/least + Adj/Adv dài (+ in/of ...)',
        exampleEn: 'This is the most comprehensive grammar guide I have ever used.',
        exampleVi: 'Đây là tài liệu ngữ pháp đầy đủ nhất tôi từng dùng.',
      },
      {
        label: 'So sánh kép (Càng... càng...)',
        structure: 'The + Comparative + S1 + V1, the + Comparative + S2 + V2',
        exampleEn: 'The more you practice speaking, the more confident you become.',
        exampleVi: 'Bạn càng luyện nói nhiều, bạn càng trở nên tự tin.',
      },
    ],
    usageRules: [
      {
        rule: 'So sánh giữa ĐÚNG 2 đối tượng (of the two ...) dùng "the + so sánh hơn", KHÔNG dùng so sánh nhất.',
        exampleEn: 'Of the two brothers, Minh is the taller.',
        exampleVi: 'Trong hai anh em, Minh là người cao hơn.',
      },
    ],
    signalWords: ['as...as', 'than', 'the ... -est / the most', 'much / far + adj-er', 'The more..., the more...', 'twice as...as'],
    referenceTable: {
      title: 'Bảng Tính Từ / Trạng Từ So Sánh Bất Quy Tắc',
      headers: ['Từ gốc', 'So sánh hơn', 'So sánh nhất', 'Ghi chú'],
      rows: [
        ['good / well', 'better', 'the best', 'tốt / giỏi'],
        ['bad / badly', 'worse', 'the worst', 'tệ / dở'],
        ['far', 'farther / further', 'the farthest / furthest', 'farther (khoảng cách), further (mức độ/thêm)'],
        ['much / many', 'more', 'the most', 'nhiều'],
        ['little', 'less', 'the least', 'ít'],
        ['old', 'older / elder', 'the oldest / eldest', 'elder chỉ dùng cho người trong gia đình'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'This book is more better than that one.',
        right: 'This book is much better than that one.',
        reason: 'Không bao giờ ghép "more" với tính từ đã ở dạng so sánh hơn (better); dùng "much/far" để nhấn mạnh.',
      },
    ],
    quickDrills: [
      {
        prompt: 'The ___ you start preparing, the ___ your final score will be.',
        options: ['early / high', 'earlier / higher', 'earliest / highest', 'more early / more high'],
        answerIndex: 1,
        explanationVi: 'Cấu trúc so sánh kép đồng tiến: The + so sánh hơn (earlier), the + so sánh hơn (higher).',
      },
      {
        prompt: 'This new SSD is ___ faster than the old hard drive.',
        options: ['very', 'far', 'so', 'more'],
        answerIndex: 1,
        explanationVi: 'Để nhấn mạnh mức độ so sánh hơn dùng "much / far / a lot" (KHÔNG dùng "very" trước so sánh hơn!).',
      },
      {
        prompt: 'The stadium can hold three times ___ people ___ the old arena.',
        options: ['as many / as', 'more / than', 'as much / as', 'so many / than'],
        answerIndex: 0,
        explanationVi: 'So sánh gấp bội chuẩn dùng cấu trúc: multiple + as + many/much + N + as (three times as many people as).',
      },
    ],
  },
  {
    id: 'gr-verbs-modals',
    category: 'verbs_modals',
    level: 'B1-B2',
    order: 12,
    title: 'Động Từ & Động Từ Khiếm Khuyết (Modal Verbs + Modal Hoàn Thành)',
    subtitle: 'Làm chủ sắc thái bắt buộc, khuyên nhủ, xin phép và suy đoán quá khứ (must have V3 / should have V3)',
    textbookRef: 'English Grammar in Use – Units 26–37',
    studyMethod: [
      'Quy tắc bất biến của Modal Verbs (can, could, may, might, must, should, will, would, shall): KHÔNG thêm -s ở ngôi 3 số ít, KHÔNG có dạng to-V, và động từ theo sau LUÔN là nguyên mẫu không "to" (V-bare).',
      'Phân biệt cặp kinh điển: MUSTN\'T (cấm tuyệt đối) vs DON\'T HAVE TO / NEEDN\'T (không cần thiết, làm cũng được).',
    ],
    coreFormulas: [
      {
        label: 'Modal Verbs ở Hiện tại / Tương lai',
        structure: 'S + Modal (can/could/may/might/must/should/ought to) + V-bare',
        exampleEn: 'You mustn\'t use a phone during the exam, but you don\'t have to stay until the end.',
        exampleVi: 'Bạn bị cấm dùng điện thoại trong giờ thi, nhưng bạn không bắt buộc phải ở lại tới phút cuối.',
      },
      {
        label: 'Modal Hoàn thành suy đoán / tiếc nuối Quá khứ',
        structure: 'S + must / can\'t / may / might / should / needn\'t + have + V3/ed',
        exampleEn: 'The lights are off; they must have gone out already.',
        exampleVi: 'Đèn tắt hết rồi; chắc chắn họ đã ra ngoài trước đó rồi.',
        note: 'should have V3 = lẽ ra nên làm (nhưng đã không làm); needn\'t have V3 = lẽ ra không cần làm (nhưng đã lỡ làm)',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt MUST (bắt buộc từ ý chí người nói / nội quy) và HAVE TO (bắt buộc do hoàn cảnh khách quan bên ngoài).',
        exampleEn: 'I have to wear a uniform at work every day.',
        exampleVi: 'Tôi phải mặc đồng phục ở chỗ làm mỗi ngày.',
      },
    ],
    signalWords: ['mustn\'t (cấm)', 'don\'t have to (không cần)', 'must have V3 (chắc hẳn đã)', 'can\'t have V3 (chắc chắn không thể đã)', 'should have V3 (lẽ ra nên)'],
    referenceTable: {
      title: 'Bảng Modal Hoàn Thành (Suy Đoán & Đánh Giá Quá Khứ)',
      headers: ['Cấu trúc', 'Sắc thái ý nghĩa', 'Ví dụ chuẩn'],
      rows: [
        ['must have + V3', 'Chắc hẳn đã xảy ra (suy luận logic ~95%)', 'The ground is wet. It must have rained.'],
        ['can\'t / couldn\'t have + V3', 'Chắc chắn KHÔNG thể đã xảy ra', 'He can\'t have lied; he is too honest.'],
        ['may / might / could have + V3', 'Có lẽ đã xảy ra (không chắc chắn)', 'She might have missed the bus.'],
        ['should have + V3', 'Lẽ ra NÊN làm (nhưng đã không làm — tiếc nuối)', 'You should have backed up the database.'],
        ['shouldn\'t have + V3', 'Lẽ ra KHÔNG nên làm (nhưng đã lỡ làm)', 'I shouldn\'t have stayed up so late.'],
        ['needn\'t have + V3', 'Lẽ ra không cần làm (nhưng đã làm rồi)', 'You needn\'t have brought an umbrella; it is sunny.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'She musts to finish the assignment tonight.',
        right: 'She must finish the assignment tonight.',
        reason: 'Modal verb "must" không bao giờ chia -s và không đi với "to".',
      },
    ],
    quickDrills: [
      {
        prompt: 'You ___ have bought so much food; only three guests are coming.',
        options: ['mustn\'t', 'needn\'t', 'can\'t', 'should'],
        answerIndex: 1,
        explanationVi: 'Lẽ ra không cần mua nhiều đồ ăn như vậy (nhưng đã lỡ mua rồi) -> needn\'t have + V3.',
      },
      {
        prompt: 'The lights are off and his car is gone. He ___ have left early.',
        options: ['must', 'can\'t', 'shouldn\'t', 'need'],
        answerIndex: 0,
        explanationVi: 'Suy luận chắc chắn gần 100% cho một sự việc đã xảy ra trong quá khứ -> must have + V3.',
      },
      {
        prompt: 'You ___ park in front of the emergency exit; it is strictly prohibited.',
        options: ['don\'t have to', 'needn\'t', 'mustn\'t', 'might not'],
        answerIndex: 2,
        explanationVi: '"mustn\'t" = CẤM tuyệt đối; còn "don\'t have to" chỉ có nghĩa là không cần thiết.',
      },
    ],
  },
  {
    id: 'gr-gerund-infinitive',
    category: 'verbs_modals',
    level: 'B1-B2',
    order: 13,
    title: 'V-ing (Gerund), To-V (Infinitive) & 12 Quy Tắc Hòa Hợp Chủ–Vị (SVA)',
    subtitle: 'Nhóm động từ theo sau bởi V-ing/To-V, động từ đổi nghĩa và quy tắc chia động từ cho chủ ngữ phức tạp',
    textbookRef: 'English Grammar in Use – Units 53–68 & 79',
    studyMethod: [
      'Cách nhớ nhanh V-ing vs To-V: V-ing thường gắn với hành động ĐÃ XẢY RA, kinh nghiệm hoặc sau MỌI GIỚI TỪ (interested in learning, look forward to meeting); To-V thường hướng tới MỤC ĐÍCH, dự định TƯƠNG LAI (decide to go, hope to pass).',
      'Khi chia động từ (Subject-Verb Agreement), luôn gạch chân DANH TỪ TRUNG TÂM của chủ ngữ, bỏ qua cụm giới từ xen giữa (The quality [of these products] IS excellent).',
    ],
    coreFormulas: [
      {
        label: 'Động từ + V-ing (Gerund)',
        structure: 'enjoy / avoid / suggest / mind / finish / practice / consider / admit / deny / keep + V-ing',
        exampleEn: 'I suggest reviewing the tense table before taking the quiz.',
        exampleVi: 'Tôi đề nghị ôn lại bảng các thì trước khi làm bài kiểm tra.',
      },
      {
        label: 'Động từ + To-V (Infinitive)',
        structure: 'decide / hope / want / plan / promise / refuse / agree / manage / afford / expect + to V',
        exampleEn: 'She managed to solve all twenty exercises in ten minutes.',
        exampleVi: 'Cô ấy đã xoay xở giải xong cả 20 bài tập trong 10 phút.',
      },
      {
        label: 'Động từ đổi nghĩa khi đi với V-ing vs To-V',
        structure: 'remember / forget / stop / regret / try + V-ing (quá khứ/dừng hẳn/thử)  |  + to V (nhiệm vụ/dừng để làm/cố gắng)',
        exampleEn: 'He stopped smoking last year, and today he stopped to buy some fruit.',
        exampleVi: 'Năm ngoái anh ấy bỏ thuốc lá, còn hôm nay anh ấy dừng lại để mua trái cây.',
      },
      {
        label: 'Hòa hợp Chủ–Vị (SVA) với cụm đặc biệt',
        structure: 'The number of + Ns + V(ít)  |  A number of + Ns + V(nhiều)  |  Either A or B + V(theo B)',
        exampleEn: 'Neither the teacher nor the students were late for the workshop.',
        exampleVi: 'Cả giáo viên lẫn các học sinh đều không đến muộn buổi hội thảo.',
      },
    ],
    usageRules: [
      {
        rule: 'Cấu trúc "S1 + as well as / along with / together with + S2" chia động từ theo chủ ngữ ĐẦU TIÊN (S1).',
        exampleEn: 'The manager, along with his assistants, is attending the conference.',
        exampleVi: 'Giám đốc cùng với các trợ lý đang tham dự hội nghị.',
      },
    ],
    signalWords: ['look forward to + V-ing', 'stop + V-ing vs to V', 'The number of + V(ít)', 'A number of + V(nhiều)', 'Neither A nor B (chia theo B)'],
    referenceTable: {
      title: 'Bảng 6 Quy Tắc Hòa Hợp Chủ–Vị (SVA) Hay Ra Thi Nhất',
      headers: ['Cấu trúc chủ ngữ', 'Chia động từ', 'Ví dụ chuẩn'],
      rows: [
        ['A number of + N số nhiều', 'Số nhiều (are / have)', 'A number of students are absent today.'],
        ['The number of + N số nhiều', 'Số ít (is / has)', 'The number of applicants is rising.'],
        ['Either A or B / Neither A nor B / Not only A but also B', 'Theo B (gần động từ nhất)', 'Either you or she has to sign this.'],
        ['S1 + together with / as well as / accompanied by + S2', 'Theo S1 (chủ ngữ đầu)', 'The CEO, as well as the staff, agrees.'],
        ['Khoảng thời gian / Tiền bạc / Khoảng cách / Cân nặng', 'Số ít (coi như 1 đơn vị)', 'Five hundred dollars is too much.'],
        ['V-ing / Mệnh đề danh từ làm chủ ngữ', 'Số ít', 'Reading books daily improves vocabulary.'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'I look forward to hear from you soon.',
        right: 'I look forward to hearing from you soon.',
        reason: '"to" trong "look forward to / be used to / object to" là GIỚI TỪ nên theo sau phải là V-ing.',
      },
    ],
    quickDrills: [
      {
        prompt: 'The number of electric cars on the road ___ dramatically in recent years.',
        options: ['have increased', 'has increased', 'are increasing', 'increase'],
        answerIndex: 1,
        explanationVi: '"The number of + N số nhiều" nhấn mạnh CON SỐ -> chia động từ số ít (has increased).',
      },
      {
        prompt: 'Please remember ___ the door before you leave the house.',
        options: ['locking', 'to lock', 'lock', 'locked'],
        answerIndex: 1,
        explanationVi: '"remember to V" = nhớ phải làm 1 nhiệm vụ chưa thực hiện (khóa cửa trước khi ra ngoài).',
      },
    ],
  },
  {
    id: 'gr-prepositions-conjunctions',
    category: 'prepositions_conj',
    level: 'B1-B2',
    order: 14,
    title: 'Giới Từ Chuẩn (AT – ON – IN) & Liên Từ (FANBOYS, Nguyên Nhân, Nhượng Bộ)',
    subtitle: 'Quy tắc tam giác AT-ON-IN cho thời gian/nơi chốn và phân biệt Because/Because of, Although/Despite',
    textbookRef: 'English Grammar in Use – Units 113–136',
    studyMethod: [
      'Nhớ Tam giác ngược Thời gian & Nơi chốn: IN (rộng nhất: thế kỷ, năm, mùa, tháng, thành phố, không gian kín) -> ON (trung bình: ngày cụ thể, thứ, bề mặt phẳng) -> AT (hẹp nhất: giờ chính xác, điểm cụ thể).',
      'Quy tắc cốt lõi về Liên từ: Mệnh đề (S + V) đi với BECAUSE / ALTHOUGH / THOUGH / EVEN THOUGH; Cụm danh từ hoặc V-ing đi với BECAUSE OF / DUE TO / DESPITE / IN SPITE OF.',
    ],
    coreFormulas: [
      {
        label: 'Giới từ Thời gian & Nơi chốn (AT – ON – IN)',
        structure: 'AT (giờ/điểm)  |  ON (thứ/ngày/bề mặt)  |  IN (tháng/năm/mùa/thành phố)',
        exampleEn: 'The workshop begins at 9 a.m. on Monday in October in Hanoi.',
        exampleVi: 'Hội thảo bắt đầu lúc 9 giờ sáng thứ Hai trong tháng Mười tại Hà Nội.',
      },
      {
        label: 'Nguyên nhân (Because vs Because of)',
        structure: 'Because / Since / As + S + V  ||  Because of / Due to / Owing to + Noun / V-ing',
        exampleEn: 'The flight was delayed because of the heavy fog (because it was foggy).',
        exampleVi: 'Chuyến bay bị hoãn vì sương mù dày đặc.',
      },
      {
        label: 'Nhượng bộ (Although vs Despite)',
        structure: 'Although / Though / Even though + S + V  ||  Despite / In spite of + Noun / V-ing',
        exampleEn: 'Despite the difficult syllabus, she achieved Band 8.0 in IELTS.',
        exampleVi: 'Mặc dù chương trình học khó, cô ấy vẫn đạt IELTS 8.0.',
        note: 'Không bao giờ dùng "Although ... but ..." trong cùng một câu!',
      },
      {
        label: 'Liên từ đẳng lập FANBOYS & Tương quan',
        structure: 'For, And, Nor, But, Or, Yet, So  ||  both...and / not only...but also / either...or / neither...nor',
        exampleEn: 'She is not only fluent in English but also skilled in data science.',
        exampleVi: 'Cô ấy không chỉ thông thạo tiếng Anh mà còn giỏi khoa học dữ liệu.',
      },
    ],
    usageRules: [
      {
        rule: 'Phân biệt "in time" (kịp lúc, còn dư thời gian) vs "on time" (đúng giờ chính xác, không sớm không muộn).',
        exampleEn: 'The train departed on time, and we arrived just in time to board.',
        exampleVi: 'Tàu khởi hành đúng giờ, và chúng tôi tới vừa kịp lúc để lên tàu.',
      },
    ],
    signalWords: ['AT 7 p.m. / at night', 'ON Monday / on May 1st', 'IN 2026 / in summer', 'Because + S+V', 'Despite + N/V-ing'],
    referenceTable: {
      title: 'Bảng Đối Chiếu Liên Từ Nguyên Nhân – Nhượng Bộ – Mục Đích',
      headers: ['Chức năng', 'Đi với Mệnh đề (S + V)', 'Đi với Cụm Danh từ / V-ing'],
      rows: [
        ['Nguyên nhân (Bởi vì)', 'because / since / as', 'because of / due to / owing to'],
        ['Nhượng bộ (Mặc dù)', 'although / though / even though', 'despite / in spite of'],
        ['Mục đích (Để mà)', 'so that / in order that + S + can/could V', 'to / in order to / so as to + V-bare'],
        ['Tương phản (Tuy nhiên)', 'however / nevertheless (sau chấm/chấm phẩy)', 'in contrast to / unlike + Noun'],
      ],
    },
    commonMistakes: [
      {
        wrong: 'Although he was tired, but he finished the report.',
        right: 'Although he was tired, he finished the report.',
        reason: 'Đã dùng "Although" ở mệnh đề đầu thì KHÔNG dùng thêm "but" ở mệnh đề sau.',
      },
      {
        wrong: 'Despite of the rain, we went hiking.',
        right: 'Despite the rain (hoặc In spite of the rain), we went hiking.',
        reason: '"Despite" không đi với "of"; chỉ có "In spite of" mới có "of".',
      },
    ],
    quickDrills: [
      {
        prompt: '___ his lack of experience, he performed remarkably well in the interview.',
        options: ['Although', 'Despite', 'Because', 'Even though'],
        answerIndex: 1,
        explanationVi: '"his lack of experience" là Cụm danh từ (không có động từ chính) mang nghĩa nhượng bộ -> Despite.',
      },
      {
        prompt: 'The international conference will begin ___ 9:00 a.m. ___ Monday morning.',
        options: ['in / on', 'at / on', 'on / in', 'at / in'],
        answerIndex: 1,
        explanationVi: 'Giờ cụ thể dùng AT (at 9:00 a.m.); thứ / buổi của một ngày cụ thể dùng ON (on Monday morning).',
      },
      {
        prompt: 'The flight was delayed for three hours ___ severe thunderstorms.',
        options: ['because', 'due to', 'although', 'since'],
        answerIndex: 1,
        explanationVi: '"severe thunderstorms" là cụm danh từ -> dùng giới từ chỉ nguyên nhân "due to / because of".',
      },
    ],
  },
];
