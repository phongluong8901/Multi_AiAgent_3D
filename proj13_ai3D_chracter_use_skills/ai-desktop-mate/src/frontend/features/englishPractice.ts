import intervals from '../../core/englishIntervals.json';

export function reviewLabel(mastery: number, grade: number) {
  const minutes = intervals[grade - 1][Math.min(5, Math.max(0, mastery))];
  return minutes < 1440 ? minutes + ' phút' : minutes / 1440 + ' ngày';
}

// Căn chỉnh theo thứ tự. Bản chép lời không chứa thông tin âm vị.
export function alignTranscript(target: string, transcript: string) {
  const words = normalizeWords(target);
  const heard = normalizeWords(transcript);
  const n = words.length, m = heard.length;
  const tokens = words.map(word => ({ word, status: 'miss' as 'miss' | 'hit' | 'close', heard: '' }));
  const extra: string[] = [];
  // Hạn chế bộ nhớ nếu người học dán cả tài liệu vào ô luyện câu.
  if (!n || n > 300 || m > 600) return { pct: 0, tokens, extra, invalid: true };
  const d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    d[i][0] = i;
    for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1,
        d[i-1][j-1] + Number(words[i-1] !== heard[j-1]));
    }
  }
  let i = n, j = m;
  while (i || j) {
    if (i && j && words[i-1] === heard[j-1]) {
      tokens[--i].status = 'hit';
      j--;
    } else if (j && d[i][j] === d[i][j-1] + 1) {
      extra.unshift(heard[--j]);
    } else if (i && d[i][j] === d[i-1][j] + 1) {
      i--;
    } else {
      tokens[--i].status = 'close';
      tokens[i].heard = heard[--j];
    }
  }
  return { pct: Math.max(0, Math.round(100 * (1 - d[n][m] / n))), tokens, extra, invalid: false };
}

const forms: Record<string, string[]> = {
  go: ['goes','went','gone','going'], be: ['is','are','am','was','were','been','being'],
  have: ['has','had','having'], do: ['does','did','done','doing'], make: ['makes','made','making'], run: ['runs','ran','running'], buy: ['buys','bought','buying'],
  take: ['took','taken','taking','takes'], write: ['wrote','written','writing','writes'],
  give: ['gave','given','gives','giving'], see: ['saw','seen','sees','seeing'],
  teach: ['teaches','taught','teaching'], speak: ['speaks','spoke','spoken','speaking'],
};

// Chỉ che dạng từ xác định, không suy đoán theo tiền tố.
export function cloze(sentence: string, head: string, pos = '') {
  const w = head.toLowerCase().trim();
  if (!w || !sentence) return null;
  const options = [w];
  if (/^[a-z]+$/.test(w) && /^(verb|v\.?$|động từ)/i.test(pos)) {
    if (Object.prototype.hasOwnProperty.call(forms,w)) options.push(...forms[w]);
    else if (!['can','may','must','shall','will','should','would','could','might'].includes(w)) {
      const y = /[^aeiou]y$/.test(w);
      options.push(y ? w.slice(0,-1)+'ies' : w+(/(s|sh|ch|x|z|o)$/.test(w)?'es':'s'),
        y ? w.slice(0,-1)+'ied' : w+(w.endsWith('e')?'d':'ed'), w.replace(/e$/,'')+'ing');
    }
  }
  const escaped = options.map(v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const pattern = new RegExp("\\b(?:"+escaped.join('|')+")\\b(?!['’][a-z])",'gi');
  const hits = sentence.match(pattern);
  if (!hits || hits.length !== 1) return null;
  return { masked: sentence.replace(pattern,'______'), answer: hits[0].toLowerCase() };
}

function normalizeWords(text: string): string[] {
  const contractions: Array<[RegExp, string]> = [
    [/\bdon't\b/gi, 'do not'],
    [/\bdoesn't\b/gi, 'does not'],
    [/\bdidn't\b/gi, 'did not'],
    [/\bcan't\b/gi, 'cannot'],
    [/\bwon't\b/gi, 'will not'],
    [/\bisn't\b/gi, 'is not'],
    [/\baren't\b/gi, 'are not'],
    [/\bwasn't\b/gi, 'was not'],
    [/\bweren't\b/gi, 'were not'],
    [/\bhaven't\b/gi, 'have not'],
    [/\bhasn't\b/gi, 'has not'],
    [/\bi'm\b/gi, 'i am'],
    [/\bit's\b/gi, 'it is'],
    [/\bwe're\b/gi, 'we are'],
    [/\bthey're\b/gi, 'they are'],
    [/\byou're\b/gi, 'you are'],
    [/\bi've\b/gi, 'i have'],
    [/\bwe've\b/gi, 'we have'],
  ];
  let clean = text.toLowerCase().replace(/’/g, "'")
    .replace(/\b(i|you|he|she|it|we|they)'ll\b/g, '$1 will')
    .replace(/\b(you|they)'ve\b/g, '$1 have');
  for (const [re, rep] of contractions) {
    clean = clean.replace(re, rep);
  }
  return clean
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}


// Đổi thứ tự hiển thị, giữ chỉ số gốc để các đáp án đã lưu luôn hợp lệ.
// Dùng một seed mỗi phiên để mở lại câu sau khi chọn không làm các nút đổi chỗ.
const sessionSeed = Math.floor(Math.random()*0x100000000);
export function orderedChoices(options:string[], key?:string) {
  let state=sessionSeed;
  if(key) for (const ch of key) state=Math.imul(state^ch.charCodeAt(0),16777619);
  const choices=options.map((opt,oIdx)=>({opt,oIdx}));
  for(let i=choices.length-1;i>0;i--){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    const j=Math.floor((key?state/0x100000000:Math.random())*(i+1));
    [choices[i],choices[j]]=[choices[j],choices[i]];
  }
  return choices;
}
