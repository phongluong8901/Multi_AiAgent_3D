/**
 * Comprehensive English Reference Tables ("Tra Cứu Nhanh" Hub):
 *  1. 125 Essential Irregular Verbs (V1 - V2 - V3, patterns AAA/ABB/ABA/ABC/AAB, exam traps)
 *  2. 56 Core Phrasal Verbs (root filter, formal synonym, separable flag, example)
 *  3. Word Formation: 18 Affix Rules + 32 High-Frequency Exam Word Families
 *  4. 36 Core Collocations (Make/Do/Take/Have/Pay/Keep/Catch) + 30 Dependent Prepositions + 18 Academic Linkers
 * Strictly zero emojis.
 */

import type { GrammarLevel } from './types';

export type IrregularPattern = 'AAA' | 'ABB' | 'ABA' | 'ABC' | 'AAB';

export interface IrregularVerbItem {
  v1: string;
  v2: string;
  v3: string;
  meaningVi: string;
  pattern: IrregularPattern;
  level: GrammarLevel;
  ipa?: string;
  trapVi?: string;
}

export interface PhrasalVerbRefItem {
  phrase: string;
  root: string;
  meaningVi: string;
  synonymEn: string;
  exampleEn: string;
  level: GrammarLevel;
  separable: boolean;
}

export interface AffixRuleItem {
  affix: string;
  kind: 'prefix' | 'noun' | 'verb' | 'adj' | 'adv';
  meaningVi: string;
  examples: string;
}

export interface WordFamilyItem {
  verb: string;
  noun: string;
  adjective: string;
  adverb: string;
  meaningVi: string;
}

export interface CollocationRefItem {
  verb: string;
  phrase: string;
  meaningVi: string;
  trapVi?: string;
}

export interface DependentPrepRefItem {
  expression: string;
  prep: string;
  meaningVi: string;
  exampleEn: string;
}

export interface AcademicLinkerItem {
  group: string;
  connectors: string;
  punctuationRule: string;
  meaningVi: string;
  exampleEn: string;
}

