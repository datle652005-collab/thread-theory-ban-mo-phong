# Danh sách 50 test case – Thread Theory Store

**Môi trường:** API test `http://localhost:5011/api`; database PostgreSQL `thread_test` trên cổng host `5434`.  
**Chạy:** Import Collection + Environment, chọn `Thread Theory Local`, mở Collection Runner và chạy tuần tự từ TC-001 đến TC-050.

| STT | Test case | Method | HTTP mong đợi |
|---:|---|---|---:|
| 1 | TC-001 Health API và PostgreSQL | GET | 200 |
| 2 | TC-002 Lấy danh sách sản phẩm | GET | 200 |
| 3 | TC-003 Lấy sản phẩm nổi bật | GET | 200 |
| 4 | TC-004 Lọc sản phẩm theo danh mục | GET | 200 |
| 5 | TC-005 Tìm kiếm sản phẩm theo từ khóa | GET | 200 |
| 6 | TC-006 Xem chi tiết sản phẩm tồn tại | GET | 200 |
| 7 | TC-007 Xem sản phẩm không tồn tại | GET | 404 |
| 8 | TC-008 Đăng ký tài khoản customer | POST | 201 |
| 9 | TC-009 Từ chối đăng ký email trùng | POST | 409 |
| 10 | TC-010 Đăng nhập sai mật khẩu | POST | 401 |
| 11 | TC-011 Đăng nhập customer hợp lệ | POST | 200 |
| 12 | TC-012 Truy cập hồ sơ khi chưa đăng nhập | GET | 401 |
| 13 | TC-013 Xem hồ sơ customer | GET | 200 |
| 14 | TC-014 Cập nhật tên hồ sơ | PATCH | 200 |
| 15 | TC-015 Thêm địa chỉ giao hàng | POST | 201 |
| 16 | TC-016 Xem danh sách địa chỉ | GET | 200 |
| 17 | TC-017 Thêm sản phẩm vào wishlist | PATCH | 200 |
| 18 | TC-018 Xem wishlist | GET | 200 |
| 19 | TC-019 Giỏ hàng customer ban đầu trống | GET | 200 |
| 20 | TC-020 Thêm sản phẩm vào giỏ | POST | 201 |
| 21 | TC-021 Thêm cùng sản phẩm tăng số lượng | POST | 201 |
| 22 | TC-022 Cập nhật số lượng giỏ hàng | PUT | 200 |
| 23 | TC-023 Từ chối số lượng giỏ hàng bằng 0 | PUT | 400 |
| 24 | TC-024 Xóa sản phẩm khỏi giỏ | DELETE | 200 |
| 25 | TC-025 Đăng nhập fixture customer | POST | 200 |
| 26 | TC-026 Kiểm tra coupon hợp lệ thuộc tài khoản | POST | 200 |
| 27 | TC-027 Từ chối coupon không hợp lệ | POST | 400 |
| 28 | TC-028 Từ chối checkout khi giỏ rỗng | POST | 400 |
| 29 | TC-029 Thêm sản phẩm vào giỏ fixture | POST | 201 |
| 30 | TC-030 Từ chối checkout thiếu địa chỉ | POST | 400 |
| 31 | TC-031 Tạo địa chỉ giao hàng cho fixture | POST | 201 |
| 32 | TC-032 Tạo checkout với coupon hợp lệ | POST | 201 |
| 33 | TC-033 Xác nhận thanh toán mô phỏng | POST | 200 |
| 34 | TC-034 Xác nhận checkout lần hai không tạo đơn trùng | POST | 200 |
| 35 | TC-035 Xem lịch sử đơn hàng của mình | GET | 200 |
| 36 | TC-036 Xem chi tiết đơn hàng của mình | GET | 200 |
| 37 | TC-037 Customer khác không xem được đơn hàng | GET | 404 |
| 38 | TC-038 Customer chưa mua không được đánh giá | POST | 403 |
| 39 | TC-039 Customer đã mua gửi đánh giá pending | POST | 201 |
| 40 | TC-040 Từ chối đánh giá trùng sản phẩm | POST | 409 |
| 41 | TC-041 Đăng nhập quản trị viên | POST | 200 |
| 42 | TC-042 Admin xem danh sách đánh giá | GET | 200 |
| 43 | TC-043 Admin tạo sản phẩm mới | POST | 201 |
| 44 | TC-044 Customer không được tạo sản phẩm | POST | 403 |
| 45 | TC-045 Admin bật trạng thái nổi bật | PATCH | 200 |
| 46 | TC-046 Admin cập nhật sản phẩm | PUT | 200 |
| 47 | TC-047 Admin xóa sản phẩm test | DELETE | 204 |
| 48 | TC-048 Admin duyệt đánh giá hợp lệ | PATCH | 200 |
| 49 | TC-049 Admin cập nhật trạng thái đơn hàng | PATCH | 200 |
| 50 | TC-050 Admin xem thống kê cửa hàng | GET | 200 |

## Tài khoản và biến môi trường
- Admin: `admin@thread.local` / `Admin123!`
- Fixture customer: `postman-coupon@example.test` / `PostmanTest123!`
- Coupon: `POSTMAN10` (giảm 10%, gán cho fixture customer)
- Sample product ID: `11111111-1111-4111-8111-111111111111`
- Base URL: `http://localhost:5011/api`

## Phụ thuộc thứ tự
TC-001 tạo runId và email ngẫu nhiên. TC-008 đăng ký tài khoản; TC-011 đăng nhập và lưu customerToken. TC-025 đăng nhập fixture customer. TC-031 tạo địa chỉ cho fixture. TC-032 tạo checkout và lưu sessionId; TC-033 xác nhận thanh toán và lưu orderId. TC-039 tạo review và lưu reviewId. TC-041 đăng nhập admin. TC-043 tạo sản phẩm và lưu createdProductId để TC-045–047 thao tác. Vì các ID/token được tạo trong lúc chạy, không chạy song song và không chỉ chạy một đoạn ở giữa collection.

## Đánh giá kết quả
- **Passed:** HTTP status đúng và tất cả assertion của request đều đạt.
- **Failed:** Status hoặc assertion sai; mở request đỏ, xem tab **Test Results** và phần **Response** để tìm lỗi.
- Trước mỗi lượt chạy lại, seed database test để đưa tài khoản, coupon và dữ liệu giao dịch về trạng thái ban đầu.

Bộ 50 case này ưu tiên luồng chính và kiểm tra phân quyền. Các nghiệp vụ hỗ trợ, newsletter, câu hỏi và notifications có API riêng trong backend, nhưng không nằm trong 50 request rút gọn này.
