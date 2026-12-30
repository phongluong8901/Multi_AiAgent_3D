import { PackRouteResult, RouterToolDecl } from '../core/types';

export function buildNativeToolDecls(
  routedSkills: PackRouteResult['routed'] | undefined,
  includeLiveWebApp = false
): RouterToolDecl[] {
  const decls: RouterToolDecl[] = [];
  const seen = new Set<string>();

  for (const sk of routedSkills || []) {
    if (!sk.tool_name || seen.has(sk.tool_name)) continue;
    seen.add(sk.tool_name);
    const props: Record<string, unknown> = {};
    const required: string[] = [];
    for (const p of sk.params || []) {
      const pType =
        p.param_type === 'integer' ||
        p.param_type === 'number' ||
        p.param_type === 'boolean' ||
        p.param_type === 'array' ||
        p.param_type === 'object'
          ? p.param_type
          : 'string';
      const propObj: Record<string, unknown> = {
        type: pType,
        description: (p.description || p.name).slice(0, 140),
      };
      // The pack schema exposes only the outer type. Arrays need an item schema.
      if (pType === 'array') propObj.items = { type: 'string' };
      if (p.enum_values && p.enum_values.length > 0) {
        propObj.enum = p.enum_values.slice(0, 12);
      }
      props[p.name] = propObj;
      if (p.required) required.push(p.name);
    }
    decls.push({
      name: sk.tool_name,
      description: `[${sk.pack}] ${sk.description || sk.tool_name}${
        sk.antipattern_hint ? ` | Tránh lỗi: ${sk.antipattern_hint}` : ''
      }`.slice(0, 260),
      parameters: {
        type: 'object',
        properties: props,
        ...(required.length > 0 ? { required } : {}),
      },
    });
  }

  if (includeLiveWebApp) {
    decls.push({
      name: 'create_live_web_app',
      description:
        'Tạo và chạy NGAY LẬP TỨC một ứng dụng Web/HTML5 hoàn chỉnh trên máy chủ cục bộ, đồng thời Vịt sẽ đẻ 1 quả trứng bay theo sau để mở lại bất cứ lúc nào. Dùng khi người dùng muốn tạo web, làm app, mini-game, dashboard, công cụ tương tác.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Tên ngắn gọn của Web App (ví dụ: Đồng Hồ Pomodoro)' },
          summary: { type: 'string', description: 'Mô tả 1 câu các tính năng chính của ứng dụng' },
          html: {
            type: 'string',
            description:
              'Mã HTML5+CSS+JS hoàn chỉnh tự chạy (đầy đủ <!DOCTYPE html>, CSS hiện đại, JS hoạt động thật, KHÔNG dùng emoji, dùng SVG nếu cần icon)',
          },
          accent_color: {
            type: 'string',
            description: 'Màu nhấn hex cho quả trứng 3D (ví dụ #38bdf8, #34d399, #f59e0b)',
          },
        },
        required: ['title', 'summary', 'html'],
      },
    });
  }

  decls.push({
    name: 'discover_tools',
    description:
      'Tìm và mở khóa thêm các skill/tool chuyên biệt trong danh mục hiện tại nếu chưa có tool phù hợp trong danh sách hiện tại.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Từ khóa mô tả tác vụ cần tìm tool' },
      },
      required: ['query'],
    },
  });

  decls.push({
    name: 'pack_pipeline',
    description: 'Chạy chuỗi nhiều skill liên tiếp và truyền dữ liệu qua biến $mem_1, $mem_2.',
    parameters: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          description: 'Danh sách bước: [{tool, args, save_as}]',
          items: { type: 'object' },
        },
      },
      required: ['steps'],
    },
  });

  return decls;
}

export async function buildContextualDesktopPrompt(userText: string): Promise<string> {
  const needsFullDesktop3d =
    /cửa sổ|cua so|window|màn hình|man hinh|desktop|3d|vịt|vit|nhảy|nhay|bơi|boi|múa|mua|đấu kiếm|ufo|hulk|radar|phụ kiện|phu kien|mũ|kính|áo|tarot|bói|thời tiết 3d|hiệu ứng|hieu ung|biểu cảm|mini screen|p2p|ghim|clipboard|port|ram|cpu|tắt máy|khóa máy|âm lượng|macro|lịch hẹn|nhắc nhở/i.test(
      userText
    );
  if (needsFullDesktop3d) {
    const { DESKTOP_TOOLSET_PROMPT } = await import('./assistantPromptTexts');
    return DESKTOP_TOOLSET_PROMPT;
  }
  return `[DESKTOP TOOLS RÚT GỌN]
- Ưu tiên gọi trực tiếp các công cụ Native Function Calling đã cung cấp hoặc \`discover_tools\` để tìm thêm tool khi cần.
- Nếu cần thao tác desktop Windows nhanh (mở app/web, chụp ảnh màn hình, kiểm tra CPU/RAM, ghi chú lịch hẹn), có thể dùng thẻ [TOOL:pc_open:{"target":"..."}], [TOOL:screenshot:{}], [TOOL:hardware:{}], [TOOL:schedule_note:{"content":"..."}].`;
}
