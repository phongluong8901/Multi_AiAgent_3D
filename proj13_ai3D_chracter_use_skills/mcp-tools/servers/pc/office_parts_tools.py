"""Đọc cấu trúc Office trực tiếp, không mở ứng dụng, macro hay liên kết ngoài."""
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile


# Mỗi mục là một thành phần OOXML riêng. Giữ chữ hoa thường của tên XML.
SPEC = """docx
ins chèn khi theo dõi sửa đổi
del văn bản đánh dấu xóa
moveFrom nguồn đoạn di chuyển
moveTo đích đoạn di chuyển
bookmarkStart điểm đánh dấu
hyperlink liên kết tham chiếu
footnoteReference tham chiếu chú thích chân trang
endnoteReference tham chiếu chú thích cuối tài liệu
commentRangeStart vùng bình luận
pStyle kiểu đoạn văn đang dùng
numPr đánh số đoạn
sectPr phân đoạn trang
pgMar lề giấy
pgSz kích thước và hướng giấy
cols bố cục nhiều cột
pgNumType định dạng số trang
br ngắt dòng hoặc ngắt trang
keepNext ràng buộc giữ với đoạn sau
pageBreakBefore ngắt trước đoạn
widowControl quy tắc dòng mồ côi
spacing khoảng cách dòng và đoạn
ind thụt đầu dòng
shd tô nền văn bản
highlight đánh dấu nổi bật
vertAlign chỉ số trên và dưới
lang ngôn ngữ kiểm lỗi
vanish chữ ẩn
smallCaps chữ hoa nhỏ
rFonts phông chữ của đoạn
fldSimple trường tự động đơn
instrText lệnh trường phức hợp
sdtPr điều khiển nội dung
tblHeader hàng tiêu đề lặp
vMerge gộp ô theo chiều dọc
gridSpan gộp ô theo chiều ngang
tblLayout cách tính độ rộng bảng
cantSplit hàng cấm tách qua trang
xlsx
mergeCell vùng gộp ô
dataValidation quy tắc nhập liệu
conditionalFormatting phạm vi định dạng điều kiện
cfRule công thức điều kiện
colorScale thang màu
dataBar thanh dữ liệu
iconSet bộ biểu tượng
pane cố định hàng cột
selection vùng chọn khi mở
sheetView chế độ hiển thị trang
sheetProtection bảo vệ trang tính
autoFilter vùng lọc
filterColumn điều kiện lọc cột
sortCondition khóa sắp xếp
hyperlink liên kết của ô
dimension vùng dữ liệu khai báo
col độ rộng và trạng thái cột
outlinePr nhóm hàng cột
pageMargins lề trang in
pageSetup thiết lập giấy in
printOptions lựa chọn in
brk điểm ngắt khi in
headerFooter đầu và chân trang in
drawing liên kết hình vẽ
tablePart tham chiếu bảng dữ liệu
sheetFormatPr kích cỡ hàng cột mặc định
ignoredError cảnh báo ô bị bỏ qua
definedName tên vùng và công thức đặt tên
calcPr chính sách tính lại
externalReference liên kết sổ ngoài
pivotCache bộ nhớ đệm bảng xoay
workbookView cửa sổ sổ tính
numFmt định dạng số tùy chỉnh
cellStyle kiểu ô có tên
dxf định dạng chênh lệch
pptx
transition chuyển cảnh
timing dòng thời gian hiệu ứng
animMotion đường đi chuyển động
animScale hiệu ứng phóng thu
animRot hiệu ứng xoay
animClr thay đổi màu động
animEffect bộ lọc chuyển động
cmd lệnh phát đa phương tiện
snd âm thanh
video trình chiếu video
ph vùng giữ chỗ
pic hình ảnh trên trang
cxnSp đường nối đối tượng
grpSp nhóm đối tượng
graphicFrame khung nội dung đồ họa
oleObj đối tượng OLE nhúng
bg nền trang chiếu
cNvPr tên và mô tả đối tượng
showPr tùy chọn trình chiếu
sldSz tỷ lệ khung trình chiếu
notesSz kích thước trang ghi chú
custShow trình chiếu tùy chỉnh
sldMasterId liên kết trang chủ
sldLayoutId bố cục của trang chủ
embeddedFont phông nhúng
hf cờ hiển thị chân trang
guide đường căn chỉnh
clrMap ánh xạ màu chủ đề"""
ROOTS = {"docx": "word/", "xlsx": "xl/", "pptx": "ppt/"}


def inspect_parts(path: str, kind: str, tag: str, limit: int) -> dict:
    file = Path(path)
    if file.suffix.lower() != "." + kind or not file.is_file():
        raise ValueError(f"Cần tệp .{kind} có thật")
    if not 1 <= limit <= 500 or file.stat().st_size > 128 << 20:
        raise ValueError("Giới hạn 1–500 kết quả và tệp tối đa 128 MiB")
    rows = []
    total = size = parts = 0
    with ZipFile(file) as package:
        for item in package.infolist():
            part = item.filename
            if not part.startswith(ROOTS[kind]) or not part.endswith(".xml"):
                continue
            size += item.file_size
            parts += 1
            if parts > 4096 or size > 64 << 20 or item.file_size > 12 << 20:
                raise ValueError("XML vượt ngân sách đọc an toàn")
            data = package.read(item)
            if b"<!DOCTYPE" in data or b"\0" in data:
                raise ValueError("Chỉ nhận XML UTF-8 không DTD")
            root = ET.fromstring(data)
            for node in root.iter():
                if node.tag.rsplit("}", 1)[-1] != tag:
                    continue
                total += 1
                if len(rows) < limit:
                    rows.append({
                        "part": part, "index": total,
                        "attributes": {k.rsplit("}", 1)[-1]: v[:180]
                                       for k, v in list(node.attrib.items())[:20]},
                        "text": "".join(node.itertext())[:240],
                        "children": [c.tag.rsplit("}", 1)[-1] for c in node[:12]],
                    })
    if not parts:
        raise ValueError("Không thấy phần XML đúng định dạng")
    return {"count": total, "matches": rows, "truncated": total > limit}


def register_office_parts_tools(mcp):
    def bind(kind: str, tag: str, label: str):
        name = f"pc_{kind}_inspect_{tag.lower()}"

        @mcp.tool(name=name, description=f"{kind.upper()} · Kiểm tra {label} ({tag}) theo từng phần XML.")
        def inspect_office(path: str, limit: int = 40) -> dict:
            return inspect_parts(path, kind, tag, limit)

    for line in SPEC.splitlines():
        if line in ROOTS:
            kind = line
        else:
            bind(kind, *line.split(" ", 1))

