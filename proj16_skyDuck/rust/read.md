# SkyDuck Rust 4.0.0

## Thao tác tại máy trong Smart Act

Auto, Flash và Pro dùng chung bộ thực thi Rust. Ask và Guide không thực thi chuỗi hành động. Live vẫn dùng luồng riêng.

- Với yêu cầu mở ứng dụng rồi làm việc tiếp, SkyDuck có thể tìm và kích hoạt cửa sổ ngay trước lần hỏi Gemini đầu tiên. Ví dụ “Mở Zalo rồi tìm Anh Thư”. Chỉ dẫn sau khi mở vẫn cần model nếu không khớp cú pháp cục bộ.
- Với lệnh có nhãn và nội dung đầy đủ như bên dưới, Rust thử chạy toàn bộ tại máy. Dùng tên app thật, dấu ngoặc kép thẳng và đúng nhãn Windows UI Automation. Chuỗi tối đa 6 bước sau lệnh mở, nối bằng “ rồi ”. Khi không tìm thấy nhãn hoặc có nhãn trùng, lệnh cục bộ dừng tại bước đó.
- Khi Gemini điều phối một yêu cầu phức tạp, công cụ local_sequence có thể gom tới 6 bước cùng cửa sổ trong một lần gọi. Rust trả số bước đã thực hiện cùng nguyên nhân dừng để model quan sát tiếp. Cần thêm lượt API khi model lập kế hoạch hoặc kiểm chứng kết quả.
- Bộ thực thi kiểm tra lại tên, loại, vị trí và cửa sổ. Khi vừa đợi hoặc đặt con trỏ vào một ô có nhãn rõ, bước tiếp theo có thể dùng lại thông tin ô trong chính chuỗi đó. Nếu vị trí cũ mất hiệu lực trước khi thao tác, Rust tìm lại một lần. Không tự lặp thao tác có kết quả chưa rõ.
- Bước điền chỉ dùng với ô Edit có tên, cho phép ghi, hỗ trợ ValuePattern và không phải mật khẩu. Ô có sẵn nội dung khác sẽ không bị ghi đè. Rust đọc lại giá trị vừa đặt. Chuỗi cục bộ không bấm Enter hay nút gửi. Một số ứng dụng có thể cập nhật ngay khi giá trị thay đổi.

Ví dụ cú pháp cho ứng dụng giả định có ô “Tên” và tab “Hồ sơ”.

~~~text
Mở Example Studio rồi chọn tab "Hồ sơ" rồi đợi ô "Tên" rồi nhập "An" vào ô "Tên"
Mở Example Studio rồi chọn mục "Dự án" rồi đợi chữ "Tổng quan"
Mở Example Studio rồi chọn ô "Tên"
~~~

Ngoài cú pháp trên, hãy dùng ngôn ngữ tự nhiên như trước. Nếu có khóa API, yêu cầu tự do có thể gửi nội dung và ảnh tới Gemini. Không đưa mật khẩu hoặc thông tin bí mật vào lệnh.

## Nhận diện và chờ tại máy

SkyDuck dùng Windows OCR với ngôn ngữ đã cài trong hồ sơ Windows. Khi model chỉ rõ một nhãn điều hướng gần tọa độ, Rust thử nhận diện dòng chữ khớp duy nhất trong vùng lân cận và kiểm tra lại cửa sổ cùng hình ảnh trước khi bấm. Khi không đọc được, có nhãn trùng, bấm lặp, nút nhỏ hoặc ô soạn, agent có thể cần gửi ảnh cắt cho Gemini. Bước đợi chữ trong chuỗi cục bộ yêu cầu OCR hoạt động. Khi không có gói ngôn ngữ phù hợp, bước này có thể hết thời gian.

