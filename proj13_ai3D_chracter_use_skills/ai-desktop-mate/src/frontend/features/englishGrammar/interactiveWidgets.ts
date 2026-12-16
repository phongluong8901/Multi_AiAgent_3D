/**
 * Interactive Visual Grammar & Pronunciation Widgets for Duck English Coach Studio:
 * 1. 12-Tense Interactive SVG Timeline (PAST <--- NOW ---> FUTURE)
 * 2. Complete 44-Phoneme Interactive IPA Soundboard (Click to hear minimal pairs & tips)
 * Strictly zero emojis.
 */

export interface TenseNodeSpec {
  id: string;
  group: 'past' | 'present' | 'future';
  shortName: string;
  nameVi: string;
  formula: string;
  exampleEn: string;
  exampleVi: string;
  nuance: string;
  /** SVG range [x1, x2] on a 0..600 timeline where NOW = 300 */
  x1: number;
  x2: number;
  kind: 'point' | 'span' | 'repeat' | 'bridge';
}

export const TWELVE_TENSE_NODES: TenseNodeSpec[] = [
  {
    id: 'past_simple',
    group: 'past',
    shortName: 'Past Simple',
    nameVi: 'Quá khứ đơn',
    formula: 'S + V2/ed',
    exampleEn: 'She deployed the patch yesterday.',
    exampleVi: 'Cô ấy đã triển khai bản vá hôm qua.',
    nuance: 'Chấm dứt hoàn toàn tại một mốc xác định trong quá khứ.',
    x1: 150,
    x2: 150,
    kind: 'point',
  },
  {
    id: 'past_cont',
    group: 'past',
    shortName: 'Past Continuous',
    nameVi: 'Quá khứ tiếp diễn',
    formula: 'S + was/were + V-ing',
    exampleEn: 'They were debugging when the alarm rang.',
    exampleVi: 'Họ đang sửa lỗi thì chuông báo reo.',
    nuance: 'Đang diễn ra kéo dài quanh một thời điểm trong quá khứ.',
    x1: 110,
    x2: 205,
    kind: 'span',
  },
  {
    id: 'past_perf',
    group: 'past',
    shortName: 'Past Perfect',
    nameVi: 'Quá khứ hoàn thành',
    formula: 'S + had + V3',
    exampleEn: 'By 9 p.m., we had finished all tests.',
    exampleVi: 'Trước 9 giờ tối, chúng tôi đã hoàn tất mọi bài kiểm thử.',
    nuance: 'Xảy ra và hoàn tất TRƯỚC một mốc/hành động quá khứ khác.',
    x1: 75,
    x2: 170,
    kind: 'bridge',
  },
  {
    id: 'past_perf_cont',
    group: 'past',
    shortName: 'Past Perf. Cont.',
    nameVi: 'QK hoàn thành TD',
    formula: 'S + had been + V-ing',
    exampleEn: 'He had been coding for four hours before lunch.',
    exampleVi: 'Anh ấy đã lập trình liên tục 4 tiếng trước bữa trưa.',
    nuance: 'Nhấn mạnh tính liên tục kéo dài cho đến một mốc quá khứ.',
    x1: 60,
    x2: 185,
    kind: 'span',
  },
  {
    id: 'pres_simple',
    group: 'present',
    shortName: 'Present Simple',
    nameVi: 'Hiện tại đơn',
    formula: 'S + V(s/es)',
    exampleEn: 'Water boils at 100 degrees Celsius.',
    exampleVi: 'Nước sôi ở 100 độ C.',
    nuance: 'Thói quen lặp đi lặp lại, lịch trình hoặc chân lý bền vững.',
    x1: 170,
    x2: 430,
    kind: 'repeat',
  },
  {
    id: 'pres_cont',
    group: 'present',
    shortName: 'Present Continuous',
    nameVi: 'Hiện tại tiếp diễn',
    formula: 'S + am/is/are + V-ing',
    exampleEn: 'I am practicing English pronunciation right now.',
    exampleVi: 'Tôi đang luyện phát âm tiếng Anh ngay lúc này.',
    nuance: 'Đang diễn ra ngay tại điểm NOW (hoặc tạm thời quanh hiện tại).',
    x1: 260,
    x2: 340,
    kind: 'span',
  },
  {
    id: 'pres_perf',
    group: 'present',
    shortName: 'Present Perfect',
    nameVi: 'Hiện tại hoàn thành',
    formula: 'S + have/has + V3',
    exampleEn: 'We have shipped three major upgrades this month.',
    exampleVi: 'Tháng này chúng tôi đã phát hành ba bản nâng cấp lớn.',
    nuance: 'Cầu nối từ quá khứ kéo tới hiện tại (còn kết quả ở NOW).',
    x1: 165,
    x2: 300,
    kind: 'bridge',
  },
  {
    id: 'pres_perf_cont',
    group: 'present',
    shortName: 'Pres. Perf. Cont.',
    nameVi: 'HT hoàn thành TD',
    formula: 'S + have/has been + V-ing',
    exampleEn: 'She has been studying IELTS since January.',
    exampleVi: 'Cô ấy đã và đang học IELTS liên tục từ tháng Một.',
    nuance: 'Bắt đầu trong quá khứ và vẫn đang tiếp diễn liên tục tại NOW.',
    x1: 145,
    x2: 312,
    kind: 'span',
  },
  {
    id: 'fut_simple',
    group: 'future',
    shortName: 'Future Simple',
    nameVi: 'Tương lai đơn',
    formula: 'S + will + V0',
    exampleEn: 'I will send you the report shortly.',
    exampleVi: 'Tôi sẽ gửi bạn bản báo cáo ngay thôi.',
    nuance: 'Quyết định tức thì, lời hứa hoặc dự đoán tại một điểm tương lai.',
    x1: 445,
    x2: 445,
    kind: 'point',
  },
  {
    id: 'fut_cont',
    group: 'future',
    shortName: 'Future Continuous',
    nameVi: 'Tương lai tiếp diễn',
    formula: 'S + will be + V-ing',
    exampleEn: 'At 10 a.m. tomorrow, we will be presenting our demo.',
    exampleVi: 'Lúc 10 giờ sáng mai, chúng tôi sẽ đang thuyết trình bản demo.',
    nuance: 'Sẽ đang diễn ra tại một thời điểm xác định trong tương lai.',
    x1: 405,
    x2: 500,
    kind: 'span',
  },
  {
    id: 'fut_perf',
    group: 'future',
    shortName: 'Future Perfect',
    nameVi: 'Tương lai hoàn thành',
    formula: 'S + will have + V3',
    exampleEn: 'By next Friday, the team will have completed phase two.',
    exampleVi: 'Trước thứ Sáu tới, nhóm sẽ đã hoàn thành xong giai đoạn hai.',
    nuance: 'Hoàn tất TRƯỚC một mốc cụ thể trong tương lai.',
    x1: 355,
    x2: 485,
    kind: 'bridge',
  },
  {
    id: 'fut_perf_cont',
    group: 'future',
    shortName: 'Fut. Perf. Cont.',
    nameVi: 'TL hoàn thành TD',
    formula: 'S + will have been + V-ing',
    exampleEn: 'By June, I will have been working here for five years.',
    exampleVi: 'Tính đến tháng Sáu, tôi sẽ đã làm việc ở đây liên tục 5 năm.',
    nuance: 'Nhấn mạnh tổng thời lượng kéo dài liên tục tới mốc tương lai.',
    x1: 230,
    x2: 510,
    kind: 'span',
  },
];

