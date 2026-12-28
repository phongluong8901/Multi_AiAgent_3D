/**
 * Complete English Alphabet (A-Z), Classical & Academic Latin Phonetics,
 * 7 Cambridge Rhyme Families, NATO Phonetic Spelling, Phonics Patterns,
 * and Vietnamese Learner Articulation Guides.
 * Strictly zero emojis.
 */

export type AlphabetLetterKind = 'vowel' | 'semivowel' | 'consonant';

export type AlphabetRhymeGroupId =
  | 'ei'
  | 'ii'
  | 'eh'
  | 'ai'
  | 'ou'
  | 'ju'
  | 'ar';

export interface AlphabetRhymeGroupSpec {
  id: AlphabetRhymeGroupId;
  label: string;
  ipa: string;
  vietHint: string;
  color: string;
  letters: string[];
  descriptionVi: string;
}

export interface PhonicsWordExample {
  word: string;
  ipa: string;
  vi: string;
}

export interface LetterPhonicsPattern {
  soundIpa: string;
  labelVi: string;
  ruleVi: string;
  examples: PhonicsWordExample[];
}

export interface AlphabetLetterEntry {
  letter: string;
  lower: string;
  index: number;
  kind: AlphabetLetterKind;
  rhymeGroup: AlphabetRhymeGroupId;
  ipaUs: string;
  ipaUk: string;
  vietReadUs: string;
  vietReadUk: string;
  /** Unambiguous TTS spelling prompt so WebSpeech/Edge TTS reads the letter name clearly */
  ttsUs: string;
  ttsUk: string;
  latinName: string;
  latinIpa: string;
  latinOriginVi: string;
  latinContrastVi: string;
  mouthTipVi: string;
  commonMistakeVi: string;
  natoWord: string;
  natoIpa: string;
  phonics: LetterPhonicsPattern[];
}

export interface LatinVowelShiftRow {
  letter: string;
  latinIpa: string;
  latinReadVi: string;
  englishNameIpa: string;
  englishNameVi: string;
  shortSoundIpa: string;
  shortExample: PhonicsWordExample;
  longSoundIpa: string;
  longExample: PhonicsWordExample;
  shiftNoteVi: string;
}

export interface LatinPhonicsRuleEntry {
  id: string;
  pattern: string;
  category: 'digraph' | 'latin_root' | 'silent' | 'ending';
  categoryLabelVi: string;
  soundsIpa: string;
  titleVi: string;
  explanationVi: string;
  examples: PhonicsWordExample[];
  tipVi: string;
}

export const ALPHABET_RHYME_GROUPS: AlphabetRhymeGroupSpec[] = [
  {
    id: 'ei',
    label: 'Nhóm /eɪ/',
    ipa: '/eɪ/',
    vietHint: 'vần "ây"',
    color: '#38bdf8',
    letters: ['A', 'H', 'J', 'K'],
    descriptionVi: '4 chữ kết thúc bằng nguyên âm đôi /eɪ/ — chú ý H có âm gió /tʃ/ ở cuối, J bật /dʒ/.',
  },
  {
    id: 'ii',
    label: 'Nhóm /iː/',
    ipa: '/iː/',
    vietHint: 'vần "i" dài',
    color: '#10b981',
    letters: ['B', 'C', 'D', 'E', 'G', 'P', 'T', 'V', 'Z'],
    descriptionVi: '9 chữ (giọng Mỹ gồm cả Z /ziː/) đọc kéo dài âm /iː/, môi bè sang hai bên như đang cười.',
  },
  {
    id: 'eh',
    label: 'Nhóm /e/',
    ipa: '/e/',
    vietHint: 'vần "e" ngắn',
    color: '#f59e0b',
    letters: ['F', 'L', 'M', 'N', 'S', 'X', 'Z'],
    descriptionVi: 'Nhóm mở đầu bằng nguyên âm ngắn /e/ (giọng Anh gồm cả Z /zed/) rồi đóng vào phụ âm cuối rõ.',
  },
  {
    id: 'ai',
    label: 'Nhóm /aɪ/',
    ipa: '/aɪ/',
    vietHint: 'vần "ai"',
    color: '#a855f7',
    letters: ['I', 'Y'],
    descriptionVi: 'Chỉ 2 chữ đọc theo vần /aɪ/ — người Việt hay nhầm I (/aɪ/) với E (/iː/) do thói quen Latinh.',
  },
  {
    id: 'ou',
    label: 'Nhóm /oʊ/',
    ipa: '/oʊ/ – /əʊ/',
    vietHint: 'vần "âu"',
    color: '#ec4899',
    letters: ['O'],
    descriptionVi: 'Chữ cái duy nhất thuộc nhóm vần tròn môi /oʊ/ (Mỹ) hoặc /əʊ/ (Anh).',
  },
  {
    id: 'ju',
    label: 'Nhóm /juː/',
    ipa: '/juː/',
    vietHint: 'vần "iu"',
    color: '#06b6d4',
    letters: ['Q', 'U', 'W'],
    descriptionVi: '3 chữ chứa vần /juː/ (tròn môi ở cuối). W là "double U" (hai chữ U ghép lại theo gốc Latinh).',
  },
  {
    id: 'ar',
    label: 'Nhóm /ɑːr/',
    ipa: '/ɑːr/ – /ɑː/',
    vietHint: 'vần "a-rờ"',
    color: '#f43f5e',
    letters: ['R'],
    descriptionVi: 'Chữ cái duy nhất có nguyên âm mở dài /ɑː/; giọng Mỹ cong nhẹ đầu lưỡi về sau, giọng Anh buông thoáng.',
  },
];

