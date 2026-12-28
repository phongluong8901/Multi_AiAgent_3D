import { mountContrasts } from './soundContrasts';
/**
 * Interactive English Alphabet (A-Z), Classical Latin Phonetics,
 * NATO Phonetic Speller, 12 Latin-Phonics Rules, and Confusable Letter Listening Drill.
 * Strictly zero emojis.
 */

import {
  prefetchEnglishTtsBatch,
  speakEnglishInstant,
  stopDuckVoiceTts,
} from '../voiceTts';
import {
  ALPHABET_RHYME_GROUPS,
  CONFUSABLE_LETTER_GROUPS,
  ENGLISH_ALPHABET_ENTRIES,
  LATIN_PHONICS_RULES,
  LATIN_VOWEL_SHIFT_TABLE,
  type AlphabetLetterEntry,
  type AlphabetRhymeGroupId,
  getAlphabetEntry,
  getRhymeGroupSpec,
} from './alphabetLatinData';

type AlphabetSubView = 'grid' | 'latin' | 'speller' | 'drill';
type AlphabetAccent = 'us' | 'uk';
type AlphabetKindFilter = 'all' | 'vowel' | 'consonant' | AlphabetRhymeGroupId;
type LatinRuleCategoryFilter = 'all' | 'latin_root' | 'digraph' | 'silent' | 'ending';

interface AlphabetTabHost {
  onSoundQuiz?: () => void;
  onPracticeSpeaking?: (sentenceEn: string, noteVi: string) => void;
}

const SYMBOL_SPELLING_MAP: Record<string, { label: string; ipa: string; vi: string; tts: string }> = {
  '0': { label: 'Zero', ipa: '/ˈzɪroʊ/', vi: 'di-râu', tts: 'zero' },
  '1': { label: 'One', ipa: '/wʌn/', vi: 'oăn', tts: 'one' },
  '2': { label: 'Two', ipa: '/tuː/', vi: 'tu', tts: 'two' },
  '3': { label: 'Three', ipa: '/θriː/', vi: 'thri', tts: 'three' },
  '4': { label: 'Four', ipa: '/fɔːr/', vi: 'pho', tts: 'four' },
  '5': { label: 'Five', ipa: '/faɪv/', vi: 'phai-vờ', tts: 'five' },
  '6': { label: 'Six', ipa: '/sɪks/', vi: 'xích-xờ', tts: 'six' },
  '7': { label: 'Seven', ipa: '/ˈsevən/', vi: 'xe-vần', tts: 'seven' },
  '8': { label: 'Eight', ipa: '/eɪt/', vi: 'ây-tờ', tts: 'eight' },
  '9': { label: 'Nine', ipa: '/naɪn/', vi: 'nai-nờ', tts: 'nine' },
  '@': { label: 'At', ipa: '/æt/', vi: 'át (a-còng)', tts: 'at' },
  '.': { label: 'Dot', ipa: '/dɑːt/', vi: 'đót (chấm)', tts: 'dot' },
  '-': { label: 'Hyphen / Dash', ipa: '/ˈhaɪfən/', vi: 'hai-phần (gạch nối)', tts: 'dash' },
  '_': { label: 'Underscore', ipa: '/ˈʌndərskɔːr/', vi: 'ăn-đơ-xco (gạch dưới)', tts: 'underscore' },
  '/': { label: 'Slash', ipa: '/slæʃ/', vi: 'xờ-lát (gạch chéo)', tts: 'slash' },
};

let hostCallbacks: AlphabetTabHost = {};
let initialized = false;
let activeSubView: AlphabetSubView = 'grid';
let activeAccent: AlphabetAccent = 'us';
let activeFilter: AlphabetKindFilter = 'all';
let rhymeFilterExpanded = false;
let activeRuleCategory: LatinRuleCategoryFilter = 'all';
let selectedLetter = 'A';
let spellerInputText = 'NGUYEN@GMAIL.COM';

// Auto-play state for A->Z or Speller playback
let autoPlayTimer: number | null = null;
let autoPlayRunning = false;
let autoPlayMode: 'none' | 'grid' | 'speller' = 'none';
let spellerActiveIdx = -1;

// Listening drill state
let drillClusterIdx = -1; // -1 = All A-Z, 0..3 = CONFUSABLE_LETTER_GROUPS index
let drillTarget: AlphabetLetterEntry | null = null;
let drillChoices: AlphabetLetterEntry[] = [];
let drillAnswered = false;
let drillCorrect = 0;
let drillTotal = 0;
let drillStreak = 0;

function escHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLetterIpa(entry: AlphabetLetterEntry): string {
  return activeAccent === 'uk' ? entry.ipaUk : entry.ipaUs;
}

function getLetterViet(entry: AlphabetLetterEntry): string {
  return activeAccent === 'uk' ? entry.vietReadUk : entry.vietReadUs;
}

function getLetterTts(entry: AlphabetLetterEntry): string {
  return activeAccent === 'uk' ? entry.ttsUk : entry.ttsUs;
}

function getEffectiveRhymeGroup(entry: AlphabetLetterEntry): AlphabetRhymeGroupId {
  if (entry.letter === 'Z') {
    return activeAccent === 'uk' ? 'eh' : 'ii';
  }
  return entry.rhymeGroup;
}

let alphabetAudioPrewarmed = false;

function ensureAlphabetAudioPrewarmed() {
  if (alphabetAudioPrewarmed) return;
  alphabetAudioPrewarmed = true;
  // Pre-warm all 26 short letter sounds in background (3 concurrent) for 0ms MP3 playback
  prefetchEnglishTtsBatch(
    ENGLISH_ALPHABET_ENTRIES.map((e) => e.ttsUs),
    3
  );
}

function speakLetter(entry: AlphabetLetterEntry, slow = false) {
  void speakEnglishInstant(getLetterTts(entry), slow, activeAccent);
}

