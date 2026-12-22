/**
 * Interactive English Reference Hub UI Controller ("Tra Cứu Nhanh").
 * Sub-tabs:
 *   1. Động Từ Bất Quy Tắc (125+ verbs, pattern filters, trap filter, TTS V1-V2-V3, Interactive V2/V3 Drill)
 *   2. Cụm Động Từ (56 Phrasal Verbs, root verb filter, formal synonyms, TTS & Shadowing)
 *   3. Cấu Tạo Từ & Word Family (14 Affix rules + 32 High-Frequency Exam Word Families)
 *   4. Collocations · Giới Từ Cố Định · Từ Nối Học Thuật IELTS
 * Strictly zero emojis.
 */

import {
  ACADEMIC_LINKERS_REF,
  COLLOCATIONS_REF,
  DEPENDENT_PREP_REF,
  IRREGULAR_VERBS,
  PHRASAL_VERBS_REF,
  WORD_FAMILIES_REF,
  WORD_FORMATION_AFFIXES,
  type IrregularPattern,
  type IrregularVerbItem,
} from './referenceTables';
import {
  ACADEMIC_LINKER_IPA,
  COLLOCATION_IPA,
  DEP_PREP_IPA,
  IRREGULAR_VERB_IPA,
  PHRASAL_VERB_IPA,
  WORD_FAMILY_IPA,
} from './referencePhonetics';
import { speakEnglishTts } from '../voiceTts';

type RefSubTab = 'irregular' | 'phrasal' | 'wordform' | 'colloc';
type IrregularFilter = 'all' | IrregularPattern | 'traps';

export interface ReferenceHubDeps {
  onPracticeSpeaking?: (sentenceEn: string, noteVi: string) => void;
}

let activeSubTab: RefSubTab = 'irregular';
let refQuery = '';
let irregularFilter: IrregularFilter = 'all';
let phrasalRootFilter = 'all';
let collocVerbFilter = 'all';

// Interactive Irregular Verb V2/V3 Quick Drill state
let drillOpen = false;
let drillVerb: IrregularVerbItem = IRREGULAR_VERBS[6] || IRREGULAR_VERBS[0]; // begin
let drillScore = 0;
let drillTotal = 0;
let drillStreak = 0;
let drillLastFeedback: { ok: boolean; text: string } | null = null;
let drillV2Input = '';
let drillV3Input = '';

