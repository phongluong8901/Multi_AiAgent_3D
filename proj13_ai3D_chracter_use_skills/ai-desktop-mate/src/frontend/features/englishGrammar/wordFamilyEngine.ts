/**
 * O(1) English Word Family Engine (Verb / Noun / Adjective / Adverb).
 * Covers 160+ high-frequency IELTS, TOEIC, Tech, Business & Daily families,
 * plus morphological fallback for unseen API words.
 * Strictly zero emojis.
 */

import type { WordFamilyForms } from '../../../core/types';
import { WORD_FAMILIES_REF } from './referenceTables';

export type PosGroup = 'noun' | 'verb' | 'adj' | 'adv' | 'other';

export function normalizePosGroup(rawPos?: string): PosGroup {
  const low = (rawPos || '').trim().toLowerCase();
  if (!low) return 'other';
  if (low.startsWith('adv') || low.includes('adverb')) return 'adv';
  if (low.startsWith('n') || low === 'noun') return 'noun';
  if (low.startsWith('v') || low.includes('verb')) return 'verb';
  if (low.startsWith('adj') || low.includes('adjective')) return 'adj';
  return 'other';
}

export function formatPosLabelVi(rawPos?: string): string {
  if (rawPos === 'article' || rawPos === 'art') return 'Mạo từ';
  const g = normalizePosGroup(rawPos);
  if (g === 'noun') return 'Danh từ (n)';
  if (g === 'verb') return 'Động từ (v)';
  if (g === 'adj') return 'Tính từ (adj)';
  if (g === 'adv') return 'Trạng từ (adv)';
  return rawPos || 'Từ vựng';
}

interface RawFamilySpec {
  v?: string[];
  n?: string[];
  adj?: string[];
  adv?: string[];
  vi: string;
}

