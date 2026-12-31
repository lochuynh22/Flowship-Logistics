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

## Cách dùng bản demo

1. Mở Vận đơn, tạo đơn COD và bấm Bắt đầu giao. Chọn Chưa thu hoặc Đã thu tiền. Nếu đã thu, chọn tiền mặt hoặc chuyển khoản cho shipper, ghi số tiền, ghi chú và ảnh tùy chọn. Bấm Xác nhận đã giao. Trạng thái giao và khoản thu cùng được lưu hoặc cùng bị hủy nếu lỗi.
2. Mở [Công nợ shipper](https://flowship-logistics-loc.vercel.app/#cod). Chọn tên để lọc đúng shipper hoặc nhập từ khóa để tìm gần đúng. Chọn mã đơn để xem lịch sử, ghi thu bổ sung, báo nộp và xác nhận thực nhận. Có thể nhập từng phần. Tổng ở đầu trang áp dụng cho toàn bộ đơn đã giao có COD.
3. Kiểm tra tiền công ty thực nhận trước khi ghi nhận. Xem trạng thái đối soát gần nhất nếu có phiên dùng sổ vận đơn từ phiên bản mới. Không suy diễn từ các phiên cũ hoặc từ CSV sổ ngoài. Dòng đã ghép không tự thay đổi công nợ.
4. API đọc qua GET /api/cod và GET /api/cod/:ref. POST /api/cod/:ref dùng type collect, remit hoặc confirm, số nguyên amount, version hiện tại, method cash hoặc transfer. Ảnh được thu nhỏ thành JPEG và chỉ đọc khi chọn Xem ảnh.

## Bằng chứng TDD

| Vòng | Đỏ | Xanh |
|---|---|---|
| Số dư, dữ liệu cũ, giới hạn, ghi trùng và đối soát | [6 ca mới trượt](evidence/cod-red-api.txt) | [28 qua](evidence/cod-green-api.txt) |
| Hoàn tác giao kèm thu và trình duyệt 390 px | [2 ca mới trượt](evidence/cod-red-ui.txt) | [30 qua](evidence/cod-green-ui.txt) |
| Chọn An không lọc sang Anh | [1 ca trượt](evidence/cod-red-driver.txt) | [31 qua](evidence/cod-green-driver.txt) |

Sau lần chạy đỏ đầu tiên, test gửi đồng thời được siết để đòi đúng cặp mã 201 và 409. Không thay đổi test ở bước xanh. Xem [test API và SQLite](../tests/cod.test.js) và [test giao hàng và giao diện](../tests/cod-ui.test.js).

![Công nợ](evidence/cod-overview.png)
![Chi tiết](evidence/cod-detail.png)

## Giới hạn

Demo một người thao tác cả hai vai trò, không phân quyền. Tên shipper là khóa nhóm, cần nhập tên phân biệt và nhất quán. Sổ ghi theo sự kiện, chưa hỗ trợ đảo giao dịch. Ảnh và ghi chú không được xác thực qua ngân hàng. Tránh đưa dữ liệu thật vào demo. Phiên bản Vercel có hạn mức 8 MB mỗi phiên và dữ liệu gắn với cookie trình duyệt.