function esc(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeVerbToken(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchesVerbForm(userInput: string, expected: string): boolean {
  const norm = normalizeVerbToken(userInput);
  if (!norm) return false;
  const expNorm = normalizeVerbToken(expected);
  if (norm === expNorm) return true;
  const alts = expNorm.split('/').map((s) => s.trim()).filter(Boolean);
  return alts.includes(norm);
}

function pickNextDrillVerb(): void {
  const pool =
    irregularFilter === 'all'
      ? IRREGULAR_VERBS
      : irregularFilter === 'traps'
      ? IRREGULAR_VERBS.filter((v) => Boolean(v.trapVi))
      : IRREGULAR_VERBS.filter((v) => v.pattern === irregularFilter);
  const src = pool.length > 0 ? pool : IRREGULAR_VERBS;
  let next = src[Math.floor(Math.random() * src.length)];
  if (src.length > 1 && next.v1 === drillVerb.v1) {
    next = src[(src.indexOf(next) + 1) % src.length];
  }
  drillVerb = next;
  drillV2Input = '';
  drillV3Input = '';
  drillLastFeedback = null;
}

function renderIrregularTab(): string {
  const q = refQuery.trim().toLowerCase();
  const filtered = IRREGULAR_VERBS.filter((v) => {
    if (irregularFilter === 'traps' && !v.trapVi) return false;
    if (
      irregularFilter !== 'all' &&
      irregularFilter !== 'traps' &&
      v.pattern !== irregularFilter
    ) {
      return false;
    }
    if (!q) return true;
    return `${v.v1} ${v.v2} ${v.v3} ${v.meaningVi} ${v.trapVi || ''}`.toLowerCase().includes(q);
  });

  const filterPills: Array<{ id: IrregularFilter; label: string }> = [
    { id: 'all', label: `Tất Cả (${IRREGULAR_VERBS.length})` },
    { id: 'AAA', label: 'AAA (3 cột giống nhau)' },
    { id: 'ABB', label: 'ABB (V2 = V3)' },
    { id: 'ABC', label: 'ABC (Khác cả 3)' },
    { id: 'ABA', label: 'ABA (V1 = V3)' },
    { id: 'AAB', label: 'AAB (V1 = V2)' },
    { id: 'traps', label: 'Bẫy Dễ Nhầm Thi' },
  ];

  const drillCardHtml = drillOpen
    ? `
      <div class="eng-ref-drill-card">
        <div class="eng-tl-mode-row">
          <div>
            <span class="eng-gr-sec-title" style="margin:0;">KIỂM TRA NHANH V2 &amp; V3 ĐỘNG TỪ BẤT QUY TẮC</span>
            <div style="font-size:11px; opacity:0.78; margin-top:2px;">Điểm: <strong>${drillScore}/${drillTotal}</strong> • Chuỗi đúng: <strong>${drillStreak}</strong></div>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="btn-mini-action" type="button" id="btn-ref-drill-next">Đổi Động Từ</button>
            <button class="btn-mini-action" type="button" id="btn-ref-drill-close">Ẩn Kiểm Tra</button>
          </div>
        </div>
        <div class="eng-ref-drill-target">
          <span class="eng-ref-v1-big">${esc(drillVerb.v1)}</span>
          ${IRREGULAR_VERB_IPA[drillVerb.v1]?.[0] ? `<span class="eng-ref-ipa">${esc(IRREGULAR_VERB_IPA[drillVerb.v1][0])}</span>` : ''}
          <span class="eng-ref-pat-badge pat-${drillVerb.pattern.toLowerCase()}">${drillVerb.pattern}</span>
          <span style="font-size:12.5px;">${esc(drillVerb.meaningVi)}</span>
        </div>
        <div class="eng-ref-drill-inputs">
          <input id="inp-ref-drill-v2" class="dash-input" type="text" value="${esc(drillV2Input)}" placeholder="Nhập V2 (Past Simple)..." autocomplete="off" />
          <input id="inp-ref-drill-v3" class="dash-input" type="text" value="${esc(drillV3Input)}" placeholder="Nhập V3 (Past Participle)..." autocomplete="off" />
          <button class="btn-mini-action eng-btn-green" type="button" id="btn-ref-drill-check">Kiểm Tra</button>
        </div>
        ${
          drillLastFeedback
            ? `<div class="eng-gr-drill-fb ${drillLastFeedback.ok ? 'ok' : 'err'}" style="margin-top:7px;">${esc(drillLastFeedback.text)}</div>`
            : ''
        }
      </div>
    `
    : '';

  const rowsHtml =
    filtered.length === 0
      ? `<tr><td colspan="6" style="text-align:center; padding:14px; opacity:0.7;">Không có động từ bất quy tắc nào khớp bộ lọc.</td></tr>`
      : filtered
          .map((v) => {
            const speakSeq = `${v.v1}, ${v.v2.replace('/', ', ')}, ${v.v3.replace('/', ', ')}`;
            const ipaTriple = IRREGULAR_VERB_IPA[v.v1];
            return `
              <tr>
                <td>
                  <div class="eng-ref-word-ipa"><strong>${esc(v.v1)}</strong>${ipaTriple?.[0] ? `<span class="eng-ref-ipa">${esc(ipaTriple[0])}</span>` : ''}</div>
                </td>
                <td class="eng-ref-v2">
                  <div class="eng-ref-word-ipa"><span>${esc(v.v2)}</span>${ipaTriple?.[1] ? `<span class="eng-ref-ipa">${esc(ipaTriple[1])}</span>` : ''}</div>
                </td>
                <td class="eng-ref-v3">
                  <div class="eng-ref-word-ipa"><span>${esc(v.v3)}</span>${ipaTriple?.[2] ? `<span class="eng-ref-ipa">${esc(ipaTriple[2])}</span>` : ''}</div>
                </td>
                <td><span class="eng-ref-pat-badge pat-${v.pattern.toLowerCase()}">${v.pattern}</span></td>
                <td>
                  <div>${esc(v.meaningVi)}</div>
                  ${v.trapVi ? `<div class="eng-ref-trap-note">[Bẫy] ${esc(v.trapVi)}</div>` : ''}
                </td>
                <td style="white-space:nowrap;">
                  <button class="btn-mini-action" type="button" data-ref-speak="${esc(speakSeq)}" title="Nghe đọc V1 - V2 - V3">Nghe</button>
                </td>
              </tr>
            `;
          })
          .join('');

  return `
    <div class="eng-ref-toolbar">
      <div class="eng-ref-pills">
        ${filterPills
          .map(
            (p) =>
              `<button class="eng-gr-rm-track-btn${irregularFilter === p.id ? ' active' : ''}" type="button" data-ref-irreg="${p.id}">${esc(p.label)}</button>`
          )
          .join('')}
      </div>
      <button class="btn-mini-action eng-btn-accent" type="button" id="btn-ref-toggle-drill">${drillOpen ? 'Đang Mở Kiểm Tra V2/V3' : 'Tự Kiểm Tra V2/V3'}</button>
    </div>
    ${drillCardHtml}
    <div class="eng-ref-count-line">Hiển thị <strong>${filtered.length}/${IRREGULAR_VERBS.length}</strong> động từ bất quy tắc (mẹo: học theo nhóm quy luật AAA / ABB / ABC giúp nhớ nhanh gấp 3 lần).</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>V1 (Nguyên thể)</th>
            <th>V2 (Quá khứ)</th>
            <th>V3 (Phân từ 2)</th>
            <th>Nhóm</th>
            <th>Nghĩa Tiếng Việt &amp; Bẫy Thi</th>
            <th>Âm thanh</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderPhrasalTab(): string {
  const roots = ['all', 'break', 'bring', 'call', 'carry', 'come', 'cut', 'get', 'give', 'go', 'look', 'make', 'put', 'run', 'set', 'take', 'turn', 'other'];
  const q = refQuery.trim().toLowerCase();
  const filtered = PHRASAL_VERBS_REF.filter((p) => {
    if (phrasalRootFilter !== 'all' && p.root !== phrasalRootFilter) return false;
    if (!q) return true;
    return `${p.phrase} ${p.meaningVi} ${p.synonymEn} ${p.exampleEn}`.toLowerCase().includes(q);
  });

  const pillsHtml = roots
    .map(
      (r) =>
        `<button class="eng-gr-rm-track-btn${phrasalRootFilter === r ? ' active' : ''}" type="button" data-ref-proot="${r}">${r === 'all' ? `Tất Cả (${PHRASAL_VERBS_REF.length})` : r === 'other' ? 'Khác' : r}</button>`
    )
    .join('');

  const rowsHtml =
    filtered.length === 0
      ? `<tr><td colspan="5" style="text-align:center; padding:14px; opacity:0.7;">Không tìm thấy cụm động từ khớp từ khóa.</td></tr>`
      : filtered
          .map(
            (p) => {
              const pvIpa = PHRASAL_VERB_IPA[p.phrase] || '';
              return `
            <tr>
              <td>
                <div class="eng-ref-word-ipa"><strong>${esc(p.phrase)}</strong>${pvIpa ? `<span class="eng-ref-ipa">${esc(pvIpa)}</span>` : ''}</div>
                <div class="eng-ref-sub-note">${p.separable ? 'Tách được (V + O + Adv)' : 'Không tách'} • ${esc(p.level)}</div>
              </td>
              <td><span class="eng-ref-syn">${esc(p.synonymEn)}</span></td>
              <td>${esc(p.meaningVi)}</td>
              <td>${esc(p.exampleEn)}</td>
              <td style="white-space:nowrap;">
                <button class="btn-mini-action" type="button" data-ref-speak="${esc(p.exampleEn)}">Nghe</button>
                <button class="btn-mini-action eng-gr-shadow-btn" type="button" data-ref-shadow-en="${esc(p.exampleEn)}" data-ref-shadow-vi="${esc(p.phrase)} = ${esc(p.meaningVi)}">Nói</button>
              </td>
            </tr>
          `;
            }
          )
          .join('');

  return `
    <div class="eng-ref-pills" style="margin-bottom:8px;">${pillsHtml}</div>
    <div class="eng-ref-count-line">Hiển thị <strong>${filtered.length}/${PHRASAL_VERBS_REF.length}</strong> cụm động từ cốt lõi kèm từ đồng nghĩa học thuật (Synonym IELTS/TOEIC).</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>Cụm Động Từ</th>
            <th>Đồng Nghĩa Học Thuật</th>
            <th>Nghĩa Tiếng Việt</th>
            <th>Câu Ví Dụ</th>
            <th>Luyện</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderWordFormTab(): string {
  const q = refQuery.trim().toLowerCase();
  const affixes = WORD_FORMATION_AFFIXES.filter(
    (a) => !q || `${a.affix} ${a.kind} ${a.meaningVi} ${a.examples}`.toLowerCase().includes(q)
  );
  const families = WORD_FAMILIES_REF.filter(
    (f) => !q || `${f.verb} ${f.noun} ${f.adjective} ${f.adverb} ${f.meaningVi}`.toLowerCase().includes(q)
  );

  const kindLabel: Record<string, string> = {
    prefix: 'Tiền tố',
    noun: 'Hậu tố Danh từ',
    verb: 'Hậu tố Động từ',
    adj: 'Hậu tố Tính từ',
    adv: 'Hậu tố Trạng từ',
  };

  return `
    <div class="eng-gr-sec-title">1. BẢNG NHẬN DIỆN TIỀN TỐ &amp; HẬU TỐ CẤU TẠO TỪ (${affixes.length})</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap" style="margin-bottom:12px;">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>Tiền Tố / Hậu Tố</th>
            <th>Loại</th>
            <th>Chức Năng &amp; Ý Nghĩa</th>
            <th>Ví Dụ Chuẩn</th>
          </tr>
        </thead>
        <tbody>
          ${affixes
            .map(
              (a) => `
              <tr>
                <td><strong>${esc(a.affix)}</strong></td>
                <td><span class="eng-ref-pat-badge pat-abb">${esc(kindLabel[a.kind] || a.kind)}</span></td>
                <td>${esc(a.meaningVi)}</td>
                <td>${esc(a.examples)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    </div>
    <div class="eng-gr-sec-title">2. 32 BỘ GIA ĐÌNH TỪ (WORD FAMILIES) HAY RA ĐỀ THI NHẤT (${families.length})</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>Động Từ (Verb)</th>
            <th>Danh Từ (Noun)</th>
            <th>Tính Từ (Adjective)</th>
            <th>Trạng Từ (Adverb)</th>
            <th>Nghĩa Cốt Lõi</th>
          </tr>
        </thead>
        <tbody>
          ${families
            .map((f) => {
              const wfIpa = WORD_FAMILY_IPA[f.verb];
              return `
              <tr>
                <td><div class="eng-ref-word-ipa"><strong>${esc(f.verb)}</strong>${wfIpa?.[0] ? `<span class="eng-ref-ipa">${esc(wfIpa[0])}</span>` : ''}</div></td>
                <td><div class="eng-ref-word-ipa"><span>${esc(f.noun)}</span>${wfIpa?.[1] ? `<span class="eng-ref-ipa">${esc(wfIpa[1])}</span>` : ''}</div></td>
                <td class="eng-ref-v2"><div class="eng-ref-word-ipa"><span>${esc(f.adjective)}</span>${wfIpa?.[2] ? `<span class="eng-ref-ipa">${esc(wfIpa[2])}</span>` : ''}</div></td>
                <td class="eng-ref-v3"><div class="eng-ref-word-ipa"><span>${esc(f.adverb)}</span>${wfIpa?.[3] ? `<span class="eng-ref-ipa">${esc(wfIpa[3])}</span>` : ''}</div></td>
                <td>${esc(f.meaningVi)}</td>
              </tr>
            `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderCollocTab(): string {
  const verbs = ['all', 'MAKE', 'DO', 'TAKE', 'HAVE', 'PAY', 'KEEP', 'CATCH', 'BREAK', 'SET'];
  const q = refQuery.trim().toLowerCase();

  const collocs = COLLOCATIONS_REF.filter((c) => {
    if (collocVerbFilter !== 'all' && c.verb !== collocVerbFilter) return false;
    if (!q) return true;
    return `${c.verb} ${c.phrase} ${c.meaningVi} ${c.trapVi || ''}`.toLowerCase().includes(q);
  });
  const preps = DEPENDENT_PREP_REF.filter(
    (p) => !q || `${p.expression} ${p.prep} ${p.meaningVi} ${p.exampleEn}`.toLowerCase().includes(q)
  );
  const linkers = ACADEMIC_LINKERS_REF.filter(
    (l) => !q || `${l.group} ${l.connectors} ${l.meaningVi} ${l.exampleEn}`.toLowerCase().includes(q)
  );

  const verbPills = verbs
    .map(
      (v) =>
        `<button class="eng-gr-rm-track-btn${collocVerbFilter === v ? ' active' : ''}" type="button" data-ref-cverb="${v}">${v === 'all' ? 'Tất Cả Động Từ' : v}</button>`
    )
    .join('');

  return `
    <div class="eng-gr-sec-title">1. BẢNG COLLOCATIONS KINH ĐIỂN (MAKE · DO · TAKE · HAVE · PAY · KEEP)</div>
    <div class="eng-ref-pills" style="margin-bottom:8px;">${verbPills}</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap" style="margin-bottom:12px;">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>Động Từ</th>
            <th>Cụm Collocation Chuẩn</th>
            <th>Nghĩa Tiếng Việt &amp; Bẫy</th>
          </tr>
        </thead>
        <tbody>
          ${collocs
            .map((c) => {
              const cIpa = COLLOCATION_IPA[c.phrase] || '';
              return `
              <tr>
                <td><span class="eng-ref-pat-badge pat-abc">${esc(c.verb)}</span></td>
                <td>
                  <div class="eng-ref-word-ipa"><strong>${esc(c.phrase)}</strong>${cIpa ? `<span class="eng-ref-ipa">${esc(cIpa)}</span>` : ''}</div>
                </td>
                <td>
                  <div>${esc(c.meaningVi)}</div>
                  ${c.trapVi ? `<div class="eng-ref-trap-note">[Bẫy] ${esc(c.trapVi)}</div>` : ''}
                </td>
              </tr>
            `;
            })
            .join('')}
        </tbody>
      </table>
    </div>

    <div class="eng-gr-sec-title">2. TÍNH TỪ &amp; ĐỘNG TỪ + GIỚI TỪ CỐ ĐỊNH (${preps.length})</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap" style="margin-bottom:12px;">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>Nhóm Từ</th>
            <th>Giới Từ</th>
            <th>Nghĩa &amp; Câu Ví Dụ</th>
            <th>Nghe</th>
          </tr>
        </thead>
        <tbody>
          ${preps
            .map((p) => {
              const pIpa = DEP_PREP_IPA[p.expression] || '';
              return `
              <tr>
                <td>
                  <div class="eng-ref-word-ipa"><strong>${esc(p.expression)}</strong>${pIpa ? `<span class="eng-ref-ipa">${esc(pIpa)}</span>` : ''}</div>
                </td>
                <td><span class="eng-ref-pat-badge pat-aaa">${esc(p.prep)}</span></td>
                <td>
                  <div>${esc(p.meaningVi)}</div>
                  <div class="eng-ref-sub-note">${esc(p.exampleEn)}</div>
                </td>
                <td><button class="btn-mini-action" type="button" data-ref-speak="${esc(p.exampleEn)}">Nghe</button></td>
              </tr>
            `;
            })
            .join('')}
        </tbody>
      </table>
    </div>

    <div class="eng-gr-sec-title">3. TỪ NỐI HỌC THUẬT IELTS / WRITING &amp; QUY TẮC DẤU CÂU (${linkers.length})</div>
    <div class="eng-gr-table-wrap eng-ref-table-wrap">
      <table class="eng-gr-table">
        <thead>
          <tr>
            <th>Nhóm Quan Hệ</th>
            <th>Từ Nối Chuẩn</th>
            <th>Quy Tắc Dấu Câu &amp; Ví Dụ</th>
            <th>Nghe</th>
          </tr>
        </thead>
        <tbody>
          ${linkers
            .map((l) => {
              const lIpa = ACADEMIC_LINKER_IPA[l.group] || '';
              return `
              <tr>
                <td><strong>${esc(l.group)}</strong><div class="eng-ref-sub-note">${esc(l.meaningVi)}</div></td>
                <td class="eng-ref-v2">
                  <div class="eng-ref-word-ipa"><span>${esc(l.connectors)}</span>${lIpa ? `<span class="eng-ref-ipa">${esc(lIpa)}</span>` : ''}</div>
                </td>
                <td>
                  <div class="eng-ref-trap-note">${esc(l.punctuationRule)}</div>
                  <div class="eng-ref-sub-note">${esc(l.exampleEn)}</div>
                </td>
                <td><button class="btn-mini-action" type="button" data-ref-speak="${esc(l.exampleEn)}">Nghe</button></td>
              </tr>
            `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function renderReferenceHub(host: HTMLElement, deps: ReferenceHubDeps = {}): void {
  const tabs: Array<{ id: RefSubTab; label: string }> = [
    { id: 'irregular', label: `Động Từ Bất Quy Tắc (${IRREGULAR_VERBS.length})` },
    { id: 'phrasal', label: `Cụm Động Từ (${PHRASAL_VERBS_REF.length})` },
    { id: 'wordform', label: `Cấu Tạo Từ & Word Family (${WORD_FAMILIES_REF.length})` },
    { id: 'colloc', label: 'Collocations · Giới Từ · Từ Nối' },
  ];

  const bodyHtml =
    activeSubTab === 'irregular'
      ? renderIrregularTab()
      : activeSubTab === 'phrasal'
      ? renderPhrasalTab()
      : activeSubTab === 'wordform'
      ? renderWordFormTab()
      : renderCollocTab();

  host.innerHTML = `
    <div class="eng-gr-widget-card" style="width:100%;">
      <div class="eng-ref-header-bar">
        <div class="eng-gr-rm-track-bar">
          ${tabs
            .map(
              (t) =>
                `<button class="eng-gr-rm-track-btn${activeSubTab === t.id ? ' active' : ''}" type="button" data-ref-tab="${t.id}">${esc(t.label)}</button>`
            )
            .join('')}
        </div>
        <input id="inp-eng-ref-search" class="dash-input eng-ref-search" type="text" value="${esc(refQuery)}" placeholder="Lọc nhanh V1/V2/V3, cụm động từ, collocation, nghĩa Việt..." />
      </div>
      <div class="eng-ref-body">${bodyHtml}</div>
    </div>
  `;

  // Re-focus search input smoothly if user was typing in it
  const searchInp = host.querySelector<HTMLInputElement>('#inp-eng-ref-search');
  searchInp?.addEventListener('input', () => {
    const pos = searchInp.selectionStart ?? searchInp.value.length;
    refQuery = searchInp.value;
    renderReferenceHub(host, deps);
    const nextInp = host.querySelector<HTMLInputElement>('#inp-eng-ref-search');
    if (nextInp) {
      nextInp.focus();
      try {
        nextInp.setSelectionRange(pos, pos);
      } catch {
        // ignore
      }
    }
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ref-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSubTab = (btn.dataset.refTab as RefSubTab) || 'irregular';
      renderReferenceHub(host, deps);
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ref-irreg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      irregularFilter = (btn.dataset.refIrreg as IrregularFilter) || 'all';
      renderReferenceHub(host, deps);
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ref-proot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      phrasalRootFilter = btn.dataset.refProot || 'all';
      renderReferenceHub(host, deps);
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ref-cverb]').forEach((btn) => {
    btn.addEventListener('click', () => {
      collocVerbFilter = btn.dataset.refCverb || 'all';
      renderReferenceHub(host, deps);
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ref-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = btn.dataset.refSpeak || '';
      if (txt) void speakEnglishTts(txt, activeSubTab === 'irregular');
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ref-shadow-en]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const en = btn.dataset.refShadowEn || '';
      const vi = btn.dataset.refShadowVi || '';
      if (en && deps.onPracticeSpeaking) deps.onPracticeSpeaking(en, vi);
    });
  });

  // Irregular Verb V2/V3 Quick Drill bindings
  host.querySelector('#btn-ref-toggle-drill')?.addEventListener('click', () => {
    drillOpen = !drillOpen;
    if (drillOpen && drillTotal === 0) pickNextDrillVerb();
    renderReferenceHub(host, deps);
  });

  host.querySelector('#btn-ref-drill-close')?.addEventListener('click', () => {
    drillOpen = false;
    renderReferenceHub(host, deps);
  });

  host.querySelector('#btn-ref-drill-next')?.addEventListener('click', () => {
    pickNextDrillVerb();
    renderReferenceHub(host, deps);
    host.querySelector<HTMLInputElement>('#inp-ref-drill-v2')?.focus();
  });

  const v2Inp = host.querySelector<HTMLInputElement>('#inp-ref-drill-v2');
  const v3Inp = host.querySelector<HTMLInputElement>('#inp-ref-drill-v3');
  const submitDrill = () => {
    drillV2Input = v2Inp?.value || '';
    drillV3Input = v3Inp?.value || '';
    if (!drillV2Input.trim() && !drillV3Input.trim()) return;
    const okV2 = matchesVerbForm(drillV2Input, drillVerb.v2);
    const okV3 = matchesVerbForm(drillV3Input, drillVerb.v3);
    const allOk = okV2 && okV3;
    drillTotal += 1;
    if (allOk) {
      drillScore += 1;
      drillStreak += 1;
      drillLastFeedback = {
        ok: true,
        text: `[CHÍNH XÁC] ${drillVerb.v1} - ${drillVerb.v2} - ${drillVerb.v3} (${drillVerb.meaningVi}).`,
      };
      void speakEnglishTts(`${drillVerb.v1}, ${drillVerb.v2.replace('/', ', ')}, ${drillVerb.v3.replace('/', ', ')}`, true);
    } else {
      drillStreak = 0;
      drillLastFeedback = {
        ok: false,
        text: `[CHƯA ĐÚNG] Đáp án chuẩn: ${drillVerb.v1} -> V2: ${drillVerb.v2} -> V3: ${drillVerb.v3}${drillVerb.trapVi ? ` (${drillVerb.trapVi})` : ''}`,
      };
    }
    renderReferenceHub(host, deps);
  };

  host.querySelector('#btn-ref-drill-check')?.addEventListener('click', submitDrill);
  v2Inp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') v3Inp?.focus();
  });
  v3Inp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitDrill();
  });
}
