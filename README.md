[Sổ quỹ tiền mặt](https://flowship-logistics-loc.vercel.app/#cash) · [Ngân hàng giả lập](https://flowship-logistics-loc.vercel.app/#bank) · [Hướng dẫn đối soát](docs/treasury.md) · [40 test](docs/evidence/funds-final.txt)

[Quản lý thu hộ và công nợ shipper](https://flowship-logistics-loc.vercel.app/#cod) · [Hướng dẫn COD](docs/cod.md) · [31 test FE, BE và SQLite](docs/evidence/cod-green-driver.txt)

[Mở Flowship trên Vercel](https://flowship-logistics-loc.vercel.app) · [Thử đối soát COD](https://flowship-logistics-loc.vercel.app/#reports)

# Flowship · Quản lý giao vận và đối soát COD

[Thiết kế TDD](docs/TDD.md) · [Kết quả 16 test](docs/evidence/final.txt) · [Ảnh đối soát](docs/evidence/reconciliation.png) · [Duyệt ghép](docs/evidence/manual.png)

## Chạy cục bộ

Dùng Node.js 24 và Google Chrome. Nếu máy dùng Chromium, đặt CHROMIUM_PATH trỏ tới tệp thực thi để chạy test trình duyệt.

```sh
npm ci
npm test
npm start
```

- [Bản minh họa](http://127.0.0.1:5275/#reports) dùng data/demo.db với dữ liệu giả. Chọn FS10179 để thử ghép với VCB00856 khi chưa có chỉnh sửa.
- [Sổ làm việc](http://127.0.0.1:5274/) dùng data/orders.db riêng, khởi tạo rỗng. Dữ liệu SQLite lưu trên máy. Ứng dụng dành cho một người dùng, chưa có đăng nhập. Chỉ chạy cục bộ.
- Khi ứng dụng đang chạy, dùng `node tests/screens.mjs` chụp lại màn hình bản mẫu ở trạng thái ban đầu.

## Thử nhanh

1. Tạo vận đơn, mở mã đơn, bắt đầu giao và xác nhận đã giao. Vào Sổ thu hộ để xem khoản COD dự kiến.
2. Mở Đối soát → Tạo phiên. Dùng sổ COD theo ngày giao hoặc chọn nhập hai tệp [sổ mẫu](public/ledger.csv) và [sao kê mẫu](public/bank.csv).
3. Lọc Cần kiểm tra. Với hai CSV mẫu, chọn FS10003 để xem đề xuất VCB021. Xác nhận sau khi kiểm tra số tiền và ngày. FS10002 còn lệch 5.000 ₫ và FS10004 trùng mã.
4. Chọn Xuất CSV để tải đầy đủ các dòng nguồn theo nhóm, kể cả các dòng ngoài bộ lọc. Vào Lịch sử để xem lại.

Tệp CSV dùng UTF-8, dấu phẩy, ngày YYYY-MM-DD, mã reference và amount nguyên VND có dấu. Cột description tùy chọn. Tối đa 10.000 dòng mỗi nguồn và 6 MiB mỗi yêu cầu JSON. Bộ lọc ngày chỉ áp dụng cho sổ COD, cần tự chọn tệp ngân hàng cùng kỳ. Không có kết nối ngân hàng trực tiếp.

![Tổng quan](docs/evidence/overview.png)

[Học TPP qua 6 bước đối soát COD](docs/TPP.md) · [Kết quả 22 test](docs/evidence/tpp-full.txt)

## Bản demo Vercel

Mỗi trình duyệt có một phiên riêng qua cookie 30 ngày. Chỉ nhập dữ liệu giả. Khi mất cookie, đổi máy hoặc hết hạn, bạn không thể truy cập phiên trước. Ứng dụng không có tài khoản hay cơ chế khôi phục. Bản chạy trên máy vẫn dùng SQLite riêng.

Dùng Node 24, npm ci và npm run build. Trên Vercel, liên kết một kho Blob riêng tư với môi trường Production và dùng biến BLOB_READ_WRITE_TOKEN do Vercel cấp. Không lưu giá trị vào Git. Chạy vercel deploy --prod sau khi liên kết dự án. Kho lưu ảnh SQLite tối đa 8 MB mỗi phiên, ghi có điều kiện theo ETag. API giới hạn kích thước phản hồi 4 MB. Hãy dùng tệp nhỏ trên bản demo.