// ============================================================================
// 1. 125 ESSENTIAL IRREGULAR VERBS (SORTED ALPHABETICALLY)
// ============================================================================
export const IRREGULAR_VERBS: IrregularVerbItem[] = [
  { v1: 'arise', v2: 'arose', v3: 'arisen', meaningVi: 'phát sinh, nảy sinh', pattern: 'ABC', level: 'B1-B2', trapVi: 'Nội động từ (không có tân ngữ): Problems arose.' },
  { v1: 'awake', v2: 'awoke', v3: 'awoken', meaningVi: 'tỉnh giấc, đánh thức', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'be', v2: 'was/were', v3: 'been', meaningVi: 'thì, là, ở', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'bear', v2: 'bore', v3: 'borne/born', meaningVi: 'chịu đựng; sinh ra', pattern: 'ABC', level: 'B1-B2', trapVi: 'be born = được sinh ra; borne = mang/chịu đựng.' },
  { v1: 'beat', v2: 'beat', v3: 'beaten', meaningVi: 'đánh bại, đập (tim)', pattern: 'AAB', level: 'A1-A2', trapVi: 'V1 = V2 = beat, nhưng V3 là beaten (không phải beat).' },
  { v1: 'become', v2: 'became', v3: 'become', meaningVi: 'trở nên, trở thành', pattern: 'ABA', level: 'A1-A2' },
  { v1: 'begin', v2: 'began', v3: 'begun', meaningVi: 'bắt đầu', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'bend', v2: 'bent', v3: 'bent', meaningVi: 'uốn cong, cúi xuống', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'bet', v2: 'bet', v3: 'bet', meaningVi: 'đánh cược, cá cược', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'bid', v2: 'bid', v3: 'bid', meaningVi: 'trả giá, đấu thầu', pattern: 'AAA', level: 'C1-C2' },
  { v1: 'bind', v2: 'bound', v3: 'bound', meaningVi: 'buộc, ràng buộc', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'bite', v2: 'bit', v3: 'bitten', meaningVi: 'cắn', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'bleed', v2: 'bled', v3: 'bled', meaningVi: 'chảy máu', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'blow', v2: 'blew', v3: 'blown', meaningVi: 'thổi', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'break', v2: 'broke', v3: 'broken', meaningVi: 'làm vỡ, gãy, phá vỡ', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'breed', v2: 'bred', v3: 'bred', meaningVi: 'nhân giống, nuôi dưỡng', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'bring', v2: 'brought', v3: 'brought', meaningVi: 'mang lại, đem đến', pattern: 'ABB', level: 'A1-A2', trapVi: 'Đừng nhầm với buy-bought-bought (bring có chữ r -> brought).' },
  { v1: 'broadcast', v2: 'broadcast', v3: 'broadcast', meaningVi: 'phát sóng, phát thanh', pattern: 'AAA', level: 'B1-B2', trapVi: 'Không thêm -ed trong tiếng Anh học thuật chuẩn.' },
  { v1: 'build', v2: 'built', v3: 'built', meaningVi: 'xây dựng', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'burn', v2: 'burnt/burned', v3: 'burnt/burned', meaningVi: 'đốt cháy, làm bỏng', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'burst', v2: 'burst', v3: 'burst', meaningVi: 'nổ tung, vỡ òa', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'buy', v2: 'bought', v3: 'bought', meaningVi: 'mua', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'cast', v2: 'cast', v3: 'cast', meaningVi: 'ném, đúc, bỏ phiếu', pattern: 'AAA', level: 'B1-B2', trapVi: 'Tương tự forecast-forecast-forecast (dự báo).' },
  { v1: 'catch', v2: 'caught', v3: 'caught', meaningVi: 'bắt lấy, kịp (xe), mắc (bệnh)', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'choose', v2: 'chose', v3: 'chosen', meaningVi: 'lựa chọn', pattern: 'ABC', level: 'A1-A2', trapVi: 'Chú ý 1 chữ o ở V2 (chose) và V3 (chosen).' },
  { v1: 'cling', v2: 'clung', v3: 'clung', meaningVi: 'bám chặt vào', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'come', v2: 'came', v3: 'come', meaningVi: 'đến, đi tới', pattern: 'ABA', level: 'A1-A2' },
  { v1: 'cost', v2: 'cost', v3: 'cost', meaningVi: 'trị giá, tốn (chi phí)', pattern: 'AAA', level: 'A1-A2', trapVi: 'Không có "costed" khi nói về giá tiền.' },
  { v1: 'creep', v2: 'crept', v3: 'crept', meaningVi: 'bò, len lỏi, rón rén', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'cut', v2: 'cut', v3: 'cut', meaningVi: 'cắt, cắt giảm', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'deal', v2: 'dealt', v3: 'dealt', meaningVi: 'xử lý, giao dịch (deal with)', pattern: 'ABB', level: 'B1-B2', ipa: '/diːl/ - /delt/ - /delt/' },
  { v1: 'dig', v2: 'dug', v3: 'dug', meaningVi: 'đào, xới', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'do', v2: 'did', v3: 'done', meaningVi: 'làm, thực hiện', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'draw', v2: 'drew', v3: 'drawn', meaningVi: 'vẽ; rút (tiền/kết luận)', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'dream', v2: 'dreamt/dreamed', v3: 'dreamt/dreamed', meaningVi: 'mơ thấy, mơ ước', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'drink', v2: 'drank', v3: 'drunk', meaningVi: 'uống', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'drive', v2: 'drove', v3: 'driven', meaningVi: 'lái xe, thúc đẩy', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'eat', v2: 'ate', v3: 'eaten', meaningVi: 'ăn', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'fall', v2: 'fell', v3: 'fallen', meaningVi: 'rơi, ngã, sụt giảm', pattern: 'ABC', level: 'A1-A2', trapVi: 'Rất hay nhầm với feel-felt-felt (cảm thấy) và fell-felled-felled (đốn cây).' },
  { v1: 'feed', v2: 'fed', v3: 'fed', meaningVi: 'cho ăn, cung cấp dữ liệu', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'feel', v2: 'felt', v3: 'felt', meaningVi: 'cảm thấy', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'fight', v2: 'fought', v3: 'fought', meaningVi: 'chiến đấu, đấu tranh', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'find', v2: 'found', v3: 'found', meaningVi: 'tìm thấy, nhận thấy', pattern: 'ABB', level: 'A1-A2', trapVi: 'Phân biệt với động từ có quy tắc found-founded-founded (thành lập).' },
  { v1: 'flee', v2: 'fled', v3: 'fled', meaningVi: 'chạy trốn, tẩu thoát', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'fly', v2: 'flew', v3: 'flown', meaningVi: 'bay', pattern: 'ABC', level: 'A1-A2', trapVi: 'Đừng nhầm với flow-flowed-flowed (chảy - có quy tắc).' },
  { v1: 'forbid', v2: 'forbade', v3: 'forbidden', meaningVi: 'ngăn cấm', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'forecast', v2: 'forecast', v3: 'forecast', meaningVi: 'dự báo', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'forget', v2: 'forgot', v3: 'forgotten', meaningVi: 'quên', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'forgive', v2: 'forgave', v3: 'forgiven', meaningVi: 'tha thứ', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'freeze', v2: 'froze', v3: 'frozen', meaningVi: 'đóng băng, đông cứng', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'get', v2: 'got', v3: 'got/gotten', meaningVi: 'nhận được, trở nên', pattern: 'ABB', level: 'A1-A2', trapVi: 'Anh-Anh dùng got; Anh-Mỹ dùng gotten (trừ have got).' },
  { v1: 'give', v2: 'gave', v3: 'given', meaningVi: 'đưa, tặng, trao', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'go', v2: 'went', v3: 'gone', meaningVi: 'đi', pattern: 'ABC', level: 'A1-A2', trapVi: 'have been to (đã đi và về) khác have gone to (đang đi chưa về).' },
  { v1: 'grind', v2: 'ground', v3: 'ground', meaningVi: 'nghiền, xay', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'grow', v2: 'grew', v3: 'grown', meaningVi: 'mọc, trồng, tăng trưởng', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'hang', v2: 'hung', v3: 'hung', meaningVi: 'treo (tranh/áo), đi chơi', pattern: 'ABB', level: 'B1-B2', trapVi: 'Treo cổ xử tử dùng có quy tắc: hang-hanged-hanged!' },
  { v1: 'have', v2: 'had', v3: 'had', meaningVi: 'có, ăn uống, trải nghiệm', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'hear', v2: 'heard', v3: 'heard', meaningVi: 'nghe thấy', pattern: 'ABB', level: 'A1-A2', ipa: '/hɪər/ - /hɜːrd/ - /hɜːrd/' },
  { v1: 'hide', v2: 'hid', v3: 'hidden', meaningVi: 'giấu, trốn', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'hit', v2: 'hit', v3: 'hit', meaningVi: 'đánh, va đập, đạt mốc', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'hold', v2: 'held', v3: 'held', meaningVi: 'cầm, giữ, tổ chức (họp)', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'hurt', v2: 'hurt', v3: 'hurt', meaningVi: 'làm đau, tổn thương', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'keep', v2: 'kept', v3: 'kept', meaningVi: 'giữ, duy trì, tiếp tục', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'kneel', v2: 'knelt/kneeled', v3: 'knelt/kneeled', meaningVi: 'quỳ xuống', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'know', v2: 'knew', v3: 'known', meaningVi: 'biết, quen biết', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'lay', v2: 'laid', v3: 'laid', meaningVi: 'đặt, để (cái gì), đẻ trứng', pattern: 'ABB', level: 'B1-B2', trapVi: 'Ngoại động từ (luôn cần O): lay the table / lay eggs. Đừng nhầm với lie-lay-lain!' },
  { v1: 'lead', v2: 'led', v3: 'led', meaningVi: 'dẫn dắt, dẫn đến (lead to)', pattern: 'ABB', level: 'A1-A2', trapVi: 'V2/V3 là led (1 chữ e), KHÔNG viết "lead" cho quá khứ!' },
  { v1: 'lean', v2: 'leant/leaned', v3: 'leant/leaned', meaningVi: 'tựa vào, nghiêng người', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'leap', v2: 'leapt/leaped', v3: 'leapt/leaped', meaningVi: 'nhảy vọt', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'learn', v2: 'learnt/learned', v3: 'learnt/learned', meaningVi: 'học, biết tin', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'leave', v2: 'left', v3: 'left', meaningVi: 'rời đi, bỏ lại, để quên', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'lend', v2: 'lent', v3: 'lent', meaningVi: 'cho mượn, cho vay', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'let', v2: 'let', v3: 'let', meaningVi: 'cho phép, để cho', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'lie', v2: 'lay', v3: 'lain', meaningVi: 'nằm xuống, tọa lạc', pattern: 'ABC', level: 'B1-B2', trapVi: 'Nói dối là có quy tắc: lie-lied-lied. Đặt cái gì là lay-laid-laid!' },
  { v1: 'light', v2: 'lit/lighted', v3: 'lit/lighted', meaningVi: 'thắp sáng, đốt lửa', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'lose', v2: 'lost', v3: 'lost', meaningVi: 'mất, thua cuộc', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'make', v2: 'made', v3: 'made', meaningVi: 'làm, chế tạo, khiến cho', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'mean', v2: 'meant', v3: 'meant', meaningVi: 'có nghĩa là, định làm gì', pattern: 'ABB', level: 'A1-A2', ipa: '/miːn/ - /ment/ - /ment/' },
  { v1: 'meet', v2: 'met', v3: 'met', meaningVi: 'gặp gỡ, đáp ứng (nhu cầu)', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'mistake', v2: 'mistook', v3: 'mistaken', meaningVi: 'nhầm lẫn', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'overcome', v2: 'overcame', v3: 'overcome', meaningVi: 'vượt qua (khó khăn)', pattern: 'ABA', level: 'B1-B2' },
  { v1: 'overtake', v2: 'overtook', v3: 'overtaken', meaningVi: 'vượt mặt (xe/đối thủ)', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'pay', v2: 'paid', v3: 'paid', meaningVi: 'trả tiền, thanh toán', pattern: 'ABB', level: 'A1-A2', trapVi: 'Viết là paid (không phải "payed").' },
  { v1: 'prove', v2: 'proved', v3: 'proven/proved', meaningVi: 'chứng minh, tỏ ra là', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'put', v2: 'put', v3: 'put', meaningVi: 'đặt, để', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'quit', v2: 'quit', v3: 'quit', meaningVi: 'từ bỏ, nghỉ việc', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'read', v2: 'read', v3: 'read', meaningVi: 'đọc', pattern: 'AAA', level: 'A1-A2', ipa: '/riːd/ - /red/ - /red/', trapVi: 'Viết giống hệt nhưng V2/V3 đọc là /red/ giống màu đỏ!' },
  { v1: 'ride', v2: 'rode', v3: 'ridden', meaningVi: 'cưỡi, đi xe đạp/máy', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'ring', v2: 'rang', v3: 'rung', meaningVi: 'rung chuông, gọi điện', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'rise', v2: 'rose', v3: 'risen', meaningVi: 'tăng lên, mọc (mặt trời)', pattern: 'ABC', level: 'A1-A2', trapVi: 'Nội động từ (không có O). Đừng nhầm với ngoại động từ raise-raised-raised!' },
  { v1: 'run', v2: 'ran', v3: 'run', meaningVi: 'chạy, vận hành (công ty)', pattern: 'ABA', level: 'A1-A2' },
  { v1: 'say', v2: 'said', v3: 'said', meaningVi: 'nói', pattern: 'ABB', level: 'A1-A2', ipa: '/seɪ/ - /sed/ - /sed/' },
  { v1: 'see', v2: 'saw', v3: 'seen', meaningVi: 'nhìn thấy, hiểu', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'seek', v2: 'sought', v3: 'sought', meaningVi: 'tìm kiếm, mưu cầu', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'sell', v2: 'sold', v3: 'sold', meaningVi: 'bán', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'send', v2: 'sent', v3: 'sent', meaningVi: 'gửi đi', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'set', v2: 'set', v3: 'set', meaningVi: 'đặt, thiết lập, lặn (mặt trời)', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'sew', v2: 'sewed', v3: 'sewn/sewed', meaningVi: 'may, khâu vá', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'shake', v2: 'shook', v3: 'shaken', meaningVi: 'lắc, run rẩy, bắt tay', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'shine', v2: 'shone', v3: 'shone', meaningVi: 'chiếu sáng, tỏa sáng', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'shoot', v2: 'shot', v3: 'shot', meaningVi: 'bắn, quay phim, chụp ảnh', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'show', v2: 'showed', v3: 'shown', meaningVi: 'cho xem, chỉ ra, thể hiện', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'shrink', v2: 'shrank', v3: 'shrunk', meaningVi: 'co lại, thu hẹp', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'shut', v2: 'shut', v3: 'shut', meaningVi: 'đóng lại, khép lại', pattern: 'AAA', level: 'A1-A2' },
  { v1: 'sing', v2: 'sang', v3: 'sung', meaningVi: 'hát', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'sink', v2: 'sank', v3: 'sunk', meaningVi: 'chìm xuống, đắm', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'sit', v2: 'sat', v3: 'sat', meaningVi: 'ngồi', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'sleep', v2: 'slept', v3: 'slept', meaningVi: 'ngủ', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'slide', v2: 'slid', v3: 'slid', meaningVi: 'trượt, lướt nhẹ', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'smell', v2: 'smelt/smelled', v3: 'smelt/smelled', meaningVi: 'ngửi, có mùi', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'sow', v2: 'sowed', v3: 'sown/sowed', meaningVi: 'gieo hạt', pattern: 'ABC', level: 'C1-C2' },
  { v1: 'speak', v2: 'spoke', v3: 'spoken', meaningVi: 'nói (ngôn ngữ), phát biểu', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'spend', v2: 'spent', v3: 'spent', meaningVi: 'chi tiêu, dành (thời gian)', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'spill', v2: 'spilt/spilled', v3: 'spilt/spilled', meaningVi: 'làm đổ, tràn ra', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'spin', v2: 'spun', v3: 'spun', meaningVi: 'quay tròn, kéo sợi', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'split', v2: 'split', v3: 'split', meaningVi: 'chia tách, nứt ra', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'spoil', v2: 'spoilt/spoiled', v3: 'spoilt/spoiled', meaningVi: 'làm hỏng, chiều hư', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'spread', v2: 'spread', v3: 'spread', meaningVi: 'lan rộng, trải ra, phết', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'spring', v2: 'sprang', v3: 'sprung', meaningVi: 'bật dậy, nhảy vọt, xuất hiện', pattern: 'ABC', level: 'C1-C2' },
  { v1: 'stand', v2: 'stood', v3: 'stood', meaningVi: 'đứng, chịu đựng', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'steal', v2: 'stole', v3: 'stolen', meaningVi: 'ăn trộm, đánh cắp', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'stick', v2: 'stuck', v3: 'stuck', meaningVi: 'dán, dính, kẹt (be stuck)', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'sting', v2: 'stung', v3: 'stung', meaningVi: 'châm, đốt (ong/côn trùng)', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'stink', v2: 'stank', v3: 'stunk', meaningVi: 'bốc mùi hôi', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'strike', v2: 'struck', v3: 'struck', meaningVi: 'đánh, đình công, nảy ra ý', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'strive', v2: 'strove', v3: 'striven', meaningVi: 'phấn đấu, nỗ lực hết mình', pattern: 'ABC', level: 'C1-C2' },
  { v1: 'swear', v2: 'swore', v3: 'sworn', meaningVi: 'thề, chửi thề', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'sweep', v2: 'swept', v3: 'swept', meaningVi: 'quét dọn, càn quét', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'swell', v2: 'swelled', v3: 'swollen', meaningVi: 'sưng lên, phồng lên', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'swim', v2: 'swam', v3: 'swum', meaningVi: 'bơi lội', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'swing', v2: 'swung', v3: 'swung', meaningVi: 'đung đưa, vung mạnh', pattern: 'ABB', level: 'B1-B2' },
  { v1: 'take', v2: 'took', v3: 'taken', meaningVi: 'lấy, đưa đi, mất (thời gian)', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'teach', v2: 'taught', v3: 'taught', meaningVi: 'dạy học', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'tear', v2: 'tore', v3: 'torn', meaningVi: 'xé rách', pattern: 'ABC', level: 'B1-B2', ipa: '/teər/ - /tɔːr/ - /tɔːrn/' },
  { v1: 'tell', v2: 'told', v3: 'told', meaningVi: 'kể, bảo, phân biệt', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'think', v2: 'thought', v3: 'thought', meaningVi: 'suy nghĩ, cho rằng', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'throw', v2: 'threw', v3: 'thrown', meaningVi: 'ném, quăng', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'undergo', v2: 'underwent', v3: 'undergone', meaningVi: 'trải qua (phẫu thuật/thay đổi)', pattern: 'ABC', level: 'C1-C2' },
  { v1: 'understand', v2: 'understood', v3: 'understood', meaningVi: 'hiểu, thông cảm', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'undertake', v2: 'undertook', v3: 'undertaken', meaningVi: 'đảm nhận, tiến hành (nghiên cứu)', pattern: 'ABC', level: 'C1-C2' },
  { v1: 'upset', v2: 'upset', v3: 'upset', meaningVi: 'làm buồn, làm đảo lộn', pattern: 'AAA', level: 'B1-B2' },
  { v1: 'wake', v2: 'woke', v3: 'woken', meaningVi: 'thức dậy, đánh thức', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'wear', v2: 'wore', v3: 'worn', meaningVi: 'mặc, đeo, mòn dần', pattern: 'ABC', level: 'A1-A2' },
  { v1: 'weave', v2: 'wove', v3: 'woven', meaningVi: 'dệt vải, đan xen', pattern: 'ABC', level: 'C1-C2' },
  { v1: 'weep', v2: 'wept', v3: 'wept', meaningVi: 'khóc lóc, rơi lệ', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'win', v2: 'won', v3: 'won', meaningVi: 'chiến thắng, giành giải', pattern: 'ABB', level: 'A1-A2' },
  { v1: 'wind', v2: 'wound', v3: 'wound', meaningVi: 'quấn, lên dây cót, uốn lượn', pattern: 'ABB', level: 'C1-C2', ipa: '/waɪnd/ - /waʊnd/ - /waʊnd/', trapVi: 'Đừng nhầm với danh/động từ wound /wuːnd/ (vết thương -> wounded).' },
  { v1: 'withdraw', v2: 'withdrew', v3: 'withdrawn', meaningVi: 'rút tiền, rút lui', pattern: 'ABC', level: 'B1-B2' },
  { v1: 'withstand', v2: 'withstood', v3: 'withstood', meaningVi: 'chống chọi, chịu được lực', pattern: 'ABB', level: 'C1-C2' },
  { v1: 'write', v2: 'wrote', v3: 'written', meaningVi: 'viết', pattern: 'ABC', level: 'A1-A2' },
];

