/**
 * Hybrid 0ms Scene Illustration & Real-Photo Banner Engine for Bilingual Dialogues (100+) & Stories (100+).
 * - Renders a bespoke topic-matched widescreen SVG scene illustration in 0ms (never blank, never slow).
 * - Non-blocking background upgrade to concrete, topic-matched real photos cached on disk via resolveVocabImages.
 * - Supports cycling between real photos and bespoke illustration, custom image upload, and persisted show/hide toggle.
 * Strictly zero emojis.
 */

import {
  cycleVocabImageIndex,
  getCachedVocabImagesSync,
  getSelectedImageIndex,
  removeCustomVocabImage,
  resolveVocabImages,
  saveCustomVocabImageFile,
  type EnglishVocabImage,
} from '../englishVocabImageService';

export type VisualSceneKey =
  | 'coffee'
  | 'airport'
  | 'hotel'
  | 'train'
  | 'medical'
  | 'office'
  | 'tech_code'
  | 'ai_robot'
  | 'space'
  | 'ocean'
  | 'nature_forest'
  | 'city_green'
  | 'food_market'
  | 'finance_bank'
  | 'home_life'
  | 'fitness_sport'
  | 'library_books'
  | 'culture_lantern'
  | 'science_lab'
  | 'university_ielts';

export interface SceneVisualSpec {
  sceneKey: VisualSceneKey;
  sceneLabelVi: string;
  photoQuery: string;
  palette: [string, string, string, string];
  illustrationDataUrl: string;
}

const SCENE_BANNER_ENABLED_KEY = 'mate_eng_scene_banner_v1';

