"""Tra cứu gói, thư viện và thiết bị qua đối số đã kiểm tra."""
import shlex
from ubuntu_runner import run, token

LOOKUPS = """candidate|Bản cài và ứng viên|apt-cache policy @
depends|Cây phụ thuộc trực tiếp|apt-cache depends @
reverse|Gói cần gói này|apt-cache rdepends @
priority_deps|Phụ thuộc bắt buộc đệ quy|apt-cache depends --recurse --important @
reverse_installed|Gói đã cài chịu ảnh hưởng|apt-cache rdepends --installed @
versions|Đối chiếu phiên bản giữa các kho|apt-cache madison @
binary|Siêu dữ liệu nhị phân|apt-cache show @
source|Thông tin gói nguồn|apt-cache showsrc @
providers|Nhà cung cấp gói ảo|apt-cache showpkg @
graph|Đồ thị phụ thuộc Graphviz|apt-cache dotty @
prefix|Gợi ý gói theo tiền tố|apt-cache pkgnames @
search|Tìm mô tả gói|apt-cache search -- @
install_plan|Mô phỏng cài đặt|apt-get -s install -- @
minimal_plan|Mô phỏng cài tối thiểu|apt-get -s --no-install-recommends install -- @
reinstall_plan|Mô phỏng cài lại|apt-get -s --reinstall install -- @
removal_plan|Mô phỏng gỡ gói|apt-get -s remove -- @
build_plan|Mô phỏng phụ thuộc biên dịch|apt-get -s build-dep -- @
contents|Tệp được cài bởi gói|dpkg-query -L -- @
scripts|Tên tệp điều khiển gói|dpkg-query --control-list @
installed|Trạng thái gói cục bộ|dpkg-query -s -- @
owner|Gói sở hữu tệp theo tên|dpkg-query -S -- @
size|Dung lượng cài đặt KiB|dpkg-query -W -f=${Installed-Size} @
source_version|Phiên bản nguồn đang cài|dpkg-query -W -f=${source:Version} @
conffiles|Danh sách cấu hình được quản lý|dpkg-query -W -f=${Conffiles} @
integrity|Kiểm tra tệp gói cục bộ|dpkg --verify -- @
archive_files|Tìm tệp trong chỉ mục apt-file|apt-file list @
file_provider|Gói có thể cung cấp tệp|apt-file search -F @
alternatives|Đường dẫn thay thế khả dụng|update-alternatives --query @
why|Lý do cài phụ thuộc|aptitude why @
why_not|Truy nguyên xung đột|aptitude why-not @
build_tree|Cây phụ thuộc biên dịch|apt-rdepends --build-depends @
snap_hooks|Kết nối riêng của Snap|snap connections @
snap_tasks|Chi tiết thay đổi Snap|snap tasks @
snap_version|Bản Snap đang hoạt động|snap list @
snap_daemon|Trạng thái daemon Snap|snap services @
flatpak_info|Thông tin ứng dụng Flatpak|flatpak info @
flatpak_permissions|Quyền đã khai báo của Flatpak|flatpak info --show-permissions @
flatpak_runtime|Runtime cần cho ứng dụng|flatpak info --show-runtime @
flatpak_location|Vị trí triển khai Flatpak|flatpak info --show-location @
flatpak_origin|Kho nguồn Flatpak|flatpak info --show-origin @
mime|Ứng dụng xử lý kiểu MIME|xdg-mime query default @
manual|Tìm đường dẫn hướng dẫn|man -w -- @
summary|Mô tả lệnh trong man|whatis -- @
related|Tra chủ đề hướng dẫn liên quan|apropos -e -- @
locations|Vị trí nhị phân và mã nguồn|whereis @
which|Mọi bản lệnh trong PATH|which -a -- @
lib_version|Phiên bản thư viện phát triển|pkg-config --modversion @
lib_compile|Cờ include và định nghĩa|pkg-config --cflags @
lib_link|Tham số liên kết động|pkg-config --libs @
lib_static|Tham số liên kết tĩnh|pkg-config --static --libs @
lib_needs|Thư viện phụ thuộc công khai|pkg-config --print-requires @
lib_private|Phụ thuộc riêng của thư viện|pkg-config --print-requires-private @
lib_variables|Biến của tệp pc|pkg-config --print-variables @
lib_prefix|Thư mục gốc thư viện|pkg-config --variable=prefix @
lib_pc|Vị trí mô tả thư viện|pkg-config --variable=pcfiledir @
lib_validate|Kiểm tra cú pháp dữ liệu pc|pkg-config --validate @
lib_path|Thư mục tệp liên kết|pkg-config --variable=libdir @
python_dist|Tệp của gói Python|python3 -I -m pip --disable-pip-version-check show -f @
ruby_dist|Đặc tả gem cục bộ|gem specification --local @
font_family|Phông khớp tên|fc-match @
font_order|Chuỗi thay thế cho phông|fc-match -s @
font_coverage|Bộ mã ký tự của phông|fc-match -f %{charset} @
font_path|Đường dẫn tệp phông|fc-match -f %{file} @
font_styles|Biến thể của họ phông|fc-list @ style
font_faces|Số mặt phông theo họ|fc-list @ family file index
locale_catalog|Thông tin locale của hệ thống|locale -k @
zone|Múi giờ theo địa danh|zdump @
gstreamer|Đầu vào và đầu ra plugin|gst-inspect-1.0 @
ff_decoder|Khả năng bộ giải mã|ffmpeg -hide_banner -h decoder=@
ff_encoder|Khả năng bộ mã hóa|ffmpeg -hide_banner -h encoder=@
ff_filter|Tham số bộ lọc|ffmpeg -hide_banner -h filter=@
ff_mux|Tham số đóng gói media|ffmpeg -hide_banner -h muxer=@
ff_demux|Tham số tách luồng media|ffmpeg -hide_banner -h demuxer=@
printer_options|Tùy chọn thiết bị in|lpoptions -p @ -l
printer_state|Trạng thái xử lý bản in|lpstat -p @ -l
printer_jobs|Hàng chờ của máy in|lpstat -o @
module|Thông tin mô đun nhân|modinfo @
module_deps|Phụ thuộc mô đun|modinfo -F depends @
module_params|Tham số mô đun được hỗ trợ|modinfo -p @
module_firmware|Firmware cần thiết|modinfo -F firmware @
module_alias|Bí danh thiết bị mô đun|modinfo -F alias @
module_license|Giấy phép mô đun|modinfo -F license @
module_abi|Tương thích nhân của mô đun|modinfo -F vermagic @
module_path|Vị trí tệp mô đun|modinfo -n @
module_plan|Mô phỏng nạp phụ thuộc mô đun|modprobe --show-depends @
unit_tree|Cây phụ thuộc dịch vụ|systemctl list-dependencies -- @
unit_reverse|Dịch vụ phụ thuộc ngược|systemctl list-dependencies --reverse -- @
unit_chain|Đường găng khởi động dịch vụ|systemd-analyze critical-chain @
unit_before|Đơn vị chạy sau dịch vụ|systemctl list-dependencies --before -- @
unit_failed|Phát hiện lỗi chạy|systemctl is-failed -- @
unit_after|Đơn vị chạy trước dịch vụ|systemctl list-dependencies --after -- @
unit_parent|Nhóm tài nguyên chứa đơn vị|systemd-cgls --no-pager --unit @
schema_keys|Khóa thuộc lược đồ desktop|gsettings list-keys @
schema_children|Lược đồ desktop con|gsettings list-children @
extension|Thông tin tiện ích GNOME|gnome-extensions info @
keymap_variants|Biến thể bàn phím cho bố cục|localectl list-x11-keymap-variants @
cmake_command|Tài liệu lệnh CMake|cmake --help-command @
cmake_module|Tài liệu mô đun CMake|cmake --help-module @
cmake_property|Phạm vi thuộc tính CMake|cmake --help-property @
cmake_variable|Tác dụng biến CMake|cmake --help-variable @"""


def register_ubuntu_lookup(mcp):
    def bind(key: str, label: str, command: str):
        parts = shlex.split(command)

        @mcp.tool(name="ubu_find_" + key, description=f"Ubuntu · {label} · {command} (@ là tên cần tra).")
        def lookup(name: str, target: str = "local") -> dict:
            if key == "mime":
                media, subtype = name.split("/", 1)
                name = token(media) + "/" + token(subtype)
            else:
                name = token(name)
            return run([p.replace("@", name) for p in parts], target)

    for line in LOOKUPS.splitlines():
        bind(*line.split("|", 2))