export const ENGLISH_ALPHABET_ENTRIES: AlphabetLetterEntry[] = [
  {
    letter: 'A',
    lower: 'a',
    index: 1,
    kind: 'vowel',
    rhymeGroup: 'ei',
    ipaUs: '/eɪ/',
    ipaUk: '/eɪ/',
    vietReadUs: 'ây',
    vietReadUk: 'ây',
    ttsUs: 'ay',
    ttsUk: 'ay',
    latinName: 'A (Alpha)',
    latinIpa: '/a/ – /aː/',
    latinOriginVi: 'Bắt nguồn từ chữ Alpha của Hy Lạp và chữ A Latinh cổ điển (biểu tượng đầu bò xoay ngược).',
    latinContrastVi: 'Latinh & Tiếng Việt đọc mở thẳng là /a/, còn tên chữ cái Tiếng Anh trượt đôi thành /eɪ/ do Đại Dịch Chuyển Nguyên Âm.',
    mouthTipVi: 'Mở miệng vừa ở âm /e/ rồi khép nhẹ nâng lưỡi lên /ɪ/ thành một hơi mượt /eɪ/, không tách rời hai âm.',
    commonMistakeVi: 'Đọc tên chữ A thành "a" theo tiếng Việt hoặc nhầm sang chữ E/I khi đánh vần email.',
    natoWord: 'Alpha',
    natoIpa: '/ˈælfə/',
    phonics: [
      {
        soundIpa: '/æ/',
        labelVi: 'A ngắn (mở miệng rộng)',
        ruleVi: 'Thường gặp khi a đứng trước phụ âm cuối trong âm tiết có trọng âm, như cat. Có ngoại lệ như all.',
        examples: [
          { word: 'cat', ipa: '/kæt/', vi: 'con mèo' },
          { word: 'map', ipa: '/mæp/', vi: 'bản đồ' },
        ],
      },
      {
        soundIpa: '/eɪ/',
        labelVi: 'A dài (tên chữ cái)',
        ruleVi: 'Thường gặp ở mẫu a…e hoặc ai, ay. So sánh late với have và rain với said.',
        examples: [
          { word: 'cake', ipa: '/keɪk/', vi: 'bánh ngọt' },
          { word: 'rain', ipa: '/reɪn/', vi: 'cơn mưa' },
        ],
      },
      {
        soundIpa: '/ə/',
        labelVi: 'Âm Schwa nhẹ',
        ruleVi: 'Âm tiết không nhấn có thể giảm về /ə/. Trong banana, nghe chữ a đầu và cuối.',
        examples: [
          { word: 'about', ipa: '/əˈbaʊt/', vi: 'về, khoảng' },
          { word: 'banana', ipa: '/bəˈnænə/', vi: 'quả chuối' },
        ],
      },
    ],
  },
  {
    letter: 'B',
    lower: 'b',
    index: 2,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/biː/',
    ipaUk: '/biː/',
    vietReadUs: 'bi',
    vietReadUk: 'bi',
    ttsUs: 'bee',
    ttsUk: 'bee',
    latinName: 'Be (Beta)',
    latinIpa: '/beː/',
    latinOriginVi: 'Từ chữ Beta (Hy Lạp) chuyển sang chữ Be của bảng chữ cái Latinh La Mã.',
    latinContrastVi: 'Latinh đọc /beː/ (vần ê), tiếng Anh nâng nguyên âm lên /biː/ (vần i dài). Phụ âm /b/ giữ nguyên hữu thanh.',
    mouthTipVi: 'Mím chặt hai môi, rung dây thanh quản ở cổ họng rồi bật nhẹ ra /b/, KHÔNG phì hơi mạnh như P.',
    commonMistakeVi: 'Phát âm nhầm B và P hoặc đọc B thành âm "bờ" nặng thiếu độ căng môi.',
    natoWord: 'Bravo',
    natoIpa: '/ˈbrɑːvoʊ/',
    phonics: [
      {
        soundIpa: '/b/',
        labelVi: 'Phụ âm tắc môi hữu thanh',
        ruleVi: 'Hầu hết vị trí đầu và giữa từ',
        examples: [
          { word: 'book', ipa: '/bʊk/', vi: 'quyển sách' },
          { word: 'habit', ipa: '/ˈhæbɪt/', vi: 'thói quen' },
        ],
      },
      {
        soundIpa: '(câm)',
        labelVi: 'B câm sau M hoặc trước T',
        ruleVi: 'Tổ hợp -mb ở cuối từ và -bt gốc Latinh',
        examples: [
          { word: 'climb', ipa: '/klaɪm/', vi: 'leo trèo' },
          { word: 'doubt', ipa: '/daʊt/', vi: 'nghi ngờ' },
        ],
      },
    ],
  },
  {
    letter: 'C',
    lower: 'c',
    index: 3,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/siː/',
    ipaUk: '/siː/',
    vietReadUs: 'xi',
    vietReadUk: 'xi',
    ttsUs: 'see',
    ttsUk: 'see',
    latinName: 'Ce (Gamma)',
    latinIpa: '/keː/',
    latinOriginVi: 'Người La Mã chuyển chữ Gamma của Hy Lạp thành C; trong Latinh cổ điển C LUÔN đọc là /k/ (Caesar = /kae.sar/).',
    latinContrastVi: 'Latinh cổ điển chỉ đọc /k/, nhưng tiếng Anh chịu ảnh hưởng Pháp nên C tách đôi: /s/ trước e, i, y và /k/ trước a, o, u.',
    mouthTipVi: 'Tên chữ C đọc /siː/ với đầu lưỡi gần lợi trên đẩy luồng gió xì mảnh /s/ (không rung cổ họng).',
    commonMistakeVi: 'Đọc C thành "xê" theo tiếng Việt hoặc đọc cứng /k/ ở các từ như "city", "bicycle", "accent".',
    natoWord: 'Charlie',
    natoIpa: '/ˈtʃɑːrli/',
    phonics: [
      {
        soundIpa: '/k/',
        labelVi: 'C cứng (gốc Latinh)',
        ruleVi: 'Trước a, o, u, phụ âm hoặc cuối từ',
        examples: [
          { word: 'code', ipa: '/koʊd/', vi: 'mã lệnh' },
          { word: 'music', ipa: '/ˈmjuːzɪk/', vi: 'âm nhạc' },
        ],
      },
      {
        soundIpa: '/s/',
        labelVi: 'C mềm (ảnh hưởng Pháp-Latinh)',
        ruleVi: 'Đứng ngay trước nguyên âm e, i, y',
        examples: [
          { word: 'city', ipa: '/ˈsɪti/', vi: 'thành phố' },
          { word: 'center', ipa: '/ˈsentər/', vi: 'trung tâm' },
        ],
      },
    ],
  },
  {
    letter: 'D',
    lower: 'd',
    index: 4,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/diː/',
    ipaUk: '/diː/',
    vietReadUs: 'đi',
    vietReadUk: 'đi',
    ttsUs: 'dee',
    ttsUk: 'dee',
    latinName: 'De (Delta)',
    latinIpa: '/deː/',
    latinOriginVi: 'Bắt nguồn từ chữ Delta (Δ) của Hy Lạp, sang Latinh trở thành chữ D tròn lưng.',
    latinContrastVi: 'Khác với chữ "d" tiếng Việt (đọc là /z/ hoặc /j/), chữ D trong Latinh và Tiếng Anh tương ứng với âm "đ" (hữu thanh đầu lưỡi).',
    mouthTipVi: 'Đặt đầu lưỡi chạm nhẹ gờ lợi ngay sau răng cửa trên, rung dây thanh quản rồi bật nhanh thành /diː/.',
    commonMistakeVi: 'Đọc D thành "dê" hoặc "gi" theo chính tả tiếng Việt, hoặc nuốt mất âm /d/ ở cuối từ như "good, need".',
    natoWord: 'Delta',
    natoIpa: '/ˈdeltə/',
    phonics: [
      {
        soundIpa: '/d/',
        labelVi: 'Phụ âm tắc lợi hữu thanh',
        ruleVi: 'Đầu, giữa và cuối từ (bật nhẹ cuối từ)',
        examples: [
          { word: 'data', ipa: '/ˈdeɪtə/', vi: 'dữ liệu' },
          { word: 'cloud', ipa: '/klaʊd/', vi: 'đám mây' },
        ],
      },
      {
        soundIpa: '/t/ – /d/ – /ɪd/',
        labelVi: 'Đuôi quá khứ -ed',
        ruleVi: 'Phụ thuộc âm cuối động từ gốc',
        examples: [
          { word: 'worked', ipa: '/wɜːrkt/', vi: 'đã làm việc' },
          { word: 'needed', ipa: '/ˈniːdɪd/', vi: 'đã cần' },
        ],
      },
    ],
  },
  {
    letter: 'E',
    lower: 'e',
    index: 5,
    kind: 'vowel',
    rhymeGroup: 'ii',
    ipaUs: '/iː/',
    ipaUk: '/iː/',
    vietReadUs: 'i (dài)',
    vietReadUk: 'i (dài)',
    ttsUs: 'ee',
    ttsUk: 'ee',
    latinName: 'E (Epsilon)',
    latinIpa: '/e/ – /eː/',
    latinOriginVi: 'Xuất phát từ chữ Epsilon (Ε) Hy Lạp, giữ nguyên hình chữ E trong hệ Latinh.',
    latinContrastVi: 'BẪY LỚN NHẤT: Latinh và tiếng Việt đọc E là /e/, nhưng tên chữ E trong tiếng Anh đọc là /iː/ (giống chữ I tiếng Việt)!',
    mouthTipVi: 'Kéo nhẹ khóe miệng sang hai bên, nâng thân lưỡi cao về phía trước và kéo dài hơi /iː/.',
    commonMistakeVi: 'Nghe /iː/ nhưng viết nhầm chữ I, hoặc đọc chữ E thành "e" khi đánh vần mật khẩu/tên miền.',
    natoWord: 'Echo',
    natoIpa: '/ˈekoʊ/',
    phonics: [
      {
        soundIpa: '/e/',
        labelVi: 'E ngắn (giống Latinh)',
        ruleVi: 'Trong âm tiết đóng giữa 2 phụ âm',
        examples: [
          { word: 'bed', ipa: '/bed/', vi: 'cái giường' },
          { word: 'desk', ipa: '/desk/', vi: 'bàn làm việc' },
        ],
      },
      {
        soundIpa: '/iː/',
        labelVi: 'E dài',
        ruleVi: 'Âm tiết mở hoặc tổ hợp ee, ea',
        examples: [
          { word: 'tree', ipa: '/triː/', vi: 'cái cây' },
          { word: 'clean', ipa: '/kliːn/', vi: 'sạch sẽ' },
        ],
      },
      {
        soundIpa: '(câm)',
        labelVi: 'Magic E cuối từ',
        ruleVi: 'Không đọc nhưng kéo nguyên âm trước thành âm dài',
        examples: [
          { word: 'make', ipa: '/meɪk/', vi: 'tạo ra' },
          { word: 'time', ipa: '/taɪm/', vi: 'thời gian' },
        ],
      },
    ],
  },
  {
    letter: 'F',
    lower: 'f',
    index: 6,
    kind: 'consonant',
    rhymeGroup: 'eh',
    ipaUs: '/ef/',
    ipaUk: '/ef/',
    vietReadUs: 'ép-phờ',
    vietReadUk: 'ép-phờ',
    ttsUs: 'eff',
    ttsUk: 'eff',
    latinName: 'Ef (Digamma)',
    latinIpa: '/ef/',
    latinOriginVi: 'Lấy từ ký tự Digamma cổ, được người La Mã định chuẩn cho âm xát môi-răng /f/.',
    latinContrastVi: 'Cả Latinh và Tiếng Anh đều đọc /ef/ rất nhất quán. Tiếng Việt viết âm này là "ph" thay vì "f".',
    mouthTipVi: 'Đọc /e/ ngắn rồi đặt nhẹ răng cửa trên chạm môi dưới, thổi luồng gió /f/ (không rung họng).',
    commonMistakeVi: 'Đọc thành "ép" đóng chặt hai môi như âm /p/, làm mất luồng gió /f/ đặc trưng.',
    natoWord: 'Foxtrot',
    natoIpa: '/ˈfɑːkstrɑːt/',
    phonics: [
      {
        soundIpa: '/f/',
        labelVi: 'Âm xát môi-răng vô thanh',
        ruleVi: 'Mọi vị trí trong từ (trừ từ "of" đọc /v/)',
        examples: [
          { word: 'focus', ipa: '/ˈfoʊkəs/', vi: 'tập trung' },
          { word: 'leaf', ipa: '/liːf/', vi: 'chiếc lá' },
        ],
      },
      {
        soundIpa: '/v/',
        labelVi: 'Ngoại lệ duy nhất: of',
        ruleVi: 'Giới từ "of" đọc hữu thanh /əv/ hoặc /ʌv/',
        examples: [
          { word: 'of', ipa: '/əv/', vi: 'của' },
          { word: 'off', ipa: '/ɔːf/', vi: 'tắt (2 chữ f đọc /f/)' },
        ],
      },
    ],
  },
  {
    letter: 'G',
    lower: 'g',
    index: 7,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/dʒiː/',
    ipaUk: '/dʒiː/',
    vietReadUs: 'gi (bật mạnh)',
    vietReadUk: 'gi (bật mạnh)',
    ttsUs: 'jee',
    ttsUk: 'jee',
    latinName: 'Ge (C cải biến)',
    latinIpa: '/geː/',
    latinOriginVi: 'Do người La Mã thế kỷ 3 TCN sáng tạo bằng cách thêm nét gạch ngang vào chữ C để tách âm /g/ khỏi /k/.',
    latinContrastVi: 'Latinh cổ luôn đọc cứng /g/, còn tên chữ G tiếng Anh đọc bật môi /dʒiː/ (dễ nhầm với J /dʒeɪ/).',
    mouthTipVi: 'Chu nhẹ môi, ép mặt lưỡi lên ngạc cứng, rung thanh quản và bật mạnh âm /dʒ/ rồi nối sang /iː/.',
    commonMistakeVi: 'Nhầm lẫn kinh điển giữa G (/dʒiː/) và J (/dʒeɪ/) — mẹo nhớ: G vần I, J vần ÂY!',
    natoWord: 'Golf',
    natoIpa: '/ɡɑːlf/',
    phonics: [
      {
        soundIpa: '/ɡ/',
        labelVi: 'G cứng (gốc Latinh & Đức)',
        ruleVi: 'Trước a, o, u và nhiều từ gốc Germanic (get, give)',
        examples: [
          { word: 'goal', ipa: '/ɡoʊl/', vi: 'mục tiêu' },
          { word: 'guide', ipa: '/ɡaɪd/', vi: 'hướng dẫn' },
        ],
      },
      {
        soundIpa: '/dʒ/',
        labelVi: 'G mềm',
        ruleVi: 'Thường xuất hiện trước e, i, y trong từ gốc Latinh/Pháp',
        examples: [
          { word: 'giant', ipa: '/ˈdʒaɪənt/', vi: 'khổng lồ' },
          { word: 'energy', ipa: '/ˈenərdʒi/', vi: 'năng lượng' },
        ],
      },
    ],
  },
  {
    letter: 'H',
    lower: 'h',
    index: 8,
    kind: 'consonant',
    rhymeGroup: 'ei',
    ipaUs: '/eɪtʃ/',
    ipaUk: '/eɪtʃ/',
    vietReadUs: 'ây-ch',
    vietReadUk: 'ây-ch',
    ttsUs: 'aitch',
    ttsUk: 'aitch',
    latinName: 'Ha (Eta)',
    latinIpa: '/haː/',
    latinOriginVi: 'Bắt nguồn từ chữ Eta Hy Lạp, trong Latinh đọc là /haː/ (âm hơi thở thanh hầu).',
    latinContrastVi: 'Tiếng Việt đọc "hắt/hát" gần gốc Latinh "Ha", nhưng Tiếng Anh đọc là /eɪtʃ/ (KHÔNG có âm /h/ ở đầu trong giọng chuẩn!).',
    mouthTipVi: 'Đọc rõ nguyên âm đôi /eɪ/ rồi chu môi bật dứt khoát âm gió vô thanh /tʃ/ ở cuối: /eɪtʃ/.',
    commonMistakeVi: 'Đọc thành "hết" hoặc "hát" (lỗi cực phổ biến ở người Việt khi đọc "HTTP", "HTML", "HD").',
    natoWord: 'Hotel',
    natoIpa: '/hoʊˈtel/',
    phonics: [
      {
        soundIpa: '/h/',
        labelVi: 'Âm hơi thanh hầu vô thanh',
        ruleVi: 'Đầu từ trước nguyên âm — thổi hơi nhẹ từ họng',
        examples: [
          { word: 'house', ipa: '/haʊs/', vi: 'ngôi nhà' },
          { word: 'hello', ipa: '/həˈloʊ/', vi: 'xin chào' },
        ],
      },
      {
        soundIpa: '(câm)',
        labelVi: 'H câm (gốc Latinh-Pháp)',
        ruleVi: 'Một số từ kinh điển nên dùng mạo từ "an"',
        examples: [
          { word: 'hour', ipa: '/aʊər/', vi: 'giờ đồng hồ' },
          { word: 'honest', ipa: '/ˈɑːnɪst/', vi: 'trung thực' },
        ],
      },
    ],
  },
  {
    letter: 'I',
    lower: 'i',
    index: 9,
    kind: 'vowel',
    rhymeGroup: 'ai',
    ipaUs: '/aɪ/',
    ipaUk: '/aɪ/',
    vietReadUs: 'ai',
    vietReadUk: 'ai',
    ttsUs: 'eye',
    ttsUk: 'eye',
    latinName: 'I (Iota)',
    latinIpa: '/i/ – /iː/',
    latinOriginVi: 'Từ chữ Iota Hy Lạp; trong Latinh cổ đại, I kiêm luôn cả vai trò của chữ J ngày nay.',
    latinContrastVi: 'Latinh & Tiếng Việt đọc là /i/, còn tên chữ I tiếng Anh trượt đôi thành /aɪ/ (đọc giống từ "eye" = mắt).',
    mouthTipVi: 'Mở miệng tự nhiên ở /a/ rồi trượt nhẹ hàm lên /ɪ/ thành /aɪ/, giữ khẩu hình thả lỏng.',
    commonMistakeVi: 'Nhầm chữ I (/aɪ/) với chữ E (/iː/) và chữ A (/eɪ/) khi đánh vần ID hoặc địa chỉ email.',
    natoWord: 'India',
    natoIpa: '/ˈɪndiə/',
    phonics: [
      {
        soundIpa: '/ɪ/',
        labelVi: 'I ngắn (thả lỏng)',
        ruleVi: 'Trong âm tiết đóng — ngắn và hơi thiên về âm "ư/ê" nhẹ',
        examples: [
          { word: 'sit', ipa: '/sɪt/', vi: 'ngồi' },
          { word: 'system', ipa: '/ˈsɪstəm/', vi: 'hệ thống' },
        ],
      },
      {
        soundIpa: '/aɪ/',
        labelVi: 'I dài (tên chữ cái)',
        ruleVi: 'Khi có Magic E (i_e), -igh, hoặc âm tiết mở',
        examples: [
          { word: 'time', ipa: '/taɪm/', vi: 'thời gian' },
          { word: 'light', ipa: '/laɪt/', vi: 'ánh sáng' },
        ],
      },
    ],
  },
  {
    letter: 'J',
    lower: 'j',
    index: 10,
    kind: 'consonant',
    rhymeGroup: 'ei',
    ipaUs: '/dʒeɪ/',
    ipaUk: '/dʒeɪ/',
    vietReadUs: 'giây (bật mạnh)',
    vietReadUk: 'giây (bật mạnh)',
    ttsUs: 'jay',
    ttsUk: 'jay',
    latinName: 'I longa (I dài)',
    latinIpa: '/j/ (như "d" miền Nam / y)',
    latinOriginVi: 'Chữ cái trẻ nhất bảng Latinh (tách ra từ chữ I vào thế kỷ 16 bởi Gian Giorgio Trissino).',
    latinContrastVi: 'Trong Latinh/Đức/Hà Lan, J đọc nhẹ là /j/ (như "ya"), nhưng tiếng Anh mượn cách đọc mạnh /dʒ/ của tiếng Pháp cổ.',
    mouthTipVi: 'Chu môi tròn vừa phải, bật âm hữu thanh /dʒ/ mạnh rồi nối mượt sang vần /eɪ/: /dʒeɪ/.',
    commonMistakeVi: 'Đọc J thành "di" (nhầm sang G) hoặc đọc nhẹ như âm "z/d" tiếng Việt thiếu độ bật môi.',
    natoWord: 'Juliett',
    natoIpa: '/ˌdʒuːliˈet/',
    phonics: [
      {
        soundIpa: '/dʒ/',
        labelVi: 'Phụ âm tắc-xát hữu thanh',
        ruleVi: 'Nhất quán gần như 100% trong từ vựng tiếng Anh',
        examples: [
          { word: 'job', ipa: '/dʒɑːb/', vi: 'công việc' },
          { word: 'project', ipa: '/ˈprɑːdʒekt/', vi: 'dự án' },
        ],
      },
    ],
  },
  {
    letter: 'K',
    lower: 'k',
    index: 11,
    kind: 'consonant',
    rhymeGroup: 'ei',
    ipaUs: '/keɪ/',
    ipaUk: '/keɪ/',
    vietReadUs: 'khây (bật hơi)',
    vietReadUk: 'khây (bật hơi)',
    ttsUs: 'kay',
    ttsUk: 'kay',
    latinName: 'Ka (Kappa)',
    latinIpa: '/kaː/',
    latinOriginVi: 'Từ chữ Kappa Hy Lạp; Latinh rất ít dùng K (thay bằng C), nhưng tiếng Anh khôi phục K cho các từ gốc Germanic và Hy Lạp.',
    latinContrastVi: 'Latinh đọc /kaː/ không bật hơi mạnh, còn tiếng Anh đọc /kʰeɪ/ có luồng hơi bật rõ từ cuống lưỡi.',
    mouthTipVi: 'Nâng cuống lưỡi chạm ngạc mềm, chặn hơi rồi bật ra luồng gió rõ /kʰ/ (đặt tay trước miệng thấy mát hơi) nối /eɪ/.',
    commonMistakeVi: 'Đọc K không bật hơi như chữ "c" tiếng Việt khiến người bản xứ dễ nghe nhầm sang chữ G.',
    natoWord: 'Kilo',
    natoIpa: '/ˈkiːloʊ/',
    phonics: [
      {
        soundIpa: '/k/',
        labelVi: 'Âm tắc ngạc mềm bật hơi',
        ruleVi: 'Đầu, giữa và cuối từ',
        examples: [
          { word: 'key', ipa: '/kiː/', vi: 'chìa khóa' },
          { word: 'spark', ipa: '/spɑːrk/', vi: 'tia lửa' },
        ],
      },
      {
        soundIpa: '(câm)',
        labelVi: 'K câm trong tổ hợp kn-',
        ruleVi: 'K luôn câm khi đứng ngay trước N ở đầu từ',
        examples: [
          { word: 'know', ipa: '/noʊ/', vi: 'biết' },
          { word: 'knife', ipa: '/naɪf/', vi: 'con dao' },
        ],
      },
    ],
  },
  {
    letter: 'L',
    lower: 'l',
    index: 12,
    kind: 'consonant',
    rhymeGroup: 'eh',
    ipaUs: '/el/',
    ipaUk: '/el/',
    vietReadUs: 'eo-lờ (lưỡi cong lên)',
    vietReadUk: 'eo-lờ',
    ttsUs: 'el',
    ttsUk: 'el',
    latinName: 'El (Lambda)',
    latinIpa: '/el/',
    latinOriginVi: 'Từ chữ Lambda (Λ) Hy Lạp, giữ nguyên âm bên cạnh lưỡi /l/ trong Latinh.',
    latinContrastVi: 'Giống Latinh về tên /el/, nhưng tiếng Anh phân biệt rõ L sáng (đầu từ: light) và Dark L (cuối từ: call, full).',
    mouthTipVi: 'Đọc /e/ rồi đẩy đầu lưỡi chạm chắc lên gờ lợi sau răng trên để giữ âm /l/ ngân nhẹ (Dark L).',
    commonMistakeVi: 'Đọc thành "eo" tròn môi mà quên đưa đầu lưỡi chạm lợi trên (giống lỗi nuốt L cuối từ "school, feel").',
    natoWord: 'Lima',
    natoIpa: '/ˈliːmə/',
    phonics: [
      {
        soundIpa: '/l/',
        labelVi: 'Light L (đầu âm tiết)',
        ruleVi: 'Trước nguyên âm — đọc sáng gọn giống L tiếng Việt',
        examples: [
          { word: 'light', ipa: '/laɪt/', vi: 'ánh sáng' },
          { word: 'logic', ipa: '/ˈlɑːdʒɪk/', vi: 'lô-gic' },
        ],
      },
      {
        soundIpa: '/ɫ/',
        labelVi: 'Dark L (cuối âm tiết)',
        ruleVi: 'Cuối từ hoặc trước phụ âm — hơi trầm cuống lưỡi',
        examples: [
          { word: 'call', ipa: '/kɔːl/', vi: 'gọi điện' },
          { word: 'world', ipa: '/wɜːrld/', vi: 'thế giới' },
        ],
      },
    ],
  },
  {
    letter: 'M',
    lower: 'm',
    index: 13,
    kind: 'consonant',
    rhymeGroup: 'eh',
    ipaUs: '/em/',
    ipaUk: '/em/',
    vietReadUs: 'em',
    vietReadUk: 'em',
    ttsUs: 'em',
    ttsUk: 'em',
    latinName: 'Em (Mu)',
    latinIpa: '/em/',
    latinOriginVi: 'Từ chữ Mu (Μ) Hy Lạp (biểu tượng sóng nước), ổn định tuyệt đối trong suốt lịch sử Latinh và Tiếng Anh.',
    latinContrastVi: 'Tương đồng gần như 100% giữa Latinh, Tiếng Anh và Tiếng Việt — chỉ cần khép kín hai môi ở âm cuối.',
    mouthTipVi: 'Đọc /e/ ngắn rồi mím kín hai môi, để luồng âm rung đều qua mũi /m/.',
    commonMistakeVi: 'Đọc nhanh trong câu làm âm M và N lẫn nhau — hãy khép hẳn hai môi để chốt âm /m/.',
    natoWord: 'Mike',
    natoIpa: '/maɪk/',
    phonics: [
      {
        soundIpa: '/m/',
        labelVi: 'Âm mũi hai môi hữu thanh',
        ruleVi: 'Ổn định ở mọi vị trí đầu, giữa và cuối từ',
        examples: [
          { word: 'model', ipa: '/ˈmɑːdl/', vi: 'mô hình' },
          { word: 'dream', ipa: '/driːm/', vi: 'giấc mơ' },
        ],
      },
    ],
  },
  {
    letter: 'N',
    lower: 'n',
    index: 14,
    kind: 'consonant',
    rhymeGroup: 'eh',
    ipaUs: '/en/',
    ipaUk: '/en/',
    vietReadUs: 'en',
    vietReadUk: 'en',
    ttsUs: 'en',
    ttsUk: 'en',
    latinName: 'En (Nu)',
    latinIpa: '/en/',
    latinOriginVi: 'Từ chữ Nu (Ν) Hy Lạp sang hệ Latinh cổ đại.',
    latinContrastVi: 'Đồng nhất giữa Latinh và Tiếng Anh; lưu ý N không khép môi như M mà chạm đầu lưỡi lên lợi trên.',
    mouthTipVi: 'Đọc /e/ rồi đặt đầu lưỡi chạm gờ lợi sau răng trên, môi hơi hé, để âm vang qua mũi /n/.',
    commonMistakeVi: 'Nghe nhầm M và N qua điện thoại — khi đánh vần chuyên nghiệp nên nói "N as in November" / "M as in Mike".',
    natoWord: 'November',
    natoIpa: '/noʊˈvembər/',
    phonics: [
      {
        soundIpa: '/n/',
        labelVi: 'Âm mũi đầu lưỡi',
        ruleVi: 'Hầu hết các vị trí trong từ',
        examples: [
          { word: 'network', ipa: '/ˈnetwɜːrk/', vi: 'mạng lưới' },
          { word: 'plan', ipa: '/plæn/', vi: 'kế hoạch' },
        ],
      },
      {
        soundIpa: '/ŋ/',
        labelVi: 'Âm mũi ngạc mềm (ng / nk)',
        ruleVi: 'Khi N đứng trước K hoặc G (như "ng" tiếng Việt)',
        examples: [
          { word: 'think', ipa: '/θɪŋk/', vi: 'suy nghĩ' },
          { word: 'song', ipa: '/sɔːŋ/', vi: 'bài hát' },
        ],
      },
    ],
  },
  {
    letter: 'O',
    lower: 'o',
    index: 15,
    kind: 'vowel',
    rhymeGroup: 'ou',
    ipaUs: '/oʊ/',
    ipaUk: '/əʊ/',
    vietReadUs: 'âu (tròn môi)',
    vietReadUk: 'ơu (tròn môi)',
    ttsUs: 'oh',
    ttsUk: 'oh',
    latinName: 'O (Omicron)',
    latinIpa: '/o/ – /oː/',
    latinOriginVi: 'Từ chữ Omicron (Ο) Hy Lạp, giữ nguyên dạng vòng tròn trong bảng Latinh.',
    latinContrastVi: 'Latinh & Tiếng Việt đọc đơn âm /o/ đứng yên, còn Tiếng Anh là nguyên âm ĐÔI trượt môi khép tròn dần về /ʊ/.',
    mouthTipVi: 'Mở môi tròn ở /o/ (Mỹ) hoặc /ə/ (Anh) rồi thu nhỏ môi tròn dần sang /ʊ/ tạo độ ngân tự nhiên.',
    commonMistakeVi: 'Đọc O đứng cứng thành "ô" kiểu tiếng Việt (thiếu đuôi chu môi /ʊ/) trong các từ "go, no, phone, code".',
    natoWord: 'Oscar',
    natoIpa: '/ˈɑːskər/',
    phonics: [
      {
        soundIpa: '/ɑː/ – /ɒ/',
        labelVi: 'O ngắn (Mỹ mở /ɑː/, Anh tròn /ɒ/)',
        ruleVi: 'Trong âm tiết đóng giữa 2 phụ âm',
        examples: [
          { word: 'hot', ipa: '/hɑːt/', vi: 'nóng' },
          { word: 'logic', ipa: '/ˈlɑːdʒɪk/', vi: 'lô-gic' },
        ],
      },
      {
        soundIpa: '/oʊ/',
        labelVi: 'O dài (tên chữ cái)',
        ruleVi: 'Khi có Magic E (o_e), oa, ow hoặc âm tiết mở',
        examples: [
          { word: 'code', ipa: '/koʊd/', vi: 'mã nguồn' },
          { word: 'road', ipa: '/roʊd/', vi: 'con đường' },
        ],
      },
    ],
  },
  {
    letter: 'P',
    lower: 'p',
    index: 16,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/piː/',
    ipaUk: '/piː/',
    vietReadUs: 'phi (bật hơi mạnh)',
    vietReadUk: 'phi (bật hơi mạnh)',
    ttsUs: 'pee',
    ttsUk: 'pee',
    latinName: 'Pe (Pi)',
    latinIpa: '/peː/',
    latinOriginVi: 'Từ chữ Pi (Π) Hy Lạp, người La Mã khép vòng nét phải tạo thành hình chữ P hiện đại.',
    latinContrastVi: 'Chữ P tiếng Việt không bật hơi mạnh, nhưng chữ P đầu âm tiết trong Tiếng Anh BẮT BUỘC bật luồng hơi /pʰ/ vô thanh rõ rệt.',
    mouthTipVi: 'Mím chặt hai môi, nén hơi (KHÔNG rung cổ họng) rồi bật mạnh ra /pʰiː/ — để tờ giấy trước miệng sẽ thấy giấy rung!',
    commonMistakeVi: 'Đọc P giống B ("pờ/bờ") khiến "pin/bin", "pack/back", "pie/buy" bị nghe nhầm hoàn toàn.',
    natoWord: 'Papa',
    natoIpa: '/ˈpɑːpə/',
    phonics: [
      {
        soundIpa: '/p/',
        labelVi: 'Phụ âm tắc môi bật hơi vô thanh',
        ruleVi: 'Bật hơi mạnh ở đầu âm tiết nhấn, nhẹ sau chữ s (spin)',
        examples: [
          { word: 'paper', ipa: '/ˈpeɪpər/', vi: 'tờ giấy' },
          { word: 'map', ipa: '/mæp/', vi: 'bản đồ' },
        ],
      },
      {
        soundIpa: '/f/ – (câm)',
        labelVi: 'Tổ hợp Hy Lạp-Latinh ph- & ps-/pn-',
        ruleVi: 'ph đọc /f/; p câm trong psychology, pneumonia',
        examples: [
          { word: 'phone', ipa: '/foʊn/', vi: 'điện thoại' },
          { word: 'psychology', ipa: '/saɪˈkɑːlədʒi/', vi: 'tâm lý học' },
        ],
      },
    ],
  },
  {
    letter: 'Q',
    lower: 'q',
    index: 17,
    kind: 'consonant',
    rhymeGroup: 'ju',
    ipaUs: '/kjuː/',
    ipaUk: '/kjuː/',
    vietReadUs: 'khiu',
    vietReadUk: 'khiu',
    ttsUs: 'cue',
    ttsUk: 'cue',
    latinName: 'Qu (Koppa)',
    latinIpa: '/kuː/',
    latinOriginVi: 'Bắt nguồn từ chữ Koppa cổ, người La Mã luôn ghép Q cùng U để ghi âm môi hóa /kʷ/.',
    latinContrastVi: 'Latinh đọc /kuː/ ("cu"), tiếng Anh thêm bán nguyên âm /j/ thành /kjuː/ ("khiu", trùng âm với từ "queue" / "cue").',
    mouthTipVi: 'Bật hơi /kʰ/ ở cuống lưỡi rồi nối ngay sang vần /juː/ chu môi tròn.',
    commonMistakeVi: 'Đọc Q thành "quy" theo tiếng Việt — trong tiếng Anh Q đứng một mình luôn đọc là /kjuː/!',
    natoWord: 'Quebec',
    natoIpa: '/kwɪˈbek/',
    phonics: [
      {
        soundIpa: '/kw/',
        labelVi: 'Cặp đôi bất ly thân QU',
        ruleVi: 'Trong tiếng Anh, Q hầu như luôn đi kèm U và đọc /kw/',
        examples: [
          { word: 'quick', ipa: '/kwɪk/', vi: 'nhanh chóng' },
          { word: 'quality', ipa: '/ˈkwɑːləti/', vi: 'chất lượng' },
        ],
      },
      {
        soundIpa: '/k/',
        labelVi: 'Đuôi -que gốc Pháp',
        ruleVi: 'Đọc gọn là /k/ không có âm /w/',
        examples: [
          { word: 'unique', ipa: '/juˈniːk/', vi: 'độc nhất' },
          { word: 'technique', ipa: '/tekˈniːk/', vi: 'kỹ thuật' },
        ],
      },
    ],
  },
  {
    letter: 'R',
    lower: 'r',
    index: 18,
    kind: 'consonant',
    rhymeGroup: 'ar',
    ipaUs: '/ɑːr/',
    ipaUk: '/ɑː/',
    vietReadUs: 'a-rờ (cong lưỡi)',
    vietReadUk: 'a (kéo dài)',
    ttsUs: 'are',
    ttsUk: 'ah',
    latinName: 'Er (Rho)',
    latinIpa: '/er/ (rung đầu lưỡi)',
    latinOriginVi: 'Từ chữ Rho (Ρ) Hy Lạp, người La Mã thêm nét chân chéo để phân biệt với chữ P.',
    latinContrastVi: 'Latinh cổ & tiếng Tây Ban Nha rung đầu lưỡi /r/ rõ; còn tiếng Anh KHÔNG rung lưỡi — chỉ cuộn nhẹ đầu lưỡi về sau (không chạm vòm miệng).',
    mouthTipVi: 'Mở rộng hàm đọc /ɑː/; giọng Mỹ hơi chu môi và cong nhẹ đầu lưỡi lên (KHÔNG chạm lợi trên); giọng Anh chỉ kéo dài /ɑː/.',
    commonMistakeVi: 'Rung lưỡi "rờ-rờ" quá gắt hoặc nhầm R (/ɑːr/) với A (/eɪ/) khi nghe nhanh.',
    natoWord: 'Romeo',
    natoIpa: '/ˈroʊmioʊ/',
    phonics: [
      {
        soundIpa: '/r/',
        labelVi: 'Âm tiếp cận cong lưỡi',
        ruleVi: 'Chu nhẹ môi, cuộn đầu lưỡi lơ lửng không chạm lợi',
        examples: [
          { word: 'red', ipa: '/red/', vi: 'màu đỏ' },
          { word: 'robot', ipa: '/ˈroʊbɑːt/', vi: 'rô-bốt' },
        ],
      },
      {
        soundIpa: '/ɑːr, ɜːr, ɔːr/',
        labelVi: 'Nguyên âm bị R chi phối',
        ruleVi: 'R đứng sau nguyên âm làm biến màu nguyên âm (car, bird, for)',
        examples: [
          { word: 'car', ipa: '/kɑːr/', vi: 'ô tô' },
          { word: 'work', ipa: '/wɜːrk/', vi: 'làm việc' },
        ],
      },
    ],
  },
  {
    letter: 'S',
    lower: 's',
    index: 19,
    kind: 'consonant',
    rhymeGroup: 'eh',
    ipaUs: '/es/',
    ipaUk: '/es/',
    vietReadUs: 'ét-xì',
    vietReadUk: 'ét-xì',
    ttsUs: 'ess',
    ttsUk: 'ess',
    latinName: 'Es (Sigma)',
    latinIpa: '/es/',
    latinOriginVi: 'Chuyển thể từ chữ Sigma (Σ) của Hy Lạp sang nét cong chữ S Latinh.',
    latinContrastVi: 'Tên chữ /es/ giống hệt Latinh. Trong từ tiếng Anh, S có thể đọc vô thanh /s/ hoặc hữu thanh /z/ (giữa 2 nguyên âm).',
    mouthTipVi: 'Đọc /e/ ngắn rồi khép hai hàm răng gần sát nhau, đẩy luồng gió xì sắc /s/ qua khe răng (không rung cổ).',
    commonMistakeVi: 'Bỏ quên âm xì /s/ cuối từ số nhiều hoặc chia ngôi thứ 3 số ít ("he works", "five books").',
    natoWord: 'Sierra',
    natoIpa: '/siˈerə/',
    phonics: [
      {
        soundIpa: '/s/',
        labelVi: 'S vô thanh',
        ruleVi: 'Đầu từ, ss, hoặc sau phụ âm vô thanh (p, t, k, f)',
        examples: [
          { word: 'sun', ipa: '/sʌn/', vi: 'mặt trời' },
          { word: 'class', ipa: '/klæs/', vi: 'lớp học' },
        ],
      },
      {
        soundIpa: '/z/',
        labelVi: 'S hữu thanh (rung cổ)',
        ruleVi: 'Thường gặp giữa 2 nguyên âm hoặc đuôi -s sau âm hữu thanh',
        examples: [
          { word: 'music', ipa: '/ˈmjuːzɪk/', vi: 'âm nhạc' },
          { word: 'dogs', ipa: '/dɔːɡz/', vi: 'những chú chó' },
        ],
      },
    ],
  },
  {
    letter: 'T',
    lower: 't',
    index: 20,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/tiː/',
    ipaUk: '/tiː/',
    vietReadUs: 'thi (bật hơi nhẹ)',
    vietReadUk: 'thi (bật hơi nhẹ)',
    ttsUs: 'tee',
    ttsUk: 'tee',
    latinName: 'Te (Tau)',
    latinIpa: '/teː/',
    latinOriginVi: 'Từ chữ Tau (Τ) Hy Lạp, giữ nguyên hình chữ thập ngang T suốt hơn 2500 năm.',
    latinContrastVi: 'Latinh đọc /teː/ không bật hơi (giống "t" tiếng Việt); tiếng Anh đọc /tʰiː/ có hơi bật mạnh (gần như "th" tiếng Việt nhưng đầu lưỡi ở lợi trên!).',
    mouthTipVi: 'Đặt đầu lưỡi vào gờ lợi sau răng trên (KHÔNG kẹp răng như âm "th" tiếng Anh), bật gió nhẹ /tʰ/ nối /iː/.',
    commonMistakeVi: 'Đọc T cứng không bật hơi giống tiếng Việt khiến "time" nghe như "dime", hoặc bỏ quên /t/ ở cuối "cat, night".',
    natoWord: 'Tango',
    natoIpa: '/ˈtæŋɡoʊ/',
    phonics: [
      {
        soundIpa: '/t/',
        labelVi: 'T bật hơi chuẩn',
        ruleVi: 'Đầu âm tiết nhấn và cuối từ rõ ràng',
        examples: [
          { word: 'time', ipa: '/taɪm/', vi: 'thời gian' },
          { word: 'start', ipa: '/stɑːrt/', vi: 'bắt đầu' },
        ],
      },
      {
        soundIpa: '/ɾ/ – /ʃ/',
        labelVi: 'Flap T (Mỹ) & đuôi -tion',
        ruleVi: 'Giọng Mỹ đọc T giữa 2 nguyên âm lướt nhẹ gần /d/ (water); -tion đọc /ʃən/',
        examples: [
          { word: 'water', ipa: '/ˈwɔːtər/', vi: 'nước' },
          { word: 'action', ipa: '/ˈækʃən/', vi: 'hành động' },
        ],
      },
    ],
  },
  {
    letter: 'U',
    lower: 'u',
    index: 21,
    kind: 'vowel',
    rhymeGroup: 'ju',
    ipaUs: '/juː/',
    ipaUk: '/juː/',
    vietReadUs: 'iu (giống "you")',
    vietReadUk: 'iu',
    ttsUs: 'you',
    ttsUk: 'you',
    latinName: 'U / V (Upsilon)',
    latinIpa: '/u/ – /uː/',
    latinOriginVi: 'Trong Latinh cổ đại, U và V là CÙNG MỘT CHỮ (khắc trên đá đều viết V: "SENATVS"). U tròn chỉ tách hẳn ở thời Phục Hưng.',
    latinContrastVi: 'Latinh & Tiếng Việt đọc đơn âm /u/, còn tên chữ U tiếng Anh có thêm âm trượt /j/ thành /juː/ (trùng từ "you").',
    mouthTipVi: 'Nâng giữa lưỡi lên gần vòm miệng tạo âm /j/ rồi chu môi tròn kéo dài /uː/: /juː/.',
    commonMistakeVi: 'Đọc U thành "u" kiểu tiếng Việt khi đọc viết tắt ("USB" phải đọc /juː-es-biː/, "URL" = /juː-ɑːr-el/).',
    natoWord: 'Uniform',
    natoIpa: '/ˈjuːnɪfɔːrm/',
    phonics: [
      {
        soundIpa: '/ʌ/',
        labelVi: 'U ngắn (đọc như "ă/â" ngắn)',
        ruleVi: 'Trong âm tiết đóng — thả lỏng hàm cực ngắn',
        examples: [
          { word: 'cup', ipa: '/kʌp/', vi: 'cái cốc' },
          { word: 'study', ipa: '/ˈstʌdi/', vi: 'học tập' },
        ],
      },
      {
        soundIpa: '/juː/ – /uː/',
        labelVi: 'U dài',
        ruleVi: 'Âm tiết mở hoặc có Magic E (u_e)',
        examples: [
          { word: 'music', ipa: '/ˈmjuːzɪk/', vi: 'âm nhạc' },
          { word: 'rule', ipa: '/ruːl/', vi: 'quy tắc' },
        ],
      },
    ],
  },
  {
    letter: 'V',
    lower: 'v',
    index: 22,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/viː/',
    ipaUk: '/viː/',
    vietReadUs: 'vi',
    vietReadUk: 'vi',
    ttsUs: 'vee',
    ttsUk: 'vee',
    latinName: 'Ve (Consonantal U)',
    latinIpa: '/w/ (cổ điển) → /v/ (trung đại)',
    latinOriginVi: 'Trong Latinh cổ điển thời Caesar, V đọc là /w/ ("Veni, Vidi, Vici" đọc /we.ni wi.di wi.ki/), sau mới biến thành âm /v/.',
    latinContrastVi: 'Người Việt miền Bắc phát âm V chuẩn /v/, nhưng cần chú ý răng cửa trên chạm rõ môi dưới để phân biệt tuyệt đối với W và B.',
    mouthTipVi: 'Đặt nhẹ răng cửa trên lên môi dưới, rung dây thanh quản rõ /v/ rồi mở sang /iː/.',
    commonMistakeVi: 'Nhầm lẫn V (/viː/) và W (/ˈdʌbəljuː/) hoặc đọc V nhẹ thành âm "d/b" (như "very" nghe thành "berry").',
    natoWord: 'Victor',
    natoIpa: '/ˈvɪktər/',
    phonics: [
      {
        soundIpa: '/v/',
        labelVi: 'Âm xát môi-răng hữu thanh',
        ruleVi: 'Cực kỳ ổn định, không bao giờ câm trong tiếng Anh',
        examples: [
          { word: 'voice', ipa: '/vɔɪs/', vi: 'giọng nói' },
          { word: 'improve', ipa: '/ɪmˈpruːv/', vi: 'cải thiện' },
        ],
      },
    ],
  },
  {
    letter: 'W',
    lower: 'w',
    index: 23,
    kind: 'consonant',
    rhymeGroup: 'ju',
    ipaUs: '/ˈdʌb.əl.juː/',
    ipaUk: '/ˈdʌb.əl.juː/',
    vietReadUs: 'đắp-bơ-liu',
    vietReadUk: 'đắp-bơ-liu',
    ttsUs: 'double you',
    ttsUk: 'double you',
    latinName: 'Double U (UU / VV)',
    latinIpa: '/w/ (bổ sung thời Trung cổ)',
    latinOriginVi: 'Không có trong bảng Latinh La Mã cổ; người chép sách Trung cổ viết hai chữ U liền nhau (uu / vv) để ghi âm /w/ của tiếng Anh cổ.',
    latinContrastVi: 'Chữ cái DUY NHẤT có tên 3 âm tiết ("double-U"). Nhiều ngôn ngữ châu Âu gọi là "double-V", riêng tiếng Anh giữ tên gốc "double-U".',
    mouthTipVi: 'Nhấn mạnh âm đầu /ˈdʌb/, lướt nhẹ /əl/, kết tròn môi /juː/. Khi phát âm /w/ trong từ, chu môi thật tròn như huýt sáo rồi mở nhanh!',
    commonMistakeVi: 'Đọc là "vê-đúp" kiểu tiếng Pháp/Việt khi đọc tiếng Anh (sai chuẩn khi đọc "WWW" — phải đọc "double-U, double-U, double-U").',
    natoWord: 'Whiskey',
    natoIpa: '/ˈwɪski/',
    phonics: [
      {
        soundIpa: '/w/',
        labelVi: 'Bán nguyên âm tròn môi',
        ruleVi: 'Đầu từ trước nguyên âm — KHÔNG dùng răng chạm môi như V',
        examples: [
          { word: 'work', ipa: '/wɜːrk/', vi: 'công việc' },
          { word: 'window', ipa: '/ˈwɪndoʊ/', vi: 'cửa sổ' },
        ],
      },
      {
        soundIpa: '(câm)',
        labelVi: 'W câm trong wr- và who-',
        ruleVi: 'Luôn câm trước R ở đầu từ và trong who, whole, answer',
        examples: [
          { word: 'write', ipa: '/raɪt/', vi: 'viết' },
          { word: 'answer', ipa: '/ˈænsər/', vi: 'câu trả lời' },
        ],
      },
    ],
  },
  {
    letter: 'X',
    lower: 'x',
    index: 24,
    kind: 'consonant',
    rhymeGroup: 'eh',
    ipaUs: '/eks/',
    ipaUk: '/eks/',
    vietReadUs: 'éc-xì',
    vietReadUk: 'éc-xì',
    ttsUs: 'ex',
    ttsUk: 'ex',
    latinName: 'Ex / Ix (Xi)',
    latinIpa: '/ks/',
    latinOriginVi: 'Mượn từ bảng chữ cái Hy Lạp phương Tây để ghi cụm phụ âm kép /k/ + /s/ bằng một ký tự duy nhất.',
    latinContrastVi: 'Tiếng Việt chỉ đọc X là /s/, nhưng Latinh & Tiếng Anh đọc X là cụm HAI phụ âm liền nhau /ks/ (hoặc /gz/ trước nguyên âm có trọng âm).',
    mouthTipVi: 'Đọc /e/, chặn nhanh cuống lưỡi tạo /k/ rồi xì ngay /s/ thành một cụm gọn /eks/.',
    commonMistakeVi: 'Đọc X thành "ích" theo tiếng Việt hoặc bỏ mất âm /k/ khiến "six" nghe thành "sis" và "box" nghe thành "boss"!',
    natoWord: 'X-ray',
    natoIpa: '/ˈeks.reɪ/',
    phonics: [
      {
        soundIpa: '/ks/',
        labelVi: 'Cụm kép K + S (phổ biến nhất)',
        ruleVi: 'Cuối từ hoặc sau nguyên âm nhận trọng âm',
        examples: [
          { word: 'box', ipa: '/bɑːks/', vi: 'cái hộp' },
          { word: 'next', ipa: '/nekst/', vi: 'tiếp theo' },
        ],
      },
      {
        soundIpa: '/ɡz/ – /z/',
        labelVi: 'Hữu thanh /ɡz/ & đầu từ /z/',
        ruleVi: 'Đọc /ɡz/ trong exam, exact; đọc /z/ khi X đứng đầu từ (gốc Hy Lạp)',
        examples: [
          { word: 'exam', ipa: '/ɪɡˈzæm/', vi: 'kỳ thi' },
          { word: 'xylophone', ipa: '/ˈzaɪləfoʊn/', vi: 'đàn phiến gỗ' },
        ],
      },
    ],
  },
  {
    letter: 'Y',
    lower: 'y',
    index: 25,
    kind: 'semivowel',
    rhymeGroup: 'ai',
    ipaUs: '/waɪ/',
    ipaUk: '/waɪ/',
    vietReadUs: 'oai (giống "why")',
    vietReadUk: 'oai',
    ttsUs: 'why',
    ttsUk: 'why',
    latinName: 'I Graeca (I Hy Lạp)',
    latinIpa: '/y/ (như "uy" tròn môi)',
    latinOriginVi: 'Người La Mã mượn trực tiếp chữ Upsilon (Υ) của Hy Lạp vào thế kỷ 1 TCN để viết từ mượn Hy Lạp — gọi là "I Hy Lạp" (tiếng Pháp vẫn gọi là i-grec!).',
    latinContrastVi: 'Tên chữ tiếng Anh đọc là /waɪ/ (trùng âm từ "why"). Đặc biệt Y là BÁN NGUYÊN ÂM: đầu từ làm phụ âm /j/, giữa/cuối từ làm nguyên âm /aɪ/ hoặc /i/.',
    mouthTipVi: 'Chu môi tròn khởi âm /w/ rồi mở mượt sang /aɪ/ thành /waɪ/.',
    commonMistakeVi: 'Đọc tên chữ Y thành "i dài" hoặc "i" theo tiếng Việt, hoặc nhầm /j/ trong "year" với /dʒ/ trong "jeer".',
    natoWord: 'Yankee',
    natoIpa: '/ˈjæŋki/',
    phonics: [
      {
        soundIpa: '/j/',
        labelVi: 'Phụ âm đầu từ',
        ruleVi: 'Khi Y đứng đầu âm tiết trước nguyên âm',
        examples: [
          { word: 'yes', ipa: '/jes/', vi: 'vâng, có' },
          { word: 'year', ipa: '/jɪr/', vi: 'năm' },
        ],
      },
      {
        soundIpa: '/i/ – /aɪ/',
        labelVi: 'Nguyên âm cuối từ',
        ruleVi: 'Từ 2+ âm tiết thường đọc /i/ (happy); từ 1 âm tiết đọc /aɪ/ (sky)',
        examples: [
          { word: 'happy', ipa: '/ˈhæpi/', vi: 'hạnh phúc' },
          { word: 'sky', ipa: '/skaɪ/', vi: 'bầu trời' },
        ],
      },
    ],
  },
  {
    letter: 'Z',
    lower: 'z',
    index: 26,
    kind: 'consonant',
    rhymeGroup: 'ii',
    ipaUs: '/ziː/',
    ipaUk: '/zed/',
    vietReadUs: 'di (rung mạnh - Mỹ)',
    vietReadUk: 'dét (rung mạnh - Anh)',
    ttsUs: 'zee',
    ttsUk: 'zed',
    latinName: 'Zeta',
    latinIpa: '/dz/ – /z/',
    latinOriginVi: 'Mượn từ chữ Zeta (Ζ) của Hy Lạp và xếp ở vị trí cuối cùng số 26 trong bảng chữ cái Latinh chuẩn.',
    latinContrastVi: 'Điểm khác biệt nổi tiếng nhất giữa Anh-Mỹ và Anh-Anh: Mỹ đọc /ziː/ (vần với B, C, D), Anh/Úc/Canada giữ gốc Zeta đọc là /zed/!',
    mouthTipVi: 'Khép răng gần nhau như âm /s/ NHƯNG rung mạnh dây thanh quản ở cổ họng (như tiếng ong vo ve /zzzz/) rồi nối /iː/ (Mỹ) hoặc /ed/ (Anh).',
    commonMistakeVi: 'Đọc Z vô thanh giống S hoặc đọc thành "dét" nhưng quên bật âm /d/ cuối theo chuẩn Anh.',
    natoWord: 'Zulu',
    natoIpa: '/ˈzuːluː/',
    phonics: [
      {
        soundIpa: '/z/',
        labelVi: 'Âm xát lợi hữu thanh',
        ruleVi: 'Rung cổ họng rõ ở mọi vị trí đầu, giữa và cuối từ',
        examples: [
          { word: 'zero', ipa: '/ˈzɪroʊ/', vi: 'số không' },
          { word: 'amazing', ipa: '/əˈmeɪzɪŋ/', vi: 'tuyệt vời' },
        ],
      },
    ],
  },
];

