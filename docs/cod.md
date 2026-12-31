# Quản lý thu hộ và công nợ shipper

## Quy tắc nghiệm thu
- Đơn giao thành công có COD 500.000 đ khởi tạo khoản phải thu khách 500.000 đ. Không suy đoán đã thu từ vận đơn cũ.
- Shipper xác nhận thu từng phần bằng tiền mặt hoặc chuyển khoản cho shipper. Có thể đính kèm ảnh. Không thu vượt COD.
- Ghi nhận shipper báo nộp, kế toán xác nhận thực nhận sau khi kiểm tra tiền hoặc sao kê. Số đã báo nhưng chưa được xác nhận nằm trong công nợ.
- Khách còn thiếu = COD − đã thu. Shipper còn phải nộp = đã thu − đã báo nộp. Chờ xác nhận = đã báo nộp − công ty nhận. Công nợ = đã thu − công ty nhận.
- Ví dụ thu 500.000 đ, báo nộp 400.000 đ và xác nhận 350.000 đ. Shipper còn phải nộp 100.000 đ, chờ xác nhận 50.000 đ, công nợ 150.000 đ.
- Chỉ xác nhận số nguyên dương trong phần còn lại. Từ chối phiên bản cũ khi hai tab thao tác cùng đơn. Lịch sử lưu cả ba loại sự kiện và ảnh.
- Đối soát ngân hàng là bước độc lập. Chỉ nối phiên dùng sổ vận đơn nội bộ. Không tự ghi thu, nộp hay xóa nợ từ một tệp CSV.

## Các vòng kiểm thử
1. DB và API. Kiểm tra tệp cũ, lịch sử, tổng nợ, hai lần gửi và từ chối sai trạng thái.
2. FE. Dùng Chrome thao tác như shipper và kế toán, kiểm tra ảnh, tải lại, xem công nợ trên thiết bị hẹp.
3. Hồi quy. Chạy lại tất cả test, build và kiểm tra trang đã triển khai.
