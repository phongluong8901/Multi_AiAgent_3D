# Rà soát Math Studio theo lớp

Đối chiếu bước đầu theo [Chương trình môn Toán 2018](https://thcsvotruongtoanvc.edu.vn/image/catalog/THONG%20TU%2032%20CTR%20GDPT%202018/3--CT_Toan.pdf). Một bài có một thẻ chính và có thể có nhiều thẻ mở rộng. Bảng tính cả các chuyên đề vượt chương trình. Số lượng thẻ không xác nhận mức bao phủ chương trình.

| Lớp | Bài | Thẻ cũ | Thêm | Hiện có | Nội dung bổ sung |
|---:|---:|---:|---:|---:|---|
| 1 | 12 | 36 | 9 | 45 | Bù một chục, đếm vạch và ghép đoạn |
| 2 | 12 | 31 | 8 | 39 | Đổi giờ, đọc bảng tranh có quy ước |
| 3 | 12 | 38 | 8 | 46 | Chia có dư, ghi nhận kết quả hai đợt |
| 4 | 14 | 57 | 8 | 65 | Trung bình, phân số, dữ liệu hai nhóm |
| 5 | 15 | 75 | 11 | 86 | Tỉ số, vận tốc, công việc chung |
| 6 | 13 | 66 | 11 | 77 | Khoảng cách, số nguyên và đa giác đều |
| 7 | 14 | 69 | 9 | 78 | Tỉ lệ, góc tam giác và độ biến thiên |
| 8 | 18 | 108 | 9 | 117 | Phân tích đa thức, đường thẳng, tần suất |
| 9 | 19 | 130 | 18 | 148 | Hệ thức Viète, tam giác vuông và dây cung |
| 10 | 31 | 222 | 15 | 237 | Tổ hợp có điều kiện, thống kê và hệ thức lượng |
| 11 | 49 | 436 | 101 | 537 | Cấp số, phân vị và đạo hàm hàm hợp |
| 12 | 71 | 481 | 101 | 582 | Mặt cắt cầu, phương sai, lãi kép và nguyên hàm |
| Tổng | 280 | 1.749 | 308 | 2.057 | |

## Cách đọc số liệu

- Kho gồm 280 thẻ chính và 1.777 thẻ mở rộng. Có 1.997 chuỗi công thức khác nhau sau khi bỏ khoảng trắng. Hai cách viết khác nhau vẫn có thể tương đương về toán học.
- Trong 308 thẻ bổ sung có 186 trường hợp đạo hàm và nguyên hàm ghép từ 12 hàm trong và 8 hàm ngoài, bỏ ba cặp rút gọn trực tiếp. Đây là các trường hợp áp dụng quy tắc hàm hợp, không phải 186 định lý độc lập. Mỗi thẻ có ví dụ tại tham số mặc định và giải thích ngắn.
- Trước khi tách có 609 thẻ thuộc 170 nhóm trùng loại mô phỏng và giá trị mở đầu. Sau khi tách, phép kiểm tra cấu hình đó trả về 0 nhóm trùng. Các hình dùng chung phép dựng cơ sở và có thể vẫn giống nhau khi mô tả cùng quan hệ.
- Bộ kiểm thử kiểm tra mã mô phỏng, tham số sau khi áp dụng giá trị đặt trước và tọa độ hữu hạn ở mặc định, cực tiểu, cực đại cho 933 mô hình chuyên biệt. Thử trên WebView2 chạy với tham số mặc định. Kiểm thử kết xuất không thay thế việc đọc chứng minh, rà soát sư phạm hoặc kiểm tra từng tổ hợp tham số.

## Kết nối Lab

1. Ở Giải toán nhập `x^2-5x+6=0`, chuyển sang Đồ thị. Hai vế trở thành hai đường. Dùng chức năng tìm giao điểm để lấy nghiệm 2 và 3.
2. Dựng hình từ phương trình hoặc đồ thị. A và B là hai giao điểm, C có hoành độ 2,5 trên đường cong. Diện tích tam giác bằng 0,125. Đổi tung độ C thành −2 thì diện tích bằng 1.
3. Chọn đại lượng rồi bấm Giải từ hình. Dùng Vẽ biên để chuyển các cạnh hoặc đường tròn thành đường tham số.
4. Dữ liệu chuyển khi bấm nút. Tự tìm giao điểm khi hiệu hai vế là đa thức bậc một hoặc hai. Với một hàm không tìm được nghiệm, hình có thể dùng dây nối hai điểm mẫu và ghi rõ nguồn điểm. Lưới dựng hình giới hạn x trong [−9, 9] và y trong [−6, 6].

## Phần cần đối chiếu tiếp

Cần kiểm tra từng yêu cầu cần đạt theo lớp, nhất là đọc lịch và đồng hồ, chọn mẫu, tính hợp lí của số liệu, thống kê ghép nhóm và xác suất có điều kiện. Phân bố hiện còn nghiêng về lớp 11 và 12.