function speakWordOrPhrase(text: string, slow = false) {
  const clean = text.replace(/\s*\/.*$/, '').trim();
  if (!clean) return;
  void speakEnglishInstant(clean, slow, activeAccent);
}

export function stopAlphabetAutoPlay() {
  if (autoPlayTimer !== null) {
    window.clearTimeout(autoPlayTimer);
    autoPlayTimer = null;
  }
  autoPlayRunning = false;
  autoPlayMode = 'none';
  spellerActiveIdx = -1;
  stopDuckVoiceTts();
  updateAutoPlayButtons();
}

function updateAutoPlayButtons() {
  const gridBtn = document.getElementById('btn-eng-alpha-autoplay');
  if (gridBtn) {
    const isGridPlaying = autoPlayRunning && autoPlayMode === 'grid';
    gridBtn.classList.toggle('eng-btn-rose', isGridPlaying);
    gridBtn.classList.toggle('eng-btn-accent', !isGridPlaying);
    gridBtn.textContent = isGridPlaying ? 'Dừng Đọc A-Z' : 'Đọc Tự Chạy A-Z';
  }
  const spellerStopBtn = document.getElementById('btn-eng-speller-stop');
  if (spellerStopBtn) {
    spellerStopBtn.style.display = autoPlayRunning && autoPlayMode === 'speller' ? 'inline-flex' : 'none';
  }
}

function getFilteredLetters(): AlphabetLetterEntry[] {
  if (activeFilter === 'all') return ENGLISH_ALPHABET_ENTRIES;
  if (activeFilter === 'vowel') {
    return ENGLISH_ALPHABET_ENTRIES.filter((e) => e.kind === 'vowel' || e.kind === 'semivowel');
  }
  if (activeFilter === 'consonant') {
    return ENGLISH_ALPHABET_ENTRIES.filter((e) => e.kind === 'consonant');
  }
  return ENGLISH_ALPHABET_ENTRIES.filter((e) => getEffectiveRhymeGroup(e) === activeFilter);
}

function startGridAutoPlay() {
  if (autoPlayRunning && autoPlayMode === 'grid') {
    stopAlphabetAutoPlay();
    return;
  }
  stopAlphabetAutoPlay();
  const list = getFilteredLetters();
  if (list.length === 0) return;

  autoPlayRunning = true;
  autoPlayMode = 'grid';
  updateAutoPlayButtons();

  let idx = 0;
  const step = () => {
    if (!autoPlayRunning || autoPlayMode !== 'grid') return;
    if (idx >= list.length) {
      stopAlphabetAutoPlay();
      return;
    }
    const entry = list[idx];
    selectedLetter = entry.letter;
    renderAlphabetGridAndInspector();
    speakLetter(entry, false);
    idx++;
    autoPlayTimer = window.setTimeout(step, 1300);
  };
  step();
}

function startSpellerPlayback(mode: 'letters' | 'nato') {
  stopAlphabetAutoPlay();
  const chars = Array.from(spellerInputText.trim().toUpperCase()).filter((ch) => ch !== ' ');
  if (chars.length === 0) return;

  autoPlayRunning = true;
  autoPlayMode = 'speller';
  updateAutoPlayButtons();

  let idx = 0;
  const step = () => {
    if (!autoPlayRunning || autoPlayMode !== 'speller') return;
    if (idx >= chars.length) {
      stopAlphabetAutoPlay();
      renderSpellerCards();
      return;
    }
    spellerActiveIdx = idx;
    renderSpellerCards();
    const ch = chars[idx];
    const entry = getAlphabetEntry(ch);
    const sym = SYMBOL_SPELLING_MAP[ch];
    if (entry) {
      const prompt = mode === 'nato' ? `${getLetterTts(entry)}, as in ${entry.natoWord}` : getLetterTts(entry);
      void speakEnglishInstant(prompt, false, activeAccent);
    } else if (sym) {
      void speakEnglishInstant(sym.tts, false, activeAccent);
    }
    idx++;
    autoPlayTimer = window.setTimeout(step, mode === 'nato' ? 1650 : 1050);
  };
  step();
}

function buildKindLabel(kind: AlphabetLetterEntry['kind']): string {
  if (kind === 'vowel') return 'Nguyên âm';
  if (kind === 'semivowel') return 'Bán N.Â';
  return 'Phụ âm';
}

