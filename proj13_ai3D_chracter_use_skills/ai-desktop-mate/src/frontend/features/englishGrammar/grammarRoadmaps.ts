/**
 * 4 Goal-Based English Grammar Roadmaps (A1-B1 Foundation, THPT QG 9+, TOEIC 800+, IELTS 7.5+).
 * Every milestone ID strictly references one of the 50 Grammar Lessons.
 * Strictly zero emojis.
 */

export type GrammarRoadmapTrackId = 'foundation' | 'thptqg' | 'toeic' | 'ielts';

export interface GrammarRoadmapTrack {
  id: GrammarRoadmapTrackId;
  label: string;
  headline: string;
  targetBadge: string;
  milestoneIds: string[];
}

export const GRAMMAR_ROADMAP_TRACKS: Record<GrammarRoadmapTrackId, GrammarRoadmapTrack> = {
  foundation: {
    id: 'foundation',
    label: 'Mất gốc -> A2/B1',
    headline: 'Lộ trình Xây gốc Vững chắc & Giao tiếp Tự nhiên (A1 -> B1)',
    targetBadge: '14 Cột mốc Cốt lõi',
    milestoneIds: [
      'gr-roadmap-method',
      'gr-ipa-pronunciation',
      'gr-five-sentence-patterns',
      'gr-persons-pronouns',
      'gr-tenses-present',
      'gr-tenses-past',
      'gr-irregular-verbs-master',
      'gr-tenses-future',
      'gr-nouns-quantifiers',
      'gr-articles',
      'gr-adjectives-order',
      'gr-adverbs-position',
      'gr-used-to-would',
      'gr-questions-tags',
    ],
  },
  thptqg: {
    id: 'thptqg',
    label: 'Ôn thi THPT QG 9+',
    headline: 'Lộ trình Tổng ôn Toàn diện Đề thi THPT Quốc gia 9+ Điểm',
    targetBadge: '18 Cột mốc Trọng tâm',
    milestoneIds: [
      'gr-ipa-pronunciation',
      'gr-tenses-matrix-sequence',
      'gr-sva-mastery',
      'gr-gerund-infinitive',
      'gr-verbs-modals',
      'gr-determiners-complete',
      'gr-comparisons',
      'gr-so-such-too-enough',
      'gr-dependent-prepositions',
      'gr-passive-voice',
      'gr-causative-structures',
      'gr-reported-speech',
      'gr-conditionals',
      'gr-relative-clauses',
      'gr-noun-adverb-clauses',
      'gr-inversion-emphasis',
      'gr-phrasal-verbs-core',
      'gr-sentence-transformation',
    ],
  },
  toeic: {
    id: 'toeic',
    label: 'TOEIC 800+',
    headline: 'Lộ trình Đột phá TOEIC Part 5–6–7 & Tiếng Anh Công sở (800+)',
    targetBadge: '16 Cột mốc Thực chiến',
    milestoneIds: [
      'gr-five-sentence-patterns',
      'gr-word-formation',
      'gr-sva-mastery',
      'gr-tenses-matrix-sequence',
      'gr-determiners-complete',
      'gr-compound-double-possessive',
      'gr-adverbs-position',
      'gr-comparisons',
      'gr-prepositions-conjunctions',
      'gr-dependent-prepositions',
      'gr-purpose-result-precaution',
      'gr-passive-voice',
      'gr-relative-clauses',
      'gr-collocations-idioms',
      'gr-confusable-words',
      'gr-business-tech-writing',
    ],
  },
  ielts: {
    id: 'ielts',
    label: 'IELTS 7.5+',
    headline: 'Lộ trình Ngữ pháp Học thuật IELTS Writing & Speaking Band 7.5–8.5',
    targetBadge: '16 Cột mốc C1–C2',
    milestoneIds: [
      'gr-ipa-pronunciation',
      'gr-stative-dynamic-verbs',
      'gr-tenses-matrix-sequence',
      'gr-articles',
      'gr-collocations-idioms',
      'gr-ielts-task1-trends',
      'gr-ielts-cohesion-linking',
      'gr-punctuation-mastery',
      'gr-parallelism-dangling',
      'gr-impersonal-passive',
      'gr-advanced-relative-clauses',
      'gr-conditionals',
      'gr-unreal-past-as-if',
      'gr-advanced-inversion-concession',
      'gr-spoken-discourse-pragmatics',
      'gr-sentence-transformation',
    ],
  },
};
