# TPP trong đối soát tiền thu hộ

**TDD** tổ chức vòng làm việc. Viết một test thất bại vì thiếu hành vi, sửa vừa đủ để test qua, rồi dọn mã và kiểm tra lại. **TPP** (Transformation Priority Premise) giúp chọn ca tiếp theo và cách thay đổi mã trong bước làm xanh. Ưu tiên biến đổi đơn giản để quy tắc tổng quát dần theo từng ví dụ. Tham khảo [Robert C. Martin, The Transformation Priority Premise](https://blog.cleancoder.com/uncle-bob/2013/05/27/TheTransformationPriorityPremise.html).

## Tình huống

Sổ ghi FS10003 thu 500.000 ₫ ngày 30/12/2026. Sao kê có mã khác. Hàm [eligible](../public/rules.js) kiểm tra có được đề xuất ghép hay không. Giao diện dùng hàm này để lọc ứng viên. Khi người dùng xác nhận, máy chủ gọi lại hàm trong transaction trước khi ghi. Ca đủ điều kiện vẫn cần người duyệt.

| Bước | Câu hỏi mới | Biến đổi trong bản mô phỏng |
|---|---|---|
| 1 | Thiếu sao kê thì sao? | Từ chưa có kết quả sang hằng false. |
| 2 | Có hai dòng hợp lệ thì sao? | Thay hằng bằng biểu thức kiểm tra có cả hai dòng. |
| 3 | Dòng đã ghép hoặc bị trùng mã thì sao? | Kiểm tra trạng thái từng nguồn, chỉ nhận ledgerOnly và bankOnly đúng phía. |
| 4 | Sao kê là 499.999 ₫ hay −500.000 ₫? | So số nguyên có dấu. Cả hai ca đều bị từ chối. |
| 5 | Sao kê vào 02/01 hay 03/01/2027? | Kiểm tra giới hạn 3 ngày. Ngày 02 được gợi ý, ngày 03 bị chặn. |
| 6 | Sao kê ghi trước ngày trên sổ thì sao? | Dùng trị tuyệt đối của khoảng cách. Ngày 27/12 được gợi ý, ngày 26/12 bị chặn. |

**Vì sao cần bước 6?** Nếu chỉ kiểm tra ngày ngân hàng trừ ngày sổ ≤ 3, trường hợp −4 cũng qua vì −4 ≤ 3. Lấy trị tuyệt đối sẽ cho 4 > 3. Chỉ lấy trị tuyệt đối của khoảng cách ngày. Lấy trị tuyệt đối của tiền sẽ làm khoản chi và khoản thu cùng giá trị có thể bị ghép sai.

## Chạy và đọc kết quả

- `npm run demo:tpp` chạy [mô phỏng](../scripts/tpp-demo.js) trong thư mục tạm. Mỗi bước chạy các test từ đầu tới ca mới. Đỏ phải có đúng một lỗi assertion ở ca mới, xanh phải qua hết. Lệnh thành công khi đủ cả sáu vòng. [Nhật ký mô phỏng](evidence/tpp-demo.txt).
- `npm run test:tpp` chạy [6 test](../tests/tpp.test.js) trực tiếp với hàm thật. Chúng qua ngay vì hành vi đã có từ trước. Đây là test hồi quy. [Kết quả trên mã thật](evidence/tpp-real.txt).
- `npm test` chạy toàn bộ các test, gồm trình duyệt, API và SQLite. [Kết quả toàn bộ](evidence/tpp-full.txt).

Mô phỏng không thay đổi quy tắc đang dùng hoặc ghi dữ liệu. Bước 1–5 chỉ phục vụ học tập. Không dùng chúng riêng lẻ để duyệt giao dịch.
