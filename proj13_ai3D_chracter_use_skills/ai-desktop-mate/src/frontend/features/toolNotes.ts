// Chỉ mô tả theo chữ ký thật. Không sửa tên hàm hay đưa giá trị bí mật vào chú thích.
const actions: Array<[RegExp,string]> = [
  [/^(?:delete|remove|drop|truncate|purge)$/, 'Xóa dữ liệu. Kiểm tra phạm vi và bản sao lưu trước khi thử.'],
  [/^(?:send|post|publish|share|notify)$/, 'Gửi dữ liệu ra ngoài. Kiểm tra người nhận để tránh gửi lặp.'],
  [/^(?:update|edit|save|create|insert|write|append)$/, 'Ghi dữ liệu. Kiểm tra đích và quyền ghi trước khi chạy lại.'],
  [/^(?:download|fetch|request|scrape)$/, 'Tải dữ liệu. Kiểm tra địa chỉ nguồn, kết nối và giới hạn truy cập.'],
  [/^(?:search|find|query|lookup|list|get|read|inspect)$/, 'Tra cứu dữ liệu. Kiểm tra bộ lọc, phạm vi và quyền đọc.'],
  [/^(?:convert|parse|extract|format)$/, 'Chuyển đổi dữ liệu. Kiểm tra định dạng và mã hóa đầu vào.'],
  [/^(?:execute|run|shell|command)$/, 'Thực thi tác vụ. Kiểm tra lệnh và thư mục làm việc.'],
];
export function toolNote(name: string, pack: string, params: { name: string; required: boolean }[] = []) {
  const op = name.toLowerCase().split(/__|\./).pop() || name;
  const note = actions.find(([re])=>op.split(/[_-]/).some(word => re.test(word)))?.[1]
    || 'Đối chiếu mô tả, tham số và kết quả mong đợi trước khi chạy.';
  const keys = params.filter(p=>p.required).map(p=>p.name);
  return note + (keys.length ? ' Bắt buộc nhập ' + keys.join(', ') + '.' : '') +
    (pack.startsWith('mcp_') ? ' Nếu lỗi, xem kết nối và quyền máy chủ MCP.' : ' Khi sửa, giữ chữ ký hàm và chạy lại kiểm thử.');
}
