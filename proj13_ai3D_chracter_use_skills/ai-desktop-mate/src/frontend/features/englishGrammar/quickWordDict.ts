/**
 * Ultra-fast O(1) offline English-Vietnamese quick lookup dictionary for Dialogue word taps.
 * Combines:
 *  - High-frequency everyday, travel, dining, workplace, tech & IELTS conversation vocabulary + contractions
 *  - All 125 Irregular Verbs (V1, V2, V3 forms with IPA & meanings) from referenceTables.ts
 *  - Full OFFLINE_ENGLISH_DECK (~300 curated words)
 *  - Persistent localStorage word translation cache (survives restarts, 0ms instant hits)
 * Strictly zero emojis.
 */

import { OFFLINE_ENGLISH_DECK } from './offlineVocabDeck';
import { IRREGULAR_VERBS } from './referenceTables';
import { IRREGULAR_VERB_IPA } from './referencePhonetics';

export interface QuickDictEntry {
  word: string;
  baseWord?: string;
  phonetic: string;
  pos: string;
  meaningVi: string;
  definitionEn?: string;
  exampleEn?: string;
  exampleVi?: string;
  source: 'offline' | 'cache' | 'vocab' | 'translate';
}

type CompactTuple = readonly [string, string, string]; // [ipa, pos, meaningVi]

const PERSIST_CACHE_KEY = 'mate_eng_dialogue_word_cache_v1';
const MAX_PERSIST_WORDS = 1600;