const CURATED_FAMILIES: RawFamilySpec[] = [
  // Original 48 deck words + rich families
  { n: ['resilience', 'resiliency'], adj: ['resilient'], adv: ['resiliently'], vi: 'kiên cường, phục hồi nhanh' },
  { n: ['ubiquity'], adj: ['ubiquitous'], adv: ['ubiquitously'], vi: 'phổ biến khắp mọi nơi' },
  { v: ['exacerbate'], n: ['exacerbation'], adj: ['exacerbated', 'exacerbating'], vi: 'làm trầm trọng thêm' },
  { v: ['alleviate'], n: ['alleviation'], adj: ['alleviated', 'alleviative'], vi: 'làm dịu bớt, giảm nhẹ' },
  { v: ['sustain'], n: ['sustainability', 'sustenance'], adj: ['sustainable', 'unsustainable'], adv: ['sustainably'], vi: 'bền vững, duy trì lâu dài' },
  { n: ['precedent'], adj: ['unprecedented', 'preceding'], adv: ['unprecedentedly'], vi: 'chưa từng có tiền lệ' },
  { v: ['deteriorate'], n: ['deterioration'], adj: ['deteriorating', 'deteriorated'], vi: 'suy thoái, xuống cấp' },
  { n: ['detriment'], adj: ['detrimental'], adv: ['detrimentally'], vi: 'có hại, gây bất lợi' },
  { v: ['substantiate'], n: ['substance'], adj: ['substantial', 'insubstantial'], adv: ['substantially'], vi: 'đáng kể, thực chất' },
  { n: ['disparity', 'parity'], adj: ['disparate'], adv: ['disparately'], vi: 'sự chênh lệch, bất bình đẳng' },
  { v: ['cohere'], n: ['coherence', 'cohesion'], adj: ['coherent', 'incoherent', 'cohesive'], adv: ['coherently'], vi: 'mạch lạc, gắn kết logic' },
  { v: ['incentivize'], n: ['incentive'], adj: ['incentivized'], vi: 'khuyến khích, động lực thúc đẩy' },
  { v: ['mitigate'], n: ['mitigation'], adj: ['mitigating', 'mitigated'], vi: 'giảm thiểu rủi ro/tác hại' },
  { v: ['scale'], n: ['scale', 'scalability'], adj: ['scalable', 'unscalable'], vi: 'mở rộng quy mô' },
  { v: ['bottleneck'], n: ['bottleneck'], vi: 'điểm nghẽn cổ chai' },
  { n: ['redundancy'], adj: ['redundant'], adv: ['redundantly'], vi: 'dư thừa, dự phòng an toàn' },
  { v: ['determine'], n: ['determinism', 'determination'], adj: ['deterministic', 'determined'], adv: ['deterministically', 'determinedly'], vi: 'tất định, xác định, quyết tâm' },
  { n: ['latency'], adj: ['latent'], adv: ['latently'], vi: 'độ trễ; tiềm ẩn' },
  { v: ['deprecate'], n: ['deprecation'], adj: ['deprecated', 'deprecating'], vi: 'ngừng khuyến nghị dùng (lỗi thời)' },
  { n: ['robustness'], adj: ['robust'], adv: ['robustly'], vi: 'mạnh mẽ, chịu tải và chịu lỗi tốt' },
  { n: ['heuristic', 'heuristics'], adj: ['heuristic'], adv: ['heuristically'], vi: 'giải thuật kinh nghiệm / thực nghiệm' },
  { v: ['refactor'], n: ['refactoring'], adj: ['refactored'], vi: 'tái cấu trúc mã nguồn' },
  { n: ['anomaly'], adj: ['anomalous'], adv: ['anomalously'], vi: 'điểm bất thường, ngoại lệ' },
  { v: ['iterate'], n: ['iteration'], adj: ['iterative'], adv: ['iteratively'], vi: 'lặp lại và cải tiến từng vòng' },
  { n: ['pragmatism', 'pragmatist'], adj: ['pragmatic'], adv: ['pragmatically'], vi: 'thực dụng, sát thực tế' },
  { n: ['stakeholder', 'stake'], vi: 'bên liên quan / cổ phần' },
  { v: ['streamline'], n: ['streamlining'], adj: ['streamlined'], vi: 'tinh gọn, tối ưu hóa quy trình' },
  { n: ['feasibility'], adj: ['feasible', 'infeasible'], adv: ['feasibly'], vi: 'tính khả thi' },
  { v: ['negotiate'], n: ['negotiation', 'negotiator'], adj: ['negotiable', 'non-negotiable'], vi: 'đàm phán, thương lượng' },
  { v: ['allocate'], n: ['allocation'], adj: ['allocated'], vi: 'phân bổ nguồn lực' },
  { n: ['consensus'], adj: ['consensual'], adv: ['consensually'], vi: 'sự đồng thuận chung' },
  { n: ['lucrativeness'], adj: ['lucrative'], adv: ['lucratively'], vi: 'sinh lời cao, béo bở' },
  { v: ['benchmark'], n: ['benchmark', 'benchmarking'], vi: 'chuẩn đối chiếu, đo hiệu năng' },
  { v: ['leverage'], n: ['leverage'], adj: ['leveraged'], vi: 'tận dụng đòn bẩy' },
  { v: ['delegate'], n: ['delegation', 'delegate'], adj: ['delegated'], vi: 'ủy quyền, phân công việc' },
  { n: ['accountability', 'account'], adj: ['accountable', 'unaccountable'], adv: ['accountably'], vi: 'trách nhiệm giải trình' },
  { v: ['collaborate'], n: ['collaboration', 'collaborator'], adj: ['collaborative'], adv: ['collaboratively'], vi: 'hợp tác, cộng tác' },
  { n: ['consistency', 'inconsistency'], adj: ['consistent', 'inconsistent'], adv: ['consistently'], vi: 'nhất quán, kiên định' },
  { v: ['articulate'], n: ['articulation'], adj: ['articulate', 'inarticulate'], adv: ['articulately'], vi: 'diễn đạt lưu loát, rõ ràng' },
  { v: ['empathize'], n: ['empathy'], adj: ['empathetic', 'empathic'], adv: ['empathetically'], vi: 'sự thấu cảm, đồng cảm' },
  { v: ['procrastinate'], n: ['procrastination', 'procrastinator'], vi: 'trì hoãn, lần lữa' },
  { n: ['spontaneity'], adj: ['spontaneous'], adv: ['spontaneously'], vi: 'tự phát, ngẫu hứng tự nhiên' },
  { n: ['versatility'], adj: ['versatile'], adv: ['versatilely'], vi: 'đa năng, linh hoạt nhiều vai trò' },
  { n: ['meticulousness'], adj: ['meticulous'], adv: ['meticulously'], vi: 'tỉ mỉ, cẩn trọng từng chi tiết' },
  { n: ['ambiguity'], adj: ['ambiguous', 'unambiguous'], adv: ['ambiguously', 'unambiguously'], vi: 'mơ hồ, đa nghĩa' },
  { v: ['appreciate'], n: ['appreciation'], adj: ['appreciative', 'appreciable'], adv: ['appreciatively', 'appreciably'], vi: 'trân trọng, đánh giá cao; tăng giá' },
  { v: ['overwhelm'], adj: ['overwhelmed', 'overwhelming'], adv: ['overwhelmingly'], vi: 'quá tải, choáng ngợp' },
  { n: ['genuineness'], adj: ['genuine'], adv: ['genuinely'], vi: 'chân thật, chính hãng' },

  // Expanded IELTS / Academic / Tech / Business / Daily families
  { v: ['adapt'], n: ['adaptation', 'adaptability'], adj: ['adaptable', 'adaptive'], adv: ['adaptively'], vi: 'thích nghi, điều chỉnh' },
  { v: ['advocate'], n: ['advocate', 'advocacy'], vi: 'ủng hộ công khai, người vận động' },
  { v: ['accelerate'], n: ['acceleration', 'accelerator'], adj: ['accelerated'], vi: 'tăng tốc, đẩy nhanh' },
  { v: ['accumulate'], n: ['accumulation'], adj: ['cumulative', 'accumulated'], adv: ['cumulatively'], vi: 'tích lũy dần theo thời gian' },
  { v: ['acknowledge'], n: ['acknowledgement'], adj: ['acknowledged'], vi: 'thừa nhận, ghi nhận công lao' },
  { v: ['acquire'], n: ['acquisition'], adj: ['acquired'], vi: 'thu nhận, tiếp thu; mua lại (công ty)' },
  { v: ['adhere'], n: ['adherence', 'adherent'], adj: ['adherent'], vi: 'tuân thủ chặt chẽ' },
  { v: ['amplify'], n: ['amplification', 'amplifier'], adj: ['amplified'], vi: 'khuếch đại, làm tăng mạnh' },
  { v: ['anticipate'], n: ['anticipation'], adj: ['anticipated', 'anticipatory'], vi: 'dự đoán trước, mong đợi' },
  { v: ['assess'], n: ['assessment', 'assessor'], adj: ['assessable'], vi: 'đánh giá, thẩm định' },
  { v: ['assume'], n: ['assumption'], adj: ['assumed'], vi: 'giả định, đảm nhận' },
  { v: ['automate'], n: ['automation'], adj: ['automated', 'automatic'], adv: ['automatically'], vi: 'tự động hóa' },
  { v: ['boost'], n: ['boost', 'booster'], vi: 'thúc đẩy, tăng cường mạnh' },
  { v: ['calibrate'], n: ['calibration'], adj: ['calibrated'], vi: 'hiệu chỉnh, cân chỉnh chính xác' },
  { v: ['catalyze'], n: ['catalyst', 'catalysis'], adj: ['catalytic'], vi: 'xúc tác, kích hoạt sự thay đổi' },
  { v: ['clarify'], n: ['clarification', 'clarity'], adj: ['clear'], adv: ['clearly'], vi: 'làm rõ, sáng tỏ' },
  { v: ['coincide'], n: ['coincidence'], adj: ['coincidental'], adv: ['coincidentally'], vi: 'trùng hợp, xảy ra đồng thời' },
  { v: ['compile'], n: ['compilation', 'compiler'], adj: ['compiled'], vi: 'biên dịch (code), tổng hợp dữ liệu' },
  { v: ['complement'], n: ['complement'], adj: ['complementary'], vi: 'bổ trợ, hoàn thiện cho nhau' },
  { v: ['comply'], n: ['compliance'], adj: ['compliant', 'non-compliant'], vi: 'tuân thủ quy định/tiêu chuẩn' },
  { v: ['comprehend'], n: ['comprehension'], adj: ['comprehensive', 'comprehensible'], adv: ['comprehensively'], vi: 'hiểu thấu đáo; toàn diện' },
  { v: ['conceive'], n: ['concept', 'conception'], adj: ['conceptual', 'conceivable'], adv: ['conceptually'], vi: 'hình thành khái niệm, tưởng tượng' },
  { v: ['conclude'], n: ['conclusion'], adj: ['conclusive', 'inconclusive'], adv: ['conclusively'], vi: 'kết luận, có tính thuyết phục' },
  { v: ['consolidate'], n: ['consolidation'], adj: ['consolidated'], vi: 'củng cố, hợp nhất' },
  { v: ['constrain'], n: ['constraint'], adj: ['constrained'], vi: 'ràng buộc, giới hạn' },
  { v: ['consume'], n: ['consumption', 'consumer'], adj: ['consumable'], vi: 'tiêu thụ, người tiêu dùng' },
  { v: ['contradict'], n: ['contradiction'], adj: ['contradictory'], adv: ['contradictorily'], vi: 'mâu thuẫn, phủ nhận lẫn nhau' },
  { v: ['converge'], n: ['convergence'], adj: ['convergent'], vi: 'hội tụ về một điểm/xu hướng' },
  { v: ['coordinate'], n: ['coordination', 'coordinator'], adj: ['coordinated'], vi: 'điều phối, phối hợp nhịp nhàng' },
  { v: ['correlate'], n: ['correlation'], adj: ['correlated'], vi: 'tương quan lẫn nhau' },
  { v: ['cultivate'], n: ['cultivation'], adj: ['cultivated'], vi: 'nuôi dưỡng, trau dồi (kỹ năng/mối quan hệ)' },
  { v: ['curb'], n: ['curb'], vi: 'kiềm chế, hạn chế (lạm phát/khí thải)' },
  { v: ['debug'], n: ['debugger', 'debugging'], vi: 'gỡ lỗi phần mềm' },
  { v: ['deduce'], n: ['deduction'], adj: ['deductive'], adv: ['deductively'], vi: 'suy luận logic từ dữ kiện' },
  { v: ['demonstrate'], n: ['demonstration'], adj: ['demonstrable', 'demonstrative'], adv: ['demonstrably'], vi: 'chứng minh, minh họa trực quan' },
  { v: ['deploy'], n: ['deployment'], adj: ['deployable', 'deployed'], vi: 'triển khai hệ thống/ứng dụng' },
  { v: ['derive'], n: ['derivation', 'derivative'], adj: ['derived', 'derivative'], vi: 'bắt nguồn từ, suy ra công thức' },
  { v: ['diminish'], n: ['diminishment'], adj: ['diminishing', 'diminished'], vi: 'suy giảm, thu nhỏ dần' },
  { v: ['discern'], n: ['discernment'], adj: ['discerning', 'discernible'], adv: ['discernibly'], vi: 'nhận ra tinh tế, phân biệt rõ' },
  { v: ['disrupt'], n: ['disruption', 'disruptor'], adj: ['disruptive'], adv: ['disruptively'], vi: 'phá vỡ mô hình cũ, làm gián đoạn' },
  { v: ['diversify'], n: ['diversity', 'diversification'], adj: ['diverse'], adv: ['diversely'], vi: 'đa dạng hóa' },
  { v: ['dominate'], n: ['dominance', 'domination'], adj: ['dominant'], adv: ['dominantly'], vi: 'chiếm ưu thế, thống trị' },
  { v: ['elaborate'], n: ['elaboration'], adj: ['elaborate'], adv: ['elaborately'], vi: 'trình bày chi tiết, công phu' },
  { v: ['eliminate'], n: ['elimination'], adj: ['eliminated'], vi: 'loại bỏ triệt để' },
  { v: ['emerge'], n: ['emergence'], adj: ['emerging', 'emergent'], vi: 'nổi lên, xuất hiện mới' },
  { v: ['emphasize'], n: ['emphasis'], adj: ['emphatic'], adv: ['emphatically'], vi: 'nhấn mạnh, đề cao' },
  { v: ['empower'], n: ['empowerment'], adj: ['empowered', 'empowering'], vi: 'trao quyền, tăng năng lực tự chủ' },
  { v: ['encrypt'], n: ['encryption'], adj: ['encrypted'], vi: 'mã hóa bảo mật dữ liệu' },
  { v: ['enhance'], n: ['enhancement'], adj: ['enhanced'], vi: 'nâng cao, cải thiện chất lượng' },
  { v: ['ensure'], n: ['assurance'], adj: ['assured'], adv: ['assuredly'], vi: 'đảm bảo chắc chắn' },
  { v: ['eradicate'], n: ['eradication'], adj: ['eradicable'], vi: 'xóa sổ hoàn toàn (dịch bệnh/đói nghèo)' },
  { v: ['escalate'], n: ['escalation'], adj: ['escalating'], vi: 'leo thang, tăng vọt mức độ' },
  { v: ['evaluate'], n: ['evaluation', 'evaluator'], adj: ['evaluative'], vi: 'đánh giá giá trị, chấm định lượng' },
  { v: ['evolve'], n: ['evolution'], adj: ['evolutionary', 'evolved'], vi: 'tiến hóa, phát triển dần' },
  { v: ['exceed'], n: ['excess'], adj: ['excessive'], adv: ['excessively'], vi: 'vượt quá ngưỡng cho phép' },
  { v: ['execute'], n: ['execution', 'executive'], adj: ['executive'], vi: 'thực thi kế hoạch/lệnh; giám đốc điều hành' },
  { v: ['expand'], n: ['expansion'], adj: ['expansive', 'expandable'], adv: ['expansively'], vi: 'mở rộng phạm vi/thị trường' },
  { v: ['expedite'], n: ['expedition'], adj: ['expeditious', 'expedient'], adv: ['expeditiously'], vi: 'đẩy nhanh tiến độ xử lý' },
  { v: ['exploit'], n: ['exploitation', 'exploit'], adj: ['exploitative'], vi: 'khai thác triệt để; lợi dụng lỗ hổng' },
  { v: ['facilitate'], n: ['facilitation', 'facilitator', 'facility'], adj: ['facilitative'], vi: 'tạo điều kiện thuận lợi, hỗ trợ quy trình' },
  { v: ['fluctuate'], n: ['fluctuation'], adj: ['fluctuating'], vi: 'biến động lên xuống thất thường' },
  { v: ['forecast'], n: ['forecast', 'forecasting'], vi: 'dự báo xu hướng tương lai' },
  { v: ['foster'], n: ['fostering'], vi: 'nuôi dưỡng, thúc đẩy phát triển' },
  { v: ['fundamental'], n: ['fundamentals'], adj: ['fundamental'], adv: ['fundamentally'], vi: 'nền tảng, cốt lõi cơ bản' },
  { v: ['generate'], n: ['generation', 'generator'], adj: ['generative'], vi: 'tạo sinh, phát sinh ra' },
  { v: ['hamper'], adj: ['hampered'], vi: 'cản trở, kìm hãm tiến độ' },
  { v: ['harness'], n: ['harness'], vi: 'khai thác, làm chủ (năng lượng/công nghệ)' },
  { v: ['hypothesize'], n: ['hypothesis'], adj: ['hypothetical'], adv: ['hypothetically'], vi: 'đặt giả thuyết khoa học' },
  { v: ['identify'], n: ['identification', 'identity'], adj: ['identifiable', 'identical'], adv: ['identically'], vi: 'nhận diện, xác định danh tính' },
  { v: ['illustrate'], n: ['illustration'], adj: ['illustrative'], vi: 'minh họa trực quan' },
  { v: ['implement'], n: ['implementation'], adj: ['implemented'], vi: 'triển khai thực hiện vào thực tế' },
  { v: ['imply'], n: ['implication'], adj: ['implicit', 'implied'], adv: ['implicitly'], vi: 'ngụ ý, hàm ý; hệ quả kéo theo' },
  { v: ['incorporate'], n: ['incorporation'], adj: ['incorporated'], vi: 'tích hợp, kết hợp vào tổng thể' },
  { v: ['indicate'], n: ['indication', 'indicator'], adj: ['indicative'], vi: 'chỉ ra, dấu hiệu cho thấy' },
  { v: ['inevitable'], n: ['inevitability'], adj: ['inevitable'], adv: ['inevitably'], vi: 'tất yếu, không thể tránh khỏi' },
  { v: ['infer'], n: ['inference'], adj: ['inferential'], vi: 'suy luận, rút ra kết luận (AI inference)' },
  { v: ['integrate'], n: ['integration'], adj: ['integrated', 'integral'], adv: ['integrally'], vi: 'tích hợp, hòa nhập' },
  { v: ['intensify'], n: ['intensity', 'intensification'], adj: ['intense', 'intensive'], adv: ['intensely', 'intensively'], vi: 'tăng cường độ, trở nên gay gắt' },
  { v: ['interpret'], n: ['interpretation', 'interpreter'], adj: ['interpretive', 'interpretable'], vi: 'diễn giải, phiên dịch' },
  { v: ['intervene'], n: ['intervention'], adj: ['interventionist'], vi: 'can thiệp kịp thời' },
  { v: ['investigate'], n: ['investigation', 'investigator'], adj: ['investigative'], vi: 'điều tra, khảo sát chuyên sâu' },
  { v: ['justify'], n: ['justification'], adj: ['justifiable', 'justified'], adv: ['justifiably'], vi: 'biện minh, chứng minh tính hợp lý' },
  { v: ['launch'], n: ['launch'], vi: 'ra mắt sản phẩm, khởi chạy' },
  { v: ['maintain'], n: ['maintenance'], adj: ['maintainable'], vi: 'duy trì, bảo trì hệ thống' },
  { v: ['manipulate'], n: ['manipulation'], adj: ['manipulative'], vi: 'thao túng; xử lý dữ liệu tinh vi' },
  { v: ['maximize'], n: ['maximum', 'maximization'], adj: ['maximal', 'maximum'], adv: ['maximally'], vi: 'tối đa hóa' },
  { v: ['measure'], n: ['measurement', 'measure'], adj: ['measurable', 'immeasurable'], adv: ['measurably'], vi: 'đo lường, biện pháp' },
  { v: ['migrate'], n: ['migration', 'migrant'], adj: ['migratory'], vi: 'di cư; chuyển đổi hạ tầng dữ liệu' },
  { v: ['minimize'], n: ['minimum', 'minimization'], adj: ['minimal', 'minimum'], adv: ['minimally'], vi: 'tối thiểu hóa, giảm xuống mức thấp nhất' },
  { v: ['modify'], n: ['modification'], adj: ['modified', 'modifiable'], vi: 'chỉnh sửa, điều chỉnh nhẹ' },
  { v: ['monitor'], n: ['monitor', 'monitoring'], vi: 'giám sát liên tục' },
  { v: ['motivate'], n: ['motivation'], adj: ['motivated', 'motivating'], adv: ['motivationally'], vi: 'tạo động lực thúc đẩy' },
  { v: ['navigate'], n: ['navigation', 'navigator'], adj: ['navigable'], vi: 'điều hướng, xoay xở qua thử thách' },
  { v: ['neglect'], n: ['neglect', 'negligence'], adj: ['negligent', 'negligible'], adv: ['negligibly'], vi: 'sao nhãng; không đáng kể (negligible)' },
  { v: ['observe'], n: ['observation', 'observer'], adj: ['observant', 'observable'], adv: ['observably'], vi: 'quan sát, tuân thủ' },
  { v: ['obtain'], n: ['obtainment'], adj: ['obtainable'], vi: 'đạt được, thu được' },
  { v: ['optimize'], n: ['optimization', 'optimizer'], adj: ['optimal', 'optimum'], adv: ['optimally'], vi: 'tối ưu hóa' },
  { v: ['orchestrate'], n: ['orchestration', 'orchestrator'], vi: 'điều phối đồng bộ nhiều thành phần' },
  { v: ['outperform'], vi: 'vượt trội hơn về hiệu suất' },
  { v: ['paradox'], n: ['paradox'], adj: ['paradoxical'], adv: ['paradoxically'], vi: 'nghịch lý' },
  { v: ['perceive'], n: ['perception'], adj: ['perceptive', 'perceptible'], adv: ['perceptibly'], vi: 'nhận thức, cảm nhận' },
  { v: ['persist'], n: ['persistence'], adj: ['persistent'], adv: ['persistently'], vi: 'kiên trì, kéo dài dai dẳng' },
  { v: ['persuade'], n: ['persuasion'], adj: ['persuasive'], adv: ['persuasively'], vi: 'thuyết phục' },
  { v: ['pioneer'], n: ['pioneer'], adj: ['pioneering'], vi: 'tiên phong mở đường' },
  { v: ['plausible'], n: ['plausibility'], adj: ['plausible', 'implausible'], adv: ['plausibly'], vi: 'hợp lý, đáng tin cậy' },
  { v: ['precise'], n: ['precision'], adj: ['precise', 'imprecise'], adv: ['precisely'], vi: 'chính xác tuyệt đối' },
  { v: ['prevail'], n: ['prevalence'], adj: ['prevalent', 'prevailing'], vi: 'phổ biến rộng rãi, thắng thế' },
  { v: ['prioritize'], n: ['priority', 'prioritization'], adj: ['prior'], vi: 'xếp thứ tự ưu tiên' },
  { v: ['profound'], n: ['profundity'], adj: ['profound'], adv: ['profoundly'], vi: 'sâu sắc, ảnh hưởng lớn' },
  { v: ['proliferate'], n: ['proliferation'], adj: ['prolific'], adv: ['prolifically'], vi: 'gia tăng và lan rộng nhanh chóng' },
  { v: ['prominent'], n: ['prominence'], adj: ['prominent'], adv: ['prominently'], vi: 'nổi bật, lỗi lạc' },
  { v: ['prosper'], n: ['prosperity'], adj: ['prosperous'], adv: ['prosperously'], vi: 'thịnh vượng, phát đạt' },
  { v: ['quantify'], n: ['quantity', 'quantification'], adj: ['quantitative', 'quantifiable'], adv: ['quantitatively'], vi: 'định lượng thành con số' },
  { v: ['rationalize'], n: ['rationale', 'rationality'], adj: ['rational', 'irrational'], adv: ['rationally'], vi: 'hợp lý hóa, lý trí' },
  { v: ['reconcile'], n: ['reconciliation'], adj: ['reconcilable'], vi: 'hòa giải, dung hòa hai quan điểm' },
  { v: ['refine'], n: ['refinement'], adj: ['refined'], vi: 'tinh chỉnh, trau chuốt' },
  { v: ['reinforce'], n: ['reinforcement'], adj: ['reinforced'], vi: 'củng cố, tăng cường (RL = học tăng cường)' },
  { v: ['relevant'], n: ['relevance', 'irrelevance'], adj: ['relevant', 'irrelevant'], adv: ['relevantly'], vi: 'liên quan mật thiết, xác đáng' },
  { v: ['replicate'], n: ['replication', 'replica'], adj: ['replicable'], vi: 'tái lập, nhân bản kết quả' },
  { v: ['resolve'], n: ['resolution', 'resolve'], adj: ['resolute', 'resolved'], adv: ['resolutely'], vi: 'giải quyết triệt để; kiên quyết' },
  { v: ['restrict'], n: ['restriction'], adj: ['restrictive', 'restricted'], adv: ['restrictively'], vi: 'giới hạn, hạn chế' },
  { v: ['retain'], n: ['retention'], adj: ['retentive'], vi: 'giữ chân (khách hàng/nhân tài), lưu giữ trí nhớ' },
  { v: ['retrieve'], n: ['retrieval'], adj: ['retrievable'], vi: 'truy xuất thông tin (RAG retrieval)' },
  { v: ['revenue'], n: ['revenue'], vi: 'doanh thu' },
  { v: ['revolutionize'], n: ['revolution', 'revolutionary'], adj: ['revolutionary'], vi: 'cách mạng hóa' },
  { v: ['rigorous'], n: ['rigor'], adj: ['rigorous'], adv: ['rigorously'], vi: 'nghiêm ngặt, chặt chẽ khoa học' },
  { v: ['scrutinize'], n: ['scrutiny'], adj: ['scrutinized'], vi: 'soi xét kỹ lưỡng từng chi tiết' },
  { v: ['simulate'], n: ['simulation', 'simulator'], adj: ['simulated'], vi: 'mô phỏng' },
  { v: ['simultaneous'], n: ['simultaneity'], adj: ['simultaneous'], adv: ['simultaneously'], vi: 'đồng thời, cùng lúc' },
  { v: ['sophisticated'], n: ['sophistication'], adj: ['sophisticated'], vi: 'tinh vi, phức tạp hiện đại' },
  { v: ['speculate'], n: ['speculation', 'speculator'], adj: ['speculative'], adv: ['speculatively'], vi: 'suy đoán, đầu cơ' },
  { v: ['stabilize'], n: ['stability', 'stabilization'], adj: ['stable', 'unstable'], adv: ['stably'], vi: 'ổn định hóa' },
  { v: ['stimulate'], n: ['stimulation', 'stimulus'], adj: ['stimulating', 'stimulated'], vi: 'kích thích tăng trưởng/tư duy' },
  { v: ['strategize'], n: ['strategy', 'strategist'], adj: ['strategic'], adv: ['strategically'], vi: 'hoạch định chiến lược' },
  { v: ['subsidize'], n: ['subsidy'], adj: ['subsidized'], vi: 'trợ cấp tài chính' },
  { v: ['sufficient'], n: ['sufficiency'], adj: ['sufficient', 'insufficient'], adv: ['sufficiently'], vi: 'đầy đủ đáp ứng yêu cầu' },
  { v: ['surpass'], adj: ['unsurpassed'], vi: 'vượt qua kỷ lục/kỳ vọng' },
  { v: ['synchronize'], n: ['synchronization'], adj: ['synchronous', 'asynchronous'], adv: ['synchronously'], vi: 'đồng bộ hóa theo thời gian' },
  { v: ['synthesize'], n: ['synthesis', 'synthesizer'], adj: ['synthetic'], adv: ['synthetically'], vi: 'tổng hợp từ nhiều nguồn' },
  { v: ['tangible'], n: ['tangibility'], adj: ['tangible', 'intangible'], adv: ['tangibly'], vi: 'hữu hình, đo đếm rõ ràng' },
  { v: ['thrive'], adj: ['thriving'], vi: 'phát triển rực rỡ, thịnh vượng' },
  { v: ['tolerate'], n: ['tolerance'], adj: ['tolerant', 'tolerable'], adv: ['tolerantly'], vi: 'khoan dung; chịu đựng sai số (fault-tolerant)' },
  { v: ['transform'], n: ['transformation', 'transformer'], adj: ['transformative'], vi: 'biến đổi toàn diện' },
  { v: ['transparent'], n: ['transparency'], adj: ['transparent'], adv: ['transparently'], vi: 'minh bạch, trong suốt' },
  { v: ['trigger'], n: ['trigger'], vi: 'kích hoạt chuỗi sự kiện' },
  { v: ['undermine'], vi: 'làm suy yếu ngầm, hủy hoại niềm tin' },
  { v: ['utilize'], n: ['utilization', 'utility'], adj: ['utilitarian'], vi: 'tận dụng hiệu quả' },
  { v: ['validate'], n: ['validation', 'validity'], adj: ['valid', 'invalid'], adv: ['validly'], vi: 'xác thực, kiểm định tính đúng đắn' },
  { v: ['viable'], n: ['viability'], adj: ['viable', 'unviable'], adv: ['viably'], vi: 'khả thi, có thể tồn tại phát triển' },
  { v: ['volatile'], n: ['volatility'], adj: ['volatile'], vi: 'biến động mạnh (thị trường/bộ nhớ)' },
  { v: ['vulnerable'], n: ['vulnerability'], adj: ['vulnerable', 'invulnerable'], adv: ['vulnerably'], vi: 'dễ bị tổn thương, có lỗ hổng' },
  { v: ['widespread'], adj: ['widespread'], vi: 'lan rộng, phổ biến diện rộng' },
];

