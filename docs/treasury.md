# Đối soát tiền mặt và chuyển khoản

Mốc phân loại là công ty xác nhận thực nhận. Shipper có thể thu của khách bằng tiền mặt rồi chuyển khoản cho công ty. Không dùng phương thức thu của shipper để suy ra nguồn tiền về.

- Tiền mặt tạo phiếu thu theo ID xác nhận, kể cả dữ liệu cũ. So số tiền trên từng phiếu với số thủ quỹ kiểm đếm. Không ghi kiểm đếm thì vẫn chờ kiểm. Ghi số 0 là đã kiểm và thấy thiếu toàn bộ. Không làm tăng công nợ.
- Chuyển khoản đối chiếu theo mã vận đơn với ngân hàng giả lập. Giao dịch ngân hàng do người dùng tạo độc lập. Thất bại không cộng vào sao kê. Mã giao dịch duy nhất để chặn gửi lặp. Nhiều giao dịch thành công cùng tham chiếu được đánh dấu trùng để kiểm tra.
- Một đơn có thể nhận nhiều đợt. Các lần nhận tiền mặt có phiếu riêng. Các khoản nhận chuyển khoản trên cùng đơn được cộng theo mã vận đơn. Không bù số tiền giữa hai kênh.
- Hai sổ chỉ theo dõi thu COD. Chụp kết quả từng lần chạy để tra cứu và xuất CSV. Không sửa lại các phiên cũ. Sổ dự kiến khi đối soát CSV ngân hàng trừ phần đã xác nhận tiền mặt.
- Kiểm thử API, SQLite và Chrome bằng đơn 975.000 đ. Bản demo dùng tiền giả, không chuyển tiền thật.
