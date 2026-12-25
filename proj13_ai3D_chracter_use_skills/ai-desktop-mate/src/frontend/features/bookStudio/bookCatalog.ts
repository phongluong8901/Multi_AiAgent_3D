/**
 * Book & Audiobook Studio — Curated Catalog, Online Open-Library Connectors
 * (Gutendex / Project Gutenberg, LibriVox Audiobooks, Wikisource VI, Internet Archive),
 * Zero-dependency EPUB/TXT/MD/HTML Parser, and IndexedDB Persistence.
 * Strictly zero emojis.
 */

import { invoke } from '@tauri-apps/api/core';
import { CURATED_BOOKS } from './curatedBooksData';

export { CURATED_BOOKS };

export type BookCategory =
  | 'all'
  | 'economics'
  | 'psychology'
  | 'business'
  | 'sales'
  | 'marketing'
  | 'selfhelp'
  | 'tech_science'
  | 'biographies';

export type BookLanguage = 'vi' | 'en';

export interface BookChapter {
  id: string;
  title: string;
  paragraphs: string[];
}

export interface AudioTrackItem {
  id: string;
  title: string;
  url: string;
  durationSec?: number;
  reader?: string;
}

export interface BookItem {
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  year?: string;
  language: BookLanguage;
  category: Exclude<BookCategory, 'all'>;
  source: 'curated' | 'gutenberg' | 'librivox' | 'wikisource' | 'wikibooks' | 'voer' | 'archive' | 'archive_vi' | 'local';
  coverAccent: string;
  summaryVi: string;
  keyTakeawaysVi: string[];
  chapters: BookChapter[];
  /** Optional external source references for on-demand full-text or audio loading */
  gutenbergId?: number;
  wikisourceTitle?: string;
  enWikisourceTitle?: string;
  librivoxQuery?: string;
  archiveAudioId?: string;
  audioTracks?: AudioTrackItem[];
  sourceUrl?: string;
  addedAt?: number;
}

export interface BookHighlight {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterTitle: string;
  text: string;
  note: string;
  createdAt: number;
}

export interface BookProgressRecord {
  bookId: string;
  chapterIdx: number;
  paragraphIdx: number;
  audioTrackIdx: number;
  audioTimeSec: number;
  updatedAt: number;
}

export const BOOK_CATEGORY_LABELS: Record<BookCategory, string> = {
  all: 'Tất cả',
  economics: 'Kinh tế',
  psychology: 'Tâm lý',
  business: 'Kinh doanh',
  sales: 'Bán hàng',
  marketing: 'Marketing',
  selfhelp: 'Self-help',
  tech_science: 'Công nghệ & Khoa học',
  biographies: 'Vĩ nhân',
};

// ============================================================================
// TEXT CHUNKING & CHAPTER SPLITTER
// ============================================================================

export function splitRawTextIntoChapters(rawText: string, fallbackTitle = 'Nội dung sách'): BookChapter[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();

  if (!cleaned) {
    return [{ id: 'ch-1', title: fallbackTitle, paragraphs: ['(Không có nội dung văn bản)'] }];
  }

  // Strip Project Gutenberg header/footer boilerplate if present
  let body = cleaned;
  const startMatch = body.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (startMatch && startMatch.index !== undefined) {
    body = body.slice(startMatch.index + startMatch[0].length);
  }
  const endMatch = body.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (endMatch && endMatch.index !== undefined) {
    body = body.slice(0, endMatch.index);
  }
  body = body.trim();

  const lines = body.split('\n');
  const chapterHeadingRe =
    /^(?:CHAPTER|BOOK|PART|SECTION|LETTER|CHƯƠNG|PHẦN|QUYỂN|HỒI|TIẾT|MỤC)\s+(?:[IVXLCDM]+|\d+)(?:[\s.:\-—].*)?$/i;

  const rawChapters: Array<{ title: string; lines: string[] }> = [];
  let current: { title: string; lines: string[] } = { title: 'Mở đầu', lines: [] };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 0 && trimmed.length <= 96 && chapterHeadingRe.test(trimmed)) {
      if (current.lines.join('').trim().length > 80) {
        rawChapters.push(current);
      }
      current = { title: trimmed, lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.join('').trim().length > 0) {
    rawChapters.push(current);
  }

  const toParagraphs = (chunkLines: string[]): string[] => {
    const joined = chunkLines.join('\n');
    return joined
      .split(/\n\s*\n+/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter((p) => p.length >= 2);
  };

  let chapters: BookChapter[] = rawChapters
    .map((ch, idx) => ({
      id: `ch-${idx + 1}`,
      title: ch.title || `Phần ${idx + 1}`,
      paragraphs: toParagraphs(ch.lines),
    }))
    .filter((ch) => ch.paragraphs.length > 0);

  // If no headings detected or only 1-2 giant chapters (>30 paragraphs), split into comfortable ~20-paragraph sections
  const totalParas = chapters.reduce((acc, c) => acc + c.paragraphs.length, 0);
  if (chapters.length <= 2 && totalParas > 28) {
    const allParas = chapters.flatMap((c) => c.paragraphs);
    const chunkSize = 20;
    chapters = [];
    for (let i = 0; i < allParas.length; i += chunkSize) {
      const idx = Math.floor(i / chunkSize) + 1;
      chapters.push({
        id: `sec-${idx}`,
        title: `Phần ${idx}`,
        paragraphs: allParas.slice(i, i + chunkSize),
      });
    }
  } else if (chapters.length === 0) {
    chapters = [{ id: 'ch-1', title: fallbackTitle, paragraphs: toParagraphs(lines) }];
  }

  // Cap extreme chapter count for smooth rendering (still keeps hundreds of chapters!)
  return chapters.slice(0, 180);
}

// ============================================================================
// ONLINE OPEN-ACCESS API CONNECTORS (WITH STREAMING PROGRESS + TIMEOUT + ABORT)
// ============================================================================

export interface DownloadProgressInfo {
  stage: string;
  loadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  elapsedMs: number;
  etaSec: number | null;
  speedBps: number;
}

export type DownloadProgressCallback = (info: DownloadProgressInfo) => void;

async function fetchWithTimeout(
  url: string,
  timeoutMs = 10000,
  externalSignal?: AbortSignal
): Promise<Response> {
  if (externalSignal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  const onExternalAbort = () => ctrl.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

async function readResponseTextWithProgress(
  resp: Response,
  stage: string,
  startedAt: number,
  onProgress?: DownloadProgressCallback,
  signal?: AbortSignal
): Promise<string> {
  const lenHeader = resp.headers.get('content-length');
  const totalBytes = lenHeader && Number(lenHeader) > 0 ? Number(lenHeader) : null;

  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const text = await resp.text();
    const bytes = new TextEncoder().encode(text).byteLength;
    const elapsedMs = Math.max(1, Date.now() - startedAt);
    onProgress?.({
      stage,
      loadedBytes: bytes,
      totalBytes: totalBytes ?? bytes,
      percent: 100,
      elapsedMs,
      etaSec: 0,
      speedBps: (bytes * 1000) / elapsedMs,
    });
    return text;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let loadedBytes = 0;
  let result = '';
  let lastEmit = 0;

  const emit = (force = false) => {
    const now = Date.now();
    if (!force && now - lastEmit < 110) return;
    lastEmit = now;
    const elapsedMs = Math.max(1, now - startedAt);
    const speedBps = (loadedBytes * 1000) / elapsedMs;
    const percent =
      totalBytes && totalBytes > 0
        ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100))
        : null;
    const etaSec =
      totalBytes && totalBytes > loadedBytes && speedBps > 500
        ? Math.max(1, Math.ceil((totalBytes - loadedBytes) / speedBps))
        : null;
    onProgress?.({
      stage,
      loadedBytes,
      totalBytes,
      percent,
      elapsedMs,
      etaSec,
      speedBps,
    });
  };

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new DOMException('Aborted', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        loadedBytes += value.byteLength;
        result += decoder.decode(value, { stream: true });
        emit(false);
      }
    }
    result += decoder.decode();
    emit(true);
    return result;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export interface OnlineSearchResult {
  id: string;
  title: string;
  author: string;
  language: BookLanguage;
  source: 'gutenberg' | 'librivox' | 'wikisource' | 'wikibooks' | 'voer' | 'archive' | 'archive_vi';
  subtitle: string;
  gutenbergId?: number;
  textUrl?: string;
  wikisourceTitle?: string;
  wikibooksTitle?: string;
  voerUrl?: string;
  librivoxId?: string;
  archiveIdentifier?: string;
  archiveMediaType?: 'texts' | 'audio';
  audioTracks?: AudioTrackItem[];
  sourceUrl?: string;
}

export function isLikelyVietnameseText(sampleText: string): boolean {
  const sample = (sampleText || '').slice(0, 1400);
  if (!sample.trim()) return true;
  const viChars = sample.match(
    /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/gi
  );
  const ratio = (viChars ? viChars.length : 0) / Math.max(1, sample.replace(/\s+/g, '').length);
  return (viChars !== null && viChars.length >= 6 && ratio >= 0.03) || (viChars !== null && viChars.length >= 16);
}

export async function translateTextToVietnamese(rawText: string): Promise<string> {
  const cleaned = (rawText || '').trim();
  if (!cleaned) return '';
  if (isLikelyVietnameseText(cleaned)) return cleaned;
  try {
    const res = await invoke<string | { translated_text?: string }>('translate_text_quick', {
      text: cleaned.slice(0, 3200),
      targetLang: 'vi',
    });
    const out = typeof res === 'string' ? res : res?.translated_text || '';
    if (out.trim()) return out.trim();
  } catch {
    // fallback below
  }
  return '';
}

export async function searchGutenbergBooks(query: string, topic = ''): Promise<OnlineSearchResult[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('search', query.trim());
  if (topic.trim()) params.set('topic', topic.trim());
  const url = `https://gutendex.com/books/?${params.toString()}`;
  const rawJson =
    (await fetchUrlTextViaRust(url)) ||
    (await fetchWithTimeout(url, 11000).then((r) => (r.ok ? r.text() : '')));
  if (!rawJson) throw new Error('Không kết nối được Gutendex / Project Gutenberg.');
  const data = JSON.parse(rawJson) as {
    results?: Array<{
      id: number;
      title: string;
      authors?: Array<{ name: string }>;
      languages?: string[];
      subjects?: string[];
      formats?: Record<string, string>;
      download_count?: number;
    }>;
  };
  const items = data.results || [];
  return items.slice(0, 20).map((b) => {
    const formats = b.formats || {};
    const textUrl =
      formats['text/plain; charset=utf-8'] ||
      formats['text/plain; charset=us-ascii'] ||
      formats['text/plain'] ||
      Object.entries(formats).find(([k]) => k.startsWith('text/plain'))?.[1] ||
      '';
    const lang: BookLanguage = (b.languages || []).includes('vi') ? 'vi' : 'en';
    const author = b.authors?.[0]?.name || 'Unknown Author';
    const dl = b.download_count ? `${b.download_count.toLocaleString()} lượt tải` : 'Project Gutenberg';
    return {
      id: `gutenberg-${b.id}`,
      title: b.title,
      author,
      language: lang,
      source: 'gutenberg',
      subtitle: `Full-Text · ${dl}`,
      gutenbergId: b.id,
      textUrl,
      sourceUrl: `https://www.gutenberg.org/ebooks/${b.id}`,
    };
  });
}

async function fetchUrlTextViaRust(url: string, signal?: AbortSignal): Promise<string | null> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const text = await invoke<string>('fetch_book_url_text', { url }).catch(() => '');
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return text && text.length > 24 ? text : null;
}

