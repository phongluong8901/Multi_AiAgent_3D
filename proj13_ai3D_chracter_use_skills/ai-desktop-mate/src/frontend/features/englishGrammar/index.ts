/**
 * Textbook-Standard English Grammar Curriculum Barrel (50 Modules • A1 -> C2 • 200+ Drills).
 * Strictly zero emojis.
 */

export * from './types';
import type { GrammarCategoryMeta, GrammarLessonItem } from './types';
import { TENSES_AND_ROADMAP_LESSONS } from './tensesLessons';
import { PARTS_OF_SPEECH_LESSONS } from './partsOfSpeechLessons';
import { SENTENCES_AND_CLAUSES_LESSONS } from './sentencesClausesLessons';
import { ADVANCED_APPLIED_GRAMMAR_LESSONS } from './advancedAppliedLessons';
import { VERB_DETERMINER_MASTERY_LESSONS } from './verbDeterminerMasteryLessons';
import { WRITING_AND_ADVANCED_SYNTAX_LESSONS } from './writingAndAdvancedSyntaxLessons';
import { EXTRA_GRAMMAR_DRILLS } from './extraGrammarDrills';

export const GRAMMAR_CATEGORIES: GrammarCategoryMeta[] = [
  { id: 'all', label: 'Tất Cả' },
  { id: 'roadmap', label: 'Lộ Trình & Cách Học' },
  { id: 'tenses', label: '12 Thì Tiếng Anh' },
  { id: 'persons_pronouns', label: 'Ngôi & Đại Từ' },
  { id: 'nouns_articles', label: 'Danh Từ · Mạo Từ · Hạn Định' },
  { id: 'adj_adv', label: 'Tính Từ · Trạng Từ · So Sánh' },
  { id: 'verbs_modals', label: 'Động Từ · Modal · SVA' },
  { id: 'passive_reported', label: 'Bị Động · Gián Tiếp · Nhờ Bảo' },
  { id: 'conditionals_wishes', label: 'Điều Kiện · Ước · Giả Định' },
  { id: 'clauses_syntax', label: 'Mệnh Đề · Đảo Ngữ · Câu Hỏi' },
  { id: 'prepositions_conj', label: 'Giới Từ · Liên Từ · Mục Đích' },
  { id: 'pronunciation_vocab', label: 'IPA · Phrasal · Collocation' },
  { id: 'writing_exam', label: 'Viết Câu · IELTS · Đề Thi' },
];

const RAW_GRAMMAR_LESSONS: GrammarLessonItem[] = [
  ...TENSES_AND_ROADMAP_LESSONS,
  ...PARTS_OF_SPEECH_LESSONS,
  ...SENTENCES_AND_CLAUSES_LESSONS,
  ...ADVANCED_APPLIED_GRAMMAR_LESSONS,
  ...VERB_DETERMINER_MASTERY_LESSONS,
  ...WRITING_AND_ADVANCED_SYNTAX_LESSONS,
];

export const ENGLISH_GRAMMAR_LESSONS: GrammarLessonItem[] = RAW_GRAMMAR_LESSONS.map((lesson) => {
  const extra = EXTRA_GRAMMAR_DRILLS[lesson.id];
  if (!extra || extra.length === 0) return lesson;
  return {
    ...lesson,
    quickDrills: [...lesson.quickDrills, ...extra],
  };
}).sort((a, b) => a.order - b.order);

export function getGrammarStats(): {
  lessons: number;
  formulas: number;
  drills: number;
} {
  let formulas = 0;
  let drills = 0;
  for (const item of ENGLISH_GRAMMAR_LESSONS) {
    formulas += item.coreFormulas.length + (item.referenceTable ? item.referenceTable.rows.length : 0);
    drills += item.quickDrills.length;
  }
  return {
    lessons: ENGLISH_GRAMMAR_LESSONS.length,
    formulas,
    drills,
  };
}
