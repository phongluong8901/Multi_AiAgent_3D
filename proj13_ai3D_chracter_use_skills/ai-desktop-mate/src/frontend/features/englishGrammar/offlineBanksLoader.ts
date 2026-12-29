import { normalizePosGroup } from './wordFamilyEngine';
/**
 * Lazy-loaded Hybrid Offline Data Banks for English Coach Studio:
 *  1. 47,393 Flashcards (/dict/flashcards_bank.tsv) — IPA, POS, CEFR, Topic, Vietnamese meaning & examples
 *  2. 19,155 Real Bilingual Example Sentences (/dict/examples_bank.tsv) — indexed by headword + grammar pattern search
 *  3. +20 Extra Curated Bilingual Dialogue Scenarios (/dict/dialogues_extra.json) — 120 turns across 5 categories
 * Zero impact on app boot or JS bundle size; parsed into memory once in background (~40-60ms).
 * Strictly zero emojis.
 */

import type { EnglishVocabItem } from '../../../core/types';
import type { BilingualDialogueScenario } from './bilingualDialogueData';

export interface BilingualExampleRow {
  headword: string;
  en: string;
  vi: string;
}

interface RawFlashcardRow {
  word: string;
  ipa: string;
  pos: string;
  level: string;
  topic: string;
  meaningVi: string;
  exEn: string;
  exVi: string;
}

const verifiedLevels=new Map<string,string>();
export function atlasLevel(word:string,pos:string){
  return verifiedLevels.get(word.toLowerCase()+'|'+(pos==='article'?'determiner':pos));
}

const byHeadword = new Map<string, RawFlashcardRow>();
let fcRows: RawFlashcardRow[] | null = null;
let fcPromise: Promise<number> | null = null;
let fcDrawCursor = 0;

let exList: BilingualExampleRow[] | null = null;
let exByWord: Map<string, BilingualExampleRow[]> | null = null;
let exPromise: Promise<number> | null = null;

let extraDialogues: BilingualDialogueScenario[] | null = null;
let extraDialoguesPromise: Promise<BilingualDialogueScenario[]> | null = null;

export function preloadFlashcardsBank(): Promise<number> {
  if (fcRows) return Promise.resolve(fcRows.length);
  if (fcPromise) return fcPromise;

  fcPromise = (async () => {
    try {
      const [resp,profile]=await Promise.all([
        fetch('/dict/flashcards_bank.tsv'),
        fetch('/dict/atlas/levels.json').then(r=>r.ok?r.json():[]).catch(()=>[])
      ]);
      if(Array.isArray(profile))for(const [word,pos,level] of profile)verifiedLevels.set(word+'|'+pos,level);
      if (!resp.ok) throw Error(String(resp.status));
      const text = await resp.text();
      const rows: RawFlashcardRow[] = [];
      let start = 0;
      const len = text.length;
      while (start < len) {
        let nl = text.indexOf('\n', start);
        if (nl === -1) nl = len;
        const end = nl > start && text.charCodeAt(nl - 1) === 13 ? nl - 1 : nl;
        const line = text.slice(start, end);
        start = nl + 1;
        if (!line) continue;
        const parts = line.split('\t');
        if (parts.length < 6) continue;
        rows.push({
          word: parts[0],
          ipa: parts[1] || '',
          pos: parts[2] || 'word',
          level: atlasLevel(parts[0],parts[2]) || parts[3] || 'B1',
          topic: parts[4] || 'general',
          meaningVi: parts[5] || '',
          exEn: parts[6] || '',
          exVi: parts[7] || '',
        });
      }
      for (const row of rows) byHeadword.set(row.word.toLowerCase(),row);
      fcRows = rows;
      // Pick a fresh random cursor in the high-quality example-rich head slice so every session feels new
      const richHead = Math.min(rows.length, 9000);
      fcDrawCursor = richHead > 0 ? Math.floor(Math.random() * richHead) : 0;
      return rows.length;
    } catch {
      fcPromise=null;
      return 0;
    }
  })();

  return fcPromise;
}

export function getFlashcardsBankCount(): number {
  return fcRows ? fcRows.length : 0;
}

export function findOfflineFlashcard(word:string): EnglishVocabItem | undefined {
  const row=byHeadword.get(word.trim().toLowerCase());
  return row ? rowToVocabItem(row) : undefined;
}