// Compact core dictionary covering function words, contractions, and top everyday/work/travel/tech words
const CORE_QUICK_DICT: Record<string, CompactTuple> = {
  // Pronouns, contractions & basic grammar words
  i: ['/aɪ/', 'pron', 'tôi, mình'],
  you: ['/juː/', 'pron', 'bạn, các bạn'],
  we: ['/wiː/', 'pron', 'chúng tôi, chúng ta'],
  they: ['/ðeɪ/', 'pron', 'họ, chúng'],
  he: ['/hiː/', 'pron', 'anh ấy, ông ấy'],
  she: ['/ʃiː/', 'pron', 'cô ấy, bà ấy'],
  it: ['/ɪt/', 'pron', 'nó, điều đó'],
  me: ['/miː/', 'pron', 'tôi (tân ngữ)'],
  us: ['/ʌs/', 'pron', 'chúng tôi, chúng ta (tân ngữ)'],
  him: ['/hɪm/', 'pron', 'anh ấy (tân ngữ)'],
  her: ['/hɜːr/', 'pron', 'cô ấy, của cô ấy'],
  them: ['/ðem/', 'pron', 'họ (tân ngữ)'],
  my: ['/maɪ/', 'det', 'của tôi'],
  your: ['/jʊr/', 'det', 'của bạn'],
  our: ['/aʊər/', 'det', 'của chúng tôi'],
  their: ['/ðer/', 'det', 'của họ'],
  his: ['/hɪz/', 'det', 'của anh ấy'],
  its: ['/ɪts/', 'det', 'của nó'],
  this: ['/ðɪs/', 'det', 'này, cái này'],
  that: ['/ðæt/', 'det', 'đó, kia, rằng'],
  these: ['/ðiːz/', 'det', 'những cái này'],
  those: ['/ðoʊz/', 'det', 'những cái kia'],
  "i'm": ['/aɪm/', 'contr', 'tôi là, tôi đang (I am)'],
  "i'd": ['/aɪd/', 'contr', 'tôi muốn / tôi sẽ (I would / I had)'],
  "i'll": ['/aɪl/', 'contr', 'tôi sẽ (I will)'],
  "i've": ['/aɪv/', 'contr', 'tôi đã (I have)'],
  "you're": ['/jʊr/', 'contr', 'bạn là, bạn đang (you are)'],
  "you'll": ['/juːl/', 'contr', 'bạn sẽ (you will)'],
  "you've": ['/juːv/', 'contr', 'bạn đã (you have)'],
  "we're": ['/wɪr/', 'contr', 'chúng tôi đang / là (we are)'],
  "we'll": ['/wiːl/', 'contr', 'chúng tôi sẽ (we will)'],
  "we've": ['/wiːv/', 'contr', 'chúng tôi đã (we have)'],
  "they're": ['/ðer/', 'contr', 'họ là, họ đang (they are)'],
  "it's": ['/ɪts/', 'contr', 'nó là, thật là (it is)'],
  "that's": ['/ðæts/', 'contr', 'đó là (that is)'],
  "there's": ['/ðerz/', 'contr', 'có (there is)'],
  "what's": ['/wʌts/', 'contr', 'cái gì là (what is)'],
  "let's": ['/lets/', 'contr', 'hãy cùng (let us)'],
  "don't": ['/doʊnt/', 'contr', 'không, đừng (do not)'],
  "doesn't": ['/ˈdʌznt/', 'contr', 'không (does not)'],
  "didn't": ['/ˈdɪdnt/', 'contr', 'đã không (did not)'],
  "can't": ['/kænt/', 'contr', 'không thể (cannot)'],
  "won't": ['/woʊnt/', 'contr', 'sẽ không (will not)'],
  "wouldn't": ['/ˈwʊdnt/', 'contr', 'sẽ không (would not)'],
  "couldn't": ['/ˈkʊdnt/', 'contr', 'đã không thể (could not)'],
  "shouldn't": ['/ˈʃʊdnt/', 'contr', 'không nên (should not)'],
  "isn't": ['/ˈɪznt/', 'contr', 'không phải là (is not)'],
  "aren't": ['/ɑːrnt/', 'contr', 'không phải là (are not)'],
  "haven't": ['/ˈhævnt/', 'contr', 'chưa, vẫn chưa (have not)'],
  "hasn't": ['/ˈhæznt/', 'contr', 'chưa (has not)'],
  // Articles, prepositions, conjunctions, modals, auxiliaries
  the: ['/ðə/', 'art', 'cái, người, ấy (mạo từ xác định)'],
  a: ['/ə/, /eɪ/', 'art', 'một (trước âm phụ âm)'],
  an: ['/ən/, /æn/', 'art', 'một (trước âm nguyên âm)'],
  and: ['/ænd/', 'conj', 'và'],
  or: ['/ɔːr/', 'conj', 'hoặc, hay là'],
  but: ['/bʌt/', 'conj', 'nhưng, tuy nhiên'],
  so: ['/soʊ/', 'conj', 'vì vậy, cho nên, rất'],
  if: ['/ɪf/', 'conj', 'nếu, liệu rằng'],
  because: ['/bɪˈkɔːz/', 'conj', 'bởi vì'],
  while: ['/waɪl/', 'conj', 'trong khi'],
  although: ['/ɔːlˈðoʊ/', 'conj', 'mặc dù'],
  unless: ['/ənˈles/', 'conj', 'trừ khi'],
  until: ['/ənˈtɪl/', 'prep', 'cho đến khi'],
  to: ['/tuː/', 'prep', 'tới, đến, để'],
  for: ['/fɔːr/', 'prep', 'cho, dành cho, trong khoảng'],
  of: ['/ʌv/', 'prep', 'của'],
  in: ['/ɪn/', 'prep', 'trong, ở tại'],
  on: ['/ɑːn/', 'prep', 'trên, vào (ngày/thứ)'],
  at: ['/æt/', 'prep', 'tại, vào lúc'],
  with: ['/wɪð/', 'prep', 'với, cùng với'],
  without: ['/wɪˈðaʊt/', 'prep', 'không có, thiếu'],
  from: ['/frʌm/', 'prep', 'từ, bắt đầu từ'],
  by: ['/baɪ/', 'prep', 'bởi, bằng, trước hạn'],
  about: ['/əˈbaʊt/', 'prep', 'về, khoảng chừng'],
  into: ['/ˈɪntuː/', 'prep', 'vào trong, thành'],
  over: ['/ˈoʊvər/', 'prep', 'qua, trên, hơn'],
  under: ['/ˈʌndər/', 'prep', 'dưới, đứng tên dưới'],
  through: ['/θruː/', 'prep', 'qua, xuyên qua, thông qua'],
  between: ['/bɪˈtwiːn/', 'prep', 'ở giữa (2 đối tượng)'],
  around: ['/əˈraʊnd/', 'prep', 'xung quanh, khoảng'],
  after: ['/ˈæftər/', 'prep', 'sau, sau khi'],
  before: ['/bɪˈfɔːr/', 'prep', 'trước, trước khi'],
  during: ['/ˈdʊrɪŋ/', 'prep', 'trong suốt'],
  within: ['/wɪˈðɪn/', 'prep', 'trong vòng'],
  across: ['/əˈkrɔːs/', 'prep', 'băng qua, ngang qua'],
  near: ['/nɪr/', 'prep', 'gần'],
  up: ['/ʌp/', 'adv', 'lên, xong'],
  down: ['/daʊn/', 'adv', 'xuống, giảm'],
  out: ['/aʊt/', 'adv', 'ra ngoài, hết'],
  off: ['/ɔːf/', 'adv', 'tắt, giảm giá, rời khỏi'],
  back: ['/bæk/', 'adv', 'trở lại, quay lại'],
  away: ['/əˈweɪ/', 'adv', 'đi xa, rời đi'],
  is: ['/ɪz/', 'v', 'là, thì, đang'],
  am: ['/æm/', 'v', 'là, đang (ngôi I)'],
  are: ['/ɑːr/', 'v', 'là, đang (số nhiều / you)'],
  was: ['/wʌz/', 'v', 'đã là, đã ở'],
  were: ['/wɜːr/', 'v', 'đã là, đã ở'],
  be: ['/biː/', 'v', 'là, trở thành'],
  been: ['/bɪn/', 'v', 'đã từng, đã là (V3 của be)'],
  being: ['/ˈbiːɪŋ/', 'v', 'đang là, sự tồn tại'],
  have: ['/hæv/', 'v', 'có, dùng (đồ ăn), đã'],
  has: ['/hæz/', 'v', 'có, đã (ngôi thứ 3 số ít)'],
  had: ['/hæd/', 'v', 'đã có'],
  do: ['/duː/', 'v', 'làm, trợ động từ'],
  does: ['/dʌz/', 'v', 'làm, trợ động từ'],
  did: ['/dɪd/', 'v', 'đã làm'],
  can: ['/kæn/', 'modal', 'có thể'],
  could: ['/kʊd/', 'modal', 'có thể (lịch sự / quá khứ)'],
  will: ['/wɪl/', 'modal', 'sẽ'],
  would: ['/wʊd/', 'modal', 'sẽ, muốn (lịch sự)'],
  should: ['/ʃʊd/', 'modal', 'nên, đáng lẽ nên'],
  may: ['/meɪ/', 'modal', 'có thể, xin phép'],
  might: ['/maɪt/', 'modal', 'có lẽ, có thể'],
  must: ['/mʌst/', 'modal', 'phải, chắc hẳn'],
  not: ['/nɑːt/', 'adv', 'không'],
  no: ['/noʊ/', 'adv', 'không, không có'],
  yes: ['/jes/', 'adv', 'vâng, đúng, có'],
  // Question words & determiners
  what: ['/wʌt/', 'pron', 'cái gì, gì'],
  where: ['/wer/', 'adv', 'ở đâu'],
  when: ['/wen/', 'adv', 'khi nào'],
  who: ['/huː/', 'pron', 'ai'],
  why: ['/waɪ/', 'adv', 'tại sao'],
  how: ['/haʊ/', 'adv', 'như thế nào, bao nhiêu'],
  which: ['/wɪtʃ/', 'det', 'nào, cái nào'],
  all: ['/ɔːl/', 'det', 'tất cả, toàn bộ'],
  any: ['/ˈeni/', 'det', 'bất kỳ, chút nào'],
  some: ['/sʌm/', 'det', 'một vài, một ít'],
  many: ['/ˈmeni/', 'det', 'nhiều (đếm được)'],
  much: ['/mʌtʃ/', 'det', 'nhiều (không đếm được)'],
  more: ['/mɔːr/', 'det', 'thêm, nhiều hơn'],
  most: ['/moʊst/', 'det', 'hầu hết, nhất'],
  every: ['/ˈevri/', 'det', 'mỗi, mọi'],
  each: ['/iːtʃ/', 'det', 'mỗi một'],
  other: ['/ˈʌðər/', 'det', 'khác'],
  another: ['/əˈnʌðər/', 'det', 'một cái khác'],
  both: ['/boʊθ/', 'det', 'cả hai'],
  few: ['/fjuː/', 'det', 'một vài, ít'],
  several: ['/ˈsevrəl/', 'det', 'vài, một số'],
  same: ['/seɪm/', 'adj', 'giống nhau, cùng'],
  such: ['/sʌtʃ/', 'det', 'như vậy, thật là'],
  // Greetings, politeness & fillers
  hi: ['/haɪ/', 'interj', 'chào, xin chào'],
  hello: ['/həˈloʊ/', 'interj', 'xin chào'],
  hey: ['/heɪ/', 'interj', 'chào bạn, này'],
  good: ['/ɡʊd/', 'adj', 'tốt, ngon, đẹp'],
  morning: ['/ˈmɔːrnɪŋ/', 'n', 'buổi sáng'],
  afternoon: ['/ˌæftərˈnuːn/', 'n', 'buổi chiều'],
  evening: ['/ˈiːvnɪŋ/', 'n', 'buổi tối'],
  tonight: ['/təˈnaɪt/', 'adv', 'tối nay'],
  today: ['/təˈdeɪ/', 'adv', 'hôm nay'],
  tomorrow: ['/təˈmɔːroʊ/', 'adv', 'ngày mai'],
  yesterday: ['/ˈjestərdeɪ/', 'adv', 'hôm qua'],
  please: ['/pliːz/', 'adv', 'làm ơn, vui lòng'],
  thank: ['/θæŋk/', 'v', 'cảm ơn'],
  thanks: ['/θæŋks/', 'interj', 'cảm ơn'],
  welcome: ['/ˈwelkəm/', 'adj', 'chào đón, không có gì'],
  sorry: ['/ˈsɑːri/', 'adj', 'xin lỗi, lấy làm tiếc'],
  excuse: ['/ɪkˈskjuːz/', 'v', 'xin lỗi (để hỏi/nhờ), tha thứ'],
  sure: ['/ʃʊr/', 'adj', 'chắc chắn rồi, được thôi'],
  definitely: ['/ˈdefɪnətli/', 'adv', 'chắc chắn, hoàn toàn'],
  absolutely: ['/ˌæbsəˈluːtli/', 'adv', 'hoàn toàn đồng ý, chắc chắn'],
  actually: ['/ˈæktʃuəli/', 'adv', 'thực ra, thật sự'],
  really: ['/ˈriːəli/', 'adv', 'thật sự, rất'],
  just: ['/dʒʌst/', 'adv', 'chỉ, vừa mới'],
  still: ['/stɪl/', 'adv', 'vẫn, vẫn còn'],
  already: ['/ɔːlˈredi/', 'adv', 'đã rồi'],
  also: ['/ˈɔːlsoʊ/', 'adv', 'cũng, ngoài ra'],
  too: ['/tuː/', 'adv', 'cũng vậy, quá'],
  very: ['/ˈveri/', 'adv', 'rất'],
  quite: ['/kwaɪt/', 'adv', 'khá là, hoàn toàn'],
  pretty: ['/ˈprɪti/', 'adv', 'khá là, xinh đẹp'],
  super: ['/ˈsuːpər/', 'adv', 'cực kỳ, siêu'],
  great: ['/ɡreɪt/', 'adj', 'tuyệt vời, rất tốt'],
  awesome: ['/ˈɔːsəm/', 'adj', 'tuyệt đỉnh, quá tuyệt'],
  nice: ['/naɪs/', 'adj', 'tốt, đẹp, tử tế'],
  wonderful: ['/ˈwʌndərfəl/', 'adj', 'tuyệt diệu'],
  perfect: ['/ˈpɜːrfɪkt/', 'adj', 'hoàn hảo'],
  fine: ['/faɪn/', 'adj', 'ổn, tốt'],
  okay: ['/oʊˈkeɪ/', 'interj', 'được, ổn'],
  well: ['/wel/', 'adv', 'tốt, khỏe, à thì'],
  right: ['/raɪt/', 'adj', 'đúng, bên phải, ngay'],
  left: ['/left/', 'adj', 'bên trái, còn lại'],
  here: ['/hɪr/', 'adv', 'ở đây'],
  there: ['/ðer/', 'adv', 'ở đó, có'],
  now: ['/naʊ/', 'adv', 'bây giờ, ngay lúc này'],
  then: ['/ðen/', 'adv', 'sau đó, vậy thì'],
  soon: ['/suːn/', 'adv', 'sớm, chẳng bao lâu nữa'],
  early: ['/ˈɜːrli/', 'adv', 'sớm'],
  late: ['/leɪt/', 'adj', 'muộn, trễ'],
  always: ['/ˈɔːlweɪz/', 'adv', 'luôn luôn'],
  often: ['/ˈɔːfn/', 'adv', 'thường xuyên'],
  sometimes: ['/ˈsʌmtaɪmz/', 'adv', 'thỉnh thoảng'],
  never: ['/ˈnevər/', 'adv', 'không bao giờ'],
  again: ['/əˈɡen/', 'adv', 'một lần nữa, lại'],
  together: ['/təˈɡeðər/', 'adv', 'cùng nhau'],
  ahead: ['/əˈhed/', 'adv', 'phía trước, cứ tự nhiên'],
  immediately: ['/ɪˈmiːdiətli/', 'adv', 'ngay lập tức'],
  quickly: ['/ˈkwɪkli/', 'adv', 'nhanh chóng'],
  slowly: ['/ˈsloʊli/', 'adv', 'chậm rãi'],
  exactly: ['/ɪɡˈzæktli/', 'adv', 'chính xác'],
  probably: ['/ˈprɑːbəbli/', 'adv', 'có lẽ, nhiều khả năng'],
  maybe: ['/ˈmeɪbi/', 'adv', 'có thể, biết đâu'],
  especially: ['/ɪˈspeʃəli/', 'adv', 'đặc biệt là'],
  // Numbers & Time
  zero: ['/ˈzɪroʊ/', 'num', 'số không (0)'],
  one: ['/wʌn/', 'num', 'một (1)'],
  two: ['/tuː/', 'num', 'hai (2)'],
  three: ['/θriː/', 'num', 'ba (3)'],
  four: ['/fɔːr/', 'num', 'bốn (4)'],
  five: ['/faɪv/', 'num', 'năm (5)'],
  six: ['/sɪks/', 'num', 'sáu (6)'],
  seven: ['/ˈsevn/', 'num', 'bảy (7)'],
  eight: ['/eɪt/', 'num', 'tám (8)'],
  nine: ['/naɪn/', 'num', 'chín (9)'],
  ten: ['/ten/', 'num', 'mười (10)'],
  fifteen: ['/ˌfɪfˈtiːn/', 'num', 'mười lăm (15)'],
  twenty: ['/ˈtwenti/', 'num', 'hai mươi (20)'],
  thirty: ['/ˈθɜːrti/', 'num', 'ba mươi (30)'],
  hundred: ['/ˈhʌndrəd/', 'num', 'một trăm'],
  thousand: ['/ˈθaʊznd/', 'num', 'một nghìn'],
  first: ['/fɜːrst/', 'adj', 'đầu tiên, thứ nhất'],
  second: ['/ˈsekənd/', 'adj', 'thứ hai, giây'],
  third: ['/θɜːrd/', 'adj', 'thứ ba'],
  last: ['/læst/', 'adj', 'cuối cùng, vừa qua'],
  next: ['/nekst/', 'adj', 'tiếp theo, tới'],
  time: ['/taɪm/', 'n', 'thời gian, lần'],
  minute: ['/ˈmɪnɪt/', 'n', 'phút'],
  hour: ['/aʊər/', 'n', 'giờ, tiếng đồng hồ'],
  day: ['/deɪ/', 'n', 'ngày'],
  week: ['/wiːk/', 'n', 'tuần'],
  weekend: ['/ˈwiːkend/', 'n', 'cuối tuần'],
  month: ['/mʌnθ/', 'n', 'tháng'],
  monthly: ['/ˈmʌnθli/', 'adj', 'hàng tháng'],
  year: ['/jɪr/', 'n', 'năm'],
  monday: ['/ˈmʌndeɪ/', 'n', 'Thứ Hai'],
  tuesday: ['/ˈtuːzdeɪ/', 'n', 'Thứ Ba'],
  wednesday: ['/ˈwenzdeɪ/', 'n', 'Thứ Tư'],
  thursday: ['/ˈθɜːrzdeɪ/', 'n', 'Thứ Năm'],
  friday: ['/ˈfraɪdeɪ/', 'n', 'Thứ Sáu'],
  saturday: ['/ˈsætərdeɪ/', 'n', 'Thứ Bảy'],
  sunday: ['/ˈsʌndeɪ/', 'n', 'Chủ Nhật'],
  // Everyday Verbs & High-Frequency Conversation Actions
  like: ['/laɪk/', 'v', 'thích, như là'],
  love: ['/lʌv/', 'v', 'rất thích, yêu'],
  want: ['/wɑːnt/', 'v', 'muốn'],
  need: ['/niːd/', 'v', 'cần'],
  help: ['/help/', 'v', 'giúp đỡ'],
  assist: ['/əˈsɪst/', 'v', 'hỗ trợ, giúp đỡ (trang trọng)'],
  work: ['/wɜːrk/', 'v', 'làm việc, hoạt động hiệu quả'],
  use: ['/juːz/', 'v', 'sử dụng, dùng'],
  try: ['/traɪ/', 'v', 'thử, cố gắng'],
  call: ['/kɔːl/', 'v', 'gọi điện, gọi tên'],
  ask: ['/æsk/', 'v', 'hỏi, yêu cầu'],
  answer: ['/ˈænsər/', 'v', 'trả lời, câu trả lời'],
  talk: ['/tɔːk/', 'v', 'nói chuyện'],
  chat: ['/tʃæt/', 'v', 'trò chuyện'],
  look: ['/lʊk/', 'v', 'nhìn, trông có vẻ'],
  sound: ['/saʊnd/', 'v', 'nghe có vẻ, âm thanh'],
  feel: ['/fiːl/', 'v', 'cảm thấy'],
  seem: ['/siːm/', 'v', 'có vẻ như'],
  check: ['/tʃek/', 'v', 'kiểm tra, hóa đơn'],
  confirm: ['/kənˈfɜːrm/', 'v', 'xác nhận'],
  book: ['/bʊk/', 'v', 'đặt chỗ, đặt phòng, cuốn sách'],
  booked: ['/bʊkt/', 'adj', 'đã đặt trước, kín chỗ'],
  reserve: ['/rɪˈzɜːrv/', 'v', 'đặt trước (bàn/phòng)'],
  reservation: ['/ˌrezərˈveɪʃn/', 'n', 'sự đặt chỗ trước'],
  cancel: ['/ˈkænsl/', 'v', 'hủy bỏ'],
  reschedule: ['/ˌriːˈskedʒuːl/', 'v', 'đổi lịch hẹn'],
  schedule: ['/ˈskedʒuːl/', 'n', 'lịch trình, lên lịch'],
  appointment: ['/əˈpɔɪntmənt/', 'n', 'cuộc hẹn'],
  wait: ['/weɪt/', 'v', 'chờ đợi'],
  stay: ['/steɪ/', 'v', 'ở lại, lưu trú'],
  staying: ['/ˈsteɪɪŋ/', 'v', 'đang lưu trú, ở lại'],
  walk: ['/wɔːk/', 'v', 'đi bộ'],
  turn: ['/tɜːrn/', 'v', 'rẽ, quay, lượt'],
  start: ['/stɑːrt/', 'v', 'bắt đầu'],
  finish: ['/ˈfɪnɪʃ/', 'v', 'hoàn thành, kết thúc'],
  stop: ['/stɑːp/', 'v', 'dừng lại, trạm dừng'],
  open: ['/ˈoʊpən/', 'v', 'mở, mở cửa'],
  close: ['/kloʊz/', 'v', 'đóng, gần'],
  order: ['/ˈɔːrdər/', 'v', 'gọi món, đặt hàng, đơn hàng'],
  deliver: ['/dɪˈlɪvər/', 'v', 'giao hàng, truyền tải'],
  delivery: ['/dɪˈlɪvəri/', 'n', 'việc giao hàng'],
  return: ['/rɪˈtɜːrn/', 'v', 'trả lại, quay về, khứ hồi'],
  exchange: ['/ɪksˈtʃeɪndʒ/', 'v', 'đổi hàng, trao đổi'],
  refund: ['/ˈriːfʌnd/', 'n', 'hoàn tiền, tiền hoàn lại'],
  save: ['/seɪv/', 'v', 'tiết kiệm, lưu lại'],
  share: ['/ʃer/', 'v', 'chia sẻ'],
  add: ['/æd/', 'v', 'thêm vào'],
  include: ['/ɪnˈkluːd/', 'v', 'bao gồm'],
  included: ['/ɪnˈkluːdɪd/', 'adj', 'đã bao gồm'],
  prefer: ['/prɪˈfɜːr/', 'v', 'thích hơn, ưu tiên hơn'],
  recommend: ['/ˌrekəˈmend/', 'v', 'gợi ý, giới thiệu'],
  appreciate: ['/əˈpriːʃieɪt/', 'v', 'trân trọng, cảm kích'],
  expect: ['/ɪkˈspekt/', 'v', 'kỳ vọng, dự kiến'],
  manage: ['/ˈmænɪdʒ/', 'v', 'quản lý, xoay xở được'],
  handle: ['/ˈhændl/', 'v', 'xử lý, đảm nhận'],
  cover: ['/ˈkʌvər/', 'v', 'bao gồm, che phủ, phụ trách'],
  follow: ['/ˈfɑːloʊ/', 'v', 'theo dõi, làm theo'],
  update: ['/ˈʌpdeɪt/', 'v', 'cập nhật, bản cập nhật'],
  review: ['/rɪˈvjuː/', 'v', 'xem xét, đánh giá lại'],
  fix: ['/fɪks/', 'v', 'sửa chữa, khắc phục'],
  test: ['/test/', 'v', 'kiểm thử, bài kiểm tra'],
  deploy: ['/dɪˈplɔɪ/', 'v', 'triển khai (hệ thống)'],
  release: ['/rɪˈliːs/', 'n', 'bản phát hành, phát hành'],
  roll: ['/roʊl/', 'v', 'cuộn, triển khai dần (roll out)'],
  agree: ['/əˈɡriː/', 'v', 'đồng ý'],
  mind: ['/maɪnd/', 'v', 'phiền, bận tâm'],
  care: ['/ker/', 'v', 'quan tâm, chăm sóc'],
  hope: ['/hoʊp/', 'v', 'hy vọng'],
  believe: ['/bɪˈliːv/', 'v', 'tin tưởng'],
  remember: ['/rɪˈmembər/', 'v', 'nhớ'],
  explain: ['/ɪkˈspleɪn/', 'v', 'giải thích'],
  describe: ['/dɪˈskraɪb/', 'v', 'mô tả'],
  compare: ['/kəmˈper/', 'v', 'so sánh'],
  decide: ['/dɪˈsaɪd/', 'v', 'quyết định'],
  plan: ['/plæn/', 'n', 'kế hoạch, lên kế hoạch'],
  prepare: ['/prɪˈper/', 'v', 'chuẩn bị'],
  offer: ['/ˈɔːfər/', 'v', 'đề nghị, lời mời làm việc'],
  accept: ['/əkˈsept/', 'v', 'chấp nhận'],
  sign: ['/saɪn/', 'v', 'ký tên, biển báo'],
  move: ['/muːv/', 'v', 'di chuyển, chuyển nhà'],
  pack: ['/pæk/', 'v', 'đóng gói hành lý'],
  // Travel, Hotel, Food, Shopping, Housing & Daily Life
  coffee: ['/ˈkɔːfi/', 'n', 'cà phê'],
  tea: ['/tiː/', 'n', 'trà'],
  water: ['/ˈwɔːtər/', 'n', 'nước lọc'],
  milk: ['/mɪlk/', 'n', 'sữa'],
  sugar: ['/ˈʃʊɡər/', 'n', 'đường'],
  ice: ['/aɪs/', 'n', 'đá lạnh'],
  iced: ['/aɪst/', 'adj', 'có đá, ướp lạnh'],
  menu: ['/ˈmenjuː/', 'n', 'thực đơn'],
  table: ['/ˈteɪbl/', 'n', 'cái bàn'],
  bill: ['/bɪl/', 'n', 'hóa đơn thanh toán'],
  receipt: ['/rɪˈsiːt/', 'n', 'biên lai, hóa đơn'],
  price: ['/praɪs/', 'n', 'giá cả'],
  cost: ['/kɔːst/', 'n', 'chi phí, tốn giá'],
  discount: ['/ˈdɪskaʊnt/', 'n', 'giảm giá, chiết khấu'],
  percent: ['/pərˈsent/', 'n', 'phần trăm (%)'],
  free: ['/friː/', 'adj', 'miễn phí, rảnh rỗi'],
  extra: ['/ˈekstrə/', 'adj', 'thêm, phụ trội'],
  size: ['/saɪz/', 'n', 'kích cỡ'],
  small: ['/smɔːl/', 'adj', 'nhỏ'],
  medium: ['/ˈmiːdiəm/', 'adj', 'cỡ vừa, trung bình'],
  large: ['/lɑːrdʒ/', 'adj', 'lớn, to'],
  grilled: ['/ɡrɪld/', 'adj', 'nướng vỉ'],
  fresh: ['/freʃ/', 'adj', 'tươi mới'],
  spicy: ['/ˈspaɪsi/', 'adj', 'cay'],
  allergy: ['/ˈælərdʒi/', 'n', 'dị ứng'],
  allergies: ['/ˈælərdʒiz/', 'n', 'chứng dị ứng'],
  hotel: ['/hoʊˈtel/', 'n', 'khách sạn'],
  room: ['/ruːm/', 'n', 'căn phòng'],
  floor: ['/flɔːr/', 'n', 'tầng, sàn nhà'],
  key: ['/kiː/', 'n', 'chìa khóa, then chốt'],
  breakfast: ['/ˈbrekfəst/', 'n', 'bữa sáng'],
  lunch: ['/lʌntʃ/', 'n', 'bữa trưa'],
  dinner: ['/ˈdɪnər/', 'n', 'bữa tối'],
  passport: ['/ˈpæspɔːrt/', 'n', 'hộ chiếu'],
  flight: ['/flaɪt/', 'n', 'chuyến bay'],
  ticket: ['/ˈtɪkɪt/', 'n', 'vé'],
  gate: ['/ɡeɪt/', 'n', 'cửa ra máy bay, cổng'],
  seat: ['/siːt/', 'n', 'chỗ ngồi'],
  window: ['/ˈwɪndoʊ/', 'n', 'cửa sổ'],
  aisle: ['/aɪl/', 'n', 'lối đi giữa hàng ghế'],
  luggage: ['/ˈlʌɡɪdʒ/', 'n', 'hành lý'],
  baggage: ['/ˈbæɡɪdʒ/', 'n', 'hành lý ký gửi'],
  suitcase: ['/ˈsuːtkeɪs/', 'n', 'va li'],
  airport: ['/ˈerpɔːrt/', 'n', 'sân bay'],
  station: ['/ˈsteɪʃn/', 'n', 'nhà ga, trạm'],
  subway: ['/ˈsʌbweɪ/', 'n', 'tàu điện ngầm'],
  train: ['/treɪn/', 'n', 'tàu hỏa'],
  bus: ['/bʌs/', 'n', 'xe buýt'],
  taxi: ['/ˈtæksi/', 'n', 'xe taxi'],
  car: ['/kɑːr/', 'n', 'xe ô tô'],
  traffic: ['/ˈtræfɪk/', 'n', 'giao thông'],
  light: ['/laɪt/', 'n', 'đèn giao thông, ánh sáng, nhẹ'],
  street: ['/striːt/', 'n', 'con phố, đường phố'],
  road: ['/roʊd/', 'n', 'con đường'],
  corner: ['/ˈkɔːrnər/', 'n', 'góc đường, góc phòng'],
  block: ['/blɑːk/', 'n', 'dãy nhà, khu phố'],
  building: ['/ˈbɪldɪŋ/', 'n', 'tòa nhà'],
  apartment: ['/əˈpɑːrtmənt/', 'n', 'căn hộ'],
  lease: ['/liːs/', 'n', 'hợp đồng thuê nhà'],
  rent: ['/rent/', 'n', 'tiền thuê nhà, thuê'],
  deposit: ['/dɪˈpɑːzɪt/', 'n', 'tiền đặt cọc'],
  utilities: ['/juːˈtɪlətiz/', 'n', 'điện nước, tiện ích'],
  far: ['/fɑːr/', 'adv', 'xa'],
  direct: ['/dəˈrekt/', 'adj', 'trực tiếp, thẳng'],
  main: ['/meɪn/', 'adj', 'chính, chủ yếu'],
  card: ['/kɑːrd/', 'n', 'thẻ (ngân hàng/từ)'],
  cash: ['/kæʃ/', 'n', 'tiền mặt'],
  mobile: ['/ˈmoʊbl/', 'adj', 'di động'],
  phone: ['/foʊn/', 'n', 'điện thoại'],
  number: ['/ˈnʌmbər/', 'n', 'con số, số điện thoại'],
  email: ['/ˈiːmeɪl/', 'n', 'thư điện tử'],
  address: ['/ˈædres/', 'n', 'địa chỉ'],
  name: ['/neɪm/', 'n', 'tên'],
  // Work, Tech, Interview & Health
  everyone: ['/ˈevriwʌn/', 'pron', 'mọi người'],
  someone: ['/ˈsʌmwʌn/', 'pron', 'ai đó'],
  anything: ['/ˈeniθɪŋ/', 'pron', 'bất cứ thứ gì'],
  everything: ['/ˈevriθɪŋ/', 'pron', 'mọi thứ'],
  something: ['/ˈsʌmθɪŋ/', 'pron', 'một thứ gì đó'],
  nothing: ['/ˈnʌθɪŋ/', 'pron', 'không có gì'],
  team: ['/tiːm/', 'n', 'đội ngũ, nhóm'],
  manager: ['/ˈmænɪdʒər/', 'n', 'người quản lý'],
  client: ['/ˈklaɪənt/', 'n', 'khách hàng'],
  customer: ['/ˈkʌstəmər/', 'n', 'khách hàng'],
  user: ['/ˈjuːzər/', 'n', 'người dùng'],
  meeting: ['/ˈmiːtɪŋ/', 'n', 'cuộc họp'],
  project: ['/ˈprɑːdʒekt/', 'n', 'dự án'],
  deadline: ['/ˈdedlaɪn/', 'n', 'hạn chót'],
  task: ['/tæsk/', 'n', 'nhiệm vụ, đầu việc'],
  issue: ['/ˈɪʃuː/', 'n', 'vấn đề, lỗi'],
  problem: ['/ˈprɑːbləm/', 'n', 'vấn đề'],
  solution: ['/səˈluːʃn/', 'n', 'giải pháp'],
  feedback: ['/ˈfiːdbæk/', 'n', 'phản hồi, góp ý'],
  report: ['/rɪˈpɔːrt/', 'n', 'báo cáo'],
  budget: ['/ˈbʌdʒɪt/', 'n', 'ngân sách'],
  salary: ['/ˈsæləri/', 'n', 'mức lương'],
  market: ['/ˈmɑːrkɪt/', 'n', 'thị trường'],
  fair: ['/fer/', 'adj', 'công bằng, hợp lý'],
  range: ['/reɪndʒ/', 'n', 'khoảng, phạm vi'],
  experience: ['/ɪkˈspɪriəns/', 'n', 'kinh nghiệm, trải nghiệm'],
  role: ['/roʊl/', 'n', 'vai trò, vị trí'],
  position: ['/pəˈzɪʃn/', 'n', 'vị trí công việc'],
  company: ['/ˈkʌmpəni/', 'n', 'công ty'],
  office: ['/ˈɔːfɪs/', 'n', 'văn phòng'],
  service: ['/ˈsɜːrvɪs/', 'n', 'dịch vụ'],
  support: ['/səˈpɔːrt/', 'n', 'hỗ trợ'],
  system: ['/ˈsɪstəm/', 'n', 'hệ thống'],
  database: ['/ˈdeɪtəbeɪs/', 'n', 'cơ sở dữ liệu'],
  server: ['/ˈsɜːrvər/', 'n', 'máy chủ'],
  latency: ['/ˈleɪtənsi/', 'n', 'độ trễ (mạng/hệ thống)'],
  performance: ['/pərˈfɔːrməns/', 'n', 'hiệu năng, hiệu suất'],
  feature: ['/ˈfiːtʃər/', 'n', 'tính năng'],
  version: ['/ˈvɜːrʒn/', 'n', 'phiên bản'],
  beta: ['/ˈbeɪtə/', 'n', 'bản thử nghiệm beta'],
  unit: ['/ˈjuːnɪt/', 'n', 'đơn vị, căn hộ'],
  ai: ['/ˌeɪ ˈaɪ/', 'n', 'trí tuệ nhân tạo (AI)'],
  data: ['/ˈdeɪtə/', 'n', 'dữ liệu'],
  model: ['/ˈmɑːdl/', 'n', 'mô hình'],
  code: ['/koʊd/', 'n', 'mã nguồn'],
  bug: ['/bʌɡ/', 'n', 'lỗi phần mềm'],
  quick: ['/kwɪk/', 'adj', 'nhanh chóng'],
  clear: ['/klɪr/', 'adj', 'rõ ràng'],
  ready: ['/ˈredi/', 'adj', 'sẵn sàng'],
  available: ['/əˈveɪləbl/', 'adj', 'có sẵn, rảnh'],
  busy: ['/ˈbɪzi/', 'adj', 'bận rộn'],
  important: ['/ɪmˈpɔːrtnt/', 'adj', 'quan trọng'],
  possible: ['/ˈpɑːsəbl/', 'adj', 'có thể, khả thi'],
  different: ['/ˈdɪfrənt/', 'adj', 'khác nhau'],
  simple: ['/ˈsɪmpl/', 'adj', 'đơn giản'],
  easy: ['/ˈiːzi/', 'adj', 'dễ dàng'],
  hard: ['/hɑːrd/', 'adj', 'khó, chăm chỉ'],
  long: ['/lɔːŋ/', 'adj', 'dài, lâu'],
  short: ['/ʃɔːrt/', 'adj', 'ngắn'],
  full: ['/fʊl/', 'adj', 'đầy, trọn vẹn'],
  top: ['/tɑːp/', 'adj', 'hàng đầu, phía trên'],
  high: ['/haɪ/', 'adj', 'cao'],
  low: ['/loʊ/', 'adj', 'thấp'],
  new: ['/nuː/', 'adj', 'mới'],
  old: ['/oʊld/', 'adj', 'cũ, già'],
  big: ['/bɪɡ/', 'adj', 'to, lớn'],
  bit: ['/bɪt/', 'n', 'một chút'],
  way: ['/weɪ/', 'n', 'cách thức, con đường'],
  part: ['/pɑːrt/', 'n', 'phần, bộ phận'],
  point: ['/pɔɪnt/', 'n', 'điểm, ý chính'],
  idea: ['/aɪˈdiːə/', 'n', 'ý tưởng'],
  question: ['/ˈkwestʃən/', 'n', 'câu hỏi'],
  detail: ['/ˈdiːteɪl/', 'n', 'chi tiết'],
  details: ['/ˈdiːteɪlz/', 'n', 'các chi tiết'],
  doctor: ['/ˈdɑːktər/', 'n', 'bác sĩ'],
  pharmacy: ['/ˈfɑːrməsi/', 'n', 'hiệu thuốc'],
  prescription: ['/prɪˈskrɪpʃn/', 'n', 'đơn thuốc'],
  symptom: ['/ˈsɪmptəm/', 'n', 'triệu chứng'],
  fever: ['/ˈfiːvər/', 'n', 'cơn sốt'],
  headache: ['/ˈhedeɪk/', 'n', 'đau đầu'],
  medicine: ['/ˈmedɪsn/', 'n', 'thuốc'],
  pain: ['/peɪn/', 'n', 'cơn đau'],
};

