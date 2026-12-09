# Thread Theory Store – Bản mô phỏng Docker

Ứng dụng bán thời trang trực tuyến gồm giao diện React/Vite, API Express và PostgreSQL. Giao diện được thiết kế theo phong cách editorial store tối màu, điểm nhấn vàng đồng; backend dùng PostgreSQL để lưu dữ liệu thật. Thanh toán và newsletter chỉ mô phỏng, không thu thập dữ liệu thẻ hay gửi email thật.

## Chạy website
Yêu cầu: Docker Desktop đã cài và Docker Engine đang chạy.

```bash
git clone https://github.com/datle652005-collab/thread-theory-ban-mo-phong.git
cd thread-theory-ban-mo-phong
docker compose up --build
```

Mở:
- Website: http://localhost:5173
- API: http://localhost:5001/api/health

Tài khoản Admin local:
- Email: `admin@thread.local`
- Mật khẩu: `Admin123!`

PostgreSQL ứng dụng: host `localhost`, port `5433`, database `thread`, user `thread`, password `thread_local`. Dữ liệu nằm trong Docker volume `postgres_data`.

Dừng bằng `Ctrl+C`, sau đó chạy `docker compose down`. Lệnh này giữ volume dữ liệu. Không dùng `docker compose down -v` nếu muốn giữ dữ liệu PostgreSQL.

## Chạy môi trường kiểm thử riêng cho Postman
Để chạy đồng thời website và API/database test riêng:

```bash
docker compose --profile testing up -d --build
docker compose exec test-api npm run postman:seed
```

- API test: http://localhost:5011/api
- Database test: `thread_test`, host port `5434`
- Admin test: `admin@thread.local` / `Admin123!`
- Fixture customer: `postman-coupon@example.test` / `PostmanTest123!`
- Coupon: `POSTMAN10`

Database test được tách khỏi database ứng dụng. Script seed kiểm tra tên DB và chỉ chạy với tên kết thúc bằng `test` hoặc `_test`.

## Kiểm thử Postman
Import các file trong `tests/postman`:
- `Thread-Theory-50-Tests.postman_collection.json`
- `Thread-Theory-Local.postman_environment.json`

Chọn Environment `Thread Theory Local`, mở Collection Runner, giữ đúng thứ tự và chạy 50 request. Trước mỗi lượt chạy lại, chạy seed command ở trên. Hướng dẫn chi tiết ở [tests/postman/README.md](tests/postman/README.md), danh sách ở [50_TEST_CASES.md](tests/postman/50_TEST_CASES.md).

Có thể chạy cùng collection bằng Newman sau khi cài Node.js trên máy:
```bash
npm install
npm run test:postman
```

## Cấu trúc chính
- `src/` – giao diện React.
- `server/index.js` – Express API.
- `server/migrate.js` – chạy migration.
- `database/001_init.sql` – schema PostgreSQL và catalog mẫu.
- `docker-compose.yml` – ứng dụng + database; profile `testing` thêm test API + test database.
- `tests/postman/` – collection 50 testcase, environment, seed và hướng dẫn.

## Ghi chú
- Mật khẩu được băm bằng bcrypt; API kiểm tra bearer token và quyền admin/customer.
- Đơn hàng lưu snapshot sản phẩm, checkout trừ tồn kho trong transaction PostgreSQL; hủy đơn processing hoàn tồn kho.
- Review chỉ được gửi sau khi mua và mặc định pending; admin duyệt trước khi công khai.
- Ảnh sản phẩm lấy từ Unsplash và cần internet để tải ảnh; phần API/database vẫn chạy local.
- Đây là bản phục vụ học tập và kiểm thử cục bộ, chưa được harden để triển khai production.
