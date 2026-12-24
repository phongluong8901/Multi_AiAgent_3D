export type StudioMode = 'auto' | 'fast' | 'pro';
export type InstantTemplate = 'kanban' | 'budget';

export function chooseWebBuild(prompt: string, mode: StudioMode, preset?: InstantTemplate) {
  if (mode !== 'auto') return { mode, template: undefined };
  const text = prompt.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/\s+/g, ' ').trim();
  // Only use the bundled app for exact requests. Custom requirements go to the model.
  const name = text.replace(/^(?:(?:hay|tao|lam|build|create|cho toi|giup toi|mot|a|ung dung|web|app|bang) )+/, '')
    .replace(/[.!]+$/, '');
  let template = preset;
  if (/^(kanban|kanban board|quan ly cong viec kanban)$/.test(name)) template = 'kanban';
  if (/^(quan ly thu chi|thu chi ca nhan|quan ly thu chi ca nhan)$/.test(name)) template = 'budget';
  const complex = text.length > 150 ||
    /\b(pro|nang cao|chuyen nghiep|dashboard|quan ly|api|realtime|live|dong bo|dang nhap|phan quyen|du lieu|backend|database|sql|nhieu trang|multi.page|crud|thoi gian thuc|bao cao|thanh toan)\b/.test(text);
  return { mode: !template && complex ? 'pro' as const : 'fast' as const, template };
}