export function isSceneBannerEnabled(): boolean {
  try {
    const v = window.localStorage.getItem(SCENE_BANNER_ENABLED_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

export function setSceneBannerEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SCENE_BANNER_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

function escXml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface SceneRule {
  key: VisualSceneKey;
  labelVi: string;
  re: RegExp;
  defaultQuery: string;
  palette: [string, string, string, string];
}

const SCENE_RULES: SceneRule[] = [
  {
    key: 'coffee',
    labelVi: 'Quán Cà Phê & Trà',
    re: /\b(coffee|cafe|espresso|tea|barista|fika|phin|matcha|bakery)\b/i,
    defaultQuery: 'cozy coffee shop espresso cup',
    palette: ['#291810', '#5c3317', '#f59e0b', '#fde68a'],
  },
  {
    key: 'airport',
    labelVi: 'Sân Bay & Chuyến Bay',
    re: /\b(airport|flight|airline|luggage|boarding|immigration|aircraft|plane|jetliner|baggage)\b/i,
    defaultQuery: 'airplane window clouds airport',
    palette: ['#0c2340', '#1d4ed8', '#38bdf8', '#bae6fd'],
  },
  {
    key: 'hotel',
    labelVi: 'Khách Sạn & Lưu Trú',
    re: /\b(hotel|hostel|check-in|resort|lobby|stay|reception)\b/i,
    defaultQuery: 'modern boutique hotel lobby',
    palette: ['#1e1b4b', '#4338ca', '#a78bfa', '#ddd6fe'],
  },
  {
    key: 'train',
    labelVi: 'Tàu Hỏa & Hành Trình',
    re: /\b(train|rail|subway|station|platform|cable car|commute|transit|car|rental|cycling|bicycle|cyclist)\b/i,
    defaultQuery: 'scenic passenger train railway',
    palette: ['#0f293a', '#0369a1', '#22d3ee', '#a5f3fc'],
  },
  {
    key: 'medical',
    labelVi: 'Y Tế & Sức Khỏe',
    re: /\b(doctor|pharmacy|dentist|vaccine|hospital|clinic|healthcare|medical|sleep|immune|burnout|health)\b/i,
    defaultQuery: 'medical stethoscope wellness care',
    palette: ['#062c2b', '#0f766e', '#2dd4bf', '#99f6e4'],
  },
  {
    key: 'ai_robot',
    labelVi: 'AI & Robot Thông Minh',
    re: /\b(ai|robot|neural|gpu|model|quantum|hallucination|assistant|machine learning|data|recommendation|voice)\b/i,
    defaultQuery: 'artificial intelligence robotics circuit',
    palette: ['#0b1120', '#1e3a8a', '#38bdf8', '#818cf8'],
  },
  {
    key: 'tech_code',
    labelVi: 'Kỹ Thuật & Phần Mềm',
    re: /\b(code|bug|debug|database|sql|nosql|api|server|production|cache|passkey|ci\/cd|frontend|regex|software|developer|open source|gps|compression|cybersecurity|duck)\b/i,
    defaultQuery: 'software developer coding workspace',
    palette: ['#0f172a', '#1e293b', '#0ea5e9', '#34d399'],
  },
  {
    key: 'space',
    labelVi: 'Vũ Trụ & Thiên Văn',
    re: /\b(space|voyager|solar|telescope|james webb|dark matter|northern lights|aurora|satellite|planet|cosmos|star)\b/i,
    defaultQuery: 'deep space nebula galaxy stars',
    palette: ['#090d1f', '#312e81', '#818cf8', '#f472b6'],
  },
  {
    key: 'ocean',
    labelVi: 'Biển & Đại Dương',
    re: /\b(ocean|sea|coral|scuba|diving|octopus|coast|beach|island|water|desalination|mekong|river)\b/i,
    defaultQuery: 'turquoise ocean waves coral reef',
    palette: ['#082f49', '#0284c7', '#38bdf8', '#67e8f9'],
  },
  {
    key: 'nature_forest',
    labelVi: 'Thiên Nhiên & Sinh Thái',
    re: /\b(tree|forest|sunflower|herb|balcony|garden|tulip|bird|flamingo|honey|wildlife|biodiversity|farm|vertical farming|ha giang|mountain|hiking)\b/i,
    defaultQuery: 'lush green forest sunlight nature',
    palette: ['#052e16', '#15803d', '#4ade80', '#bbf7d0'],
  },
  {
    key: 'culture_lantern',
    labelVi: 'Văn Hóa & Di Sản',
    re: /\b(kyoto|hoi an|lantern|petra|temple|museum|pottery|crafts|culture|uji|bangkok|taipei|san francisco|iceland|travel|trip|packing)\b/i,
    defaultQuery: 'historic lanterns traditional street',
    palette: ['#3b0d11', '#991b1b', '#f59e0b', '#fde68a'],
  },
  {
    key: 'food_market',
    labelVi: 'Ẩm Thực & Chợ Địa Phương',
    re: /\b(cook|recipe|pho|food|restaurant|market|bill|allerg|dish|dinner|meal|shopping|flea market|grocery)\b/i,
    defaultQuery: 'fresh culinary food street market',
    palette: ['#3b1706', '#c2410c', '#fb923c', '#fed7aa'],
  },
  {
    key: 'finance_bank',
    labelVi: 'Tài Chính & Kinh Doanh',
    re: /\b(bank|account|currency|salary|pricing|cashless|economy|circular|contract|vendor|investor|pitch|budget|kpi|launch|client)\b/i,
    defaultQuery: 'modern financial district business chart',
    palette: ['#172554', '#1d4ed8', '#fbbf24', '#93c5fd'],
  },
  {
    key: 'office',
    labelVi: 'Công Sở & Hợp Tác',
    re: /\b(interview|meeting|stand-up|standup|email|remote|deadline|team|feedback|onboarding|manager|colleague|leave|vacation|workshop|documentation|presentation|portfolio|work|career|complaint)\b/i,
    defaultQuery: 'modern team office collaboration meeting',
    palette: ['#1e293b', '#334155', '#38bdf8', '#fbbf24'],
  },
  {
    key: 'fitness_sport',
    labelVi: 'Thể Thao & Vận Động',
    re: /\b(gym|walk|5k|race|run|running|fitness|exercise|sport)\b/i,
    defaultQuery: 'morning park running trail sunlight',
    palette: ['#064e3b', '#059669', '#34d399', '#a7f3d0'],
  },
  {
    key: 'library_books',
    labelVi: 'Sách & Tri Thức',
    re: /\b(book|bookstore|library|journal|letter|read|reading|memory|spaced repetition|language|bilingual|chess|guitar|learning|reskilling)\b/i,
    defaultQuery: 'warm classic library wooden bookshelves',
    palette: ['#2e1065', '#6d28d9', '#c084fc', '#fde68a'],
  },
  {
    key: 'city_green',
    labelVi: 'Đô Thị & Năng Lượng Xanh',
    re: /\b(city|urban|green|microgrid|solar|renewable|architecture|megacit|housing|apartment|plumber|room)\b/i,
    defaultQuery: 'modern green sustainable city skyline',
    palette: ['#0f2922', '#0d9488', '#34d399', '#99f6e4'],
  },
  {
    key: 'science_lab',
    labelVi: 'Khoa Học & Khám Phá',
    re: /\b(physics|lightning|resonance|fibonacci|experiment|lab|research|psychology|boredom|brain|cognitive|citizen science)\b/i,
    defaultQuery: 'science laboratory physics experiment',
    palette: ['#1e1b4b', '#3730a3', '#38bdf8', '#c084fc'],
  },
  {
    key: 'university_ielts',
    labelVi: 'Học Thuật & IELTS',
    re: /\b(ielts|university|seminar|professor|thesis|academic|debate|disagreement|public|society)\b/i,
    defaultQuery: 'university lecture hall architecture',
    palette: ['#172554', '#2563eb', '#60a5fa', '#e0f2fe'],
  },
];

function extractSpecificPhotoQuery(titleEn: string, rule: SceneRule): string {
  const t = (titleEn || '').toLowerCase();
  const specificMap: Array<[RegExp, string]> = [
    [/kyoto/i, 'Kyoto traditional street temple'],
    [/hoi an/i, 'Hoi An lanterns night'],
    [/mekong/i, 'Mekong floating market boats'],
    [/ha giang/i, 'Ha Giang mountain pass Vietnam'],
    [/petra/i, 'Petra Jordan canyon'],
    [/iceland|northern lights/i, 'aurora borealis Iceland'],
    [/bangkok/i, 'Bangkok street food night'],
    [/taipei/i, 'Taipei night market'],
    [/san francisco|cable car/i, 'San Francisco cable car'],
    [/tulip|dutch/i, 'Netherlands tulip fields bicycle'],
    [/sunflower|fibonacci/i, 'sunflower spiral seeds'],
    [/octopus/i, 'octopus underwater ocean'],
    [/flamingo/i, 'pink flamingo standing water'],
    [/coral reef/i, 'coral reef tropical fish'],
    [/honey/i, 'golden honey jar honeycomb'],
    [/james webb/i, 'James Webb space telescope nebula'],
    [/voyager|golden record/i, 'Voyager spacecraft space'],
    [/lightning/i, 'lightning bolt storm sky'],
    [/pho/i, 'Vietnamese pho noodle soup'],
    [/coffee|espresso|phin/i, 'specialty coffee latte art cafe'],
    [/tea|matcha|uji/i, 'Japanese matcha green tea ceremony'],
    [/bookstore|library/i, 'cozy wooden bookstore shelves'],
    [/balcony|herb/i, 'potted herbs balcony sunlight'],
    [/train|coast/i, 'coastal railway train ocean'],
    [/airplane|aircraft|airport/i, 'commercial airplane window sky'],
    [/microgrid|solar/i, 'solar panels clean energy'],
    [/vertical farming/i, 'indoor vertical farming hydroponics'],
    [/chess/i, 'wooden chess board game'],
    [/guitar/i, 'acoustic guitar warm light'],
    [/pottery/i, 'traditional ceramic pottery wheel'],
    [/rubber duck/i, 'yellow rubber duck laptop desk'],
  ];
  for (const [re, q] of specificMap) {
    if (re.test(t)) return q;
  }
  return rule.defaultQuery;
}

function buildSceneArtworkSvg(key: VisualSceneKey, c3: string, c4: string): string {
  switch (key) {
    case 'coffee':
      return `
        <ellipse cx="595" cy="176" rx="76" ry="14" fill="rgba(0,0,0,0.28)"/>
        <path d="M540 96 h104 v46 a36 36 0 0 1 -36 36 h-32 a36 36 0 0 1 -36 -36 z" fill="${c4}" fill-opacity="0.92"/>
        <path d="M644 108 h18 a18 18 0 0 1 0 36 h-18" fill="none" stroke="${c4}" stroke-width="8" stroke-linecap="round"/>
        <path d="M568 78 q8 -14 0 -26 M594 74 q8 -16 0 -30 M620 78 q8 -14 0 -26" fill="none" stroke="${c3}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>`;
    case 'airport':
      return `
        <circle cx="635" cy="64" r="28" fill="${c4}" fill-opacity="0.25"/>
        <path d="M475 152 q42 -28 96 -16 q34 -24 88 -12 q32 -16 74 4 v34 h-258 z" fill="#ffffff" fill-opacity="0.14"/>
        <path d="M525 112 l145 -38 l12 10 l-58 28 l26 32 l-16 6 l-32 -24 l-48 16 l-10 18 l-14 2 l2 -22 l-22 -14 l12 -6 l22 4 z" fill="${c4}" fill-opacity="0.92"/>`;
    case 'hotel':
      return `
        <rect x="526" y="54" width="144" height="136" rx="8" fill="${c4}" fill-opacity="0.18" stroke="${c4}" stroke-width="2.5"/>
        <g fill="${c3}" fill-opacity="0.82">
          <rect x="546" y="72" width="18" height="18" rx="3"/><rect x="576" y="72" width="18" height="18" rx="3"/><rect x="606" y="72" width="18" height="18" rx="3"/><rect x="636" y="72" width="18" height="18" rx="3"/>
          <rect x="546" y="102" width="18" height="18" rx="3"/><rect x="576" y="102" width="18" height="18" rx="3"/><rect x="606" y="102" width="18" height="18" rx="3"/><rect x="636" y="102" width="18" height="18" rx="3"/>
        </g>
        <rect x="580" y="142" width="36" height="48" rx="4" fill="${c4}" fill-opacity="0.88"/>`;
    case 'train':
      return `
        <line x1="460" y1="168" x2="730" y2="168" stroke="${c4}" stroke-width="3" opacity="0.5"/>
        <rect x="500" y="88" width="196" height="68" rx="16" fill="${c4}" fill-opacity="0.22" stroke="${c4}" stroke-width="2.8"/>
        <rect x="520" y="102" width="38" height="24" rx="5" fill="${c3}" fill-opacity="0.88"/>
        <rect x="568" y="102" width="38" height="24" rx="5" fill="${c3}" fill-opacity="0.88"/>
        <rect x="616" y="102" width="56" height="24" rx="6" fill="${c4}" fill-opacity="0.9"/>
        <circle cx="536" cy="164" r="11" fill="${c3}"/><circle cx="654" cy="164" r="11" fill="${c3}"/>`;
    case 'medical':
      return `
        <circle cx="598" cy="112" r="56" fill="${c4}" fill-opacity="0.16" stroke="${c3}" stroke-width="2.5"/>
        <rect x="586" y="78" width="24" height="68" rx="6" fill="${c4}"/>
        <rect x="564" y="100" width="68" height="24" rx="6" fill="${c4}"/>
        <polyline points="468 128 504 128 516 100 530 148 542 128 558 128" fill="none" stroke="${c3}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'ai_robot':
      return `
        <g stroke="${c3}" stroke-width="2" opacity="0.55">
          <line x1="518" y1="74" x2="594" y2="112"/><line x1="518" y1="150" x2="594" y2="112"/>
          <line x1="594" y1="112" x2="672" y2="74"/><line x1="594" y1="112" x2="672" y2="150"/>
          <line x1="518" y1="74" x2="672" y2="74"/><line x1="518" y1="150" x2="672" y2="150"/>
        </g>
        <circle cx="518" cy="74" r="10" fill="${c4}"/><circle cx="518" cy="150" r="10" fill="${c3}"/>
        <circle cx="672" cy="74" r="10" fill="${c3}"/><circle cx="672" cy="150" r="10" fill="${c4}"/>
        <circle cx="594" cy="112" r="24" fill="${c3}" fill-opacity="0.25" stroke="${c4}" stroke-width="3"/>
        <circle cx="594" cy="112" r="10" fill="#ffffff"/>`;
    case 'tech_code':
      return `
        <rect x="506" y="56" width="184" height="114" rx="10" fill="rgba(15,23,42,0.55)" stroke="${c3}" stroke-width="2.5"/>
        <circle cx="524" cy="72" r="4" fill="#f87171"/><circle cx="538" cy="72" r="4" fill="#fbbf24"/><circle cx="552" cy="72" r="4" fill="#34d399"/>
        <polyline points="546 106 530 120 546 134" fill="none" stroke="${c3}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="648 106 664 120 648 134" fill="none" stroke="${c3}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="606" y1="98" x2="588" y2="142" stroke="${c4}" stroke-width="4" stroke-linecap="round"/>`;
    case 'space':
      return `
        <circle cx="598" cy="112" r="44" fill="${c3}" fill-opacity="0.82"/>
        <ellipse cx="598" cy="114" rx="84" ry="20" fill="none" stroke="${c4}" stroke-width="4" transform="rotate(-16 598 114)"/>
        <circle cx="508" cy="64" r="3" fill="#ffffff"/><circle cx="688" cy="58" r="4" fill="${c4}"/>
        <circle cx="674" cy="166" r="3" fill="#ffffff"/><circle cx="526" cy="162" r="2.5" fill="${c4}"/>`;
    case 'ocean':
      return `
        <circle cx="642" cy="68" r="24" fill="${c4}" fill-opacity="0.85"/>
        <path d="M460 132 q38 -20 76 0 t76 0 t76 0 t76 0 v88 h-304 z" fill="${c3}" fill-opacity="0.32"/>
        <path d="M460 156 q38 -18 76 0 t76 0 t76 0 t76 0 v64 h-304 z" fill="${c4}" fill-opacity="0.45"/>`;
    case 'nature_forest':
      return `
        <circle cx="654" cy="62" r="22" fill="${c4}" fill-opacity="0.75"/>
        <polygon points="544 176 576 88 608 176" fill="${c3}" fill-opacity="0.75"/>
        <polygon points="596 176 634 66 672 176" fill="${c4}" fill-opacity="0.85"/>
        <polygon points="494 176 522 108 550 176" fill="${c4}" fill-opacity="0.5"/>`;
    case 'culture_lantern':
      return `
        <line x1="480" y1="48" x2="716" y2="62" stroke="${c4}" stroke-width="2" opacity="0.6"/>
        <ellipse cx="546" cy="108" rx="26" ry="34" fill="${c3}" fill-opacity="0.9"/>
        <ellipse cx="614" cy="118" rx="30" ry="38" fill="${c4}" fill-opacity="0.92"/>
        <ellipse cx="678" cy="104" rx="22" ry="28" fill="${c3}" fill-opacity="0.8"/>
        <line x1="546" y1="52" x2="546" y2="74" stroke="${c4}" stroke-width="2.5"/>
        <line x1="614" y1="56" x2="614" y2="80" stroke="${c4}" stroke-width="2.5"/>`;
    case 'food_market':
      return `
        <path d="M518 118 h156 a72 56 0 0 1 -156 0 z" fill="${c4}" fill-opacity="0.92"/>
        <rect x="562" y="170" width="68" height="10" rx="5" fill="${c3}"/>
        <line x1="576" y1="64" x2="646" y2="112" stroke="${c3}" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="596" y1="58" x2="658" y2="108" stroke="${c4}" stroke-width="4.5" stroke-linecap="round"/>`;
    case 'finance_bank':
      return `
        <rect x="520" y="136" width="24" height="44" rx="4" fill="${c3}" fill-opacity="0.6"/>
        <rect x="560" y="112" width="24" height="68" rx="4" fill="${c4}" fill-opacity="0.75"/>
        <rect x="600" y="88" width="24" height="92" rx="4" fill="${c3}" fill-opacity="0.9"/>
        <rect x="640" y="64" width="24" height="116" rx="4" fill="${c4}"/>
        <polyline points="528 120 572 94 612 72 656 46" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'library_books':
      return `
        <path d="M518 76 c26 -14 58 -14 78 4 v96 c-20 -14 -52 -14 -78 0 z" fill="${c4}" fill-opacity="0.28" stroke="${c4}" stroke-width="2.8"/>
        <path d="M674 76 c-26 -14 -58 -14 -78 4 v96 c20 -14 52 -14 78 0 z" fill="${c3}" fill-opacity="0.34" stroke="${c4}" stroke-width="2.8"/>
        <line x1="596" y1="80" x2="596" y2="176" stroke="#ffffff" stroke-width="2.5"/>`;
    case 'city_green':
      return `
        <rect x="508" y="88" width="38" height="96" rx="4" fill="${c4}" fill-opacity="0.25"/>
        <rect x="556" y="56" width="46" height="128" rx="4" fill="${c4}" fill-opacity="0.35"/>
        <rect x="612" y="76" width="42" height="108" rx="4" fill="${c3}" fill-opacity="0.38"/>
        <circle cx="672" cy="144" r="24" fill="${c3}" fill-opacity="0.88"/>
        <circle cx="500" cy="154" r="18" fill="${c3}" fill-opacity="0.8"/>`;
    case 'science_lab':
      return `
        <circle cx="596" cy="112" r="10" fill="${c4}"/>
        <ellipse cx="596" cy="112" rx="64" ry="22" fill="none" stroke="${c3}" stroke-width="3" transform="rotate(30 596 112)"/>
        <ellipse cx="596" cy="112" rx="64" ry="22" fill="none" stroke="${c4}" stroke-width="3" transform="rotate(-30 596 112)"/>
        <ellipse cx="596" cy="112" rx="64" ry="22" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.55" transform="rotate(90 596 112)"/>`;
    case 'fitness_sport':
      return `
        <circle cx="598" cy="112" r="52" fill="none" stroke="${c3}" stroke-width="5" stroke-dasharray="14 8"/>
        <polyline points="564 128 590 92 612 114 644 76" fill="none" stroke="${c4}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'university_ielts':
      return `
        <polygon points="596 64 676 98 596 132 516 98" fill="${c4}" fill-opacity="0.88"/>
        <path d="M542 114 v34 c0 16 108 16 108 0 v-34" fill="${c3}" fill-opacity="0.4" stroke="${c4}" stroke-width="3"/>
        <line x1="676" y1="98" x2="676" y2="148" stroke="${c3}" stroke-width="3.5" stroke-linecap="round"/>`;
    default: // office & home_life
      return `
        <rect x="506" y="70" width="96" height="62" rx="14" fill="${c3}" fill-opacity="0.28" stroke="${c3}" stroke-width="2.5"/>
        <rect x="588" y="106" width="104" height="62" rx="14" fill="${c4}" fill-opacity="0.24" stroke="${c4}" stroke-width="2.5"/>
        <line x1="526" y1="94" x2="582" y2="94" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="526" y1="110" x2="564" y2="110" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>
        <line x1="608" y1="130" x2="672" y2="130" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="608" y1="146" x2="652" y2="146" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>`;
  }
}

export function buildSceneBannerSvgDataUrl(opts: {
  sceneKey: VisualSceneKey;
  sceneLabelVi: string;
  titleEn: string;
  level: string;
  palette: [string, string, string, string];
}): string {
  const [c1, c2, c3, c4] = opts.palette;
  const art = buildSceneArtworkSvg(opts.sceneKey, c3, c4);
  const titleSafe = escXml((opts.titleEn || '').slice(0, 42));
  const tagSafe = escXml(`${opts.level} • ${opts.sceneLabelVi}`.toUpperCase());

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 220">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.78" cy="0.5" r="0.46">
        <stop offset="0%" stop-color="${c3}" stop-opacity="0.36"/>
        <stop offset="100%" stop-color="${c3}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="760" height="220" fill="url(#g)"/>
    <rect width="760" height="220" fill="url(#glow)"/>
    <circle cx="88" cy="204" r="110" fill="#ffffff" fill-opacity="0.04"/>
    <circle cx="380" cy="18" r="74" fill="${c4}" fill-opacity="0.05"/>
    ${art}
    <rect x="28" y="34" width="${Math.min(260, Math.max(120, tagSafe.length * 8 + 26))}" height="26" rx="13" fill="rgba(255,255,255,0.14)"/>
    <text x="42" y="51" fill="${c4}" font-family="Segoe UI, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1">${tagSafe}</text>
    <text x="28" y="106" fill="#ffffff" font-family="Segoe UI, sans-serif" font-size="22" font-weight="800">${titleSafe}</text>
    <text x="28" y="138" fill="rgba(255,255,255,0.78)" font-family="Segoe UI, sans-serif" font-size="12.5" font-weight="600">Minh họa ngữ cảnh trực quan • Bấm "Đổi ảnh" để xem ảnh thực tế</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function classifyVisualScene(
  titleEn: string,
  category: string,
  level: string,
  extraText = ''
): SceneVisualSpec {
  const hay = `${titleEn} ${extraText}`.toLowerCase();
  let matched = SCENE_RULES.find((r) => r.re.test(hay));
  if (!matched) {
    const catFallback: Record<string, VisualSceneKey> = {
      daily: 'home_life',
      life: 'home_life',
      travel: 'culture_lantern',
      work: 'office',
      business: 'finance_bank',
      tech: 'tech_code',
      science: 'science_lab',
      ielts: 'university_ielts',
    };
    const fbKey = catFallback[(category || '').toLowerCase()] || 'office';
    matched = SCENE_RULES.find((r) => r.key === fbKey) || {
      key: 'home_life',
      labelVi: 'Ngữ Cảnh Đời Sống',
      re: /.*/,
      defaultQuery: 'warm cozy lifestyle morning light',
      palette: ['#1e293b', '#334155', '#38bdf8', '#fde68a'],
    };
  }
  const photoQuery = extractSpecificPhotoQuery(titleEn, matched);
  const illustrationDataUrl = buildSceneBannerSvgDataUrl({
    sceneKey: matched.key,
    sceneLabelVi: matched.labelVi,
    titleEn,
    level,
    palette: matched.palette,
  });

  return {
    sceneKey: matched.key,
    sceneLabelVi: matched.labelVi,
    photoQuery,
    palette: matched.palette,
    illustrationDataUrl,
  };
}

/**
 * Synchronous 0ms media list (always returns bespoke vector scene + any cached real photos or custom upload).
 */
export function getSceneMediaSync(
  itemKey: string,
  spec: SceneVisualSpec
): EnglishVocabImage[] {
  const vectorCard: EnglishVocabImage = {
    url: spec.illustrationDataUrl,
    thumb_url: spec.illustrationDataUrl,
    source: `Minh họa: ${spec.sceneLabelVi}`,
    caption: spec.sceneLabelVi,
    attribution: 'Minh họa ngữ cảnh 0ms',
    isOfflineSvg: true,
  };

  const cachedCustom = getCachedVocabImagesSync(`scene:${itemKey}`) || [];
  const customOnly = cachedCustom.filter((x) => x.isCustom);
  const cachedRemote = (getCachedVocabImagesSync(spec.photoQuery) || []).filter((x) => !x.isOfflineSvg);

  return [...customOnly, ...cachedRemote, vectorCard];
}

/**
 * Non-blocking real photo upgrade using concrete visual keywords (cached on disk by Rust).
 */
export async function resolveSceneMediaAsync(
  itemKey: string,
  spec: SceneVisualSpec,
  category: string
): Promise<EnglishVocabImage[]> {
  const vectorCard: EnglishVocabImage = {
    url: spec.illustrationDataUrl,
    thumb_url: spec.illustrationDataUrl,
    source: `Minh họa: ${spec.sceneLabelVi}`,
    caption: spec.sceneLabelVi,
    attribution: 'Minh họa ngữ cảnh 0ms',
    isOfflineSvg: true,
  };

  const cachedCustom = (getCachedVocabImagesSync(`scene:${itemKey}`) || []).filter((x) => x.isCustom);
  try {
    const resolved = await resolveVocabImages({
      word: spec.photoQuery,
      topic: category || 'general',
      part_of_speech: 'noun',
      definition_en: spec.photoQuery,
    });
    const realPhotos = (resolved || []).filter((x) => !x.isOfflineSvg).slice(0, 3);
    return [...cachedCustom, ...realPhotos, vectorCard];
  } catch {
    return [...cachedCustom, vectorCard];
  }
}

export function getActiveSceneMediaIndex(itemKey: string, total: number): number {
  return getSelectedImageIndex(`scene:${itemKey}`, total);
}

export function cycleActiveSceneMedia(itemKey: string, total: number): number {
  return cycleVocabImageIndex(`scene:${itemKey}`, total);
}

export async function uploadCustomScenePhoto(itemKey: string, file: File): Promise<string> {
  return saveCustomVocabImageFile(`scene:${itemKey}`, file);
}

export function clearCustomScenePhoto(itemKey: string): void {
  removeCustomVocabImage(`scene:${itemKey}`);
}

export function renderSidebarSceneDotHtml(titleEn: string, category: string, level: string): string {
  const spec = classifyVisualScene(titleEn, category, level);
  const [c1, c2, c3] = spec.palette;
  return `<span class="eng-scene-mini-swatch" style="background: linear-gradient(135deg, ${c1}, ${c2}); border-color: ${c3};" title="${escXml(spec.sceneLabelVi)}" aria-hidden="true"></span>`;
}

export interface SceneBannerRenderOpts {
  prefix: 'dlg' | 'story';
  itemKey: string;
  titleEn: string;
  titleVi: string;
  category: string;
  level: string;
  extraText?: string;
}

const resolvedSceneCache = new Map<string, EnglishVocabImage[]>();

export function buildSceneBannerHtml(opts: SceneBannerRenderOpts): string {
  if (!isSceneBannerEnabled()) return '';
  const spec = classifyVisualScene(opts.titleEn, opts.category, opts.level, opts.extraText || '');
  const list = resolvedSceneCache.get(opts.itemKey) || getSceneMediaSync(opts.itemKey, spec);
  const idx = getActiveSceneMediaIndex(opts.itemKey, list.length);
  const active = list[idx] || list[0];
  const isCustom = Boolean(active?.isCustom);
  const imgSrc = active?.url || spec.illustrationDataUrl;
  const sourceLbl = active?.source || `Minh họa: ${spec.sceneLabelVi}`;
  const isVector = Boolean(active?.isOfflineSvg);

  return `
    <div class="eng-scene-banner ${isVector ? 'is-vector' : 'is-photo'}" data-scene-banner="${escXml(opts.itemKey)}">
      <img
        id="eng-${opts.prefix}-scene-img"
        class="eng-scene-banner-img"
        src="${escXml(imgSrc)}"
        alt="${escXml(opts.titleEn)}"
        data-fallback-svg="${escXml(spec.illustrationDataUrl)}"
      />
      <div class="eng-scene-banner-scrim"></div>
      <div class="eng-scene-banner-badges">
        <span class="eng-scene-tag-pill">${escXml(spec.sceneLabelVi)}</span>
        <span id="eng-${opts.prefix}-scene-src" class="eng-scene-src-pill">${escXml(sourceLbl)}</span>
      </div>
      <div class="eng-scene-banner-controls">
        <button id="btn-eng-${opts.prefix}-scene-next" type="button" class="eng-scene-ctrl-btn" title="Đổi giữa ảnh thực tế và minh họa ngữ cảnh">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
          <span id="eng-${opts.prefix}-scene-cnt">${idx + 1}/${list.length}</span>
        </button>
        <button id="btn-eng-${opts.prefix}-scene-upload" type="button" class="eng-scene-ctrl-btn" title="Tải ảnh minh họa riêng từ máy tính">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
        </button>
        <button id="btn-eng-${opts.prefix}-scene-clear" type="button" class="eng-scene-ctrl-btn is-danger" style="display: ${isCustom ? 'inline-flex' : 'none'};" title="Xóa ảnh riêng">&times;</button>
        <input id="eng-${opts.prefix}-scene-file" type="file" accept="image/*" style="display: none;" />
      </div>
    </div>
  `;
}

const bannerSeqByPrefix: Record<string, number> = { dlg: 0, story: 0 };

export function bindSceneBannerEvents(
  container: HTMLElement,
  opts: SceneBannerRenderOpts,
  onRerender: () => void
): void {
  if (!isSceneBannerEnabled()) return;
  const spec = classifyVisualScene(opts.titleEn, opts.category, opts.level, opts.extraText || '');
  const imgEl = container.querySelector<HTMLImageElement>(`#eng-${opts.prefix}-scene-img`);
  const srcEl = container.querySelector<HTMLElement>(`#eng-${opts.prefix}-scene-src`);
  const cntEl = container.querySelector<HTMLElement>(`#eng-${opts.prefix}-scene-cnt`);
  const clearBtn = container.querySelector<HTMLButtonElement>(`#btn-eng-${opts.prefix}-scene-clear`);
  const bannerWrap = container.querySelector<HTMLElement>(`[data-scene-banner="${opts.itemKey}"]`);

  const applyList = (list: EnglishVocabImage[]) => {
    if (!imgEl || !bannerWrap) return;
    const idx = getActiveSceneMediaIndex(opts.itemKey, list.length);
    const active = list[idx] || list[0];
    if (!active) return;
    imgEl.src = active.url || spec.illustrationDataUrl;
    bannerWrap.classList.toggle('is-vector', Boolean(active.isOfflineSvg));
    bannerWrap.classList.toggle('is-photo', !active.isOfflineSvg);
    if (srcEl) srcEl.textContent = active.source || `Minh họa: ${spec.sceneLabelVi}`;
    if (cntEl) cntEl.textContent = `${idx + 1}/${list.length}`;
    if (clearBtn) clearBtn.style.display = active.isCustom ? 'inline-flex' : 'none';
  };

  // Fallback instantly to crisp vector scene if a remote URL errors
  imgEl?.addEventListener('error', () => {
    const fb = imgEl.getAttribute('data-fallback-svg') || spec.illustrationDataUrl;
    if (imgEl.src !== fb) {
      imgEl.src = fb;
      bannerWrap?.classList.add('is-vector');
      bannerWrap?.classList.remove('is-photo');
      if (srcEl) srcEl.textContent = `Minh họa: ${spec.sceneLabelVi}`;
    }
  });

  container.querySelector(`#btn-eng-${opts.prefix}-scene-next`)?.addEventListener('click', () => {
    const list = resolvedSceneCache.get(opts.itemKey) || getSceneMediaSync(opts.itemKey, spec);
    if (list.length <= 1) return;
    cycleActiveSceneMedia(opts.itemKey, list.length);
    applyList(list);
  });

  const fileInp = container.querySelector<HTMLInputElement>(`#eng-${opts.prefix}-scene-file`);
  container.querySelector(`#btn-eng-${opts.prefix}-scene-upload`)?.addEventListener('click', () => {
    fileInp?.click();
  });
  fileInp?.addEventListener('change', async () => {
    const file = fileInp.files?.[0];
    fileInp.value = '';
    if (!file) return;
    try {
      await uploadCustomScenePhoto(opts.itemKey, file);
      resolvedSceneCache.delete(opts.itemKey);
      onRerender();
    } catch {
      // ignore invalid file
    }
  });

  clearBtn?.addEventListener('click', () => {
    clearCustomScenePhoto(opts.itemKey);
    resolvedSceneCache.delete(opts.itemKey);
    onRerender();
  });

  // Non-blocking background upgrade to real topic-matched photos (never stalls UI!)
  if (!resolvedSceneCache.has(opts.itemKey)) {
    const seq = ++bannerSeqByPrefix[opts.prefix];
    void resolveSceneMediaAsync(opts.itemKey, spec, opts.category).then((list) => {
      resolvedSceneCache.set(opts.itemKey, list);
      if (seq === bannerSeqByPrefix[opts.prefix] && document.body.contains(container)) {
        applyList(list);
      }
    });
  }
}