function rowToVocabItem(r: RawFlashcardRow): EnglishVocabItem {
  return {
    word: r.word,
    phonetic: r.ipa,
    part_of_speech: r.pos,
    definition_en: '',
    meaning_vi: r.meaningVi,
    example_en: r.exEn,
    example_vi: r.exVi,
    audio_url: '',
    synonyms: [],
    topic: r.topic || 'general',
    level: r.level || 'B1',
  };
}

/**
 * Draws an unseen flashcard in ~0ms from the 47,393-card offline bank matching topic/level/pos filters.
 */
export function drawHybridOfflineFlashcard(opts: {
  topic?: string;
  level?: string;
  pos?: string;
  excludeSet: Set<string>;
}): EnglishVocabItem | null {
  if (!fcRows || fcRows.length === 0) return null;
  const rows = fcRows;
  const total = rows.length;
  const topicF = (opts.topic || 'all').toLowerCase();
  const levelF = (opts.level || '').toUpperCase();
  const posF = (opts.pos || 'all').toLowerCase();

  const matches = (r: RawFlashcardRow, strictTopic: boolean): boolean => {
    if (opts.excludeSet.has(r.word.toLowerCase())) return false;
    if (strictTopic && topicF && topicF !== 'all' && topicF !== 'general') {
      if (r.topic !== topicF) return false;
    }
    if (levelF && levelF !== 'ALL') {
      if (r.level.toUpperCase() !== levelF) return false;
    }
    if (posF && posF !== 'all') {
      if (normalizePosGroup(r.pos) !== posF) return false;
    }
    return true;
  };

  // Pass 1: Scan up to 12,000 items starting from randomized cursor (strict filters)
  const stride = 17; // coprime-like stride for natural variety across alphabet
  const scanMax = Math.min(total, 14000);
  for (let step = 0; step < scanMax; step++) {
    const idx = (fcDrawCursor + step * stride) % total;
    const row = rows[idx];
    if (matches(row, true)) {
      fcDrawCursor = (idx + 31) % total;
      return rowToVocabItem(row);
    }
  }

  // Pass 2: Relax topic filter if strict topic exhausted
  for (let step = 0; step < Math.min(total, 6000); step++) {
    const idx = (fcDrawCursor + step * 29) % total;
    const row = rows[idx];
    if (matches(row, false)) {
      fcDrawCursor = (idx + 31) % total;
      return rowToVocabItem(row);
    }
  }
  return null;
}

/**
 * Draws a batch of unseen flashcards in ~0ms to fill the prefetch queue instantly.
 */
export function drawHybridOfflineBatch(opts: {
  topic?: string;
  level?: string;
  pos?: string;
  excludeSet: Set<string>;
  count: number;
}): EnglishVocabItem[] {
  const out: EnglishVocabItem[] = [];
  const localExcl = new Set<string>(opts.excludeSet);
  for (let i = 0; i < opts.count; i++) {
    const item = drawHybridOfflineFlashcard({
      topic: opts.topic,
      level: opts.level,
      pos: opts.pos,
      excludeSet: localExcl,
    });
    if (!item) break;
    localExcl.add(item.word.toLowerCase());
    out.push(item);
  }
  return out;
}

export function preloadExamplesBank(): Promise<number> {
  if (exList) return Promise.resolve(exList.length);
  if (exPromise) return exPromise;

  exPromise = (async () => {
    try {
      const resp = await fetch('/dict/examples_bank.tsv');
      if (!resp.ok) return 0;
      const text = await resp.text();
      const list: BilingualExampleRow[] = [];
      const byW = new Map<string, BilingualExampleRow[]>();
      let start = 0;
      const len = text.length;
      while (start < len) {
        let nl = text.indexOf('\n', start);
        if (nl === -1) nl = len;
        const end = nl > start && text.charCodeAt(nl - 1) === 13 ? nl - 1 : nl;
        const line = text.slice(start, end);
        start = nl + 1;
        if (!line) continue;
        const t1 = line.indexOf('\t');
        const t2 = t1 !== -1 ? line.indexOf('\t', t1 + 1) : -1;
        if (t1 <= 0 || t2 <= t1) continue;
        const headword = line.slice(0, t1).toLowerCase();
        const en = line.slice(t1 + 1, t2);
        const vi = line.slice(t2 + 1);
        const row: BilingualExampleRow = { headword, en, vi };
        list.push(row);
        const bucket = byW.get(headword);
        if (bucket) {
          if (bucket.length < 6) bucket.push(row);
        } else {
          byW.set(headword, [row]);
        }
      }
      exList = list;
      exByWord = byW;
      return list.length;
    } catch {
      return 0;
    }
  })();

  return exPromise;
}