export const LATIN_VOWEL_SHIFT_TABLE: LatinVowelShiftRow[] = [
  {
    letter: 'A',
    latinIpa: '/a/',
    latinReadVi: 'a (như "ba")',
    englishNameIpa: '/eɪ/',
    englishNameVi: 'ây',
    shortSoundIpa: '/æ/',
    shortExample: { word: 'hat', ipa: '/hæt/', vi: 'cái mũ' },
    longSoundIpa: '/eɪ/',
    longExample: { word: 'hate', ipa: '/heɪt/', vi: 'ghét' },
    shiftNoteVi: 'Âm /aː/ dài của Latinh đẩy cao dần trong thế kỷ 15–17 thành nguyên âm đôi /eɪ/.',
  },
  {
    letter: 'E',
    latinIpa: '/e/',
    latinReadVi: 'e / ê (như "mê")',
    englishNameIpa: '/iː/',
    englishNameVi: 'i dài',
    shortSoundIpa: '/e/',
    shortExample: { word: 'pet', ipa: '/pet/', vi: 'thú cưng' },
    longSoundIpa: '/iː/',
    longExample: { word: 'Pete', ipa: '/piːt/', vi: 'tên riêng Pete' },
    shiftNoteVi: 'Âm /eː/ dài nâng lên đỉnh khoang miệng thành /iː/ — lý do chữ E lại đọc là "i"!',
  },
  {
    letter: 'I',
    latinIpa: '/i/',
    latinReadVi: 'i (như "đi")',
    englishNameIpa: '/aɪ/',
    englishNameVi: 'ai',
    shortSoundIpa: '/ɪ/',
    shortExample: { word: 'bit', ipa: '/bɪt/', vi: 'một chút' },
    longSoundIpa: '/aɪ/',
    longExample: { word: 'bite', ipa: '/baɪt/', vi: 'cắn' },
    shiftNoteVi: 'Vì /iː/ đã ở đỉnh cao nhất không thể nâng thêm, nó tách đôi trượt thành /aɪ/.',
  },
  {
    letter: 'O',
    latinIpa: '/o/',
    latinReadVi: 'o / ô (như "cô")',
    englishNameIpa: '/oʊ/ – /əʊ/',
    englishNameVi: 'âu / ơu',
    shortSoundIpa: '/ɑː/ – /ɒ/',
    shortExample: { word: 'hop', ipa: '/hɑːp/', vi: 'nhảy lò cò' },
    longSoundIpa: '/oʊ/',
    longExample: { word: 'hope', ipa: '/hoʊp/', vi: 'hy vọng' },
    shiftNoteVi: 'Nguyên âm đơn /oː/ thêm độ khép môi ở cuối tạo thành nguyên âm đôi /oʊ/.',
  },
  {
    letter: 'U',
    latinIpa: '/u/',
    latinReadVi: 'u (như "thu")',
    englishNameIpa: '/juː/',
    englishNameVi: 'iu',
    shortSoundIpa: '/ʌ/',
    shortExample: { word: 'cut', ipa: '/kʌt/', vi: 'cắt' },
    longSoundIpa: '/juː/',
    longExample: { word: 'cute', ipa: '/kjuːt/', vi: 'dễ thương' },
    shiftNoteVi: 'Âm /uː/ cổ tách đôi thành /aʊ/ (house) hoặc mang âm lướt /j/ thành /juː/ (use, cute).',
  },
];

