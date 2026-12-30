import {
  type BookItem, type BookTranslateEngine, isLikelyVietnameseText,
  loadCachedChapterTranslation, saveCachedChapterTranslation,
  loadTranslationDraft, writeTranslationDraft, translationQuotaReached,
} from './bookCatalog';
import { translateReadingBatch } from './readingTranslation';

type Engine = BookTranslateEngine;
type Translate = (input: string, engine: Engine) => Promise<{text: string; usedEngine: Engine}>;
interface Job {
  book: BookItem;
  engine: Engine;
  paused: boolean;
  chapter: number;
  waiting: boolean;
}
const prefix = 'mate_book_job_v1:';
const separator = '\n\n[[P_SPLIT]]\n\n';

export async function prepareChapter(book: BookItem, index: number, engine: Engine,
  relevant: () => boolean, translate: Translate,
  display: (offset: number, lines: string[]) => void): Promise<void> {
  const original = book.chapters[index].paragraphs;
  if (!original.some(p => !isLikelyVietnameseText(p))) return;
  const cached = await loadCachedChapterTranslation(book.id, index, engine, original);
  if (!relevant()) return;
  if (cached) {
    display(0, cached.paragraphs);
    return;
  }
  const key = JSON.stringify(['draft', book.id, index, engine]);
  const draft = await loadTranslationDraft(key, original);
  const results = draft?.paragraphs ?? [];
  let used = draft?.engine ?? engine;
  if (results.length && relevant()) display(0, results);
  while (results.length < original.length && relevant()) {
    const start = results.length;
    const batch: string[] = [];
    let chars = 0;
    for (let i = start; i < original.length && batch.length < 5; i++) {
      if (batch.length && chars + original[i].length > 1450) break;
      batch.push(original[i]);
      chars += original[i].length + separator.length;
    }
    let translated: string[];
    if (engine === 'ai' && batch.every(p => !isLikelyVietnameseText(p))) {
      const response = await translate(batch.join(separator), engine);
      if (response.usedEngine === 'fast') used = 'fast';
      translated = response.text.split(/\s*\[\[\s*P_SPLIT\s*\]\]\s*/i).map(s => s.trim());
      if (translated.length !== batch.length) {
        translated = await translateReadingBatch(batch);
        used = 'fast';
      }
    } else {
      translated = await translateReadingBatch(batch);
      if (batch.some(p => !isLikelyVietnameseText(p))) used = 'fast';
    }
    if (!relevant()) return;
    if (!translated.every(Boolean)) throw new Error(translationQuotaReached()
      ? 'Dịch nhanh hết hạn mức.' : 'Chưa nhận đủ bản dịch.');
    results.push(...translated);
    await writeTranslationDraft(key, { original, paragraphs: results, engine: used });
    if (relevant()) display(start, translated);
  }
  if (!relevant()) return;
  if (!await saveCachedChapterTranslation(book.id, index, used, results, original)) {
    throw new Error('Không lưu được bản dịch trên máy.');
  }
  await writeTranslationDraft(key);
}

export class TranslationQueue {
  private jobs = new Map<string, Job>();
  private running = false;
  private retry?: number;

  constructor(private translate: Translate, private update: () => void,
    private display: (book: BookItem, index: number, offset: number, lines: string[]) => void,
    private notify: (message: string, success: boolean) => void) {}

  get(id: string): Readonly<Job> | undefined { return this.jobs.get(id); }

  restore(books: BookItem[]): void {
    for (const book of books) {
      const state = localStorage.getItem(prefix + book.id);
      if (!state || this.jobs.has(book.id)) continue;
      if (!/^(ai|fast):(paused|running)$/.test(state)) continue;
      this.jobs.set(book.id, {book, engine: state.startsWith('ai:') ? 'ai' : 'fast',
        paused: state.endsWith(':paused'), waiting: false, chapter: 0});
    }
    this.update();
    void this.run();
  }

  toggle(book: BookItem, engine: Engine): void {
    const current = this.jobs.get(book.id);
    const paused = !!current && !current.paused && !current.waiting;
    const job: Job = { book, engine: current?.engine ?? engine, chapter: current?.chapter ?? 0, paused, waiting: false };
    localStorage.setItem(prefix + book.id, job.engine + (paused ? ':paused' : ':running'));
    this.jobs.set(book.id, job);
    this.update();
    void this.run();
  }

  remove(id: string): void {
    localStorage.removeItem(prefix + id);
    this.jobs.delete(id);
    this.update();
  }

  wake(): void {
    for (const job of this.jobs.values()) job.waiting = false;
    void this.run();
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        const job = [...this.jobs.values()].find(j => !j.paused && !j.waiting);
        if (!job) break;
        const {book} = job;
        const relevant = () => this.get(book.id) === job;
        try {
          for (let index = job.chapter; index < book.chapters.length && relevant(); index++) {
            job.chapter = index;
            this.update();
            await prepareChapter(book, index, job.engine, relevant, this.translate,
              (offset, lines) => this.display(book, index, offset, lines));
          }
          if (!relevant()) continue;
          this.remove(book.id);
          this.notify('Đã dịch và lưu “' + book.title + '”. Có thể xuất EPUB song ngữ.', true);
        } catch (error) {
          if (!relevant()) continue;
          job.waiting = true;
          this.notify((error instanceof Error ? error.message : 'Dịch bị gián đoạn.') + ' Đã giữ tiến độ và sẽ tự thử lại.', false);
          this.update();
        }
      }
    } finally {
      this.running = false;
      window.clearTimeout(this.retry);
      if ([...this.jobs.values()].some(j => j.waiting)) {
        this.retry = window.setTimeout(() => this.wake(), translationQuotaReached() ? 900000 : 60000);
      }
    }
  }
}