// Build O(1) reverse lookup index combining CURATED_FAMILIES + WORD_FAMILIES_REF
const FAMILY_INDEX = new Map<string, WordFamilyForms>();

function splitClean(str: string): string[] {
  return str
    .split('/')
    .map((s) => s.replace(/\(.*?\)/g, '').trim())
    .filter((s) => s && s !== '--');
}

function registerFamily(rec: WordFamilyForms): void {
  const allMembers = [
    ...(rec.verb || []),
    ...(rec.noun || []),
    ...(rec.adj || []),
    ...(rec.adv || []),
  ];
  for (const m of allMembers) {
    const key = m.trim().toLowerCase();
    if (!key) continue;
    if (!FAMILY_INDEX.has(key)) {
      FAMILY_INDEX.set(key, rec);
    }
  }
}

for (const item of CURATED_FAMILIES) {
  registerFamily({
    verb: item.v,
    noun: item.n,
    adj: item.adj,
    adv: item.adv,
    meaningVi: item.vi,
    derived: false,
  });
}

for (const wf of WORD_FAMILIES_REF) {
  registerFamily({
    verb: splitClean(wf.verb),
    noun: splitClean(wf.noun),
    adj: splitClean(wf.adjective),
    adv: splitClean(wf.adverb),
    meaningVi: wf.meaningVi,
    derived: false,
  });
}

