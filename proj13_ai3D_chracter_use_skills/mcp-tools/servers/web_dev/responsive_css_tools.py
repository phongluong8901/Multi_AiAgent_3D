"""Sinh CSS có phạm vi lớp riêng. Không ghi đè tệp của người dùng."""
import re

RECIPES = """auto_shelf|Lưới thẻ tự co theo vùng chứa|display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem
sidebar_pair|Thanh bên co theo nội dung|display:flex;flex-wrap:wrap;gap:1rem} &>:first-child{flex:1 1 15rem} &>:last-child{flex:999 1 50%;min-inline-size:0
switch_columns|Đổi đồng loạt hàng thành cột|display:flex;flex-wrap:wrap;gap:1rem} &>*{flex:1 1 calc((40rem - 100%)*999)
center_measure|Cột đọc có lề an toàn|inline-size:min(66ch,100% - 2rem);margin-inline:auto
breakout_track|Bố cục tràn lề có cột giữa|display:grid;grid-template-columns:1fr min(100%,68ch) 1fr} &>*{grid-column:2} &>[data-wide]{grid-column:1/-1
media_object|Ảnh đại diện cạnh nội dung dài|display:grid;grid-template-columns:auto minmax(0,1fr);gap:.875rem;align-items:start
subgrid_card|Căn hàng tiêu đề và chân thẻ|display:grid;grid-row:span 3;grid-template-rows:subgrid
stack_space|Nhịp dọc giữa phần tử anh em|display:flow-root} &>*+*{margin-block-start:var(--space,1em)
holy_grail|Khung ứng dụng giữ chân trang|display:grid;min-block-size:100dvh;grid-template-rows:auto 1fr auto
center_layer|Căn nhiều lớp cùng tâm|display:grid;place-items:center} &>*{grid-area:1/1
wrap_toolbar|Thanh lệnh xuống hàng căn cuối|display:flex;align-items:center;justify-content:flex-end;gap:.5rem;flex-wrap:wrap
balanced_panels|Chia đều các bảng không tràn|display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:1rem
intrinsic_form|Biểu mẫu nhãn rộng theo nội dung|display:grid;grid-template-columns:fit-content(35%) minmax(0,1fr);align-items:baseline;gap:.75rem
avatar_pile|Xếp chồng ảnh thành viên|display:flex;isolation:isolate} &>*+*{margin-inline-start:-.65rem;outline:2px solid Canvas;border-radius:50%
equal_footer|Đẩy nút xuống đáy thẻ|display:flex;flex-direction:column} &>:last-child{margin-block-start:auto
elastic_spacer|Khoảng trống co giãn theo cỡ chữ|flex:1 0 clamp(.5em,2vw,3em)
named_container|Khai báo vùng truy vấn kích thước|container:component / inline-size
inline_cluster|Cụm nhãn tự ngắt hàng|display:flex;flex-wrap:wrap;gap:.375em .625em;align-items:baseline
reading_columns|Báo nhiều cột tự cân bằng|columns:22rem;column-gap:2.5rem;column-rule:1px solid #8884;column-fill:balance
column_banner|Tiêu đề bắc qua cột báo|column-span:all;break-after:avoid
bleed_image|Ảnh sát mép thẻ có đệm|margin-inline:calc(-1 * var(--pad,1rem));max-inline-size:none;inline-size:calc(100% + 2 * var(--pad,1rem))
focal_crop|Cắt ảnh theo điểm lấy nét|inline-size:100%;aspect-ratio:4/3;object-fit:cover;object-position:var(--x,50%) var(--y,35%)
pixel_preview|Phóng hình pixel không làm mịn|image-rendering:pixelated;max-inline-size:100%;object-fit:contain
intrinsic_video|Video giữ tỷ lệ khung hình|aspect-ratio:16/9;inline-size:100%;block-size:auto;object-fit:contain
svg_baseline|Căn biểu tượng theo dòng chữ|inline-size:1em;block-size:1em;vertical-align:-.125em;fill:currentColor
image_caption|Chú thích phủ chân ảnh|position:absolute;inset:auto 0 0;color:white;padding:2em 1em 1em;background:linear-gradient(transparent,#000c)
checker_alpha|Ô bàn cờ xem độ trong suốt|background:repeating-conic-gradient(#ccd1da 0 25%,white 0 50%) 0 0/16px 16px
video_subtitle|Phụ đề bám vùng an toàn|position:absolute;inset-inline:5%;inset-block-end:max(5%,env(safe-area-inset-bottom));text-align:center;text-shadow:0 1px 3px black;color:white
responsive_map|Khung bản đồ giới hạn theo màn hình|inline-size:100%;block-size:clamp(14rem,56dvh,40rem);border:0
content_placeholder|Ước lượng chiều cao khi cuộn dài|content-visibility:auto;contain-intrinsic-block-size:auto 26rem
rail_snap|Thanh ngang hít theo từng thẻ|display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:1rem} &>*{flex:none;scroll-snap-align:start
page_snap|Cuộn dọc dừng gần từng trang|block-size:100dvh;overflow-y:auto;scroll-snap-type:y proximity} &>*{scroll-snap-align:center
scroll_anchor|Chừa chỗ tiêu đề khi nhảy mốc|scroll-margin-block-start:calc(var(--header,4rem) + 1rem)
scroll_island|Chặn cuộn lan từ hộp thoại|overflow:auto;overscroll-behavior:contain;max-block-size:80dvh
stable_scroll|Giữ lề khi thanh cuộn xuất hiện|overflow:auto;scrollbar-gutter:stable both-edges
overlay_inset|Đệm bốn cạnh tránh tai thỏ|padding:max(1rem,env(safe-area-inset-top)) max(1rem,env(safe-area-inset-right)) max(1rem,env(safe-area-inset-bottom)) max(1rem,env(safe-area-inset-left))
bottom_dock|Thanh lệnh cố định đáy di động|position:sticky;bottom:0;padding-block-end:env(safe-area-inset-bottom);background:Canvas;z-index:2
sticky_heading|Tiêu đề nhóm bám khi cuộn|position:sticky;inset-block-start:0;background:Canvas;isolation:isolate;z-index:1
sticky_column|Cột đầu bảng bám khi cuộn ngang|border-collapse:separate;border-spacing:0} & tr>:first-child{position:sticky;inset-inline-start:0;background:Canvas;z-index:1
scroll_shadow|Báo hiệu còn nội dung cuộn|overflow:auto;background:linear-gradient(Canvas 30%,transparent) local,linear-gradient(#0002,transparent) scroll;background-size:100% 2rem,100% 1rem;background-repeat:no-repeat
balanced_title|Cân số chữ trong dòng tiêu đề|text-wrap:balance;max-inline-size:32ch;line-height:1.13
pretty_body|Đoạn văn hạn chế từ lẻ|text-wrap:pretty;line-height:1.65;hyphens:auto;overflow-wrap:break-word
initial_letter|Chữ cái đầu đoạn cỡ lớn|display:flow-root} &::first-letter{float:inline-start;font-size:3.4em;line-height:.9;margin-inline-end:.12em
currency|Căn số liệu tiền tệ|font-variant-numeric:tabular-nums lining-nums;text-align:end;white-space:nowrap
fraction|Hiển thị phân số kiểu in|font-variant-numeric:diagonal-fractions
ordinal|Số thứ tự kiểu chữ nâng cao|font-variant-numeric:ordinal
smallcaps|Nhãn chữ hoa nhỏ|font-variant-caps:all-small-caps;letter-spacing:.06em
code_wrap|Ngắt khối mã giữ thụt dòng|white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4;font-variant-ligatures:none
bidi_isolate|Cô lập hướng chữ đa ngôn ngữ|unicode-bidi:plaintext;text-align:start
vertical_title|Tiêu đề dọc theo cạnh trang|writing-mode:vertical-rl;text-orientation:mixed
rubric|Chữ phiên âm phía trên|ruby-position:over;ruby-align:space-around
link_underline|Gạch chân tránh nét chữ|text-decoration:underline;text-decoration-skip-ink:auto;text-underline-offset:.18em;text-decoration-thickness:.09em
mark_wrap|Tô nền liên tục qua dòng|box-decoration-break:clone;-webkit-box-decoration-break:clone;background:#ffec99;color:#332b12;padding-inline:.22em
quote_rule|Trích dẫn có đường ở đầu dòng|border-inline-start:.25em solid currentColor;margin-inline:0;padding-inline-start:1em;font-style:italic
truncate_middle|Rút gọn tên tệp giữ đuôi|display:flex;min-inline-size:0} &>:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap} &>:last-child{flex:none
text_zoom|Chữ đáp ứng kích cỡ vùng chứa|font-size:clamp(1rem,.8rem + 2cqi,2.5rem)
hanging_indent|Thụt dòng tài liệu tham khảo|padding-inline-start:1.6em;text-indent:-1.6em
list_counter|Đánh số mục lồng nhau|counter-reset:part;list-style:none} &>li::before{counter-increment:part;content:counters(part,".") " "
prose_rhythm|Giãn cách trước tiêu đề bài|line-height:1.65} & :is(h2,h3){margin-block:1.8em .55em;line-height:1.22
selection_color|Màu khi chọn văn bản|caret-color:Highlight} &::selection{background:Highlight;color:HighlightText
touch_target|Mở rộng vùng bấm trên cảm ứng|position:relative} @media(pointer:coarse){&::after{content:"";position:absolute;inset:-.5rem}
focus_group|Đánh dấu nhóm có focus|border:1px solid #8886} &:focus-within{outline:2px solid Highlight;outline-offset:3px
invalid_field|Hiện lỗi sau khi nhập|border:1px solid #8888} &:user-invalid{border-color:#bc3030;box-shadow:0 0 0 2px #bc303022
checked_card|Thẻ nổi khi chọn radio|border:1px solid #8886} &:has(input:checked){outline:2px solid Highlight;outline-offset:2px
readonly_tone|Phân biệt vùng chỉ đọc|color:CanvasText} &:read-only{background:color-mix(in srgb,CanvasText 6%,Canvas);cursor:text
file_button|Nút chọn tệp theo màu hệ thống|font:inherit} &::file-selector-button{font:inherit;border:1px solid ButtonBorder;border-radius:.6rem;margin-inline-end:1em;padding:.5em 1em
auto_textarea|Ô nhập nở theo nội dung|field-sizing:content;min-block-size:3lh;max-block-size:12lh;resize:vertical;overflow:auto
range_hue|Thanh kéo theo màu thương hiệu|accent-color:var(--brand,#3259d6);inline-size:100%;cursor:ew-resize
stepper|Ẩn mũi tên tăng giảm ô số|appearance:textfield} &::-webkit-inner-spin-button{appearance:none
caret_block|Định dạng nhập mã một lần|font:600 1.25rem monospace;letter-spacing:.35em;font-variant-numeric:tabular-nums;text-align:center
placeholder|Gợi ý nhập mờ theo màu chữ|font:inherit} &::placeholder{color:color-mix(in srgb,currentColor 64%,transparent);opacity:1
progress_bar|Thanh tiến độ dùng màu hệ thống|inline-size:100%;block-size:.6rem;accent-color:Highlight;vertical-align:middle
drag_grip|Tay kéo ngăn cuộn ngoài ý muốn|cursor:grab;touch-action:none;user-select:none} &:active{cursor:grabbing
pressed_key|Phím có hành trình nhấn|box-shadow:0 3px 0 #0004;border-radius:.45rem} &:active{transform:translateY(2px);box-shadow:0 1px 0 #0004
busy_cursor|Đợi phản hồi khi vùng bận|cursor:auto} &[aria-busy=true]{cursor:progress;opacity:.8
disabled_action|Trạng thái khóa nút|font:inherit} &:is(:disabled,[aria-disabled=true]){cursor:not-allowed;opacity:.65;filter:grayscale(1)
forced_edges|Giữ đường biên tương phản cao|border:1px solid transparent} @media(forced-colors:active){&{border-color:ButtonText}
print_links|In địa chỉ liên kết ngoài|color:inherit} @media print{& a[href^=http]::after{content:" (" attr(href) ")";overflow-wrap:anywhere}
print_section|Tách trang khi in báo cáo|display:block} @media print{&{break-before:page;widows:3;orphans:3}
print_table|Lặp hàng tiêu đề khi in|border-spacing:0} @media print{& thead{display:table-header-group} & tr{break-inside:avoid}
print_hide|Ẩn thanh lệnh khi in|visibility:visible} @media print{&{display:none!important}
reduce_blur|Thay kính mờ bằng nền đặc|backdrop-filter:blur(18px)} @media(prefers-reduced-transparency:reduce){&{backdrop-filter:none;background:Canvas}
quiet_hover|Chỉ nâng thẻ nếu có chuột|transition:none} @media(hover:hover) and (prefers-reduced-motion:no-preference){&:hover{translate:0 -2px}
wide_container|Chia cột trong vùng chứa đủ rộng|display:grid;gap:1rem} @container (min-width:36rem){&{grid-template-columns:2fr 1fr}
compact_container|Rút gọn nhãn khi thiếu chỗ|display:flex;gap:.5rem} @container (max-width:18rem){& [data-optional]{display:none}
portrait_split|Đổi hướng bảng khi xoay thiết bị|display:flex} @media(orientation:portrait){&{flex-direction:column}
native_modal|Nền che hộp thoại gốc|border:0;border-radius:1rem;max-inline-size:min(90vw,38rem)} &::backdrop{background:#0b163666;backdrop-filter:blur(6px)
popover_anchor|Đặt popover cạnh điểm neo|position:fixed;position-area:bottom span-right;position-try-fallbacks:flip-block,flip-inline;margin:.4rem 0
disclosure_arrow|Mũi tên chỉ trạng thái mở|display:block} &>summary{list-style:none;cursor:pointer} &>summary::before{content:"+";margin-inline-end:.5em} &[open]>summary::before{content:"−"
empty_notice|Gợi ý khi danh sách rỗng|display:block} &:empty::before{content:attr(data-empty);color:GrayText
target_flash|Đánh dấu mục được liên kết|scroll-margin:1rem} &:target{outline:2px dashed Highlight;outline-offset:.25em
divider_label|Nhãn giữa hai đường kẻ|display:flex;align-items:center;gap:1em} &::before,&::after{content:"";flex:1;border-block-start:1px solid #8886
safe_badge|Huy hiệu ghim góc theo hướng chữ|position:absolute;inset-block-start:0;inset-inline-end:0;translate:50% -50%} &:dir(rtl){translate:-50% -50%
gradient_rule|Đường phân cách mờ hai đầu|border:0;block-size:1px;background:linear-gradient(90deg,transparent,currentColor,transparent)
cut_corner|Góc khuyết hình học|clip-path:polygon(0 0,calc(100% - 1rem) 0,100% 1rem,100% 100%,0 100%)
inset_ring|Đường viền không đổi kích thước|box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 22%,transparent)
mask_fade|Làm mờ chữ dần ở đáy|mask-image:linear-gradient(black calc(100% - 2rem),transparent)
stripe_rows|Sọc xen kẽ bỏ qua hàng ẩn|border-collapse:collapse} & tr:nth-child(even of :not([hidden])){background:color-mix(in srgb,currentColor 5%,transparent)
leader_dots|Dòng chấm giữa tên và giá|display:flex;align-items:baseline;gap:.5ch} &::before{content:"";flex:1;border-bottom:1px dotted;order:1} &>:last-child{order:2
pinned_note|Ghi chú lề bám văn bản|position:sticky;inset-block-start:2rem;align-self:start;max-block-size:calc(100dvh - 4rem);overflow:auto"""


def render_css(key: str, body: str, class_name: str = "") -> str:
    cls = class_name or key.replace("_", "-")
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_-]{0,79}", cls):
        raise ValueError("Chỉ nhập tên lớp CSS, bỏ dấu chấm và ký tự đặc biệt")
    return "." + cls + "{" + body.replace("&", "." + cls) + "}"


def register_responsive_css_tools(mcp):
    def bind(key: str, label: str, body: str):
        @mcp.tool(name="web_css_" + key, description="Tạo CSS theo lớp · " + label)
        def component_css(class_name: str = "") -> str:
            return render_css(key, body, class_name)

    for line in RECIPES.splitlines():
        bind(*line.split("|", 2))

