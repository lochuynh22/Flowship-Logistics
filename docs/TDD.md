# Thiết kế TDD cho dòng tiền COD · Flowship

## Điều kiện nghiệm thu

Người phụ trách giao vận cần xác định khoản thu hộ dự kiến nào đã xuất hiện trên sao kê và khoản nào cần tra cứu. Mỗi phiên chụp lại hai nguồn tại lúc chạy. Duyệt một cặp không thay đổi số tiền, trạng thái giao hàng hoặc các phiên khác.

**Ví dụ kiểm soát quan trọng** — Sổ và sao kê cùng tổng nhưng vẫn có sai lệch.

| Mã | Sổ VND | Ngân hàng VND | Sổ trừ ngân hàng | Kết luận |
|---|---:|---:|---:|---|
| A | 500.000 | 490.000 | +10.000 | Lệch tiền |
| B | 300.000 | 310.000 | −10.000 | Lệch tiền |
| C | 40 + 60 | 100 | 0 | Trùng mã |
| Tổng | 800.100 | 800.100 | 0 | 3 nhóm cần kiểm tra |

Tổng lệch tuyệt đối theo nhóm bằng 20.000 ₫. Đếm riêng nhóm cần kiểm tra, kể cả nhóm trùng có chênh lệch 0. Chỉ hai trạng thái khớp tự động và khớp thủ công được coi là đã xử lý.

## Luồng trạng thái và quy tắc

1. Đơn mới chờ lấy hàng, có thể hủy hoặc bắt đầu giao. Đơn đang giao có thể hoàn hoặc giao thành công. Chỉ đơn đã giao và COD dương vào sổ. Sổ đọc trực tiếp từ vận đơn để tránh ghi thu hai lần.
2. So cùng tài khoản, cùng kỳ. Dùng mã sau khi cắt khoảng trắng và chuyển thành chữ hoa. Mỗi bên có đúng một dòng, cùng mã và cùng số tiền có dấu thì khớp tự động. Ngày khác nhau được giữ để tra cứu. Cùng mã khác tiền thì báo lệch. Ưu tiên báo trùng nếu có nhiều dòng cùng mã ở bất cứ bên nào.
3. Nếu chỉ xuất hiện ở một nguồn, người dùng có thể chọn dòng khác mã còn trống ở nguồn kia. Cần số tiền có dấu bằng nhau và ngày cách tối đa 3 ngày lịch. Điểm biên 3 ngày được phép, 4 ngày bị từ chối. Không tự chọn khi có nhiều ứng viên.
4. Ghi nhận ghép trong transaction, lưu hai mã và thời điểm. Máy chủ kiểm tra lại điều kiện kể cả khi có hai tab. Ghép thành công giảm hai nhóm mở, tăng một nhóm đã khớp, không thay đổi tổng nguồn. Ràng buộc duy nhất trong từng phiên.
5. Tiền là số nguyên VND. Tổng sổ, tổng sao kê và chênh lệch phải trong giới hạn số nguyên an toàn. Tệp lỗi không sinh phiên. Không suy đoán phí vận chuyển hay tự ghi bút toán điều chỉnh.

## Ma trận kiểm thử thực thi

| Tầng | Ca kiểm tra và kết quả cần đạt | Tệp |
|---|---|---|
| BE · 3 | Chuẩn hóa mã, khác dấu 100 và −100 lệch 200. Trùng mã giữ mọi dòng. Ngày giả, tiền lẻ, thiếu cột, vượt giới hạn phải bị từ chối. | [match](../tests/match.test.js) |
| BE / báo cáo · 3 | Ví dụ bù trừ ở trên. Duyệt giữ nguyên hai nguồn và tổng. CSV xuất đủ dòng, bảo vệ ô văn bản bắt đầu bằng dấu công thức. | [cashflow](../tests/cashflow.test.js) |
| API vận hành · 4 | Cấm nhảy bước, giao lặp, ghép lại, ghép sai ngày hoặc sai dấu. Đơn hủy, hoàn, COD 0 bị loại. Hai lần xác nhận đồng thời chỉ một thành công. | [logistics](../tests/logistics.test.js) |
| DB / API · 4 | Mở lại vẫn có dữ liệu. Gây lỗi SQLite ở dòng thứ hai phải rollback cả phiên. Kiểm tra HTTP 400, 201, 404. Hai phiên cùng mã độc lập. | [api](../tests/api.test.js) |
| FE · 2 | Chrome tạo đơn 500.000, giao hàng, nạp sao kê sai rồi đúng, duyệt ghép, xuất và tải lại. Nhập hai CSV, lọc và tìm FS10002 thấy lệch 5.000, đủ cột ở 390 px. | [browser](../tests/browser.test.js) |

## Red → Green → Refactor

| Đợt | Đỏ | Xanh |
|---|---|---|
| Thuật toán | [3 lỗi](evidence/red-1.txt) | [3 qua](evidence/green-1.txt) |
| SQLite và API | [3 lỗi mới](evidence/red-2.txt), [thêm 2 lỗi logistics](evidence/red-logistics.txt) | [8 qua](evidence/green-2.txt) |
| Báo cáo COD | [3 lỗi COD và 1 FE đang chờ](evidence/red-cashflow.txt) | [3 ca COD qua riêng](evidence/green-cashflow.txt) |
| Chrome | [Thiếu nút tạo vận đơn](evidence/red-3.txt) | [12 qua](evidence/green-3.txt) |
| Màn hình hẹp | [Bảng tràn ngang](evidence/red-mobile.txt) | [13 qua sau chuyển sang thẻ](evidence/green-mobile.txt) |

Trong vòng FE, bộ chọn ban đầu trỏ vào option ẩn của bộ lọc. Commit b3ead47 chuyển sang nhãn trạng thái trong ô bảng và vẫn kiểm tra đúng chữ Khớp thủ công. Ba ca [hồi quy bổ sung](evidence/regression.txt) được viết sau khi đã có hành vi. Đây là các kiểm tra xanh ngay. Kết quả [sau định dạng lại mã](evidence/final.txt) đạt 16/16, không bỏ qua.

**Thử làm hỏng** — Tạm thay ngưỡng 3 bằng 4 ngày trong public/rules.js. [Test API trượt](evidence/mutation.txt) vì nhận 200 thay vì 409. Đã hoàn nguyên trước khi chạy bộ cuối.

## Cách kiểm tra và mở rộng

Chạy `npm test` với Chrome và Node 24. Dùng `node --test tests/cashflow.test.js` để chạy riêng quy tắc dòng tiền. SQLite của test là bộ nhớ hoặc thư mục tạm. Không nhập sao kê thật vào test.

Khi thêm quy tắc, tạo dữ liệu nhỏ và tính tay số tiền mong đợi. Chạy ca mới trước khi sửa mã. Nếu xanh ngay, ghi rõ đây là test hồi quy và thử một thay đổi sai có kiểm soát. Nếu đỏ do môi trường, sửa môi trường trước. Sau khi sửa nghiệp vụ, chạy toàn bộ, so diff của test và kiểm tra lại sau refactor.

Chưa hỗ trợ một khoản ngân hàng thanh toán cho nhiều vận đơn, phí bị khấu trừ, đảo tiền, phân quyền hoặc khóa sổ liên phiên. Với các trường hợp đó cần rà soát thủ công. Mỗi phiên độc lập nên cùng một tệp có thể được nhập vào nhiều phiên.

## TPP cho ghép thủ công

[Xem sáu bước TPP, mã mô phỏng và kết quả trên ứng dụng thật](TPP.md). Bộ mở rộng bổ sung 6 ca hồi quy vào 16 ca ban đầu.
