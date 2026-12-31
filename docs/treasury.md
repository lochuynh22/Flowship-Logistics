# Đối soát tiền mặt và chuyển khoản

Mốc phân loại là công ty xác nhận thực nhận. Shipper có thể thu của khách bằng tiền mặt rồi chuyển khoản cho công ty. Không dùng phương thức thu của shipper để suy ra nguồn tiền về.

- Tiền mặt tạo phiếu thu theo ID xác nhận, kể cả dữ liệu cũ. So số tiền trên từng phiếu với số thủ quỹ kiểm đếm. Không ghi kiểm đếm thì vẫn chờ kiểm. Ghi số 0 là đã kiểm và thấy thiếu toàn bộ. Không làm tăng công nợ.
- Chuyển khoản đối chiếu theo mã vận đơn với ngân hàng giả lập. Giao dịch ngân hàng do người dùng tạo độc lập. Thất bại không cộng vào sao kê. Mã giao dịch duy nhất để chặn gửi lặp. Nhiều giao dịch thành công cùng tham chiếu được đánh dấu trùng để kiểm tra.
- Một đơn có thể nhận nhiều đợt. Các lần nhận tiền mặt có phiếu riêng. Các khoản nhận chuyển khoản trên cùng đơn được cộng theo mã vận đơn. Không bù số tiền giữa hai kênh.
- Hai sổ chỉ theo dõi thu COD. Chụp kết quả từng lần chạy để tra cứu và xuất CSV. Không sửa lại các phiên cũ. Sổ dự kiến khi đối soát CSV ngân hàng trừ phần đã xác nhận tiền mặt.
- Kiểm thử API, SQLite và Chrome bằng đơn 975.000 đ. Bản demo dùng tiền giả, không chuyển tiền thật.

## Thử trên web

1. Ở **Công nợ shipper**, mở mã vận đơn và xem phương thức của từng lần **Xác nhận thực nhận**. Đã nhận đủ có nghĩa là công nợ đã hết. Kiểm đếm và sao kê là các nguồn xác minh độc lập.
2. [Sổ quỹ tiền mặt](https://flowship-logistics-loc.vercel.app/#cash) hiển thị cả phiếu từ dữ liệu đã lưu trước khi nâng cấp. Tìm FS10192, nhập số tiền đếm được, lưu một lần rồi chọn Đối soát quỹ. Số 0 khác với chưa đếm. Đây là sổ thu COD, chưa có chi quỹ hay số dư đầu kỳ.
3. [Ngân hàng giả lập](https://flowship-logistics-loc.vercel.app/#bank) cho tạo giao dịch ghi có bằng mã vận đơn. Ví dụ chuyển 975.000 đ thành công so với 975.000 đ công ty xác nhận sẽ khớp. Nếu ghi 970.000 đ, báo thiếu 5.000 đ. Giao dịch thất bại chỉ hiện trong lịch sử giao dịch giả lập.
4. Hai nút đối soát chụp toàn bộ dữ liệu của từng kênh khi bấm. Lọc trên màn hình chỉ phục vụ tìm kiếm. Mỗi phiên mới được lưu riêng, có thể xuất CSV. Đối soát thủ công khác mã chỉ áp dụng cho phiên nhập sao kê CSV. Các phiên cũ giữ nguyên dữ liệu ban đầu.
5. Tại Tạo phiên, tùy chọn COD dự kiến trừ tiền mặt vẫn dùng ngày giao, đối chiếu phần COD chưa ghi nhận tiền mặt với CSV ngân hàng. Phần chưa xác nhận phương thức vẫn được tính vào kỳ vọng này để không bỏ sót đơn. Hai tệp CSV do người dùng cung cấp thì được so nguyên trạng.

## Kiểm chứng TDD

- API và SQLite có [5 test đỏ](evidence/funds-red-api.txt) trước khi sửa và [36 test xanh](evidence/funds-green-api.txt) sau khi sửa. Lần sửa đầu trừ nhầm tiền mặt trên sổ gốc. Test đã chặn lỗi trước khi đưa lên GitHub.
- [Hai test Chrome đỏ](evidence/funds-red-ui.txt) khi thiếu giao diện. Sau đó test được bổ sung bước chờ tiêu đề báo cáo để không đọc nhầm nhãn trên trang trước. [38 test xanh](evidence/funds-green-ui.txt).
- [Hai ca bổ sung](evidence/funds-red-links.txt) cho kỳ toàn tiền mặt và tra cứu phiên theo kênh trên cùng đơn. [40/40 test](evidence/funds-final.txt) qua sau sửa.
- Mã kiểm thử nằm trong [treasury.test.js](../tests/treasury.test.js) và [treasury-ui.test.js](../tests/treasury-ui.test.js). Chạy `npm test` và `npm run build`.

![Kiểm quỹ](evidence/funds-cash.png)
![Ngân hàng mô phỏng](evidence/funds-bank.png)
