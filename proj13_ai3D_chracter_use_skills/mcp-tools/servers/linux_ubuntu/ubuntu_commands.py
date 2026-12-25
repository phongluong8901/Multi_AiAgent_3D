"""Chẩn đoán Ubuntu theo từng tác vụ, không dùng sudo hay thay đổi cấu hình."""
import shlex
from ubuntu_runner import run

COMMANDS = """architecture|Kiến trúc gói gốc|dpkg --print-architecture
multiarch|Kiến trúc bổ sung|dpkg --print-foreign-architectures
audit_dpkg|Gói cài dở|dpkg --audit
selections|Trạng thái mong muốn của gói|dpkg --get-selections
diversions|Đường dẫn bị dpkg chuyển hướng|dpkg-divert --list
overrides|Quyền tệp dpkg ghi đè|dpkg-statoverride --list
alternatives|Lựa chọn chương trình mặc định|update-alternatives --get-selections
deb_vendor|Nhà phát hành Debian|dpkg-vendor --query Vendor
deb_build|Bộ biến kiến trúc khi build|dpkg-architecture
deb_flags|Cờ biên dịch của bản phân phối|dpkg-buildflags --status
apt_stats|Thống kê bộ nhớ đệm APT|apt-cache stats
apt_priority|Ưu tiên kho APT|apt-cache policy
apt_broken|Liên kết phụ thuộc chưa giải quyết|apt-cache unmet
apt_auto|Gói cài tự động|apt-mark showauto
apt_manual|Gói cài chủ động|apt-mark showmanual
apt_hold|Gói bị giữ phiên bản|apt-mark showhold
apt_targets|Đích chỉ mục APT|apt-get indextargets --format $(IDENTIFIER)
apt_auto_remove|Mô phỏng dọn gói thừa|apt-get -s autoremove
apt_upgrade_plan|Mô phỏng nâng cấp giữ phụ thuộc|apt-get -s upgrade
apt_dist_plan|Mô phỏng nâng cấp đổi phụ thuộc|apt-get -s dist-upgrade
apt_satisfy|Kiểm tra phụ thuộc apt|apt-get -s check
snap_revisions|Các bản Snap lưu cục bộ|snap list --all
snap_changes|Lịch sử thay đổi Snap|snap changes
snap_slots|Các kết nối Snap|snap connections
snap_backups|Bản lưu Snap|snap saved
snap_services|Dịch vụ do Snap quản lý|snap services
snap_schedule|Lịch làm mới Snap|snap refresh --time
flatpak_apps|Ứng dụng Flatpak|flatpak list --app
flatpak_sdks|Môi trường chạy Flatpak|flatpak list --runtime
flatpak_usage|Ứng dụng Flatpak đang mở|flatpak ps
flatpak_history|Lịch sử Flatpak|flatpak history
flatpak_remotes|Kho Flatpak đã khai báo|flatpak remotes
base_release|Thông tin bản phát hành|lsb_release -a
kernel_release|Phiên bản kernel đang chạy|uname -r
kernel_build|Thông tin build kernel|uname -v
word_size|Số bit kiểu long|getconf LONG_BIT
page_size|Kích thước trang nhớ|getconf PAGESIZE
tick_rate|Nhịp đồng hồ tiến trình|getconf CLK_TCK
arg_budget|Giới hạn đối số chương trình|getconf ARG_MAX
path_budget|Độ dài đường dẫn gốc|getconf PATH_MAX /
name_budget|Độ dài tên tệp trên phân vùng gốc|getconf NAME_MAX /
glibc|Phiên bản thư viện C|getconf GNU_LIBC_VERSION
link_cache|Thư viện động đã lập chỉ mục|ldconfig -p
loader_paths|Đường tìm thư viện của GCC|gcc -print-search-dirs
gcc_target|Kiến trúc đích GCC|gcc -dumpmachine
compiler_matrix|Biến thể trình biên dịch|gcc -print-multi-lib
pkg_config|Gói phát triển pkg-config|pkg-config --list-all
python_paths|Thư mục Python của hệ thống|python3 -I -m site
java_runtimes|Máy ảo Java được quản lý|update-java-alternatives -l
node_abi|Phiên bản ABI Node|node -p process.versions.modules
perl_arch|Kiến trúc chạy Perl|perl -V:archname
ruby_platform|Nền tảng Ruby|ruby -e puts(RUBY_PLATFORM)
cmake_generators|Khả năng máy tạo CMake|cmake -E capabilities
virtualization|Kiểu ảo hóa|systemd-detect-virt
container_runtime|Kiểu vùng chứa|systemd-detect-virt --container
boot_duration|Thời gian các pha khởi động|systemd-analyze time
boot_blame|Dịch vụ làm chậm khởi động|systemd-analyze blame
boot_chain|Chuỗi phụ thuộc chặn khởi động|systemd-analyze critical-chain
boot_default|Đích khởi động mặc định|systemctl get-default
system_state|Trạng thái tổng thể systemd|systemctl is-system-running
jobs|Việc đang chờ systemd|systemctl list-jobs
timers|Lịch hẹn giờ systemd|systemctl list-timers --all
sockets|Socket được systemd kích hoạt|systemctl list-sockets --all
targets|Các đích hoạt động|systemctl list-units --type=target
paths|Theo dõi thay đổi đường dẫn|systemctl list-units --type=path --all
automounts|Điểm gắn tự động|systemctl list-units --type=automount --all
slices|Phân nhóm tài nguyên|systemctl list-units --type=slice
failed|Đơn vị systemd gặp lỗi|systemctl --failed
masked|Dịch vụ bị khóa|systemctl list-unit-files --state=masked
enabled|Dịch vụ bật khi khởi động|systemctl list-unit-files --state=enabled
dropins|Tùy chỉnh chồng lên systemd|systemd-delta
unit_paths|Đường nạp tệp đơn vị|systemd-analyze unit-paths
sleep_blockers|Ứng dụng ngăn ngủ|systemd-inhibit --list
power_profile|Cấu hình điện đang dùng|powerprofilesctl get
power_choices|Chế độ nguồn hỗ trợ|powerprofilesctl list
batteries|Thiết bị lưu điện|upower -e
backlight|Độ sáng màn hình|brightnessctl info
cooling|Tình trạng quạt và tản nhiệt|acpi -c
battery_time|Ước lượng thời gian pin|acpi -b
journal_space|Dung lượng nhật ký|journalctl --disk-usage
journal_boots|Các mốc khởi động|journalctl --list-boots
journal_fields|Trường dữ liệu nhật ký|journalctl --fields
clock|Trạng thái đồng hồ|timedatectl status
ntp_state|Đồng bộ đồng hồ|timedatectl timesync-status
timezones|Múi giờ khả dụng|timedatectl list-timezones
locale_list|Ngôn ngữ hệ thống đã tạo|locale -a
charmaps|Bảng ký tự khả dụng|locale -m
locale_encoding|Mã hóa cục bộ|locale charmap
locale_currency|Định dạng tiền tệ|locale -k LC_MONETARY
locale_week|Lịch và ngày đầu tuần|locale -k LC_TIME
locale_numbers|Dấu phân cách số|locale -k LC_NUMERIC
input_layout|Bàn phím và locale|localectl status
keymaps|Bảng phím console|localectl list-keymaps
xkb_models|Mẫu bàn phím X11|localectl list-x11-keymap-models
xkb_layouts|Bố cục bàn phím X11|localectl list-x11-keymap-layouts
xkb_options|Tùy chọn bàn phím X11|localectl list-x11-keymap-options
input_method|Bộ gõ hiện hành|ibus engine
input_choices|Các bộ gõ có sẵn|ibus list-engine
fonts|Họ phông cài sẵn|fc-list : family
vi_fonts|Phông có ký tự tiếng Việt|fc-list :lang=vi family
font_fallback|Thứ tự phông dự phòng|fc-match -s
font_config|Tệp cấu hình fontconfig|fc-conflist
font_languages|Ngôn ngữ fontconfig|fc-list : lang
shell_version|Phiên bản GNOME Shell|gnome-shell --version
extensions|Tiện ích GNOME đang dùng|gnome-extensions list --enabled
schemas|Lược đồ GSettings|gsettings list-schemas
desktop_sessions|Phiên đồ họa khả dụng|ls -1 /usr/share/xsessions
wayland_sessions|Phiên Wayland có sẵn|ls -1 /usr/share/wayland-sessions
desktop_dirs|Thư mục dữ liệu XDG|systemd-path search-shared
user_runtime|Thư mục chạy người dùng|systemd-path user-runtime
preferred_browser|Trình duyệt mặc định|xdg-settings get default-web-browser
monitor_layout|Sắp xếp màn hình X11|xrandr --listmonitors
screen_extensions|Phần mở rộng X11|xdpyinfo -queryExtensions
gpu_gl|Bộ kết xuất OpenGL|glxinfo -B
gpu_vk|Khả năng Vulkan|vulkaninfo --summary
gpu_va|Giải mã video phần cứng|vainfo
audio_server|Máy chủ âm thanh|pactl info
audio_sinks|Thiết bị xuất âm thanh|pactl list short sinks
audio_sources|Thiết bị thu âm|pactl list short sources
audio_modules|Mô đun PulseAudio|pactl list short modules
audio_graph|Sơ đồ PipeWire|wpctl status
alsa_play|Phần cứng phát ALSA|aplay -l
alsa_record|Phần cứng thu ALSA|arecord -l
video_nodes|Thiết bị Video4Linux|v4l2-ctl --list-devices
media_formats|Định dạng đa phương tiện|ffmpeg -hide_banner -formats
media_codecs|Bộ mã hóa giải mã|ffmpeg -hide_banner -codecs
media_filters|Bộ lọc xử lý media|ffmpeg -hide_banner -filters
media_accel|Tăng tốc FFmpeg|ffmpeg -hide_banner -hwaccels
gst_plugins|Tiện ích GStreamer|gst-inspect-1.0
printers|Máy in đã cấu hình|lpstat -p
print_default|Máy in mặc định|lpstat -d
print_jobs|Hàng đợi in|lpstat -o
cpu_topology|Cấu trúc luồng lõi CPU|lscpu -e
cpu_cache|Bộ đệm CPU|lscpu -C
cpu_visible|CPU khả dụng cho ứng dụng|nproc
cpu_installed|Tổng CPU logic|nproc --all
numa|Phân vùng bộ nhớ NUMA|numactl --hardware
numa_stats|Cấp phát theo nút NUMA|numastat
memory_blocks|Khối RAM trực tuyến|lsmem
memory_slots|Thông tin bộ nhớ tổng hợp|free -b -w
swap_units|Thiết bị hoán đổi|swapon --show --bytes
zram|Bộ nhớ nén zram|zramctl
huge_pages|Trang lớn được cấp|hugeadm --pool-list
block_layout|Hình học thiết bị khối|lsblk -t
block_trim|Khả năng thu hồi khối|lsblk -D
block_filesystems|Các phân vùng có hệ tệp|lsblk -f
mount_types|Kiểu hệ tệp đang gắn|findmnt -rn -o TARGET,FSTYPE
fstab_validation|Kiểm tra bảng phân vùng tĩnh|findmnt --verify
root_stats|Đặc điểm hệ tệp gốc|stat -f /
inode_pressure|Tỷ lệ inode đã dùng|df -i -l
space_local|Dung lượng đĩa nội bộ theo byte|df -B1 -l
disk_activity|Lưu lượng đĩa trung bình|iostat -dx
io_pressure|Tình trạng chờ thiết bị|vmstat -d
vm_summary|Tổng hợp hoạt động bộ nhớ|vmstat -s
vm_forks|Tổng tiến trình đã sinh|vmstat -f
cpu_activity|Tải từng lõi|mpstat -P ALL
kernel_modules|Mô đun đã nạp|lsmod
dkms|Tình trạng mô đun ngoài nhân|dkms status
usb_tree|Cây thiết bị USB|lsusb -t
pci_tree|Cây bus PCI|lspci -t
pci_drivers|Trình điều khiển PCI|lspci -k
input_devices|Thiết bị trỏ X11|xinput list --short
thermal_sensors|Cảm biến nhiệt dạng JSON|sensors -j
frequency_policy|Chính sách xung nhịp|cpupower frequency-info -p
idle_policy|Trạng thái nghỉ CPU|cpupower idle-info
kernel_time|Thời gian từ khi bật máy|uptime -p
boot_time|Thời điểm bật máy|uptime -s
process_states|Trạng thái lập lịch tiến trình|ps -eo stat,comm
cpu_consumers|Tiến trình xếp theo CPU|ps -eo pid,comm,pcpu --sort=-pcpu
ram_consumers|Tiến trình xếp theo RAM|ps -eo pid,comm,rss --sort=-rss
thread_counts|Số luồng theo tiến trình|ps -eo pid,comm,nlwp --sort=-nlwp
scheduler_classes|Lớp lập lịch và mức ưu tiên|ps -eo pid,comm,cls,ni,pri
process_tree|Quan hệ cha con tiến trình|pstree -p
cgroup_layout|Cây cgroup đang hoạt động|systemd-cgls --no-pager
file_locks|Khóa tệp trong hệ điều hành|lslocks -o COMMAND,PID,TYPE,MODE
shm_stats|Bộ nhớ chia sẻ IPC|ipcs -m -u
queue_stats|Hàng đợi thông điệp IPC|ipcs -q -u
semaphore_stats|Semaphore IPC đang dùng|ipcs -s -u
ipc_limits|Giới hạn IPC|ipcs -l
device_counts|Loại thiết bị khối và ký tự|cat /proc/devices
filesystem_drivers|Trình điều khiển hệ tệp|cat /proc/filesystems
clock_sources|Nguồn đồng hồ phần cứng|cat /sys/devices/system/clocksource/clocksource0/available_clocksource
memory_fragmentation|Phân mảnh khối RAM|cat /proc/buddyinfo
interrupt_load|Phân bố ngắt mềm|cat /proc/softirqs
io_totals|Bộ đếm I/O theo ổ|cat /proc/diskstats
load_trend|Tải trung bình 1 5 15 phút|cat /proc/loadavg
network_totals|Lưu lượng giao diện nội bộ|cat /proc/net/dev
socket_usage|Thống kê bộ nhớ socket|cat /proc/net/sockstat
ipv6_usage|Bộ nhớ socket IPv6|cat /proc/net/sockstat6
driver_stats|Số lần gián đoạn xử lý mạng|cat /proc/net/softnet_stat
connection_totals|Tổng socket theo loại|ss -s
link_counters|Lỗi truyền nhận từng liên kết|ip -s link
resolver_stats|Thống kê bộ đệm DNS cục bộ|resolvectl statistics
wifi_state|Trạng thái sóng vô tuyến|nmcli radio
connectivity|Trạng thái NetworkManager|nmcli general status
net_queue|Hàng đợi lưu lượng|tc -s qdisc show
transport_totals|Bộ đếm ngăn xếp mạng|nstat -azs
bridge_usage|Bộ đếm cầu mạng|bridge -s link
wireless_quality|Chất lượng liên kết không dây|cat /proc/net/wireless
zone_load|Thống kê cấp phát theo vùng nhớ|cat /proc/zoneinfo"""


def register_ubuntu_commands(mcp):
    def bind(key: str, desc: str, command: str):
        argv = shlex.split(command)

        @mcp.tool(name="ubu_" + key, description=f"Ubuntu · {desc} · {command} (local/wsl/preview)")
        def diagnose(target: str = "local") -> dict:
            return run(argv, target)

    for line in COMMANDS.splitlines():
        bind(*line.split("|", 2))

