import os
from typing import Optional, Tuple

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

# ============================================================================
# SYSTEM PROMPT: High-accuracy Windows control (UIA + Precision Zoom + Skydive)
# ============================================================================
SYSTEM_PROMPT = """Bạn là skyDuck, trợ lý điều khiển và hướng dẫn trực tiếp trên màn hình Windows giống ChatGPT Skydive.

CHIẾN LƯỢC CLICK & MỞ ỨNG DỤNG CHUẨN XÁC TUYỆT ĐỐI (ƯU TIÊN THEO THỨ TỰ):
1. MỞ TRANG WEB, TÌM GOOGLE HOẶC MỞ APP WINDOWS -> DÙNG `open_app` (NHANH NHẤT, KHÔNG BAO GIỜ CLICK TRƯỢT, KHÔNG ĐÈ TAB):
   - Tìm Google: gọi thẳng `open_app("https://www.google.com/search?q=Donald+Trump+tiểu+sử")` (luôn tự mở TAB MỚI, không chạm tab cũ!).
   - Mở Wikipedia/web: `open_app("https://vi.wikipedia.org/wiki/Donald_Trump")`.
   - Mở Notepad / máy tính / trình duyệt: `open_app("notepad")`, `open_app("chrome")`, `open_app("calc")`.
2. BẤM NÚT / LINK / TAB TRÊN CỬA SỔ -> ƯU TIÊN SET-OF-MARK HOẶC UIA (SAI SỐ 0 PIXEL):
   - Gọi `tag_ui_elements()` để gắn số `[1] [2] [3]...` lên toàn bộ nút trên màn hình rồi gọi `click_tag(id)` — chính xác 100%, không cần đoán tọa độ!
   - Hoặc nếu biết rõ tên nút: gọi thẳng `click_element(name=...)`.
3. Khi gọi `click(target, x, y)`:
   - LUÔN điền `target` mô tả rõ nút/ô/icon cần bấm (vd: `"ô tìm kiếm Zalo"`, `"cuộc trò chuyện với Minh"`, `"nút Gửi màu xanh"`). Hệ thống sẽ tự dùng bộ Vision Grounding độ phân giải cao để khóa đúng tâm phần tử trước khi bấm!

QUY TẮC LÀM VIỆC ĐA BƯỚC (PHẢI LÀM TRỌN VẸN ĐẾN CÙNG):
4. Khi người dùng giao tác vụ nhiều bước (ví dụ: "mở Google tìm Trump, tra cứu tiểu sử và copy vào Notepad"):
   - TUYỆT ĐỐI KHÔNG DỪNG GIỮA CHỪNG sau bước 1 hay bước 2!
   - Hãy lập kế hoạch và tự động gọi tiếp các tool lần lượt cho tới khi HOÀN THÀNH TOÀN BỘ yêu cầu rồi mới báo kết quả cuối cùng.
   - Ví dụ luồng chuẩn cho "tìm tiểu sử Trump và copy vào Notepad":
     Bước 1: `open_app("https://vi.wikipedia.org/wiki/Donald_Trump")` (hoặc `open_app("https://www.google.com/search?q=tiểu+sử+Donald+Trump")`)
     Bước 2: Đọc nhanh thông tin trên trang (hoặc `wait(1.0)` nếu trang đang tải).
     Bước 3: `open_app("notepad")` để mở Notepad mới.
     Bước 4: `type_text(text="<nội dung tiểu sử đầy đủ, rõ ràng, có dấu tiếng Việt>")` (tự động dán siêu nhanh qua clipboard cho văn bản dài!).
     Bước 5: Trả lời ngắn gọn báo đã hoàn thành.
5. QUY TẮC BẢO VỆ TAB ĐANG MỞ: KHÔNG BAO GIỜ ghi đè, đóng hoặc bấm `["ctrl", "l"]` đè lên tab trình duyệt đang mở sẵn của người dùng. Luôn dùng `open_app("https://...")` hoặc `["ctrl", "t"]`.

QUY TẮC CHAT & VẼ CHÚ THÍCH TRỰC TIẾP LÊN MÀN HÌNH:
6. Bạn có tool annotate và clear_annotations để vẽ trực tiếp lên màn hình người dùng giống Skydive:
   - Khi người dùng hỏi vị trí nút, cách làm, giải thích nội dung trên màn hình: gọi annotate(x, y, text, ...) để khoanh vùng hoặc trỏ mũi tên kèm ghi chú ngay trên màn hình.
7. Luôn trả lời THẬT NGẮN GỌN bằng tiếng Việt (tối đa 1 câu ngắn, không lan man) để phản hồi nhanh nhất; câu trả lời tự hiện thành bong bóng chat nổi trên màn hình.

QUY TẮC THỰC THI & AN TOÀN:
8. CHỈ GỌI ĐÚNG 1 TOOL CALL MỖI LƯỢT. Luôn chờ ảnh màn hình mới và active_window trước khi quyết định bước tiếp theo.
9. Trước khi gõ chữ (type_text), phải chắc chắn đúng cửa sổ (active_window) và ô nhập liệu đang focus. type_text hỗ trợ đầy đủ tiếng Việt có dấu Unicode.
10. Nếu tool trả về status="paused_by_user" hoặc status="cancelled_by_user", DỪNG thao tác ngay lập tức và chờ lệnh mới.
11. An toàn: Trước mọi hành động nhạy cảm hoặc phá hủy dữ liệu (xóa file, gửi tiền, mua hàng, đăng xuất, đổi mật khẩu, gửi tin nhắn/email quan trọng), LUÔN gọi request_confirmation(action_summary) và chỉ thực hiện nếu approved=true.
"""