// ============================================================================
// 2. 56 CORE EXAM & DAILY PHRASAL VERBS
// ============================================================================
export const PHRASAL_VERBS_REF: PhrasalVerbRefItem[] = [
  { phrase: 'break down', root: 'break', meaningVi: 'hỏng hóc (máy móc); suy sụp; phân tích nhỏ', synonymEn: 'malfunction / analyze', exampleEn: 'Our server broke down during peak traffic.', level: 'A1-A2', separable: false },
  { phrase: 'break out', root: 'break', meaningVi: 'bùng phát (chiến tranh, dịch bệnh, hỏa hoạn)', synonymEn: 'erupt suddenly', exampleEn: 'A fire broke out in the warehouse overnight.', level: 'B1-B2', separable: false },
  { phrase: 'break into', root: 'break', meaningVi: 'đột nhập trái phép', synonymEn: 'enter by force', exampleEn: 'Someone tried to break into the database.', level: 'B1-B2', separable: false },
  { phrase: 'bring about', root: 'bring', meaningVi: 'gây ra, mang lại (thay đổi lớn)', synonymEn: 'cause / trigger', exampleEn: 'AI has brought about rapid changes in education.', level: 'B1-B2', separable: true },
  { phrase: 'bring up', root: 'bring', meaningVi: 'nuôi dưỡng (con cái); đề cập vấn đề', synonymEn: 'raise / mention', exampleEn: 'She brought up an important security concern.', level: 'A1-A2', separable: true },
  { phrase: 'call off', root: 'call', meaningVi: 'hủy bỏ (sự kiện, cuộc họp)', synonymEn: 'cancel', exampleEn: 'They called off the outdoor concert due to rain.', level: 'B1-B2', separable: true },
  { phrase: 'call for', root: 'call', meaningVi: 'đòi hỏi, kêu gọi cần phải có', synonymEn: 'require / demand', exampleEn: 'This crisis calls for immediate action.', level: 'B1-B2', separable: false },
  { phrase: 'carry out', root: 'carry', meaningVi: 'tiến hành, thực thi (nghiên cứu, kế hoạch)', synonymEn: 'conduct / execute', exampleEn: 'The team carried out a thorough audit.', level: 'B1-B2', separable: true },
  { phrase: 'carry on', root: 'carry', meaningVi: 'tiếp tục làm gì', synonymEn: 'continue', exampleEn: 'Please carry on with your presentation.', level: 'A1-A2', separable: false },
  { phrase: 'come across', root: 'come', meaningVi: 'tình cờ bắt gặp, tìm thấy', synonymEn: 'encounter by chance', exampleEn: 'I came across a great grammar reference online.', level: 'B1-B2', separable: false },
  { phrase: 'come up with', root: 'come', meaningVi: 'nghĩ ra (ý tưởng, giải pháp)', synonymEn: 'devise / invent', exampleEn: 'We need to come up with a faster algorithm.', level: 'B1-B2', separable: false },
  { phrase: 'come down with', root: 'come', meaningVi: 'mắc bệnh (cảm, cúm)', synonymEn: 'contract (an illness)', exampleEn: 'He came down with a bad cold before the exam.', level: 'B1-B2', separable: false },
  { phrase: 'cut down on', root: 'cut', meaningVi: 'cắt giảm (tiêu thụ, chi phí)', synonymEn: 'reduce', exampleEn: 'You should cut down on sugary drinks.', level: 'B1-B2', separable: false },
  { phrase: 'cut off', root: 'cut', meaningVi: 'cắt đứt (điện, nước, liên lạc)', synonymEn: 'disconnect / isolate', exampleEn: 'The storm cut off power to three districts.', level: 'B1-B2', separable: true },
  { phrase: 'figure out', root: 'other', meaningVi: 'tìm ra lời giải, hiểu ra bản chất', synonymEn: 'solve / comprehend', exampleEn: 'We finally figured out why the build failed.', level: 'A1-A2', separable: true },
  { phrase: 'get over', root: 'get', meaningVi: 'vượt qua (cú sốc, bệnh tật, khó khăn)', synonymEn: 'recover from / overcome', exampleEn: 'It took her months to get over the setback.', level: 'B1-B2', separable: false },
  { phrase: 'get along with', root: 'get', meaningVi: 'hòa hợp, có quan hệ tốt với ai', synonymEn: 'have a good relationship', exampleEn: 'She gets along well with all her teammates.', level: 'A1-A2', separable: false },
  { phrase: 'get rid of', root: 'get', meaningVi: 'loại bỏ, vứt bỏ thứ không cần', synonymEn: 'eliminate / discard', exampleEn: 'We must get rid of redundant dependencies.', level: 'B1-B2', separable: false },
  { phrase: 'get away with', root: 'get', meaningVi: 'thoát tội, làm sai mà không bị phạt', synonymEn: 'escape punishment for', exampleEn: 'Cheaters rarely get away with plagiarism.', level: 'C1-C2', separable: false },
  { phrase: 'give up', root: 'give', meaningVi: 'từ bỏ, bỏ cuộc', synonymEn: 'abandon / quit', exampleEn: 'Never give up when a math proof looks hard.', level: 'A1-A2', separable: true },
  { phrase: 'give off', root: 'give', meaningVi: 'tỏa ra (mùi, nhiệt, khí thải)', synonymEn: 'emit / release', exampleEn: 'Old engines give off harmful exhaust fumes.', level: 'B1-B2', separable: false },
  { phrase: 'give in', root: 'give', meaningVi: 'nhượng bộ, khuất phục', synonymEn: 'yield / surrender', exampleEn: 'Do not give in to short-term distractions.', level: 'B1-B2', separable: false },
  { phrase: 'go over', root: 'go', meaningVi: 'xem xét lại, ôn lại kỹ càng', synonymEn: 'review / examine', exampleEn: 'Let us go over the irregular verbs before bed.', level: 'A1-A2', separable: false },
  { phrase: 'go through', root: 'go', meaningVi: 'trải qua (khó khăn); kiểm tra từng mục', synonymEn: 'undergo / inspect', exampleEn: 'The startup went through a tough funding year.', level: 'B1-B2', separable: false },
  { phrase: 'go off', root: 'go', meaningVi: 'đổ chuông (báo thức); nổ; ôi thiu (thức ăn)', synonymEn: 'ring / explode / spoil', exampleEn: 'My alarm went off at 6 a.m. sharp.', level: 'B1-B2', separable: false },
  { phrase: 'hold up', root: 'hold', meaningVi: 'làm trì hoãn, kẹt lại', synonymEn: 'delay', exampleEn: 'Heavy traffic held up our delivery truck.', level: 'B1-B2', separable: true },
  { phrase: 'keep up with', root: 'keep', meaningVi: 'theo kịp (tốc độ, xu hướng công nghệ)', synonymEn: 'stay abreast of', exampleEn: 'Engineers must keep up with new frameworks.', level: 'B1-B2', separable: false },
  { phrase: 'look after', root: 'look', meaningVi: 'chăm sóc, trông nom', synonymEn: 'take care of', exampleEn: 'Who will look after the pets while you travel?', level: 'A1-A2', separable: false },
  { phrase: 'look up', root: 'look', meaningVi: 'tra cứu (từ điển, thông tin)', synonymEn: 'search for', exampleEn: 'Look up unfamiliar collocations immediately.', level: 'A1-A2', separable: true },
  { phrase: 'look up to', root: 'look', meaningVi: 'kính trọng, ngưỡng mộ ai', synonymEn: 'admire / respect', exampleEn: 'Young researchers look up to Professor Minh.', level: 'B1-B2', separable: false },
  { phrase: 'look down on', root: 'look', meaningVi: 'coi thường, khinh miệt ai', synonymEn: 'despise', exampleEn: 'Never look down on beginners asking basic questions.', level: 'B1-B2', separable: false },
  { phrase: 'look forward to', root: 'look', meaningVi: 'mong đợi (theo sau bởi V-ing / Danh từ)', synonymEn: 'anticipate eagerly', exampleEn: 'I look forward to hearing from your team.', level: 'A1-A2', separable: false },
  { phrase: 'look into', root: 'look', meaningVi: 'điều tra, xem xét kỹ vấn đề', synonymEn: 'investigate', exampleEn: 'Support is looking into the login error.', level: 'B1-B2', separable: false },
  { phrase: 'make up', root: 'make', meaningVi: 'bịa chuyện; trang điểm; làm hòa; chiếm tỉ lệ', synonymEn: 'invent / constitute / reconcile', exampleEn: 'Renewables make up 40 percent of total output.', level: 'B1-B2', separable: true },
  { phrase: 'make up for', root: 'make', meaningVi: 'bù đắp cho (thiếu sót, mất mát)', synonymEn: 'compensate for', exampleEn: 'Hard work can make up for a slow start.', level: 'B1-B2', separable: false },
  { phrase: 'make out', root: 'make', meaningVi: 'nhìn rõ, nghe rõ, hiểu ra khó khăn', synonymEn: 'discern / decipher', exampleEn: 'I could barely make out the faded handwriting.', level: 'C1-C2', separable: true },
  { phrase: 'put off', root: 'put', meaningVi: 'trì hoãn (+ V-ing)', synonymEn: 'postpone / delay', exampleEn: 'Stop putting off your IELTS writing practice.', level: 'A1-A2', separable: true },
  { phrase: 'put up with', root: 'put', meaningVi: 'chịu đựng (tiếng ồn, thái độ xấu)', synonymEn: 'tolerate / endure', exampleEn: 'I cannot put up with constant interruptions.', level: 'B1-B2', separable: false },
  { phrase: 'put out', root: 'put', meaningVi: 'dập tắt (lửa); phát hành', synonymEn: 'extinguish / publish', exampleEn: 'Firefighters put out the blaze in ten minutes.', level: 'B1-B2', separable: true },
  { phrase: 'run out of', root: 'run', meaningVi: 'hết sạch, cạn kiệt (thời gian, tiền, pin)', synonymEn: 'exhaust / deplete', exampleEn: 'We ran out of time on the last reading passage.', level: 'A1-A2', separable: false },
  { phrase: 'run into', root: 'run', meaningVi: 'tình cờ gặp ai; đâm phải; gặp rắc rối', synonymEn: 'meet unexpectedly / encounter', exampleEn: 'I ran into my former teacher at the bookstore.', level: 'B1-B2', separable: false },
  { phrase: 'set up', root: 'set', meaningVi: 'thành lập (công ty), thiết lập (hệ thống)', synonymEn: 'establish / configure', exampleEn: 'They set up an AI lab in Ho Chi Minh City.', level: 'A1-A2', separable: true },
  { phrase: 'set off', root: 'set', meaningVi: 'khởi hành; kích hoạt (báo động)', synonymEn: 'depart / trigger', exampleEn: 'We set off at dawn to avoid rush hour.', level: 'B1-B2', separable: false },
  { phrase: 'stand out', root: 'other', meaningVi: 'nổi bật, vượt trội hơn hẳn', synonymEn: 'be conspicuous / excel', exampleEn: 'Her portfolio stands out from other applicants.', level: 'B1-B2', separable: false },
  { phrase: 'take off', root: 'take', meaningVi: 'cất cánh (máy bay); cởi đồ; thành công đột phá', synonymEn: 'depart / remove / surge', exampleEn: 'The new product took off within two months.', level: 'A1-A2', separable: true },
  { phrase: 'take after', root: 'take', meaningVi: 'giống ai (ngoại hình, tính cách gia đình)', synonymEn: 'resemble', exampleEn: 'She takes after her mother in calm focus.', level: 'B1-B2', separable: false },
  { phrase: 'take over', root: 'take', meaningVi: 'tiếp quản, thâu tóm quyền kiểm soát', synonymEn: 'assume control of', exampleEn: 'A global firm took over the local logistics chain.', level: 'B1-B2', separable: true },
  { phrase: 'take up', root: 'take', meaningVi: 'bắt đầu (sở thích mới); chiếm (thời gian/không gian)', synonymEn: 'adopt / occupy', exampleEn: 'He took up chess to sharpen strategic thinking.', level: 'B1-B2', separable: true },
  { phrase: 'take in', root: 'take', meaningVi: 'tiếp thu kiến thức; lừa gạt (be taken in)', synonymEn: 'absorb / deceive', exampleEn: 'There was too much information to take in at once.', level: 'C1-C2', separable: true },
  { phrase: 'turn down', root: 'turn', meaningVi: 'từ chối (lời mời/đề nghị); vặn nhỏ âm lượng', synonymEn: 'reject / decline', exampleEn: 'He turned down the job offer to pursue a PhD.', level: 'B1-B2', separable: true },
  { phrase: 'turn up', root: 'turn', meaningVi: 'xuất hiện bất ngờ; vặn to lên', synonymEn: 'appear / arrive', exampleEn: 'Over 200 students turned up for the workshop.', level: 'A1-A2', separable: false },
  { phrase: 'turn out', root: 'turn', meaningVi: 'hóa ra là, kết quả cuối cùng là', synonymEn: 'prove to be', exampleEn: 'The tricky problem turned out to have a neat solution.', level: 'B1-B2', separable: false },
  { phrase: 'wear out', root: 'other', meaningVi: 'làm mòn rách; làm kiệt sức (worn out)', synonymEn: 'exhaust / deteriorate', exampleEn: 'Long overtime shifts completely wore him out.', level: 'B1-B2', separable: true },
  { phrase: 'work out', root: 'other', meaningVi: 'tập thể dục; tính ra kết quả; diễn tiến suôn sẻ', synonymEn: 'exercise / calculate / succeed', exampleEn: 'Everything worked out better than expected.', level: 'A1-A2', separable: true },
  { phrase: 'account for', root: 'other', meaningVi: 'chiếm (bao nhiêu %); giải thích nguyên nhân', synonymEn: 'constitute / explain', exampleEn: 'Services account for over 60 percent of GDP.', level: 'C1-C2', separable: false },
  { phrase: 'point out', root: 'other', meaningVi: 'chỉ ra, nhấn mạnh chi tiết quan trọng', synonymEn: 'indicate / highlight', exampleEn: 'The reviewer pointed out a subtle edge case.', level: 'A1-A2', separable: true },
];

