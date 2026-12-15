/**
 * Textbook-Standard English Grammar Curriculum Barrel (22 Modules • A1 -> C2).
 * Strictly zero emojis.
 */

export * from './types';
import type { GrammarCategoryMeta, GrammarLessonItem } from './types';
import { TENSES_AND_ROADMAP_LESSONS } from './tensesLessons';
import { PARTS_OF_SPEECH_LESSONS } from './partsOfSpeechLessons';
import { SENTENCES_AND_CLAUSES_LESSONS } from './sentencesClausesLessons';

export const GRAMMAR_CATEGORIES: GrammarCategoryMeta[] = [
  { id: 'all', label: 'Tất Cả' },
  { id: 'roadmap', label: 'Lộ Trình & Cách Học' },
  { id: 'tenses', label: '12 Thì Tiếng Anh' },
  { id: 'persons_pronouns', label: 'Ngôi & Đại Từ' },
  { id: 'nouns_articles', label: 'Danh Từ & Mạo Từ' },
  { id: 'adj_adv', label: 'Tính Từ & Trạng Từ' },
  { id: 'verbs_modals', label: 'Động Từ & Modal' },
  { id: 'passive_reported', label: 'Bị Động & Gián Tiếp' },
  { id: 'conditionals_wishes', label: 'Điều Kiện & Câu Ước' },
  { id: 'clauses_syntax', label: 'Mệnh Đề & Đảo Ngữ' },
  { id: 'prepositions_conj', label: 'Giới Từ & Liên Từ' },
];

export const ENGLISH_GRAMMAR_LESSONS: GrammarLessonItem[] = [
  ...TENSES_AND_ROADMAP_LESSONS,
  ...PARTS_OF_SPEECH_LESSONS,
  ...SENTENCES_AND_CLAUSES_LESSONS,
].sort((a, b) => a.order - b.order);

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
