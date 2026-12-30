import { isLikelyVietnameseText, translateTextToVietnamese } from './bookCatalog';

// Reading, speech and chapter prefetch frequently request the same text at once.
const pending = new Map<string, Promise<string>>();
const waiting: Array<() => void> = [];
let running = 0;

async function request(text: string): Promise<string> {
  if (running >= 3) await new Promise<void>(resolve => waiting.push(resolve));
  else running++;
  try {
    return await translateTextToVietnamese(text);
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

async function translateLines(lines: string[]): Promise<string[]> {
  if (lines.length === 1) return [await request(lines[0])];
  const output = await request(lines.join('\n'));
  if (!output) return lines.map(() => '');
  const parts = output.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (parts.length === lines.length) return parts;
  // Some services collapse newlines. Never assign a merged answer to one paragraph.
  return Promise.all(lines.map(request));
}

export function translateReadingBatch(texts: string[]): Promise<string[]> {
  const newLines = [...new Set(texts.filter(text =>
    text.trim() && !isLikelyVietnameseText(text) && !pending.has(text)))];
  let cursor = 0;
  while (cursor < newLines.length) {
    const group = [newLines[cursor++]];
    let size = group[0].length;
    while (cursor < newLines.length && group.length < 6 && size + newLines[cursor].length + 1 <= 1500) {
      size += newLines[cursor].length + 1;
      group.push(newLines[cursor++]);
    }
    const translated = translateLines(group.map(text => text.replace(/\s+/g, ' ').trim()));
    group.forEach((text, index) => {
      const value = translated.then(parts => parts[index]).finally(() => pending.delete(text));
      pending.set(text, value);
    });
  }
  return Promise.all(texts.map(text => pending.get(text) ?? text));
}