let offlineIndex: Map<string, QuickDictEntry> | null = null;
let persistedCache: Map<string, QuickDictEntry> | null = null;
// Lazy-loaded 100,257-word offline EN-VI TSV dictionary (word -> "ipa\tpos\tmeaningVi")
let massiveDictMap: Map<string, string> | null = null;
let massiveDictPromise: Promise<number> | null = null;

function parseMassiveDictRow(word: string, rawPayload: string, baseWord?: string): QuickDictEntry {
  const t1 = rawPayload.indexOf('\t');
  const t2 = t1 !== -1 ? rawPayload.indexOf('\t', t1 + 1) : -1;
  const ipa = t1 !== -1 ? rawPayload.slice(0, t1) : '';
  const pos = t1 !== -1 && t2 !== -1 ? rawPayload.slice(t1 + 1, t2) : '';
  const meaningVi = t2 !== -1 ? rawPayload.slice(t2 + 1) : rawPayload;
  return {
    word,
    baseWord,
    phonetic: ipa,
    pos,
    meaningVi,
    source: 'offline',
  };
}

/**
 * Lazy-loads the 100,257-word offline English-Vietnamese dictionary from /dict/en_vi_100k.tsv
 * once in the background (~80ms parse into O(1) Map, zero JS bundle bloat).
 */
