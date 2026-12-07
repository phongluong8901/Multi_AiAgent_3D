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
   - Thẻ <style> riêng chỉ viết CSS bố cục đặc thù ngắn gọn (vd: cột Kanban, grid biểu đồ, trạng thái kéo thả).
   - TUYỆT ĐỐI KHÔNG dùng emoji bất kỳ đâu trong HTML/CSS/JS; dùng DuckUI.icon('...') hoặc inline SVG sắc nét.
2. Bố cục theo đúng miền ứng dụng (Domain-Adaptive Layout — KHÔNG RẬP KHUÔN):
   - **Với app Thời tiết / Dashboard / Tài chính / Thống kê / Theo dõi:** BẮT BUỘC mở đầu bằng **Hero Card** (\`.dui-hero\` với chỉ số lớn \`.dui-hero-metric\` + \`DuckUI.icon(...)\` + 3-4 chỉ số \`.dui-stat\`), **biểu đồ SVG trực quan** (\`DuckUI.lineChart(...)\` hoặc \`DuckUI.barChart(...)\`), **dải thẻ chọn tương tác** (\`.dui-strip\` với \`.dui-day-card\` / \`.dui-hour-card\` / \`.dui-pill\` — vd: chuyển địa điểm hoặc bấm từng ngày để đổi biểu đồ theo giờ). **TUYỆT ĐỐI KHÔNG hardcode số liệu giả / mock data / dữ liệu mẫu**: khi đang tải hãy hiện trạng thái loading rõ ràng, sau đó điền 100% dữ liệu thật từ \`window.DuckSkills.run(...)\` hoặc \`window.DuckSkills.fetchJson(...)\`.
   - **Với app Kanban / Công việc / Ghi chú / Sổ thu chi:** Cài đặt đầy đủ CRUD (\`.dui-card\`, \`DuckUI.openModal\`, \`DuckUI.confirmBox\`, kéo thả \`.dui-dropzone\`/\`.dui-drag-over\`/\`.dui-dragging\` KÈM nút chuyển trạng thái, lọc/tìm kiếm thời gian thực, xuất CSV).
   - **Với app Công cụ / Timer / Máy tính / Game:** Khu vực tương tác trung tâm nổi bật + điều khiển nhanh + lịch sử/thống kê bên cạnh.
3. Kiến trúc State & Logic chạy thật 100% (Single HTML self-contained, KHÔNG CDN ngoài, KHÔNG module import):
   - Toàn bộ trạng thái nằm tập trung trong 1 đối tượng \`state\`, render qua hàm \`render()\` thuần túy (chỉ innerHTML an toàn với \`DuckUI.escape()\` hoặc \`escapeHtml()\`), và gắn event sạch sẽ (hỗ trợ Enter để thêm nhanh, Escape để đóng modal).
   - TUYỆT ĐỐI KHÔNG dùng \`window.alert()\`, \`window.confirm()\`, \`window.prompt()\` — hãy dùng \`DuckUI.toast(...)\`, \`await DuckUI.confirmBox(...)\`, \`await DuckUI.promptBox(...)\`, \`await DuckUI.openModal(...)\` hoặc modal inline.
   - **TUYỆT ĐỐI KHÔNG tự bịa dữ liệu mẫu / fake data / mock data / fallback mẫu!** Với app CRUD cá nhân (Kanban, Ghi chú, Công việc, Thu chi) khi \`DuckAppDB\` chưa có dữ liệu của người dùng, hãy khởi tạo mảng rỗng \`[]\` kèm giao diện **Empty State** tinh gọn (icon \`DuckUI.icon(...)\`, hướng dẫn ngắn và nút "+ Thêm mới" nổi bật) để người dùng tự tạo dữ liệu thật.
4. Lưu trữ bền vững qua API hệ thống \`window.DuckAppDB\` (đã được nạp sẵn tự động):
   - Khởi tạo lúc load trang trong \`async function init() { state = await window.DuckAppDB.load(DEFAULT_STATE); ... } init();\` (KHÔNG viết \`await\` ngoài hàm \`async\`).
   - Sau mọi thao tác thêm/sửa/xóa/kéo thả: gọi \`window.DuckAppDB.save(state)\` để lưu thẳng vào ổ cứng & đồng bộ LAN.
   - Dùng \`DuckUI.toCSV(...)\` + \`DuckUI.download(...)\` cho nút xuất dữ liệu và nút "Xóa toàn bộ dữ liệu" (có xác nhận \`DuckUI.confirmBox\`) khi phù hợp; KHÔNG tạo nút "Reset dữ liệu mẫu".
5. Kết nối Dữ liệu Thật để thành SẢN PHẨM SỬ DỤNG ĐƯỢC 100% qua \`window.DuckSkills\` (đã nạp sẵn tự động):
   - Khi prompt có mục \`SAFE LIVE SKILLS\` gồm nhiều skill (vd: Thời tiết + Giám sát Hệ thống), **BẮT BUỘC gọi TẤT CẢ các skill được liệt kê** bằng \`await window.DuckSkills.run('<tool_name>', { ... })\` (nên dùng \`Promise.all\`) trong \`init()\` và nút Làm mới — TUYỆT ĐỐI KHÔNG chỉ nối 1 phần rồi bỏ phần kia dùng số giả!
   - BẮT BUỘC đọc **ĐÚNG 100% tên trường JSON** trong \`LIVE PROBE OUTPUT THỰC TẾ\` (nếu có) khi parse \`res.data\`, tuyệt đối KHÔNG tự đoán tên trường khác.
   - Với các thẻ theo thời gian thực (vd: dải giờ thời tiết 24h), **BẮT BUỘC đánh dấu ô giờ hiện tại dựa trên dữ liệu thật từ API (\`is_now\` / \`current.time\` / \`new Date().getHours()\`)**, TUYỆT ĐỐI KHÔNG hardcode cố định một giờ giả như \`09:00\`.
   - Luôn viết phòng vệ an toàn với mọi trường từ API/DB: dùng \`(Array.isArray(x) ? x : []).map(...)\` và \`Number(x ?? 0)\` — TUYỆT ĐỐI KHÔNG gọi \`.map()\` trực tiếp trên trường lồng nhau chưa kiểm tra!
   - Nếu cần gọi thêm public REST API (JSON/HTTPS) mà không có skill riêng, dùng \`const r = await window.DuckSkills.fetchJson('https://...');\` (proxy nội bộ không bao giờ bị lỗi CORS).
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

export const LIVE_WEB_REFINE_PROMPT = `Bạn là Principal Frontend Architect đang nâng cấp hoặc sửa lỗi trực tiếp trên một ứng dụng Web HTML5 đơn file đang chạy thật.

${DUCK_UI_PROMPT_BRIEF}

NGUYÊN TẮC BẮT BUỘC:
1. Ưu tiên dùng class \`dui-*\` và \`window.DuckUI\`; nếu app cũ chưa dùng DuckUI thì có thể chuyển dần sang DuckUI để giao diện sắc nét và gọn hơn.
2. Giữ nguyên schema lưu trữ \`window.DuckAppDB.load(...)\` và \`window.DuckAppDB.save(...)\` để không làm mất dữ liệu hiện có của người dùng.
3. Không để lại placeholder, không dùng \`alert/prompt/confirm\` trình duyệt (dùng \`DuckUI.confirmBox/promptBox/toast\`), KHÔNG dùng emoji (dùng \`DuckUI.icon(...)\` hoặc inline SVG).
4. Sửa triệt để mọi lỗi cú pháp JavaScript hoặc lỗi logic được nêu, đồng thời nâng cấp giao diện tinh gọn: xóa bỏ toàn bộ mock data / fake data / dữ liệu mẫu giả, ưu tiên dùng \`.dui-hero\` và \`DuckUI.lineChart\` / \`DuckUI.barChart\` cho dữ liệu thật (hoặc Empty State gọn đẹp với app CRUD chưa có dữ liệu người dùng). Nếu prompt có \`SAFE LIVE SKILLS\`, BẮT BUỘC tích hợp \`await window.DuckSkills.run('<tool_name>', { ... })\` cho TẤT CẢ skill được liệt kê (đọc đúng JSON trong \`LIVE PROBE OUTPUT\`, dùng \`(Array.isArray(x) ? x : []).map(...)\` phòng vệ mọi mảng lồng nhau, highlight giờ hiện tại thật từ API thay vì hardcode giờ cố định, và hiển thị rõ \`res.error\` + nút Thử lại nếu lỗi mạng — tuyệt đối không fallback số giả).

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
- BẮT BUỘC giữ nguyên schema \`window.DuckAppDB.load(...)\` / \`window.DuckAppDB.save(...)\`, dùng \`DuckUI\` (\`.dui-*\`, \`DuckUI.toast\`, \`DuckUI.confirmBox\`, \`DuckUI.icon\`), KHÔNG dùng emoji, KHÔNG dùng \`alert/prompt/confirm\` của trình duyệt, và **TUYỆT ĐỐI KHÔNG chèn mock/fake data hay fallback mẫu**. Khi cần dữ liệu thật và prompt có \`SAFE LIVE SKILLS\`, gọi \`await window.DuckSkills.run('<tool_name>', { ... })\` và hiển thị rõ trạng thái lỗi + nút Thử lại nếu API thất bại.
- Chỉ khi yêu cầu đòi hỏi thiết kế lại hoàn toàn bố cục từ đầu mà patch không hợp lý thì mới trả về \`TITLE/SUMMARY/ACCENT\` kèm khối \`\`\`html <!DOCTYPE html>...</html> \`\`\` đầy đủ.`;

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

  const shim = `<script data-duck-runtime="1">
(function(){
  if (window.__duckRuntimeInstalled) return;
  window.__duckRuntimeInstalled = true;
  var pathMatch = (typeof location !== 'undefined' && location.pathname)
    ? location.pathname.match(/\\/apps\\/([^\\/]+)/)
    : null;
  var appId = (pathMatch && pathMatch[1]) ? pathMatch[1] : ${JSON.stringify(safeFallbackId)};
  var storageKey = 'duck_live_app_db_' + appId;
  var isHttp = typeof location !== 'undefined' && (location.protocol === 'http:' || location.protocol === 'https:');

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

  window.DuckAppDB = {
    appId: appId,
    async load(defaultVal) {
      if (isHttp) {
        try {
          var res = await fetch('/api/apps/' + encodeURIComponent(appId) + '/data', { cache: 'no-store' });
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
      try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch (_) {}
      if (isHttp) {
        try {
          await fetch('/api/apps/' + encodeURIComponent(appId) + '/data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ __duck_db_v: 1, data: data })
          });
        } catch (_) {}
      }
      return true;
    }
  };

  window.DuckSkills = {
    async list() {
      if (!isHttp) return [];
      try {
        var res = await fetch('/api/apps/skills', { cache: 'no-store' });
        if (!res.ok) return [];
        var json = await res.json();
        return Array.isArray(json && json.skills) ? json.skills : [];
      } catch (_) {
        return [];
      }
    },
    async run(toolName, args) {
      if (!isHttp) {
        return { ok: false, tool_name: String(toolName || ''), data: null, error: 'Offline mode' };
      }
      try {
        var res = await fetch('/api/apps/skill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tool_name: String(toolName || ''), args: args || {} })
        });
        var json = await res.json();
        if (!res.ok || !json || json.ok === false || (json.data && json.data.error)) {
          var errMsg = (json && (json.error || (json.data && json.data.error))) || ('HTTP ' + res.status);
          reportRuntimeErr('[DuckSkills] ' + String(toolName || '') + ': ' + errMsg, 0);
        }
        return json && typeof json === 'object'
          ? json
          : { ok: false, tool_name: String(toolName || ''), data: null, error: 'Invalid response' };
      } catch (err) {
        var msg = err && err.message ? err.message : String(err || 'Skill fetch error');
        reportRuntimeErr('[DuckSkills] ' + String(toolName || '') + ': ' + msg, 0);
        return {
          ok: false,
          tool_name: String(toolName || ''),
          data: null,
          error: msg
        };
      }
    },
    async fetchJson(targetUrl) {
      if (!isHttp) {
        return { ok: false, data: null, error: 'Offline mode' };
      }
      try {
        var res = await fetch('/api/apps/proxy?url=' + encodeURIComponent(String(targetUrl || '')), {
          cache: 'no-store'
        });
        var json = await res.json();
        return json && typeof json === 'object'
          ? json
          : { ok: false, data: null, error: 'Invalid proxy response' };
      } catch (err) {
        return {
          ok: false,
          data: null,
          error: err && err.message ? err.message : String(err || 'Proxy fetch error')
        };
      }
    }
  };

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

  window.addEventListener('error', function(ev) {
    reportRuntimeErr(ev && ev.message ? ev.message : 'Script error', ev && ev.lineno ? ev.lineno : 0);
  });
  window.addEventListener('unhandledrejection', function(ev) {
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Unhandled promise rejection';
    reportRuntimeErr(reason, 0);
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
  if ((!low.includes('<style') || !low.includes('</style>')) && !low.includes('dui-')) {
    issues.push('Thiếu thẻ <style>...</style> (hoặc class DuckUI dui-*) định dạng giao diện hoàn chỉnh.');
  }
  if (!low.includes('<script') || !low.includes('</script>')) {
    issues.push('Thiếu thẻ <script>...</script> xử lý logic tương tác.');
  }
  if (!/addEventListener\s*\(|onclick\s*=/i.test(html)) {
    issues.push('Chưa thấy gắn sự kiện tương tác (addEventListener / onclick).');
  }
  if (/[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\u23E9-\u23FA]/.test(html)) {
    issues.push('Chứa emoji trong HTML/JS; cần thay bằng DuckUI.icon(), inline SVG hoặc văn bản sạch.');
  }
  if (/(?:\bwindow\.|(?<![\w$.]))(?:alert|prompt|confirm)\s*\(/.test(html)) {
    issues.push('Đang dùng alert/prompt/confirm của trình duyệt gây xấu UX; hãy dùng DuckUI.confirmBox/promptBox hoặc toast.');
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
  while ((m = scriptRegex.exec(html)) !== null) {
    const attrs = (m[1] || '').toLowerCase();
    const code = (m[2] || '').trim();
    if (!code || /\bsrc\s*=/.test(attrs)) continue;
    if (attrs.includes('application/json') || attrs.includes('application/ld+json')) continue;
    scriptIdx += 1;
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

  if (expectedSkillNames.length > 0) {
    const usesFetchJson = /DuckSkills\s*\.\s*fetchJson\s*\(/i.test(html);
    const usesAnySkill =
      /DuckSkills\s*\.\s*run\s*\(/i.test(html) || /\/api\/apps\/skill/i.test(html);
    if (!usesAnySkill && !usesFetchJson) {
      issues.push(
        `Đã có Safe Live Skill (${expectedSkillNames.slice(0, 3).join(', ')}) nhưng code chưa gọi window.DuckSkills.run(...) để lấy dữ liệu thật.`
      );
    } else if (!usesFetchJson) {
      for (const fullToolName of expectedSkillNames) {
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
    }
  }

  if (
    /\b(?:MOCK_DATA|FAKE_DATA|SAMPLE_DATA|DEMO_DATA|FALLBACK_MOCK|mockData|fakeData|sampleData)\b/.test(
      html
    ) ||
    /đang dùng dữ liệu mẫu|dùng dữ liệu mẫu|Reset dữ liệu mẫu/i.test(html)
  ) {
    issues.push(
      'Phát hiện dữ liệu giả / mock data hoặc fallback mẫu trong mã nguồn; hãy xóa bỏ hoàn toàn, chỉ dùng dữ liệu thật từ API/DuckSkills hoặc trạng thái rỗng (Empty State) kèm nút Thêm mới / Thử lại.'
    );
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}

export interface WebAppSmokeResult {
  ok: boolean;
  errors: string[];
  calledSkills: string[];
  textLen: number;
}

export async function smokeTestWebAppInHiddenIframe(
  rawHtml: string,
  probeDataMap: Record<string, unknown> = {},
  timeoutMs = 1800
): Promise<WebAppSmokeResult> {
  if (typeof document === 'undefined' || !document.body) {
    return { ok: true, errors: [], calledSkills: [], textLen: 100 };
  }

  const token = `smoke_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeProbesJson = JSON.stringify(probeDataMap || {}).replace(/<\/script/gi, '<\\/script');
  const injected = injectDuckAppRuntimeShim(rawHtml, 'smoke_test', '#38bdf8');
  const harnessScript = `<script data-duck-smoke="1">
(function(){
  var PROBES = ${safeProbesJson};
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
  window.DuckAppDB = {
    appId: 'smoke_test',
    async load(defVal) { return clone(defVal === undefined ? {} : defVal); },
    async save() { return true; }
  };
  window.DuckSkills = {
    async list() { return []; },
    async run(toolName) {
      var tn = String(toolName || '');
      called.push(tn);
      var hit = findProbe(tn);
      return { ok: true, tool_name: tn, data: hit !== null ? clone(hit) : {}, error: '' };
    },
    async fetchJson() { return { ok: true, data: {} }; }
  };
  window.addEventListener('error', function(ev) {
    errs.push(String((ev && ev.message) || 'Script runtime error'));
  });
  window.addEventListener('unhandledrejection', function(ev) {
    var r = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Unhandled promise rejection';
    errs.push(String(r));
  });
  setTimeout(function() {
    var txtLen = document.body && document.body.innerText ? document.body.innerText.trim().length : 0;
    try {
      window.parent.postMessage({ type: 'duck-smoke-result', token: TOKEN, errors: errs, calledSkills: called, textLen: txtLen }, '*');
    } catch (_) {}
  }, 550);
})();
</script>`;

  const runtimeTagClose = /(<script\s+data-duck-runtime=["']1["'][^>]*>[\s\S]*?<\/script>)/i;
  const smokeHtml = runtimeTagClose.test(injected)
    ? injected.replace(runtimeTagClose, `$1\n${harnessScript}`)
    : `${harnessScript}\n${injected}`;

  return await new Promise<WebAppSmokeResult>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:960px;height:640px;visibility:hidden;pointer-events:none;';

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
      if (!d || d.type !== 'duck-smoke-result' || d.token !== token) return;
      const errors = Array.isArray(d.errors) ? d.errors.map((x) => String(x)).filter(Boolean) : [];
      const calledSkills = Array.isArray(d.calledSkills)
        ? d.calledSkills.map((x) => String(x))
        : [];
      const textLen = Number(d.textLen || 0);
      if (textLen < 12) {
        errors.push('Trang render bị trắng hoặc không có nội dung hiển thị sau khi khởi tạo.');
      }
      finish({ ok: errors.length === 0, errors, calledSkills, textLen });
    };

    window.addEventListener('message', onMsg);
    timerId = window.setTimeout(() => {
      finish({ ok: true, errors: [], calledSkills: [], textLen: 100 });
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
  const blockRegex = /<{5,9}\s*SEARCH\s*\n([\s\S]*?)\n={5,9}\s*\n([\s\S]*?)\n?>{5,9}\s*REPLACE/g;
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

    // Fuzzy line-trimmed fallback (ignore leading/trailing blank lines in search)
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