export const LATIN_PHONICS_RULES: LatinPhonicsRuleEntry[] = [
  {
    id: 'rule-magic-e',
    pattern: 'V + C + e (Magic E)',
    category: 'latin_root',
    categoryLabelVi: 'Quy tắc Nguyên âm',
    soundsIpa: '/eɪ, iː, aɪ, oʊ, juː/',
    titleVi: 'Khi e cuối làm đổi cách đọc nguyên âm',
    explanationVi: 'Trong nhiều từ một âm tiết có mẫu nguyên âm + một phụ âm + e, e cuối không đọc và nguyên âm trước thường đọc như tên chữ. So sánh cap với cape. Quy tắc này có ngoại lệ.',
    examples: [
      { word: 'cap / cape', ipa: '/kæp/ → /keɪp/', vi: 'mũ lưỡi trai / áo choàng' },
      { word: 'kit / kite', ipa: '/kɪt/ → /kaɪt/', vi: 'bộ đồ nghề / con diều' },
      { word: 'not / note', ipa: '/nɑːt/ → /noʊt/', vi: 'không / ghi chú' },
    ],
    tipVi: 'Thử đối chiếu save với have, five với give và home với come. Không áp dụng máy móc cho mọi từ có e câm.',
  },
  {
    id: 'rule-soft-c-g',
    pattern: 'C / G + e, i, y',
    category: 'latin_root',
    categoryLabelVi: 'Gốc Latinh – Pháp',
    soundsIpa: '/s/ vs /k/  |  /dʒ/ vs /ɡ/',
    titleVi: 'Quy tắc C mềm (/s/) & G mềm (/dʒ/) trước e, i, y',
    explanationVi: 'Trong hệ chính tả gốc Latinh–Pháp, chữ C và G thường được đọc với âm mềm khi đứng ngay trước 3 nguyên âm mặt trước là e, i, y; ngược lại đứng trước a, o, u thì giữ âm cứng gốc Latinh /k/ và /ɡ/.',
    examples: [
      { word: 'accent', ipa: '/ˈæksent/', vi: 'giọng điệu (c1=/k/, c2=/s/!)' },
      { word: 'cycle', ipa: '/ˈsaɪkl/', vi: 'chu kỳ (c1=/s/, c2=/k/!)' },
      { word: 'garage', ipa: '/ɡəˈrɑːʒ/', vi: 'nhà để xe' },
    ],
    tipVi: 'Cycle có c đầu đọc /s/ và c sau đọc /k/. Riêng g trước e, i vẫn có ngoại lệ như get, give và girl.',
  },
  {
    id: 'rule-ch-3ways',
    pattern: 'CH (3 gốc ngôn ngữ)',
    category: 'digraph',
    categoryLabelVi: 'Tổ hợp phụ âm',
    soundsIpa: '/tʃ/ | /k/ | /ʃ/',
    titleVi: '3 cách đọc CH theo nguồn gốc Anh – Hy Lạp/Latinh – Pháp',
    explanationVi: 'Từ thuần Anh đọc /tʃ/ (chair); từ học thuật/khoa học gốc Hy Lạp-Latinh đọc /k/ (school, chaos, chemistry); từ ẩm thực/nghệ thuật gốc Pháp đọc /ʃ/ (chef, machine).',
    examples: [
      { word: 'chair', ipa: '/tʃer/', vi: 'ghế (thuần Anh: /tʃ/)' },
      { word: 'chemistry', ipa: '/ˈkemɪstri/', vi: 'hóa học (Hy Lạp-Latinh: /k/)' },
      { word: 'machine', ipa: '/məˈʃiːn/', vi: 'máy móc (Pháp: /ʃ/)' },
    ],
    tipVi: 'Thấy từ chuyên ngành y khoa, toán, kỹ thuật có CH (architecture, chrome, echo) => 95% đọc /k/!',
  },
  {
    id: 'rule-th-pair',
    pattern: 'TH (Vô thanh & Hữu thanh)',
    category: 'digraph',
    categoryLabelVi: 'Tổ hợp phụ âm',
    soundsIpa: '/θ/ vs /ð/',
    titleVi: 'Âm TH kẹp đầu lưỡi giữa hai hàm răng (đặc sản Tiếng Anh)',
    explanationVi: 'Đặt nhẹ đầu lưỡi ló ra giữa răng cửa trên và dưới: thổi hơi không rung họng ra /θ/ (think, math); giữ nguyên vị trí lưỡi nhưng rung cổ họng ra /ð/ (this, that, the).',
    examples: [
      { word: 'think', ipa: '/θɪŋk/', vi: 'suy nghĩ (vô thanh /θ/)' },
      { word: 'mother', ipa: '/ˈmʌðər/', vi: 'mẹ (hữu thanh /ð/)' },
      { word: 'breath / breathe', ipa: '/breθ/ → /briːð/', vi: 'hơi thở / hít thở' },
    ],
    tipVi: 'Tuyệt đối không đọc TH thành "thờ" hoặc "đờ" tiếng Việt — chỉ cần thè nhẹ 2mm đầu lưỡi là chuẩn ngay!',
  },
  {
    id: 'rule-ph-greek',
    pattern: 'PH (Gốc Hy Lạp-Latinh)',
    category: 'latin_root',
    categoryLabelVi: 'Gốc Latinh – Hy Lạp',
    soundsIpa: '/f/',
    titleVi: 'Tổ hợp PH luôn đọc là /f/ (từ chữ Phi Φ Hy Lạp)',
    explanationVi: 'Người La Mã phiên âm chữ Phi (Φ) của Hy Lạp thành "ph", sau này phát âm thành /f/. Mọi từ khoa học mang PH đều đọc là /f/ gọn sắc.',
    examples: [
      { word: 'physics', ipa: '/ˈfɪzɪks/', vi: 'vật lý học' },
      { word: 'graph', ipa: '/ɡræf/', vi: 'đồ thị' },
      { word: 'phonetic', ipa: '/fəˈnetɪk/', vi: 'thuộc ngữ âm' },
    ],
    tipVi: 'Nhớ đặt răng trên chạm môi dưới khi đọc /f/, không khép hai môi như chữ "p".',
  },
  {
    id: 'rule-gh-3ways',
    pattern: 'GH (Câm / /f/ / /ɡ/)',
    category: 'digraph',
    categoryLabelVi: 'Tổ hợp phụ âm',
    soundsIpa: '(câm) | /f/ | /ɡ/',
    titleVi: '3 cách đọc GH: Câm trong -igh/-ough, đọc /f/ cuối một số từ, /ɡ/ đầu từ',
    explanationVi: 'GH là dấu tích âm cổ đã rụng dần: sau chữ i (night, light, high) GH câm hoàn toàn; đầu từ (ghost) đọc /ɡ/; cuối một số từ ngắn (laugh, enough, tough) đọc /f/.',
    examples: [
      { word: 'night', ipa: '/naɪt/', vi: 'ban đêm (GH câm)' },
      { word: 'enough', ipa: '/ɪˈnʌf/', vi: 'đủ (GH đọc /f/)' },
      { word: 'ghost', ipa: '/ɡoʊst/', vi: 'bóng ma (GH đọc /ɡ/)' },
    ],
    tipVi: 'Cụm "-ight" (light, bright, fight, flight, might) LUÔN đọc đồng nhất là /aɪt/!',
  },
  {
    id: 'rule-silent-clusters',
    pattern: 'KN / WR / MB / GN / PS',
    category: 'silent',
    categoryLabelVi: 'Âm Câm Kinh Điển',
    soundsIpa: '/n, r, m, n, s/',
    titleVi: '5 cụm phụ âm câm bắt buộc phải thuộc lòng',
    explanationVi: 'Chính tả tiếng Anh giữ lại chữ viết lịch sử nhưng lược bỏ phụ âm đầu hoặc cuối khi đọc cho mượt: K câm trước N, W câm trước R, B câm sau M, G câm trước N, P câm trước S.',
    examples: [
      { word: 'knowledge', ipa: '/ˈnɑːlɪdʒ/', vi: 'kiến thức (K câm)' },
      { word: 'design', ipa: '/dɪˈzaɪn/', vi: 'thiết kế (G câm)' },
      { word: 'thumb', ipa: '/θʌm/', vi: 'ngón tay cái (B câm)' },
    ],
    tipVi: 'Kiểm tra âm câm bằng IPA trước khi luyện nói — đây là lỗi mất điểm nhanh nhất trong Speaking.',
  },
  {
    id: 'rule-latin-tion',
    pattern: '-tion / -sion / -cian / -ic',
    category: 'ending',
    categoryLabelVi: 'Hậu Tố Latinh & Trọng Âm',
    soundsIpa: '/ʃən/ | /ʒən/ | /ɪk/',
    titleVi: 'Hậu tố Latinh quyết định tự động vị trí TRỌNG ÂM',
    explanationVi: 'Hàng nghìn danh từ & tính từ học thuật gốc Latinh mang đuôi -tion, -sion, -cian, -ic đều có trọng âm chính rơi NGAY VÀO ÂM TIẾT ĐỨNG TRƯỚC hậu tố đó.',
    examples: [
      { word: 'information', ipa: '/ˌɪnfərˈmeɪʃən/', vi: 'thông tin (nhấn -MA-)' },
      { word: 'decision', ipa: '/dɪˈsɪʒən/', vi: 'quyết định (nhấn -SI-)' },
      { word: 'scientific', ipa: '/ˌsaɪənˈtɪfɪk/', vi: 'khoa học (nhấn -TI-)' },
    ],
    tipVi: 'Quy tắc vàng đánh trọng âm: thấy -tion / -sion / -ic / -ity => lùi đúng 1 âm tiết là trúng trọng âm!',
  },
  {
    id: 'rule-r-controlled',
    pattern: 'ar / er / ir / or / ur',
    category: 'digraph',
    categoryLabelVi: 'Nguyên Âm + R',
    soundsIpa: '/ɑːr/ | /ɜːr/ | /ɔːr/',
    titleVi: 'Bộ 3 ER = IR = UR đọc đồng nhất thành âm /ɜːr/ cong lưỡi',
    explanationVi: 'Khi chữ R đứng ngay sau e, i, u trong âm tiết nhấn, cả ba tổ hợp er, ir, ur đều gom về MỘT âm chung duy nhất /ɜːr/ (như "ơ" sâu kéo dài và cong nhẹ lưỡi).',
    examples: [
      { word: 'her', ipa: '/hɜːr/', vi: 'cô ấy' },
      { word: 'bird', ipa: '/bɜːrd/', vi: 'con chim' },
      { word: 'turn', ipa: '/tɜːrn/', vi: 'rẽ, lượt' },
    ],
    tipVi: 'Đừng đọc "bird" thành "bớt" hay "turn" thành "tơn" — hãy hạ hàm nhẹ và kéo dài âm /ɜːr/ ở giữa khoang miệng.',
  },
  {
    id: 'rule-ed-ending',
    pattern: 'Đuôi quá khứ -ED',
    category: 'ending',
    categoryLabelVi: 'Quy Tắc Âm Cuối',
    soundsIpa: '/ɪd/ | /t/ | /d/',
    titleVi: '3 cách đọc đuôi -ed chuẩn xác 100% không cần đoán',
    explanationVi: '1) Sau /t, d/ đọc /ɪd/ (thêm 1 âm tiết: wanted, needed). 2) Sau phụ âm vô thanh /p, k, f, s, ʃ, tʃ/ đọc /t/ (stopped, watched). 3) Mọi âm hữu thanh & nguyên âm còn lại đọc /d/ (played, lived).',
    examples: [
      { word: 'wanted', ipa: '/ˈwɑːntɪd/', vi: 'đã muốn (/ɪd/)' },
      { word: 'stopped', ipa: '/stɑːpt/', vi: 'đã dừng (/t/)' },
      { word: 'played', ipa: '/pleɪd/', vi: 'đã chơi (/d/)' },
    ],
    tipVi: 'Mẹo nhớ nhóm /t/: "Khi Sang Sông Phải Chờ Thu Phí" (k, s, sh, p, ch, th, f).',
  },
  {
    id: 'rule-es-ending',
    pattern: 'Đuôi số nhiều -S / -ES',
    category: 'ending',
    categoryLabelVi: 'Quy Tắc Âm Cuối',
    soundsIpa: '/ɪz/ | /s/ | /z/',
    titleVi: '3 cách đọc đuôi -s / -es cho danh từ & động từ',
    explanationVi: '1) Sau âm gió /s, z, ʃ, ʒ, tʃ, dʒ/ đọc /ɪz/ (watches, boxes). 2) Sau âm vô thanh /p, t, k, f, θ/ đọc /s/ (books, stops). 3) Còn lại đọc rung /z/ (cars, plays).',
    examples: [
      { word: 'boxes', ipa: '/ˈbɑːksɪz/', vi: 'những cái hộp (/ɪz/)' },
      { word: 'books', ipa: '/bʊks/', vi: 'những quyển sách (/s/)' },
      { word: 'dreams', ipa: '/driːmz/', vi: 'những giấc mơ (/z/)' },
    ],
    tipVi: 'Mẹo nhớ nhóm /s/: "Thời Phong Kiến Phương Tây" (/θ, f, k, p, t/).',
  },
  {
    id: 'rule-qu-gu',
    pattern: 'QU / GU + Nguyên âm',
    category: 'latin_root',
    categoryLabelVi: 'Gốc Latinh – Pháp',
    soundsIpa: '/kw/ | /ɡ/',
    titleVi: 'QU đọc /kw/, còn GU giữ âm G cứng /ɡ/ (chữ U làm lá chắn)',
    explanationVi: 'Trong các từ như "guide, guest, guitar", chữ U đứng giữa G và e/i KHÔNG đọc mà đóng vai trò "lá chắn" ngăn không cho G bị mềm hóa thành /dʒ/!',
    examples: [
      { word: 'question', ipa: '/ˈkwestʃən/', vi: 'câu hỏi (/kw/)' },
      { word: 'guide', ipa: '/ɡaɪd/', vi: 'hướng dẫn (U câm bảo vệ /ɡ/)' },
      { word: 'guest', ipa: '/ɡest/', vi: 'khách mời (U câm bảo vệ /ɡ/)' },
    ],
    tipVi: 'Thấy "gue-/gui-" đầu từ (guess, guest, guide, guitar) => bỏ qua chữ U và đọc G cứng /ɡ/!',
  },
];

