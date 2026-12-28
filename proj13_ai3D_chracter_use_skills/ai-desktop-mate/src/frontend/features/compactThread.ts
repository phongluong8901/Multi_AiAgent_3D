// Chỉ cập nhật lớp hiển thị. Lời vịt không bao giờ trở thành nội dung có thể gửi.
export function updateCompactReply(live: HTMLElement, text: string) {
  // Giữ vị trí khi đang đọc lại đầu câu trả lời dài.
  const follow = live.scrollHeight - live.scrollTop - live.clientHeight < 8;
  live.textContent = text;
  if (follow) live.scrollTop = live.scrollHeight;
}