export function renderTenseTimelineSvg(active: TenseNodeSpec): string {
  const color =
    active.group === 'past' ? '#f59e0b' : active.group === 'present' ? '#10b981' : '#38bdf8';

  let shapeSvg = '';
  if (active.kind === 'point') {
    shapeSvg = `
      <circle cx="${active.x1}" cy="58" r="14" fill="${color}" fill-opacity="0.22"></circle>
      <circle cx="${active.x1}" cy="58" r="7" fill="${color}"></circle>
    `;
  } else if (active.kind === 'repeat') {
    const pts = [150, 210, 270, 330, 390, 450];
    shapeSvg =
      `<line x1="140" y1="58" x2="460" y2="58" stroke="${color}" stroke-width="3" stroke-dasharray="6 5" opacity="0.7"></line>` +
      pts.map((x) => `<circle cx="${x}" cy="58" r="5" fill="${color}"></circle>`).join('');
  } else if (active.kind === 'bridge') {
    const mid = (active.x1 + active.x2) / 2;
    shapeSvg = `
      <path d="M ${active.x1} 58 Q ${mid} 18 ${active.x2} 58" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round"></path>
      <circle cx="${active.x1}" cy="58" r="5.5" fill="${color}"></circle>
      <circle cx="${active.x2}" cy="58" r="7" fill="${color}" stroke="#ffffff" stroke-width="2"></circle>
    `;
  } else {
    shapeSvg = `
      <rect x="${active.x1}" y="48" width="${Math.max(24, active.x2 - active.x1)}" height="20" rx="10" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="2.4"></rect>
      <circle cx="${active.x1}" cy="58" r="4.5" fill="${color}"></circle>
      <circle cx="${active.x2}" cy="58" r="5.5" fill="${color}"></circle>
    `;
  }

  return `
    <svg class="eng-tl-svg" viewBox="0 0 600 104" role="img" aria-label="Biểu đồ trục thời gian 12 thì tiếng Anh">
      <line x1="24" y1="58" x2="576" y2="58" stroke="currentColor" stroke-opacity="0.25" stroke-width="2.5" stroke-linecap="round"></line>
      <polygon points="578,58 567,52 567,64" fill="currentColor" fill-opacity="0.35"></polygon>
      <line x1="300" y1="22" x2="300" y2="86" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 3"></line>
      <text x="36" y="88" font-size="11" font-weight="700" fill="currentColor" fill-opacity="0.6">QUÁ KHỨ (PAST)</text>
      <text x="300" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="#38bdf8">HIỆN TẠI (NOW)</text>
      <text x="564" y="88" text-anchor="end" font-size="11" font-weight="700" fill="currentColor" fill-opacity="0.6">TƯƠNG LAI (FUTURE)</text>
      ${shapeSvg}
    </svg>
  `;
}

export interface IpaPhonemeSpec {
  sym: string;
  group: 'monophthong' | 'diphthong' | 'consonant_unvoiced' | 'consonant_voiced';
  sampleWord: string;
  speakText: string;
  pairContrast: string;
  tipVi: string;
}