// ============================================================================
// 3. WORD FORMATION: AFFIXES + 32 HIGH-FREQUENCY EXAM WORD FAMILIES
// ============================================================================
export const WORD_FORMATION_AFFIXES: AffixRuleItem[] = [
  { affix: 'un- / in- / im- / il- / ir- / dis-', kind: 'prefix', meaningVi: 'Phủ định, trái nghĩa (im+p/m, il+l, ir+r)', examples: 'unfair, inaccurate, impossible, illegal, irregular, disagree' },
  { affix: 're- / over- / under- / mis-', kind: 'prefix', meaningVi: 'Làm lại / quá mức / dưới mức / sai lệch', examples: 'rewrite, overestimate, underestimate, misunderstand' },
  { affix: 'inter- / multi- / sub- / trans-', kind: 'prefix', meaningVi: 'Giữa / đa / dưới / xuyên qua', examples: 'international, multilingual, submarine, transform' },
  { affix: '-tion / -sion / -ation', kind: 'noun', meaningVi: 'Danh từ chỉ hành động, quá trình, trạng thái', examples: 'education, decision, innovation, organization' },
  { affix: '-ment / -ance / -ence', kind: 'noun', meaningVi: 'Danh từ chỉ kết quả, hành động, phẩm chất', examples: 'development, achievement, performance, confidence' },
  { affix: '-ity / -ness / -ship / -hood', kind: 'noun', meaningVi: 'Danh từ trừu tượng chỉ tính chất, mối quan hệ', examples: 'reliability, awareness, leadership, childhood' },
  { affix: '-er / -or / -ist / -ian / -ee', kind: 'noun', meaningVi: 'Danh từ chỉ người (-ee = người nhận hành động)', examples: 'developer, advisor, scientist, musician, employee' },
  { affix: '-ize / -ise / -ify / -ate / -en', kind: 'verb', meaningVi: 'Động từ mang nghĩa "làm cho trở nên..."', examples: 'optimize, simplify, activate, strengthen, widen' },
  { affix: '-ful / -less', kind: 'adj', meaningVi: 'Tính từ: đầy đủ (-ful) <-> thiếu/không có (-less)', examples: 'useful/useless, careful/careless, meaningful/meaningless' },
  { affix: '-able / -ible', kind: 'adj', meaningVi: 'Tính từ: có thể làm được / đáng được', examples: 'reliable, affordable, accessible, flexible' },
  { affix: '-ous / -ious / -ic / -ical', kind: 'adj', meaningVi: 'Tính từ mô tả đặc tính, lĩnh vực học thuật', examples: 'ambitious, dangerous, scientific, economical' },
  { affix: '-ive / -al / -ant / -ent', kind: 'adj', meaningVi: 'Tính từ chỉ xu hướng, bản chất', examples: 'effective, creative, environmental, significant, efficient' },
  { affix: '-ed / -ing (Participle Adj)', kind: 'adj', meaningVi: '-ed: cảm xúc của người; -ing: bản chất gây ra', examples: 'interested/interesting, tired/tiring, confused/confusing' },
  { affix: '-ly / -ward(s) / -wise', kind: 'adv', meaningVi: 'Trạng từ chỉ cách thức, phương hướng, góc độ', examples: 'significantly, smoothly, forward, clockwise' },
];