export function preloadMassiveOfflineDict(): Promise<number> {
  if (massiveDictMap) return Promise.resolve(massiveDictMap.size);
  if (massiveDictPromise) return massiveDictPromise;

  massiveDictPromise = (async () => {
    try {
      const resp = await fetch('/dict/en_vi_100k.tsv');
      if (!resp.ok) return 0;
      const text = await resp.text();
      const map = new Map<string, string>();
      let start = 0;
      const len = text.length;
      while (start < len) {
        let nl = text.indexOf('\n', start);
        if (nl === -1) nl = len;
        const tab = text.indexOf('\t', start);
        if (tab > start && tab < nl) {
          const w = text.slice(start, tab);
          const end = nl > start && text.charCodeAt(nl - 1) === 13 ? nl - 1 : nl;
          map.set(w, text.slice(tab + 1, end));
        }
        start = nl + 1;
      }
      massiveDictMap = map;
      return map.size;
    } catch {
      return 0;
    }
  })();

  return massiveDictPromise;
}

export function getMassiveDictCount(): number {
  return massiveDictMap ? massiveDictMap.size : 0;
}

/**
 * Fast prefix/exact search across the 100k offline dictionary for instant Flashcard search.
 */
export function searchMassiveDictPrefix(query: string, limit = 10): QuickDictEntry[] {
  const q = query.trim().toLowerCase();
  if (!massiveDictMap || q.length < 2) return [];
  const results: QuickDictEntry[] = [];
  const exact = massiveDictMap.get(q);
  if (exact) {
    results.push(parseMassiveDictRow(q, exact, q));
  }
  if (results.length >= limit) return results;
  for (const [w, payload] of massiveDictMap.entries()) {
    if (w !== q && w.startsWith(q)) {
      results.push(parseMassiveDictRow(w, payload, w));
      if (results.length >= limit) break;
    }
  }
  return results;
}