export const IPA_44_PHONEMES: IpaPhonemeSpec[] = [
  // 12 Monophthongs
  { sym: 'iː', group: 'monophthong', sampleWord: 'sheep', speakText: 'sheep, see, heat', pairContrast: 'sheep /ʃiːp/ vs ship /ʃɪp/', tipVi: 'Căng khóe miệng như mỉm cười, kéo dài âm /i/.' },
  { sym: 'ɪ', group: 'monophthong', sampleWord: 'ship', speakText: 'ship, sit, live', pairContrast: 'sit /sɪt/ vs seat /siːt/', tipVi: 'Miệng thả lỏng, đọc ngắn gọn giữa i và ê.' },
  { sym: 'ʊ', group: 'monophthong', sampleWord: 'good', speakText: 'good, book, put', pairContrast: 'full /fʊl/ vs fool /fuːl/', tipVi: 'Môi tròn nhẹ thả lỏng, âm /u/ rất ngắn.' },
  { sym: 'uː', group: 'monophthong', sampleWord: 'food', speakText: 'food, blue, tool', pairContrast: 'pull /pʊl/ vs pool /puːl/', tipVi: 'Chu môi tròn chặt và kéo dài hơi /u/.' },
  { sym: 'e', group: 'monophthong', sampleWord: 'bed', speakText: 'bed, head, test', pairContrast: 'bed /bed/ vs bad /bæd/', tipVi: 'Mở miệng vừa phải, phát âm e ngắn rõ ràng.' },
  { sym: 'ə', group: 'monophthong', sampleWord: 'about', speakText: 'about, teacher, problem', pairContrast: 'Âm Schwa yếu (không nhấn trọng âm)', tipVi: 'Môi lưỡi thả lỏng hoàn toàn, đọc cực nhẹ như "ơ" ngắn.' },
  { sym: 'ɜː', group: 'monophthong', sampleWord: 'bird', speakText: 'bird, work, learn', pairContrast: 'walk /wɔːk/ vs work /wɜːk/', tipVi: 'Âm ơ dài căng, hơi cong đầu lưỡi (Anh-Mỹ có r).' },
  { sym: 'ɔː', group: 'monophthong', sampleWord: 'law', speakText: 'law, thought, door', pairContrast: 'hot /hɒt/ vs hall /hɔːl/', tipVi: 'Tròn môi, hạ hàm và kéo dài âm o sâu.' },
  { sym: 'æ', group: 'monophthong', sampleWord: 'cat', speakText: 'cat, bad, map', pairContrast: 'men /men/ vs man /mæn/', tipVi: 'Mở rộng hàm dưới, âm lai giữa a và e (a bẹt).' },
  { sym: 'ʌ', group: 'monophthong', sampleWord: 'cup', speakText: 'cup, love, run', pairContrast: 'cap /kæp/ vs cup /kʌp/', tipVi: 'Đọc ngắn và dứt khoát như âm "ă" tiếng Việt.' },
  { sym: 'ɑː', group: 'monophthong', sampleWord: 'car', speakText: 'car, father, start', pairContrast: 'cut /kʌt/ vs cart /kɑːt/', tipVi: 'Mở miệng rộng theo chiều dọc, kéo dài âm a sâu trong họng.' },
  { sym: 'ɒ', group: 'monophthong', sampleWord: 'hot', speakText: 'hot, box, stop', pairContrast: 'cot /kɒt/ vs caught /kɔːt/', tipVi: 'Mở miệng tròn nhỏ, đọc ngắn giữa o và a.' },

  // 8 Diphthongs
  { sym: 'ɪə', group: 'diphthong', sampleWord: 'here', speakText: 'here, near, clear', pairContrast: 'Lướt nhanh từ /ɪ/ sang /ə/', tipVi: 'Bắt đầu ở /ɪ/ rồi lướt nhẹ về âm yếu /ə/.' },
  { sym: 'eɪ', group: 'diphthong', sampleWord: 'day', speakText: 'day, make, train', pairContrast: 'wet /wet/ vs wait /weɪt/', tipVi: 'Lướt từ /e/ lên /ɪ/ (không đọc thành âm ê đơn).' },
  { sym: 'ʊə', group: 'diphthong', sampleWord: 'tour', speakText: 'tour, pure, sure', pairContrast: 'Lướt từ /ʊ/ sang /ə/', tipVi: 'Bắt đầu tròn môi /ʊ/ rồi thả lỏng về /ə/.' },
  { sym: 'ɔɪ', group: 'diphthong', sampleWord: 'boy', speakText: 'boy, voice, choice', pairContrast: 'Lướt từ /ɔ/ sang /ɪ/', tipVi: 'Tròn môi /ɔ/ rồi kéo khóe miệng sang /ɪ/.' },
  { sym: 'əʊ', group: 'diphthong', sampleWord: 'go', speakText: 'go, home, focus', pairContrast: 'law /lɔː/ vs low /ləʊ/', tipVi: 'Lướt từ /ə/ sang tròn môi /ʊ/ (Anh-Mỹ là /oʊ/).' },
  { sym: 'eə', group: 'diphthong', sampleWord: 'care', speakText: 'care, share, air', pairContrast: 'here /hɪə/ vs hair /heə/', tipVi: 'Mở miệng /e/ rồi lướt nhẹ về /ə/.' },
  { sym: 'aɪ', group: 'diphthong', sampleWord: 'time', speakText: 'time, light, guide', pairContrast: 'hat /hæt/ vs height /haɪt/', tipVi: 'Mở miệng /a/ rồi lướt nhanh lên /ɪ/.' },
  { sym: 'aʊ', group: 'diphthong', sampleWord: 'now', speakText: 'now, house, cloud', pairContrast: 'know /nəʊ/ vs now /naʊ/', tipVi: 'Mở miệng /a/ rồi khép tròn môi về /ʊ/.' },

  // 24 Consonants (paired Unvoiced / Voiced)
  { sym: 'p', group: 'consonant_unvoiced', sampleWord: 'pen', speakText: 'pen, stop, paper', pairContrast: 'pin /pɪn/ vs bin /bɪn/', tipVi: 'Vô thanh: mím hai môi bật mạnh luồng hơi (không rung cổ họng).' },
  { sym: 'b', group: 'consonant_voiced', sampleWord: 'big', speakText: 'big, job, table', pairContrast: 'back /bæk/ vs pack /pæk/', tipVi: 'Hữu thanh: vị trí môi như /p/ nhưng rung dây thanh quản.' },
  { sym: 't', group: 'consonant_unvoiced', sampleWord: 'tea', speakText: 'tea, time, start', pairContrast: 'time /taɪm/ vs dime /daɪm/', tipVi: 'Vô thanh: đầu lưỡi chạm lợi trên rồi bật hơi mạnh.' },
  { sym: 'd', group: 'consonant_voiced', sampleWord: 'day', speakText: 'day, code, read', pairContrast: 'down /daʊn/ vs town /taʊn/', tipVi: 'Hữu thanh: đầu lưỡi chạm lợi trên và rung cổ họng.' },
  { sym: 'tʃ', group: 'consonant_unvoiced', sampleWord: 'chair', speakText: 'chair, watch, match', pairContrast: 'cheap /tʃiːp/ vs jeep /dʒiːp/', tipVi: 'Vô thanh: chu môi bật mạnh "ch" có hơi gió.' },
  { sym: 'dʒ', group: 'consonant_voiced', sampleWord: 'job', speakText: 'job, bridge, edge', pairContrast: 'gin /dʒɪn/ vs chin /tʃɪn/', tipVi: 'Hữu thanh: chu môi như /tʃ/ nhưng rung cổ họng rõ.' },
  { sym: 'k', group: 'consonant_unvoiced', sampleWord: 'key', speakText: 'key, work, back', pairContrast: 'coat /kəʊt/ vs goat /ɡəʊt/', tipVi: 'Vô thanh: cuống lưỡi nâng chạm vòm mềm rồi bật hơi.' },
  { sym: 'g', group: 'consonant_voiced', sampleWord: 'go', speakText: 'go, big, flag', pairContrast: 'gap /ɡæp/ vs cap /kæp/', tipVi: 'Hữu thanh: khẩu hình giống /k/ nhưng rung cổ họng.' },
  { sym: 'f', group: 'consonant_unvoiced', sampleWord: 'fine', speakText: 'fine, leaf, laugh', pairContrast: 'fan /fæn/ vs van /væn/', tipVi: 'Vô thanh: răng trên chạm nhẹ môi dưới thổi luồng hơi.' },
  { sym: 'v', group: 'consonant_voiced', sampleWord: 'very', speakText: 'very, live, voice', pairContrast: 'vine /vaɪn/ vs fine /faɪn/', tipVi: 'Hữu thanh: răng trên chạm môi dưới, rung dây thanh.' },
  { sym: 'θ', group: 'consonant_unvoiced', sampleWord: 'think', speakText: 'think, three, path', pairContrast: 'think /θɪŋk/ vs sink /sɪŋk/', tipVi: 'Vô thanh: đặt nhẹ đầu lưỡi giữa hai hàm răng rồi thổi hơi (không đọc thành "th" Việt).' },
  { sym: 'ð', group: 'consonant_voiced', sampleWord: 'this', speakText: 'this, that, smooth', pairContrast: 'they /ðeɪ/ vs day /deɪ/', tipVi: 'Hữu thanh: đầu lưỡi đặt giữa hai hàm răng và rung cổ họng.' },
  { sym: 's', group: 'consonant_unvoiced', sampleWord: 'see', speakText: 'see, pass, focus', pairContrast: 'sip /sɪp/ vs zip /zɪp/', tipVi: 'Vô thanh: khép nhẹ răng, đẩy luồng gió xì sắc nét.' },
  { sym: 'z', group: 'consonant_voiced', sampleWord: 'zoo', speakText: 'zoo, busy, phase', pairContrast: 'eyes /aɪz/ vs ice /aɪs/', tipVi: 'Hữu thanh: giống /s/ nhưng rung cổ họng như tiếng ong kêu.' },
  { sym: 'ʃ', group: 'consonant_unvoiced', sampleWord: 'she', speakText: 'she, push, nation', pairContrast: 'she /ʃiː/ vs see /siː/', tipVi: 'Vô thanh: chu môi tròn đẩy hơi gió rộng ("suỵt").' },
  { sym: 'ʒ', group: 'consonant_voiced', sampleWord: 'vision', speakText: 'vision, measure, usual', pairContrast: 'measure /ˈmeʒ.ər/', tipVi: 'Hữu thanh: chu môi như /ʃ/ nhưng rung cổ họng êm.' },
  { sym: 'm', group: 'consonant_voiced', sampleWord: 'man', speakText: 'man, team, time', pairContrast: 'Âm mũi hai môi', tipVi: 'Khép kín hai môi, luồng hơi rung thoát ra qua đường mũi.' },
  { sym: 'n', group: 'consonant_voiced', sampleWord: 'no', speakText: 'no, plan, nine', pairContrast: 'thin /θɪn/ vs thing /θɪŋ/', tipVi: 'Đầu lưỡi chạm lợi trên, luồng hơi rung thoát qua mũi.' },
  { sym: 'ŋ', group: 'consonant_voiced', sampleWord: 'sing', speakText: 'sing, long, think', pairContrast: 'sin /sɪn/ vs sing /sɪŋ/', tipVi: 'Cuống lưỡi chạm vòm mềm, âm mũi "ng" (không đọc thêm /g/ ở cuối "sing").' },
  { sym: 'h', group: 'consonant_unvoiced', sampleWord: 'hat', speakText: 'hat, help, ahead', pairContrast: 'Âm xát thanh hầu vô thanh', tipVi: 'Mở họng thở nhẹ luồng hơi ấm (câm trong hour, honest).' },
  { sym: 'l', group: 'consonant_voiced', sampleWord: 'light', speakText: 'light, clear, feel', pairContrast: 'light /laɪt/ vs right /raɪt/', tipVi: 'Đầu lưỡi chạm lợi trên; cuối từ (dark L: feel) cong gốc lưỡi.' },
  { sym: 'r', group: 'consonant_voiced', sampleWord: 'red', speakText: 'red, grow, carry', pairContrast: 'read /riːd/ vs lead /liːd/', tipVi: 'Tròn nhẹ môi, uốn cong đầu lưỡi vào trong (KHÔNG chạm vòm miệng).' },
  { sym: 'w', group: 'consonant_voiced', sampleWord: 'we', speakText: 'we, work, quick', pairContrast: 'west /west/ vs vest /vest/', tipVi: 'Chu môi tròn chặt như /uː/ rồi bật nhanh sang nguyên âm sau.' },
  { sym: 'j', group: 'consonant_voiced', sampleWord: 'yes', speakText: 'yes, use, beyond', pairContrast: 'yet /jet/ vs jet /dʒet/', tipVi: 'Nâng mặt lưỡi gần ngạc cứng, lướt nhanh như âm "d/i" mềm.' },
];

