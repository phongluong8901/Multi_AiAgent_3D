/**
 * Duck English Coach, Vocabulary Translation (Quick + AI), SRS History & Mini-Quiz.
 * Extracted from assistant.ts to keep modules cohesive and easy to maintain.
 */

import { invoke } from '@tauri-apps/api/core';
import { appState } from '../core/state';
import { spawnParticles, spawnScanEffect } from '../core/particles';
import { EnglishVocabItem, OllamaMessage, TranslateResult } from '../core/types';
import { hideSuggestionButtons, showSuggestionButtons, showTelemetrySection } from '../frontend/ui';
import { speakEnglishTts } from '../frontend/features/voiceTts';
import { OFFLINE_ENGLISH_DECK } from '../frontend/features/englishGrammar/offlineVocabDeck';

export interface EnglishCoachDeps {
  speak: (msg: string) => void;
  pushDashboardAlert: (msg: string) => void;
  scheduleScanIdleReset: (delayMs?: number) => void;
  runWithToolAnim: <T>(
    toolKey: string,
    fn: () => Promise<T>,
    isOk?: (res: T) => boolean
  ) => Promise<T>;
  isOllamaOnline: () => boolean;
  getGeminiApiKey: () => string;
  askHybridLlm: (
    geminiSysPrompt: string,
    localSysPrompt: string,
    messages: OllamaMessage[],
    useGemini: boolean
  ) => Promise<{ reply: string; engine: 'Gemini' | 'Local'; endpoint?: string }>;
}

function hasVietnameseDiacritics(text: string): boolean {
  return /[\u00C0-\u1EF9đĐ]/.test(text);
}

function formatPartOfSpeechVi(pos: string): string {
  const low = pos.trim().toLowerCase();
  const map: Record<string, string> = {
    noun: 'Danh từ (noun)',
    verb: 'Động từ (verb)',
    adjective: 'Tính từ (adj)',
    adj: 'Tính từ (adj)',
    adverb: 'Trạng từ (adv)',
    adv: 'Trạng từ (adv)',
    preposition: 'Giới từ (prep)',
    conjunction: 'Liên từ (conj)',
    pronoun: 'Đại từ (pron)',
    interjection: 'Thán từ (interj)',
    vocab: 'Từ vựng',
  };
  return map[low] || pos;
}

function isUntranslatedOrPlaceholderVi(
  text: string,
  sourceEn: string,
  requireDiacriticWhenAsciiMatch = true
): boolean {
  const t = text.trim();
  const s = sourceEn.trim();
  if (!t) return true;
  const lowT = t.toLowerCase();
  if (
    lowT.includes('chưa dịch được') ||
    lowT.includes('mymemory warning') ||
    lowT.includes('query length limit')
  ) {
    return true;
  }
  if (s && lowT === s.toLowerCase()) return true;
  if (requireDiacriticWhenAsciiMatch && s && !hasVietnameseDiacritics(t)) {
    return true;
  }
  return false;
}

function needsVietnameseTranslation(item: EnglishVocabItem): boolean {
  const meaningBad =
    isUntranslatedOrPlaceholderVi(item.meaning_vi || '', item.word, true) ||
    (Boolean(item.definition_en) &&
      (item.meaning_vi || '').toLowerCase().includes(item.definition_en.trim().toLowerCase()));
  const exampleBad = isUntranslatedOrPlaceholderVi(
    item.example_vi || '',
    item.example_en || '',
    true
  );
  return meaningBad || exampleBad;
}

async function quickTranslateEnToVi(text: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';
  try {
    const res = await invoke<TranslateResult>('translate_text_quick', {
      text: clean,
      targetLang: 'vi',
    });
    const out = (res?.translated_text || '').trim();
    if (!out) return '';
    if (isUntranslatedOrPlaceholderVi(out, clean, false)) return '';
    return out;
  } catch {
    return '';
  }
}