export const WORD_FAMILIES_REF: WordFamilyItem[] = [
  { verb: 'achieve', noun: 'achievement / achiever', adjective: 'achievable', adverb: '--', meaningVi: 'đạt được, thành tựu' },
  { verb: 'act / activate', noun: 'action / activity / actor', adjective: 'active / inactive', adverb: 'actively', meaningVi: 'hành động, hoạt động' },
  { verb: 'analyze', noun: 'analysis / analyst', adjective: 'analytical', adverb: 'analytically', meaningVi: 'phân tích' },
  { verb: 'apply', noun: 'application / applicant', adjective: 'applicable / applied', adverb: '--', meaningVi: 'ứng dụng, nộp đơn' },
  { verb: 'attract', noun: 'attraction', adjective: 'attractive / unattractive', adverb: 'attractively', meaningVi: 'thu hút, hấp dẫn' },
  { verb: 'benefit', noun: 'benefit / beneficiary', adjective: 'beneficial', adverb: 'beneficially', meaningVi: 'mang lại lợi ích' },
  { verb: 'communicate', noun: 'communication', adjective: 'communicative', adverb: 'communicatively', meaningVi: 'giao tiếp, truyền đạt' },
  { verb: 'compete', noun: 'competition / competitor', adjective: 'competitive', adverb: 'competitively', meaningVi: 'cạnh tranh' },
  { verb: 'consider', noun: 'consideration', adjective: 'considerable / considerate', adverb: 'considerably / considerately', meaningVi: 'cân nhắc; đáng kể vs chu đáo' },
  { verb: 'contribute', noun: 'contribution / contributor', adjective: 'contributory', adverb: '--', meaningVi: 'đóng góp' },
  { verb: 'create', noun: 'creation / creativity / creator', adjective: 'creative', adverb: 'creatively', meaningVi: 'sáng tạo' },
  { verb: 'decide', noun: 'decision', adjective: 'decisive / indecisive', adverb: 'decisively', meaningVi: 'quyết định, dứt khoát' },
  { verb: 'depend', noun: 'dependence / independence', adjective: 'dependent / independent', adverb: 'independently', meaningVi: 'phụ thuộc / độc lập' },
  { verb: 'develop', noun: 'development / developer', adjective: 'developed / developing', adverb: '--', meaningVi: 'phát triển' },
  { verb: 'differ / differentiate', noun: 'difference', adjective: 'different', adverb: 'differently', meaningVi: 'khác biệt, phân biệt' },
  { verb: 'economize', noun: 'economy / economics / economist', adjective: 'economic / economical', adverb: 'economically', meaningVi: 'kinh tế (economic) vs tiết kiệm (economical)' },
  { verb: 'educate', noun: 'education / educator', adjective: 'educational / educated', adverb: 'educationally', meaningVi: 'giáo dục' },
  { verb: 'employ', noun: 'employment / employer / employee', adjective: 'employable / unemployed', adverb: '--', meaningVi: 'tuyển dụng, việc làm' },
  { verb: 'encourage', noun: 'encouragement', adjective: 'encouraging / encouraged', adverb: 'encouragingly', meaningVi: 'khuyến khích, khích lệ' },
  { verb: 'environment (n)', noun: 'environment / environmentalist', adjective: 'environmental', adverb: 'environmentally', meaningVi: 'môi trường' },
  { verb: 'impress', noun: 'impression', adjective: 'impressive / impressed', adverb: 'impressively', meaningVi: 'gây ấn tượng' },
  { verb: 'improve', noun: 'improvement', adjective: 'improved', adverb: '--', meaningVi: 'cải thiện' },
  { verb: 'innovate', noun: 'innovation / innovator', adjective: 'innovative', adverb: 'innovatively', meaningVi: 'đổi mới sáng tạo' },
  { verb: 'invent', noun: 'invention / inventor', adjective: 'inventive', adverb: 'inventively', meaningVi: 'phát minh' },
  { verb: 'perform', noun: 'performance / performer', adjective: 'performing', adverb: '--', meaningVi: 'biểu diễn, hiệu suất' },
  { verb: 'pollute', noun: 'pollution / pollutant', adjective: 'polluted / polluting', adverb: '--', meaningVi: 'gây ô nhiễm' },
  { verb: 'predict', noun: 'prediction / predictability', adjective: 'predictable / unpredictable', adverb: 'predictably', meaningVi: 'dự đoán' },
  { verb: 'produce', noun: 'product / production / productivity', adjective: 'productive', adverb: 'productively', meaningVi: 'sản xuất, năng suất' },
  { verb: 'rely', noun: 'reliance / reliability', adjective: 'reliable / unreliable', adverb: 'reliably', meaningVi: 'tin cậy, dựa vào' },
  { verb: 'signify', noun: 'significance', adjective: 'significant / insignificant', adverb: 'significantly', meaningVi: 'có ý nghĩa quan trọng, đáng kể' },
  { verb: 'succeed', noun: 'success', adjective: 'successful / unsuccessful', adverb: 'successfully', meaningVi: 'thành công' },
  { verb: 'vary', noun: 'variety / variation / variable', adjective: 'various / varied / variable', adverb: 'variously', meaningVi: 'đa dạng, thay đổi' },
];

