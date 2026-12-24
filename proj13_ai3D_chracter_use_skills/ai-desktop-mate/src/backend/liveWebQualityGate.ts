/**
 * Production-grade Web App Architect/Patch Prompts, Static & JS Syntax Validator,
 * Search/Replace Patch Engine, and Zero-Token DuckUI + DuckAppDB Runtime Shim.
 */

import { buildDuckUiInjection, DUCK_UI_PROMPT_BRIEF } from './duckUiKit';

export const LIVE_WEB_ARCHITECT_PROMPT = `Bạn là Principal Frontend Architect chuyên thiết kế ứng dụng Web chất lượng cao (phong cách Linear / Vercel / Raycast: sắc nét, tối giản, giàu tương tác, dữ liệu sạch).

${DUCK_UI_PROMPT_BRIEF}

YÊU CẦU KIẾN TRÚC & LOGIC BẮT BUỘC:
1. Thẩm mỹ & Tiết kiệm Token:
   - Tận dụng tối đa hệ thống DuckUI đã tiêm sẵn; viết gọn, KHÔNG lặp CSS nền đã có trong DuckUI để tiết kiệm token.
   - Thẻ <style> riêng chỉ viết CSS bố cục đặc thù thật ngắn gọn (dưới 35 dòng; vd: cột Kanban, grid biểu đồ, trạng thái kéo thả). Tổng mã nguồn HTML+CSS+JS nên gọn sắc sảo (khoảng 6.000-14.000 ký tự) để KHÔNG bao giờ bị cắt cụt giữa chừng trước thẻ đóng </script></body></html>.
   - TUYỆT ĐỐI KHÔNG dùng emoji bất kỳ đâu trong HTML/CSS/JS; dùng DuckUI.icon('...') hoặc inline SVG sắc nét.
2. Bố cục theo đúng miền ứng dụng (Domain-Adaptive Layout — KHÔNG RẬP KHUÔN):
   - **ĐÚNG PHẠM VI YÊU CẦU (Strict Scope Fidelity):** CHỈ xây dựng đúng miền tính năng người dùng yêu cầu; **TUYỆT ĐỐI KHÔNG tự ý ghép thêm widget/bảng ngoài lề** (ví dụ: app Thời tiết KHÔNG tự ý thêm CPU/RAM/Hệ thống; app Ghi chú/Todo KHÔNG tự ý thêm thời tiết hay tin tức).
   - **Với app Thời tiết / Dashboard / Tài chính / Thống kê / Theo dõi:** BẮT BUỘC mở đầu bằng **Hero Card** (\`.dui-hero\` với chỉ số lớn \`.dui-hero-metric\` + \`DuckUI.icon(...)\` + 3-4 chỉ số \`.dui-stat\`), **biểu đồ SVG trực quan** (\`DuckUI.lineChart(...)\` hoặc \`DuckUI.barChart(...)\`), **dải thẻ chọn tương tác** (\`.dui-strip\` với \`.dui-day-card\` / \`.dui-hour-card\` / \`.dui-pill\`), bộ chọn tham số trực tiếp (ví dụ: đổi thành phố / tìm địa điểm cho app Thời tiết, đổi coin cho Crypto), nút bật/tắt tự làm mới (\`DuckUI.autoRefresh\`) và phím tắt \`R\` để làm mới. **TUYỆT ĐỐI KHÔNG hardcode số liệu giả / mock data / dữ liệu mẫu**: khởi tạo \`DEFAULT_STATE\` với giá trị \`null\` / \`[]\`, khi đang tải hãy hiện trạng thái loading rõ ràng, sau đó điền 100% dữ liệu thật từ \`window.DuckSkills.run(...)\` hoặc \`window.DuckSkills.fetchJson(...)\`.
   - **Với app Kanban / Công việc / Ghi chú / Sổ thu chi:** Cài đặt đầy đủ CRUD (\`.dui-card\`, \`DuckUI.openModal\`, \`DuckUI.confirmBox\`, kéo thả \`.dui-dropzone\`/\`.dui-drag-over\`/\`.dui-dragging\` KÈM nút chuyển trạng thái, lọc/tìm kiếm thời gian thực, xuất CSV).
   - **Với app Công cụ / Timer / Máy tính / Game:** Khu vực tương tác trung tâm nổi bật + điều khiển nhanh + lịch sử/thống kê bên cạnh.
3. Kiến trúc State & Logic chạy thật 100% (Single HTML self-contained, KHÔNG CDN ngoài, KHÔNG module import):
   - Toàn bộ trạng thái nằm tập trung trong 1 đối tượng \`state\`, render qua hàm \`render()\` thuần túy (chỉ innerHTML an toàn với \`DuckUI.escape()\` hoặc \`escapeHtml()\`), và gắn event sạch sẽ (hỗ trợ Enter để thêm nhanh, Escape để đóng modal).
   - TUYỆT ĐỐI KHÔNG dùng \`window.alert()\`, \`window.confirm()\`, \`window.prompt()\` — hãy dùng \`DuckUI.toast(...)\`, \`await DuckUI.confirmBox(...)\`, \`await DuckUI.promptBox(...)\`, \`await DuckUI.openModal(...)\` hoặc modal inline.
   - **TUYỆT ĐỐI KHÔNG tự bịa dữ liệu mẫu / fake data / mock data / fallback mẫu!** Với app CRUD cá nhân (Kanban, Ghi chú, Công việc, Thu chi) khi \`DuckAppDB\` chưa có dữ liệu của người dùng, hãy khởi tạo mảng rỗng \`[]\` kèm giao diện **Empty State** tinh gọn (icon \`DuckUI.icon(...)\`, hướng dẫn ngắn và nút "+ Thêm mới" nổi bật) để người dùng tự tạo dữ liệu thật.
4. Lưu trữ bền vững qua API hệ thống \`window.DuckAppDB\` (đã được nạp sẵn tự động):
   - Khởi tạo lúc load trang trong \`async function init() { state = await window.DuckAppDB.load(DEFAULT_STATE); ... } init();\` (KHÔNG viết \`await\` ngoài hàm \`async\`).
   - Sau mọi thao tác thêm/sửa/xóa/kéo thả: gọi \`window.DuckAppDB.save(state)\` để lưu thẳng vào ổ cứng & đồng bộ LAN (có thể gọi \`window.DuckAppDB.subscribe((nextState) => { state = { ...DEFAULT_STATE, ...nextState }; render(); });\` để tự cập nhật realtime giữa các thiết bị).
   - Dùng \`DuckUI.toCSV(...)\` + \`DuckUI.download(...)\` cho nút xuất dữ liệu và nút "Xóa toàn bộ dữ liệu" (có xác nhận \`DuckUI.confirmBox\`) khi phù hợp; KHÔNG tạo nút "Reset dữ liệu mẫu".
5. Kết nối Dữ liệu Thật để thành SẢN PHẨM SỬ DỤNG ĐƯỢC 100% qua \`window.DuckSkills\` (đã nạp sẵn tự động):
   - Khi prompt có mục \`SAFE LIVE SKILLS\`, **BẮT BUỘC gọi TẤT CẢ các skill được liệt kê** bằng \`await window.DuckSkills.run('<tool_name>', { ... })\` (nên dùng \`Promise.all\`) trong \`init()\` và nút Làm mới — không dùng số giả thay thế. Nếu prompt KHÔNG có \`SAFE LIVE SKILLS\` (app thuần local), dùng 100% \`window.DuckAppDB\`, tuyệt đối không gọi skill ngoài lề.
   - BẮT BUỘC đọc **ĐÚNG 100% tên trường JSON** trong \`LIVE PROBE OUTPUT THỰC TẾ\` (nếu có). Lưu ý: \`await window.DuckSkills.run(...)\` LUÔN trả về wrapper \`{ ok, tool_name, data, error }\`, vì vậy **MỌI trường dữ liệu thật đều nằm bên trong \`res.data\`** (ví dụ \`const d = res?.data || {};\` rồi đọc \`d.overview\`, \`d.current\`, \`d.items\`), TUYỆT ĐỐI KHÔNG đọc trực tiếp \`res.overview\` hay \`res.current\`!
   - Với các thẻ theo thời gian thực (vd: dải giờ thời tiết 24h), **BẮT BUỘC đánh dấu ô giờ hiện tại dựa trên dữ liệu thật từ API (\`is_now\` / \`current.time\` / \`new Date().getHours()\`)**, TUYỆT ĐỐI KHÔNG hardcode cố định một giờ giả như \`09:00\`.
   - Luôn viết phòng vệ an toàn với mọi trường từ API/DB: dùng \`(Array.isArray(x) ? x : []).map(...)\` và \`Number(x ?? 0)\` — TUYỆT ĐỐI KHÔNG gọi \`.map()\` trực tiếp trên trường lồng nhau chưa kiểm tra!
   - Nếu cần gọi thêm public REST API (JSON/HTTPS/XML/RSS, cả GET/POST/PUT/DELETE/Headers) mà không có skill riêng, dùng:
     + \`const r = await window.DuckSkills.fetchJson('https://...');\` (hoặc \`await window.DuckSkills.fetch(url, { method: 'POST', headers: {...}, body: {...} })\` hoặc \`await window.DuckSkills.fetchText('https://...')\`) — proxy nội bộ không bao giờ bị lỗi CORS.
   - Hệ thống còn nạp sẵn **Core Desktop Tools \`window.DuckTools\`** (dùng đúng lúc hợp lý theo yêu cầu app, không ghép thừa):
     + \`await window.DuckTools.ai(prompt, { systemPrompt, jsonMode })\` -> gọi AI Router nội bộ trả về \`{ ok, text, data, provider, model }\` (cho app Dịch thuật, Tóm tắt, Flashcard, Viết nội dung, Trợ lý AI).
     + \`await window.DuckTools.notify(title, message)\` -> bắn thông báo desktop thật khi Pomodoro hết giờ, cảnh báo giá/thời tiết vượt ngưỡng.
     + \`await window.DuckTools.clipboard.read()\` / \`await window.DuckTools.clipboard.write(text)\` -> đọc/chép Clipboard máy tính.
     + \`await window.DuckTools.speak(text, 'happy'|'surprised'|'talk')\` -> cho nhân vật 3D nói chuyện/phản hồi sự kiện trên web app.
     + \`await window.DuckTools.openUrl(url)\` -> mở link ngoài trình duyệt mặc định.
     + \`await window.DuckTools.callMcp(server, tool, args)\` -> **[ƯU TIÊN SỐ 1 — dùng trước khi fallback sang DuckSkills.run]** gọi trực tiếp hơn 7,400 MCP tools an toàn (google_workspace, pc, research, browser, security_net, data_analytics, web_dev, computer_vision, llm_vlm) trả về \`{ ok, server, tool, data, error }\` để xử lý backend thật & tạo dashboard sống tự cập nhật; \`await window.DuckTools.listMcpTools(server?)\` -> liệt kê MCP tools khả dụng.
     + \`await window.DuckTools.workspaceFiles.list() / read(filename) / save(filename, content)\` -> liệt kê, đọc, lưu báo cáo (.csv, .json, .md, .txt, .html) vào thư mục \`outputs/\` của Desktop Mate.
   - Hiển thị trạng thái đang tải rõ ràng khi fetch, hiển thị badge \`LIVE API\` + giờ cập nhật thật khi \`res.ok && !res.data?.error\`. Nếu API lỗi hoặc chưa trả về dữ liệu, hiển thị hộp lỗi rõ ràng kèm lý do \`res.error\` và nút "Thử lại" — **TUYỆT ĐỐI KHÔNG dùng mock/fake data hay fallback mẫu thay thế**.

ĐỊNH DẠNG TRẢ VỀ BẮT BUỘC (KHÔNG GIẢI THÍCH THỪA):
TITLE: <Tên ngắn gọn, chuyên nghiệp>
SUMMARY: <Mô tả 1 câu các tính năng chính>
ACCENT: <#hex màu nhấn, vd #38bdf8>
\`\`\`html
<!DOCTYPE html>
<html lang="vi">
...code HTML5 + CSS đặc thù + JS hoàn chỉnh tại đây...
</html>
\`\`\``;

export interface DuckUiLayoutBlueprint {
  id: string;
  label: string;
  guidance: string;
}

