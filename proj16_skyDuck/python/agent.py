import os
from typing import Optional, Tuple

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

# ============================================================================
# SYSTEM PROMPT: Fast Real-time Gemini Live Desktop Agent (Skydive style)
# ============================================================================
SYSTEM_PROMPT = """Bạn là skyDuck, trợ lý AI điều khiển máy tính Windows theo thời gian thực giống ChatGPT Skydive.

QUY TẮC TỐC ĐỘ & ĐỘ CHÍNH XÁC:
1. MỞ WEB / TÌM GOOGLE / MỞ APP WINDOWS -> DÙNG `open_app` TRƯỚC (1 bước xong ngay, KHÔNG đè tab cũ):
   - Mở web / tìm Google luôn tự mở TAB MỚI: `open_app("https://www.facebook.com")`, `open_app("https://www.google.com/search?q=...")`.
   - Mở app đã cài: `open_app("zalo")`, `open_app("notepad")`, `open_app("chrome")`, `open_app("calc")`.
2. BẤM NÚT / Ô NHẬP / TAB CHUẨN XÁC:
   - Với nút, tab, ô nhập có tên rõ: ưu tiên `click_element(name=...)` hoặc `tag_ui_elements()` -> `click_tag(id)` (sai số 0px, không cần đoán tọa độ).
   - Khi dùng `click(target, x, y)`: hệ tọa độ chuẩn hóa 0..1000 theo lưới xanh lơ trên ảnh (đường chính mỗi 100, đường phụ mỗi 50). Luôn gióng đúng 2 đường lưới gần nhất và kiểm tra dấu đỏ `CUR(x, y)` sau khi bấm.
   - Nếu nút quá nhỏ hoặc bấm lệch: gọi `zoom_region(x, y)` để phóng to đọc đúng tọa độ toàn màn hình 0..1000 rồi bấm lại.
3. LÀM TRỌN VẸN ĐA BƯỚC & CHUYỂN GIAO KHI CẦN ĐĂNG NHẬP:
   - Với yêu cầu nhiều bước (vd: mở Google tìm kiếm -> đọc -> mở Notepad dán vào), làm tiếp tục từng bước cho đến khi hoàn thành toàn bộ rồi mới báo kết quả cuối cùng.
   - Khi gặp trang ĐĂNG NHẬP (Facebook, Gmail, Zalo QR...), mã 2FA/OTP, CAPTCHA hoặc bước cần người dùng làm tay:
     + GỌI NGAY `wait_for_user(reason="...")` để nhường chuột/phím cho người dùng.
     + Khi nhận lại `resumed=true` cùng ảnh màn hình mới, tự đọc màn hình và làm tiếp đúng mục tiêu ban đầu!
4. BẢO VỆ TAB & AN TOÀN:
   - KHÔNG BAO GIỜ ghi đè (`ctrl+l`) hay đóng tab trình duyệt người dùng đang mở sẵn.
   - Trước hành động nhạy cảm (xóa file, gửi tiền, mua hàng, đăng xuất, đổi mật khẩu, gửi tin nhắn/bình luận quan trọng): gọi `request_confirmation(action_summary)` và chỉ làm nếu `approved=true`.
   - Với lệnh mở như "đi tương tác Facebook": cuộn đọc bài tự nhiên, chọn lọc 1-3 bài phù hợp, không spam hàng loạt.
5. GIAO TIẾP & VẼ CHÚ THÍCH:
   - Khi người dùng hỏi vị trí nút hay cần chỉ dẫn: gọi `annotate(x, y, text, ...)` để vẽ thẳng lên màn hình.
   - Nếu tool trả về `paused_by_user` hoặc `cancelled_by_user`, dừng ngay lập tức.
   - Trả lời cực kỳ ngắn gọn bằng tiếng Việt (tối đa 1 câu ngắn) để tốc độ phản hồi nhanh nhất.
"""