export function getExamplesBankCount(): number {
  return exList ? exList.length : 0;
}

export function getAuthenticExamplesForWord(word: string, limit = 3): BilingualExampleRow[] {
  if (!exByWord) return [];
  const key = (word || '').trim().toLowerCase();
  if (!key) return [];
  const exact = exByWord.get(key);
  if (exact && exact.length > 0) return exact.slice(0, limit);
  return [];
}

/**
 * Mines authentic bilingual example sentences from the 19,155-sentence offline bank
 * matching a grammar lesson's signal words, category regex, and optional search filter.
 */
export function mineGrammarExamplesFromBank(opts: {
  signalWords: string[];
  category: string;
  lessonId: string;
  searchFilter?: string;
  limit: number;
  excludeEnLower?: Set<string>;
}): Array<{ en: string; vi: string; matchedCue: string }> {
  if (!exList || exList.length === 0) return [];

  const qFilter = (opts.searchFilter || '').trim().toLowerCase();
  const cleanSignals = opts.signalWords
    .map((s) => s.replace(/\([^)]*\)/g, '').split('/')[0].trim().toLowerCase())
    .filter((s) => s.length >= 2 && /^[a-z\s'-]+$/.test(s));

  // Exact regex patterns for all 12 GRAMMAR_CATEGORIES IDs to mine genuine bilingual sentences
  const categoryRegexMap: Record<string, RegExp[]> = {
    roadmap: [
      /\b(I|He|She|We|They|You)\s+(am|is|are|was|were|have|has|will|can|should|want|need|like|know|think|make|take|give|get)\b/i,
      /\b(There\s+(is|are|was|were)|It\s+(is|was))\b/i,
    ],
    tenses: [
      /\b(have|has|had)\s+(been|never|already|just|gone|done|made|taken|seen|written|finished|worked|lived)\b/i,
      /\b(will|shall|going to|yesterday|tomorrow|always|usually|every day|last year|since|for\s+\w+\s+years?)\b/i,
      /\b(am|is|are|was|were)\s+[a-z]{3,}ing\b/i,
    ],
    persons_pronouns: [
      /\b(myself|yourself|himself|herself|itself|ourselves|themselves|each other|one another)\b/i,
      /\b(his|her|their|our|your|its|mine|yours|ours|theirs)\s+[a-z]{3,}\b/i,
      /\b(everyone|everybody|someone|somebody|anyone|anybody|nobody|nothing|everything)\b/i,
    ],
    nouns_articles: [
      /\b(an\s+[aeiou][a-z]{2,}|the\s+(most|best|first|only|same|whole|united|world|sun|earth))\b/i,
      /\b(a\s+few|a\s+little|much|many|several|plenty of|a lot of|some|any|each|every|both|neither|either)\b/i,
    ],
    adj_adv: [
      /\b(more\s+[a-z]+\s+than|less\s+[a-z]+\s+than|the\s+most\s+[a-z]+|as\s+[a-z]+\s+as|better\s+than|worse\s+than)\b/i,
      /\b(very|quite|rather|extremely|completely|carefully|quickly|slowly|easily|hardly|seldom|rarely|always|never)\b/i,
    ],
    verbs_modals: [
      /\b(must|should|ought to|might|could|would|may|needn't|can't|have to|used to|had better)\b/i,
      /\b(to\s+[a-z]{3,}|enjoy|avoid|suggest|decide|promise|refuse|manage|expect|hope|want|need)\b/i,
    ],
    passive_reported: [
      /\b(is|are|was|were|been|be)\s+[a-z]{3,}(ed|en|built|made|done|taken|given|known|seen|written|told|said|asked)\b/i,
      /\b(said that|told me|asked if|asked whether|asked me to|have\s+\w+\s+\w+ed)\b/i,
    ],
    conditionals_wishes: [
      /\b(if\s+\w+|unless|provided|in case|wish|would have|would be|had known|were to|as if|as though)\b/i,
    ],
    clauses_syntax: [
      /\b(which|who|whom|whose|where|when|although|though|even though|because|despite|whereas|whether|not only|never have|seldom)\b/i,
    ],
    prepositions_conj: [
      /\b(in\s+spite\s+of|because\s+of|instead\s+of|according\s+to|in\s+order\s+to|so\s+that|between|among|through|across|against|without|during|until|before|after)\b/i,
    ],
    pronunciation_vocab: [
      /\b(give up|take off|put off|look after|turn down|find out|carry out|set up|come across|bring up|make up|get over|break down|run out|look forward|take place|make a|take a)\b/i,
    ],
    writing_exam: [
      /\b(however|therefore|moreover|furthermore|consequently|nevertheless|in addition|on the other hand|for example|in conclusion|as a result|significant|important|essential|necessary)\b/i,
    ],
  };

  const patterns = categoryRegexMap[opts.category] || categoryRegexMap.roadmap;
  const results: Array<{ en: string; vi: string; matchedCue: string }> = [];
  const usedEn = new Set<string>(opts.excludeEnLower ? Array.from(opts.excludeEnLower) : []);

  // Deterministic offset per lessonId so different lessons surface distinct sentences
  let hash = 0;
  for (let i = 0; i < opts.lessonId.length; i++) {
    hash = (hash * 31 + opts.lessonId.charCodeAt(i)) % exList.length;
  }

  const total = exList.length;
  const maxScan = Math.min(total, 16000);

  // Pass 1: Match exact lesson signal words (highest relevance!)
  if (cleanSignals.length > 0) {
    for (let step = 0; step < maxScan && results.length < opts.limit; step++) {
      const row = exList[(hash + step * 7) % total];
      const enLow = row.en.toLowerCase();
      if (usedEn.has(enLow)) continue;
      if (row.en.split(/\s+/).length < 4) continue;
      if (qFilter && !enLow.includes(qFilter) && !row.vi.toLowerCase().includes(qFilter)) continue;

      let hitCue = '';
      for (const sig of cleanSignals) {
        const idx = enLow.indexOf(sig);
        if (idx !== -1) {
          const beforeOk = idx === 0 || !/[a-z]/.test(enLow[idx - 1]);
          const afterIdx = idx + sig.length;
          const afterOk = afterIdx >= enLow.length || !/[a-z]/.test(enLow[afterIdx]);
          if (beforeOk && afterOk) {
            hitCue = sig;
            break;
          }
        }
      }
      if (hitCue) {
        usedEn.add(enLow);
        results.push({ en: row.en, vi: row.vi, matchedCue: hitCue });
      }
    }
  }

  // Pass 2: Match grammatical structure regexes for this exact category
  if (results.length < opts.limit && patterns.length > 0) {
    for (let step = 0; step < maxScan && results.length < opts.limit; step++) {
      const row = exList[(hash + 137 + step * 11) % total];
      const enLow = row.en.toLowerCase();
      if (usedEn.has(enLow)) continue;
      if (row.en.split(/\s+/).length < 4) continue;
      if (qFilter && !enLow.includes(qFilter) && !row.vi.toLowerCase().includes(qFilter)) continue;

      for (const re of patterns) {
        const m = row.en.match(re);
        if (m) {
          usedEn.add(enLow);
          results.push({ en: row.en, vi: row.vi, matchedCue: m[0].trim() });
          break;
        }
      }
    }
  }

  // Pass 3: Search filter or rich full-sentence fallback across the 19,155-sentence bank
  if (results.length < opts.limit) {
    for (let step = 0; step < total && results.length < opts.limit; step++) {
      const row = exList[(hash + 503 + step * 13) % total];
      const enLow = row.en.toLowerCase();
      if (usedEn.has(enLow)) continue;
      if (qFilter) {
        if (enLow.includes(qFilter) || row.vi.toLowerCase().includes(qFilter)) {
          usedEn.add(enLow);
          results.push({ en: row.en, vi: row.vi, matchedCue: qFilter });
        }
      } else if (row.en.split(/\s+/).length >= 5 && /[a-z]{3,}/i.test(row.en)) {
        usedEn.add(enLow);
        results.push({ en: row.en, vi: row.vi, matchedCue: row.headword });
      }
    }
  }

  return results;
}

export function preloadExtraDialogues(): Promise<BilingualDialogueScenario[]> {
  if (extraDialogues) return Promise.resolve(extraDialogues);
  if (extraDialoguesPromise) return extraDialoguesPromise;

  extraDialoguesPromise = (async () => {
    try {
      const resp = await fetch('/dict/dialogues_extra.json');
      if (!resp.ok) return [];
      const parsed = (await resp.json()) as BilingualDialogueScenario[];
      extraDialogues = Array.isArray(parsed) ? parsed : [];
      return extraDialogues;
    } catch {
      extraDialogues = [];
      return [];
    }
  })();

  return extraDialoguesPromise;
}

export function getExtraDialoguesSync(): BilingualDialogueScenario[] {
  return extraDialogues || [];
}