Khi có vùng theo dõi hợp lệ, Smart so sánh các điểm ảnh trong vùng. Hai lần phát hiện liên tiếp mới đánh thức agent trước thời hạn. Nếu không xác định vùng, SkyDuck so sánh toàn màn hình. Hết thời gian vẫn cần quan sát lại. Thay đổi giao diện chưa xác nhận được nội dung mới.

Copy log ghi [LOCAL] cho bước cục bộ, [OCR] cho kết quả nhận diện và [USAGE] cho số lần gửi yêu cầu Smart. plan gồm các lần hỏi model chính, crop gồm lần căn vị trí qua ảnh cắt. total là tổng hai loại kể cả thử lại. Đây là số đếm ở phía ứng dụng, không phải số liệu tính phí của Google.

## Lịch sử tác vụ

Mở biểu tượng hội thoại trên thanh nổi, chọn Lịch sử rồi gõ từ khóa. Mỗi dòng cho biết thời điểm, chế độ, lựa chọn model, số lần bắt đầu thao tác và thời lượng tính cả lúc tạm dừng. Nhãn Đã kết thúc chỉ cho biết lượt xử lý đã dừng. Hãy kiểm tra kết quả trong ứng dụng đích. Dùng lại chép tiêu đề vào thanh lệnh. Kiểm tra và chỉnh lại trước khi nhấn Enter, nhất là lệnh dài hoặc đã được điều chỉnh giữa chừng.

Mặc định chỉ giữ 50 tác vụ gần nhất trong phiên. Nếu bật Lưu tiêu đề và số liệu trên máy, SkyDuck ghi tiêu đề lệnh (tối đa 240 ký tự, gồm cả chỉ dẫn bổ sung) và các số liệu trên vào thư mục SkyDuck trong Local AppData của tài khoản Windows. Dữ liệu dạng văn bản thuần có thể chứa tên người hoặc nội dung riêng tư từ yêu cầu. Tệp lịch sử không có ảnh, câu trả lời hay tham số công cụ. Tắt tùy chọn để xóa bản lưu trên máy và tiếp tục dùng lịch sử trong phiên. Nút thùng rác xóa cả hội thoại và danh sách tác vụ khi không bận. Log xuất bằng Copy log là dữ liệu riêng.

## Con trỏ và kiểm tra màn hình

Con trỏ minh họa di chuyển trong 130 ms và hiện vòng phản hồi quanh điểm bấm. Hoạt ảnh không thay đổi tọa độ gửi cho Windows. Khi Smart làm việc, thay đổi cục bộ quanh mục tiêu bấm đầu tiên có thể khiến cả nhóm lệnh được bỏ qua để quan sát lại. Smart chỉ giữ ảnh toàn màn hình mới nhất trong yêu cầu thông thường, kèm ảnh gốc khi cần xem vùng phóng to.

## Làm việc cùng SkyDuck trên desktop

Trong Auto, Flash hoặc Pro, chọn Act để giao việc. Khi Smart đang chạy, bạn có thể bấm chuột, cuộn hoặc gõ trực tiếp bên ngoài giao diện SkyDuck để tạm dừng. Di chuột đơn thuần không dừng. Nút điều khiển của SkyDuck và thao tác trong lúc ứng dụng đang chờ bạn xác nhận không kích hoạt nhường quyền. Tính năng này cần Windows cho phép nhận sự kiện đầu vào. Nút Dừng và Esc vẫn dùng được độc lập.

- Muốn tiếp tục sau khi tự thao tác, đưa cửa sổ cần dùng lên trước rồi bấm nút phát. Khi đang tạm dừng, bạn cũng có thể nhập yêu cầu bổ sung và nhấn Enter để tiếp tục với mục tiêu mới.
- Smart kiểm tra mức thay đổi của màn hình chính ngay trên máy khi đợi phản hồi AI. Nếu khung hình thay đổi lớn trước một thao tác phụ thuộc màn hình, Smart bỏ lượt thao tác đó và quan sát lại. Các mẫu kiểm tra cục bộ không tạo luồng video gửi lên mạng. Một thay đổi nhỏ vẫn có thể lọt qua.
- Thanh nổi hiện bước hiện tại nếu có kế hoạch. Mở biểu tượng hội thoại để xem chi tiết. Nút thanh trượt mở lựa chọn model và các tùy chỉnh. Khi tác vụ chạy, nút Dừng kết thúc tác vụ.
- Ask, Guide và Live giữ cơ chế tương tác riêng. Voice chưa được bật.