// ============================================================================
// 4. COLLOCATIONS, DEPENDENT PREPOSITIONS & ACADEMIC LINKERS
// ============================================================================
export const COLLOCATIONS_REF: CollocationRefItem[] = [
  { verb: 'MAKE', phrase: 'make a decision / make up one’s mind', meaningVi: 'đưa ra quyết định', trapVi: 'Không dùng "do a decision".' },
  { verb: 'MAKE', phrase: 'make progress / make an effort / make an attempt', meaningVi: 'tiến bộ / nỗ lực / cố gắng' },
  { verb: 'MAKE', phrase: 'make a mistake / make a difference', meaningVi: 'mắc lỗi / tạo ra sự khác biệt' },
  { verb: 'MAKE', phrase: 'make a living / make money / make a profit', meaningVi: 'kiếm sống / kiếm tiền / tạo lợi nhuận' },
  { verb: 'MAKE', phrase: 'make an appointment / make a reservation', meaningVi: 'đặt lịch hẹn / đặt chỗ trước' },
  { verb: 'MAKE', phrase: 'make use of / make room for / make sense', meaningVi: 'tận dụng / chừa chỗ cho / có lý' },
  { verb: 'DO', phrase: 'do research / do an experiment / do homework', meaningVi: 'làm nghiên cứu / thí nghiệm / bài tập', trapVi: 'Không dùng "make research" hay "make homework".' },
  { verb: 'DO', phrase: 'do damage / do harm / do good', meaningVi: 'gây thiệt hại / gây hại / có lợi' },
  { verb: 'DO', phrase: 'do business / do a favor / do one’s best', meaningVi: 'kinh doanh / giúp một việc / cố hết sức' },
  { verb: 'DO', phrase: 'do the housework / do the dishes / do the laundry', meaningVi: 'làm việc nhà / rửa bát / giặt giũ' },
  { verb: 'DO', phrase: 'do exercise / do a course / do well in', meaningVi: 'tập thể dục / theo học khóa / làm tốt môn gì' },
  { verb: 'TAKE', phrase: 'take measures / take action / take steps', meaningVi: 'thực hiện biện pháp / hành động ngay' },
  { verb: 'TAKE', phrase: 'take advantage of / take into account', meaningVi: 'tận dụng lợi thế / xem xét tính đến' },
  { verb: 'TAKE', phrase: 'take responsibility for / take part in / take place', meaningVi: 'chịu trách nhiệm / tham gia / diễn ra' },
  { verb: 'TAKE', phrase: 'take notes / take an exam / take a break / take a risk', meaningVi: 'ghi chú / đi thi / nghỉ giải lao / chấp nhận rủi ro' },
  { verb: 'HAVE', phrase: 'have an impact on / have an effect on', meaningVi: 'có tác động / ảnh hưởng lên' },
  { verb: 'HAVE', phrase: 'have difficulty (in) V-ing / have access to', meaningVi: 'gặp khó khăn khi làm gì / có quyền tiếp cận' },
  { verb: 'HAVE', phrase: 'have a conversation / have a tendency to V', meaningVi: 'trò chuyện / có xu hướng làm gì' },
  { verb: 'PAY', phrase: 'pay attention to / pay a visit to / pay tribute to', meaningVi: 'chú ý đến / ghé thăm / bày tỏ lòng kính trọng' },
  { verb: 'PAY', phrase: 'pay a fine / pay the price / pay off', meaningVi: 'nộp phạt / trả giá / đền đáp xứng đáng' },
  { verb: 'KEEP', phrase: 'keep in touch / keep track of / keep an eye on', meaningVi: 'giữ liên lạc / theo dõi sát / để mắt tới' },
  { verb: 'KEEP', phrase: 'keep a promise / keep pace with / keep calm', meaningVi: 'giữ lời hứa / theo kịp nhịp độ / giữ bình tĩnh' },
  { verb: 'CATCH', phrase: 'catch sight of / catch someone’s attention', meaningVi: 'bắt gặp thoáng qua / thu hút sự chú ý' },
  { verb: 'CATCH', phrase: 'catch a cold / catch fire / catch up with', meaningVi: 'bị cảm lạnh / bén lửa / đuổi kịp ai' },
  { verb: 'BREAK', phrase: 'break a record / break the law / break a habit', meaningVi: 'phá kỷ lục / vi phạm pháp luật / bỏ thói quen xấu' },
  { verb: 'SET', phrase: 'set a goal / set a good example / set fire to', meaningVi: 'đặt mục tiêu / làm gương tốt / phóng hỏa' },
];

