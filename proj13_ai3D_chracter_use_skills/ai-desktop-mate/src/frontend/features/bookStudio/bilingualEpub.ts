import { strToU8, zipSync, type Zippable } from 'fflate';
import { isLikelyVietnameseText, loadCachedChapterTranslation, type BookItem, type BookTranslateEngine } from './bookCatalog';

const xml = (value: string) => value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const page = (title: string, content: string) => strToU8(declaration +
  '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi" lang="vi">' +
  '<head><title>' + xml(title) + '</title><style>body{line-height:1.55}section{margin:1.4em 0}p{margin:.35em 0}.vi{border-left:.14em solid #549786;padding-left:.8em}</style></head>' +
  '<body><h1>' + xml(title) + '</h1>' + content + '</body></html>');

export async function bilingualEpub(book: BookItem, engine: BookTranslateEngine): Promise<Blob> {
  const files: Zippable = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(declaration + '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
  };
  const toc: string[] = [];
  const manifest: string[] = [];
  const spine: string[] = [];
  let pairs = 0;
  for (const [i, chapter] of book.chapters.entries()) {
    const original = chapter.paragraphs;
    const stored = await loadCachedChapterTranslation(book.id, i, engine, original)
      ?? (engine === 'ai' ? await loadCachedChapterTranslation(book.id, i, 'fast', original) : null);
    const id = 'chapter-' + (i + 1);
    const content = original.map((line, index) => {
      const translation = stored?.paragraphs[index]?.trim();
      if (!translation || translation === line.trim()) {
        if (!isLikelyVietnameseText(line) && /[a-z]{2,}/i.test(line) && !stored) {
          throw new Error('Chương ' + (i + 1) + ' chưa có bản dịch đầy đủ. Chọn “Dịch cả sách” rồi xuất lại.');
        }
        return '<p xml:lang="' + (isLikelyVietnameseText(line) ? 'vi' : 'en') + '">' + xml(line) + '</p>';
      }
      pairs++;
      return '<section><p xml:lang="en" lang="en">' + xml(line) + '</p><p class="vi" xml:lang="vi" lang="vi">' + xml(translation) + '</p></section>';
    }).join('');
    files['EPUB/' + id + '.xhtml'] = page(chapter.title, content);
    toc.push('<li><a href="' + id + '.xhtml">' + xml(chapter.title) + '</a></li>');
    manifest.push('<item id="' + id + '" href="' + id + '.xhtml" media-type="application/xhtml+xml"/>');
    spine.push('<itemref idref="' + id + '"/>');
  }
  if (!pairs) throw new Error('Chưa có bản dịch để xuất EPUB song ngữ.');
  files['EPUB/nav.xhtml'] = page('Mục lục', '<nav epub:type="toc"><ol>' + toc.join('') + '</ol></nav>');
  files['EPUB/book.opf'] = strToU8(declaration +
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">' +
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:' + crypto.randomUUID() + '</dc:identifier>' +
    '<dc:title>' + xml(book.title) + ' (Anh – Việt)</dc:title><dc:creator>' + xml(book.author) + '</dc:creator>' +
    '<dc:language>en</dc:language><dc:language>vi</dc:language>' +
    (book.sourceUrl ? '<dc:source>' + xml(book.sourceUrl) + '</dc:source>' : '') +
    '<meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</meta></metadata>' +
    '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' +
    manifest.join('') + '</manifest><spine>' + spine.join('') + '</spine></package>');
  return new Blob([new Uint8Array(zipSync(files, { level: 4 }))], { type: 'application/epub+zip' });
}

export async function downloadBilingualBook(book: BookItem, engine: BookTranslateEngine): Promise<void> {
  const url = URL.createObjectURL(await bilingualEpub(book, engine));
  const link = document.createElement('a');
  link.href = url;
  link.download = book.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 120) + ' - Anh Viet.epub';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