function ensureOfflineIndex(): Map<string, QuickDictEntry> {
  if (offlineIndex) return offlineIndex;
  const map = new Map<string, QuickDictEntry>();

  // 1. Core high-frequency words
  for (const [w, [ipa, pos, vi]] of Object.entries(CORE_QUICK_DICT)) {
    map.set(w.toLowerCase(), {
      word: w,
      phonetic: ipa,
      pos,
      meaningVi: vi,
      source: 'offline',
    });
  }

  // 2. All 125 Irregular Verbs (index V1, V2, and V3 forms!)
  for (const iv of IRREGULAR_VERBS) {
    const ipaTuple = IRREGULAR_VERB_IPA[iv.v1.toLowerCase()];
    const forms: Array<{ raw: string; tag: string; ipa: string }> = [
      { raw: iv.v1, tag: 'v', ipa: ipaTuple?.[0] || iv.ipa || '' },
      { raw: iv.v2, tag: 'v (V2)', ipa: ipaTuple?.[1] || ipaTuple?.[0] || iv.ipa || '' },
      { raw: iv.v3, tag: 'v (V3)', ipa: ipaTuple?.[2] || ipaTuple?.[0] || iv.ipa || '' },
    ];
    for (const f of forms) {
      for (const variant of f.raw.split('/')) {
        const key = variant.trim().toLowerCase();
        if (!key || map.has(key)) continue;
        map.set(key, {
          word: variant.trim(),
          baseWord: iv.v1,
          phonetic: f.ipa,
          pos: f.tag,
          meaningVi: iv.meaningVi,
          source: 'offline',
        });
      }
    }
  }

  // 3. Full OFFLINE_ENGLISH_DECK (richer definitions & examples override plain entries)
  for (const item of OFFLINE_ENGLISH_DECK) {
    const key = (item.word || '').trim().toLowerCase();
    if (!key || !item.meaning_vi) continue;
    map.set(key, {
      word: item.word,
      baseWord: item.word,
      phonetic: item.phonetic || map.get(key)?.phonetic || '',
      pos: item.part_of_speech || map.get(key)?.pos || 'word',
      meaningVi: item.meaning_vi,
      definitionEn: item.definition_en || '',
      exampleEn: item.example_en || '',
      exampleVi: item.example_vi || '',
      source: 'offline',
    });
  }

  offlineIndex = map;
  return map;
}

