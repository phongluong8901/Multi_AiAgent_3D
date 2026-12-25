"""Kiểm tra DOM hiện tại qua phiên Playwright có sẵn, chỉ trả vị trí và loại phần tử."""
from browser_tools import STATE

# Không lấy nội dung trường nhập liệu hay gửi mã từ người dùng vào evaluate.
RULES = """orphan_option option:not(select option,datalist option)|Tùy chọn nằm ngoài danh sách
empty_group optgroup:not(:has(option))|Nhóm chọn không có mục
group_label optgroup:not([label]),optgroup[label=""]|Nhóm chọn thiếu tên
single_conflict select:not([multiple]):has(option[selected]~option[selected])|Chọn đơn có hai giá trị mặc định cùng nhóm
blank_select select:not(:has(option))|Hộp chọn chưa có mục
empty_datalist datalist:not(:has(option))|Danh sách gợi ý trống
radio_group input[type=radio]:not([name]),input[type=radio][name=""]|Nút radio thiếu tên nhóm
image_submit input[type=image]:not([alt])|Nút gửi bằng ảnh thiếu mô tả
implicit_submit form button:not([type])|Nút có thể vô tình gửi biểu mẫu
submit_override button[formaction],input[formaction]|Nút thay đổi đích gửi
skip_validation button[formnovalidate],input[formnovalidate]|Nút bỏ qua xác thực
upload_encoding form:has(input[type=file]):not([enctype="multipart/form-data" i])|Biểu mẫu tải tệp thiếu multipart
upload_method form:has(input[type=file]):not([method="post" i])|Biểu mẫu tệp không dùng POST
decimal_step input[type=number][step="0"],input[type=range][step="0"]|Bước số bằng không
pattern_empty input[pattern=""]|Biểu thức trống chặn giá trị
readonly_required :is(input,textarea)[readonly][required]|Bắt buộc nhập vào trường chỉ đọc
disabled_required :is(input,textarea,select)[disabled][required]|Trường bắt buộc bị tắt
hidden_required input[type=hidden][required]|Trường ẩn mang ràng buộc required
empty_legend fieldset>legend:empty|Chú thích nhóm trống
legend_order fieldset>legend:not(:first-child)|Chú thích sai thứ tự
label_wrapped label:has(input~input)|Nhãn bọc nhiều trường
dialog_method form[method=dialog]:not(dialog form)|Form dialog ngoài hộp thoại
button_nested button :is(a[href],input,select,textarea,[tabindex])|Tương tác lồng trong nút
link_nested a[href] :is(a[href],button,input,select,textarea)|Điều khiển nằm trong liên kết
summary_order details>summary:not(:first-child)|Tiêu đề mở rộng sai vị trí
summary_multiple details>summary~summary|Khối mở rộng nhiều tiêu đề
summary_missing details:not(:has(>summary))|Khối mở rộng thiếu tiêu đề
empty_dialog dialog:empty|Hộp thoại trống
open_dialog dialog[open]:not(:modal)|Hộp thoại không chặn nền
dialog_tab dialog[tabindex]|Hộp thoại gán tabindex trực tiếp
popover_no_id [popover]:not([id])|Popover thiếu ID để liên kết
popover_empty [popovertarget=""]|Nút mở popover thiếu đích
aria_modal [aria-modal=true]:not(dialog,[role=dialog],[role=alertdialog])|Khai báo modal sai vai trò
aria_hidden_focus [aria-hidden=true] :is(button:enabled,input:enabled,select:enabled,a[href]):not([tabindex="-1"])|Điều khiển nhận focus trong vùng ẩn
focus_inert [inert] [autofocus]|Tự lấy focus trong vùng vô hiệu
expanded_role [aria-expanded]:is(hr,img,progress)|Trạng thái mở trên vai trò không phù hợp
tab_selected [role=tablist]:not(:has([aria-selected=true]))|Danh sách tab thiếu tab chọn
tab_panel [role=tabpanel]:not([aria-labelledby],[aria-label])|Nội dung tab thiếu nhãn
tab_control [role=tab]:not([aria-controls])|Tab thiếu liên kết tới bảng
tree_empty [role=tree]:not(:has([role=treeitem]),[aria-owns])|Cây thiếu nút
listbox_empty [role=listbox]:not(:has([role=option]),[aria-owns])|Listbox thiếu mục
menu_empty [role=menu]:not(:has([role^=menuitem]),[aria-owns])|Menu thiếu mục
aria_switch [role=switch]:not([aria-checked],input[type=checkbox])|Công tắc thiếu trạng thái
aria_slider [role=slider]:not([aria-valuenow],input[type=range])|Thanh trượt thiếu giá trị
aria_meter [role=meter]:not([aria-valuenow],meter)|Đồng hồ thiếu giá trị
busy_live [aria-live][aria-busy=true]|Vùng thông báo đang bận
empty_label [aria-label=""]|Nhãn ARIA rỗng
empty_id [id=""]|ID rỗng
space_id [id*=" "]|ID chứa dấu cách
empty_title [title=""]|Gợi ý rỗng
hidden_main main[hidden],main[aria-hidden=true]|Nội dung chính bị ẩn
nested_main :is(nav,article,aside,header,footer) main|Nội dung chính sai cấp
region_name [role=region]:not([aria-label],[aria-labelledby])|Vùng không tên
empty_heading :is(h1,h2,h3,h4,h5,h6):empty|Tiêu đề rỗng
empty_list :is(ul,ol):not(:has(>li))|Danh sách không có mục
invalid_list :is(ul,ol)>:not(li,script,template)|Phần tử con danh sách sai loại
description_pair dl>dt:last-child|Thuật ngữ cuối thiếu diễn giải
caption_order table>caption:not(:first-child)|Tên bảng sai vị trí
caption_repeat table>caption~caption|Bảng có nhiều tên
empty_header th:empty|Ô tiêu đề bảng trống
scope_cell td[scope]|Ô dữ liệu gán scope
sort_cell [aria-sort]:not(th,[role=columnheader],[role=rowheader])|Sắp xếp ngoài tiêu đề bảng
table_layout table[role=presentation]:has(th)|Bảng trình bày có tiêu đề dữ liệu
empty_row tr:not(:has(>td,>th))|Hàng trống
colspan_zero :is(th,td)[colspan="0"]|Số cột gộp bằng không
empty_time time:empty:not([datetime])|Mốc thời gian không có giá trị
figure_order figure>figcaption:not(:first-child,:last-child)|Chú thích hình sai vị trí
figure_duplicate figure>figcaption~figcaption|Nhiều chú thích cùng hình
picture_fallback picture:not(:has(>img))|Picture thiếu ảnh dự phòng
source_order picture>img~source|Nguồn ảnh đặt sau ảnh dự phòng
picture_src picture>source[src]:not([srcset])|Nguồn picture dùng src thay srcset
image_priority img[loading=lazy][fetchpriority=high]|Tải ảnh trễ nhưng ưu tiên cao
image_sizes img[sizes]:not([srcset])|Ảnh khai báo sizes thiếu srcset
image_width img[width="0"],img[height="0"]|Kích thước ảnh bằng không
image_map img[ismap]:not(a[href] img)|Ảnh ismap ngoài liên kết
map_area area[href]:not([alt])|Vùng ảnh liên kết thiếu mô tả
empty_map map:not(:has(area))|Bản đồ ảnh trống
video_caption video:not(:has(track[kind=captions]))|Video thiếu track phụ đề mô tả
track_lang track[kind=subtitles]:not([srclang])|Phụ đề thiếu mã ngôn ngữ
track_source track:not([src])|Phụ đề thiếu tệp nguồn
media_conflict :is(audio,video)[src]:has(source)|Nguồn đa phương tiện bị bỏ qua
media_preload :is(audio,video)[autoplay][preload=none]|Tự phát mâu thuẫn preload
iframe_conflict iframe[src][srcdoc]|Nội dung nhúng ghi đè địa chỉ
iframe_loading iframe[loading=lazy][hidden]|Khung ẩn tải trễ
svg_title svg>title:empty|Tên đồ họa trống
svg_viewbox svg[viewbox=""]|Vùng hiển thị SVG rỗng
canvas_fallback canvas:empty:not([aria-label],[role=presentation])|Canvas thiếu mô tả thay thế
preload_target link[rel~=preload]:not([as])|Tài nguyên tải sớm thiếu loại
font_crossorigin link[as=font][rel~=preload]:not([crossorigin])|Phông tải sớm thiếu crossorigin
alternate_lang link[rel~=alternate][hreflang=""]|Ngôn ngữ thay thế trống
canonical_repeat link[rel~=canonical]~link[rel~=canonical]|Thẻ canonical lặp
base_repeat base[href]~base[href]|Địa chỉ cơ sở bị ghi đè
title_repeat head>title~title|Nhiều tiêu đề trang
charset_repeat meta[charset]~meta[charset]|Khai báo bảng mã nhiều lần
viewport_repeat meta[name=viewport]~meta[name=viewport]|Khai báo viewport nhiều lần
inline_defer script[defer]:not([src])|Defer trên script nội tuyến
module_defer script[type=module][defer]|Defer dư trên module
async_defer script[async][defer]|Script khai báo async và defer
style_disabled style[disabled]|Thẻ style mang thuộc tính disabled
blank_slot slot[name=""]|Khe nội dung có tên rỗng"""

SCAN = """([selector, limit]) => {
    const nodes = document.querySelectorAll(selector);
    const matches = [];
    for (let i=0; i<Math.min(limit,nodes.length); i++) {
        const el = nodes[i];
        const r = el.getBoundingClientRect();
        matches.push({tag: el.localName, id: el.id.slice(0,100),
          x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY),
          visibleBox: !!(r.width && r.height)});
    }
    return {selector, count:nodes.length, matches, truncated:nodes.length>limit};
}"""


def rules():
    for line in RULES.splitlines():
        key, rest = line.split(" ", 1)
        selector, desc = rest.split("|", 1)
        yield key, selector, desc


def register_dom_contract_tools(mcp):
    def bind(key: str, selector: str, desc: str):
        @mcp.tool(name="br_contract_" + key, description="Tìm trên trang hiện tại · " + desc)
        async def inspect_dom(limit: int = 40) -> dict:
            if not 1 <= limit <= 250:
                raise ValueError("Giới hạn từ 1 đến 250 phần tử")
            page = await STATE.ensure_page()
            return await page.evaluate(SCAN, [selector, limit])

    for rule in rules():
        bind(*rule)