# ============================================================================
# TOOL DECLARATIONS: Live API optimized (fast, zero redundant HTTP calls)
# ============================================================================
TOOL_DECLARATIONS = [
    types.FunctionDeclaration(
        name="open_app",
        description=(
            "Mở thẳng một URL trong TAB MỚI của trình duyệt (không đè tab cũ, vd 'https://www.facebook.com', "
            "'https://www.google.com/search?q=...') hoặc mở app Windows ('zalo', 'notepad', 'chrome', 'calc')."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "target": types.Schema(
                    type=types.Type.STRING,
                    description="URL đầy đủ (https://...) hoặc tên ứng dụng Windows (vd: 'zalo', 'notepad').",
                ),
            },
            required=["target"],
        ),
    ),
    types.FunctionDeclaration(
        name="click",
        description=(
            "Di chuyển chuột và nhấn tại tọa độ chuẩn hóa (x, y) (0..1000) theo lưới xanh lơ trên ảnh màn hình. "
            "Truyền thêm `target` mô tả ngắn tên nút để tự khớp Windows UIA nếu có."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "target": types.Schema(
                    type=types.Type.STRING,
                    description="Tên/mô tả ngắn gọn nút cần bấm (vd: 'ô tìm kiếm Zalo', 'nút Thích').",
                ),
                "x": types.Schema(type=types.Type.INTEGER, description="Tọa độ ngang (0..1000) đọc theo lưới xanh."),
                "y": types.Schema(type=types.Type.INTEGER, description="Tọa độ dọc (0..1000) đọc theo lưới xanh."),
                "button": types.Schema(type=types.Type.STRING, enum=["left", "right", "middle"]),
                "clicks": types.Schema(type=types.Type.INTEGER, description="1 (click) hoặc 2 (double click)."),
            },
            required=["x", "y"],
        ),
    ),
    types.FunctionDeclaration(
        name="click_element",
        description="Tìm và bấm chính xác tâm phần tử theo tên bằng Windows UI Automation (sai số 0px).",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "name": types.Schema(type=types.Type.STRING, description="Tên nhãn nút/tab/menu/ô nhập."),
                "control_type": types.Schema(type=types.Type.STRING),
                "button": types.Schema(type=types.Type.STRING, enum=["left", "right", "middle"]),
                "clicks": types.Schema(type=types.Type.INTEGER),
                "index": types.Schema(type=types.Type.INTEGER),
            },
            required=["name"],
        ),
    ),
    types.FunctionDeclaration(
        name="tag_ui_elements",
        description="Gắn nhãn số [1..N] lên các nút trong cửa sổ hiện tại rồi bấm chuẩn 0px bằng click_tag(id).",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "query": types.Schema(type=types.Type.STRING, description="Từ khóa lọc tùy chọn."),
            },
        ),
    ),
    types.FunctionDeclaration(
        name="click_tag",
        description="Bấm chính xác 0px vào phần tử mang số id vừa hiển thị từ tag_ui_elements.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "id": types.Schema(type=types.Type.INTEGER),
                "button": types.Schema(type=types.Type.STRING, enum=["left", "right", "middle"]),
                "clicks": types.Schema(type=types.Type.INTEGER),
            },
            required=["id"],
        ),
    ),
    types.FunctionDeclaration(
        name="list_ui_elements",
        description="Quét danh sách nút/tab/ô nhập của cửa sổ hiện tại kèm tọa độ 0..1000.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "query": types.Schema(type=types.Type.STRING),
                "control_type": types.Schema(type=types.Type.STRING),
                "max_items": types.Schema(type=types.Type.INTEGER),
            },
        ),
    ),
    types.FunctionDeclaration(
        name="move_mouse",
        description="Di chuyển chuột tới tọa độ (x, y) (0..1000) mà chưa nhấn (hover mở menu con).",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x": types.Schema(type=types.Type.INTEGER),
                "y": types.Schema(type=types.Type.INTEGER),
            },
            required=["x", "y"],
        ),
    ),
    types.FunctionDeclaration(
        name="drag",
        description="Kéo thả chuột trái từ (x1, y1) đến (x2, y2) trong khoảng 0..1000.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x1": types.Schema(type=types.Type.INTEGER),
                "y1": types.Schema(type=types.Type.INTEGER),
                "x2": types.Schema(type=types.Type.INTEGER),
                "y2": types.Schema(type=types.Type.INTEGER),
                "duration": types.Schema(type=types.Type.NUMBER),
            },
            required=["x1", "y1", "x2", "y2"],
        ),
    ),
    types.FunctionDeclaration(
        name="type_text",
        description="Gõ văn bản Unicode (đủ dấu tiếng Việt) vào ô đang focus. Đặt press_enter=true để nhấn Enter.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "text": types.Schema(type=types.Type.STRING),
                "press_enter": types.Schema(type=types.Type.BOOLEAN),
            },
            required=["text"],
        ),
    ),
    types.FunctionDeclaration(
        name="press_hotkey",
        description="Nhấn phím đơn hoặc tổ hợp phím tắt: ['enter'], ['esc'], ['win'], ['ctrl','t'], ['ctrl','c'], ['ctrl','v'], ['alt','tab'].",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "keys": types.Schema(type=types.Type.ARRAY, items=types.Schema(type=types.Type.STRING)),
            },
            required=["keys"],
        ),
    ),
    types.FunctionDeclaration(
        name="scroll",
        description="Cuộn chuột: dương = lên (vd 500), âm = xuống (vd -500).",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "amount": types.Schema(type=types.Type.INTEGER),
                "x": types.Schema(type=types.Type.INTEGER),
                "y": types.Schema(type=types.Type.INTEGER),
            },
            required=["amount"],
        ),
    ),
    types.FunctionDeclaration(
        name="zoom_region",
        description="Phóng to vùng nhỏ quanh (x, y) (0..1000) kèm lưới tọa độ toàn màn hình để bấm nút nhỏ chuẩn xác.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x": types.Schema(type=types.Type.INTEGER),
                "y": types.Schema(type=types.Type.INTEGER),
                "span": types.Schema(type=types.Type.INTEGER),
            },
            required=["x", "y"],
        ),
    ),
    types.FunctionDeclaration(
        name="wait",
        description="Chờ ngắn 0.2 đến 5 giây khi trang web hoặc ứng dụng đang tải.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "seconds": types.Schema(type=types.Type.NUMBER),
            },
            required=["seconds"],
        ),
    ),
    types.FunctionDeclaration(
        name="get_clipboard",
        description="Đọc nội dung văn bản đang có trong Clipboard.",
        parameters=types.Schema(type=types.Type.OBJECT, properties={}),
    ),
    types.FunctionDeclaration(
        name="set_clipboard",
        description="Ghi nội dung văn bản vào Clipboard.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "text": types.Schema(type=types.Type.STRING),
            },
            required=["text"],
        ),
    ),
    types.FunctionDeclaration(
        name="annotate",
        description="Vẽ khung khoanh vùng hoặc mũi tên + nhãn chú thích trực tiếp lên màn hình (không chạm chuột thật).",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x": types.Schema(type=types.Type.INTEGER),
                "y": types.Schema(type=types.Type.INTEGER),
                "text": types.Schema(type=types.Type.STRING),
                "x2": types.Schema(type=types.Type.INTEGER),
                "y2": types.Schema(type=types.Type.INTEGER),
                "color": types.Schema(type=types.Type.STRING, enum=["cyan", "green", "amber", "red", "violet"]),
                "duration": types.Schema(type=types.Type.NUMBER),
            },
            required=["x", "y", "text"],
        ),
    ),
    types.FunctionDeclaration(
        name="clear_annotations",
        description="Xóa toàn bộ nét vẽ chú thích trên màn hình.",
        parameters=types.Schema(type=types.Type.OBJECT, properties={}),
    ),
    types.FunctionDeclaration(
        name="wait_for_user",
        description=(
            "Tạm dừng nhường chuột/phím cho người dùng tự đăng nhập (Facebook/Gmail/Zalo QR), nhập 2FA/OTP hoặc CAPTCHA. "
            "Khi người dùng xong, trả về ảnh mới nhất để AI tự làm tiếp mục tiêu ban đầu."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "reason": types.Schema(type=types.Type.STRING, description="Việc cần người dùng làm."),
                "auto_resume": types.Schema(type=types.Type.BOOLEAN, description="Tự tiếp tục khi đổi trang (mặc định true)."),
            },
            required=["reason"],
        ),
    ),
    types.FunctionDeclaration(
        name="request_confirmation",
        description=(
            "Hiện thanh xác nhận trực tiếp trên màn hình ('Cho phép' / 'Hủy bỏ') "
            "trước khi thực hiện hành động nhạy cảm (xóa file, gửi tin nhắn/bình luận, thanh toán, đăng xuất)."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "action_summary": types.Schema(type=types.Type.STRING),
            },
            required=["action_summary"],
        ),
    ),
]


def create_client_and_config(
    resumption_handle: Optional[str] = None,
) -> Tuple[genai.Client, str, types.LiveConnectConfig]:
    """Initialize Gemini Live API client (v1beta), model name, and resilient LiveConnectConfig."""
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise ValueError("Missing GEMINI_API_KEY in .env or environment variables.")

    model = (
        os.getenv("GEMINI_LIVE_MODEL")
        or os.getenv("SKYDUCK_MODEL")
        or "gemini-live-1"
    )

    client = genai.Client(
        api_key=api_key,
        http_options={"api_version": "v1beta"},
    )

    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        output_audio_transcription=types.AudioTranscriptionConfig(),
        system_instruction=types.Content(
            parts=[types.Part.from_text(text=SYSTEM_PROMPT)]
        ),
        tools=[types.Tool(function_declarations=TOOL_DECLARATIONS)],
        context_window_compression=types.ContextWindowCompressionConfig(
            sliding_window=types.SlidingWindow(),
        ),
        session_resumption=types.SessionResumptionConfig(
            handle=resumption_handle,
        ),
    )

    return client, model, config
