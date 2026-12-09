# Thread Theory Store — bản mô phỏng

Website cửa hàng thời trang dựng theo đặc tả: React + Vite, Express API và bộ Postman rút gọn 50 request.

## Chạy nhanh

Yêu cầu Node.js 18 trở lên.

```bash
git clone https://github.com/datle652005-collab/thread-theory-ban-mo-phong.git
cd thread-theory-ban-mo-phong
npm install
npm run dev
```

- Giao diện: http://localhost:5173
- API: http://localhost:5011/api/health
- Admin demo: **admin@thread.local** / **Admin123!**

Có thể cấu hình `ADMIN_EMAIL`, `ADMIN_PASSWORD` và `JWT_SECRET` bằng biến môi trường.

## Postman

Import hai file trong `tests/postman`:
- `Thread-Theory-50-Tests.postman_collection.json`
- `Thread-Theory-Local.postman_environment.json`

Chọn environment **Thread Theory Local**, sau đó chạy Collection Runner theo thứ tự. Collection có đúng 50 request; email, token, order ID và product ID được lưu bằng collection variables.

## Phạm vi bản mô phỏng

- Giao diện danh mục, tìm kiếm, lọc, giỏ hàng, đăng nhập và checkout mô phỏng.
- API demo có bearer token, phân quyền admin/customer, sản phẩm, giỏ hàng, hồ sơ, địa chỉ, coupon mẫu, đơn hàng, câu hỏi, đánh giá và hỗ trợ.
- Thanh toán và newsletter chỉ mô phỏng; không thu thập dữ liệu thẻ, không gửi email thật.
- Dữ liệu nghiệp vụ hiện lưu trong bộ nhớ và sẽ mất khi khởi động lại API. PostgreSQL schema mẫu nằm ở `server/schema.sql`; `docker-compose.yml` tạo database ứng dụng ở cổng 5433 và database test riêng ở cổng 5434. Bản hiện tại chưa nối nghiệp vụ CRUD vào PostgreSQL, chưa chạy migration tự động và chưa phải bản production.
- Admin demo được tạo khi API khởi động. Không dùng mật khẩu mặc định trên môi trường thật.

## Cấu trúc

- `src/`: React storefront và CSS
- `server/index.js`: Express API
- `server/schema.sql`: PostgreSQL schema tham khảo
- `tests/postman/`: collection 50 test và environment
- `docker-compose.yml`: PostgreSQL local và test database