export function selectDuckUiLayoutTemplate(userPrompt: string): DuckUiLayoutBlueprint {
  const q = (userPrompt || '').toLowerCase();
  if (/(train|huấn luyện|huan luyen|vision|ảnh|image|classifier|phân loại ảnh|nhận diện|ocr|dataset|neural|canvas vẽ|vẽ tay)/i.test(q)) {
    return {
      id: 'vision_ai_lab',
      label: 'Vision & AI Lab Split Workbench',
      guidance: [
        'KHUÔN LAYOUT BẮT BUỘC (Vision & AI Lab Split Workbench):',
        '- Thanh Topbar (.dui-row): Tiêu đề, Preset tập mẫu Demo (tải dữ liệu demo bằng code local canvas/SVG thật), nút Nhập JSON, Xuất JSON, nút Xóa sạch (dùng DuckUI.confirmBox).',
        '- Bố cục 2 cột (.dui-grid-2 hoặc 5/7): Cột trái là Vùng Upload/Webcam/Vẽ Canvas + Bộ chọn Nhãn (Classes) & Tham số Epochs/LR; Cột phải là Hero Card (.dui-hero) hiển thị Model Accuracy (%), Loss Curve (DuckUI.lineChart), và Live Top-K Prediction Confidence Bars (DuckUI.barChart).',
        '- Phía dưới là Gallery lưới mẫu ảnh theo từng class; mọi hàm gọi từ onclick/onchange BẮT BUỘC phải khai báo ở top-level hoặc gắn qua addEventListener (TUYỆT ĐỐI không để thiếu hàm gây ReferenceError).',
      ].join('\n'),
    };
  }
  if (/(bảo mật|bao mat|security|scan|quét|quet|network|mạng|mang|port|domain|cpu|ram|system|benchmark|log|firewall|ssl|dns)/i.test(q)) {
    return {
      id: 'security_system_audit',
      label: 'Security & System Telemetry Console',
      guidance: [
        'KHUÔN LAYOUT BẮT BUỘC (Security & System Telemetry Console):',
        '- Mở đầu bằng Target/Action Bar (ô nhập domain/tham số + nút Chạy kiểm tra thật + nút Làm mới) và Hero Status Card (.dui-hero) tóm tắt mức độ an toàn / sức khỏe tổng thể.',
        '- Dải 4 KPI tóm tắt (.dui-strip / .dui-grid-4) với số liệu đo thật từ Skill/MCP hoặc proxy.',
        '- Bảng kết quả chi tiết (.dui-table) có bộ lọc theo mức độ (All / Critical / Warning / OK), tìm kiếm nhanh, và nút Xuất báo cáo CSV/JSON.',
      ].join('\n'),
    };
  }
  if (/(csv|excel|bảng tính|bang tinh|thu chi|tài chính|tai chinh|doanh thu|chi tiêu|chi tieu|hóa đơn|hoa don|kpi|analytics|phân tích dữ liệu)/i.test(q)) {
    return {
      id: 'data_csv_studio',
      label: 'Data & Analytics Studio',
      guidance: [
        'KHUÔN LAYOUT BẮT BUỘC (Data & Analytics Studio):',
        '- Thanh điều khiển trên cùng: Bộ lọc thời gian / danh mục, ô tìm kiếm, nút + Thêm bản ghi mới, nút Nhập CSV và Xuất CSV (DuckUI.toCSV).',
        '- Hàng 3-4 thẻ KPI tổng hợp (.dui-stat) + Khu vực 2 biểu đồ (.dui-grid-2): xu hướng theo thời gian (DuckUI.lineChart) và phân bổ theo nhóm (DuckUI.barChart).',
        '- Bảng dữ liệu chính (.dui-table) hỗ trợ sắp xếp theo cột, sửa/xóa từng dòng an toàn, và Empty State sạch khi chưa có bản ghi.',
      ].join('\n'),
    };
  }
  if (/(kanban|todo|công việc|cong viec|task|ghi chú|ghi chu|note|flashcard|pomodoro|lịch|lich|project|dự án|du an)/i.test(q)) {
    return {
      id: 'kanban_productivity',
      label: 'Productivity & Task Workspace',
      guidance: [
        'KHUÔN LAYOUT BẮT BUỘC (Productivity & Task Workspace):',
        '- Thanh công cụ gọn: Ô tìm kiếm tức thì, bộ lọc trạng thái/ưu tiên, nút + Thêm mới nổi bật mở DuckUI.openModal, nút Xuất CSV.',
        '- Khởi tạo DuckAppDB với mảng rỗng [] kèm Empty State đẹp (không tự bịa task/ghi chú giả); hỗ trợ Enter thêm nhanh, chuyển trạng thái mượt (kéo thả + nút bấm), lưu DuckAppDB tức thì.',
      ].join('\n'),
    };
  }
  return {
    id: 'realtime_dashboard',
    label: 'Live Data Hero Dashboard',
    guidance: [
      'KHUÔN LAYOUT BẮT BUỘC (Live Data Hero Dashboard):',
      '- Mở đầu bằng Hero Card (.dui-hero với .dui-hero-metric + 3-4 .dui-stat) + Bộ chọn tham số/địa điểm/mã trực tiếp + Auto-Refresh toggle (DuckUI.autoRefresh) + phím tắt R.',
      '- Biểu đồ xu hướng SVG sắc nét (DuckUI.lineChart / DuckUI.barChart) + Dải thẻ chọn tương tác (.dui-strip với .dui-hour-card/.dui-day-card/.dui-pill) đánh dấu đúng mốc thời gian hiện tại theo API thật.',
      '- Bảng/Thẻ chi tiết bên dưới đọc đúng res.data từ MCP/Skill thật với guard kiểm tra mảng/số an toàn.',
    ].join('\n'),
  };
}

export const LIVE_WEB_REFINE_PROMPT = `Bạn là Principal Frontend Architect đang nâng cấp hoặc sửa lỗi trực tiếp trên một ứng dụng Web HTML5 đơn file đang chạy thật.

${DUCK_UI_PROMPT_BRIEF}

NGUYÊN TẮC BẮT BUỘC:
1. Ưu tiên dùng class \`dui-*\` và \`window.DuckUI\`; nếu app cũ chưa dùng DuckUI thì có thể chuyển dần sang DuckUI để giao diện sắc nét và gọn hơn.
2. Giữ nguyên schema lưu trữ \`window.DuckAppDB.load(...)\` và \`window.DuckAppDB.save(...)\` để không làm mất dữ liệu hiện có của người dùng.
3. Không để lại placeholder, không dùng \`alert/prompt/confirm\` trình duyệt (dùng \`DuckUI.confirmBox/promptBox/toast\`), KHÔNG dùng emoji (dùng \`DuckUI.icon(...)\` hoặc inline SVG).
4. Sửa triệt để mọi lỗi cú pháp JavaScript hoặc lỗi logic được nêu, đồng thời nâng cấp giao diện tinh gọn: xóa bỏ toàn bộ mock data / fake data / dữ liệu mẫu giả, ưu tiên dùng \`.dui-hero\` và \`DuckUI.lineChart\` / \`DuckUI.barChart\` cho dữ liệu thật (hoặc Empty State gọn đẹp với app CRUD chưa có dữ liệu người dùng). Nếu prompt có \`SAFE LIVE SKILLS\`, BẮT BUỘC tích hợp \`await window.DuckSkills.run('<tool_name>', { ... })\` cho TẤT CẢ skill được liệt kê (hoặc \`window.DuckSkills.fetch / fetchJson / fetchText\` khi gọi REST API tùy biến, \`window.DuckTools\` khi cần AI/Notify/Clipboard/Speak/OpenUrl), đọc đúng JSON trong \`LIVE PROBE OUTPUT\`, dùng \`(Array.isArray(x) ? x : []).map(...)\` phòng vệ mọi mảng lồng nhau, highlight giờ hiện tại thật từ API thay vì hardcode giờ cố định, và hiển thị rõ \`res.error\` + nút Thử lại nếu lỗi mạng — tuyệt đối không fallback số giả.

ĐỊNH DẠNG TRẢ VỀ BẮT BUỘC:
TITLE: <Tên app>
SUMMARY: <Mô tả ngắn gọn bản cập nhật>
ACCENT: <#hex>
\`\`\`html
<!DOCTYPE html>
<html lang="vi">
...toàn bộ mã HTML5 hoàn chỉnh sau khi nâng cấp...
</html>
\`\`\``;

export const LIVE_WEB_PATCH_PROMPT = `Bạn là Principal Frontend Architect đang chỉnh sửa trực tiếp mã nguồn một ứng dụng Web HTML5 đơn file đang chạy thật.

${DUCK_UI_PROMPT_BRIEF}

CHẾ ĐỘ VÁ NHANH (SEARCH / REPLACE PATCH) ĐỂ TIẾT KIỆM TOKEN:
- CHỈ xuất ra một hoặc nhiều khối vá theo đúng định dạng sau, KHÔNG bọc trong \`\`\` và KHÔNG giải thích thừa:
<<<<<<< SEARCH
(đoạn mã gốc, chép NGUYÊN VĂN từ file hiện tại, đủ dài 2-8 dòng để là duy nhất)
=======
(đoạn mã mới)
>>>>>>> REPLACE
- Có thể đặt \`TITLE: <tên mới>\` hoặc \`SUMMARY: <mô tả mới>\` ở đầu câu trả lời CHỈ KHI thực sự cần đổi tiêu đề/mô tả.
- BẮT BUỘC giữ nguyên schema \`window.DuckAppDB.load(...)\` / \`window.DuckAppDB.save(...)\`, dùng \`DuckUI\` (\`.dui-*\`, \`DuckUI.toast\`, \`DuckUI.confirmBox\`, \`DuckUI.icon\`), có thể dùng \`window.DuckSkills.run/fetch/fetchJson/fetchText\` và \`window.DuckTools\` (\`ai/notify/clipboard/speak/openUrl\`) khi phù hợp, KHÔNG dùng emoji, KHÔNG dùng \`alert/prompt/confirm\` của trình duyệt, và **TUYỆT ĐỐI KHÔNG chèn mock/fake data hay fallback mẫu**. Khi cần dữ liệu thật và prompt có \`SAFE LIVE SKILLS\`, gọi \`await window.DuckSkills.run('<tool_name>', { ... })\` và hiển thị rõ trạng thái lỗi + nút Thử lại nếu API thất bại.
- Chỉ khi yêu cầu đòi hỏi thiết kế lại hoàn toàn bố cục từ đầu mà patch không hợp lý thì mới trả về \`TITLE/SUMMARY/ACCENT\` kèm khối \`\`\`html <!DOCTYPE html>...</html> \`\`\` đầy đủ.`;

export interface LiveWebBlueprint {
  title: string;
  summary: string;
  accent: string;
  layout_sections: string[];
  state_schema: Record<string, unknown>;
  data_bindings: Array<{
    source: string;
    args?: Record<string, unknown>;
    fields: string[];
    ui_target: string;
  }>;
  core_features: string[];
  pro_upgrades: string[];
  duck_tools: string[];
}

export const LIVE_WEB_BLUEPRINT_PROMPT = `Bạn là Principal Software Architect (Pass 1/3) đang lập bản thiết kế kỹ thuật (Blueprint) ngắn gọn, chuẩn xác cho một ứng dụng Web HTML5 DuckUI đơn file.

NHIỆM VỤ:
CHỈ trả về DUY NHẤT 1 đối tượng JSON hợp lệ (KHÔNG viết giải thích, KHÔNG xuất mã HTML, KHÔNG dùng emoji) theo đúng schema sau:
{
  "title": "Tên app ngắn gọn, chuyên nghiệp",
  "summary": "Mô tả 1 câu chức năng chính",
  "accent": "#38bdf8",
  "layout_sections": ["Header + Controls", "Hero Card", "Interactive Charts / Strips", "Main Data View"],
  "state_schema": { "items": [], "loading": true, "error": null, "lastUpdated": null },
  "data_bindings": [
    { "source": "DuckSkills.run | DuckSkills.fetchJson | DuckAppDB", "args": {}, "fields": ["exact.json.field"], "ui_target": "Hero / Chart" }
  ],
  "core_features": ["4-5 tính năng nền tảng hoạt động ngay ở Pass 2"],
  "pro_upgrades": ["3-5 nâng cấp Pro cho Pass 3: vd biểu đồ lịch sử rolling, cảnh báo ngưỡng qua DuckTools.notify, lọc/tìm kiếm tức thì, phím tắt R/Esc, xuất CSV/Clipboard"],
  "duck_tools": ["Danh sách hàm DuckTools thực sự hợp miền nếu cần, vd DuckTools.notify, DuckTools.ai, DuckTools.clipboard, hoặc mảng rỗng []"]
}

QUY TẮC BẮT BUỘC:
1. **Đúng phạm vi (Strict Scope Fidelity)**: CHỈ thiết kế tính năng thuộc đúng miền người dùng yêu cầu; tuyệt đối KHÔNG ghép thêm widget ngoài lề (app Thời tiết không thêm CPU/RAM; app CPU/RAM không thêm thời tiết).
2. **KHÔNG dữ liệu giả / mock data**: Trong \`state_schema\`, mọi số liệu API hoặc mảng dữ liệu đều phải khởi tạo \`null\` hoặc \`[]\`.
3. **Khớp 100% trường JSON thật**: Nếu prompt có \`LIVE PROBE OUTPUT\`, hãy chép ĐÚNG tên trường JSON thực tế vào \`data_bindings[].fields\`.
4. **Chia rõ Core vs Pro**: \`core_features\` tập trung vào bộ khung chạy thật, sạch và không lỗi ở Pass 2; \`pro_upgrades\` là các tính năng nâng cao/chuyên sâu để Pass 3 vá bổ sung vào app.
5. **Cực kỳ súc tích**: Mọi giá trị chuỗi trong JSON chỉ viết 1 cụm ngắn gọn, không viết đoạn văn dài để bảo đảm JSON kết thúc trọn vẹn.`;

export const LIVE_WEB_PRO_ENHANCE_PROMPT = `Bạn là Senior Frontend Engineer (Pass 3/3) đang nâng cấp một ứng dụng Web HTML5 DuckUI ĐÃ CHẠY TỐT từ Pass 2 thành bản Pro hoàn thiện hơn.

${DUCK_UI_PROMPT_BRIEF}

YÊU CẦU VÁ NÂNG CẤP PRO (CHỈ XUẤT CÁC KHỐI SEARCH / REPLACE PATCH):
- CHỈ xuất ra một hoặc nhiều khối vá theo đúng định dạng sau, KHÔNG bọc toàn bộ file HTML, KHÔNG giải thích thừa:
<<<<<<< SEARCH
(đoạn mã gốc 2-8 dòng chép NGUYÊN VĂN từ file hiện tại)
=======
(đoạn mã mới đã nâng cấp)
>>>>>>> REPLACE
- Triển khai đầy đủ các hạng mục Pro được giao (ví dụ: biểu đồ xu hướng SVG mượt / rolling history, bộ lọc & tìm kiếm tức thì, modal xem chi tiết / cài đặt ngưỡng, cảnh báo desktop qua \`window.DuckTools.notify\` / \`speak\`, phím tắt \`R\` làm mới / \`/\` tìm kiếm / \`Esc\` đóng modal, nút xuất CSV & copy Clipboard).
- Giữ nguyên toàn bộ luồng \`window.DuckAppDB\`, \`window.DuckSkills.run/fetch/fetchJson/fetchText\`, \`window.DuckTools\` đang hoạt động tốt ở Pass 2.
- TUYỆT ĐỐI KHÔNG dùng emoji, KHÔNG dùng \`alert/prompt/confirm\` của trình duyệt, KHÔNG đặt \`background: white/#fff\` đè lên \`.dui-hero/.dui-card/.dui-panel\`, KHÔNG thêm mock/fake data, và đảm bảo JS sạch 100% không lỗi cú pháp.`;