function deriveMorphologicalFamily(word: string, rawPos?: string): WordFamilyForms | null {
  const w = word.trim().toLowerCase();
  if (!w || w.length < 4 || !/^[a-z]+$/.test(w)) return null;
  const g = normalizePosGroup(rawPos);
  const verb: string[] = [];
  const noun: string[] = [];
  const adj: string[] = [];
  const adv: string[] = [];

  if (g === 'verb') verb.push(w);
  else if (g === 'noun') noun.push(w);
  else if (g === 'adj') adj.push(w);
  else if (g === 'adv') adv.push(w);

  // Safe, clean suffix derivation patterns for unseen API words
  if (w.endsWith('ize') || w.endsWith('ise')) {
    const stem = w.slice(0, -3);
    if (!verb.includes(w)) verb.push(w);
    noun.push(`${stem}ization`);
    adj.push(`${w}d`);
  } else if (w.endsWith('ify')) {
    const stem = w.slice(0, -3);
    if (!verb.includes(w)) verb.push(w);
    noun.push(`${stem}ification`);
    adj.push(`${stem}ified`);
  } else if (w.endsWith('ate') && g === 'verb') {
    const stem = w.slice(0, -1);
    noun.push(`${stem}ion`);
    adj.push(`${stem}ive`);
  } else if (w.endsWith('tion') || w.endsWith('sion')) {
    if (!noun.includes(w)) noun.push(w);
    if (w.endsWith('ation')) {
      verb.push(`${w.slice(0, -5)}ate`);
      adj.push(`${w.slice(0, -5)}ative`);
    }
  } else if (w.endsWith('ment') && w.length >= 6) {
    if (!noun.includes(w)) noun.push(w);
    verb.push(w.slice(0, -4));
  } else if (w.endsWith('ness') && w.length >= 6) {
    const base = w.slice(0, -4);
    const adjForm = base.endsWith('i') ? `${base.slice(0, -1)}y` : base;
    if (!noun.includes(w)) noun.push(w);
    adj.push(adjForm);
    adv.push(adjForm.endsWith('y') ? `${adjForm.slice(0, -1)}ily` : `${adjForm}ly`);
  } else if (w.endsWith('ity') && w.length >= 6) {
    if (!noun.includes(w)) noun.push(w);
    if (w.endsWith('ability')) {
      adj.push(`${w.slice(0, -7)}able`);
      adv.push(`${w.slice(0, -7)}ably`);
    } else if (w.endsWith('ibility')) {
      adj.push(`${w.slice(0, -7)}ible`);
      adv.push(`${w.slice(0, -7)}ibly`);
    }
  } else if (w.endsWith('ous') || w.endsWith('ive') || w.endsWith('ful') || w.endsWith('al')) {
    if (!adj.includes(w)) adj.push(w);
    adv.push(`${w}ly`);
    if (w.endsWith('ous') || w.endsWith('ive') || w.endsWith('ful')) {
      noun.push(`${w}ness`);
    } else if (w.endsWith('al')) {
      noun.push(`${w}ity`);
    }
  } else if (w.endsWith('able') || w.endsWith('ible')) {
    if (!adj.includes(w)) adj.push(w);
    adv.push(`${w.slice(0, -1)}y`);
    noun.push(`${w.slice(0, -2)}ility`);
  } else if (w.endsWith('ly') && w.length >= 6 && g === 'adv') {
    const base = w.slice(0, -2);
    const adjForm = base.endsWith('i') ? `${base.slice(0, -1)}y` : base;
    adj.push(adjForm);
  }

  const totalGroups = [verb, noun, adj, adv].filter((arr) => arr.length > 0).length;
  if (totalGroups < 2) return null;
  return {
    verb: verb.length ? verb : undefined,
    noun: noun.length ? noun : undefined,
    adj: adj.length ? adj : undefined,
    adv: adv.length ? adv : undefined,
    derived: true,
  };
}