// =========================================================================
// 3. TENSE CONTRAST SIMULATOR (6 MOST CONFUSED TENSE PAIRS ON DUAL SVG TRACK)
// =========================================================================
export interface TenseContrastPair {
  id: string;
  title: string;
  leftId: string;
  rightId: string;
  leftLabel: string;
  rightLabel: string;
  leftExample: string;
  rightExample: string;
  keyDiffVi: string;
}

export const TENSE_CONTRAST_PAIRS: TenseContrastPair[] = [
  {
    id: 'ps_vs_pp',
    title: 'Past Simple vs Present Perfect',
    leftId: 'past_simple',
    rightId: 'pres_perf',
    leftLabel: 'Past Simple (Đã chốt mốc quá khứ)',
    rightLabel: 'Present Perfect (Còn nối tới NOW)',
    leftExample: 'I visited Japan in 2022. (có mốc thời gian chốt)',
    rightExample: 'I have visited Japan twice. (trải nghiệm tới nay)',
    keyDiffVi: 'Past Simple cắt đứt hoàn toàn với hiện tại (có yesterday, in 2022, ago); Present Perfect kéo kết quả hoặc trải nghiệm tới tận NOW (since, for, yet, already).',
  },
  {
    id: 'ps_vs_pc',
    title: 'Past Simple vs Past Continuous',
    leftId: 'past_cont',
    rightId: 'past_simple',
    leftLabel: 'Past Continuous (Nền đang diễn ra)',
    rightLabel: 'Past Simple (Hành động ngắn cắt ngang)',
    leftExample: 'I was compiling the code when...',
    rightExample: '...the power suddenly went out.',
    keyDiffVi: 'Hành động kéo dài làm nền dùng Past Continuous (was/were + V-ing); hành động ngắn xen vào cắt ngang dùng Past Simple (V2).',
  },
  {
    id: 'ps_vs_pperf',
    title: 'Past Simple vs Past Perfect',
    leftId: 'past_perf',
    rightId: 'past_simple',
    leftLabel: 'Past Perfect (Xảy ra TRƯỚC)',
    rightLabel: 'Past Simple (Xảy ra SAU)',
    leftExample: 'The train had already left...',
    rightExample: '...when we reached the platform.',
    keyDiffVi: 'Khi có 2 hành động quá khứ nối tiếp nhau rõ rệt: việc xảy ra TRƯỚC chia Past Perfect (had + V3), việc xảy ra SAU chia Past Simple (V2).',
  },
  {
    id: 'pp_vs_ppc',
    title: 'Present Perfect vs Pres. Perf. Cont.',
    leftId: 'pres_perf',
    rightId: 'pres_perf_cont',
    leftLabel: 'Present Perfect (Nhấn KẾT QUẢ / số lượng)',
    rightLabel: 'Pres. Perf. Cont. (Nhấn QUÁ TRÌNH / thời lượng)',
    leftExample: 'She has written 4 chapters so far.',
    rightExample: 'She has been writing nonstop for 3 hours.',
    keyDiffVi: 'Hỏi "bao nhiêu / xong chưa" (kết quả) -> Present Perfect; hỏi "bao lâu rồi / vẫn đang tiếp diễn" -> Present Perfect Continuous.',
  },
  {
    id: 'will_vs_going',
    title: 'Will vs Be Going To',
    leftId: 'fut_simple',
    rightId: 'fut_cont',
    leftLabel: 'Will (Quyết định tức thì / Lời hứa)',
    rightLabel: 'Be going to (Kế hoạch sẵn / Bằng chứng rõ)',
    leftExample: 'Oh, the phone is ringing—I will answer it!',
    rightExample: 'Look at the dark clouds—it is going to rain.',
    keyDiffVi: 'Quyết định nảy ra ngay lúc nói hoặc dự đoán chủ quan dùng "will"; kế hoạch đã định sẵn từ trước hoặc có bằng chứng ngay trước mắt dùng "be going to".',
  },
  {
    id: 'fc_vs_fp',
    title: 'Future Continuous vs Future Perfect',
    leftId: 'fut_cont',
    rightId: 'fut_perf',
    leftLabel: 'Future Continuous (ĐANG làm tại mốc TL)',
    rightLabel: 'Future Perfect (ĐÃ XONG TRƯỚC mốc TL)',
    leftExample: 'At 9 p.m. tonight, I will be flying to Seoul.',
    rightExample: 'By 9 p.m. tonight, I will have landed in Seoul.',
    keyDiffVi: '"At + giờ tương lai" (đang dở dang) -> will be V-ing; "By + mốc tương lai" (đã hoàn tất trước mốc đó) -> will have V3.',
  },
];

