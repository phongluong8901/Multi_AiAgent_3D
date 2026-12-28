# Rà soát Math Studio theo lớp

**Bản hiện hành** được tạo từ dữ liệu chạy thật tại [Báo cáo kiểm kê](MATH_AUDIT.md), [đối chiếu chi tiết](math_targets.csv) và [toàn bộ thẻ](math_cards.csv). Chạy `npm run test:math -- --report` để cập nhật. Báo cáo phân biệt liên kết nội dung, số bước và mã mô hình. Đây là danh mục được biên soạn cho dự án, có các mục chọn lọc và một số mục gộp.

## Mốc cũ trước khi thay bộ kiểm tra 120 mục

Các bảng và số lượng dưới đây lưu kết quả đợt trước để đối chiếu lịch sử.

Đối chiếu bước đầu theo [Chương trình môn Toán 2018](https://thcsvotruongtoanvc.edu.vn/image/catalog/THONG%20TU%2032%20CTR%20GDPT%202018/3--CT_Toan.pdf). Một bài có một thẻ chính và có thể có nhiều thẻ mở rộng. Bảng tính cả các chuyên đề vượt chương trình. Số lượng thẻ không xác nhận mức bao phủ chương trình.

| Lớp | Bài chính | Mở rộng | Tổng thẻ | Thêm đợt này | Nội dung tiêu biểu |
|---:|---:|---:|---:|---:|---|
| 1 | 31 | 81 | 112 | 4 | Tách số để qua chục |
| 2 | 31 | 76 | 107 | 4 | Chắc chắn, có thể và không thể |
| 3 | 36 | 97 | 133 | 25 | Giá trị hàng, làm tròn, góc vuông, đường tròn, bảng số liệu, phép thử |
| 4 | 37 | 109 | 146 | 19 | Làm tròn, góc, đường vuông góc và song song, cột, kiểm đếm |
| 5 | 34 | 116 | 150 | 4 | Tỉ lệ thành công qua hai đợt |
| 6 | 34 | 117 | 151 | 13 | Chia hết, bội số và biểu đồ cột kép |
| 7 | 34 | 118 | 152 | 4 | Đường trung trực và quỹ tích |
| 8 | 41 | 170 | 211 | 6 | Biểu đồ và cực trị hình học |
| 9 | 40 | 191 | 231 | 7 | Tần số tích lũy, dây và phương tích |
| 10 | 52 | 263 | 315 | 7 | Tam thức bậc hai, đồ thị bắt tay |
| 11 | 89 | 637 | 726 | 14 | Tứ phân vị, tổng rút gọn, HSG quốc gia |
| 12 | 107 | 652 | 759 | 10 | Xác suất có điều kiện, lát cắt mặt cầu, IMO 2023 |
| Tổng | 566 | 2.627 | 3.193 | 117 | |

## Đối chiếu công thức, mở rộng và chứng minh

[Danh mục kiểm tra](scripts/math_core_sample.json) giữ cố định 10 mục cho mỗi lớp theo [chương trình môn Toán](https://congvienchuc.com/van-ban-phap-luat/chuong-trinh-gdpt-2018-mon-toan/). Mỗi dòng ghi lớp, chủ đề, mã bài và chỉ số thẻ mở rộng tính từ 0. [Bộ kiểm tra](scripts/test_math_core.cjs) tìm bài trong kho đang chạy, kiểm tra công thức, các bước giải và liên kết mô phỏng của cả hai thẻ. Một bài có thể phục vụ nhiều mục.

Đợt này bổ sung 28 bài với 107 thẻ tự chấm và ba chuyên đề thi với 10 thẻ. Trong 117 thẻ có 114 chuỗi công thức mới sau khi bỏ khoảng trắng. Chẳng hạn cùng phép nhân có thể dùng để đếm cặp thẻ và để tính theo đơn vị chia trên trục biểu đồ. Mỗi trường hợp có mô hình và cách giải thích riêng.

Mẫu đã có liên kết cho 120/120 mục. Lần rà trước tìm được 100/120 mục theo tiêu chí bài chính và thẻ mở rộng cùng chủ đề. Tỉ lệ trên mẫu không suy ra phần trăm của toàn bộ chương trình. Kiểm tra tự động không thể xác nhận một lời giải đúng cho mọi trường hợp chỉ từ một số ví dụ.

## Chuyên đề nhiều bài toán

Bộ lọc cùng tên có 100 bài chính và 445 thẻ mở rộng. Riêng đợt trước gồm 72 bài chính và 366 thẻ mở rộng, với 423 cách viết khác nhau trong số 438 thẻ.

Mỗi chuyên đề dùng chung đối tượng hình học hoặc dữ liệu. Chọn công thức để thay phần được đánh dấu, phép đo hoặc phép tính. Mục giải tích dùng 16 họ hàm trên miền dương, với các mốc cách nhau để tránh mẫu bằng 0. Các bài về tâm cầu, mặt cắt, nguyên hàm và đếm hai cách có phần mở rộng ngoài chuẩn lớp.

Phần hình đối chiếu [đa giác đều](https://mathworld.wolfram.com/RegularPolygon.html), [lăng trụ](https://mathworld.wolfram.com/Prism.html), [hình chóp](https://mathworld.wolfram.com/Pyramid.html) và [khối cụt](https://mathworld.wolfram.com/Frustum.html). Phần đếm đối chiếu [hệ số nhị thức](https://mathworld.wolfram.com/BinomialCoefficient.html). Tình huống, ví dụ và tham số được viết riêng cho ứng dụng.

## Công thức thuận và đảo

Chọn **Bộ lọc & Chủ đề → Công thức thuận và đảo** để xem 144 bài ứng dụng, 12 bài mỗi lớp. Mỗi bài có một công thức thuận, hai dạng tìm ngược và hai ví dụ chính. Các biến thể dùng lại hình của cùng tình huống. Mở **Ôn công thức** để làm bài thay số với dữ kiện mới.

Lô này có 432 thẻ, gồm 355 cấu trúc biểu thức sau khi thay tên các đại lượng theo vai trò đầu vào và đầu ra. Riêng 144 bài thuận có 119 cấu trúc. Chưa rút gọn các biểu thức tương đương đại số. Ở tiểu học, công thức có chữ dùng để tóm tắt quy tắc, hai bài đảo cần căn bậc hai ở lớp 5 được xếp nâng cao.

### Đối chiếu tài liệu

Dưới công thức chính có liên kết đến tài liệu về kiến thức nền. Người biên soạn tự chọn tình huống, tham số, lớp và cách minh họa. Các bài toán ứng dụng và phép đảo có thể đi xa hơn ví dụ trong nguồn. Đây là các tài liệu tham khảo theo chủ đề, chưa đối sánh từng yêu cầu cần đạt.

- Số và đo lường theo [Prealgebra 2e, chương 1](https://openstax.org/books/prealgebra-2e/pages/1-key-concepts), [chương 9](https://openstax.org/books/prealgebra-2e/pages/9-key-concepts) và [bảng hình học của Tiểu học Nguyễn Tri Phương](https://c1nguyentriphuong.badinh.edu.vn/UploadFile/Files/2021/12/tong_hop_kien_thuc_toan_5__1__93de7e1459.pdf).
- Đối chiếu [công thức THCS](https://rdsic.edu.vn/blog/toan/cac-cong-thuc-toan-tu-lop-6-den-lop-9-phuong-phap-de-hieu-va-ap-dung-hieu-qua-vi-cb.html), [chuyển động tròn](https://openstax.org/books/algebra-and-trigonometry-2e/pages/7-key-equations) và [xác suất](https://openstax.org/books/introductory-statistics-2e/pages/3-formula-review).
- [Calculus Volume 1, chương 3](https://openstax.org/books/calculus-volume-1/pages/3-key-equations) cho thương sai phân và vận tốc. [Chương 6](https://openstax.org/books/calculus-volume-1/pages/6-key-equations) cho khối lượng, công, lực, trọng tâm, đĩa và vỏ trụ.

## Nhóm củng cố kiến thức nền

Mở **Bộ lọc & Chủ đề → Củng cố kiến thức nền** để xem 36 bài theo thứ tự lớp. Có 72 ví dụ chính kèm tham số, 37 thẻ mở rộng kèm ví dụ trong lập luận. Cả 73 thẻ có mô hình tương tác và bài thay số tự chấm trong phần ôn công thức. Các bài sinh khi ôn được tính riêng với kho đề tĩnh.

## Chuyên đề thi chọn đội tuyển

Ở lớp 11 và lớp 12, chọn chuyên đề trong mục Công thức. Bài đầu tiên của mỗi chuyên đề mới có lời giải ở tab Chứng minh. Các bài sau nằm trong danh sách mở rộng. Các thẻ có hai phương pháp hiện nút chuyển cách giải.

| Lớp | Tên tìm kiếm | Nội dung và tài liệu đối chiếu |
|---|---|---|
| 11 | HSG quốc gia 2024–2025 | [Đề và hướng dẫn chấm](https://cdn.thuvienphapluat.vn/uploads/DanLuat-BanAn/2024/TVBA/HSG_Toan.pdf), [ngày 1](https://gioitoan.org/de-thi/vmo/vmo-2025-ngay-1) và [ngày 2](https://gioitoan.org/de-thi/vmo/vmo-2025-ngay-2). Đã có 1a–b, 2a–b, 3a–b, 4a–b, 5a–b và 6. |
| 12 | IMO 2023 | [Đề chính thức](https://www.imo-official.org/assets/documents/problems/2023/2023_eng.pdf). P1, P4, P5 nằm trong chuyên đề đầu. P2, P3 và P6 nằm trong chuyên đề mới. |
| 12 | IMO Shortlist 2023 | [Shortlist kèm lời giải](https://www.imo-official.org/assets/documents/problems/2023/IMO2023SL.pdf). A1, C1, G1 có chuyên đề riêng. N1, G4, A6, A3, C3, G8 tương ứng P1–P6. |

Số bài đã có theo các bộ đề này là 6/6 câu HSG quốc gia, 6/6 câu IMO và 9/30 bài Shortlist, tính cả sáu bài được chọn vào đề chính thức. Chưa bao gồm mọi năm hoặc mọi chuyên đề thi. Mười thẻ thi bổ sung có một hướng giải mỗi thẻ.

## Đọc chứng minh có định lý nền

- Tất cả 12 thẻ từng ghi Lược đồ có phần suy luận và điều kiện áp dụng. Hai thẻ cùng nói về định lý bốn bình phương, nên có 11 kết quả toán học. Các định lý dùng làm tiền đề có thể cần kiến thức đại học.
- Với [Fermat lớn](https://www.ub.edu/tn/notes/vol19-monograficRibet.pdf), lời giải viện dẫn các trường hợp cổ điển, tính môđun, bổ đề về đường cong Frey và hạ mức. Với [Catalan–Mihăilescu](https://www.cmls.polytechnique.fr/xups/xups05-01.pdf), lời giải dùng các định lý về số mũ 2 và bốn kết quả trung gian. Chưa có chứng minh riêng của mọi định lý nền này trong ứng dụng.
- Các tài liệu khác gồm [hỗn tiếp và nghịch đảo](https://www.jbacaob.com/assets/pdf/mr_2_2020_mixtilinear.pdf), [chứng minh Bertrand](https://empslocal.ex.ac.uk/people/staff/rjchapma/etc/bertrand.pdf) và [hàm L của Dirichlet](https://www.homepages.ucl.ac.uk/~ucahpet/IANTnotes2018.pdf).
- Thẻ hỗn tiếp dùng đường tròn bàng tiếp đối diện A. Với Feuerbach, tam giác đều cho hai đường tròn trùng nhau. Thẻ đẳng chu chứng minh cho biên trơn hoặc khối lồi, còn thẻ Fourier dùng giả thiết hàm Schwartz.

## Cách đọc số liệu

- Mỗi bài chính có ít nhất một thẻ mở rộng. Có 3.114 chuỗi công thức khác nhau sau khi bỏ khoảng trắng. Các biểu thức khác nhau vẫn có thể tương đương toán học. 186 trường hợp ghép hàm để luyện đạo hàm và nguyên hàm được tính trong tổng số thẻ.
- Ngoài 32 chuyên đề Olympic trước đây còn có 6 chuyên đề theo đề thi. Số thẻ ghi nhãn Olympic có cả bài nâng cao từng lớp và chưa xác nhận độ phủ toàn bộ đề quốc gia hoặc quốc tế.
- Bộ kiểm tra so văn bản diễn giải sau khi chuẩn hóa Unicode và bỏ khoảng trắng, tách riêng 566 bài chính và 2.627 thẻ mở rộng. Cách này chưa phát hiện được lập luận tương đương viết lại bằng lời khác hay mọi sai sót logic.
- Có 2.199 mô hình đăng ký theo khóa bài hoặc thẻ, 671 sơ đồ đang dùng và 323 thẻ dùng các bộ dựng khác. Bảy sơ đồ cũ còn trong kiểm thử hồi quy vì được thay thế bởi các mô hình chuyên biệt. Tổng số sơ đồ được kiểm thử là 678.

## Kiểm thử

- Đối chiếu 12.118 kết quả thuộc 107 thẻ mới. Kiểm tra độc lập các điều kiện hình học ở câu 3, 4 HSG và P2, P6 IMO. Đếm toàn bộ cách đặt trên bảng 3 × 3 và thử các mẫu ô cấm ở kích thước lớn hơn. Đối chiếu bất đẳng thức câu 6 trên 4.186 bộ ba không âm.
- Kiểm tra 10.120 bộ tham số của 438 thẻ chuyên đề. Có 422 cây biểu thức khác nhau trước khi rút gọn đại số. Liệt kê ước số, đoạn thẳng và tập con để kiểm tra các tổng. Đối chiếu hình khối bằng bán kính tính từ góc ở tâm, kiểm tra Viète qua hai nghiệm, đạo hàm bằng sai phân và diện tích, thể tích bằng tổng trung điểm 2.048 khoảng.
- Kiểm tra 38.685 tổ hợp tham số của 432 thẻ thuận và đảo trên các nấc thanh trượt. So khớp cách viết phép tính với cây biểu thức, kiểm tra khôi phục dữ kiện gốc và dùng đối chứng số học riêng cho một số mô hình. Việc khôi phục dữ kiện chưa chứng minh một mô hình đúng về mặt toán học.

- Kiểm tra đủ 3 bài củng cố mỗi lớp, đối chiếu dữ kiện và kết quả giữa ví dụ với hình, kiểm tra 73 bài thay số và đếm độc lập 49 cấu hình rút bi. Trên Tauri, mở một bài và thẻ mở rộng ở từng lớp, kiểm tra cả bảng dấu khi thay tham số.

- Đối chiếu 200 biểu diễn bốn bình phương, các góc và bán kính hỗn tiếp, khoảng cách tới đường Pascal, 310 cấu hình ngũ giác, nghiệm HSG trong miền đã cho, đường đi tam giác, các lượt lật ô và sai số tích phân Fourier.
- Kiểm tra số học của 63 ví dụ đợt trước tại giá trị mặc định, kết quả bài ứng dụng ở bốn cấu hình biên, tính hữu hạn của tọa độ và các hệ thức hình học Simson, Euler.
- Trên Tauri debug, kiểm tra thao tác chọn thẻ, chuyển cách giải, sửa tham số và các luồng liên kết Lab. Kết xuất 3.193 thẻ qua WebGL trong WebView2 ở tham số mặc định, kiểm tra nhóm đối tượng khác rỗng và ngữ cảnh đồ họa còn hoạt động. Bước này chưa xác minh nội dung sư phạm hay bố cục của từng khung hình.

## Kết nối Lab

1. Ở Giải toán nhập `x^2-5x+6=0`, chuyển sang Đồ thị. Hai vế trở thành hai đường. Dùng chức năng tìm giao điểm để lấy nghiệm 2 và 3.
2. Dựng hình từ phương trình hoặc đồ thị. A và B là hai giao điểm, C có hoành độ 2,5 trên đường cong. Diện tích tam giác bằng 0,125. Đổi tung độ C thành −2 thì diện tích bằng 1.
3. Chọn đại lượng rồi bấm Giải từ hình. Dùng Vẽ biên để chuyển các cạnh hoặc đường tròn thành đường tham số.
4. Khi bật Liên kết, dữ kiện tương thích được cập nhật sau khi ngừng gõ hoặc chuyển tab. Tắt Liên kết để giữ các bản nháp riêng và chuyển bằng nút. Bấm Lưu để ghi bài vào bộ nhớ trình duyệt cục bộ của ứng dụng, tối đa 50 bài. Lịch sử hoàn tác giữ 60 trạng thái trong phiên làm việc.
5. Nhập `x² - 5x + 6 <= 0` để xem dấu và tập nghiệm [2, 3]. Miền xanh minh họa khoảng giữa hai đường tại những hoành độ thỏa bất phương trình. Đọc dấu ngoặc trong lời giải để biết có lấy điểm biên hay không.
6. Nhập `x=2` và `2x+y=7` trên hai dòng để giải hệ, xem hai đường và dựng A(2, 3). B và C là hai điểm phụ trên hai đường. Kéo một đỉnh để khớp lại hệ theo AB và AC.
7. Với hai đường có hiệu là đa thức bậc một hoặc hai, Lab dùng hệ số hữu tỉ và kiểm tra tọa độ bằng phép thế. Với hàm khác, Lab tìm gần đúng trong khoảng x của Đồ thị, hiển thị tối đa 48 điểm. Dò số có thể bỏ sót nghiệm, đặc biệt ở biên miền xác định, gần tiệm cận và khi hàm dao động nhanh. Khoảng dò không phải miền nghiệm đầy đủ.
8. Trên hình liên kết 2D có thể kéo trực tiếp các đỉnh vàng. Nội suy từ tam giác dùng parabol qua ba điểm và đường thẳng AB, cần ba hoành độ khác nhau. Với hàm chỉ dò được nghiệm bằng số, chỉnh đỉnh thay đổi hình đo và giữ nguyên hàm nguồn. Nếu không dựng được hình mới, kiểm tra thông báo về hình trước.
9. Lưới tự do giới hạn x trong [−9, 9] và y trong [−6, 6]. Hình nhập từ đồ thị có thể tự căn khung đến ±10.000. Gia sư chỉ kèm dữ kiện bổ sung từ Lab khi chọn ô tương ứng rồi gửi câu hỏi.

## Phần cần đối chiếu tiếp

Các bài mới chỉ minh họa một số tình huống cho từng nhóm. Cần đối chiếu từng yêu cầu cần đạt, nhất là thực hành đo với dụng cụ, vẽ hình, dữ liệu thực và xác suất có điều kiện. Chưa xác nhận được phần trăm hoàn thành theo lớp. Phân bố hiện còn nghiêng về lớp 11 và 12.