/** Confusable letter clusters for IELTS Listening & Spelling mastery drills */
export const CONFUSABLE_LETTER_GROUPS: Array<{
  label: string;
  letters: string[];
  tipVi: string;
}> = [
  {
    label: 'Bộ Nguyên Âm A – E – I',
    letters: ['A', 'E', 'I', 'Y'],
    tipVi: 'A = /eɪ/ (ây), E = /iː/ (i), I = /aɪ/ (ai), Y = /waɪ/ (oai) — bẫy số 1 của người Việt do thói quen Latinh.',
  },
  {
    label: 'Cặp Bật Môi G – J – H – K',
    letters: ['G', 'J', 'H', 'K'],
    tipVi: 'G = /dʒiː/ (vần i), J = /dʒeɪ/ (vần ây), H = /eɪtʃ/ (ây-ch), K = /keɪ/ (khây).',
  },
  {
    label: 'Cặp Môi B – P – V – W',
    letters: ['B', 'P', 'V', 'W'],
    tipVi: 'B rung môi, P bật hơi mạnh, V răng trên chạm môi dưới, W là "double-U".',
  },
  {
    label: 'Cặp Âm Mũi & Xì M – N – S – X – Z',
    letters: ['M', 'N', 'S', 'X', 'Z', 'C'],
    tipVi: 'M khép môi, N chạm lưỡi, X có /ks/ kép, Z rung cổ họng (/ziː/ Mỹ hoặc /zed/ Anh).',
  },
];

export function getAlphabetEntry(letter: string): AlphabetLetterEntry | undefined {
  const up = letter.trim().toUpperCase();
  return ENGLISH_ALPHABET_ENTRIES.find((e) => e.letter === up);
}

export function getRhymeGroupSpec(id: AlphabetRhymeGroupId): AlphabetRhymeGroupSpec {
  return ALPHABET_RHYME_GROUPS.find((g) => g.id === id) || ALPHABET_RHYME_GROUPS[0];
}