export function renderTenseContrastSvg(pair: TenseContrastPair): string {
  const a = TWELVE_TENSE_NODES.find((t) => t.id === pair.leftId) || TWELVE_TENSE_NODES[0];
  const b = TWELVE_TENSE_NODES.find((t) => t.id === pair.rightId) || TWELVE_TENSE_NODES[6];

  const drawNode = (node: TenseNodeSpec, y: number, col: string) => {
    if (node.kind === 'point') {
      return `<circle cx="${node.x1}" cy="${y}" r="11" fill="${col}" fill-opacity="0.22"></circle><circle cx="${node.x1}" cy="${y}" r="5.5" fill="${col}"></circle>`;
    }
    if (node.kind === 'bridge') {
      const mid = (node.x1 + node.x2) / 2;
      return `<path d="M ${node.x1} ${y} Q ${mid} ${y - 24} ${node.x2} ${y}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"></path><circle cx="${node.x1}" cy="${y}" r="4.5" fill="${col}"></circle><circle cx="${node.x2}" cy="${y}" r="6" fill="${col}" stroke="#fff" stroke-width="1.6"></circle>`;
    }
    return `<rect x="${node.x1}" y="${y - 8}" width="${Math.max(28, node.x2 - node.x1)}" height="16" rx="8" fill="${col}" fill-opacity="0.26" stroke="${col}" stroke-width="2.2"></rect>`;
  };

  return `
    <svg class="eng-tl-svg" viewBox="0 0 600 128" role="img" aria-label="So sánh 2 thì song song trên trục thời gian">
      <line x1="24" y1="42" x2="576" y2="42" stroke="currentColor" stroke-opacity="0.2" stroke-width="2"></line>
      <line x1="24" y1="90" x2="576" y2="90" stroke="currentColor" stroke-opacity="0.2" stroke-width="2"></line>
      <line x1="300" y1="14" x2="300" y2="112" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 3"></line>
      <text x="300" y="11" text-anchor="middle" font-size="10.5" font-weight="800" fill="#38bdf8">NOW (HIỆN TẠI)</text>
      <text x="26" y="25" font-size="10.5" font-weight="800" fill="#f59e0b">A: ${a.shortName}</text>
      <text x="26" y="75" font-size="10.5" font-weight="800" fill="#10b981">B: ${b.shortName}</text>
      <text x="574" y="122" text-anchor="end" font-size="10" font-weight="700" fill="currentColor" fill-opacity="0.55">PAST &lt;--- NOW ---&gt; FUTURE</text>
      ${drawNode(a, 42, '#f59e0b')}
      ${drawNode(b, 90, '#10b981')}
    </svg>
  `;
}