export function createEnglishCoachRunner(deps: EnglishCoachDeps) {
  let currentEnglishItem: EnglishVocabItem | null = null;
  const englishAutoRepairedWords = new Set<string>();

  function playEnglishVocabAudio(
    item?: EnglishVocabItem | null,
    opts?: { slow?: boolean; sentence?: boolean }
  ) {
    const target = item || currentEnglishItem;
    if (!target || !target.word) return;
    const textToSpeak = opts?.sentence && target.example_en ? target.example_en : target.word;
    const audioUrl = !opts?.sentence && !opts?.slow ? target.audio_url || '' : '';
    void speakEnglishTts(textToSpeak, Boolean(opts?.slow), audioUrl);
  }

  async function translateEnglishItemToVi(
    item: EnglishVocabItem,
    force = false
  ): Promise<EnglishVocabItem> {
    const updated: EnglishVocabItem = { ...item };
    let needMeaning =
      force ||
      isUntranslatedOrPlaceholderVi(updated.meaning_vi || '', updated.word, true) ||
      (Boolean(updated.definition_en) &&
        (updated.meaning_vi || '')
          .toLowerCase()
          .includes(updated.definition_en.trim().toLowerCase()));
    let needExample =
      force ||
      isUntranslatedOrPlaceholderVi(updated.example_vi || '', updated.example_en || '', true);

    if (!needMeaning && !needExample) {
      return updated;
    }

    if (needMeaning) {
      const [wVi, dVi] = await Promise.all([
        quickTranslateEnToVi(updated.word),
        updated.definition_en ? quickTranslateEnToVi(updated.definition_en) : Promise.resolve(''),
      ]);
      const validW = wVi && !isUntranslatedOrPlaceholderVi(wVi, updated.word, true) ? wVi : '';
      const validD =
        dVi && !isUntranslatedOrPlaceholderVi(dVi, updated.definition_en || '', true) ? dVi : '';
      if (validW && validD) {
        updated.meaning_vi =
          validW.toLowerCase() === validD.toLowerCase() ? validW : `${validW} - ${validD}`;
        needMeaning = false;
      } else if (validW) {
        updated.meaning_vi = validW;
        needMeaning = false;
      } else if (validD) {
        updated.meaning_vi = validD;
        needMeaning = false;
      }
    }

    if (needExample && updated.example_en) {
      const exVi = await quickTranslateEnToVi(updated.example_en);
      if (exVi && !isUntranslatedOrPlaceholderVi(exVi, updated.example_en, true)) {
        updated.example_vi = exVi;
        needExample = false;
      }
    }

    const geminiKey = deps.getGeminiApiKey().trim();
    if ((needMeaning || needExample) && (deps.isOllamaOnline() || geminiKey)) {
      try {
        const sysPrompt =
          'Bạn là từ điển Anh-Việt chính xác. Dịch ngắn gọn, tự nhiên sang tiếng Việt có dấu, KHÔNG dùng emoji. Trả về đúng 2 dòng theo mẫu:\nNGHIA_VI: <nghĩa tiếng Việt ngắn gọn kèm giải thích nếu cần>\nVIDU_VI: <bản dịch tiếng Việt cho câu ví dụ>';
        const userPrompt = `Từ: ${updated.word} (${updated.part_of_speech})\nĐịnh nghĩa: ${updated.definition_en}\nCâu ví dụ: ${updated.example_en}`;
        const res = await deps.askHybridLlm(
          sysPrompt,
          sysPrompt,
          [{ role: 'user', content: userPrompt }],
          Boolean(geminiKey)
        );
        const reply = (res.reply || '').trim();
        if (reply) {
          const nghiaMatch = reply.match(/NGHIA_VI\s*:\s*(.+)/i);
          const viduMatch = reply.match(/VIDU_VI\s*:\s*(.+)/i);
          if (needMeaning && nghiaMatch?.[1]?.trim()) {
            updated.meaning_vi = nghiaMatch[1].trim();
            needMeaning = false;
          }
          if (needExample && viduMatch?.[1]?.trim()) {
            updated.example_vi = viduMatch[1].trim();
            needExample = false;
          }
        }
      } catch {
        // Giữ trạng thái fallback bên dưới nếu AI offline
      }
    }

    if (isUntranslatedOrPlaceholderVi(updated.meaning_vi || '', updated.word, false)) {
      updated.meaning_vi = 'Chưa dịch được nghĩa tiếng Việt (bấm "Dịch TV" để dịch bằng AI)';
    }
    if (
      updated.example_en &&
      isUntranslatedOrPlaceholderVi(updated.example_vi || '', updated.example_en, false)
    ) {
      updated.example_vi = '(Chưa dịch được câu ví dụ - bấm "Dịch TV" để dịch)';
    }

    return updated;
  }

  function renderEnglishCard(item: EnglishVocabItem) {
    currentEnglishItem = item;
    const setTxt = (id: string, val: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setTxt('eng-word', item.word);
    setTxt('eng-pos', formatPartOfSpeechVi(item.part_of_speech));
    setTxt('eng-phonetic', `${item.phonetic}  [${item.topic}]`);
    setTxt('eng-meaning-vi', `Nghĩa TV: ${item.meaning_vi}`);
    setTxt('eng-def-en', `Định nghĩa EN: ${item.definition_en}`);
    setTxt('eng-example-en', item.example_en ? `Ví dụ EN: "${item.example_en}"` : '');
    setTxt('eng-example-vi', item.example_vi ? `Dịch TV: ${item.example_vi}` : '');
  }

  async function translateCurrentEnglishLesson(): Promise<string> {
    let target = currentEnglishItem;
    if (!target) {
      const list = await invoke<EnglishVocabItem[]>('vocab_list_words', { limit: 1 }).catch(
        () => [] as EnglishVocabItem[]
      );
      if (list.length > 0) target = list[0];
    }
    if (!target) {
      return loadNextEnglishLesson(undefined, true);
    }

    const btn = document.getElementById('btn-eng-translate') as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang dịch...';
    }
    try {
      const translated = await translateEnglishItemToVi(target, true);
      await invoke<EnglishVocabItem[]>('vocab_save_word', { item: translated }).catch(() => []);
      renderEnglishCard(translated);
      await refreshEnglishVocabHistoryUi();
      const msg = `[DỊCH TIẾNG ANH -> TV] ${translated.word.toUpperCase()} (${formatPartOfSpeechVi(translated.part_of_speech)}): ${translated.meaning_vi} | Ví dụ: "${translated.example_en}" -> ${translated.example_vi}`;
      deps.speak(msg);
      return msg;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Dịch TV';
      }
    }
  }

  async function refreshEnglishVocabHistoryUi(): Promise<EnglishVocabItem[]> {
    try {
      const list = await invoke<EnglishVocabItem[]>('vocab_list_words', { limit: 40 });
      const countEl = document.getElementById('eng-saved-count');
      if (countEl) countEl.textContent = `${list.length} từ đã học`;

      const histEl = document.getElementById('eng-history-list');
      if (histEl) {
        histEl.innerHTML = '';
        list.slice(0, 15).forEach((item) => {
          const chip = document.createElement('div');
          chip.className = 'eng-word-chip';
          chip.title = `${item.word} ${item.phonetic}: ${item.meaning_vi}`;
          const boldWord = document.createElement('b');
          boldWord.style.color = '#c4b5fd';
          boldWord.textContent = item.word;
          const meaningSpan = document.createElement('span');
          meaningSpan.style.cssText =
            'color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
          meaningSpan.textContent = item.meaning_vi;
          chip.append(boldWord, meaningSpan);
          chip.addEventListener('click', () => {
            void (async () => {
              let displayItem = item;
              if (needsVietnameseTranslation(item) && !englishAutoRepairedWords.has(item.word)) {
                englishAutoRepairedWords.add(item.word);
                displayItem = await translateEnglishItemToVi(item, false);
                if (!needsVietnameseTranslation(displayItem)) {
                  await invoke<EnglishVocabItem[]>('vocab_save_word', {
                    item: displayItem,
                  }).catch(() => []);
                }
              }
              renderEnglishCard(displayItem);
              playEnglishVocabAudio(displayItem);
              deps.speak(
                `[ÔN TẬP] ${displayItem.word} ${displayItem.phonetic} (${formatPartOfSpeechVi(displayItem.part_of_speech)}): ${displayItem.meaning_vi}. VD: ${displayItem.example_en}${displayItem.example_vi ? ` -> ${displayItem.example_vi}` : ''}`
              );
            })();
          });
          histEl.appendChild(chip);
        });
      }
      if (!currentEnglishItem && list.length > 0) {
        const first = list[0];
        renderEnglishCard(first);
        if (needsVietnameseTranslation(first) && !englishAutoRepairedWords.has(first.word)) {
          englishAutoRepairedWords.add(first.word);
          void translateEnglishItemToVi(first, false).then((fixed) => {
            if (!needsVietnameseTranslation(fixed)) {
              void invoke('vocab_save_word', { item: fixed }).catch(() => {});
              if (currentEnglishItem?.word === fixed.word) {
                renderEnglishCard(fixed);
              }
              void refreshEnglishVocabHistoryUi();
            }
          });
        }
      }
      return list;
    } catch {
      return [];
    }
  }

  async function loadNextEnglishLesson(
    topicOverride?: string,
    interactive = true
  ): Promise<string> {
    const exec = async () => {
      if (interactive) {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
        deps.speak('[ENGLISH LIVE] Đang tải từ vựng mới và dịch nghĩa tiếng Việt...');
      }

      const savedTopic = localStorage.getItem('mate_english_topic') || 'random';
      const topicToUse = (topicOverride ?? savedTopic).trim() || 'random';

      try {
        const existing = await invoke<EnglishVocabItem[]>('vocab_list_words', {
          limit: 160,
        }).catch(() => [] as EnglishVocabItem[]);
        let seenFromStorage: string[] = [];
        try {
          const rawSeen = localStorage.getItem('mate_eng_seen_words_v1');
          if (rawSeen) {
            const parsed = JSON.parse(rawSeen);
            if (Array.isArray(parsed)) {
              seenFromStorage = parsed.filter((x): x is string => typeof x === 'string');
            }
          }
        } catch {
          // ignore
        }
        const excludeSet = new Set<string>([
          ...existing.map((e) => e.word.toLowerCase()),
          ...seenFromStorage.slice(-180).map((w) => w.toLowerCase()),
        ]);
        const excludeWords = Array.from(excludeSet).slice(-180);

        const fetchPromise = invoke<EnglishVocabItem>('fetch_real_english_lesson', {
          topic: topicToUse,
          excludeWords,
        });
        const timeoutFallback = new Promise<EnglishVocabItem>((resolve) => {
          window.setTimeout(() => {
            const pool = OFFLINE_ENGLISH_DECK.filter(
              (w) =>
                !excludeSet.has(w.word.toLowerCase()) &&
                (topicToUse === 'random' || topicToUse === 'all' || w.topic === topicToUse)
            );
            const src = pool.length > 0 ? pool : OFFLINE_ENGLISH_DECK;
            resolve(src[Math.floor(Math.random() * src.length)]);
          }, 3200);
        });
        const rawItem = await Promise.race([fetchPromise, timeoutFallback]);
        const item = await translateEnglishItemToVi(rawItem, false);

        try {
          const low = item.word.trim().toLowerCase();
          if (low && !seenFromStorage.includes(low)) {
            seenFromStorage.push(low);
            localStorage.setItem(
              'mate_eng_seen_words_v1',
              JSON.stringify(seenFromStorage.slice(-1500))
            );
          }
        } catch {
          // ignore
        }

        await invoke<EnglishVocabItem[]>('vocab_save_word', { item }).catch(() => []);
        renderEnglishCard(item);
        await refreshEnglishVocabHistoryUi();

        const msg = `[HỌC TIẾNG ANH LIVE] ${item.word.toUpperCase()} (${formatPartOfSpeechVi(item.part_of_speech)}) ${item.phonetic} => Nghĩa: ${item.meaning_vi} | VD: "${item.example_en}" (${item.example_vi})`;
        if (interactive) {
          window.dispatchEvent(
            new CustomEvent('duck-english-auto-card', { detail: { item } })
          );
          playEnglishVocabAudio(item);
          appState.setState('WAVING');
          appState.setExpression('happy', 3.4);
          spawnParticles(appState.posX, appState.posY - 100, 12, 0xa78bfa);
          deps.speak(msg);
          showSuggestionButtons(
            () => {
              showTelemetrySection('english');
              hideSuggestionButtons();
            },
            () => {
              hideSuggestionButtons();
            },
            'Chi tiết',
            'Đóng'
          );
          deps.pushDashboardAlert(`[ENGLISH] ${item.word}: ${item.meaning_vi}`);
        }
        return msg;
      } catch (err) {
        const errMsg = `[LỖI HỌC TIẾNG ANH] ${String(err)}`;
        if (interactive) deps.speak(errMsg);
        return errMsg;
      } finally {
        if (interactive) deps.scheduleScanIdleReset();
      }
    };
    return interactive
      ? deps.runWithToolAnim('english', exec, (s) => !s.startsWith('[LỖI'))
      : exec();
  }

  async function runEnglishMiniQuiz(): Promise<string> {
    return deps.runWithToolAnim('english', async () => {
      const list = await refreshEnglishVocabHistoryUi();
      if (list.length === 0) {
        return loadNextEnglishLesson('random', true);
      }
      const rawPick = list[Math.floor(Math.random() * list.length)];
      let pick = rawPick;
      if (needsVietnameseTranslation(rawPick)) {
        pick = await translateEnglishItemToVi(rawPick, false);
        if (!needsVietnameseTranslation(pick)) {
          await invoke<EnglishVocabItem[]>('vocab_save_word', { item: pick }).catch(() => []);
        }
      }
      renderEnglishCard(pick);
      playEnglishVocabAudio(pick);
      const quizText = `[ĐỐ VUI TIẾNG ANH] Từ "${pick.word}" (${pick.phonetic}, ${formatPartOfSpeechVi(pick.part_of_speech)}) có nghĩa tiếng Việt là gì? Bấm "Xem đáp án" hoặc "Chi tiết"!`;
      deps.speak(quizText);
      showSuggestionButtons(
        () => {
          playEnglishVocabAudio(pick);
          deps.speak(
            `[ĐÁP ÁN] "${pick.word}" = ${pick.meaning_vi} | VD: "${pick.example_en}" (${pick.example_vi})`
          );
          showSuggestionButtons(
            () => {
              showTelemetrySection('english');
              hideSuggestionButtons();
            },
            () => {
              hideSuggestionButtons();
            },
            'Chi tiết',
            'Đóng'
          );
          appState.changeMood(5);
        },
        () => {
          void loadNextEnglishLesson('random', true);
        },
        'Xem đáp án',
        'Từ khác'
      );
      return quizText;
    });
  }

  function getCurrentEnglishVocabItem(): EnglishVocabItem | null {
    return currentEnglishItem;
  }

  function setCurrentEnglishVocabItem(item: EnglishVocabItem | null) {
    if (!item) {
      currentEnglishItem = null;
      return;
    }
    renderEnglishCard(item);
  }

  async function askEnglishCoachAi(
    scenario: string,
    userText: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
    customSystemPrompt?: string
  ): Promise<{ reply: string; engine: string }> {
    const systemPrompt =
      customSystemPrompt ||
      `You are Duck English Coach tutoring a Vietnamese learner in "${scenario}". ` +
        `Reply warmly in concise natural English (under 45 words), then optionally add one short Vietnamese tip after "VN_HINT: ". ` +
        `Gently fix any major grammar mistake if present.`;
    const msgs: OllamaMessage[] = [
      ...history.map((h) => ({ role: h.role, content: h.content })),
      { role: 'user', content: userText },
    ];
    return deps.askHybridLlm(systemPrompt, systemPrompt, msgs, true);
  }

  return {
    playEnglishVocabAudio,
    translateEnglishItemToVi,
    translateCurrentEnglishLesson,
    refreshEnglishVocabHistoryUi,
    loadNextEnglishLesson,
    runEnglishMiniQuiz,
    getCurrentEnglishVocabItem,
    setCurrentEnglishVocabItem,
    askEnglishCoachAi,
  };
}