export async function fetchGutenbergFullText(
  gutenbergId: number,
  knownUrl?: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  const startedAt = Date.now();
  const candidates: string[] = [];
  if (knownUrl) candidates.push(knownUrl);
  candidates.push(
    `https://www.gutenberg.org/cache/epub/${gutenbergId}/pg${gutenbergId}.txt`,
    `https://www.gutenberg.org/files/${gutenbergId}/${gutenbergId}-0.txt`,
    `https://www.gutenberg.org/files/${gutenbergId}/${gutenbergId}.txt`
  );

  // 1. Primary path: CORS-free native Rust backend download (fast & reliable on Windows & Linux)
  for (let i = 0; i < candidates.length; i++) {
    const url = candidates[i];
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const stage = `Đang tải toàn văn trực tiếp từ Gutenberg (${i + 1}/${candidates.length})...`;
    onProgress?.({
      stage,
      loadedBytes: 0,
      totalBytes: null,
      percent: 18 + i * 20,
      elapsedMs: Date.now() - startedAt,
      etaSec: null,
      speedBps: 0,
    });
    const rustText = await fetchUrlTextViaRust(url, signal);
    if (rustText && rustText.length > 600) {
      const byteLen = new TextEncoder().encode(rustText).byteLength;
      const elapsedMs = Math.max(1, Date.now() - startedAt);
      onProgress?.({
        stage: 'Đã tải xong toàn văn, đang tách chương...',
        loadedBytes: byteLen,
        totalBytes: byteLen,
        percent: 100,
        elapsedMs,
        etaSec: 0,
        speedBps: (byteLen * 1000) / elapsedMs,
      });
      return rustText;
    }
  }

  // 2. Resolve fresh format URL via Gutendex if direct mirror path differed
  onProgress?.({
    stage: 'Đang tra cứu liên kết dự phòng từ Gutendex...',
    loadedBytes: 0,
    totalBytes: null,
    percent: 62,
    elapsedMs: Date.now() - startedAt,
    etaSec: null,
    speedBps: 0,
  });
  try {
    const metaJson =
      (await fetchUrlTextViaRust(`https://gutendex.com/books/${gutenbergId}/`, signal)) ||
      (await fetchWithTimeout(`https://gutendex.com/books/${gutenbergId}/`, 6000, signal)
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => ''));
    if (metaJson) {
      const meta = JSON.parse(metaJson) as { formats?: Record<string, string> };
      const fmts = meta.formats || {};
      const preferred =
        fmts['text/plain; charset=utf-8'] ||
        fmts['text/plain; charset=us-ascii'] ||
        fmts['text/plain'] ||
        Object.entries(fmts).find(([k]) => k.startsWith('text/plain'))?.[1];
      if (preferred && !candidates.includes(preferred)) {
        const rustText = await fetchUrlTextViaRust(preferred, signal);
        if (rustText && rustText.length > 600) {
          const byteLen = new TextEncoder().encode(rustText).byteLength;
          onProgress?.({
            stage: 'Đã tải xong toàn văn, đang tách chương...',
            loadedBytes: byteLen,
            totalBytes: byteLen,
            percent: 100,
            elapsedMs: Date.now() - startedAt,
            etaSec: 0,
            speedBps: 0,
          });
          return rustText;
        }
      }
    }
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) throw err;
  }

  // 3. Browser fallback via streaming proxy when running outside Tauri
  for (let i = 0; i < Math.min(2, candidates.length); i++) {
    const rawUrl = candidates[i];
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const stage = `Đang tải qua cổng dự phòng (${i + 1}/2)...`;
    onProgress?.({
      stage,
      loadedBytes: 0,
      totalBytes: null,
      percent: 75 + i * 10,
      elapsedMs: Date.now() - startedAt,
      etaSec: null,
      speedBps: 0,
    });
    try {
      const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(rawUrl)}`;
      const r = await fetchWithTimeout(proxyUrl, 12000, signal);
      if (r.ok) {
        const text = await readResponseTextWithProgress(r, stage, startedAt, onProgress, signal);
        if (text && text.length > 600 && !text.trim().startsWith('<!')) {
          return text;
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  throw new Error('Không tải được bản full-text từ Project Gutenberg (kiểm tra kết nối mạng).');
}

function naturalChapterSort(a: string, b: string): number {
  return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
}

function parseMediaWikiHtmlToCleanText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc
    .querySelectorAll(
      'script, style, .mw-editsection, .toc, #toc, .navbox, .vertical-navbox, .metadata, .ambox, .mbox-small, .printfooter, .catlinks, .mw-empty-elt, sup.reference, .noprint, table.infobox, .sisterproject'
    )
    .forEach((el) => el.remove());

  const blocks: string[] = [];
  const els = doc.querySelectorAll('h2, h3, h4, p, blockquote, li');
  els.forEach((el) => {
    // Skip nested li/p already captured or tiny nav links
    if (el.closest('table.navbox, .toc')) return;
    const raw = (el.textContent || '').replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
    if (!raw || raw.length < 3) return;
    if (/^(mục lục|xem thêm|tham khảo|liên kết ngoài|chú thích|nguồn|thể loại)$/i.test(raw)) return;
    if (/^H[234]$/.test(el.tagName)) {
      blocks.push(`\n${raw}\n`);
    } else {
      blocks.push(raw);
    }
  });

  if (blocks.length === 0) {
    return (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function fetchMediaWikiPageParsed(
  host: string,
  pageTitle: string,
  signal?: AbortSignal
): Promise<{ text: string; links: string[]; resolvedTitle: string }> {
  const parseUrl =
    `https://${host}/w/api.php?action=parse&prop=text|links&redirects=1&format=json&origin=*&page=${encodeURIComponent(pageTitle)}`;
  const rawJson =
    (await fetchUrlTextViaRust(parseUrl, signal)) ||
    (await fetchWithTimeout(parseUrl, 9000, signal).then((r) => (r.ok ? r.text() : '')).catch(() => ''));

  if (rawJson) {
    try {
      const data = JSON.parse(rawJson) as {
        parse?: {
          title?: string;
          text?: { '*'?: string };
          links?: Array<{ ns?: number; '*'?: string; exists?: string }>;
        };
      };
      if (data.parse) {
        const html = data.parse.text?.['*'] || '';
        const text = parseMediaWikiHtmlToCleanText(html);
        const links = (data.parse.links || [])
          .filter((l) => l.ns === 0 && typeof l['*'] === 'string' && l.exists !== undefined)
          .map((l) => l['*']!.trim())
          .filter(
            (t) =>
              t.length >= 2 &&
              t !== pageTitle &&
              !/^(Trang Chính|Wikibooks|Wikisource|Thảo luận|Đặc biệt|Thể loại|Bản mẫu)/i.test(t)
          );
        return {
          text,
          links,
          resolvedTitle: data.parse.title || pageTitle,
        };
      }
    } catch {
      // fallback to TextExtracts below
    }
  }

  // Fallback to MediaWiki TextExtracts API
  const extUrl =
    `https://${host}/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*&titles=${encodeURIComponent(pageTitle)}`;
  const extJson =
    (await fetchUrlTextViaRust(extUrl, signal)) ||
    (await fetchWithTimeout(extUrl, 8000, signal).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
  if (extJson) {
    try {
      const data = JSON.parse(extJson) as {
        query?: { pages?: Record<string, { title?: string; extract?: string }> };
      };
      const first = Object.values(data.query?.pages || {})[0];
      return {
        text: (first?.extract || '').trim(),
        links: [],
        resolvedTitle: first?.title || pageTitle,
      };
    } catch {
      // ignore
    }
  }
  return { text: '', links: [], resolvedTitle: pageTitle };
}

async function fetchMediaWikiBookRecursive(
  host: string,
  pageTitle: string,
  sourceLabel: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  const startedAt = Date.now();
  onProgress?.({
    stage: `Đang tải mục lục & nội dung từ ${sourceLabel}...`,
    loadedBytes: 0,
    totalBytes: null,
    percent: 12,
    elapsedMs: 0,
    etaSec: null,
    speedBps: 0,
  });

  const rootTitle = pageTitle.includes('/') ? pageTitle.split('/')[0].trim() : pageTitle.trim();
  const mainPage = await fetchMediaWikiPageParsed(host, pageTitle, signal);

  // If the user clicked a short subpage (e.g. "Book/13"), also inspect the root page for its full TOC!
  let rootPage = mainPage;
  if (rootTitle !== pageTitle && mainPage.text.length < 2200) {
    const candidateRoot = await fetchMediaWikiPageParsed(host, rootTitle, signal);
    if (candidateRoot.links.length > mainPage.links.length || candidateRoot.text.length > mainPage.text.length) {
      rootPage = candidateRoot;
    }
  }

  // Collect chapter pages from BOTH prefixsearch (Title/Subpage) AND real internal TOC links!
  const candidateTitles: string[] = [];
  const seen = new Set<string>();
  const addCandidate = (t: string) => {
    const clean = t.trim();
    if (!clean || seen.has(clean)) return;
    if (/\/(Mục lục|Bìa|Giới thiệu ngắn|Thảo luận)$/i.test(clean)) return;
    seen.add(clean);
    candidateTitles.push(clean);
  };

  // 1. Subpages via prefixsearch (sorted naturally so /1, /2 ... /10, /13 stay in order!)
  try {
    onProgress?.({
      stage: `Đang quét danh sách các chương con trên ${sourceLabel}...`,
      loadedBytes: mainPage.text.length,
      totalBytes: null,
      percent: 24,
      elapsedMs: Date.now() - startedAt,
      etaSec: null,
      speedBps: 0,
    });
    const subUrl = `https://${host}/w/api.php?action=query&list=prefixsearch&pslimit=40&format=json&origin=*&pssearch=${encodeURIComponent(rootTitle + '/')}`;
    const subJson =
      (await fetchUrlTextViaRust(subUrl, signal)) ||
      (await fetchWithTimeout(subUrl, 7500, signal).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
    if (subJson) {
      const subData = JSON.parse(subJson) as {
        query?: { prefixsearch?: Array<{ title: string }> };
      };
      const subs = (subData.query?.prefixsearch || [])
        .map((s) => s.title)
        .filter((t) => t !== rootTitle)
        .sort(naturalChapterSort);
      subs.forEach(addCandidate);
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  // 2. Internal links from the TOC page (crucial for Wikibooks VI where chapters are linked by name like "Hiến pháp của các tiểu bang"!)
  const looksLikeToc =
    mainPage.text.length < 2400 ||
    /mục lục|nội dung chính|danh sách chương|table of contents/i.test(mainPage.text.slice(0, 600));
  if (looksLikeToc) {
    // First prioritize links belonging to the book prefix, then direct TOC chapter links
    const allTocLinks = [...mainPage.links, ...rootPage.links];
    const prefixedLinks = allTocLinks.filter((l) => l.startsWith(rootTitle + '/'));
    prefixedLinks.forEach(addCandidate);
    if (candidateTitles.length < 4) {
      allTocLinks.forEach(addCandidate);
    }
  }

  const chaptersToFetch = candidateTitles.slice(0, 28);
  let text = mainPage.text;

  if (chaptersToFetch.length > 0 && (looksLikeToc || !pageTitle.includes('/'))) {
    const sections: string[] = [];
    // Keep intro text only if it's substantial and not purely a short TOC stub
    if (mainPage.text.length > 350 && !looksLikeToc) {
      sections.push(`CHAPTER 1: ${mainPage.resolvedTitle}\n\n${mainPage.text}`);
    }
    let totalBytes = 0;
    for (let i = 0; i < chaptersToFetch.length; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const chTitle = chaptersToFetch[i];
      const pct = Math.round(28 + ((i + 1) / chaptersToFetch.length) * 68);
      onProgress?.({
        stage: `Đang tải chương ${i + 1}/${chaptersToFetch.length} từ ${sourceLabel}...`,
        loadedBytes: totalBytes,
        totalBytes: null,
        percent: pct,
        elapsedMs: Date.now() - startedAt,
        etaSec: null,
        speedBps: 0,
      });
      const chData = await fetchMediaWikiPageParsed(host, chTitle, signal).catch(() => ({
        text: '',
        links: [],
        resolvedTitle: chTitle,
      }));
      // Skip tiny TOC-only or stub pages (< 120 chars)
      if (chData.text.length >= 120) {
        totalBytes += chData.text.length;
        const shortHeading = chTitle.includes('/')
          ? chTitle.split('/').slice(1).join(' — ')
          : chData.resolvedTitle || chTitle;
        sections.push(`CHAPTER ${sections.length + 1}: ${shortHeading}\n\n${chData.text}`);
      }
    }
    const combined = sections.join('\n\n');
    if (combined.length > text.length) {
      text = combined;
    }
  }

  if (!text || text.length < 40) {
    throw new Error(`${sourceLabel} chưa có nội dung văn bản cho trang này.`);
  }
  onProgress?.({
    stage: `Hoàn tất tải nội dung từ ${sourceLabel}!`,
    loadedBytes: text.length,
    totalBytes: text.length,
    percent: 100,
    elapsedMs: Date.now() - startedAt,
    etaSec: 0,
    speedBps: 0,
  });
  return text;
}

export async function fetchWikisourceContentByLang(
  lang: 'vi' | 'en',
  pageTitle: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  const host = lang === 'vi' ? 'vi.wikisource.org' : 'en.wikisource.org';
  return fetchMediaWikiBookRecursive(
    host,
    pageTitle,
    `Wikisource ${lang.toUpperCase()}`,
    signal,
    onProgress
  );
}

export async function fetchRealAudiobookTracksForBook(
  book: BookItem,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<AudioTrackItem[]> {
  const startedAt = Date.now();
  if (book.audioTracks && book.audioTracks.length > 0) return book.audioTracks;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (book.archiveAudioId) {
    onProgress?.({
      stage: 'Đang nạp playlist MP3 từ Internet Archive...',
      loadedBytes: 0,
      totalBytes: null,
      percent: 25,
      elapsedMs: 0,
      etaSec: null,
      speedBps: 0,
    });
    try {
      const direct = await fetchArchiveAudioTracks(book.archiveAudioId, signal, onProgress);
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (direct.length > 0) return direct;
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  const q = book.librivoxQuery || book.title;
  onProgress?.({
    stage: 'Đang tìm bản ghi Sách Nói trên Internet Archive...',
    loadedBytes: 0,
    totalBytes: null,
    percent: 45,
    elapsedMs: Date.now() - startedAt,
    etaSec: null,
    speedBps: 0,
  });
  const archiveResults = await searchArchiveAudiobooks(q).catch(() => []);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  for (let i = 0; i < Math.min(3, archiveResults.length); i++) {
    const res = archiveResults[i];
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!res.archiveIdentifier) continue;
    onProgress?.({
      stage: `Đang kiểm tra danh sách MP3 (${i + 1}/3)...`,
      loadedBytes: 0,
      totalBytes: null,
      percent: 60 + i * 10,
      elapsedMs: Date.now() - startedAt,
      etaSec: null,
      speedBps: 0,
    });
    try {
      const tracks = await fetchArchiveAudioTracks(res.archiveIdentifier, signal, onProgress);
      if (tracks.length > 0) return tracks;
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  onProgress?.({
    stage: 'Đang tra cứu thư viện LibriVox...',
    loadedBytes: 0,
    totalBytes: null,
    percent: 88,
    elapsedMs: Date.now() - startedAt,
    etaSec: null,
    speedBps: 0,
  });
  const lvResults = await searchLibriVoxAudiobooks(q).catch(() => []);
  for (const res of lvResults) {
    if (res.audioTracks && res.audioTracks.length > 0) return res.audioTracks;
  }
  return [];
}

export async function searchLibriVoxAudiobooks(query: string): Promise<OnlineSearchResult[]> {
  const q = query.trim();
  const base = 'https://librivox.org/api/feed/audiobooks/?format=json&extended=1&limit=18';
  const url = q ? `${base}&title=${encodeURIComponent('^' + q)}` : `${base}&offset=0`;

  const fetchList = async (targetUrl: string) => {
    const rawJson =
      (await fetchUrlTextViaRust(targetUrl)) ||
      (await fetchWithTimeout(targetUrl, 10000).then((r) => (r.ok ? r.text() : '')));
    if (!rawJson) throw new Error('Không kết nối được LibriVox API');
    const json = JSON.parse(rawJson) as {
      books?: Array<{
        id: string;
        title: string;
        description?: string;
        language?: string;
        totaltime?: string;
        url_librivox?: string;
        url_iarchive?: string;
        url_text_source?: string;
        authors?: Array<{ first_name?: string; last_name?: string }>;
        sections?: Array<{
          id?: string;
          section_number?: string;
          title?: string;
          listen_url?: string;
          playtime?: string;
          readers?: Array<{ display_name?: string }>;
        }>;
      }>;
    };
    return json.books || [];
  };

  let books = await fetchList(url).catch(() => []);
  if (books.length === 0 && q) {
    // Fallback to Archive.org LibriVox collection search (broad keyword match, reliable CORS)
    return searchArchiveAudiobooks(q);
  }

  return books.map((b) => {
    const authorObj = b.authors?.[0];
    const author = authorObj
      ? `${authorObj.first_name || ''} ${authorObj.last_name || ''}`.trim() || 'LibriVox'
      : 'LibriVox';
    const tracks: AudioTrackItem[] = (b.sections || [])
      .filter((s) => Boolean(s.listen_url))
      .map((s, idx) => ({
        id: s.id || `lv-${b.id}-${idx}`,
        title: s.title || `Chapter ${s.section_number || idx + 1}`,
        url: s.listen_url || '',
        durationSec: Number(s.playtime) || undefined,
        reader: s.readers?.[0]?.display_name,
      }));
    const gutMatch = (b.url_text_source || '').match(/gutenberg\.org\/(?:ebooks|etext|files|cache\/epub)\/(\d+)/i);
    const gutenbergId = gutMatch ? Number(gutMatch[1]) : undefined;
    return {
      id: `librivox-${b.id}`,
      title: b.title,
      author,
      language: (b.language || '').toLowerCase().includes('viet') ? 'vi' : 'en',
      source: 'librivox',
      subtitle: `Audiobook MP3${gutenbergId ? ' + Chữ đọc kèm' : ''} · ${tracks.length} chương${b.totaltime ? ` · ${b.totaltime}` : ''}`,
      librivoxId: b.id,
      gutenbergId,
      audioTracks: tracks,
      sourceUrl: b.url_librivox || b.url_iarchive,
    };
  });
}

export async function fetchPairedFullTextForAudioBook(opts: {
  title: string;
  language: BookLanguage;
  gutenbergId?: number;
  archiveIdentifier?: string;
  signal?: AbortSignal;
}): Promise<{ rawText: string; sourceName: string } | null> {
  const { title, language, gutenbergId, archiveIdentifier, signal } = opts;

  // 1. Direct Gutenberg ID from LibriVox url_text_source (exact match!)
  if (gutenbergId) {
    try {
      const txt = await fetchGutenbergFullText(gutenbergId, undefined, signal);
      if (txt && txt.length > 400) {
        return { rawText: txt, sourceName: 'Project Gutenberg' };
      }
    } catch {
      if (signal?.aborted) return null;
    }
  }

  // 2. Companion .txt inside the same Internet Archive item (if any)
  if (archiveIdentifier) {
    try {
      const txt = await fetchArchiveBookFullText(archiveIdentifier, signal);
      if (txt && txt.length > 400) {
        return { rawText: txt, sourceName: 'Internet Archive TXT' };
      }
    } catch {
      if (signal?.aborted) return null;
    }
  }

  // 3. Clean title search on Wikisource VI (for Vietnamese audio) or Gutenberg (for English audio)
  const cleanTitle = title
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(audiobook|audio\s*book|sách\s*nói|mp3|full|version\s*\d+|dramatic\s*reading)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleanTitle.length < 3) return null;

  if (language === 'vi') {
    try {
      const wsHits = await searchWikisourceVi(cleanTitle);
      if (wsHits.length > 0 && wsHits[0].wikisourceTitle) {
        const txt = await fetchWikisourceViContent(wsHits[0].wikisourceTitle, signal);
        if (txt && txt.length > 350) {
          return { rawText: txt, sourceName: 'Wikisource Tiếng Việt' };
        }
      }
    } catch {
      if (signal?.aborted) return null;
    }
  } else {
    try {
      const gutHits = await searchGutenbergBooks(cleanTitle);
      const best = gutHits.find((g) => Boolean(g.gutenbergId));
      if (best?.gutenbergId) {
        const txt = await fetchGutenbergFullText(best.gutenbergId, best.textUrl, signal);
        if (txt && txt.length > 400) {
          return { rawText: txt, sourceName: 'Project Gutenberg' };
        }
      }
    } catch {
      if (signal?.aborted) return null;
    }
  }

  return null;
}

export async function searchArchiveAudiobooks(query: string): Promise<OnlineSearchResult[]> {
  const q = query.trim() || 'philosophy';
  const lucene = `(collection:librivoxaudio OR mediatype:audio) AND (${q.replace(/["()]/g, '')})`;
  const url =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(lucene)}` +
    `&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=language&fl[]=downloads&sort[]=downloads+desc&rows=18&page=1&output=json`;

  const rawJson =
    (await fetchUrlTextViaRust(url)) ||
    (await fetchWithTimeout(url, 10000).then((r) => (r.ok ? r.text() : '')));
  if (!rawJson) throw new Error('Không kết nối được Internet Archive.');
  const data = JSON.parse(rawJson) as {
    response?: {
      docs?: Array<{
        identifier: string;
        title?: string;
        creator?: string | string[];
        language?: string | string[];
        downloads?: number;
      }>;
    };
  };
  const docs = data.response?.docs || [];
  return docs.map((d) => {
    const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator || 'Internet Archive';
    const langRaw = Array.isArray(d.language) ? d.language.join(' ') : d.language || '';
    const lang: BookLanguage = /vie|viet/i.test(langRaw) ? 'vi' : 'en';
    return {
      id: `archive-${d.identifier}`,
      title: d.title || d.identifier,
      author: creator,
      language: lang,
      source: 'archive',
      subtitle: `Audio Archive${d.downloads ? ` · ${d.downloads.toLocaleString()} lượt nghe` : ''}`,
      archiveIdentifier: d.identifier,
      sourceUrl: `https://archive.org/details/${d.identifier}`,
    };
  });
}

export async function fetchArchiveAudioTracks(
  identifier: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<AudioTrackItem[]> {
  const startedAt = Date.now();
  const stage = 'Đang tải danh sách chương MP3 từ Internet Archive...';
  onProgress?.({
    stage,
    loadedBytes: 0,
    totalBytes: null,
    percent: 35,
    elapsedMs: 0,
    etaSec: null,
    speedBps: 0,
  });
  const metaUrl = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
  const rawMeta =
    (await fetchUrlTextViaRust(metaUrl, signal)) ||
    (await fetchWithTimeout(metaUrl, 10500, signal).then((r) => {
      if (!r.ok) throw new Error(`Archive metadata HTTP ${r.status}`);
      return readResponseTextWithProgress(r, stage, startedAt, onProgress, signal);
    }));
  if (!rawMeta) throw new Error('Không lấy được metadata âm thanh từ Internet Archive.');
  const meta = JSON.parse(rawMeta) as {
    files?: Array<{
      name?: string;
      format?: string;
      title?: string;
      length?: string;
      track?: string;
    }>;
  };
  const files = meta.files || [];
  // Prefer 64kb or standard VBR MP3 tracks
  const mp3s = files.filter(
    (f) => f.name && /\.mp3$/i.test(f.name) && !/_64kb\.mp3$/i.test(f.name)
  );
  const chosen =
    mp3s.length > 0
      ? mp3s
      : files.filter((f) => f.name && /\.mp3$/i.test(f.name));

  return chosen.slice(0, 80).map((f, idx) => {
    const rawName = f.name || `track-${idx + 1}.mp3`;
    const cleanTitle =
      f.title ||
      rawName
        .replace(/\.mp3$/i, '')
        .replace(/_/g, ' ')
        .trim();
    const lenNum = f.length ? Number(f.length) : undefined;
    return {
      id: `ia-${identifier}-${idx}`,
      title: cleanTitle,
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(rawName)}`,
      durationSec: Number.isFinite(lenNum) ? lenNum : undefined,
    };
  });
}

export async function searchArchiveVietnameseBooks(query: string): Promise<OnlineSearchResult[]> {
  const cleanQ = query.trim().replace(/["()]/g, '');
  const langClause = '(language:Vietnamese OR language:vie OR language:vietnamese)';
  const topicClause = cleanQ
    ? ` AND (${cleanQ})`
    : ' AND (mediatype:texts OR mediatype:audio)';
  const lucene = `${langClause} AND (mediatype:texts OR mediatype:audio)${cleanQ ? topicClause : ''}`;
  const url =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(lucene)}` +
    `&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=mediatype&fl[]=downloads&sort[]=downloads+desc&rows=20&page=1&output=json`;

  const rawJson =
    (await fetchUrlTextViaRust(url)) ||
    (await fetchWithTimeout(url, 9500).then((r) => (r.ok ? r.text() : '')));
  if (!rawJson) throw new Error('Không kết nối được Internet Archive Tiếng Việt.');

  const data = JSON.parse(rawJson) as {
    response?: {
      docs?: Array<{
        identifier: string;
        title?: string;
        creator?: string | string[];
        mediatype?: string;
        downloads?: number;
      }>;
    };
  };
  const docs = data.response?.docs || [];
  return docs.map((d) => {
    const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator || 'Kho Mở Tiếng Việt';
    const isAudio = d.mediatype === 'audio';
    return {
      id: `archive-vi-${d.identifier}`,
      title: d.title || d.identifier,
      author: creator,
      language: 'vi',
      source: 'archive_vi',
      archiveMediaType: isAudio ? 'audio' : 'texts',
      subtitle: `${isAudio ? 'Sách Nói Tiếng Việt MP3' : 'Sách Chữ Tiếng Việt'}${d.downloads ? ` · ${d.downloads.toLocaleString()} lượt` : ''}`,
      archiveIdentifier: d.identifier,
      sourceUrl: `https://archive.org/details/${d.identifier}`,
    };
  });
}

export async function fetchArchiveBookFullText(
  identifier: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  const startedAt = Date.now();
  onProgress?.({
    stage: 'Đang kiểm tra tệp văn bản Tiếng Việt trên Internet Archive...',
    loadedBytes: 0,
    totalBytes: null,
    percent: 22,
    elapsedMs: 0,
    etaSec: null,
    speedBps: 0,
  });

  const metaUrl = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
  const rawMeta =
    (await fetchUrlTextViaRust(metaUrl, signal)) ||
    (await fetchWithTimeout(metaUrl, 9500, signal).then((r) => (r.ok ? r.text() : '')));
  if (!rawMeta) throw new Error('Không đọc được metadata sách trên Internet Archive.');

  const meta = JSON.parse(rawMeta) as {
    files?: Array<{ name?: string; format?: string; size?: string }>;
  };
  const files = meta.files || [];
  const txtCandidates = files.filter(
    (f) =>
      f.name &&
      /\.txt$/i.test(f.name) &&
      !/_meta\.txt$/i.test(f.name) &&
      !/_files\.xml$/i.test(f.name)
  );
  // Prefer plain .txt over OCR _djvu.txt
  txtCandidates.sort((a, b) => {
    const aDjvu = /_djvu\.txt$/i.test(a.name || '') ? 1 : 0;
    const bDjvu = /_djvu\.txt$/i.test(b.name || '') ? 1 : 0;
    return aDjvu - bDjvu;
  });

  if (txtCandidates.length === 0) {
    throw new Error('Cuốn này trên Archive.org chỉ có bản PDF ảnh scan, chưa có bản chữ TXT mở.');
  }

  const chosen = txtCandidates[0].name!;
  const dlUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(chosen)}`;
  onProgress?.({
    stage: `Đang tải toàn văn Tiếng Việt (${chosen})...`,
    loadedBytes: 0,
    totalBytes: null,
    percent: 58,
    elapsedMs: Date.now() - startedAt,
    etaSec: null,
    speedBps: 0,
  });

  const text =
    (await fetchUrlTextViaRust(dlUrl, signal)) ||
    (await fetchWithTimeout(dlUrl, 14000, signal).then((r) => (r.ok ? r.text() : '')));
  if (!text || text.trim().length < 180) {
    throw new Error('Không tải được nội dung chữ từ Internet Archive.');
  }
  onProgress?.({
    stage: 'Đã tải xong toàn văn Tiếng Việt!',
    loadedBytes: text.length,
    totalBytes: text.length,
    percent: 100,
    elapsedMs: Date.now() - startedAt,
    etaSec: 0,
    speedBps: 0,
  });
  return text;
}

export async function searchWikisourceVi(query: string): Promise<OnlineSearchResult[]> {
  const q = query.trim() || 'Việt Nam sử lược';
  const url =
    `https://vi.wikisource.org/w/api.php?action=query&list=search&srnamespace=0&srlimit=18&format=json&origin=*&srsearch=${encodeURIComponent(q)}`;
  const rawJson =
    (await fetchUrlTextViaRust(url)) ||
    (await fetchWithTimeout(url, 9500).then((r) => (r.ok ? r.text() : '')));
  if (!rawJson) throw new Error('Không kết nối được Wikisource Tiếng Việt.');
  const data = JSON.parse(rawJson) as {
    query?: {
      search?: Array<{
        pageid: number;
        title: string;
        snippet?: string;
        wordcount?: number;
      }>;
    };
  };
  const items = data.query?.search || [];
  return items.map((item) => {
    const snippetClean = (item.snippet || '').replace(/<[^>]+>/g, '').trim();
    return {
      id: `wikisource-${item.pageid}`,
      title: item.title,
      author: 'Wikisource Tiếng Việt',
      language: 'vi',
      source: 'wikisource',
      subtitle: `${item.wordcount ? `${item.wordcount.toLocaleString()} từ · ` : ''}${snippetClean.slice(0, 68)}`,
      wikisourceTitle: item.title,
      sourceUrl: `https://vi.wikisource.org/wiki/${encodeURIComponent(item.title)}`,
    };
  });
}

export async function fetchWikisourceViContent(
  pageTitle: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  return fetchWikisourceContentByLang('vi', pageTitle, signal, onProgress);
}

// ============================================================================
// WIKIBOOKS TIẾNG VIỆT (Official MediaWiki API — Free Open Vietnamese Textbooks)
// ============================================================================

export async function searchWikibooksVi(query: string): Promise<OnlineSearchResult[]> {
  const q = query.trim() || 'Kinh tế';
  const url =
    `https://vi.wikibooks.org/w/api.php?action=query&list=search&srnamespace=0&srlimit=24&format=json&origin=*&srsearch=${encodeURIComponent(q)}`;
  const rawJson =
    (await fetchUrlTextViaRust(url)) ||
    (await fetchWithTimeout(url, 8500).then((r) => (r.ok ? r.text() : '')));
  if (!rawJson) throw new Error('Không kết nối được Wikibooks Tiếng Việt.');
  const data = JSON.parse(rawJson) as {
    query?: {
      search?: Array<{
        pageid: number;
        title: string;
        snippet?: string;
        wordcount?: number;
      }>;
    };
  };
  const items = data.query?.search || [];
  // Collapse subpage hits (e.g. "Book/13") cleanly to root book or highest-content entry so user gets full multi-chapter books!
  const byRoot = new Map<
    string,
    { pageid: number; title: string; rootTitle: string; snippet: string; wordcount: number; subHits: number }
  >();
  for (const item of items) {
    const rootTitle = item.title.includes('/') ? item.title.split('/')[0].trim() : item.title.trim();
    const snippetClean = (item.snippet || '').replace(/<[^>]+>/g, '').trim();
    const wc = item.wordcount || 0;
    const existing = byRoot.get(rootTitle);
    if (!existing) {
      byRoot.set(rootTitle, {
        pageid: item.pageid,
        title: item.title,
        rootTitle,
        snippet: snippetClean,
        wordcount: wc,
        subHits: item.title.includes('/') ? 1 : 0,
      });
    } else {
      existing.subHits += item.title.includes('/') ? 1 : 0;
      if (item.title === rootTitle || (existing.title !== rootTitle && wc > existing.wordcount)) {
        existing.title = item.title;
        existing.pageid = item.pageid;
        existing.wordcount = Math.max(existing.wordcount, wc);
        if (snippetClean) existing.snippet = snippetClean;
      }
    }
  }

  return Array.from(byRoot.values())
    .slice(0, 18)
    .map((entry) => {
      const targetTitle = entry.subHits > 0 ? entry.rootTitle : entry.title;
      return {
        id: `wikibooks-${entry.pageid}`,
        title: entry.rootTitle,
        author: 'Wikibooks Tiếng Việt (Sách mở CC-BY-SA)',
        language: 'vi',
        source: 'wikibooks',
        subtitle: `${entry.subHits > 0 ? 'Bộ sách nhiều chương · ' : ''}${entry.wordcount ? `${entry.wordcount.toLocaleString()} từ · ` : ''}${entry.snippet.slice(0, 68)}`,
        wikibooksTitle: targetTitle,
        sourceUrl: `https://vi.wikibooks.org/wiki/${encodeURIComponent(targetTitle)}`,
      };
    });
}

export async function fetchWikibooksViContent(
  pageTitle: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  return fetchMediaWikiBookRecursive(
    'vi.wikibooks.org',
    pageTitle,
    'Wikibooks Tiếng Việt',
    signal,
    onProgress
  );
}

// ============================================================================
// VOER — THƯ VIỆN HỌC LIỆU MỞ VIỆT NAM (voer.edu.vn · Giấy phép CC-BY)
// ============================================================================

export async function searchVoerVi(query: string): Promise<OnlineSearchResult[]> {
  const q = query.trim() || 'Kinh tế';
  const urls = [
    `https://voer.edu.vn/tim-kiem?q=${encodeURIComponent(q)}`,
    `http://voer.edu.vn/tim-kiem?q=${encodeURIComponent(q)}`,
  ];

  let html = '';
  for (const u of urls) {
    const raw =
      (await fetchUrlTextViaRust(u)) ||
      (await fetchWithTimeout(u, 8000).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
    if (raw && raw.length > 400 && /<html|<body|<a\s/i.test(raw)) {
      html = raw;
      break;
    }
  }

  const results: OnlineSearchResult[] = [];
  if (html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const seen = new Set<string>();
    const anchors = Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href]'));
    for (const a of anchors) {
      const hrefRaw = a.getAttribute('href') || '';
      const match = hrefRaw.match(/^(?:https?:\/\/(?:www\.)?voer\.edu\.vn)?(\/(?:c|m)\/[^?#\s]+)/i);
      if (!match) continue;
      const relPath = match[1].replace(/\/+$/, '');
      if (seen.has(relPath)) continue;
      const title = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (title.length < 4 || /^(đọc tiếp|xem thêm|chi tiết|tải về)$/i.test(title)) continue;
      seen.add(relPath);
      const isCollection = relPath.toLowerCase().startsWith('/c/');
      const fullUrl = `https://voer.edu.vn${relPath}`;
      results.push({
        id: `voer-${relPath.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        title,
        author: 'VOER · Học Liệu Mở Đại Học VN (CC-BY)',
        language: 'vi',
        source: 'voer',
        subtitle: isCollection ? 'Giáo trình / Tuyển tập đầy đủ (VOER)' : 'Bài giảng / Chương học liệu (VOER)',
        voerUrl: fullUrl,
        sourceUrl: fullUrl,
      });
      if (results.length >= 20) break;
    }
  }

  // Graceful fallback if VOER portal is slow/offline: supplement with Wikibooks VI open textbooks
  if (results.length === 0) {
    const wbFallback = await searchWikibooksVi(q).catch(() => []);
    return wbFallback.map((item) => ({
      ...item,
      subtitle: `[Dự phòng Wikibooks VI vì VOER tạm chậm] ${item.subtitle}`,
    }));
  }
  return results;
}

function extractMainVoerText(html: string): { title: string; paragraphs: string[]; moduleUrls: string[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const title =
    doc.querySelector('h1, .material-title, .collection-title, title')?.textContent?.replace(/\s+/g, ' ').trim() ||
    'Giáo trình VOER';

  // Collect child module links if this is a VOER collection (/c/...)
  const moduleUrls: string[] = [];
  const seenMod = new Set<string>();
  doc.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const m = href.match(/^(?:https?:\/\/(?:www\.)?voer\.edu\.vn)?(\/m\/[^?#\s]+)/i);
    if (m) {
      const full = `https://voer.edu.vn${m[1].replace(/\/+$/, '')}`;
      if (!seenMod.has(full)) {
        seenMod.add(full);
        moduleUrls.push(full);
      }
    }
  });

  doc
    .querySelectorAll('script, style, nav, header, footer, aside, form, .navbar, .sidebar, .breadcrumb, .comment, .comments, .footer')
    .forEach((el) => el.remove());

  const contentRoot =
    doc.querySelector('#material-content, .material-content, .module-content, article, main, #content') ||
    doc.body;

  const paragraphs: string[] = [];
  contentRoot.querySelectorAll('h1, h2, h3, h4, p, li, blockquote').forEach((el) => {
    const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt.length >= 16) {
      paragraphs.push(txt);
    }
  });
  return { title, paragraphs, moduleUrls };
}

export async function fetchVoerViContent(
  voerUrl: string,
  signal?: AbortSignal,
  onProgress?: DownloadProgressCallback
): Promise<string> {
  const startedAt = Date.now();
  onProgress?.({
    stage: 'Đang tải giáo trình từ VOER Việt Nam...',
    loadedBytes: 0,
    totalBytes: null,
    percent: 18,
    elapsedMs: 0,
    etaSec: null,
    speedBps: 0,
  });

  const html =
    (await fetchUrlTextViaRust(voerUrl, signal)) ||
    (await fetchWithTimeout(voerUrl, 10000, signal).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
  if (!html) throw new Error('Không tải được trang giáo trình VOER (máy chủ VOER không phản hồi).');

  const parsed = extractMainVoerText(html);
  const isCollection = /\/c\//i.test(voerUrl);

  // If it's a VOER Collection (/c/...) containing multiple modules (/m/...), crawl up to 14 modules!
  if (isCollection && parsed.moduleUrls.length > 0) {
    const targets = parsed.moduleUrls.slice(0, 14);
    const sections: string[] = [];
    if (parsed.paragraphs.length >= 2) {
      sections.push(`CHAPTER 1: Tổng quan — ${parsed.title}\n\n${parsed.paragraphs.join('\n\n')}`);
    }
    let totalBytes = 0;
    for (let i = 0; i < targets.length; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const pct = Math.round(25 + ((i + 1) / targets.length) * 72);
      onProgress?.({
        stage: `Đang tải bài giảng ${i + 1}/${targets.length} từ giáo trình VOER...`,
        loadedBytes: totalBytes,
        totalBytes: null,
        percent: pct,
        elapsedMs: Date.now() - startedAt,
        etaSec: null,
        speedBps: 0,
      });
      const modHtml =
        (await fetchUrlTextViaRust(targets[i], signal)) ||
        (await fetchWithTimeout(targets[i], 8000, signal).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
      if (!modHtml) continue;
      const modParsed = extractMainVoerText(modHtml);
      if (modParsed.paragraphs.length > 0) {
        const body = modParsed.paragraphs.join('\n\n');
        totalBytes += body.length;
        sections.push(`CHAPTER ${sections.length + 1}: ${modParsed.title}\n\n${body}`);
      }
    }
    if (sections.length > 0) {
      const full = sections.join('\n\n');
      onProgress?.({
        stage: 'Hoàn tất tải giáo trình VOER!',
        loadedBytes: full.length,
        totalBytes: full.length,
        percent: 100,
        elapsedMs: Date.now() - startedAt,
        etaSec: 0,
        speedBps: 0,
      });
      return full;
    }
  }

  const singleText = parsed.paragraphs.join('\n\n');
  if (singleText.length < 80) {
    throw new Error('Không trích xuất được nội dung văn bản từ trang VOER này.');
  }
  onProgress?.({
    stage: 'Hoàn tất tải học liệu VOER!',
    loadedBytes: singleText.length,
    totalBytes: singleText.length,
    percent: 100,
    elapsedMs: Date.now() - startedAt,
    etaSec: 0,
    speedBps: 0,
  });
  return singleText;
}

// ============================================================================
// ZERO-DEPENDENCY LOCAL FILE PARSER (.EPUB, .TXT, .MD, .HTML)
// ============================================================================

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt WebView chưa hỗ trợ DecompressionStream để giải nén EPUB.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const safeCopy = new Uint8Array(compressed.byteLength);
  safeCopy.set(compressed);
  await writer.write(safeCopy);
  await writer.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

async function unzipEntriesFromArrayBuffer(buf: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const files = new Map<string, Uint8Array>();

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('File EPUB không đúng cấu trúc ZIP hợp lệ.');
  }

  const cdCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');

  for (let i = 0; i < cdCount && cdOffset + 46 <= bytes.length; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/') || localHeaderOffset + 30 > bytes.length) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;

    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    if (compressionMethod === 0) {
      files.set(name, rawSlice);
    } else if (compressionMethod === 8) {
      try {
        const inflated = await inflateRawBytes(rawSlice);
        files.set(name, inflated);
      } catch {
        // skip corrupted entry
      }
    }
  }
  return files;
}

function htmlStringToParagraphs(html: string): { title: string; paragraphs: string[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, nav, svg').forEach((el) => el.remove());

  const heading =
    doc.querySelector('h1, h2, h3, title')?.textContent?.replace(/\s+/g, ' ').trim() || '';

  const blocks: string[] = [];
  const pEls = doc.querySelectorAll('p, blockquote, li, h1, h2, h3, h4');
  if (pEls.length > 0) {
    pEls.forEach((el) => {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length >= 2) blocks.push(txt);
    });
  } else {
    const bodyText = (doc.body?.textContent || '').trim();
    bodyText
      .split(/\n\s*\n+/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => s.length >= 2)
      .forEach((s) => blocks.push(s));
  }
  return { title: heading, paragraphs: blocks };
}

function detectLanguageSimple(sampleText: string): BookLanguage {
  const viChars = sampleText.match(/[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/gi);
  return viChars && viChars.length >= 6 ? 'vi' : 'en';
}

export async function parseImportedBookFile(file: File): Promise<BookItem> {
  const lowerName = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Sách mới';

  if (lowerName.endsWith('.epub')) {
    const buf = await file.arrayBuffer();
    const entries = await unzipEntriesFromArrayBuffer(buf);
    const decoder = new TextDecoder('utf-8');

    // Find OPF spine order
    let opfPath = '';
    const containerBytes = entries.get('META-INF/container.xml');
    if (containerBytes) {
      const containerXml = decoder.decode(containerBytes);
      const match = containerXml.match(/full-path="([^"]+)"/i);
      if (match) opfPath = match[1];
    }
    if (!opfPath) {
      opfPath = Array.from(entries.keys()).find((k) => k.toLowerCase().endsWith('.opf')) || '';
    }

    let title = baseTitle;
    let author = 'Sách cá nhân (.EPUB)';
    const orderedContentPaths: string[] = [];

    if (opfPath && entries.has(opfPath)) {
      const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
      const opfXml = decoder.decode(entries.get(opfPath)!);
      const doc = new DOMParser().parseFromString(opfXml, 'application/xml');
      const dcTitle = doc.querySelector('title')?.textContent?.trim();
      const dcCreator = doc.querySelector('creator')?.textContent?.trim();
      if (dcTitle) title = dcTitle;
      if (dcCreator) author = dcCreator;

      const manifestMap = new Map<string, string>();
      doc.querySelectorAll('manifest > item').forEach((item) => {
        const id = item.getAttribute('id');
        const href = item.getAttribute('href');
        const media = item.getAttribute('media-type') || '';
        if (id && href && (/html|xml/i.test(media) || /\.(x?html?|htm)$/i.test(href))) {
          manifestMap.set(id, decodeURIComponent(opfDir + href));
        }
      });

      doc.querySelectorAll('spine > itemref').forEach((ref) => {
        const idref = ref.getAttribute('idref');
        if (idref && manifestMap.has(idref)) {
          orderedContentPaths.push(manifestMap.get(idref)!);
        }
      });
    }

    if (orderedContentPaths.length === 0) {
      Array.from(entries.keys())
        .filter((k) => /\.(x?html?|htm)$/i.test(k) && !/toc|nav/i.test(k))
        .sort()
        .forEach((k) => orderedContentPaths.push(k));
    }

    const chapters: BookChapter[] = [];
    for (let i = 0; i < orderedContentPaths.length; i++) {
      const path = orderedContentPaths[i];
      const raw = entries.get(path);
      if (!raw) continue;
      const html = decoder.decode(raw);
      const parsed = htmlStringToParagraphs(html);
      if (parsed.paragraphs.length === 0) continue;
      chapters.push({
        id: `epub-ch-${chapters.length + 1}`,
        title: parsed.title || `Chương ${chapters.length + 1}`,
        paragraphs: parsed.paragraphs,
      });
    }

    if (chapters.length === 0) {
      throw new Error('Không trích xuất được nội dung văn bản từ file EPUB này.');
    }

    const sample = chapters[0].paragraphs.slice(0, 5).join(' ');
    return {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      subtitle: `${chapters.length} chương · Nhập từ ${file.name}`,
      author,
      language: detectLanguageSimple(sample),
      category: 'selfhelp',
      source: 'local',
      coverAccent: '#2563eb',
      summaryVi: `Sách cá nhân định dạng EPUB (${chapters.length} chương). Có thể đọc trực tiếp, nghe Sách Nói TTS hoặc nhờ Vịt AI tóm tắt từng chương.`,
      keyTakeawaysVi: [],
      chapters: chapters.slice(0, 220),
      addedAt: Date.now(),
    };
  }

  if (lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
    const html = await file.text();
    const parsed = htmlStringToParagraphs(html);
    const chapters = splitRawTextIntoChapters(parsed.paragraphs.join('\n\n'), parsed.title || baseTitle);
    const sample = chapters[0]?.paragraphs.slice(0, 5).join(' ') || '';
    return {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: parsed.title || baseTitle,
      subtitle: `${chapters.length} phần · Nhập từ ${file.name}`,
      author: 'Tài liệu cá nhân (.HTML)',
      language: detectLanguageSimple(sample),
      category: 'selfhelp',
      source: 'local',
      coverAccent: '#0d9488',
      summaryVi: `Tài liệu HTML cá nhân (${chapters.length} phần) sẵn sàng đọc và nghe Sách Nói TTS.`,
      keyTakeawaysVi: [],
      chapters,
      addedAt: Date.now(),
    };
  }

  // Default: .txt, .md, .log, .csv, etc.
  const rawText = await file.text();
  const chapters = splitRawTextIntoChapters(rawText, baseTitle);
  const sample = chapters[0]?.paragraphs.slice(0, 5).join(' ') || rawText.slice(0, 400);
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: baseTitle,
    subtitle: `${chapters.length} phần · Nhập từ ${file.name}`,
    author: 'Sách cá nhân',
    language: detectLanguageSimple(sample),
    category: 'selfhelp',
    source: 'local',
    coverAccent: '#4f46e5',
    summaryVi: `Sách văn bản cá nhân (${chapters.length} phần) đã tự động tách chương, hỗ trợ nghe Sách Nói TTS và Vịt AI tóm tắt.`,
    keyTakeawaysVi: [],
    chapters,
    addedAt: Date.now(),
  };
}

// ============================================================================
// INDEXEDDB & LOCALSTORAGE PERSISTENCE (User Books, Highlights, Reading Progress)
// ============================================================================

const IDB_NAME = 'duck_book_studio_db_v1';
const IDB_VERSION = 3;
const IDB_STORE_BOOKS = 'user_books';
const IDB_STORE_TRANSLATIONS = 'translated_chapters';
const IDB_STORE_TTS_CACHE = 'tts_audio_cache';
const IDB_STORE_CHAPTER_AUDIO = 'chapter_audiobooks';
const HIGHLIGHTS_KEY = 'mate_book_studio_highlights_v1';
const PROGRESS_KEY = 'mate_book_studio_progress_v1';

export type BookTranslateEngine = 'fast' | 'ai';

export interface CachedChapterTranslation {
  key: string;
  bookId: string;
  chapterIdx: number;
  engine: BookTranslateEngine;
  paragraphs: string[];
  updatedAt: number;
}

export interface CachedTtsAudioChunk {
  key: string;
  voice: string;
  dataUri: string;
  sizeBytes: number;
  updatedAt: number;
}

export interface OfflineChapterAudioRecord {
  key: string;
  bookId: string;
  chapterIdx: number;
  voice: string;
  chapterTitle: string;
  mp3Bytes: ArrayBuffer;
  mimeType: string;
  sizeBytes: number;
  updatedAt: number;
}

function openBookDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_BOOKS)) {
        db.createObjectStore(IDB_STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(IDB_STORE_TRANSLATIONS)) {
        db.createObjectStore(IDB_STORE_TRANSLATIONS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(IDB_STORE_TTS_CACHE)) {
        db.createObjectStore(IDB_STORE_TTS_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(IDB_STORE_CHAPTER_AUDIO)) {
        db.createObjectStore(IDB_STORE_CHAPTER_AUDIO, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open book DB'));
  });
}

function hashTtsChunkKey(voice: string, text: string): string {
  // Fast deterministic 64-bit-ish FNV-1a pair hash to keep IDB keys compact & collision-free
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${voice}::${text.length}::${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

let ttsCachePruneCounter = 0;

export async function loadCachedTtsAudioUri(voice: string, text: string): Promise<string | null> {
  try {
    const db = await openBookDb();
    const key = hashTtsChunkKey(voice, text.trim());
    return await new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_TTS_CACHE, 'readonly');
        const req = tx.objectStore(IDB_STORE_TTS_CACHE).get(key);
        req.onsuccess = () => {
          const rec = req.result as CachedTtsAudioChunk | undefined;
          resolve(rec && rec.dataUri && rec.dataUri.length > 64 ? rec.dataUri : null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

export async function saveCachedTtsAudioUri(voice: string, text: string, dataUri: string): Promise<void> {
  if (!dataUri || dataUri.length < 64) return;
  try {
    const db = await openBookDb();
    const rec: CachedTtsAudioChunk = {
      key: hashTtsChunkKey(voice, text.trim()),
      voice,
      dataUri,
      sizeBytes: dataUri.length,
      updatedAt: Date.now(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_TTS_CACHE, 'readwrite');
      tx.objectStore(IDB_STORE_TTS_CACHE).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // Periodic LRU prune (keep latest 240 chunks / ~55MB max)
    ttsCachePruneCounter++;
    if (ttsCachePruneCounter % 24 === 0) {
      const tx = db.transaction(IDB_STORE_TTS_CACHE, 'readwrite');
      const store = tx.objectStore(IDB_STORE_TTS_CACHE);
      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const items = (allReq.result as CachedTtsAudioChunk[]) || [];
        if (items.length <= 240) return;
        items.sort((a, b) => a.updatedAt - b.updatedAt);
        const toDrop = items.slice(0, items.length - 200);
        for (const item of toDrop) {
          store.delete(item.key);
        }
      };
    }
  } catch {
    // ignore IDB quota errors cleanly
  }
}

export async function loadOfflineChapterAudio(
  bookId: string,
  chapterIdx: number,
  voice?: string
): Promise<OfflineChapterAudioRecord | null> {
  try {
    const db = await openBookDb();
    if (voice) {
      const exact = await new Promise<OfflineChapterAudioRecord | null>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_CHAPTER_AUDIO, 'readonly');
          const req = tx.objectStore(IDB_STORE_CHAPTER_AUDIO).get(`${bookId}::${chapterIdx}::${voice}`);
          req.onsuccess = () => resolve((req.result as OfflineChapterAudioRecord) || null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (exact) return exact;
    }
    // Fallback: match any saved voice for this book + chapter
    const prefix = `${bookId}::${chapterIdx}::`;
    return await new Promise<OfflineChapterAudioRecord | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_CHAPTER_AUDIO, 'readonly');
        const req = tx.objectStore(IDB_STORE_CHAPTER_AUDIO).getAll();
        req.onsuccess = () => {
          const list = ((req.result as OfflineChapterAudioRecord[]) || []).filter((r) =>
            r.key.startsWith(prefix)
          );
          list.sort((a, b) => b.updatedAt - a.updatedAt);
          resolve(list[0] || null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

export async function saveOfflineChapterAudio(record: OfflineChapterAudioRecord): Promise<void> {
  try {
    const db = await openBookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_CHAPTER_AUDIO, 'readwrite');
      tx.objectStore(IDB_STORE_CHAPTER_AUDIO).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB write error
  }
}

export async function loadCachedChapterTranslation(
  bookId: string,
  chapterIdx: number,
  preferredEngine: BookTranslateEngine
): Promise<CachedChapterTranslation | null> {
  try {
    const db = await openBookDb();
    const readOne = (engine: BookTranslateEngine) =>
      new Promise<CachedChapterTranslation | null>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_TRANSLATIONS, 'readonly');
          const req = tx.objectStore(IDB_STORE_TRANSLATIONS).get(`${bookId}::${chapterIdx}::${engine}`);
          req.onsuccess = () => resolve((req.result as CachedChapterTranslation) || null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });

    // Always prefer 'ai' cache if available, or match preferredEngine
    const exact = await readOne(preferredEngine);
    if (exact && Array.isArray(exact.paragraphs) && exact.paragraphs.length > 0) return exact;
    if (preferredEngine === 'fast') {
      const aiUpgrade = await readOne('ai');
      if (aiUpgrade && Array.isArray(aiUpgrade.paragraphs) && aiUpgrade.paragraphs.length > 0) {
        return aiUpgrade;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveCachedChapterTranslation(
  bookId: string,
  chapterIdx: number,
  engine: BookTranslateEngine,
  paragraphs: string[]
): Promise<void> {
  try {
    const db = await openBookDb();
    const record: CachedChapterTranslation = {
      key: `${bookId}::${chapterIdx}::${engine}`,
      bookId,
      chapterIdx,
      engine,
      paragraphs,
      updatedAt: Date.now(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_TRANSLATIONS, 'readwrite');
      tx.objectStore(IDB_STORE_TRANSLATIONS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB write error
  }
}

export async function loadSavedUserBooks(): Promise<BookItem[]> {
  try {
    const db = await openBookDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_BOOKS, 'readonly');
      const req = tx.objectStore(IDB_STORE_BOOKS).getAll();
      req.onsuccess = () => {
        const list = (req.result as BookItem[]) || [];
        list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveUserBook(book: BookItem): Promise<void> {
  try {
    const db = await openBookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_BOOKS, 'readwrite');
      tx.objectStore(IDB_STORE_BOOKS).put({ ...book, addedAt: book.addedAt || Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB write error
  }
}

export async function deleteUserBook(bookId: string): Promise<void> {
  try {
    const db = await openBookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_BOOKS, 'readwrite');
      tx.objectStore(IDB_STORE_BOOKS).delete(bookId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function loadBookHighlights(): BookHighlight[] {
  try {
    const raw = localStorage.getItem(HIGHLIGHTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookHighlight[]) : [];
  } catch {
    return [];
  }
}

export function saveBookHighlights(items: BookHighlight[]): void {
  try {
    localStorage.setItem(HIGHLIGHTS_KEY, JSON.stringify(items.slice(0, 300)));
  } catch {
    // ignore
  }
}

export function loadAllBookProgress(): Record<string, BookProgressRecord> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, BookProgressRecord>) : {};
  } catch {
    return {};
  }
}

export function saveBookProgress(rec: BookProgressRecord): void {
  try {
    const all = loadAllBookProgress();
    all[rec.bookId] = rec;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}
