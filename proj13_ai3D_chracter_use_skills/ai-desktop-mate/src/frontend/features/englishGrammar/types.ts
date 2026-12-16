/**
 * Textbook-Standard English Grammar Curriculum Types (A1 - C2).
 * Follows English Grammar in Use (Murphy), Oxford Practice Grammar, and Cambridge Grammar.
 * Strictly zero emojis.
 */

export type GrammarCategoryId =
  | 'all'
  | 'roadmap'
  | 'tenses'
  | 'persons_pronouns'
  | 'nouns_articles'
  | 'adj_adv'
  | 'verbs_modals'
  | 'passive_reported'
  | 'conditionals_wishes'
  | 'clauses_syntax'
  | 'prepositions_conj'
  | 'pronunciation_vocab'
  | 'writing_exam';

export type GrammarLevel = 'A1-A2' | 'B1-B2' | 'C1-C2';

export interface GrammarCategoryMeta {
  id: GrammarCategoryId;
  label: string;
}

export interface GrammarFormulaRow {
  label: string;
  structure: string;
  exampleEn: string;
  exampleVi: string;
  note?: string;
}

export interface GrammarUsageRule {
  rule: string;
  exampleEn: string;
  exampleVi: string;
}

export interface GrammarComparisonTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface GrammarMistakeItem {
  wrong: string;
  right: string;
  reason: string;
}

export interface GrammarQuizItem {
  prompt: string;
  options: string[];
  answerIndex: number;
  explanationVi: string;
}

export interface GrammarLessonItem {
  id: string;
  category: Exclude<GrammarCategoryId, 'all'>;
  level: GrammarLevel;
  order: number;
  title: string;
  subtitle: string;
  textbookRef: string;
  studyMethod: string[];
  coreFormulas: GrammarFormulaRow[];
  usageRules: GrammarUsageRule[];
  signalWords: string[];
  referenceTable?: GrammarComparisonTable;
  commonMistakes: GrammarMistakeItem[];
  quickDrills: GrammarQuizItem[];
}
