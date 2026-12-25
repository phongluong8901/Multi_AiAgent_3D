# Công cụ MCP cho Ubuntu, tài liệu và giao diện

Các mô-đun đăng ký từng tên với SDK MCP. Mỗi mục có mô tả tiếng Việt và dùng chung bộ thực thi theo nhóm. Khi sửa một mục, tìm khóa trong danh mục của mô-đun. Giữ tên khóa ổn định để quy trình đã lưu tiếp tục chạy.

| Nhóm | Số mục | Công việc |
|---|---:|---|
| [Chẩn đoán Ubuntu](servers/linux_ubuntu/ubuntu_commands.py) | 200 | Kiểm tra gói, CPU, đĩa, âm thanh, nhật ký và dịch vụ |
| [Tra cứu](servers/linux_ubuntu/ubuntu_lookup.py) | 100 | Tra gói, thư viện, mô-đun hoặc phần mềm theo tên |
| [Bộ lọc GNU](servers/linux_ubuntu/ubuntu_filters.py) | 100 | Xử lý dữ liệu qua đầu vào chuẩn |
| [Chỉ số kernel](servers/linux_ubuntu/ubuntu_metrics.py) | 200 | Đo một chỉ số, so với lần trước và ngưỡng |
| [systemd và GNOME](servers/linux_ubuntu/ubuntu_settings.py) | 300 | So sánh 200 thuộc tính unit và 100 tùy chọn desktop |
| [Cấu hình sysctl](servers/linux_ubuntu/ubuntu_sysctl.py) | 100 | Tìm khai báo lặp, xung đột và độ lệch khi chạy |
| [PC](servers/pc/office_parts_tools.py) | 100 | Kiểm kê thành phần XML trong Word, Excel và PowerPoint |
| [Browser](servers/browser/dom_contract_tools.py) | 100 | Xác định vị trí DOM cần kiểm tra trên trang Playwright đang mở |
| [Web](servers/web_dev/responsive_css_tools.py) | 100 | Sinh CSS theo tên lớp, hỗ trợ bố cục co giãn và in ấn |

## Chọn môi trường

- `target=local` chạy trực tiếp trên Linux. Trên hệ điều hành khác, lệnh trả nguyên nhân và không chạy.
- `target=wsl` chạy trong bản phân phối WSL mặc định của Windows. Chọn môi trường có Ubuntu và tiện ích cần thiết. Một số lệnh cần GNOME, systemd, phần cứng hoặc phần mềm tùy chọn.
- `target=preview` trả câu lệnh trước khi chạy. Tham số `text` của bộ lọc được đưa qua stdin, không ghép vào dòng lệnh.
- Với bản chụp đã có, truyền `snapshot` cho chỉ số, unit hoặc GNOME. Với sysctl, truyền `config` và `current`. Cách này không cần Linux.
- Đọc `executed`, `returncode`, `error` và `truncated` khi dùng lệnh. Kết quả lệnh giới hạn 48.000 byte và 12 giây. Không dùng đầu ra bị cắt để kết luận dữ liệu đầy đủ. Một số lệnh trả mã khác không để báo một trạng thái, ví dụ grep trả 1 nếu không có dòng khớp.

## Thử trong Tool Playground

Dùng tên MCP đầy đủ khi đi qua bộ định tuyến của ứng dụng. Khi gọi trực tiếp SDK, bỏ tiền tố server đến hết hai dấu gạch dưới.

| Tên trong ứng dụng | Đối số JSON |
|---|---|
| `mcp_linux_ubuntu__ubu_find_depends` | `{"name":"curl","target":"preview"}` |
| `mcp_linux_ubuntu__ubu_meminfo_memavailable` | `{"snapshot":"MemAvailable: 5400 kB","previous":"MemAvailable: 4000 kB","threshold":"5000"}` |
| `mcp_linux_ubuntu__ubu_unit_activestate` | `{"unit":"cups.service","expected":"active","snapshot":"ActiveState=inactive"}` |
| `mcp_linux_ubuntu__ubu_conf_vm_swappiness` | `{"config":"vm.swappiness=30\\nvm.swappiness=20","current":"30"}` |
| `mcp_pc__pc_xlsx_inspect_mergecell` | `{"path":"D:/Reports/sample.xlsx","limit":20}` |
| `mcp_browser__br_contract_upload_encoding` | `{"limit":10}` |
| `mcp_web_dev__web_css_auto_shelf` | `{"class_name":"product-grid"}` |

Các quy tắc DOM chỉ nêu vị trí cần xem xét. Chúng không tự kết luận trang vi phạm tiêu chuẩn. Bộ đọc Office kiểm tra thành phần XML, không mở Office, chạy macro hay tải nội dung liên kết. CSS trả về dưới dạng văn bản.

## Kiểm thử

Từ thư mục gốc dự án, dùng môi trường Python đã cài MCP và Chromium của Playwright.

```powershell
.venv/Scripts/python.exe -B -X utf8 mcp-tools/test_expansion.py
```

Bộ kiểm thử nạp mọi server đang bật. Nó gọi các mục mới qua SDK bằng dữ liệu mẫu, chế độ xem trước, Chromium và tệp tạm. Tên, mô tả, lệnh mẫu, selector và CSS được so trùng trong phạm vi tương ứng. Kiểm thử này không chứng minh mọi tiện ích tùy chọn đều có trên từng máy Ubuntu.