// =========================================================================
// 4. INTERACTIVE GRAMMAR DECISION FLOW (STEP-BY-STEP YES/NO TREES)
// =========================================================================
export interface DecisionNode {
  id: string;
  question?: string;
  yesNext?: string;
  noNext?: string;
  resultBadge?: string;
  resultDetail?: string;
  resultExample?: string;
}

export interface GrammarDecisionTreeSpec {
  id: string;
  lessonIds: string[];
  title: string;
  rootId: string;
  nodes: Record<string, DecisionNode>;
}

export const GRAMMAR_DECISION_TREES: GrammarDecisionTreeSpec[] = [
  {
    id: 'tree-articles',
    lessonIds: ['gr-articles', 'gr-nouns-quantifiers'],
    title: 'Sơ Đồ Quyết Định Chọn Đúng Mạo Từ (A / An / The / Ø)',
    rootId: 'q1',
    nodes: {
      q1: { id: 'q1', question: 'Người nghe ĐÃ BIẾT rõ vật/người cụ thể nào (hoặc là duy nhất / so sánh nhất)?', yesNext: 'r_the', noNext: 'q2' },
      r_the: { id: 'r_the', resultBadge: 'Dùng THE', resultDetail: 'Danh từ đã xác định cụ thể cho cả người nói và người nghe, duy nhất (the Sun), nhạc cụ (the piano), hoặc so sánh nhất.', resultExample: 'Please close the door. / She is the fastest runner.' },
      q2: { id: 'q2', question: 'Danh từ đó có phải ĐẾM ĐƯỢC SỐ ÍT không?', yesNext: 'q3', noNext: 'r_zero' },
      r_zero: { id: 'r_zero', resultBadge: 'Dùng Ø (Không mạo từ)', resultDetail: 'Danh từ số nhiều nói chung hoặc danh từ không đếm được (water, advice, music, honesty) nói chung KHÔNG dùng mạo từ.', resultExample: 'Music heals the soul. / Engineers love clean code.' },
      q3: { id: 'q3', question: 'ÂM PHÁT ÂM ĐẦU TIÊN (theo IPA) là NGUYÊN ÂM (/a, e, i, o, u/)?', yesNext: 'r_an', noNext: 'r_a' },
      r_an: { id: 'r_an', resultBadge: 'Dùng AN', resultDetail: 'Dựa vào ÂM ĐỌC (không nhìn mặt chữ): an hour (/aʊər/), an MBA (/em.../), an honest person.', resultExample: 'It took an hour to solve an unusual bug.' },
      r_a: { id: 'r_a', resultBadge: 'Dùng A', resultDetail: 'Âm đầu tiên là phụ âm (kể cả chữ u đọc /juː/ như university, uniform, European).', resultExample: 'He graduated from a university in Europe.' },
    },
  },
  {
    id: 'tree-prepositions',
    lessonIds: ['gr-prepositions-conjunctions', 'gr-dependent-prepositions'],
    title: 'Sơ Đồ Quyết Định Chọn Giới Từ Thời Gian & Nơi Chốn (AT / ON / IN)',
    rootId: 'q1',
    nodes: {
      q1: { id: 'q1', question: 'Có phải là MỘT ĐIỂM NHỎ CHÍNH XÁC (giờ đồng hồ 8:00, địa chỉ cụ thể, at night, at noon)?', yesNext: 'r_at', noNext: 'q2' },
      r_at: { id: 'r_at', resultBadge: 'Dùng AT (Điểm nhỏ nhất)', resultDetail: 'Dùng cho giờ cụ thể (at 7:30), dịp lễ không có chữ Day (at Christmas), địa chỉ có số nhà, hoặc điểm tọa độ.', resultExample: 'Meet me at 9 a.m. at the main entrance.' },
      q2: { id: 'q2', question: 'Có phải là NGÀY / THỨ (Monday, May 5th) hoặc BỀ MẶT PHẲNG (bàn, tường, đường phố, màn hình)?', yesNext: 'r_on', noNext: 'r_in' },
      r_on: { id: 'r_on', resultBadge: 'Dùng ON (Ngày & Bề mặt)', resultDetail: 'Dùng cho thứ trong tuần, ngày tháng cụ thể, buổi của ngày cụ thể (on Friday morning), và tiếp xúc bề mặt.', resultExample: 'The meeting is on Monday morning on the third floor.' },
      r_in: { id: 'r_in', resultBadge: 'Dùng IN (Không gian bao bọc / Khoảng dài)', resultDetail: 'Dùng cho tháng, mùa, năm, thế kỷ (in 2026, in summer, in the morning) và không gian 3D / thành phố / quốc gia.', resultExample: 'She moved to Hanoi in September in 2024.' },
    },
  },
  {
    id: 'tree-conditionals',
    lessonIds: ['gr-conditionals', 'gr-wishes-subjunctive', 'gr-unreal-past-as-if'],
    title: 'Sơ Đồ Quyết Định Chọn Đúng Loại Câu Điều Kiện (0 / 1 / 2 / 3 / Mix)',
    rootId: 'q1',
    nodes: {
      q1: { id: 'q1', question: 'Điều kiện đó CÓ THẬT / CÓ KHẢ NĂNG XẢY RA ở hiện tại hoặc tương lai không?', yesNext: 'q2', noNext: 'q3' },
      q2: { id: 'q2', question: 'Đó có phải QUY LUẬT TỰ NHIÊN / SỰ THẬT LUÔN ĐÚNG 100% không?', yesNext: 'r_t0', noNext: 'r_t1' },
      r_t0: { id: 'r_t0', resultBadge: 'Điều kiện Loại 0 (If + S + V(s/es), S + V(s/es))', resultDetail: 'Chân lý khoa học, sự thật hiển nhiên luôn xảy ra.', resultExample: 'If you heat ice to 0°C, it melts.' },
      r_t1: { id: 'r_t1', resultBadge: 'Điều kiện Loại 1 (If + Present Simple, S + will + V0)', resultDetail: 'Tình huống hoàn toàn có thể xảy ra trong tương lai.', resultExample: 'If the tests pass, we will deploy tonight.' },
      q3: { id: 'q3', question: 'Giả thiết TRÁI THỰC TẾ nằm trong QUÁ KHỨ (đã xảy ra rồi)?', yesNext: 'q4', noNext: 'r_t2' },
      r_t2: { id: 'r_t2', resultBadge: 'Điều kiện Loại 2 (If + V2/were, S + would + V0)', resultDetail: 'Giả thiết trái với thực tế ngay lúc này ở HIỆN TẠI.', resultExample: 'If I knew her email, I would send the draft now.' },
      q4: { id: 'q4', question: 'Kết quả của giả thiết quá khứ đó vẫn đang ảnh hưởng tới HIỆN TẠI (có "now / today")?', yesNext: 'r_mix', noNext: 'r_t3' },
      r_mix: { id: 'r_mix', resultBadge: 'Điều kiện Hỗn Hợp 3–2 (If + had V3, S + would + V0 now)', resultDetail: 'Giả thiết quá khứ (Loại 3) kết hợp kết quả hiện tại (Loại 2).', resultExample: 'If I had slept earlier last night, I wouldn\'t feel tired now.' },
      r_t3: { id: 'r_t3', resultBadge: 'Điều kiện Loại 3 (If + had V3, S + would have V3)', resultDetail: 'Cả giả thiết lẫn kết quả đều nằm trọn trong QUÁ KHỨ (tiếc nuối).', resultExample: 'Had she left earlier, she would have caught the flight.' },
    },
  },
  {
    id: 'tree-gerund-inf',
    lessonIds: ['gr-gerund-infinitive', 'gr-used-to-would', 'gr-causative-structures'],
    title: 'Sơ Đồ Quyết Định Chọn V-ing / To-V / V0 Chuẩn Xác',
    rootId: 'q1',
    nodes: {
      q1: { id: 'q1', question: 'Động từ đứng ngay SAU MỘT GIỚI TỪ (in, on, of, from, without, look forward to, be used to)?', yesNext: 'r_ving_prep', noNext: 'q2' },
      r_ving_prep: { id: 'r_ving_prep', resultBadge: 'Bắt buộc dùng V-ing (Gerund)', resultDetail: '100% động từ đứng sau giới từ đều phải chia V-ing (kể cả cụm có "to" là giới từ như look forward to, be used to, object to).', resultExample: 'I look forward to working with you.' },
      q2: { id: 'q2', question: 'Nó đứng sau Modal Verb (can, must, should) hoặc Make / Let / Have sb / Had better / Would rather?', yesNext: 'r_v0', noNext: 'q3' },
      r_v0: { id: 'r_v0', resultBadge: 'Dùng V0 (Nguyên mẫu không TO)', resultDetail: 'Động từ giữ nguyên gốc không chia (lưu ý: riêng "make" ở thể bị động đổi thành "be made TO V").', resultExample: 'Let me check the logs. / You had better back it up.' },
      q3: { id: 'q3', question: 'Động từ trước đó chỉ MỤC ĐÍCH, KẾ HOẠCH tương lai (decide, plan, promise, want, hope, agree, expect) hoặc đứng sau Tính từ?', yesNext: 'r_tov', noNext: 'r_ving_verb' },
      r_tov: { id: 'r_tov', resultBadge: 'Dùng To-V (Infinitive)', resultDetail: 'Các động từ hướng về ý định tương lai và cấu trúc Adj + to V (easy to use, glad to meet).', resultExample: 'They decided to refactor the module to improve speed.' },
      r_ving_verb: { id: 'r_ving_verb', resultBadge: 'Dùng V-ing (avoid, enjoy, suggest, mind, finish, consider, practice)', resultDetail: 'Nhóm động từ chỉ trải nghiệm, tránh né, đề xuất hoặc hoàn tất luôn theo sau bởi V-ing.', resultExample: 'She suggested testing the edge cases before shipping.' },
    },
  },
];