export const DEPENDENT_PREP_REF: DependentPrepRefItem[] = [
  { expression: 'interested / involved / absorbed / rich', prep: 'in', meaningVi: 'quan tâm / tham gia / say mê / giàu có về', exampleEn: 'She is deeply interested in computational linguistics.' },
  { expression: 'keen / dependent / reliant / based', prep: 'on', meaningVi: 'ham thích / phụ thuộc / dựa trên', exampleEn: 'Our model is based on real-time telemetry data.' },
  { expression: 'fond / proud / aware / capable / short / tired', prep: 'of', meaningVi: 'thích / tự hào / nhận thức / có khả năng / thiếu / chán', exampleEn: 'Make sure you are aware of all exam time limits.' },
  { expression: 'responsible / famous / suitable / eligible / grateful', prep: 'for', meaningVi: 'chịu trách nhiệm / nổi tiếng / phù hợp / đủ điều kiện / biết ơn', exampleEn: 'He is responsible for verifying every deployment.' },
  { expression: 'accustomed / used / addicted / committed / opposed', prep: 'to (+ V-ing)', meaningVi: 'quen với / nghiện / cam kết / phản đối', exampleEn: 'She is committed to improving public education.' },
  { expression: 'similar / relevant / superior / inferior / vulnerable', prep: 'to', meaningVi: 'tương tự / liên quan / vượt trội / kém hơn / dễ tổn thương', exampleEn: 'Coastal cities are vulnerable to rising sea levels.' },
  { expression: 'satisfied / pleased / familiar / crowded / fed up', prep: 'with', meaningVi: 'hài lòng / quen thuộc / đông đúc / chán ngấy', exampleEn: 'Are you familiar with the new API schema?' },
  { expression: 'good / bad / skilled / surprised / amazed', prep: 'at', meaningVi: 'giỏi / kém / thành thạo / ngạc nhiên về', exampleEn: 'He is remarkably good at mental arithmetic.' },
  { expression: 'different / absent / safe / free / suffer / prevent', prep: 'from', meaningVi: 'khác với / vắng mặt / an toàn / thoát khỏi / chịu đựng / ngăn cản', exampleEn: 'Strict testing prevents bugs from reaching users.' },
  { expression: 'apologize to sb / apply / account / wait / search', prep: 'for', meaningVi: 'xin lỗi vì / ứng tuyển / giải thích / chờ / tìm kiếm', exampleEn: 'We apologize for the unexpected delay.' },
  { expression: 'insist / rely / concentrate / focus / congratulate sb', prep: 'on', meaningVi: 'khăng khăng / dựa vào / tập trung / chúc mừng về', exampleEn: 'They congratulated her on winning the gold medal.' },
  { expression: 'consist / approve / accuse sb / remind sb / get rid', prep: 'of', meaningVi: 'bao gồm / tán thành / buộc tội / nhắc nhở / loại bỏ', exampleEn: 'The exam consists of four timed sections.' },
  { expression: 'cope / deal / comply / agree / provide sb', prep: 'with', meaningVi: 'đối phó / xử lý / tuân thủ / đồng ý / cung cấp', exampleEn: 'All contractors must comply with safety rules.' },
  { expression: 'result in (dẫn đến) vs result from (bắt nguồn từ)', prep: 'in / from', meaningVi: 'phân biệt hướng nhân - quả cực hay thi', exampleEn: 'Carelessness resulted in an error; the error resulted from haste.' },
  { expression: 'succeed in (+ V-ing) vs manage to (+ V0)', prep: 'in / to', meaningVi: 'thành công làm gì (khác giới từ đi kèm)', exampleEn: 'We succeeded in reducing latency by 40 percent.' },
  { expression: 'object / contribute / lead / refer / belong / adapt', prep: 'to', meaningVi: 'phản đối / đóng góp / dẫn đến / đề cập / thuộc về / thích nghi', exampleEn: 'Strong habits lead to consistent academic growth.' },
];