## Điều khiển

- Bấm Act để chuyển qua Ask và Guide. Ask chỉ trả lời, Guide có thể đánh dấu màn hình và chờ người dùng. Act có thể thao tác trên desktop. Live chỉ có Act.
- Auto là mặc định nếu chưa đặt SKYD_BRAIN. Mở nút thanh trượt rồi bấm nhãn model để chuyển qua Flash, Pro và Live. Các giá trị cấu hình tương ứng là auto, smart_flash, smart_pro và live.
- Ctrl+Alt+Space đưa con trỏ vào thanh lệnh. Khi Smart đang chạy, nhập điều chỉnh rồi nhấn Enter để lập kế hoạch lại trên ảnh mới. Pause rồi Resume cũng quan sát lại. Esc hủy, Esc hai lần thoát. Thao tác đã được Windows tiếp nhận có thể vẫn hoàn tất.
- Nút thanh trượt mở Telex, tự focus, độ phân giải tối đa và thông số kỹ thuật. Nhấn dòng kế hoạch trong hội thoại để xem các bước khi model đã tạo kế hoạch.
- Smart giới hạn 40 lượt xử lý mỗi việc, tối đa 12 giai đoạn trong một kế hoạch. Số giai đoạn do model đề xuất. Tiến độ không xác nhận kết quả thực tế.
- Smart Act nhận lệnh “mở notepad”, “mở chrome”, “/focus tiêu đề” và “/google C++ & Rust” mà không gọi Gemini. Lệnh tìm kiếm gửi truy vấn tới Google qua trình duyệt mặc định.
- Với lệnh AI, ảnh màn hình chính và ngữ cảnh có thể được gửi đến Gemini. Live gửi ảnh theo thay đổi khi phiên hoạt động. Đóng nội dung riêng tư trước khi dùng. Smart giữ tối đa 5 cặp yêu cầu và phản hồi rút gọn trong RAM. Nút xóa lịch sử không xóa log trên đĩa.
- Đặt GEMINI_API_KEY hoặc GOOGLE_API_KEY trong môi trường để dùng AI. Kiểm tra GEMINI_SMART_MODEL, GEMINI_PRO_MODEL và GEMINI_LIVE_MODEL nếu tài khoản không có quyền dùng model mặc định.

Auto giữ model Flash khi chưa cấu hình GEMINI_PRO_MODEL. Nếu model phụ trả lỗi 404, Smart thử lại yêu cầu bằng Flash và không chọn lại model lỗi trong phiên đó.

## Hạn mức Gemini trong Smart