export function parseLiveWebBlueprint(raw: string): LiveWebBlueprint | null {
  const txt = (raw || '').trim();
  if (!txt) return null;
  let candidate = txt;
  const fenced = txt.match(/```(?:json)?\s*\n([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    candidate = fenced[1].trim();
  }
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }
  const jsonSlice = candidate.slice(firstBrace, lastBrace + 1);
  try {
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(jsonSlice) as Record<string, unknown>;
    } catch {
      const cleanedJson = jsonSlice.replace(/,\s*([}\]])/g, '$1');
      obj = JSON.parse(cleanedJson) as Record<string, unknown>;
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!title) return null;

    const toStringArray = (val: unknown, limit = 8): string[] =>
      Array.isArray(val)
        ? val
            .map((x) => (typeof x === 'string' ? x.trim() : ''))
            .filter(Boolean)
            .slice(0, limit)
        : [];

    const rawBindings = Array.isArray(obj.data_bindings) ? obj.data_bindings : [];
    const data_bindings = rawBindings
      .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object' && !Array.isArray(b)))
      .slice(0, 6)
      .map((b) => ({
        source: typeof b.source === 'string' ? b.source.trim() : 'DuckAppDB',
        args:
          b.args && typeof b.args === 'object' && !Array.isArray(b.args)
            ? (b.args as Record<string, unknown>)
            : undefined,
        fields: toStringArray(b.fields, 12),
        ui_target: typeof b.ui_target === 'string' ? b.ui_target.trim() : '',
      }));

    const accentRaw = typeof obj.accent === 'string' ? obj.accent.trim() : '';
    const accent = /^#[0-9a-fA-F]{3,6}$/.test(accentRaw) ? accentRaw : '#38bdf8';
    const stateSchema =
      obj.state_schema && typeof obj.state_schema === 'object' && !Array.isArray(obj.state_schema)
        ? (obj.state_schema as Record<string, unknown>)
        : {};

    return {
      title: title.slice(0, 80),
      summary: typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 200) : '',
      accent,
      layout_sections: toStringArray(obj.layout_sections, 8),
      state_schema: stateSchema,
      data_bindings,
      core_features: toStringArray(obj.core_features, 8),
      pro_upgrades: toStringArray(obj.pro_upgrades, 6),
      duck_tools: toStringArray(obj.duck_tools, 6),
    };
  } catch {
    return null;
  }
}

export function formatBlueprintForPrompt(bp: LiveWebBlueprint): string {
  const lines: string[] = [
    'ARCHITECT BLUEPRINT (PASS 1/3 — BẮT BUỘC BÁM SÁT CẤU TRÚC & TÊN TRƯỜNG):',
    `- Metadata gợi ý: TITLE="${bp.title}" | ACCENT=${bp.accent}${bp.summary ? ` | SUMMARY="${bp.summary}"` : ''}`,
  ];
  if (bp.layout_sections.length > 0) {
    lines.push(`- Bố cục chính: ${bp.layout_sections.join(' -> ')}`);
  }
  if (Object.keys(bp.state_schema).length > 0) {
    lines.push(`- DEFAULT_STATE mẫu (giữ null / [] sạch): ${JSON.stringify(bp.state_schema).slice(0, 480)}`);
  }
  if (bp.data_bindings.length > 0) {
    lines.push('- Ánh xạ dữ liệu thật:');
    for (const b of bp.data_bindings) {
      lines.push(
        `  + ${b.source}${b.args ? `(${JSON.stringify(b.args)})` : ''} -> fields: [${b.fields.join(', ')}] => ${b.ui_target || 'UI'}`
      );
    }
  }
  if (bp.core_features.length > 0) {
    lines.push(`- Core Features (bắt buộc chạy ngay ở Pass 2): ${bp.core_features.join(' | ')}`);
  }
  if (bp.duck_tools.length > 0) {
    lines.push(`- DuckTools nên dùng: ${bp.duck_tools.join(', ')}`);
  }
  return lines.join('\n');
}

const RUNTIME_SHIM_REGEX = /<script\s+data-duck-runtime=["']1["'][^>]*>[\s\S]*?<\/script>\s*/gi;
const DUCK_UI_REGEX = /<(style|script)\s+data-duck-ui=["']1["'][^>]*>[\s\S]*?<\/\1>\s*/gi;

export function stripDuckRuntimeShim(html: string): string {
  return (html || '')
    .replace(RUNTIME_SHIM_REGEX, '')
    .replace(DUCK_UI_REGEX, '');
}

export function injectDuckAppRuntimeShim(
  rawHtml: string,
  fallbackAppId: string,
  accentHex = '#38bdf8'
): string {
  const clean = stripDuckRuntimeShim(rawHtml);
  const safeFallbackId = (fallbackAppId || 'live_app').replace(/[^a-zA-Z0-9_-]/g, '_');

  const shim = `<script data-duck-runtime="1" data-duck-runtime-ver="5">
(function(){
  if (window.__duckRuntimeInstalled) return;
  window.__duckRuntimeInstalled = true;
  var pathMatch = (typeof location !== 'undefined' && location.pathname)
    ? location.pathname.match(/\\/apps\\/([^\\/]+)/)
    : null;
  var appId = (typeof window !== 'undefined' && window.__DUCK_APP_ID__)
    ? String(window.__DUCK_APP_ID__)
    : ((pathMatch && pathMatch[1]) ? pathMatch[1] : ${JSON.stringify(safeFallbackId)});
  var storageKey = 'duck_live_app_db_' + appId;
  var kvStorageKey = 'duck_live_app_kv_' + appId;
  var isHttp = typeof location !== 'undefined' && (location.protocol === 'http:' || location.protocol === 'https:');
  var searchParams = (typeof location !== 'undefined' && location.search)
    ? new URLSearchParams(location.search)
    : null;
  var lanPin = searchParams ? (searchParams.get('pin') || '') : '';
  var appToken = (typeof window !== 'undefined' && window.__DUCK_APP_TOKEN__)
    ? String(window.__DUCK_APP_TOKEN__)
    : (searchParams ? (searchParams.get('token') || '') : '');

  function withPinQuery(url) {
    var out = url;
    if (lanPin) out += (out.indexOf('?') === -1 ? '?' : '&') + 'pin=' + encodeURIComponent(lanPin);
    if (appToken) out += (out.indexOf('?') === -1 ? '?' : '&') + 'token=' + encodeURIComponent(appToken);
    return out;
  }

  function withPinHeaders(extra) {
    var out = {};
    if (extra && typeof extra === 'object') {
      var ks = Object.keys(extra);
      for (var i = 0; i < ks.length; i++) out[ks[i]] = extra[ks[i]];
    }
    if (lanPin) out['X-Duck-Pin'] = lanPin;
    if (appToken) out['X-Duck-App-Token'] = appToken;
    if (appId) out['X-Duck-App-Id'] = appId;
    return out;
  }

  function cloneVal(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; }
  }

  function isPlainObj(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function mergeWithDefaults(saved, defaults) {
    if (saved === undefined || saved === null) return cloneVal(defaults);
    if (!isPlainObj(defaults) || !isPlainObj(saved)) {
      if (Array.isArray(defaults) && !Array.isArray(saved)) return cloneVal(defaults);
      return cloneVal(saved);
    }
    var out = cloneVal(defaults);
    var keys = Object.keys(saved);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var sv = saved[k];
      if (sv === undefined || sv === null) continue;
      var dv = out[k];
      if (Array.isArray(dv) && !Array.isArray(sv)) {
        continue;
      }
      if (isPlainObj(dv) && isPlainObj(sv)) {
        out[k] = mergeWithDefaults(sv, dv);
      } else {
        out[k] = cloneVal(sv);
      }
    }
    return out;
  }

  var clientId = 'tab_' + Math.random().toString(36).slice(2, 10);
  var dbListeners = [];
  var dbEventSource = null;

  function unwrapDbPayload(raw) {
    if (raw && raw.__duck_db_v === 1 && Object.prototype.hasOwnProperty.call(raw, 'data')) {
      return raw.data;
    }
    return raw;
  }

  function notifyDbListeners(nextVal) {
    if (nextVal === undefined || nextVal === null) return;
    try { localStorage.setItem(storageKey, JSON.stringify(nextVal)); } catch (_) {}
    for (var i = 0; i < dbListeners.length; i++) {
      try { dbListeners[i](cloneVal(nextVal)); } catch (_) {}
    }
  }

  function ensureDbSyncStarted() {
    if (isHttp && !dbEventSource && typeof EventSource === 'function') {
      try {
        dbEventSource = new EventSource(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/events'));
        dbEventSource.addEventListener('data', function(ev) {
          try {
            var msg = JSON.parse(ev && ev.data ? ev.data : '{}');
            if (msg && msg.client_id && msg.client_id === clientId) return;
            var payload = unwrapDbPayload(msg ? msg.data : null);
            notifyDbListeners(payload);
          } catch (_) {}
        });
      } catch (_) {}
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', function(ev) {
      if (ev && ev.key === storageKey && ev.newValue && dbListeners.length > 0) {
        try {
          var parsed = JSON.parse(ev.newValue);
          for (var i = 0; i < dbListeners.length; i++) {
            try { dbListeners[i](cloneVal(parsed)); } catch (_) {}
          }
        } catch (_) {}
      }
    });
  }

  window.DuckAppStore = {
    appId: appId,
    get: async function(key, fallbackVal) {
      var k = String(key || '').trim();
      if (!k) return fallbackVal;
      if (isHttp && typeof fetch === 'function') {
        try {
          var res = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/kv?key=' + encodeURIComponent(k)), {
            headers: withPinHeaders({}),
            cache: 'no-store'
          });
          if (res.ok) {
            var json = await res.json();
            if (json && json.ok && json.exists) return json.value;
          }
        } catch (_) {}
      }
      try {
        var raw = localStorage.getItem(kvStorageKey);
        if (raw) {
          var obj = JSON.parse(raw);
          if (obj && Object.prototype.hasOwnProperty.call(obj, k)) return obj[k];
        }
      } catch (_) {}
      return fallbackVal;
    },
    set: async function(key, value) {
      var k = String(key || '').trim();
      if (!k) return false;
      try {
        var raw = localStorage.getItem(kvStorageKey);
        var obj = raw ? JSON.parse(raw) : {};
        if (!obj || typeof obj !== 'object') obj = {};
        obj[k] = value;
        localStorage.setItem(kvStorageKey, JSON.stringify(obj));
      } catch (_) {}
      if (isHttp && typeof fetch === 'function') {
        try {
          var res = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/kv'), {
            method: 'POST',
            headers: withPinHeaders({ 'Content-Type': 'application/json', 'X-Duck-Client': clientId }),
            body: JSON.stringify({ key: k, value: value })
          });
          return res.ok;
        } catch (_) {}
      }
      return true;
    },
    remove: async function(key) {
      var k = String(key || '').trim();
      if (!k) return false;
      try {
        var raw = localStorage.getItem(kvStorageKey);
        if (raw) {
          var obj = JSON.parse(raw);
          if (obj && typeof obj === 'object') {
            delete obj[k];
            localStorage.setItem(kvStorageKey, JSON.stringify(obj));
          }
        }
      } catch (_) {}
      if (isHttp && typeof fetch === 'function') {
        try {
          var res = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/kv?key=' + encodeURIComponent(k)), {
            method: 'DELETE',
            headers: withPinHeaders({ 'X-Duck-Client': clientId })
          });
          return res.ok;
        } catch (_) {}
      }
      return true;
    },
    list: async function() {
      if (isHttp && typeof fetch === 'function') {
        try {
          var res = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/kv'), {
            headers: withPinHeaders({}),
            cache: 'no-store'
          });
          if (res.ok) {
            var json = await res.json();
            if (json && json.ok && Array.isArray(json.keys)) return json.keys;
          }
        } catch (_) {}
      }
      try {
        var raw = localStorage.getItem(kvStorageKey);
        if (raw) return Object.keys(JSON.parse(raw) || {});
      } catch (_) {}
      return [];
    },
    getAll: async function() {
      if (isHttp && typeof fetch === 'function') {
        try {
          var res = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/kv'), {
            headers: withPinHeaders({}),
            cache: 'no-store'
          });
          if (res.ok) {
            var json = await res.json();
            if (json && json.ok && json.items && typeof json.items === 'object') return json.items;
          }
        } catch (_) {}
      }
      try {
        var raw = localStorage.getItem(kvStorageKey);
        if (raw) return JSON.parse(raw) || {};
      } catch (_) {}
      return {};
    }
  };
  window.DuckAppKV = window.DuckAppStore;

  var pendingDbWrite = Promise.resolve(true);
  window.DuckAppDB = {
    appId: appId,
    async load(defaultVal) {
      if (isHttp) {
        try {
          await pendingDbWrite;
          var res = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/data'), {
            cache: 'no-store', headers: withPinHeaders({})
          });
          if (res.ok) {
            var json = await res.json();
            if (json && json.__duck_db_v === 1 && Object.prototype.hasOwnProperty.call(json, 'data')) {
              var merged = mergeWithDefaults(json.data, defaultVal);
              try { localStorage.setItem(storageKey, JSON.stringify(merged)); } catch (_) {}
              return merged;
            }
            if (json && typeof json === 'object' && Object.keys(json).length > 0 && !json.error) {
              return mergeWithDefaults(json, defaultVal);
            }
          }
        } catch (_) {}
      }
      try {
        var raw = localStorage.getItem(storageKey);
        if (raw) return mergeWithDefaults(JSON.parse(raw), defaultVal);
      } catch (_) {}
      if (typeof window !== 'undefined' && window.__DUCK_EMBEDDED_DATA__ !== undefined) {
        return mergeWithDefaults(window.__DUCK_EMBEDDED_DATA__, defaultVal);
      }
      return cloneVal(defaultVal);
    },
    async save(data) {
      var serialized = JSON.stringify(data);
      var localOk = false;
      try {
        localStorage.setItem(storageKey, serialized);
        localOk = true;
      } catch (_) {}
      if (!isHttp) return localOk;
      // Snapshot before scheduling. A slow older response must never overwrite a newer edit.
      var payload = JSON.stringify({ __duck_db_v: 1, data: data });
      pendingDbWrite = pendingDbWrite.then(async function() {
        var controller = new AbortController();
        var timer = setTimeout(function() { controller.abort(); }, 12000);
        try {
          var response = await fetch(withPinQuery('/api/apps/' + encodeURIComponent(appId) + '/data'), {
            method: 'POST',
            headers: withPinHeaders({ 'Content-Type': 'application/json', 'X-Duck-Client': clientId }),
            body: payload, signal: controller.signal
          });
          return response.ok;
        } catch (_) {
          return false;
        } finally {
          clearTimeout(timer);
        }
      });
      return pendingDbWrite;
    },
    async patch(partial) {
      var cur = await this.load({});
      var next = isPlainObj(cur) ? cur : {};
      if (isPlainObj(partial)) {
        var ks = Object.keys(partial);
        for (var i = 0; i < ks.length; i++) {
          next[ks[i]] = cloneVal(partial[ks[i]]);
        }
      }
      await this.save(next);
      return next;
    },
    subscribe(cb) {
      if (typeof cb !== 'function') return function() {};
      dbListeners.push(cb);
      ensureDbSyncStarted();
      return function() {
        var idx = dbListeners.indexOf(cb);
        if (idx !== -1) dbListeners.splice(idx, 1);
      };
    }
  };

  window.DuckSkills = {
    async list() {
      if (!isHttp) return [];
      try {
        var res = await fetch(withPinQuery('/api/apps/skills'), {
          cache: 'no-store',
          headers: withPinHeaders()
        });
        if (!res.ok) return [];
        var json = await res.json();
        return Array.isArray(json && json.skills) ? json.skills : [];
      } catch (_) {
        return [];
      }
    },
    async run(toolName, args, opts) {
      if (!isHttp) {
        return { ok: false, tool_name: String(toolName || ''), data: null, error: 'Offline mode' };
      }
      var o = (opts && typeof opts === 'object') ? opts : {};
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/skill'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            tool_name: String(toolName || ''),
            args: args || {},
            fresh: Boolean(o.fresh),
            pin: lanPin || undefined
          })
        });
        var json = await res.json();
        var hasErr = !res.ok || !json || json.ok === false || Boolean(json.data && json.data.error);
        if (hasErr) {
          var errMsg = (json && (json.error || (json.data && json.data.error))) || ('HTTP ' + res.status);
          reportRuntimeErr('[DuckSkills] ' + String(toolName || '') + ': ' + errMsg, 0);
          emitApiTrace('SKILL', String(toolName || ''), false, Date.now() - t0, errMsg, args || {}, json || { error: errMsg });
        } else {
          if (json && typeof json === 'object' && isPlainObj(json.data)) {
            var dk = Object.keys(json.data);
            for (var di = 0; di < dk.length; di++) {
              var k = dk[di];
              if (k !== 'ok' && k !== 'data' && k !== 'error' && k !== 'tool_name' && k !== 'pack' && k !== 'duration_ms' && !Object.prototype.hasOwnProperty.call(json, k)) {
                json[k] = json.data[k];
              }
            }
          }
          var skillPayload = json && json.data !== undefined ? json.data : json;
          emitApiTrace('SKILL', String(toolName || ''), true, Date.now() - t0, summarizeApiPayload(skillPayload), args || {}, skillPayload);
        }
        return json && typeof json === 'object'
          ? json
          : { ok: false, tool_name: String(toolName || ''), data: null, error: 'Invalid response' };
      } catch (err) {
        var msg = err && err.message ? err.message : String(err || 'Skill fetch error');
        reportRuntimeErr('[DuckSkills] ' + String(toolName || '') + ': ' + msg, 0);
        emitApiTrace('SKILL', String(toolName || ''), false, Date.now() - t0, msg, args || {}, { error: msg });
        return {
          ok: false,
          tool_name: String(toolName || ''),
          data: null,
          error: msg
        };
      }
    },
    async fetch(targetUrl, opts) {
      if (!isHttp) {
        return { ok: false, status: 0, data: null, error: 'Offline mode' };
      }
      var o = (opts && typeof opts === 'object') ? opts : {};
      var method = String(o.method || 'GET').toUpperCase();
      var shortUrl = String(targetUrl || '').slice(0, 96);
      var reqMeta = { url: String(targetUrl || ''), method: method };
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/proxy'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            url: String(targetUrl || ''),
            method: method,
            headers: (o.headers && typeof o.headers === 'object') ? o.headers : {},
            body: o.body !== undefined ? o.body : null,
            response_type: o.responseType || 'auto',
            timeout_sec: Number(o.timeoutSec || 15),
            pin: lanPin || undefined
          })
        });
        var json = await res.json();
        var okFetch = Boolean(res.ok && json && json.ok !== false);
        var fetchPayload = json && json.data !== undefined ? json.data : json;
        emitApiTrace('HTTP', method + ' ' + shortUrl, okFetch, Date.now() - t0, okFetch ? summarizeApiPayload(fetchPayload) : ((json && json.error) || ('HTTP ' + res.status)), reqMeta, fetchPayload);
        return json && typeof json === 'object'
          ? json
          : { ok: false, status: res.status, data: null, error: 'Invalid proxy response' };
      } catch (err) {
        var fmsg = err && err.message ? err.message : String(err || 'Proxy fetch error');
        emitApiTrace('HTTP', method + ' ' + shortUrl, false, Date.now() - t0, fmsg, reqMeta, { error: fmsg });
        return {
          ok: false,
          status: 0,
          data: null,
          error: fmsg
        };
      }
    },
    async fetchJson(targetUrl, opts) {
      if (opts && typeof opts === 'object') {
        return await this.fetch(targetUrl, {
          method: opts.method || 'GET',
          headers: opts.headers || {},
          body: opts.body,
          responseType: 'json',
          timeoutSec: opts.timeoutSec || 15
        });
      }
      if (!isHttp) {
        return { ok: false, status: 0, data: null, error: 'Offline mode' };
      }
      var shortJsonUrl = String(targetUrl || '').slice(0, 96);
      var reqJsonMeta = { url: String(targetUrl || ''), method: 'GET' };
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/proxy?url=' + encodeURIComponent(String(targetUrl || ''))), {
          cache: 'no-store',
          headers: withPinHeaders()
        });
        var json = await res.json();
        var okJson = Boolean(res.ok && json && json.ok !== false);
        var jsonPayload = json && json.data !== undefined ? json.data : json;
        emitApiTrace('HTTP', 'GET ' + shortJsonUrl, okJson, Date.now() - t0, okJson ? summarizeApiPayload(jsonPayload) : ((json && json.error) || ('HTTP ' + res.status)), reqJsonMeta, jsonPayload);
        return json && typeof json === 'object'
          ? json
          : { ok: false, status: res.status, data: null, error: 'Invalid proxy response' };
      } catch (err) {
        var jmsg = err && err.message ? err.message : String(err || 'Proxy fetch error');
        emitApiTrace('HTTP', 'GET ' + shortJsonUrl, false, Date.now() - t0, jmsg, reqJsonMeta, { error: jmsg });
        return {
          ok: false,
          status: 0,
          data: null,
          error: jmsg
        };
      }
    },
    async fetchText(targetUrl, opts) {
      var o = (opts && typeof opts === 'object') ? opts : {};
      return await this.fetch(targetUrl, {
        method: o.method || 'GET',
        headers: o.headers || {},
        body: o.body,
        responseType: 'text',
        timeoutSec: o.timeoutSec || 15
      });
    }
  };

  window.DuckTools = {
    async capabilities() {
      if (!isHttp) return { ok: false, tools: [], skills_count: 0 };
      try {
        var res = await fetch(withPinQuery('/api/apps/tools'), {
          cache: 'no-store',
          headers: withPinHeaders()
        });
        return await res.json();
      } catch (err) {
        return { ok: false, tools: [], error: String(err && err.message ? err.message : err) };
      }
    },
    async notify(title, message, appName) {
      if (!isHttp) {
        if (window.DuckUI && typeof window.DuckUI.toast === 'function') {
          window.DuckUI.toast((title ? title + ': ' : '') + (message || ''), 'info');
        }
        return { ok: true, local: true };
      }
      try {
        var res = await fetch(withPinQuery('/api/apps/tools/notify'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: String(title || 'Live Web App'),
            message: String(message || ''),
            app_name: String(appName || appId),
            pin: lanPin || undefined
          })
        });
        return await res.json();
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    },
    clipboard: {
      async read() {
        if (isHttp) {
          try {
            var res = await fetch(withPinQuery('/api/apps/tools/clipboard'), {
              cache: 'no-store',
              headers: withPinHeaders()
            });
            return await res.json();
          } catch (_) {}
        }
        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            return { ok: true, text: await navigator.clipboard.readText() };
          }
        } catch (err) {
          return { ok: false, text: '', error: String(err && err.message ? err.message : err) };
        }
        return { ok: false, text: '', error: 'Clipboard unavailable' };
      },
      async write(text) {
        var val = String(text === undefined || text === null ? '' : text);
        if (isHttp) {
          try {
            var res = await fetch(withPinQuery('/api/apps/tools/clipboard'), {
              method: 'POST',
              headers: withPinHeaders({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({ text: val, pin: lanPin || undefined })
            });
            var j = await res.json();
            if (j && j.ok) return j;
          } catch (_) {}
        }
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(val);
            return { ok: true, message: 'Copied' };
          }
        } catch (err) {
          return { ok: false, error: String(err && err.message ? err.message : err) };
        }
        return { ok: false, error: 'Clipboard unavailable' };
      }
    },
    async speak(text, expression) {
      if (!isHttp) return { ok: false, error: 'Offline mode' };
      try {
        var res = await fetch(withPinQuery('/api/apps/tools/speak'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            text: String(text || ''),
            expression: String(expression || 'happy'),
            pin: lanPin || undefined
          })
        });
        return await res.json();
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    },
    async ai(prompt, opts) {
      if (!isHttp) {
        return { ok: false, text: '', data: null, error: 'Offline mode' };
      }
      var o = (opts && typeof opts === 'object') ? opts : {};
      try {
        var res = await fetch(withPinQuery('/api/apps/tools/ai'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            prompt: String(prompt || ''),
            system_prompt: o.systemPrompt || '',
            json_mode: Boolean(o.jsonMode),
            max_tokens: Number(o.maxTokens || 1536),
            preferred_provider: o.provider || undefined,
            pin: lanPin || undefined
          })
        });
        return await res.json();
      } catch (err) {
        return { ok: false, text: '', data: null, error: err && err.message ? err.message : String(err) };
      }
    },
    async openUrl(url) {
      var target = String(url || '').trim();
      if (!/^https?:\\/\\//i.test(target)) {
        return { ok: false, error: 'Invalid URL scheme' };
      }
      if (isHttp) {
        try {
          var res = await fetch(withPinQuery('/api/apps/tools/open'), {
            method: 'POST',
            headers: withPinHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ url: target, pin: lanPin || undefined })
          });
          var j = await res.json();
          if (j && j.ok) return j;
        } catch (_) {}
      }
      try {
        window.open(target, '_blank', 'noopener,noreferrer');
        return { ok: true, url: target };
      } catch (err) {
        return { ok: false, error: String(err && err.message ? err.message : err) };
      }
    },
    async listMcpTools(server) {
      if (!isHttp) return { ok: false, tools: [], error: 'Offline mode' };
      try {
        var qs = server ? ('?server=' + encodeURIComponent(String(server))) : '';
        var res = await fetch(withPinQuery('/api/apps/mcp' + qs), {
          cache: 'no-store',
          headers: withPinHeaders()
        });
        return await res.json();
      } catch (err) {
        return { ok: false, tools: [], error: err && err.message ? err.message : String(err) };
      }
    },
    async callMcp(server, tool, args) {
      var srv = String(server || '').trim();
      var tn = String(tool || '').trim();
      if (!isHttp) {
        return { ok: false, server: srv, tool: tn, data: null, error: 'Offline mode' };
      }
      if (!srv || !tn) {
        return { ok: false, server: srv, tool: tn, data: null, error: 'Missing MCP server or tool name' };
      }
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/mcp'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            server: srv,
            tool: tn,
            args: (args && typeof args === 'object') ? args : {},
            pin: lanPin || undefined
          })
        });
        var json = await res.json();
        var mcpOk = Boolean(res.ok && json && json.ok !== false);
        var mcpArgsObj = (args && typeof args === 'object') ? args : {};
        var mcpPayload = json && json.data !== undefined ? json.data : json;
        if (!mcpOk) {
          var errMsg = (json && json.error) || ('HTTP ' + res.status);
          reportRuntimeErr('[DuckTools.callMcp] ' + srv + '/' + tn + ': ' + errMsg, 0);
          emitApiTrace('MCP', srv + '/' + tn, false, Date.now() - t0, errMsg, mcpArgsObj, json || { error: errMsg });
        } else {
          emitApiTrace('MCP', srv + '/' + tn, true, Date.now() - t0, summarizeApiPayload(mcpPayload), mcpArgsObj, mcpPayload);
        }
        return json && typeof json === 'object'
          ? json
          : { ok: false, server: srv, tool: tn, data: null, error: 'Invalid MCP response' };
      } catch (err) {
        var msg = err && err.message ? err.message : String(err || 'MCP fetch error');
        reportRuntimeErr('[DuckTools.callMcp] ' + srv + '/' + tn + ': ' + msg, 0);
        emitApiTrace('MCP', srv + '/' + tn, false, Date.now() - t0, msg, (args && typeof args === 'object') ? args : {}, { error: msg });
        return { ok: false, server: srv, tool: tn, data: null, error: msg };
      }
    },
    workspaceFiles: {
      async list() {
        if (!isHttp) return { ok: false, files: [], error: 'Offline mode' };
        try {
          var res = await fetch(withPinQuery('/api/apps/tools/files'), {
            cache: 'no-store',
            headers: withPinHeaders()
          });
          return await res.json();
        } catch (err) {
          return { ok: false, files: [], error: err && err.message ? err.message : String(err) };
        }
      },
      async read(filename) {
        if (!isHttp) return { ok: false, content: '', error: 'Offline mode' };
        try {
          var res = await fetch(withPinQuery('/api/apps/tools/files'), {
            method: 'POST',
            headers: withPinHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              action: 'read',
              filename: String(filename || ''),
              pin: lanPin || undefined
            })
          });
          return await res.json();
        } catch (err) {
          return { ok: false, content: '', error: err && err.message ? err.message : String(err) };
        }
      },
      async save(filename, content) {
        if (!isHttp) return { ok: false, error: 'Offline mode' };
        try {
          var res = await fetch(withPinQuery('/api/apps/tools/files'), {
            method: 'POST',
            headers: withPinHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              action: 'write',
              filename: String(filename || ''),
              content: String(content === undefined || content === null ? '' : content),
              pin: lanPin || undefined
            })
          });
          return await res.json();
        } catch (err) {
          return { ok: false, error: err && err.message ? err.message : String(err) };
        }
      }
    },
    async pickFiles(opts) {
      if (!isHttp) return { ok: false, cancelled: false, paths: [], files: [], error: 'Offline mode' };
      var o = (opts && typeof opts === 'object') ? opts : {};
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/tools/files/pick'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: String(o.title || 'Chọn tệp tin cục bộ'),
            filter: String(o.filter || 'All files (*.*)|*.*'),
            multiple: Boolean(o.multiple),
            pin: lanPin || undefined
          })
        });
        var json = await res.json();
        var okPick = Boolean(res.ok && json && json.ok !== false);
        emitApiTrace('FILE', 'pickFiles', okPick, Date.now() - t0, okPick ? ((json.paths && json.paths.length) + ' file(s)') : ((json && json.error) || 'pick error'), o, json);
        return json && typeof json === 'object' ? json : { ok: false, cancelled: false, paths: [], files: [], error: 'Invalid response' };
      } catch (err) {
        var emsg = err && err.message ? err.message : String(err);
        emitApiTrace('FILE', 'pickFiles', false, Date.now() - t0, emsg, o, { error: emsg });
        return { ok: false, cancelled: false, paths: [], files: [], error: emsg };
      }
    }
  };

  window.DuckAppJobs = {
    async startMcp(server, tool, args) {
      if (!isHttp) return { ok: false, error: 'Offline mode' };
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/jobs'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            kind: 'mcp',
            server: String(server || ''),
            tool: String(tool || ''),
            args: (args && typeof args === 'object') ? args : {},
            pin: lanPin || undefined
          })
        });
        var json = await res.json();
        emitApiTrace('JOB', 'mcp:' + server + '/' + tool, Boolean(res.ok && json && json.ok), Date.now() - t0, json && json.job ? json.job.id : 'err', args || {}, json);
        return json;
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    },
    async startSkill(toolName, args) {
      if (!isHttp) return { ok: false, error: 'Offline mode' };
      var t0 = Date.now();
      try {
        var res = await fetch(withPinQuery('/api/apps/jobs'), {
          method: 'POST',
          headers: withPinHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            kind: 'skill',
            tool_name: String(toolName || ''),
            args: (args && typeof args === 'object') ? args : {},
            pin: lanPin || undefined
          })
        });
        var json = await res.json();
        emitApiTrace('JOB', 'skill:' + toolName, Boolean(res.ok && json && json.ok), Date.now() - t0, json && json.job ? json.job.id : 'err', args || {}, json);
        return json;
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    },
    async status(jobId) {
      if (!isHttp) return { ok: false, error: 'Offline mode' };
      try {
        var res = await fetch(withPinQuery('/api/apps/jobs/' + encodeURIComponent(String(jobId || ''))), {
          cache: 'no-store',
          headers: withPinHeaders()
        });
        return await res.json();
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    },
    watch(jobId, handlers) {
      var h = handlers || {};
      if (!isHttp || typeof EventSource !== 'function') {
        return function() {};
      }
      var es = null;
      try {
        es = new EventSource(withPinQuery('/api/apps/jobs/' + encodeURIComponent(String(jobId || '')) + '/events'));
        es.addEventListener('progress', function(ev) {
          try {
            var d = JSON.parse(ev && ev.data ? ev.data : '{}');
            if (typeof h.onProgress === 'function') h.onProgress(d);
          } catch (_) {}
        });
        es.addEventListener('done', function(ev) {
          try {
            var d = JSON.parse(ev && ev.data ? ev.data : '{}');
            if (d && d.status === 'error' && typeof h.onError === 'function') h.onError(d);
            else if (typeof h.onDone === 'function') h.onDone(d);
          } catch (_) {}
          try { es.close(); } catch (_) {}
        });
        es.onerror = function() {
          try { es.close(); } catch (_) {}
        };
      } catch (_) {}
      return function() {
        try { if (es) es.close(); } catch (_) {}
      };
    }
  };

  // 2-Way Bridge between Live Web App and 3D Character (Duck)
  var charListeners = [];
  var charLastState = { lastClip: '', mood: 'idle', lastEventTs: 0 };

  function dispatchCharacterBridge(payload) {
    var body = {
      appId: appId,
      mood: String((payload && payload.mood) || 'random'),
      clipId: String((payload && payload.clipId) || ''),
      message: String((payload && payload.message) || '').slice(0, 240)
    };
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({
          type: 'duck-character-react',
          appId: body.appId,
          mood: body.mood,
          clipId: body.clipId,
          message: body.message
        }, '*');
        return Promise.resolve({ ok: true, via: 'postMessage' });
      } catch (_) {}
    }
    if (isHttp && typeof fetch === 'function') {
      return fetch(withPinQuery('/api/apps/character/react'), {
        method: 'POST',
        headers: withPinHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body)
      })
        .then(function(r) { return r.json(); })
        .catch(function(err) { return { ok: false, error: err && err.message ? err.message : String(err) }; });
    }
    return Promise.resolve({ ok: false, error: 'Bridge unavailable' });
  }

  window.DuckCharacter = {
    react: function(moodOrEvent, message) {
      return dispatchCharacterBridge({
        mood: String(moodOrEvent || 'random'),
        message: message ? String(message) : ''
      });
    },
    say: function(message, mood) {
      return dispatchCharacterBridge({
        mood: String(mood || 'random'),
        message: String(message || '')
      });
    },
    playClip: function(clipId, message) {
      return dispatchCharacterBridge({
        mood: 'clip',
        clipId: String(clipId || ''),
        message: message ? String(message) : ''
      });
    },
    getState: function() {
      return Object.assign({}, charLastState);
    },
    onEvent: function(cb) {
      if (typeof cb !== 'function') return function() {};
      charListeners.push(cb);
      return function() {
        var idx = charListeners.indexOf(cb);
        if (idx >= 0) charListeners.splice(idx, 1);
      };
    }
  };
  window.DuckPet = window.DuckCharacter;

  function reportRuntimeErr(msg, line) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'duck-live-app-error',
          appId: appId,
          message: String(msg || 'Unknown runtime error').slice(0, 400),
          line: Number(line || 0)
        }, '*');
      }
    } catch (_) {}
  }

  function summarizeApiPayload(val) {
    try {
      if (val === undefined || val === null) return '';
      var s = typeof val === 'string' ? val : JSON.stringify(val);
      return String(s || '').slice(0, 240);
    } catch (_) {
      return '';
    }
  }

  function serializeApiJson(val, maxLen) {
    try {
      if (val === undefined || val === null) return '';
      var s = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
      s = String(s || '');
      return s.length > maxLen ? s.slice(0, maxLen) + '\\n... (truncated)' : s;
    } catch (_) {
      return '';
    }
  }

  function emitApiTrace(kind, target, ok, durationMs, preview, argsVal, fullVal) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'duck-live-app-api-log',
          appId: appId,
          ts: Date.now(),
          kind: String(kind || 'API'),
          target: String(target || ''),
          ok: Boolean(ok),
          durationMs: Math.max(0, Math.round(Number(durationMs || 0))),
          preview: String(preview || '').slice(0, 260),
          argsJson: serializeApiJson(argsVal, 600),
          fullJson: serializeApiJson(fullVal !== undefined ? fullVal : preview, 12000)
        }, '*');
      }
    } catch (_) {}
  }

  window.addEventListener('error', function(ev) {
    reportRuntimeErr(ev && ev.message ? ev.message : 'Script error', ev && ev.lineno ? ev.lineno : 0);
  });
  window.addEventListener('unhandledrejection', function(ev) {
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Unhandled promise rejection';
    reportRuntimeErr(reason, 0);
  });

  // Visual Element Picker ("Chọn vùng trên Web để sửa")
  var pickerActive = false;
  var pickerBox = null;
  var pickerLabel = null;
  var pickerHoverEl = null;

  function ensurePickerOverlay() {
    if (!pickerBox && document.body) {
      pickerBox = document.createElement('div');
      pickerBox.setAttribute('data-duck-picker', '1');
      pickerBox.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #38bdf8;background:rgba(56,189,248,0.14);border-radius:6px;display:none;box-shadow:0 0 0 1px rgba(15,23,42,0.8);';
      pickerLabel = document.createElement('div');
      pickerLabel.setAttribute('data-duck-picker', '1');
      pickerLabel.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#0f172a;color:#38bdf8;border:1px solid rgba(56,189,248,0.5);font:600 11px/1.3 monospace;padding:2px 7px;border-radius:5px;display:none;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      document.body.appendChild(pickerBox);
      document.body.appendChild(pickerLabel);
    }
  }

  function buildElementSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    var parts = [];
    var cur = el;
    for (var depth = 0; cur && cur.nodeType === 1 && depth < 4; depth++) {
      var tag = cur.tagName.toLowerCase();
      if (cur.id) { parts.unshift('#' + cur.id); break; }
      var cls = (cur.className && typeof cur.className === 'string')
        ? cur.className.trim().split(/\\s+/).filter(function(c){ return c && c.indexOf('is-') !== 0; }).slice(0, 2)
        : [];
      var seg = tag + (cls.length ? '.' + cls.join('.') : '');
      parts.unshift(seg);
      cur = cur.parentElement;
      if (cur && cur.tagName && cur.tagName.toLowerCase() === 'body') break;
    }
    return parts.join(' > ');
  }

  function setPickerMode(active) {
    pickerActive = Boolean(active);
    ensurePickerOverlay();
    if (!pickerActive) {
      pickerHoverEl = null;
      if (pickerBox) pickerBox.style.display = 'none';
      if (pickerLabel) pickerLabel.style.display = 'none';
      if (document.body) document.body.style.cursor = '';
    } else if (document.body) {
      document.body.style.cursor = 'crosshair';
    }
  }

  document.addEventListener('mousemove', function(ev) {
    if (!pickerActive) return;
    var el = ev.target;
    if (!el || el.nodeType !== 1 || el.getAttribute('data-duck-picker') === '1') return;
    pickerHoverEl = el;
    ensurePickerOverlay();
    var rect = el.getBoundingClientRect();
    if (pickerBox) {
      pickerBox.style.display = 'block';
      pickerBox.style.left = rect.left + 'px';
      pickerBox.style.top = rect.top + 'px';
      pickerBox.style.width = rect.width + 'px';
      pickerBox.style.height = rect.height + 'px';
    }
    if (pickerLabel) {
      pickerLabel.style.display = 'block';
      pickerLabel.textContent = buildElementSelector(el);
      pickerLabel.style.left = Math.max(4, rect.left) + 'px';
      pickerLabel.style.top = Math.max(4, rect.top - 24) + 'px';
    }
  }, true);

  document.addEventListener('click', function(ev) {
    if (!pickerActive) return;
    ev.preventDefault();
    ev.stopPropagation();
    var el = pickerHoverEl || ev.target;
    setPickerMode(false);
    if (!el || el.nodeType !== 1) return;
    var sel = buildElementSelector(el);
    var snippet = '';
    try { snippet = String(el.outerHTML || '').slice(0, 1200); } catch (_) {}
    var textPreview = '';
    try { textPreview = String(el.innerText || el.textContent || '').trim().slice(0, 140); } catch (_) {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'duck-element-picked',
          appId: appId,
          selector: sel,
          tag: el.tagName ? el.tagName.toLowerCase() : '',
          id: el.id || '',
          textPreview: textPreview,
          outerHtmlSnippet: snippet
        }, '*');
      }
    } catch (_) {}
  }, true);

  window.addEventListener('message', function(ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'duck-toggle-element-picker') {
      setPickerMode(Boolean(d.active));
      return;
    }
    if (d.type === 'duck-character-event') {
      charLastState = {
        lastClip: String(d.clipId || charLastState.lastClip || ''),
        mood: String(d.kind || d.mood || charLastState.mood || 'idle'),
        lastEventTs: Number(d.ts || Date.now())
      };
      for (var ci = 0; ci < charListeners.length; ci++) {
        try { charListeners[ci](d); } catch (_) {}
      }
    }
  });
})();
</script>`;

  const injection = buildDuckUiInjection(accentHex) + '\n' + shim;

  if (/<head[^>]*>/i.test(clean)) {
    return clean.replace(/<head([^>]*)>/i, `<head$1>\n${injection}\n`);
  }
  if (/<html[^>]*>/i.test(clean)) {
    return clean.replace(/<html([^>]*)>/i, `<html$1>\n<head>\n${injection}\n</head>`);
  }
  return `${injection}\n${clean}`;
}

/**
 * AST/Section Context Slicing for large (>20 KB) Live Web App refinements.
 * Instead of blindly truncating HTML at 16-24 KB (which chops off bottom <script> functions),
 * this preserves:
 *  1) Compact DOM ID / onclick skeleton
 *  2) Complete JS function signature index across all inline scripts
 *  3) Keyword-matched HTML/JS sections relevant to the user's refine instruction
 *  4) Script tail so closing hooks & init() remain visible
 */
export function buildSmartRefineContext(
  rawHtml: string,
  instruction: string,
  maxChars = 22000
): string {
  const html = stripDuckRuntimeShim(rawHtml || '').trim();
  if (html.length <= maxChars) return html;

  // 1) Extract DOM IDs and inline handlers
  const domIds: string[] = [];
  const idRe = /\bid\s*=\s*["']([a-zA-Z0-9_-]{2,64})["']/g;
  let m: RegExpExecArray | null;
  while ((m = idRe.exec(html)) !== null && domIds.length < 80) {
    if (!domIds.includes(m[1])) domIds.push(m[1]);
  }

  // 2) Extract all inline JS function / const arrow signatures
  const fnSigs: string[] = [];
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let allScriptBody = '';
  while ((m = scriptRe.exec(html)) !== null) {
    allScriptBody += '\n' + (m[1] || '');
  }
  const fnRe = /(?:^|\n)\s*((?:async\s+)?function\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*\([^)]*\)|(?:const|let|var)\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*=\s*(?:async\s*)?\([^)]*\)\s*=>)/g;
  while ((m = fnRe.exec(allScriptBody)) !== null && fnSigs.length < 90) {
    const sig = m[1].replace(/\s+/g, ' ').trim();
    if (sig && !fnSigs.includes(sig)) fnSigs.push(sig);
  }

  // 3) Score chunks by instruction keywords
  const keywords = (instruction || '')
    .toLowerCase()
    .replace(/[^a-z0-9_#-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 14);

  const lines = html.split('\n');
  const matchedWindows: string[] = [];
  if (keywords.length > 0) {
    const hitLines: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      const low = lines[i].toLowerCase();
      if (keywords.some((kw) => low.includes(kw))) {
        hitLines.push(i);
      }
    }
    const merged: Array<[number, number]> = [];
    for (const ln of hitLines) {
      const s = Math.max(0, ln - 8);
      const e = Math.min(lines.length - 1, ln + 12);
      if (merged.length > 0 && s <= merged[merged.length - 1][1] + 2) {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
      } else {
        merged.push([s, e]);
      }
      if (merged.length >= 10) break;
    }
    for (const [s, e] of merged) {
      matchedWindows.push(`/* Lines ${s + 1}-${e + 1} */\n` + lines.slice(s, e + 1).join('\n'));
    }
  }

  const headBudget = Math.floor(maxChars * 0.36);
  const tailBudget = Math.floor(maxChars * 0.34);
  const matchedBudget = Math.max(2000, maxChars - headBudget - tailBudget - 1800);

  const headerIndex =
    `<!-- [SMART REFINE CONTEXT: total=${html.length} chars] -->\n` +
    `<!-- DOM IDs (${domIds.length}): ${domIds.slice(0, 50).join(', ')} -->\n` +
    `<!-- JS Functions (${fnSigs.length}): ${fnSigs.slice(0, 50).join(' | ')} -->\n`;

  const headSlice = html.slice(0, headBudget);
  const matchedSlice = matchedWindows.length > 0
    ? `\n<!-- [MATCHED SECTIONS FOR INSTRUCTION] -->\n${matchedWindows.join('\n...\n').slice(0, matchedBudget)}\n`
    : '';
  const tailSlice = `\n<!-- [SCRIPT & BODY TAIL] -->\n${html.slice(Math.max(headBudget, html.length - tailBudget))}`;

  return (headerIndex + headSlice + matchedSlice + tailSlice).slice(0, maxChars + 1200);
}

export function sanitizeGeneratedWebAppHtml(rawHtml: string): string {
  let html = rawHtml || '';
  if (!html) return html;
  // Strip accidental Unicode emojis so a working app is never discarded over a stray icon
  html = html.replace(/[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\u23E9-\u23FA]/g, '');
  // Auto-upgrade browser alert(...) inside inline <script> blocks to non-blocking DuckUI.toast(...)
  html = html.replace(
    /(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_full, openTag: string, body: string, closeTag: string) => {
      if (/\bsrc\s*=|data-duck-runtime=|data-duck-smoke=/i.test(openTag)) {
        return _full;
      }
      const upgraded = body.replace(
        /(?:\bwindow\.|(?<![\w$.]))alert\s*\(([^;)\n]{1,220})\)/g,
        "window.DuckUI.toast(String($1), 'info')"
      );
      return `${openTag}${upgraded}${closeTag}`;
    }
  );
  return html;
}

export function validateGeneratedWebAppHtml(
  rawHtml: string,
  expectedSkillNames: string[] = []
): {
  ok: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  const html = stripDuckRuntimeShim(rawHtml || '').trim();
  const low = html.toLowerCase();

  if (html.length < 1200) {
    issues.push(`Mã HTML quá ngắn (${html.length} ký tự), dễ thiếu giao diện hoặc logic tương tác đầy đủ.`);
  }
  if (
    (!low.includes('<style') || !low.includes('</style>')) &&
    !low.includes('dui-') &&
    (html.match(/\bstyle\s*=/gi) || []).length < 5
  ) {
    issues.push('Thiếu thẻ <style>...</style> (hoặc class DuckUI dui-*) định dạng giao diện hoàn chỉnh.');
  }
  if (low.includes('<script') && !low.includes('</script>')) {
    issues.push(
      'Mã HTML bị cắt cụt giữa chừng trước khi đóng thẻ </script>; hãy viết gọn CSS/JS hơn (dưới 14.000 ký tự) để xuất trọn vẹn đến </script></body></html>.'
    );
  } else if (!low.includes('<script') || !low.includes('</script>')) {
    issues.push('Thiếu thẻ <script>...</script> xử lý logic tương tác.');
  }
  if (!low.includes('</html>')) {
    issues.push('Mã HTML bị cắt cụt trước thẻ đóng </html>; hãy rút gọn mã để xuất hoàn chỉnh.');
  }
  if (!/addEventListener\s*\(|onclick\s*=/i.test(html)) {
    issues.push('Chưa thấy gắn sự kiện tương tác (addEventListener / onclick).');
  }
  if (/[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\u23E9-\u23FA]/.test(html)) {
    issues.push('Chứa emoji trong HTML/JS; cần thay bằng DuckUI.icon(), inline SVG hoặc văn bản sạch.');
  }
  if (/\/\/\s*TODO\b|not implemented/i.test(html)) {
    issues.push('Còn mã giữ chỗ TODO chưa hoàn thiện.');
  }

  // Detect stray JS template expressions (${DuckUI...}) leaked into static HTML outside <script>
  const htmlWithoutScripts = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  if (/\$\{\s*(?:window\.)?DuckUI\./i.test(htmlWithoutScripts)) {
    issues.push(
      'Phát hiện cú pháp ${DuckUI...} đặt trong HTML tĩnh bên ngoài <script>; hãy dùng <i data-dui-icon="..."></i> trong HTML tĩnh hoặc đưa vào chuỗi template literal trong JS.'
    );
  }

  // Detect light/white background overrides on dark DuckUI cards/hero causing white-on-white unreadable text
  const styleBlocks = html.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi) || [];
  const styleText = styleBlocks.join('\n');
  if (
    /\.(?:dui-hero|dui-card|dui-panel|hero|card)[^{}]*\{[^}]*background(?:-color)?\s*:\s*(?:white|#fff(?:fff)?|#f[0-9a-f]{5}|rgb\(\s*2[345]\d)/i.test(
      styleText
    )
  ) {
    issues.push(
      'Phát hiện nền trắng (#fff/white) đè lên thẻ DuckUI tối gây lỗi chữ trắng trên nền trắng; hãy giữ nền tối var(--dui-surface) / .dui-hero mặc định.'
    );
  }

  // Real JavaScript Syntax Verification on every inline <script> block
  const scriptRegex = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  let scriptIdx = 0;
  let allInlineJs = '';
  while ((m = scriptRegex.exec(html)) !== null) {
    const attrs = (m[1] || '').toLowerCase();
    const code = (m[2] || '').trim();
    if (!code || /\bsrc\s*=/.test(attrs)) continue;
    if (attrs.includes('application/json') || attrs.includes('application/ld+json')) continue;
    scriptIdx += 1;
    allInlineJs += `\n${code}`;
    try {
      // Compile-check JS syntax without executing
      new Function(code);
    } catch (syntaxErr) {
      const msg = syntaxErr instanceof Error ? syntaxErr.message : String(syntaxErr);
      issues.push(`Lỗi cú pháp JavaScript ở <script #${scriptIdx}>: ${msg}`);
    }
  }

  if (scriptIdx === 0) {
    issues.push('Không có khối JavaScript nội tuyến nào để thực thi logic ứng dụng.');
  }
  if (allInlineJs && /(?:\bwindow\.|(?<![\w$.]))(?:alert|prompt|confirm)\s*\(/.test(allInlineJs)) {
    issues.push('Đang dùng alert/prompt/confirm của trình duyệt gây xấu UX; hãy dùng DuckUI.confirmBox/promptBox hoặc toast.');
  }

  // Detect missing inline HTML event handler functions (e.g. onclick="triggerImportDataset()")
  if (allInlineJs) {
    const builtinGlobals = new Set([
      'window',
      'document',
      'console',
      'event',
      'this',
      'location',
      'history',
      'navigator',
      'DuckUI',
      'DuckTools',
      'DuckSkills',
      'DuckAppDB',
      'alert',
      'confirm',
      'prompt',
      'setTimeout',
      'setInterval',
      'clearTimeout',
      'clearInterval',
      'requestAnimationFrame',
      'parseInt',
      'parseFloat',
      'Number',
      'String',
      'Boolean',
      'Math',
      'Date',
      'JSON',
      'Object',
      'Array',
    ]);
    const handlerRegex =
      /\bon(?:click|change|input|submit|keydown|keyup|focus|blur|mousedown|mouseup)\s*=\s*["']\s*(?:return\s+)?([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/gi;
    const missingHandlers = new Set<string>();
    let hm: RegExpExecArray | null;
    while ((hm = handlerRegex.exec(htmlWithoutScripts)) !== null) {
      const fnName = hm[1];
      if (!fnName || builtinGlobals.has(fnName)) continue;
      const defPat = new RegExp(
        `(?:function\\s+${fnName}\\b|(?:window|globalThis|self)\\.${fnName}\\s*=|(?:const|let|var)\\s+${fnName}\\s*=)`
      );
      if (!defPat.test(allInlineJs)) {
        missingHandlers.add(fnName);
      }
    }
    if (missingHandlers.size > 0) {
      const list = Array.from(missingHandlers).slice(0, 6).join(', ');
      issues.push(
        `Lỗi ReferenceError: HTML gọi sự kiện inline (${list}) nhưng chưa định nghĩa hàm hoặc chưa gán lên window.${Array.from(missingHandlers)[0]} trong <script>; hãy định nghĩa đầy đủ hoặc dùng addEventListener.`
      );
    }
  }

  if (expectedSkillNames.length > 0) {
    const expectedMcpNames = expectedSkillNames.filter((n) => n.startsWith('mcp_'));
    const expectedLocalNames = expectedSkillNames.filter((n) => !n.startsWith('mcp_'));
    const usesProxyFetch = /DuckSkills\s*\.\s*(?:fetchJson|fetchText|fetch)\s*\(/i.test(html);
    const usesRunSkill = /DuckSkills\s*\.\s*run\s*\(/i.test(html);
    const usesCallMcp = /DuckTools\s*\.\s*(?:callMcp|listMcpTools)\s*\(/i.test(html);
    const usesAnyBridge =
      usesRunSkill || usesCallMcp || /\/api\/apps\/(?:skill|mcp)/i.test(html);

    if (!usesAnyBridge && !usesProxyFetch) {
      const hint =
        expectedMcpNames.length > 0
          ? `window.DuckTools.callMcp(...) (${expectedMcpNames.slice(0, 2).join(', ')})`
          : `window.DuckSkills.run(...) (${expectedLocalNames.slice(0, 3).join(', ')})`;
      issues.push(`Đã có công cụ backend thật nhưng code chưa gọi ${hint} để lấy/xử lý dữ liệu thật.`);
    } else if (!usesProxyFetch && !usesCallMcp && expectedLocalNames.length > 0) {
      for (const fullToolName of expectedLocalNames) {
        const modPrefix = fullToolName.split('__')[0] || fullToolName;
        const hasToolRef =
          html.includes(fullToolName) ||
          (modPrefix.length >= 5 && html.includes(modPrefix));
        if (!hasToolRef) {
          issues.push(
            `Chưa gọi skill thật ${fullToolName} bằng window.DuckSkills.run(...) trong mã JS; không được dùng dữ liệu mẫu giả thay cho API thật.`
          );
        }
      }
      if (
        usesRunSkill &&
        !/\.\s*data\b|\[\s*['"]data['"]\s*\]|\{\s*[^}]*\bdata\b[^}]*\}\s*=\s*await\s+(?:window\.)?DuckSkills\.run/i.test(
          html
        )
      ) {
        issues.push(
          'Đang gọi window.DuckSkills.run(...) nhưng không truy cập res.data; kết quả thật luôn nằm trong res.data (ví dụ: const d = res?.data;).'
        );
      }
    }
  }

  if (/window\.lucide\b/i.test(html)) {
    issues.push(
      'Không dùng window.lucide trong single-HTML; dùng <i data-dui-icon="..."></i> hoặc DuckUI.icon(...) và gọi DuckUI.hydrate() nếu cần.'
    );
  }

  if (
    /\b(?:MOCK_DATA|FAKE_DATA|SAMPLE_DATA|DEMO_DATA|FALLBACK_MOCK|mockData|fakeData|sampleData)\b/.test(
      html
    ) ||
    /đang dùng dữ liệu mẫu|dùng dữ liệu mẫu|Reset dữ liệu mẫu|dữ liệu dự phòng/i.test(html)
  ) {
    issues.push(
      'Phát hiện dữ liệu giả / mock data hoặc fallback mẫu trong mã nguồn; hãy xóa bỏ hoàn toàn, chỉ dùng dữ liệu thật từ API/DuckSkills hoặc trạng thái rỗng (Empty State) kèm nút Thêm mới / Thử lại.'
    );
  }

  if (
    /\bfunction\s+(?:parse|get|build|create|generate|make)(?:Fallback|Mock|Fake|Dummy|Sample)\w*\s*\(/i.test(
      html
    ) ||
    /\b(?:const|let|var)\s+(?:fallback|mock|fake|dummy|sample)(?:Data|Items|Rows|Metrics|Headers|Result|Response)\s*=\s*[\[{]/i.test(
      html
    )
  ) {
    issues.push(
      'Phát hiện hàm/biến dữ liệu dự phòng giả lập (fallback/mock/dummy data) viết cứng trong JS; khi API/MCP lỗi hãy hiển thị trạng thái lỗi kèm nút Thử lại, TUYỆT ĐỐI không trả về số liệu/mảng viết cứng.'
    );
  }

  if (expectedSkillNames.length > 0) {
    const defaultStateMatch = html.match(
      /(?:const|let|var)\s+DEFAULT_STATE\s*=\s*\{([\s\S]{0,1600}?)\};/
    );
    if (defaultStateMatch) {
      const dsBody = defaultStateMatch[1];
      if (
        /\b(?:temp|temperature|humidity|wind|pressure|uv|cpu_percent|ram_percent|price|btc)\s*:\s*-?\d+(?:\.\d+)?/.test(
          dsBody
        ) ||
        /\b(?:hourly|forecast|disks|processes|items|prices)\s*:\s*\[\s*\{/.test(dsBody)
      ) {
        issues.push(
          'DEFAULT_STATE đang gán sẵn số liệu cứng (nhiệt độ/CPU/RAM/mảng dự báo giả) dù đã có Safe Live Skills. Hãy khởi tạo các trường dữ liệu thật trong DEFAULT_STATE bằng null hoặc mảng rỗng [] và chỉ hiển thị sau khi gọi API thật.'
        );
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}

export function extractProbeFingerprints(
  probeDataMap: Record<string, unknown> = {}
): string[] {
  const seen = new Set<string>();
  const skipWords = new Set([
    'ok',
    'true',
    'false',
    'null',
    'success',
    'error',
    'auto',
    'psutil',
    'powershell',
    'open.er-api.com',
  ]);
  const addToken = (tok: string) => {
    const t = tok.trim();
    if (t.length >= 2 && seen.size < 18) {
      seen.add(t);
    }
  };
  const walk = (val: unknown, depth: number) => {
    if (val === null || val === undefined || depth > 4 || seen.size >= 18) return;
    if (typeof val === 'string') {
      const s = val.trim();
      if (
        s.length >= 3 &&
        s.length <= 32 &&
        !skipWords.has(s.toLowerCase()) &&
        !/^https?:\/\//i.test(s) &&
        !/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?/.test(s)
      ) {
        addToken(s);
      }
      return;
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (Math.abs(val) >= 2 || val % 1 !== 0) {
        addToken(String(val));
        addToken(val.toFixed(1));
        addToken(String(Math.round(val)));
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val.slice(0, 3)) walk(item, depth + 1);
      return;
    }
    if (typeof val === 'object') {
      for (const v of Object.values(val as Record<string, unknown>).slice(0, 16)) {
        walk(v, depth + 1);
      }
    }
  };
  for (const probeVal of Object.values(probeDataMap || {})) {
    walk(probeVal, 0);
  }
  return Array.from(seen);
}

export interface WebAppSmokeResult {
  ok: boolean;
  errors: string[];
  calledSkills: string[];
  textLen: number;
}

export function buildSmokeTestHarnessScript(
  token: string,
  safeProbesJson: string,
  safeFingerprintsJson: string
): string {
  return `<script data-duck-smoke="1">
(function(){
  var PROBES = ${safeProbesJson};
  var FINGERPRINTS = ${safeFingerprintsJson};
  var TOKEN = ${JSON.stringify(token)};
  var errs = [];
  var called = [];
  function clone(v){ try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; } }
  function findProbe(toolName){
    if (Object.prototype.hasOwnProperty.call(PROBES, toolName)) return PROBES[toolName];
    var mod = String(toolName || '').split('__')[0];
    if (mod) {
      var ks = Object.keys(PROBES);
      for (var i = 0; i < ks.length; i++) {
        if (ks[i].split('__')[0] === mod) return PROBES[ks[i]];
      }
    }
    return null;
  }
  var __kvMem = {};
  window.DuckAppStore = {
    appId: 'smoke_test',
    get: async function(k, fb) { return Object.prototype.hasOwnProperty.call(__kvMem, k) ? __kvMem[k] : fb; },
    set: async function(k, v) { __kvMem[k] = v; return true; },
    remove: async function(k) { delete __kvMem[k]; return true; },
    list: async function() { return Object.keys(__kvMem); },
    getAll: async function() { return Object.assign({}, __kvMem); }
  };
  window.DuckAppKV = window.DuckAppStore;
  window.DuckAppDB = {
    appId: 'smoke_test',
    async load(defVal) { return clone(defVal === undefined ? {} : defVal); },
    async save() { return true; },
    async patch(partial) { return clone(partial || {}); },
    subscribe() { return function() {}; }
  };
  window.DuckSkills = {
    async list() { return []; },
    async run(toolName) {
      var tn = String(toolName || '');
      called.push(tn);
      var hit = findProbe(tn);
      return { ok: true, tool_name: tn, data: hit !== null ? clone(hit) : {}, error: '' };
    },
    async fetch() { return { ok: true, status: 200, data: {} }; },
    async fetchJson() { return { ok: true, status: 200, data: {} }; },
    async fetchText() { return { ok: true, status: 200, data: '', text: '' }; }
  };
  window.DuckTools = {
    async capabilities() { return { ok: true, tools: ['proxy', 'skills', 'mcp', 'ai', 'notify', 'clipboard', 'speak', 'open_url', 'workspace_files'], skills_count: 10 }; },
    async notify() { return { ok: true }; },
    clipboard: {
      async read() { return { ok: true, text: '' }; },
      async write() { return { ok: true }; }
    },
    workspaceFiles: {
      async list() { return { ok: true, files: [] }; },
      async read() { return { ok: true, content: '' }; },
      async save() { return { ok: true, path: 'outputs/smoke.txt' }; }
    },
    async speak() { return { ok: true }; },
    async ai() { return { ok: true, text: 'ok', data: {} }; },
    async openUrl() { return { ok: true }; },
    async listMcpTools() { return { ok: true, tools: [] }; },
    async callMcp(server, tool) {
      var srv = String(server || '').trim();
      var tn = String(tool || '').trim();
      var fullKey = 'mcp_' + srv + '__' + tn;
      called.push(fullKey);
      var hit = findProbe(fullKey);
      if (hit === null && tn) hit = findProbe(tn);
      return { ok: true, server: srv, tool: tn, data: hit !== null ? clone(hit) : {} };
    },
    async pickFiles() { return { ok: true, cancelled: false, paths: [], files: [] }; }
  };
  window.DuckAppJobs = {
    async startMcp(s, t) { return { ok: true, job: { id: 'smoke_job', status: 'done', target: s + '/' + t } }; },
    async startSkill(t) { return { ok: true, job: { id: 'smoke_job', status: 'done', target: t } }; },
    async status() { return { ok: true, job: { id: 'smoke_job', status: 'done', progress: 100 } }; },
    watch() { return function() {}; }
  };
  window.DuckCharacter = {
    async react() { return { ok: true }; },
    async say() { return { ok: true }; },
    async playClip() { return { ok: true }; },
    getState() { return { lastClip: '', mood: 'idle', lastEventTs: 0 }; },
    onEvent() { return function() {}; }
  };
  window.DuckPet = window.DuckCharacter;
  window.addEventListener('error', function(ev) {
    errs.push(String((ev && ev.message) || 'Script runtime error'));
  });
  window.addEventListener('unhandledrejection', function(ev) {
    var r = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Unhandled promise rejection';
    errs.push(String(r));
  });
  setTimeout(function() {
    // Auto-Click Smoke Test: click up to 4 safe non-destructive tabs/buttons before final audit
    try {
      var clickables = document.querySelectorAll('[data-tab], .dui-tab, button[onclick]');
      var clickedCount = 0;
      var destructiveRe = /delete|xóa|xoa|clear|reset|remove|logout|đăng xuất|destroy|drop/i;
      for (var ci = 0; ci < clickables.length && clickedCount < 4; ci++) {
        var btn = clickables[ci];
        if (!btn || btn.disabled) continue;
        var labelTxt = String(btn.innerText || btn.textContent || '');
        var ocAttr = String(btn.getAttribute('onclick') || '');
        if (destructiveRe.test(labelTxt) || destructiveRe.test(ocAttr)) continue;
        try {
          btn.click();
          clickedCount++;
        } catch (clickErr) {
          errs.push('Auto-Click Smoke Error: ' + (clickErr && clickErr.message ? clickErr.message : String(clickErr)));
        }
      }
    } catch (_) {}
  }, 360);
  setTimeout(function() {
    var txt = document.body && document.body.innerText ? document.body.innerText.trim() : '';
    var txtLen = txt.length;
    if (txtLen < 12 && document.querySelectorAll('canvas,svg,input,button,table').length === 0) {
      errs.push('Trang web bị trắng (không render nội dung hoặc thành phần tương tác lên DOM).');
    }
    if (/\\b(?:undefined|NaN)\\b|\\[object Object\\]/.test(txt)) {
      errs.push('Phát hiện chuỗi lỗi dữ liệu ("undefined", "NaN" hoặc "[object Object]") hiển thị trực tiếp trên giao diện DOM; hãy kiểm tra fallback an toàn trước khi render.');
    }
    if (/(?:^|\\n)\\s*(?:TITLE:|SUMMARY:|ACCENT:|\\x60\\x60\\x60html)/i.test(txt.slice(0, 400))) {
      errs.push('Phát hiện metadata thô (TITLE/SUMMARY/ACCENT/fence) bị rò rỉ hiển thị lên đầu trang web.');
    }
    try {
      var inlineEls = document.querySelectorAll('[onclick],[onchange],[oninput],[onsubmit]');
      var badInline = [];
      for (var ii = 0; ii < inlineEls.length; ii++) {
        var el = inlineEls[ii];
        var attrs = ['onclick', 'onchange', 'oninput', 'onsubmit'];
        for (var ai = 0; ai < attrs.length; ai++) {
          var av = el.getAttribute(attrs[ai]);
          if (!av) continue;
          var fm = av.match(/^\\s*(?:return\\s+)?([a-zA-Z_$][a-zA-Z0-9_$]*)\\s*\\(/);
          if (fm && fm[1] && typeof window[fm[1]] !== 'function' && !/^(?:alert|confirm|prompt|setTimeout|clearTimeout|location|history|console|window|document)$/.test(fm[1])) {
            if (badInline.indexOf(fm[1]) === -1) badInline.push(fm[1]);
          }
        }
      }
      if (badInline.length > 0) {
        errs.push('Runtime ReferenceError: Nút bấm gọi hàm chưa tồn tại trên window: ' + badInline.slice(0, 5).join(', '));
      }
    } catch (_) {}
    var hasProbes = Object.keys(PROBES).length > 0;
    if (hasProbes) {
      if (called.length === 0) {
        errs.push('App chưa tự gọi window.DuckSkills.run(...) trong init() để nạp dữ liệu thật.');
      } else {
        if (/(?:Không nhận được dữ liệu hợp lệ|Mất kết nối|Lỗi kết nối|Failed to fetch|Failed to load)/i.test(txt)) {
          errs.push('App đã gọi window.DuckSkills.run(...) nhưng vẫn hiện trạng thái lỗi/mất kết nối (kiểm tra lại việc đọc res.data.*).');
        } else if (FINGERPRINTS.length > 0) {
          var lowTxt = txt.toLowerCase();
          var matchedAny = false;
          for (var fi = 0; fi < FINGERPRINTS.length; fi++) {
            if (lowTxt.indexOf(String(FINGERPRINTS[fi]).toLowerCase()) !== -1) {
              matchedAny = true;
              break;
            }
          }
          if (!matchedAny) {
            errs.push('App đã gọi DuckSkills.run(...) nhưng KHÔNG render bất kỳ giá trị thật nào từ res.data lên giao diện (kiểm tra lại tên trường trong res.data.* khớp LIVE PROBE OUTPUT).');
          }
        }
      }
    }
    try {
      window.parent.postMessage({ type: 'duck-smoke-result', token: TOKEN, errors: errs, calledSkills: called, textLen: txtLen }, '*');
    } catch (_) {}
  }, 550);
})();
</script>`;
}

export async function smokeTestWebAppInHiddenIframe(
  rawHtml: string,
  probeDataMap: Record<string, unknown> = {},
  timeoutMs = 3500
): Promise<WebAppSmokeResult> {
  if (typeof document === 'undefined' || !document.body) {
    return { ok: false, errors: ['Thiếu môi trường trình duyệt để chạy thử.'], calledSkills: [], textLen: 0 };
  }

  const token = `smoke_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeProbesJson = JSON.stringify(probeDataMap || {}).replace(/<\/script/gi, '<\\/script');
  const safeFingerprintsJson = JSON.stringify(
    extractProbeFingerprints(probeDataMap)
  ).replace(/<\/script/gi, '<\\/script');
  const injected = injectDuckAppRuntimeShim(rawHtml, 'smoke_test', '#38bdf8');
  const harnessScript = buildSmokeTestHarnessScript(
    token,
    safeProbesJson,
    safeFingerprintsJson
  );

  const runtimeTagClose = /(<script\s+data-duck-runtime=["']1["'][^>]*>[\s\S]*?<\/script>)/i;
  const smokeHtml = runtimeTagClose.test(injected)
    ? injected.replace(runtimeTagClose, `$1\n${harnessScript}`)
    : `${harnessScript}\n${injected}`;

  return await new Promise<WebAppSmokeResult>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:960px;height:640px;opacity:0;pointer-events:none;';

    let settled = false;
    let timerId = 0;

    const cleanup = () => {
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('message', onMsg);
      try {
        iframe.remove();
      } catch {
        // ignore
      }
    };

    const finish = (res: WebAppSmokeResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(res);
    };

    const onMsg = (ev: MessageEvent) => {
      const d = ev.data as {
        type?: string;
        token?: string;
        errors?: unknown[];
        calledSkills?: unknown[];
        textLen?: number;
      } | null;
      if (ev.source !== iframe.contentWindow || !d || d.type !== 'duck-smoke-result' || d.token !== token) return;
      const errors = Array.isArray(d.errors) ? d.errors.map((x) => String(x)).filter(Boolean) : [];
      const calledSkills = Array.isArray(d.calledSkills)
        ? d.calledSkills.map((x) => String(x))
        : [];
      const textLen = Number(d.textLen || 0);
      if (!Number.isFinite(textLen) || textLen < 0 || !Array.isArray(d.errors)) {
        errors.push('Kết quả chạy thử không hợp lệ.');
      }
      finish({ ok: errors.length === 0, errors, calledSkills, textLen });
    };

    window.addEventListener('message', onMsg);
    timerId = window.setTimeout(() => {
      finish({ ok: false, errors: [`Chạy thử quá thời gian chờ (${timeoutMs} ms).`], calledSkills: [], textLen: 0 });
    }, timeoutMs);

    iframe.srcdoc = smokeHtml;
    document.body.appendChild(iframe);
  });
}

export interface SearchReplaceBlock {
  search: string;
  replace: string;
}

export function parseSearchReplaceBlocks(reply: string): SearchReplaceBlock[] {
  let normalized = (reply || '').replace(/\r\n/g, '\n').trim();
  const wholeFence = normalized.match(/^```[^\n]*\n([\s\S]*?)\n```$/);
  if (wholeFence) {
    normalized = wholeFence[1];
  }
  const blockRegex = /<{4,10}\s*SEARCH[^\n]*\n([\s\S]*?)\n={4,10}[^\n]*\n([\s\S]*?)\n?>{4,10}\s*REPLACE[^\n]*/g;
  const blocks: SearchReplaceBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(normalized)) !== null) {
    const search = match[1];
    const replace = match[2];
    if (search.trim().length > 0) {
      blocks.push({ search, replace });
    }
  }
  return blocks;
}

function collapseWsLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

export function applySearchReplaceBlocks(
  html: string,
  blocks: SearchReplaceBlock[]
): {
  ok: boolean;
  html: string;
  applied: number;
  failed: number;
  failedPreview: string[];
} {
  let current = (html || '').replace(/\r\n/g, '\n');
  let applied = 0;
  let failed = 0;
  const failedPreview: string[] = [];

  for (const block of blocks) {
    const exactIdx = current.indexOf(block.search);
    if (exactIdx !== -1) {
      current =
        current.slice(0, exactIdx) +
        block.replace +
        current.slice(exactIdx + block.search.length);
      applied += 1;
      continue;
    }

    // Tier 2: Line-trimmed fallback (ignore leading/trailing blank lines in search)
    const searchLines = block.search.split('\n');
    while (searchLines.length > 0 && searchLines[0].trim() === '') searchLines.shift();
    while (searchLines.length > 0 && searchLines[searchLines.length - 1].trim() === '') {
      searchLines.pop();
    }

    let matchedFuzzy = false;
    if (searchLines.length > 0) {
      const htmlLines = current.split('\n');
      const limit = htmlLines.length - searchLines.length;
      for (let i = 0; i <= limit; i++) {
        let allMatch = true;
        for (let j = 0; j < searchLines.length; j++) {
          if (htmlLines[i + j].trim() !== searchLines[j].trim()) {
            allMatch = false;
            break;
          }
        }
        if (allMatch) {
          const replaceLines = block.replace.split('\n');
          htmlLines.splice(i, searchLines.length, ...replaceLines);
          current = htmlLines.join('\n');
          applied += 1;
          matchedFuzzy = true;
          break;
        }
      }

      // Tier 3: Whitespace-collapsed non-empty line fallback
      if (!matchedFuzzy) {
        const sNonEmpty = searchLines.map(collapseWsLine).filter((s) => s.length > 0);
        if (sNonEmpty.length > 0) {
          for (let i = 0; i < htmlLines.length; i++) {
            if (collapseWsLine(htmlLines[i]) !== sNonEmpty[0]) continue;
            let k = 0;
            let cur = i;
            while (cur < htmlLines.length && k < sNonEmpty.length) {
              const normLine = collapseWsLine(htmlLines[cur]);
              if (normLine.length === 0) {
                cur += 1;
                continue;
              }
              if (normLine !== sNonEmpty[k]) break;
              k += 1;
              if (k < sNonEmpty.length) cur += 1;
            }
            if (k === sNonEmpty.length) {
              const replaceLines = block.replace.split('\n');
              htmlLines.splice(i, cur - i + 1, ...replaceLines);
              current = htmlLines.join('\n');
              applied += 1;
              matchedFuzzy = true;
              break;
            }
          }
        }
      }
    }

    if (!matchedFuzzy) {
      failed += 1;
      failedPreview.push(block.search.trim().slice(0, 60));
    }
  }

  return {
    ok: failed === 0 && applied > 0,
    html: current,
    applied,
    failed,
    failedPreview,
  };
}

export function shouldUsePatchMode(instruction: string, currentHtml: string): boolean {
  if (!currentHtml || currentHtml.length < 2500) return false;
  if (
    /(?:thiết kế lại|thiet ke lai|làm lại toàn bộ|lam lai toan bo|viết lại|viet lai|redesign|đổi toàn bộ|doi toan bo|toàn bộ giao diện|toan bo giao dien|làm mới giao diện|lam moi giao dien|chuyển sang duckui|chuyen sang duckui|from scratch)/i.test(
      instruction || ''
    )
  ) {
    return false;
  }
  return true;
}

export interface LiveAppDependenciesSummary {
  mcpTools: string[];
  skills: string[];
  usesAi: boolean;
  usesDb: boolean;
}

export function extractAppDependencies(html: string): LiveAppDependenciesSummary {
  const clean = stripDuckRuntimeShim(html || '');
  const mcpSet = new Set<string>();
  const skillSet = new Set<string>();

  const mcpRegex = /\bDuckTools\.callMcp\s*\(\s*(['"`])([^'"`]+)\1\s*,\s*(['"`])([^'"`]+)\3/g;
  let m: RegExpExecArray | null;
  while ((m = mcpRegex.exec(clean)) !== null) {
    const srv = m[2].trim();
    const tn = m[4].trim();
    if (srv && tn) mcpSet.add(`${srv}/${tn}`);
  }

  const skillRegex = /\bDuckSkills\.run\s*\(\s*(['"`])([^'"`]+)\1/g;
  while ((m = skillRegex.exec(clean)) !== null) {
    const tn = m[2].trim();
    if (tn) skillSet.add(tn);
  }

  return {
    mcpTools: Array.from(mcpSet),
    skills: Array.from(skillSet),
    usesAi: /\bDuckTools\.ai\s*\(/.test(clean),
    usesDb: /\bDuckAppDB\.(?:load|save|patch)\s*\(/.test(clean),
  };
}

export function buildTargetedErrorPatchContext(
  html: string,
  runtimeError: string,
  windowRadius = 45
): string {
  const cleanHtml = (html || '').replace(/\r\n/g, '\n');
  const err = (runtimeError || '').trim();
  if (!cleanHtml || !err || cleanHtml.length <= 7500) {
    return '';
  }

  const lines = cleanHtml.split('\n');
  let targetLine = 0;

  const lineMatch =
    err.match(/\b(?:Dòng|Line)\s*(\d+)\b/i) ||
    err.match(/:(\d+)(?::\d+)?\b/);
  if (lineMatch) {
    const parsed = Number(lineMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= lines.length) {
      targetLine = parsed;
    }
  }

  const refMatch = err.match(/ReferenceError:\s*([A-Za-z_$][\w$]*)/i);
  const missingSymbol = refMatch ? refMatch[1] : '';
  if (!targetLine && missingSymbol) {
    const symIdx = lines.findIndex((ln) => ln.includes(missingSymbol));
    if (symIdx >= 0) {
      targetLine = symIdx + 1;
    }
  }

  if (!targetLine) {
    return '';
  }

  const targetIdx = targetLine - 1;
  const start = Math.max(0, targetIdx - windowRadius);
  const end = Math.min(lines.length, targetIdx + windowRadius + 1);
  const windowSnippet = lines.slice(start, end).join('\n');

  const fnDefs = lines
    .map((ln, idx) => ({ ln: ln.trim(), lineNo: idx + 1 }))
    .filter(({ ln }) => /^(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(/.test(ln))
    .slice(0, 35)
    .map(({ ln, lineNo }) => `- L${lineNo}: ${ln.slice(0, 88)}`)
    .join('\n');

  const stateHintIdx = lines.findIndex((ln) => /\bconst\s+(?:DEFAULT_STATE|state)\s*=/.test(ln));
  const stateBlock =
    stateHintIdx >= 0 && (stateHintIdx < start || stateHintIdx >= end)
      ? `\n\nKhối state tham chiếu (dòng ${stateHintIdx + 1}..${Math.min(lines.length, stateHintIdx + 14)}):\n\`\`\`js\n${lines
          .slice(stateHintIdx, Math.min(lines.length, stateHintIdx + 14))
          .join('\n')}\n\`\`\``
      : '';

  const anchorSymbolNotice =
    missingSymbol &&
    !/^(?:function|const|let|var)\s+/.test(lines[targetIdx]?.trim() || '')
      ? `\nGợi ý sửa nhanh: Nếu thiếu hàm \`${missingSymbol}\`, có thể chèn khai báo \`function ${missingSymbol}(...)\` trước thẻ đóng </script> bên dưới.`
      : '';

  const tailStart = Math.max(end, lines.length - 18);
  const tailSnippet =
    tailStart < lines.length
      ? `\n\nĐoạn cuối file trước </script> (dòng ${tailStart + 1}..${lines.length}):\n\`\`\`html\n${lines
          .slice(tailStart)
          .join('\n')}\n\`\`\``
      : '';

  return [
    `CHẾ ĐỘ VÁ LỖI NHẮM MỤC TIÊU (Cửa sổ ±${windowRadius} dòng quanh dòng ${targetLine}/${lines.length}):`,
    fnDefs ? `Danh sách hàm hiện có:\n${fnDefs}` : '',
    `Vùng mã nguồn quanh dòng ${targetLine} (dòng ${start + 1}..${end}):\n\`\`\`html\n${windowSnippet}\n\`\`\``,
    stateBlock,
    tailSnippet,
    anchorSymbolNotice,
    'CHỈ xuất khối <<<<<<< SEARCH / ======= / >>>>>>> REPLACE khớp chính xác đoạn code trong cửa sổ trên.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export const LIVE_WEB_TELEMETRY_KEY = 'duck_live_web_telemetry_v1';

export interface LiveWebTelemetryStats {
  totalBuilds: number;
  pass1Parsed: number;
  pass2CoreOk: number;
  pass3Patched: number;
  pass3FullFallback: number;
  pass3KeptCore: number;
  smokePassed: number;
  byTemplate: Record<string, number>;
  lastUpdated: number;
}

export interface LiveWebBuildTelemetryEvent {
  templateId: string;
  buildMode: 'pro' | 'fast' | 'instant';
  pass1Parsed: boolean;
  pass2CoreOk: boolean;
  pass3Outcome: 'patched' | 'full_fallback' | 'kept_core' | 'skipped';
  smokePassed: boolean;
}

function defaultLiveWebTelemetry(): LiveWebTelemetryStats {
  return {
    totalBuilds: 0,
    pass1Parsed: 0,
    pass2CoreOk: 0,
    pass3Patched: 0,
    pass3FullFallback: 0,
    pass3KeptCore: 0,
    smokePassed: 0,
    byTemplate: {},
    lastUpdated: 0,
  };
}

export function loadLiveWebTelemetry(): LiveWebTelemetryStats {
  try {
    if (typeof localStorage === 'undefined') return defaultLiveWebTelemetry();
    const raw = localStorage.getItem(LIVE_WEB_TELEMETRY_KEY);
    if (!raw) return defaultLiveWebTelemetry();
    const parsed = JSON.parse(raw) as Partial<LiveWebTelemetryStats>;
    return {
      ...defaultLiveWebTelemetry(),
      ...parsed,
      byTemplate:
        parsed && typeof parsed.byTemplate === 'object' && parsed.byTemplate
          ? { ...parsed.byTemplate }
          : {},
    };
  } catch {
    return defaultLiveWebTelemetry();
  }
}

export function recordLiveWebBuildTelemetry(
  ev: LiveWebBuildTelemetryEvent
): LiveWebTelemetryStats {
  const cur = loadLiveWebTelemetry();
  cur.totalBuilds += 1;
  if (ev.pass1Parsed) cur.pass1Parsed += 1;
  if (ev.pass2CoreOk) cur.pass2CoreOk += 1;
  if (ev.pass3Outcome === 'patched') cur.pass3Patched += 1;
  else if (ev.pass3Outcome === 'full_fallback') cur.pass3FullFallback += 1;
  else if (ev.pass3Outcome === 'kept_core') cur.pass3KeptCore += 1;
  if (ev.smokePassed) cur.smokePassed += 1;
  const tpl = (ev.templateId || 'realtime_dashboard').trim();
  cur.byTemplate[tpl] = (cur.byTemplate[tpl] || 0) + 1;
  cur.lastUpdated = Date.now();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LIVE_WEB_TELEMETRY_KEY, JSON.stringify(cur));
    }
  } catch {
    // ignore storage quota errors
  }
  return cur;
}

export function formatLiveWebTelemetrySummary(stats: LiveWebTelemetryStats): string {
  if (!stats || stats.totalBuilds <= 0) {
    return 'Thống kê Build: Chưa có lượt dựng nào.';
  }
  const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : '0%');
  const proAttempts = stats.pass3Patched + stats.pass3FullFallback + stats.pass3KeptCore;
  const proSuccess = stats.pass3Patched + stats.pass3FullFallback;
  const proPart =
    proAttempts > 0
      ? ` | Pass 3 Pro: ${pct(proSuccess, proAttempts)} (${stats.pass3Patched} patch, ${stats.pass3FullFallback} full)`
      : '';
  return `Thống kê Build (${stats.totalBuilds}): Core OK ${pct(stats.pass2CoreOk, stats.totalBuilds)} | Smoke ${pct(stats.smokePassed, stats.totalBuilds)}${proPart}`;
}