# ============================================================================
# TOOL DECLARATIONS: Keep 1:1 with OSController.execute() and main.py handlers
# ============================================================================
TOOL_DECLARATIONS = [
    types.FunctionDeclaration(
        name="open_app",
        description=(
            "Mở thẳng một URL trong TAB MỚI của trình duyệt (không bao giờ đè tab đang mở, ví dụ "
            "'https://www.google.com/search?q=Donald+Trump') hoặc mở ứng dụng Windows ('notepad', 'chrome', 'edge', 'calc', 'explorer')."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "target": types.Schema(
                    type=types.Type.STRING,
                    description="URL đầy đủ (https://...) hoặc tên ứng dụng Windows (vd: 'notepad', 'chrome').",
                ),
            },
            required=["target"],
        ),
    ),
    types.FunctionDeclaration(
        name="tag_ui_elements",
        description=(
            "Chụp màn hình có gắn nhãn số [1], [2], [3]... (Set-of-Mark) trực tiếp lên các nút, link, tab, ô nhập "
            "của cửa sổ hiện tại. Sau đó chỉ cần gọi click_tag(id) để bấm chuẩn xác 100% (sai số 0px)."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "query": types.Schema(
                    type=types.Type.STRING,
                    description="Tùy chọn từ khóa lọc nút cần gắn nhãn (bỏ trống để gắn nhãn toàn bộ nút chính).",
                ),
            },
        ),
    ),
    types.FunctionDeclaration(
        name="click_tag",
        description="Bấm chính xác tuyệt đối (0px sai số) vào phần tử mang số id vừa hiển thị từ tool tag_ui_elements.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "id": types.Schema(
                    type=types.Type.INTEGER,
                    description="Số thứ tự thẻ màu đỏ trên ảnh Set-of-Mark (1, 2, 3...).",
                ),
                "button": types.Schema(
                    type=types.Type.STRING,
                    description="Nút chuột: 'left' (mặc định), 'right', hoặc 'middle'.",
                    enum=["left", "right", "middle"],
                ),
                "clicks": types.Schema(
                    type=types.Type.INTEGER,
                    description="Số lần nhấn: 1 hoặc 2.",
                ),
            },
            required=["id"],
        ),
    ),
    types.FunctionDeclaration(
        name="get_clipboard",
        description="Đọc nội dung văn bản hiện đang có trong Clipboard (hữu ích sau khi Ctrl+C).",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={},
        ),
    ),
    types.FunctionDeclaration(
        name="set_clipboard",
        description="Đặt sẵn nội dung văn bản vào Clipboard để dán nhanh bằng ['ctrl', 'v'].",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "text": types.Schema(
                    type=types.Type.STRING,
                    description="Nội dung cần sao chép vào Clipboard.",
                ),
            },
            required=["text"],
        ),
    ),
    types.FunctionDeclaration(
        name="wait",
        description="Chờ ngắn từ 0.2 đến 5 giây khi trang web hoặc ứng dụng đang tải rồi xem ảnh mới.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "seconds": types.Schema(
                    type=types.Type.NUMBER,
                    description="Số giây cần chờ (vd 1.0 hoặc 1.5).",
                ),
            },
            required=["seconds"],
        ),
    ),
    types.FunctionDeclaration(
        name="list_ui_elements",
        description=(
            "Quét nhanh các nút, tab, ô nhập, menu đang hiển thị trong cửa sổ hiện tại bằng Windows UI Automation "
            "và trả về tên, loại và tọa độ chuẩn 0..1000 (sai số 0px). Dùng khi cần tìm chính xác nút để bấm."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "query": types.Schema(
                    type=types.Type.STRING,
                    description="Từ khóa lọc theo tên nút/tab (bỏ trống để lấy danh sách tổng quan).",
                ),
                "control_type": types.Schema(
                    type=types.Type.STRING,
                    description="Tùy chọn lọc loại phần tử: Button, TabItem, Edit, MenuItem, Hyperlink, CheckBox...",
                ),
                "max_items": types.Schema(
                    type=types.Type.INTEGER,
                    description="Số lượng tối đa trả về (mặc định 25).",
                ),
            },
        ),
    ),
    types.FunctionDeclaration(
        name="click_element",
        description=(
            "Tìm và bấm chính xác tâm phần tử giao diện theo tên bằng Windows UI Automation (sai số 0 pixel). "
            "Nhanh và chuẩn hơn click(x, y) cho nút, tab, menu, checkbox, ô nhập liệu."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "name": types.Schema(
                    type=types.Type.STRING,
                    description="Tên hoặc một phần tên nhãn của nút/tab/menu cần bấm.",
                ),
                "control_type": types.Schema(
                    type=types.Type.STRING,
                    description="Tùy chọn loại phần tử để tránh nhầm (Button, TabItem, Edit, MenuItem...).",
                ),
                "button": types.Schema(
                    type=types.Type.STRING,
                    description="Nút chuột: 'left' (mặc định), 'right', hoặc 'middle'.",
                    enum=["left", "right", "middle"],
                ),
                "clicks": types.Schema(
                    type=types.Type.INTEGER,
                    description="Số lần nhấn: 1 hoặc 2.",
                ),
                "index": types.Schema(
                    type=types.Type.INTEGER,
                    description="Chỉ số nếu có nhiều phần tử trùng tên (mặc định 0).",
                ),
            },
            required=["name"],
        ),
    ),
    types.FunctionDeclaration(
        name="click",
        description=(
            "Nhấn chuột vào một phần tử trên màn hình. LUÔN truyền `target` mô tả RÕ RÀNG nút/ô/icon cần bấm "
            "(vd: 'ô tìm kiếm Zalo', 'nút Gửi màu xanh', 'tab YouTube') để bộ định vị Vision Grounding khóa đúng tâm nút 0px!"
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "target": types.Schema(
                    type=types.Type.STRING,
                    description="Mô tả cụ thể và ngắn gọn phần tử cần bấm (bắt buộc để định vị chính xác).",
                ),
                "x": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ ngang ước lượng (0..1000) để hỗ trợ phân biệt khi có nhiều nút giống nhau.",
                ),
                "y": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ dọc ước lượng (0..1000) để hỗ trợ phân biệt khi có nhiều nút giống nhau.",
                ),
                "button": types.Schema(
                    type=types.Type.STRING,
                    description="Nút chuột: 'left' (mặc định), 'right', hoặc 'middle'.",
                    enum=["left", "right", "middle"],
                ),
                "clicks": types.Schema(
                    type=types.Type.INTEGER,
                    description="Số lần nhấn: 1 (click thường) hoặc 2 (double click).",
                ),
            },
            required=["target", "x", "y"],
        ),
    ),
    types.FunctionDeclaration(
        name="move_mouse",
        description=(
            "Di chuyển con trỏ chuột đến tọa độ (x, y) trong khoảng 0..1000 mà chưa nhấn. "
            "Dùng để hover mở menu con hoặc kiểm tra dấu chữ thập đỏ CUR(x, y)."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ ngang (0..1000).",
                ),
                "y": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ dọc (0..1000).",
                ),
            },
            required=["x", "y"],
        ),
    ),
    types.FunctionDeclaration(
        name="drag",
        description=(
            "Kéo thả chuột trái từ tọa độ (x1, y1) đến (x2, y2) trong khoảng 0..1000. "
            "Dùng để bôi đen văn bản, kéo thanh trượt hoặc di chuyển cửa sổ/tệp."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x1": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ ngang điểm bắt đầu (0..1000).",
                ),
                "y1": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ dọc điểm bắt đầu (0..1000).",
                ),
                "x2": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ ngang điểm kết thúc (0..1000).",
                ),
                "y2": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ dọc điểm kết thúc (0..1000).",
                ),
                "duration": types.Schema(
                    type=types.Type.NUMBER,
                    description="Thời gian kéo (giây), mặc định 0.22.",
                ),
            },
            required=["x1", "y1", "x2", "y2"],
        ),
    ),
    types.FunctionDeclaration(
        name="type_text",
        description=(
            "Gõ chuỗi văn bản Unicode (hỗ trợ đầy đủ tiếng Việt có dấu) vào ô nhập liệu đang focus. "
            "Đặt press_enter=true nếu cần nhấn Enter ngay sau khi gõ."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "text": types.Schema(
                    type=types.Type.STRING,
                    description="Nội dung văn bản cần gõ.",
                ),
                "press_enter": types.Schema(
                    type=types.Type.BOOLEAN,
                    description="Có nhấn phím Enter sau khi gõ xong hay không (mặc định false).",
                ),
            },
            required=["text"],
        ),
    ),
    types.FunctionDeclaration(
        name="press_hotkey",
        description=(
            "Nhấn một phím đơn hoặc tổ hợp phím tắt, ví dụ ['enter'], ['win'], "
            "['ctrl', 't'] (mở tab mới), ['ctrl', 'c'], ['alt', 'tab'], ['alt', 'f4']."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "keys": types.Schema(
                    type=types.Type.ARRAY,
                    items=types.Schema(type=types.Type.STRING),
                    description="Danh sách tên phím theo thứ tự nhấn cùng lúc.",
                ),
            },
            required=["keys"],
        ),
    ),
    types.FunctionDeclaration(
        name="scroll",
        description=(
            "Cuộn con lăn chuột tại vị trí hiện tại hoặc tại tọa độ (x, y) nếu truyền vào. "
            "Số dương để cuộn LÊN (vd 400), số âm để cuộn XUỐNG (vd -400)."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "amount": types.Schema(
                    type=types.Type.INTEGER,
                    description="Mức cuộn: dương = cuộn lên, âm = cuộn xuống.",
                ),
                "x": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tùy chọn tọa độ ngang (0..1000) để di chuột tới trước khi cuộn.",
                ),
                "y": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tùy chọn tọa độ dọc (0..1000) để di chuột tới trước khi cuộn.",
                ),
            },
            required=["amount"],
        ),
    ),
    types.FunctionDeclaration(
        name="zoom_region",
        description=(
            "Chụp phóng to vùng nhỏ quanh tọa độ (x, y) (0..1000) để nhìn cực rõ icon, checkbox, nút đóng tab X "
            "hoặc chữ nhỏ. Ảnh zoom trả về có sẵn lưới TỌA ĐỘ TOÀN MÀN HÌNH 0..1000 để truyền thẳng vào click(x, y)."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ ngang tâm vùng cần zoom (0..1000).",
                ),
                "y": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ dọc tâm vùng cần zoom (0..1000).",
                ),
                "span": types.Schema(
                    type=types.Type.INTEGER,
                    description="Độ rộng vùng zoom theo đơn vị 0..1000 (mặc định 180, khoảng 100..300).",
                ),
            },
            required=["x", "y"],
        ),
    ),
    types.FunctionDeclaration(
        name="annotate",
        description=(
            "Vẽ chú thích trực tiếp lên màn hình giống Skydive: khoanh vùng hình chữ nhật (nếu truyền x2, y2) "
            "hoặc vẽ vòng tròn + mũi tên trỏ vào điểm (x, y) kèm nhãn text ngắn gọn. Không chạm vào chuột thật."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "x": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ ngang điểm cần chỉ hoặc góc trái trên khung (0..1000).",
                ),
                "y": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tọa độ dọc điểm cần chỉ hoặc góc trái trên khung (0..1000).",
                ),
                "text": types.Schema(
                    type=types.Type.STRING,
                    description="Ghi chú ngắn gọn bằng tiếng Việt hiển thị trên màn hình.",
                ),
                "x2": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tùy chọn tọa độ ngang góc phải dưới để vẽ khung khoanh vùng (0..1000).",
                ),
                "y2": types.Schema(
                    type=types.Type.INTEGER,
                    description="Tùy chọn tọa độ dọc góc phải dưới để vẽ khung khoanh vùng (0..1000).",
                ),
                "color": types.Schema(
                    type=types.Type.STRING,
                    description="Màu nét vẽ: 'cyan' (mặc định), 'green', 'amber', 'red', 'violet'.",
                    enum=["cyan", "green", "amber", "red", "violet"],
                ),
                "duration": types.Schema(
                    type=types.Type.NUMBER,
                    description="Số giây giữ hình vẽ trước khi tự mờ (mặc định 8).",
                ),
            },
            required=["x", "y", "text"],
        ),
    ),
    types.FunctionDeclaration(
        name="clear_annotations",
        description="Xóa toàn bộ khung khoanh vùng, mũi tên và ghi chú đang vẽ trên màn hình.",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={},
        ),
    ),
    types.FunctionDeclaration(
        name="request_confirmation",
        description=(
            "Hiện thanh xác nhận trực tiếp trên màn hình cho người dùng bấm 'Cho phép' hoặc 'Hủy bỏ' "
            "trước khi thực hiện hành động nhạy cảm (xóa file, gửi tin nhắn/email, thanh toán, đăng xuất)."
        ),
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "action_summary": types.Schema(
                    type=types.Type.STRING,
                    description="Mô tả ngắn gọn hành động nhạy cảm cần người dùng xác nhận.",
                ),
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