Một bước có thể cần nhiều yêu cầu đến Gemini. SkyDuck tính cả lượt phân tích, xác định vị trí bằng ảnh cắt và thử lại. Theo [thông báo của Google](https://aistudio.google.com/docs/deprecations), gemini-2.5-flash được chuyển tới gemini-3.5-flash-lite. SkyDuck gộp hai tên này khi đếm lượt, vẫn dùng tên model cấu hình cho yêu cầu API.

Mặc định SkyDuck gửi tối đa 15 yêu cầu trong cửa sổ trượt 61 giây cho từng nhóm model, gồm 1 giây dự phòng. Có thể đặt SKYD_GEMINI_RPM bằng số nguyên dương theo [hạn mức thực tế của dự án](https://aistudio.google.com/rate-limit). Đây là giới hạn cục bộ. [Google tính theo dự án](https://aistudio.google.com/docs/rate-limits) nên một tiến trình khác cũng có thể dùng chung hạn mức. Bộ đếm dùng chung giữa tác vụ trong cùng phiên Smart, giữ trong RAM và không theo dõi thiết bị khác.

Khi gần hết lượt, thanh nổi đếm ngược. Esc hủy tác vụ. Nếu Gemini trả 429, SkyDuck ưu tiên thời gian do máy chủ cung cấp, thử lại yêu cầu bị từ chối tối đa 3 lần và hạ mức gửi trong phiên khi nhận được hạn mức phút thấp hơn. Khi nhận diện giới hạn ngày, mức bằng 0 hoặc yêu cầu chờ trên 2 phút, SkyDuck dừng và báo lý do. Việc đợi không tự phát lại các thao tác chuột hoặc phím đã thực hiện. Trong Act, agent kiểm tra lại màn hình trước khi thực hiện hành động sau khi chờ.

Trong Copy log, [API] ghi loại yêu cầu, nhóm model và số lượt cục bộ. [RATE-LIMIT] ghi thời gian chờ hoặc lý do dừng. [REFINE] exact crop cache hit nghĩa là SkyDuck đã dùng lại kết quả xác định vị trí, không gửi thêm ảnh cắt. Bộ nhớ tạm giữ một vùng ảnh trong RAM của tác vụ và chỉ dùng lại trong 45 giây khi cửa sổ, mục tiêu, vị trí và ảnh cắt giống hệt. Bấm lặp liên tiếp hoặc yêu cầu chính xác cao vẫn kiểm tra lại.

## Mở ứng dụng và chuyển cửa sổ

Trong Smart Act, SkyDuck thử xử lý lệnh đơn “mở tên ứng dụng” tại máy. Cùng một quy trình áp dụng cho ứng dụng mới và ứng dụng quen thuộc. SkyDuck tìm cửa sổ theo tiến trình đang chạy, đọc đường dẫn ứng dụng do Windows đăng ký, kiểm tra thư mục cài đặt thông dụng và tìm shortcut theo tên. Danh sách shortcut từ Start Menu và Desktop được giữ trong RAM tối đa 60 giây. Một số tên gọi tắt và tiện ích Windows có tên thực thi riêng để tương thích. URL vẫn đi qua trình duyệt mặc định.

Khi nhiều cửa sổ cùng khớp, SkyDuck ưu tiên cửa sổ đang hoạt động thuộc ứng dụng đích. Nếu vẫn chưa rõ, Smart có thể tìm theo từ khóa và chọn lại bằng tiêu đề đầy đủ hoặc hỏi bạn. Lệnh “/focus tiêu đề” chỉ chuyển cửa sổ đang có. SkyDuck không tự chạy shortcut chỉ vì tên gần giống. Ứng dụng đóng gói qua Store, shortcut khởi chạy qua chương trình trung gian và cửa sổ chạy quyền quản trị có thể không xác minh được.

Lệnh nhiều bước, hoặc lệnh mở không có kết quả duy nhất khi đã cấu hình API, có thể gọi Gemini. Kết quả truy vấn gồm tối đa 8 tiêu đề cửa sổ và 8 tên shortcut phù hợp mỗi lần. Đóng cửa sổ có tiêu đề riêng tư trước khi giao việc. Smart có thể dùng kết quả tìm kiếm để phân biệt cửa sổ, chờ đúng một phần tử theo nhãn và loại tối đa 10 giây, rồi đọc lại màn hình. Mỗi lần kiểm tra trong thời gian chờ chạy tại máy.

Mỗi lệnh mở ứng dụng hoặc chuyển cửa sổ có giới hạn chờ 5 giây. Khi quá hạn, SkyDuck dừng tác vụ và không thử mở tiếp. Windows vẫn có thể hoàn tất một yêu cầu đã nhận. Thời gian chờ model và quan sát màn hình được tính riêng. Trong Copy log, [LAUNCH] ghi bước đang thực hiện, kết quả và thời lượng. [PAUSE] và [RESUME] ghi khi Smart tạm dừng và tiếp tục.

## Bấm và nhập theo giao diện đang hiện

Smart ưu tiên phần tử Windows UI Automation có nhãn, loại và vị trí khớp. Khi chỉ có tọa độ chưa xác minh, mặc định Smart gửi ảnh cắt quanh mục tiêu cho Gemini trước khi bấm. Việc này có thể tốn thêm thời gian và lượt API. Đặt SKYD_FAST_CLICK=1 để bỏ qua lượt kiểm tra tự động ở lần bấm thông thường. Nút nhỏ được đánh dấu cần độ chính xác cao và lần bấm lặp vẫn được kiểm tra.

Trong Smart Act, SkyDuck kiểm tra ô nhập qua UI Automation, TextPattern2, con trỏ Windows và MSAA. Nếu chưa xác định được ô đích hoặc đang ở ô khác, agent có thể quan sát lại để chọn ô trước khi hỏi bạn. Ô mật khẩu hoặc ô bị khóa mà Windows nhận diện sẽ bị chặn. Trong hộp thoại xác nhận, hãy kiểm tra đích và nội dung trước khi cho phép. Hủy hoặc chờ quá 120 giây sẽ dừng tác vụ.

Trong hội thoại nhiều lượt, SkyDuck có thể đối chiếu tên cửa sổ, nơi nhận phím và mẫu vùng tiêu đề trong RAM để tiếp tục ở cùng ô soạn. Vùng đối chiếu có thể lấy từ tiêu đề nhìn thấy trên màn hình hoặc suy ra từ bố cục có thanh tìm kiếm bên cạnh. Đây là kiểm tra thay đổi giao diện, không xác minh danh tính người nhận. Khi thiếu bằng chứng hoặc bố cục thay đổi, ứng dụng có thể yêu cầu xác nhận lại.

Khi bạn bấm, cuộn, gõ hoặc chuyển tab bằng bàn phím, Smart tạm dừng và nhắc bạn bấm Tiếp tục. Trạng thái ô cũ bị bỏ khi tạm dừng hoặc chuyển mục tiêu. Sau khi chờ phản hồi, Smart đọc lại màn hình kể cả khi hết thời gian chờ. Phát hiện thay đổi trên màn hình không có nghĩa là có tin mới.

Trong Copy log, [FRAME] ghi kích thước ảnh, [REFINE] ghi tọa độ chuẩn hóa trên thang 0 đến 1000, [CLICK] ghi tọa độ pixel và [FOCUS] ghi quyết định kiểm tra ô nhập. Verified cho biết Windows nhận diện ô nhập, Continue cho biết đang dùng lại ô chat, Confirm là cần bạn xác nhận, Pause là có thay đổi và Block là ô được bảo vệ. Timeout sau cú bấm chỉ có nghĩa là thay đổi trên màn hình chưa vượt ngưỡng phát hiện.

## Chạy bản Dev
```powershell
.\rust\dev.ps1
```
Hoặc:
```powershell
cargo run --manifest-path rust\Cargo.toml
```

## Chạy bản Release trên Windows có WebView2 Runtime
```powershell
cargo build --release --manifest-path rust\Cargo.toml
.\rust\target\release\skyduck_rs.exe
```

Giữ WebView2Loader.dll cạnh chương trình nếu bản build cần DLL này. Khi chạy từ repo, WebView ưu tiên HTML trong thư mục ui rồi mới dùng bản nhúng.

## Kiểm thử từ thư mục gốc

```powershell
cargo test --offline --manifest-path rust\Cargo.toml
node rust\ui\smoke.cjs
```

## Benchmark và kiểm tra WebView2
```powershell
.\rust\target\release\skyduck_rs.exe --bench
.\rust\target\release\skyduck_rs.exe --ui-test
```

# ---
.\rust\target\release\skyduck_rs.exe