export function resolveWordFamily(
  word: string,
  rawPos?: string,
  explicit?: WordFamilyForms
): WordFamilyForms | null {
  if (explicit && (explicit.verb?.length || explicit.noun?.length || explicit.adj?.length || explicit.adv?.length)) {
    return explicit;
  }
  const clean = word.trim().toLowerCase();
  if (!clean) return null;

  const exact = FAMILY_INDEX.get(clean);
  if (exact) return exact;

  // Try stripping simple inflectional endings (-s, -es, -ed, -ing) to match root family
  const candidates: string[] = [];
  if (clean.endsWith('ing') && clean.length > 5) {
    candidates.push(clean.slice(0, -3), `${clean.slice(0, -3)}e`);
  }
  if (clean.endsWith('ed') && clean.length > 4) {
    candidates.push(clean.slice(0, -2), clean.slice(0, -1));
  }
  if (clean.endsWith('ies') && clean.length > 4) {
    candidates.push(`${clean.slice(0, -3)}y`);
  }
  if (clean.endsWith('es') && clean.length > 4) {
    candidates.push(clean.slice(0, -2));
  }
  if (clean.endsWith('s') && clean.length > 4) {
    candidates.push(clean.slice(0, -1));
  }
  for (const c of candidates) {
    const hit = FAMILY_INDEX.get(c);
    if (hit) return hit;
  }

  return deriveMorphologicalFamily(clean, rawPos);
}

export function getWordFamilyStats(): { curatedFamilies: number; indexedWords: number } {
  return {
    curatedFamilies: CURATED_FAMILIES.length + WORD_FAMILIES_REF.length,
    indexedWords: FAMILY_INDEX.size,
  };
}