function renderAlphabetGridAndInspector() {
  const container = document.getElementById('eng-alpha-stage');
  if (!container) return;

  const filtered = getFilteredLetters();
  if (!filtered.some((e) => e.letter === selectedLetter) && filtered.length > 0) {
    selectedLetter = filtered[0].letter;
  }
  const activeEntry = getAlphabetEntry(selectedLetter) || ENGLISH_ALPHABET_ENTRIES[0];
  const activeGroup = getRhymeGroupSpec(getEffectiveRhymeGroup(activeEntry));

  const isRhymeFilterActive =
    activeFilter !== 'all' && activeFilter !== 'vowel' && activeFilter !== 'consonant';
  const showRhymeRow = rhymeFilterExpanded || isRhymeFilterActive;

  const primarySegHtml = [
    `<button class="eng-seg-btn ${activeFilter === 'all' ? 'active' : ''}" data-alpha-filter="all" type="button">Tất cả (26)</button>`,
    `<button class="eng-seg-btn ${activeFilter === 'vowel' ? 'active' : ''}" data-alpha-filter="vowel" type="button">Nguyên âm</button>`,
    `<button class="eng-seg-btn ${activeFilter === 'consonant' ? 'active' : ''}" data-alpha-filter="consonant" type="button">Phụ âm</button>`,
  ].join('');

  const rhymePillsHtml = ALPHABET_RHYME_GROUPS.map((g) => {
    const count = ENGLISH_ALPHABET_ENTRIES.filter((e) => getEffectiveRhymeGroup(e) === g.id).length;
    return `<button class="eng-alpha-pill eng-alpha-rhyme-pill ${activeFilter === g.id ? 'active' : ''}" data-alpha-filter="${g.id}" style="--rhyme-color: ${g.color};" type="button" title="${escHtml(g.descriptionVi)}">
      <span class="eng-alpha-rhyme-dot"></span>
      <span>${escHtml(g.ipa)} (${count})</span>
    </button>`;
  }).join('');

  const activeRhymeSpec = isRhymeFilterActive
    ? getRhymeGroupSpec(activeFilter as AlphabetRhymeGroupId)
    : null;
  const rhymeNoteHtml = activeRhymeSpec
    ? `<div class="eng-alpha-rhyme-banner" style="border-left-color: ${activeRhymeSpec.color};">
        <strong>${escHtml(activeRhymeSpec.label)} (${escHtml(activeRhymeSpec.vietHint)}):</strong>
        <span>${escHtml(activeRhymeSpec.descriptionVi)}</span>
      </div>`
    : '';

  const gridTilesHtml = filtered
    .map((entry) => {
      const grp = getRhymeGroupSpec(getEffectiveRhymeGroup(entry));
      const isSelected = entry.letter === activeEntry.letter;
      const ipa = getLetterIpa(entry);
      const viRead = getLetterViet(entry);
      const kindCls =
        entry.kind === 'vowel'
          ? 'is-vowel'
          : entry.kind === 'semivowel'
            ? 'is-semivowel'
            : 'is-consonant';
      return `
        <button class="eng-alpha-tile eng-alpha-tile-clean ${kindCls} ${isSelected ? 'active' : ''}" data-alpha-letter="${entry.letter}" style="--rhyme-color: ${grp.color};" type="button" title="${entry.letter} ${ipa} — Latinh: ${escHtml(entry.latinIpa)} — NATO: ${escHtml(entry.natoWord)}">
          <div class="eng-alpha-tile-glyph">
            <span class="eng-alpha-upper">${entry.letter}</span>
            <span class="eng-alpha-lower">${entry.lower}</span>
          </div>
          <div class="eng-alpha-tile-ipa">${escHtml(ipa)}</div>
          <div class="eng-alpha-tile-vi">${escHtml(viRead)}</div>
        </button>
      `;
    })
    .join('');

  const phonicsHtml = activeEntry.phonics
    .map(
      (pat) => `
      <div class="eng-alpha-phonics-item">
        <div class="eng-alpha-phonics-head">
          <span class="eng-alpha-phonics-ipa">${escHtml(pat.soundIpa)}</span>
          <span class="eng-alpha-phonics-label">${escHtml(pat.labelVi)}</span>
        </div>
        <div class="eng-alpha-phonics-rule">${escHtml(pat.ruleVi)}</div>
        <div class="eng-alpha-phonics-examples">
          ${pat.examples
            .map(
              (ex) => `
            <button class="eng-alpha-word-chip" data-speak-word="${escHtml(ex.word)}" type="button" title="Nhấn để nghe từ ${escHtml(ex.word)}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
              <strong>${escHtml(ex.word)}</strong>
              <span class="eng-alpha-word-ipa">${escHtml(ex.ipa)}</span>
              <span class="eng-alpha-word-vi">${escHtml(ex.vi)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="eng-alpha-filter-row">
      <div class="eng-dlg-ctrl-group">
        <div class="eng-seg-track">${primarySegHtml}</div>
        <button id="btn-eng-alpha-toggle-rhymes" class="eng-ghost-pill ${showRhymeRow ? 'active' : ''}" type="button" title="Lọc theo 7 nhóm vần đồng âm Cambridge">
          <span>7 Nhóm Vần</span>
          <svg class="eng-dlg-chevron ${showRhymeRow ? 'open' : ''}" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
      </div>
      <button id="btn-eng-alpha-autoplay" class="eng-primary-pill ${autoPlayRunning && autoPlayMode === 'grid' ? 'is-stop' : ''}" type="button" style="flex-shrink: 0;">
        ${autoPlayRunning && autoPlayMode === 'grid' ? 'Dừng Đọc A-Z' : 'Đọc Tự Chạy A-Z'}
      </button>
    </div>
    ${showRhymeRow ? `<div class="eng-alpha-pills-wrap">${rhymePillsHtml}</div>` : ''}
    ${rhymeNoteHtml}

    <div class="eng-alpha-grid">${gridTilesHtml}</div>

    <div class="eng-alpha-inspector" style="--rhyme-color: ${activeGroup.color};">
      <div class="eng-alpha-inspector-head">
        <div class="eng-alpha-hero-badge">
          <span class="eng-alpha-hero-glyph">${activeEntry.letter}${activeEntry.lower}</span>
          <span class="eng-alpha-hero-idx">#${String(activeEntry.index).padStart(2, '0')} / 26</span>
        </div>
        <div class="eng-alpha-hero-meta">
          <div class="eng-alpha-hero-title-row">
            <span class="eng-alpha-hero-ipa">${escHtml(getLetterIpa(activeEntry))}</span>
            <span class="badge eng-alpha-rhyme-badge" style="border-color: ${activeGroup.color}; color: ${activeGroup.color};">${escHtml(activeGroup.label)} • ${escHtml(activeGroup.vietHint)}</span>
            <span class="badge">${buildKindLabel(activeEntry.kind)}</span>
            <span class="badge">NATO: ${escHtml(activeEntry.natoWord)} ${escHtml(activeEntry.natoIpa)}</span>
          </div>
          <div class="eng-alpha-hero-sub">
            Cách đọc chuẩn (${activeAccent === 'us' ? 'Anh-Mỹ US' : 'Anh-Anh UK'}): <strong>${escHtml(getLetterViet(activeEntry))}</strong>
            &nbsp;|&nbsp;
            Tên Latinh cổ điển: <strong>${escHtml(activeEntry.latinName)}</strong> (${escHtml(activeEntry.latinIpa)})
          </div>
        </div>
        <div class="eng-alpha-hero-actions">
          <button id="btn-eng-alpha-speak-norm" class="btn-mini-action eng-btn-accent" type="button">Đọc Chuẩn</button>
          <button id="btn-eng-alpha-speak-slow" class="btn-mini-action" type="button">Chậm 0.7x</button>
          <button id="btn-eng-alpha-speak-nato" class="btn-mini-action eng-btn-green" type="button">Đọc NATO</button>
          <button id="btn-eng-alpha-to-mic" class="btn-mini-action" type="button" title="Đưa từ mẫu sang tab Luyện Nói Mic">Luyện Mic</button>
        </div>
      </div>

      <section class="ec-pair" aria-label="Nghe và so sánh cách phát âm"></section>
      <div class="eng-alpha-compare-grid">
        <div class="eng-alpha-info-card">
          <div class="eng-alpha-card-kicker">1. CHUẨN TIẾNG ANH (US &amp; UK)</div>
          <div class="eng-alpha-us-uk-pair">
            <div><span class="eng-alpha-flag">US (Mỹ)</span> <strong>${escHtml(activeEntry.ipaUs)}</strong> <em>(${escHtml(activeEntry.vietReadUs)})</em></div>
            <div><span class="eng-alpha-flag">UK (Anh)</span> <strong>${escHtml(activeEntry.ipaUk)}</strong> <em>(${escHtml(activeEntry.vietReadUk)})</em></div>
          </div>
          <p class="eng-alpha-card-text">${escHtml(activeGroup.descriptionVi)}</p>
        </div>

        <div class="eng-alpha-info-card">
          <div class="eng-alpha-card-kicker">2. PHÁT ÂM LATINH &amp; ĐỐI CHIẾU</div>
          <div class="eng-alpha-latin-line"><strong>${escHtml(activeEntry.latinName)}</strong> — IPA Latinh: <code>${escHtml(activeEntry.latinIpa)}</code></div>
          <p class="eng-alpha-card-text">${escHtml(activeEntry.latinContrastVi)}</p>
          <p class="eng-alpha-card-origin">${escHtml(activeEntry.latinOriginVi)}</p>
        </div>

        <div class="eng-alpha-info-card">
          <div class="eng-alpha-card-kicker">3. KHẨU HÌNH &amp; BẪY LỖI NGƯỜI VIỆT</div>
          <p class="eng-alpha-card-text"><strong>Khẩu hình:</strong> ${escHtml(activeEntry.mouthTipVi)}</p>
          <div class="eng-alpha-mistake-box">
            <strong>Lỗi hay gặp:</strong> ${escHtml(activeEntry.commonMistakeVi)}
          </div>
        </div>
      </div>

      <div class="eng-alpha-phonics-section">
        <div class="eng-alpha-card-kicker" style="margin-bottom: 8px;">4. PHONICS — CÁCH CHỮ "${activeEntry.letter}" PHÁT ÂM TRONG TỪ VỰNG THỰC TẾ (NHẤN TỪ ĐỂ NGHE)</div>
        <div class="eng-alpha-phonics-list">${phonicsHtml}</div>
      </div>
    </div>
  `;

  document.getElementById('btn-eng-alpha-toggle-rhymes')?.addEventListener('click', () => {
    rhymeFilterExpanded = !rhymeFilterExpanded;
    if (!rhymeFilterExpanded && isRhymeFilterActive) {
      activeFilter = 'all';
    }
    renderAlphabetGridAndInspector();
  });

  // Bind filter pills
  container.querySelectorAll<HTMLButtonElement>('[data-alpha-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAlphabetAutoPlay();
      const val = btn.getAttribute('data-alpha-filter') as AlphabetKindFilter;
      activeFilter = val || 'all';
      renderAlphabetGridAndInspector();
    });
  });

  // Bind grid letter tiles — speak FIRST for 0ms tactile response before DOM repaint
  container.querySelectorAll<HTMLButtonElement>('[data-alpha-letter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (autoPlayRunning) stopAlphabetAutoPlay();
      const lt = btn.getAttribute('data-alpha-letter') || 'A';
      const entry = getAlphabetEntry(lt);
      if (entry) speakLetter(entry, false);
      selectedLetter = lt;
      renderAlphabetGridAndInspector();
    });
  });

  // Bind autoplay button
  document.getElementById('btn-eng-alpha-autoplay')?.addEventListener('click', () => {
    startGridAutoPlay();
  });

  mountContrasts(container.querySelector<HTMLElement>('.ec-pair')!, activeEntry.letter,
    (text, slow)=>{stopAlphabetAutoPlay(); speakWordOrPhrase(text,slow);},
    (text,note)=>hostCallbacks.onPracticeSpeaking?.(text,note),
    ()=>hostCallbacks.onSoundQuiz?.());
  // Bind inspector speech actions
  document.getElementById('btn-eng-alpha-speak-norm')?.addEventListener('click', () => {
    speakLetter(activeEntry, false);
  });
  document.getElementById('btn-eng-alpha-speak-slow')?.addEventListener('click', () => {
    speakLetter(activeEntry, true);
  });
  document.getElementById('btn-eng-alpha-speak-nato')?.addEventListener('click', () => {
    void speakEnglishInstant(`${getLetterTts(activeEntry)}, as in ${activeEntry.natoWord}`, false, activeAccent);
  });
  document.getElementById('btn-eng-alpha-to-mic')?.addEventListener('click', () => {
    const sampleWords = activeEntry.phonics
      .flatMap((p) => p.examples.map((ex) => ex.word))
      .slice(0, 3)
      .join(', ');
    const sentence = `${activeEntry.natoWord}: ${sampleWords}`;
    hostCallbacks.onPracticeSpeaking?.(
      sentence,
      `Luyện chữ ${activeEntry.letter} (${getLetterIpa(activeEntry)}) — ${activeEntry.mouthTipVi}`
    );
  });

  // Bind phonics word chips
  container.querySelectorAll<HTMLButtonElement>('[data-speak-word]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const w = chip.getAttribute('data-speak-word') || '';
      speakWordOrPhrase(w, false);
    });
  });
}

function renderLatinRulesView() {
  const container = document.getElementById('eng-alpha-stage');
  if (!container) return;

  const vowelRowsHtml = LATIN_VOWEL_SHIFT_TABLE.map(
    (row) => `
    <tr>
      <td><strong class="eng-latin-vowel-cell">${row.letter}</strong></td>
      <td><code>${escHtml(row.latinIpa)}</code> <span class="eng-alpha-muted">${escHtml(row.latinReadVi)}</span></td>
      <td>
        <button class="eng-alpha-inline-speak" data-speak-letter="${row.letter}" type="button" title="Nghe tên chữ ${row.letter}">
          <code>${escHtml(row.englishNameIpa)}</code> <span>(${escHtml(row.englishNameVi)})</span>
        </button>
      </td>
      <td>
        <button class="eng-alpha-inline-speak" data-speak-word="${escHtml(row.shortExample.word)}" type="button">
          <code>${escHtml(row.shortSoundIpa)}</code> <strong>${escHtml(row.shortExample.word)}</strong> <span class="eng-alpha-muted">${escHtml(row.shortExample.ipa)}</span>
        </button>
      </td>
      <td>
        <button class="eng-alpha-inline-speak" data-speak-word="${escHtml(row.longExample.word)}" type="button">
          <code>${escHtml(row.longSoundIpa)}</code> <strong>${escHtml(row.longExample.word)}</strong> <span class="eng-alpha-muted">${escHtml(row.longExample.ipa)}</span>
        </button>
      </td>
      <td class="eng-alpha-shift-note">${escHtml(row.shiftNoteVi)}</td>
    </tr>
  `
  ).join('');

  const filteredRules =
    activeRuleCategory === 'all'
      ? LATIN_PHONICS_RULES
      : LATIN_PHONICS_RULES.filter((r) => r.category === activeRuleCategory);

  const ruleCardsHtml = filteredRules
    .map(
      (rule) => `
    <div class="eng-latin-rule-card">
      <div class="eng-latin-rule-head">
        <span class="eng-latin-rule-pattern">${escHtml(rule.pattern)}</span>
        <span class="badge">${escHtml(rule.categoryLabelVi)}</span>
        <span class="eng-latin-rule-ipa">${escHtml(rule.soundsIpa)}</span>
      </div>
      <div class="eng-latin-rule-title">${escHtml(rule.titleVi)}</div>
      <p class="eng-latin-rule-desc">${escHtml(rule.explanationVi)}</p>
      <div class="eng-alpha-phonics-examples">
        ${rule.examples
          .map(
            (ex) => `
          <button class="eng-alpha-word-chip" data-speak-word="${escHtml(ex.word.replace(/\s*\/\s*/g, ', '))}" type="button" title="Nhấn để nghe ví dụ">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
            <strong>${escHtml(ex.word)}</strong>
            <span class="eng-alpha-word-ipa">${escHtml(ex.ipa)}</span>
            <span class="eng-alpha-word-vi">${escHtml(ex.vi)}</span>
          </button>
        `
          )
          .join('')}
      </div>
      <div class="eng-latin-rule-tip"><strong>Mẹo ghi nhớ:</strong> ${escHtml(rule.tipVi)}</div>
    </div>
  `
    )
    .join('');

  const catPills: Array<{ id: LatinRuleCategoryFilter; label: string }> = [
    { id: 'all', label: `Tất cả (${LATIN_PHONICS_RULES.length})` },
    { id: 'latin_root', label: 'Gốc Latinh – Pháp & Magic E' },
    { id: 'digraph', label: 'Tổ hợp phụ âm (CH, TH, GH, R)' },
    { id: 'silent', label: 'Âm Câm Kinh Điển' },
    { id: 'ending', label: 'Hậu Tố & Âm Cuối (-tion, -ed, -es)' },
  ];

  container.innerHTML = `
    <div class="eng-latin-section">
      <div class="eng-latin-section-head">
        <div>
          <div class="eng-alpha-card-kicker">ĐỐI CHIẾU CỐT LÕI: ĐẠI DỊCH CHUYỂN NGUYÊN ÂM (GREAT VOWEL SHIFT)</div>
          <div class="eng-latin-section-sub">Vì sao 5 nguyên âm Latinh A – E – I – O – U đọc gần giống tiếng Việt nhưng sang tên chữ cái Tiếng Anh lại đổi âm hoàn toàn?</div>
        </div>
      </div>
      <div class="eng-latin-table-wrap">
        <table class="eng-latin-table">
          <thead>
            <tr>
              <th>Chữ</th>
              <th>Âm Latinh (giống Việt)</th>
              <th>Tên Tiếng Anh (nhấn nghe)</th>
              <th>Âm Ngắn (đóng)</th>
              <th>Âm Dài (Magic E)</th>
              <th>Lý giải ngữ âm học</th>
            </tr>
          </thead>
          <tbody>${vowelRowsHtml}</tbody>
        </table>
      </div>
    </div>

    <div class="eng-latin-section" style="margin-top: 12px;">
      <div class="eng-alpha-filter-row" style="margin-bottom: 10px;">
        <div class="eng-alpha-pills-wrap">
          ${catPills
            .map(
              (p) =>
                `<button class="eng-alpha-pill ${activeRuleCategory === p.id ? 'active' : ''}" data-latin-cat="${p.id}" type="button">${escHtml(p.label)}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="eng-latin-rules-grid">${ruleCardsHtml}</div>
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-latin-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRuleCategory = (btn.getAttribute('data-latin-cat') as LatinRuleCategoryFilter) || 'all';
      renderLatinRulesView();
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-speak-letter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = getAlphabetEntry(btn.getAttribute('data-speak-letter') || '');
      if (entry) speakLetter(entry, false);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-speak-word]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = btn.getAttribute('data-speak-word') || '';
      if (w) void speakEnglishInstant(w, false, activeAccent);
    });
  });
}

function renderSpellerCards() {
  const wrap = document.getElementById('eng-speller-cards');
  if (!wrap) return;
  const rawChars = Array.from(spellerInputText.trim().toUpperCase());
  const nonSpaceChars = rawChars.filter((c) => c !== ' ');

  if (nonSpaceChars.length === 0) {
    wrap.innerHTML = `<div class="eng-speller-empty">Nhập tên riêng, từ tiếng Anh, mã số hoặc địa chỉ email để phân tích cách đánh vần chuẩn IPA, Latinh và mã NATO Hàng không.</div>`;
    return;
  }

  let nonSpaceIdx = 0;
  wrap.innerHTML = rawChars
    .map((ch) => {
      if (ch === ' ') {
        return `<div class="eng-speller-space">SPACE</div>`;
      }
      const myIdx = nonSpaceIdx++;
      const isPlaying = autoPlayRunning && autoPlayMode === 'speller' && spellerActiveIdx === myIdx;
      const entry = getAlphabetEntry(ch);
      if (entry) {
        const grp = getRhymeGroupSpec(getEffectiveRhymeGroup(entry));
        return `
          <button class="eng-speller-card ${isPlaying ? 'playing' : ''}" data-speller-letter="${entry.letter}" style="--rhyme-color: ${grp.color};" type="button" title="Nhấn để nghe đánh vần chữ ${entry.letter}">
            <div class="eng-speller-char">${entry.letter}</div>
            <div class="eng-speller-ipa">${escHtml(getLetterIpa(entry))}</div>
            <div class="eng-speller-vi">${escHtml(getLetterViet(entry))}</div>
            <div class="eng-speller-latin">Lat: ${escHtml(entry.latinIpa.split(' ')[0])}</div>
            <div class="eng-speller-nato">${escHtml(entry.natoWord)}</div>
          </button>
        `;
      }
      const sym = SYMBOL_SPELLING_MAP[ch];
      if (sym) {
        return `
          <button class="eng-speller-card is-symbol ${isPlaying ? 'playing' : ''}" data-speller-tts="${escHtml(sym.tts)}" type="button" title="Nhấn để nghe ký tự ${escHtml(sym.label)}">
            <div class="eng-speller-char">${escHtml(ch)}</div>
            <div class="eng-speller-ipa">${escHtml(sym.ipa)}</div>
            <div class="eng-speller-vi">${escHtml(sym.vi)}</div>
            <div class="eng-speller-nato">${escHtml(sym.label)}</div>
          </button>
        `;
      }
      return `
        <div class="eng-speller-card is-symbol">
          <div class="eng-speller-char">${escHtml(ch)}</div>
          <div class="eng-speller-vi">Ký tự khác</div>
        </div>
      `;
    })
    .join('');

  wrap.querySelectorAll<HTMLButtonElement>('[data-speller-letter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = getAlphabetEntry(btn.getAttribute('data-speller-letter') || '');
      if (entry) speakLetter(entry, false);
    });
  });

  wrap.querySelectorAll<HTMLButtonElement>('[data-speller-tts]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tts = btn.getAttribute('data-speller-tts') || '';
      if (tts) void speakEnglishInstant(tts, false, activeAccent);
    });
  });
}

function renderSpellerView() {
  const container = document.getElementById('eng-alpha-stage');
  if (!container) return;

  const presets = ['NGUYEN@GMAIL.COM', 'VIETNAM', 'HTTPS://AI', 'JAVASCRIPT', 'IELTS-2026'];

  container.innerHTML = `
    <div class="eng-speller-box">
      <div class="eng-alpha-card-kicker" style="margin-bottom: 6px;">CÔNG CỤ ĐÁNH VẦN TÊN, EMAIL &amp; MÃ NATO QUỐC TẾ (CHUẨN PHỎNG VẤN / IELTS LISTENING)</div>
      <div class="eng-speller-input-row">
        <input id="eng-speller-input" class="dash-input" type="text" value="${escHtml(spellerInputText)}" placeholder="Nhập tên riêng, từ vựng, email hoặc mã (vd: NGUYEN@GMAIL.COM)..." style="flex: 1;" autocomplete="off" />
        <button id="btn-eng-speller-play" class="btn-mini-action eng-btn-accent" type="button">Đọc Từng Chữ</button>
        <button id="btn-eng-speller-nato" class="btn-mini-action eng-btn-green" type="button">Đọc Kiểu NATO</button>
        <button id="btn-eng-speller-stop" class="btn-mini-action eng-btn-rose" type="button" style="display: none;">Dừng</button>
      </div>
      <div class="eng-speller-presets">
        <span class="eng-alpha-muted" style="font-size: 11px;">Thử nhanh:</span>
        ${presets
          .map(
            (p) =>
              `<button class="eng-alpha-pill" data-speller-preset="${escHtml(p)}" type="button">${escHtml(p)}</button>`
          )
          .join('')}
      </div>
      <div id="eng-speller-cards" class="eng-speller-cards"></div>
    </div>
  `;

  const inputEl = document.getElementById('eng-speller-input') as HTMLInputElement | null;
  inputEl?.addEventListener('input', () => {
    stopAlphabetAutoPlay();
    spellerInputText = inputEl.value;
    renderSpellerCards();
  });

  document.getElementById('btn-eng-speller-play')?.addEventListener('click', () => {
    startSpellerPlayback('letters');
  });
  document.getElementById('btn-eng-speller-nato')?.addEventListener('click', () => {
    startSpellerPlayback('nato');
  });
  document.getElementById('btn-eng-speller-stop')?.addEventListener('click', () => {
    stopAlphabetAutoPlay();
    renderSpellerCards();
  });

  container.querySelectorAll<HTMLButtonElement>('[data-speller-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAlphabetAutoPlay();
      spellerInputText = btn.getAttribute('data-speller-preset') || '';
      if (inputEl) inputEl.value = spellerInputText;
      renderSpellerCards();
    });
  });

  renderSpellerCards();
  updateAutoPlayButtons();
}

function pickNextDrillQuestion(autoSpeak = true) {
  let pool: AlphabetLetterEntry[];
  if (drillClusterIdx >= 0 && drillClusterIdx < CONFUSABLE_LETTER_GROUPS.length) {
    const allowed = new Set(CONFUSABLE_LETTER_GROUPS[drillClusterIdx].letters);
    pool = ENGLISH_ALPHABET_ENTRIES.filter((e) => allowed.has(e.letter));
  } else {
    pool = ENGLISH_ALPHABET_ENTRIES;
  }

  // Avoid picking the exact same target twice in a row when pool > 1
  const candidates = pool.length > 1 && drillTarget ? pool.filter((e) => e.letter !== drillTarget?.letter) : pool;
  const target = candidates[Math.floor(Math.random() * candidates.length)] || ENGLISH_ALPHABET_ENTRIES[0];

  // Pick 3 distractors prioritizing the same confusable cluster or same rhyme group
  const sameRhyme = ENGLISH_ALPHABET_ENTRIES.filter(
    (e) => e.letter !== target.letter && getEffectiveRhymeGroup(e) === getEffectiveRhymeGroup(target)
  );
  const restPool = pool.filter((e) => e.letter !== target.letter);
  const combinedDistractors = [...restPool, ...sameRhyme, ...ENGLISH_ALPHABET_ENTRIES.filter((e) => e.letter !== target.letter)];
  const uniqueDistractors: AlphabetLetterEntry[] = [];
  const used = new Set<string>([target.letter]);
  for (const item of combinedDistractors) {
    if (!used.has(item.letter)) {
      used.add(item.letter);
      uniqueDistractors.push(item);
    }
    if (uniqueDistractors.length >= 6) break;
  }
  uniqueDistractors.sort(() => Math.random() - 0.5);
  const choices = [target, ...uniqueDistractors.slice(0, 3)].sort(() => Math.random() - 0.5);

  drillTarget = target;
  drillChoices = choices;
  drillAnswered = false;
  renderDrillView();
  if (autoSpeak) {
    speakLetter(target, false);
  }
}

function renderDrillView(feedbackHtml = '') {
  const container = document.getElementById('eng-alpha-stage');
  if (!container) return;

  if (!drillTarget) {
    pickNextDrillQuestion(false);
    return;
  }

  const activeCluster = drillClusterIdx >= 0 ? CONFUSABLE_LETTER_GROUPS[drillClusterIdx] : null;

  const clusterPillsHtml = [
    `<button class="eng-alpha-pill ${drillClusterIdx === -1 ? 'active' : ''}" data-drill-cluster="-1" type="button">Toàn bộ A – Z (26)</button>`,
    ...CONFUSABLE_LETTER_GROUPS.map(
      (g, i) =>
        `<button class="eng-alpha-pill ${drillClusterIdx === i ? 'active' : ''}" data-drill-cluster="${i}" type="button">${escHtml(g.label)}</button>`
    ),
  ].join('');

  const choiceBtnsHtml = drillChoices
    .map((ch) => {
      let stateCls = '';
      if (drillAnswered) {
        if (ch.letter === drillTarget?.letter) stateCls = 'is-correct';
        else stateCls = 'is-muted';
      }
      return `
        <button class="eng-drill-choice-btn ${stateCls}" data-drill-choice="${ch.letter}" type="button" ${drillAnswered ? 'disabled' : ''}>
          <span class="eng-drill-choice-glyph">${ch.letter} ${ch.lower}</span>
          ${drillAnswered ? `<span class="eng-drill-choice-ipa">${escHtml(getLetterIpa(ch))} • ${escHtml(getLetterViet(ch))}</span>` : '<span class="eng-drill-choice-hint">Chọn đáp án</span>'}
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="eng-drill-box">
      <div class="eng-alpha-filter-row" style="margin-bottom: 10px;">
        <div class="eng-alpha-pills-wrap">${clusterPillsHtml}</div>
        <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
          <span class="badge">Điểm: ${drillCorrect}/${drillTotal}</span>
          <span class="badge eng-kpi-pill">Chuỗi: ${drillStreak}</span>
        </div>
      </div>

      ${activeCluster ? `<div class="eng-alpha-rhyme-banner" style="border-left-color: var(--eng-accent);"><strong>Mẹo phân biệt ${escHtml(activeCluster.label)}:</strong> <span>${escHtml(activeCluster.tipVi)}</span></div>` : ''}

      <div class="eng-drill-stage">
        <div class="eng-drill-prompt">Nghe phát âm chữ cái (${activeAccent === 'us' ? 'Giọng Mỹ US' : 'Giọng Anh UK'}) rồi chọn đúng chữ vừa nghe:</div>
        <div class="eng-drill-audio-row">
          <button id="btn-eng-drill-listen" class="studio-btn-primary" type="button" style="width: auto; padding: 8px 18px;">Nghe Chữ Cái</button>
          <button id="btn-eng-drill-slow" class="btn-mini-action" type="button">Nghe Chậm 0.7x</button>
          <button id="btn-eng-drill-nato" class="btn-mini-action eng-btn-green" type="button">Gợi Ý NATO</button>
          <button id="btn-eng-drill-next" class="btn-mini-action eng-btn-accent" type="button">Câu Tiếp Theo</button>
        </div>

        <div class="eng-drill-choices-grid">${choiceBtnsHtml}</div>
        ${feedbackHtml ? `<div class="eng-drill-feedback">${feedbackHtml}</div>` : ''}
      </div>
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-drill-cluster]').forEach((btn) => {
    btn.addEventListener('click', () => {
      drillClusterIdx = Number(btn.getAttribute('data-drill-cluster') ?? '-1');
      pickNextDrillQuestion(true);
    });
  });

  document.getElementById('btn-eng-drill-listen')?.addEventListener('click', () => {
    if (drillTarget) speakLetter(drillTarget, false);
  });
  document.getElementById('btn-eng-drill-slow')?.addEventListener('click', () => {
    if (drillTarget) speakLetter(drillTarget, true);
  });
  document.getElementById('btn-eng-drill-nato')?.addEventListener('click', () => {
    if (drillTarget) {
      void speakEnglishInstant(`As in ${drillTarget.natoWord}`, false, activeAccent);
    }
  });
  document.getElementById('btn-eng-drill-next')?.addEventListener('click', () => {
    pickNextDrillQuestion(true);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-drill-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (drillAnswered || !drillTarget) return;
      const picked = btn.getAttribute('data-drill-choice') || '';
      const isHit = picked === drillTarget.letter;
      drillAnswered = true;
      drillTotal++;
      if (isHit) {
        drillCorrect++;
        drillStreak++;
      } else {
        drillStreak = 0;
      }
      const pickedEntry = getAlphabetEntry(picked);
      const fb = isHit
        ? `<div class="eng-drill-fb-ok">[CHÍNH XÁC] Chữ <strong>${drillTarget.letter}</strong> đọc là <code>${escHtml(getLetterIpa(drillTarget))}</code> (${escHtml(getLetterViet(drillTarget))}) — NATO: <strong>${escHtml(drillTarget.natoWord)}</strong>. ${escHtml(drillTarget.latinContrastVi)}</div>`
        : `<div class="eng-drill-fb-miss">[CHƯA ĐÚNG] Bạn chọn <strong>${escHtml(picked)}</strong> (${escHtml(pickedEntry ? getLetterIpa(pickedEntry) : '')}), nhưng đáp án là <strong>${drillTarget.letter}</strong> <code>${escHtml(getLetterIpa(drillTarget))}</code> (${escHtml(getLetterViet(drillTarget))}) — NATO: <strong>${escHtml(drillTarget.natoWord)}</strong>. Mẹo: ${escHtml(drillTarget.mouthTipVi)}</div>`;
      renderDrillView(fb);
    });
  });
}