function ensurePersistedCache(): Map<string, QuickDictEntry> {
  if (persistedCache) return persistedCache;
  const map = new Map<string, QuickDictEntry>();
  try {
    const raw = window.localStorage.getItem(PERSIST_CACHE_KEY);
    if (raw) {
      const obj = JSON.parse(raw) as Record<string, { v: string; i?: string; p?: string; d?: string; b?: string }>;
      if (obj && typeof obj === 'object') {
        for (const [k, rec] of Object.entries(obj)) {
          if (rec && typeof rec.v === 'string' && rec.v.trim()) {
            map.set(k.toLowerCase(), {
              word: k,
              baseWord: rec.b,
              phonetic: rec.i || '',
              pos: rec.p || '',
              meaningVi: rec.v,
              definitionEn: rec.d || '',
              source: 'cache',
            });
          }
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }
  persistedCache = map;
  return map;
}

let persistFlushTimer: number | null = null;
function schedulePersistFlush(): void {
  if (persistFlushTimer !== null) return;
  persistFlushTimer = window.setTimeout(() => {
    persistFlushTimer = null;
    try {
      const map = ensurePersistedCache();
      const entries = Array.from(map.entries()).slice(-MAX_PERSIST_WORDS);
      const compact: Record<string, { v: string; i?: string; p?: string; d?: string; b?: string }> = {};
      for (const [k, e] of entries) {
        compact[k] = {
          v: e.meaningVi,
          ...(e.phonetic ? { i: e.phonetic } : {}),
          ...(e.pos ? { p: e.pos } : {}),
          ...(e.definitionEn ? { d: e.definitionEn } : {}),
          ...(e.baseWord && e.baseWord.toLowerCase() !== k ? { b: e.baseWord } : {}),
        };
      }
      window.localStorage.setItem(PERSIST_CACHE_KEY, JSON.stringify(compact));
    } catch {
      // ignore quota
    }
  }, 400);
}

export function saveQuickWordCacheEntry(word: string, entry: QuickDictEntry): void {
  const key = word.trim().toLowerCase();
  if (!key || !entry.meaningVi.trim()) return;
  const cache = ensurePersistedCache();
  cache.set(key, { ...entry, source: entry.source || 'cache' });
  schedulePersistFlush();
}

export function buildLemmaCandidates(raw: string): string[] {
  const low = raw.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!low) return [];
  const cands = new Set<string>([low]);
  if (low.endsWith("'s") || low.endsWith('’s')) cands.add(low.slice(0, -2));
  if (low.endsWith("n't") || low.endsWith('n’t')) cands.add(low.slice(0, -3));
  if (low.includes("'") || low.includes('’')) {
    const head = low.split(/['’]/)[0];
    if (head && head.length >= 2) cands.add(head);
  }
  if (low.length > 4 && low.endsWith('ies')) cands.add(`${low.slice(0, -3)}y`);
  if (low.length > 4 && low.endsWith('es')) {
    cands.add(low.slice(0, -2));
    cands.add(low.slice(0, -1));
  }
  if (low.length > 3 && low.endsWith('s') && !low.endsWith('ss')) {
    cands.add(low.slice(0, -1));
  }
  if (low.length > 5 && low.endsWith('ied')) cands.add(`${low.slice(0, -3)}y`);
  if (low.length > 4 && low.endsWith('ed')) {
    const stem = low.slice(0, -2);
    cands.add(stem);
    cands.add(`${stem}e`);
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      cands.add(stem.slice(0, -1));
    }
  }
  if (low.length > 5 && low.endsWith('ing')) {
    const stem = low.slice(0, -3);
    cands.add(stem);
    cands.add(`${stem}e`);
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      cands.add(stem.slice(0, -1));
    }
  }
  if (low.length > 5 && low.endsWith('ly')) cands.add(low.slice(0, -2));
  if (low.length > 5 && low.endsWith('er')) {
    cands.add(low.slice(0, -2));
    cands.add(low.slice(0, -1));
  }
  if (low.length > 6 && low.endsWith('est')) {
    cands.add(low.slice(0, -3));
    cands.add(low.slice(0, -2));
  }
  return Array.from(cands);
}

/**
 * Synchronous 0ms O(1) lookup across curated offline dict + persisted cache + 100,257-word offline dictionary.
 */
export function lookupQuickWordSync(rawWord: string): QuickDictEntry | null {
  const clean = rawWord.trim();
  const key = clean.toLowerCase();
  if (!key) return null;

  const pCache = ensurePersistedCache();
  const offMap = ensureOfflineIndex();

  // 1. Curated modern meanings & irregular verbs take top priority
  const exactOff = offMap.get(key);
  if (exactOff) return { ...exactOff, word: clean };

  // 2. Persisted user/prefetch cache
  const exactPersisted = pCache.get(key);
  if (exactPersisted) return { ...exactPersisted, word: clean };

  // 3. Massive 100,257-word offline dictionary (exact hit, 0ms O(1))
  if (massiveDictMap) {
    const exactMassive = massiveDictMap.get(key);
    if (exactMassive) return parseMassiveDictRow(clean, exactMassive, key);
  }

  // 4. Lemma / morphology fallback across all 3 local layers
  const cands = buildLemmaCandidates(clean);
  for (let i = 1; i < cands.length; i++) {
    const c = cands[i];
    const hitO = offMap.get(c);
    if (hitO) return { ...hitO, word: clean, baseWord: hitO.baseWord || c };
    const hitP = pCache.get(c);
    if (hitP) return { ...hitP, word: clean, baseWord: hitP.baseWord || c };
    if (massiveDictMap) {
      const hitM = massiveDictMap.get(c);
      if (hitM) return parseMassiveDictRow(clean, hitM, c);
    }
  }
  return null;
}

/**
 * Extracts unique words in a list of English sentences that are NOT yet resolvable in 0ms.
 */
export function collectUnresolvedScenarioWords(sentences: string[]): string[] {
  const seen = new Set<string>();
  const missing: string[] = [];
  const tokenRe = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  for (const s of sentences) {
    const matches = s.match(tokenRe);
    if (!matches) continue;
    for (const raw of matches) {
      const clean = raw.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      if (clean.length < 2) continue;
      const low = clean.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      if (!lookupQuickWordSync(clean)) {
        missing.push(low);
      }
    }
  }
  return missing;
}