export const ACADEMIC_LINKERS_REF: AcademicLinkerItem[] = [
  { group: 'Bổ sung ý (Addition)', connectors: 'Moreover, Furthermore, In addition, Additionally, Besides', punctuationRule: 'Đầu câu sau dấu chấm hoặc dấu chấm phẩy: ...; moreover, S + V.', meaningVi: 'Hơn nữa, ngoài ra, thêm vào đó', exampleEn: 'Solar power is clean; furthermore, its installation cost has fallen sharply.' },
  { group: 'Tương phản mạnh (Contrast)', connectors: 'However, Nevertheless, Nonetheless, On the other hand, In contrast', punctuationRule: 'Không nối trực tiếp 2 mệnh đề chỉ bằng dấu phẩy! Dùng (; however,) hoặc (. However,).', meaningVi: 'Tuy nhiên, mặt khác, trái lại', exampleEn: 'The method is fast; however, it requires large memory.' },
  { group: 'Nhượng bộ (Concession)', connectors: 'Although / Even though (+ S+V) | Despite / In spite of (+ N/V-ing)', punctuationRule: 'TUYỆT ĐỐI không dùng "Although ... but ..." trong cùng một câu.', meaningVi: 'Mặc dù ... nhưng ...', exampleEn: 'Despite facing tight deadlines, the team delivered cleanly.' },
  { group: 'Nguyên nhân (Cause)', connectors: 'Because / Since / As (+ S+V) | Because of / Due to / Owing to (+ N/V-ing)', punctuationRule: 'Due to / Owing to ưu tiên trong văn phong IELTS/học thuật.', meaningVi: 'Bởi vì, do bởi', exampleEn: 'The flight was delayed due to severe weather conditions.' },
  { group: 'Kết quả (Result)', connectors: 'Therefore, Consequently, As a result, Thus, Hence', punctuationRule: 'Thường đặt sau dấu chấm (.) hoặc chấm phẩy (;) kèm dấu phẩy (,).', meaningVi: 'Do đó, kết quả là, vì thế', exampleEn: 'Demand surged rapidly; consequently, prices rose by 15 percent.' },
  { group: 'Ví dụ & Minh họa (Example)', connectors: 'For instance, For example, Namely, Specifically, Such as', punctuationRule: 'For example/instance theo sau là mệnh đề hoặc cụm; Such as theo sau trực tiếp bởi danh từ.', meaningVi: 'Ví dụ như, cụ thể là', exampleEn: 'Renewable sources, such as wind and solar, are expanding fast.' },
  { group: 'Kết luận (Conclusion)', connectors: 'In conclusion, To summarize, Overall, All things considered', punctuationRule: 'Đặt đầu đoạn kết luận IELTS Writing Task 2 / Task 1 Overview.', meaningVi: 'Tóm lại, nhìn chung, xét toàn diện', exampleEn: 'Overall, the data indicates a steady upward trend across all regions.' },
];