// =========================================================================
// 5. INTERACTIVE SENTENCE BUILDER LAB (16 WORD-TILE ORDERING CHALLENGES)
// =========================================================================
export interface SentenceBuilderItem {
  id: string;
  lessonId: string;
  promptVi: string;
  targetTokens: string[];
  explanationVi: string;
}

export const SENTENCE_BUILDER_CHALLENGES: SentenceBuilderItem[] = [
  {
    id: 'sb-osascomp',
    lessonId: 'gr-adjectives-order',
    promptVi: 'Sắp xếp đúng trật tự tính từ OSASCOMP: "một chiếc bàn gỗ tròn nhỏ tuyệt đẹp"',
    targetTokens: ['She', 'bought', 'a', 'lovely', 'small', 'round', 'wooden', 'table.'],
    explanationVi: 'OSASCOMP: Opinion (lovely) -> Size (small) -> Shape (round) -> Material (wooden) + Noun (table).',
  },
  {
    id: 'sb-phrasal',
    lessonId: 'gr-phrasal-verbs-core',
    promptVi: 'Ghép đúng vị trí đại từ "it" trong cụm động từ tách được "turn off":',
    targetTokens: ['Please', 'turn', 'it', 'off', 'before', 'you', 'leave.'],
    explanationVi: 'Với cụm động từ tách được, đại từ tân ngữ (it) BẮT BUỘC đặt giữa động từ và tiểu từ: "turn it off".',
  },
  {
    id: 'sb-inversion-notonly',
    lessonId: 'gr-inversion-emphasis',
    promptVi: 'Sắp xếp câu đảo ngữ với "Not only" ở đầu câu:',
    targetTokens: ['Not only', 'did', 'she', 'solve', 'the proof,', 'but she also', 'coded it.'],
    explanationVi: '"Not only" đứng đầu câu đảo trợ động từ quá khứ "did" lên trước chủ ngữ "she".',
  },
  {
    id: 'sb-inversion-onlyafter',
    lessonId: 'gr-advanced-inversion-concession',
    promptVi: 'Đảo ngữ vế 2 với "Only after" (nhớ: KHÔNG đảo vế 1!):',
    targetTokens: ['Only after', 'the tests passed', 'did', 'the team', 'deploy', 'the release.'],
    explanationVi: '"Only after + Clause" chỉ đảo trợ động từ "did" ở mệnh đề chính phía sau.',
  },
  {
    id: 'sb-usedto',
    lessonId: 'gr-used-to-would',
    promptVi: 'Ghép câu đúng với "get used to + V-ing":',
    targetTokens: ['He', 'quickly', 'got', 'used to', 'working', 'with', 'global teams.'],
    explanationVi: '"get used to" (dần quen với) bắt buộc đi với V-ing ("working").',
  },
  {
    id: 'sb-causative',
    lessonId: 'gr-causative-structures',
    promptVi: 'Sắp xếp câu thể nhờ bảo bị động ("mang máy tính đi sửa"):',
    targetTokens: ['I', 'had', 'my laptop', 'repaired', 'at the shop', 'yesterday.'],
    explanationVi: 'Thể nhờ bảo bị động: S + have/get + something + V3 (had my laptop repaired).',
  },
  {
    id: 'sb-impersonal-passive',
    lessonId: 'gr-impersonal-passive',
    promptVi: 'Ghép câu bị động khách quan C1 ("được tin là đã xây từ thế kỷ 11"):',
    targetTokens: ['The temple', 'is believed', 'to have been', 'built', 'in the', '11th century.'],
    explanationVi: 'Bị động xảy ra trước thời điểm hiện tại: be believed + to have been + V3.',
  },
  {
    id: 'sb-adv-relative',
    lessonId: 'gr-advanced-relative-clauses',
    promptVi: 'Ghép câu mệnh đề quan hệ nâng cao với "most of whom":',
    targetTokens: ['We interviewed', 'ten candidates,', 'most of whom', 'had', 'strong', 'math skills.'],
    explanationVi: 'Dùng lượng từ + "of whom" sau dấu phẩy để nối mượt mà mà không mắc lỗi Comma Splice.',
  },
  {
    id: 'sb-so-enough',
    lessonId: 'gr-so-such-too-enough',
    promptVi: 'Ghép đúng vị trí của "enough" (Tính trước – Danh sau):',
    targetTokens: ['This laptop', 'is', 'fast', 'enough', 'to run', '3D models', 'smoothly.'],
    explanationVi: '"enough" đứng SAU tính từ ("fast enough") và trước cụm động từ "to V0".',
  },
  {
    id: 'sb-tag-question',
    lessonId: 'gr-questions-tags',
    promptVi: 'Ghép câu hỏi đuôi có từ phủ định ngầm "rarely":',
    targetTokens: ['She', 'rarely', 'misses', 'a morning', 'workout,', 'does she?'],
    explanationVi: '"rarely" mang nghĩa phủ định ở vế đầu nên phần đuôi là khẳng định "does she?".',
  },
  {
    id: 'sb-unreal-past',
    lessonId: 'gr-unreal-past-as-if',
    promptVi: 'Ghép câu "would rather" với 2 chủ ngữ khác nhau:',
    targetTokens: ['I', 'would rather', 'you', 'didn\'t', 'share', 'this draft', 'yet.'],
    explanationVi: 'S1 + would rather + S2 + V2/ed (didn\'t share) cho mong muốn ở hiện tại/tương lai.',
  },
  {
    id: 'sb-ielts-cohesion',
    lessonId: 'gr-ielts-cohesion-linking',
    promptVi: 'Ghép câu nhượng bộ học thuật với "albeit":',
    targetTokens: ['The policy', 'proved', 'effective,', 'albeit', 'at a', 'high fiscal cost.'],
    explanationVi: '"albeit" theo sau bởi cụm giới từ/tính từ rút gọn (không cần mệnh đề S+V).',
  },
  {
    id: 'sb-ielts-task1',
    lessonId: 'gr-ielts-task1-trends',
    promptVi: 'Ghép câu mô tả số liệu chuẩn IELTS Task 1:',
    targetTokens: ['Solar output', 'witnessed', 'a sharp rise', 'of 40%', 'between', '2015 and 2025.'],
    explanationVi: 'Cấu trúc "witnessed a sharp rise OF + [lượng tăng]" chuẩn Task 1.',
  },
  {
    id: 'sb-business-email',
    lessonId: 'gr-business-tech-writing',
    promptVi: 'Ghép câu kết email công sở lịch sự bằng đảo ngữ loại 1:',
    targetTokens: ['Should', 'you have', 'any questions,', 'please', 'feel free', 'to reach out.'],
    explanationVi: 'Đảo ngữ điều kiện loại 1: "Should you have..." trang trọng và tự nhiên trong email quốc tế.',
  },
  {
    id: 'sb-transform',
    lessonId: 'gr-sentence-transformation',
    promptVi: 'Ghép câu tương đương với "It took him two hours to solve it":',
    targetTokens: ['He', 'spent', 'two hours', 'solving', 'the complex', 'proof.'],
    explanationVi: 'It took sb + time + to V0 <=> S + spent + time + V-ing.',
  },
  {
    id: 'sb-spoken-polite',
    lessonId: 'gr-spoken-discourse-pragmatics',
    promptVi: 'Ghép câu nhờ vả siêu lịch sự kiểu bản xứ:',
    targetTokens: ['I', 'was wondering', 'if', 'you could', 'review', 'my draft.'],
    explanationVi: 'Quá khứ tiếp diễn "I was wondering if you could..." tạo sắc thái lịch sự tối đa.',
  },
];
