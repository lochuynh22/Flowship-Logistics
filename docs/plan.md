# Đối soát sổ nội bộ và sao kê

Ứng dụng cục bộ, một người dùng. Mỗi phiên so một tài khoản VND trong cùng kỳ. Người dùng tự chọn đúng hai nguồn. Không tự sửa bút toán.

| Tiêu chí | Ví dụ và kết quả | Kiểm thử |
|---|---|---|
| Ghép theo mã đã cắt khoảng trắng và viết hoa | A và a, cùng +100, khác ngày vẫn khớp. A +100 và A -100 lệch +200. | BE |
| Thiếu nguồn và trùng mã | B chỉ có ở sổ, C chỉ ở ngân hàng, D có hai dòng ở một bên. D phải giữ mọi dòng, không tự chọn một dòng. | BE |
| Số liệu | Chênh lệch = sổ trừ ngân hàng. Mỗi dòng nguồn tính một lần kể cả trùng. Số tiền là số nguyên VND có dấu. | BE |
| Nhập an toàn | CSV UTF-8, ngày có thật, số nguyên chính xác, hai nguồn không rỗng. Sai dữ liệu trả 400, không lưu dở. | API, DB |
| Lịch sử | Đóng và mở lại SQLite vẫn thấy phiên, lỗi ghi giữa chừng phải rollback. | DB |
| Giao diện | Chạy mẫu, tìm mã, lọc lỗi, xem dòng gốc, tải báo cáo, tải lại và nhập tệp thật. | Chrome qua Playwright |

## Trình tự TDD
1. Viết test thuật toán, chạy đỏ rồi triển khai và tách hàm kiểm tra dữ liệu.
2. Viết test SQLite và HTTP, chạy đỏ rồi lưu phiên trong transaction, mở API.
3. Viết test trình duyệt, chạy đỏ rồi hoàn thiện trang, kiểm tra desktop và mobile.

Đỏ dùng hàm khung với kết quả rỗng hoặc HTTP 501 để chứng minh thiếu hành vi. Lưu log mỗi vòng. Dữ liệu mẫu hoàn toàn giả lập.
