/**
 * Generates 3 clear, context-varied bilingual (EN + VI) example sentences
 * for the back of every English Flashcard so learners grasp usage, collocations,
 * and register immediately without guessing.
 * Strictly zero emojis.
 */

import type { EnglishVocabItem } from '../../../core/types';
import { normalizePosGroup } from './wordFamilyEngine';
import { getAuthenticExamplesForWord } from './offlineBanksLoader';

export interface FlashcardExampleItem {
  tag: string;
  en: string;
  vi: string;
}

function cleanShortVi(meaningVi?: string): string {
  const raw = (meaningVi || '').trim();
  if (!raw) return 'khái niệm này';
  const primary = raw.split(/\s+-\s+|\s*\|\s*|;/)[0]?.trim() || raw;
  return primary.length > 56 ? `${primary.slice(0, 53).trim()}...` : primary;
}

function capitalize(s: string): string {
  if (!s) return s;
  return s[0].toUpperCase() + s.slice(1);
}

function toThirdPersonSingular(verb: string): string {
  const w = verb.trim();
  if (!w) return w;
  if (/(?:s|sh|ch|x|z|o)$/i.test(w)) return `${w}es`;
  if (/[^aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

function articleFor(word: string): 'an' | 'a' {
  return /^[aeiou]/i.test(word.trim()) ? 'an' : 'a';
}

export function buildThreeFlashcardExamples(item: EnglishVocabItem): FlashcardExampleItem[] {
  const word = (item.word || '').trim();
  const pos = normalizePosGroup(item.part_of_speech);
  const topic = (item.topic || 'general').toLowerCase();
  const shortVi = cleanShortVi(item.meaning_vi);
  const syn = Array.isArray(item.synonyms) && item.synonyms[0] ? item.synonyms[0].trim() : '';

  const ex1En =
    (item.example_en || '').trim() ||
    `We actively study how to use "${word}" in real conversations.`;
  const ex1Vi =
    (item.example_vi || '').trim() ||
    `Chúng ta luyện tập cách dùng từ "${word}" (${shortVi}) trong tình huống thực tế.`;

  let ex2: FlashcardExampleItem;
  let ex3: FlashcardExampleItem;

  if (pos === 'verb') {
    const v3rd = toThirdPersonSingular(word);
    if (topic === 'technology') {
      ex2 = {
        tag: 'Công việc Tech',
        en: `Modern engineering pipelines ${word} automatically before deploying to production.`,
        vi: `Các quy trình kỹ thuật hiện đại tự động ${shortVi} trước khi triển khai lên hệ thống thực tế.`,
      };
      ex3 = {
        tag: 'Giao tiếp nhóm',
        en: `Could you show the new developer how our module ${v3rd} under heavy load?`,
        vi: `Bạn có thể chỉ cho lập trình viên mới cách mô-đun của chúng ta ${shortVi} khi tải cao không?`,
      };
    } else if (topic === 'business') {
      ex2 = {
        tag: 'Môi trường Công sở',
        en: `Effective managers always ${word} early to avoid last-minute bottlenecks.`,
        vi: `Các nhà quản lý hiệu quả luôn ${shortVi} từ sớm để tránh tắc nghẽn phút chót.`,
      };
      ex3 = {
        tag: 'Thuyết trình & Họp',
        en: `During the quarterly review, our director asked the team to ${word} more clearly.`,
        vi: `Trong buổi đánh giá quý, giám đốc đã yêu cầu cả nhóm ${shortVi} rõ ràng hơn.`,
      };
    } else if (topic === 'academic' || topic === 'ielts') {
      ex2 = {
        tag: 'IELTS Writing',
        en: `Policy makers should ${word} carefully when long-term social impacts are at stake.`,
        vi: `Các nhà hoạch định chính sách nên ${shortVi} cẩn trọng khi tác động xã hội dài hạn bị ảnh hưởng.`,
      };
      ex3 = {
        tag: 'Phân tích học thuật',
        en: `Recent studies show that this approach ${v3rd} far better than traditional methods.`,
        vi: `Các nghiên cứu gần đây cho thấy cách tiếp cận này ${shortVi} tốt hơn hẳn phương pháp truyền thống.`,
      };
    } else {
      ex2 = {
        tag: 'Giao tiếp hàng ngày',
        en: `Try to ${word} calmly even when your daily schedule gets unexpectedly busy.`,
        vi: `Hãy cố gắng ${shortVi} một cách bình tĩnh ngay cả khi lịch trình hàng ngày bỗng bận rộn.`,
      };
      ex3 = {
        tag: 'Luyện phản xạ',
        en: `She always ${v3rd} thoughtfully whenever her friends ask for advice.`,
        vi: `Cô ấy luôn ${shortVi} đầy thấu đáo mỗi khi bạn bè hỏi xin lời khuyên.`,
      };
    }
  } else if (pos === 'adj') {
    const art = articleFor(word);
    if (topic === 'technology') {
      ex2 = {
        tag: 'Công việc Tech',
        en: `Building ${art} ${word} architecture saves hundreds of debugging hours every year.`,
        vi: `Xây dựng một kiến trúc ${shortVi} giúp tiết kiệm hàng trăm giờ gỡ lỗi mỗi năm.`,
      };
      ex3 = {
        tag: 'Đánh giá hệ thống',
        en: `The new version proved remarkably ${word} during stress testing.`,
        vi: `Phiên bản mới đã chứng tỏ tính chất ${shortVi} rõ rệt trong quá trình kiểm thử chịu tải.`,
      };
    } else if (topic === 'business') {
      ex2 = {
        tag: 'Kinh doanh',
        en: `Investors prefer ${art} ${word} strategy backed by measurable quarterly results.`,
        vi: `Nhà đầu tư ưa chuộng một chiến lược ${shortVi} được hậu thuẫn bởi kết quả đo lường theo quý.`,
      };
      ex3 = {
        tag: 'Báo cáo dự án',
        en: `Keeping our proposal ${word} helped win approval from the entire board.`,
        vi: `Giữ cho bản đề xuất của chúng ta mang tính ${shortVi} đã giúp cả hội đồng thông qua.`,
      };
    } else {
      ex2 = {
        tag: 'IELTS / Học thuật',
        en: `It is essential to remain ${word} when facing complex real-world challenges.`,
        vi: `Việc giữ được trạng thái ${shortVi} là rất thiết yếu khi đối mặt với thử thách thực tế phức tạp.`,
      };
      ex3 = {
        tag: 'Mở rộng diễn đạt',
        en: `The professor highlighted ${art} ${word} detail${syn ? ` (similar to "${syn}")` : ''} in the final case study.`,
        vi: `Giáo sư đã nhấn mạnh một chi tiết ${shortVi}${syn ? ` (gần nghĩa với "${syn}")` : ''} trong nghiên cứu tình huống cuối cùng.`,
      };
    }
  } else if (pos === 'adv') {
    ex2 = {
      tag: 'Văn phong IELTS',
      en: `Global adoption rates have shifted ${word} over the past five years.`,
      vi: `Tỷ lệ áp dụng trên toàn cầu đã thay đổi ${shortVi} trong suốt năm năm qua.`,
    };
    ex3 = {
      tag: 'Công việc thực tế',
      en: `The team responded ${word}, turning a tough setback into a clear win.`,
      vi: `Cả nhóm đã phản ứng ${shortVi}, biến một trở ngại khó khăn thành thành công rõ rệt.`,
    };
  } else {
    // Noun / general
    const art = articleFor(word);
    if (topic === 'technology') {
      ex2 = {
        tag: 'Công việc Tech',
        en: `Understanding ${word} is essential when designing high-performance software systems.`,
        vi: `Hiểu rõ về ${shortVi} (${word}) là điều thiết yếu khi thiết kế hệ thống phần mềm hiệu năng cao.`,
      };
      ex3 = {
        tag: 'Trao đổi kỹ thuật',
        en: `Our monitoring dashboard tracks ${word} in real time to prevent outages.`,
        vi: `Bảng điều khiển giám sát của chúng ta theo dõi ${shortVi} theo thời gian thực để ngăn sự cố.`,
      };
    } else if (topic === 'business') {
      ex2 = {
        tag: 'Kinh doanh',
        en: `Strong ${word} gives a company a lasting edge in competitive markets.`,
        vi: `${capitalize(shortVi)} vững mạnh mang lại cho doanh nghiệp lợi thế bền vững trên thị trường cạnh tranh.`,
      };
      ex3 = {
        tag: 'Thảo luận chiến lược',
        en: `We reviewed every key ${word} before finalizing next quarter's budget.`,
        vi: `Chúng tôi đã rà soát từng yếu tố ${shortVi} cốt lõi trước khi chốt ngân sách quý tới.`,
      };
    } else {
      ex2 = {
        tag: 'IELTS / Học thuật',
        en: `Experts frequently cite ${word} as a decisive factor in long-term progress.`,
        vi: `Các chuyên gia thường trích dẫn ${shortVi} (${word}) như một nhân tố quyết định tiến bộ dài hạn.`,
      };
      ex3 = {
        tag: 'Ứng dụng câu ngắn',
        en: `This article offers a clear example of ${art} ${word}${syn ? ` (close to "${syn}")` : ''} in everyday life.`,
        vi: `Bài viết này đưa ra một ví dụ rõ ràng về ${shortVi}${syn ? ` (tương đồng với "${syn}")` : ''} trong đời sống hàng ngày.`,
      };
    }
  }

  const authenticBank = getAuthenticExamplesForWord(word, 4);
  const collected: FlashcardExampleItem[] = [];
  const seenEn = new Set<string>();

  const pushUnique = (tag: string, en: string, vi: string) => {
    const cleanEn = (en || '').trim();
    const cleanVi = (vi || '').trim();
    if (!cleanEn) return;
    const key = cleanEn.toLowerCase();
    if (seenEn.has(key)) return;
    seenEn.add(key);
    collected.push({ tag, en: cleanEn, vi: cleanVi });
  };

  if ((item.example_en || '').trim()) {
    pushUnique('Ví dụ gốc', ex1En, ex1Vi);
  }
  for (const row of authenticBank) {
    if (collected.length >= 3) break;
    pushUnique(collected.length === 0 ? 'Ví dụ gốc' : 'Ví dụ thực tế', row.en, row.vi);
  }
  if (collected.length === 0) {
    pushUnique('Ví dụ gốc', ex1En, ex1Vi);
  }
  if (collected.length < 3) pushUnique(ex2.tag, ex2.en, ex2.vi);
  if (collected.length < 3) pushUnique(ex3.tag, ex3.en, ex3.vi);

  return collected.slice(0, 3);
}
