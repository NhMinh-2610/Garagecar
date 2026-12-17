# CI/CD GarageCar

GitHub Actions kiểm tra code trước khi Railway triển khai nhánh `main`.
Workflow nằm tại [ci.yml](../.github/workflows/ci.yml).

## CI

CI chạy khi push lên `main`, `dev`, `codex/**`, khi mở/cập nhật pull request
vào `main` hoặc `dev`, và khi chạy thủ công từ tab Actions.

| Nhóm                         | Kiểm tra                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Frontend                     | `npm ci`, tài nguyên/liên kết, test Node/jsdom, npm audit mức high trở lên, định dạng cấu hình CI          |
| Backend                      | Ruff và toàn bộ pytest trên PostgreSQL 16 riêng của job                                                    |
| Python dependency audit      | `pip-audit --strict` trên các phụ thuộc runtime, không bỏ qua cảnh báo                                     |
| Railway image and HTTP smoke | Build image thật, migration/seed trên database tạm, kiểm tra HTTP 5 vai trò và chạy lại bước chuẩn bị demo |
| Required checks              | Chỉ thành công khi cả bốn nhóm trên thành công; lỗi, hủy hoặc bỏ qua đều không đạt                         |

Các nhóm chạy độc lập để audit lỗi không che kết quả frontend/backend.
Các phụ thuộc có cảnh báo được cập nhật; JWT dùng PyJWT và tiếp tục dùng
HS256, secret và claim hiện có. Test tương thích kiểm tra token cũ, hết hạn,
sai chữ ký và sai thuật toán; không đặt lại tài khoản hoặc mật khẩu.
CI không dùng bí mật hoặc database Railway. Mật khẩu trong workflow và
`compose.test.yml` chỉ dùng cho môi trường thử bị hủy sau job.
Kết quả pytest và audit được giữ dưới dạng Actions artifacts trong 7 ngày.

## CD trên Railway

Service Garagecar liên kết với nhánh `main`. Trong **Settings → Source**,
bật **Auto Deploy** và **Wait for CI**. Railway sẽ chờ các GitHub Actions
trên commit thành công trước khi triển khai. Không bấm redeploy thủ công
để bỏ qua một lần CI đang lỗi.

Railway dùng [Dockerfile](../deploy/railway/Dockerfile), chạy
`python railway_prepare.py` trước deploy và kiểm tra `/api/ready`.
Giữ các biến `DATABASE_URL`, `JWT_SECRET` và mật khẩu demo trong Railway;
không thêm chúng vào GitHub workflow. Giữ 1 replica và 1 worker.

Quy trình cập nhật:

1. Tạo nhánh, commit code và mở pull request vào `main`.
2. Chờ tất cả job, đặc biệt **Required checks**, đạt trên commit mới nhất.
3. Merge pull request. CI chạy lại trên commit `main`; Railway chờ kết quả.
4. Kiểm tra deployment đúng SHA, trạng thái thành công và `/api/ready` trả 200.
5. Chạy kiểm tra đăng nhập 5 vai trò khi cần, dùng mật khẩu riêng đã đặt.

**Wait for CI là cài đặt service trên Railway**, không phải một bước deploy
bằng token trong GitHub Actions. Quy tắc bảo vệ nhánh trên GitHub là cài đặt
riêng: nếu bật, chọn **Required checks** làm điều kiện merge và giới hạn push
trực tiếp phù hợp với người quản lý repository.

## Khi kiểm tra hoặc triển khai lỗi

- Xem job/bước lỗi trong Actions. Sửa nguyên nhân; không dùng `continue-on-error`
  hoặc bỏ audit để làm pipeline xanh.
- CI lỗi không thay đổi database hoặc bản ứng dụng đang phục vụ trên Railway.
- Nếu bản mới không đạt pre-deploy/healthcheck, kiểm tra log và giữ bản ổn định.
- Khi cần rollback, chọn deployment ổn định trước đó trên Railway. Rollback
  code không tự hoàn tác migration; phải có backup và kế hoạch dữ liệu riêng.
- Các thay đổi chưa commit trên máy không có trong bản triển khai.

Tài liệu Railway: [GitHub autodeploys và Wait for CI](https://docs.railway.com/deployments/github-autodeploys).