function renderActiveSubView() {
  document.querySelectorAll('#eng-pane-alphabet [data-alpha-subtab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-alpha-subtab') === activeSubView);
  });
  document.querySelectorAll('#eng-pane-alphabet [data-alpha-accent]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-alpha-accent') === activeAccent);
  });

  if (activeSubView === 'grid') {
    renderAlphabetGridAndInspector();
  } else if (activeSubView === 'latin') {
    renderLatinRulesView();
  } else if (activeSubView === 'speller') {
    renderSpellerView();
  } else if (activeSubView === 'drill') {
    renderDrillView();
  }
}

export function initAlphabetLatinTab(host: AlphabetTabHost) {
  hostCallbacks = host;
  if (initialized) return;
  const pane = document.getElementById('eng-pane-alphabet');
  if (!pane) return;
  initialized = true;

  pane.innerHTML = `
    <div class="eng-alpha-toolbar">
      <div class="eng-alpha-subtabs">
        <button class="eng-alpha-subtab active" data-alpha-subtab="grid" type="button">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>
          <span>26 Chữ Cái A–Z</span>
        </button>
        <button class="eng-alpha-subtab" data-alpha-subtab="latin" type="button">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
          <span>Latinh &amp; 12 Quy Tắc Ghép</span>
        </button>
        <button class="eng-alpha-subtab" data-alpha-subtab="speller" type="button">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="9" y1="20" x2="15" y2="20"></line><line x1="12" y1="4" x2="12" y2="20"></line></svg>
          <span>Đánh Vần Tên &amp; NATO</span>
        </button>
        <button class="eng-alpha-subtab" data-alpha-subtab="drill" type="button">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
          <span>Luyện Nghe Phân Biệt</span>
        </button>
      </div>

      <div class="eng-alpha-accent-switch" title="Chuyển giọng chuẩn Anh-Mỹ (US) hoặc Anh-Anh (UK)">
        <button class="eng-alpha-accent-btn active" data-alpha-accent="us" type="button">US (Mỹ)</button>
        <button class="eng-alpha-accent-btn" data-alpha-accent="uk" type="button">UK (Anh)</button>
      </div>
    </div>

    <div id="eng-alpha-stage" class="eng-alpha-stage"></div>
  `;

  pane.querySelectorAll<HTMLButtonElement>('[data-alpha-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAlphabetAutoPlay();
      activeSubView = (btn.getAttribute('data-alpha-subtab') as AlphabetSubView) || 'grid';
      renderActiveSubView();
    });
  });

  pane.querySelectorAll<HTMLButtonElement>('[data-alpha-accent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAlphabetAutoPlay();
      activeAccent = (btn.getAttribute('data-alpha-accent') as AlphabetAccent) || 'us';
      renderActiveSubView();
    });
  });

  renderActiveSubView();
}

export function refreshAlphabetLatinTab() {
  ensureAlphabetAudioPrewarmed();
  if (!initialized) {
    initAlphabetLatinTab(hostCallbacks);
    return;
  }
  renderActiveSubView();
}
