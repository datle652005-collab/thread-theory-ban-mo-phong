# Hướng dẫn kiểm thử API trên Postman

## 1. Khởi động Docker
Tại thư mục gốc dự án, mở Docker Desktop rồi chạy:

```bash
docker compose --profile testing up -d --build
```

Lệnh này chạy website, API và database ứng dụng; đồng thời bật thêm API test + database test riêng. Kiểm tra API test bằng cách mở `http://localhost:5011/api/health`.

## 2. Seed database test
Chạy trước mỗi lượt kiểm thử:

```bash
docker compose exec test-api npm run postman:seed
```

Seed script từ chối database không có tên kết thúc bằng `test` hoặc `_test`. Script chỉ reset dữ liệu tài khoản và nghiệp vụ trong `thread_test`; không thao tác database ứng dụng `thread`.

## 3. Import Postman
Import hai file:
- `Thread-Theory-50-Tests.postman_collection.json`
- `Thread-Theory-Local.postman_environment.json`

Chọn Environment **Thread Theory Local**. Biến `baseUrl` là `http://localhost:5011/api`.

## 4. Chạy 50 test case
Mở collection **Thread Theory Store – 50 API Test Cases** → chọn **Run** → giữ nguyên thứ tự request → không chạy song song → nhấn **Run**. Đợi Runner hoàn thành và xem tổng Passed/Failed.

Các token và ID được lưu tự động vào collection variables: customerToken, fixtureToken, adminToken, checkoutSessionId, orderId, reviewId và createdProductId.

## 5. Chạy lại
Seed lại trước khi nhấn Run lần tiếp theo:

```bash
docker compose exec test-api npm run postman:seed
```

## 6. Nếu có testcase Failed
Xem:
```bash
docker compose logs -f test-api
docker compose logs -f test-db
```
Trong Postman, mở request Failed → **Test Results** để xem assertion lỗi; **Response** để xem mã HTTP và nội dung API trả về.

Danh sách testcase và mục tiêu: `50_TEST_CASES.md`.
