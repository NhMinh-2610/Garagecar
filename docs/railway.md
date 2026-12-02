# Triển khai AutoPro lên Railway

Bản Railway dùng **một service web (Nginx + FastAPI) và một service PostgreSQL**. Giao diện, API và PWA dùng chung tên miền HTTPS; ảnh công việc vẫn lưu trong PostgreSQL. Không cần giữ máy tính hay tunnel chạy sau khi triển khai thành công.

## 1. Đưa cấu hình lên GitHub

Commit/push các tệp thay đổi của đợt chuẩn bị Railway vào nhánh bạn muốn triển khai. Railway lấy mã đã đẩy lên GitHub; mã chưa commit trên máy không tự xuất hiện trên Railway.

- Cấu hình: [railway.json](../railway.json).
- Image triển khai: [deploy/railway/Dockerfile](../deploy/railway/Dockerfile).
- Biến môi trường mẫu: [deploy/railway/.env.example](../deploy/railway/.env.example).
- Chuẩn bị database: [be/railway_prepare.py](../be/railway_prepare.py).

Docker Compose local tiếp tục dùng `be/Dockerfile`. Không đưa file `be/.env`, backup database hoặc thư mục dự án Django tham khảo lên image Railway.

## 2. Tạo project và PostgreSQL

1. Đăng nhập [Railway](https://railway.com/), tạo project mới.
2. Thêm service **PostgreSQL**, giữ tên `Postgres` hoặc ghi lại tên thực tế.
3. Thêm service ứng dụng từ GitHub repo Garagecar, chọn nhánh đã chứa cấu hình mới.
4. Giữ **Root Directory ở thư mục gốc repo** (`/`), không đặt thành `be` hoặc `fe`.
5. Config file là `/railway.json`. File này chọn Dockerfile riêng, bước pre-deploy và healthcheck.

PostgreSQL và web phải ở cùng project/environment. App sử dụng kết nối database nội bộ, không cần mở cổng PostgreSQL ra Internet. Railway cung cấp các biến kết nối từ service database. [PostgreSQL trên Railway](https://docs.railway.com/databases/postgresql)

## 3. Điền Variables của service web

| Biến               | Giá trị                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`     | `${{Postgres.DATABASE_URL}}` — đổi `Postgres` nếu service có tên khác, hoặc chọn Add Reference |
| `JWT_SECRET`       | Chuỗi bí mật ngẫu nhiên riêng, giữ nguyên qua các lần deploy                                   |
| `JWT_EXPIRE_HOURS` | `24`                                                                                           |
| `SEED_DEMO`        | `true`, theo lựa chọn dùng bộ demo 5 vai trò                                                   |
| `DEMO_PASSWORD`    | Mật khẩu riêng cho 5 tài khoản demo mới; từ 12 ký tự, tối đa 72 byte UTF-8                     |

Tạo giá trị riêng cho `JWT_SECRET` bằng Python trên máy, rồi dán kết quả vào Railway Variables:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Chạy lại lệnh nếu muốn tạo mật khẩu ngẫu nhiên cho `DEMO_PASSWORD`; hai giá trị nên khác nhau. Không commit các giá trị này. Mật khẩu demo công khai `Demo123456!` của bản local không được dùng để khởi tạo demo Railway.

Không cần tự đặt `PORT`: ứng dụng đọc cổng Railway cấp và lắng nghe trên mọi interface. Sau khi có tên miền, có thể đặt thêm `CORS_ORIGIN=https://ten-web-cua-ban.up.railway.app`. Giao diện hiện có tự gọi `/api` cùng tên miền; không điền địa chỉ localhost hay IP máy tính vào JavaScript. [Cổng và healthcheck](https://docs.railway.com/deployments/healthchecks)

## 4. Deploy và tạo đường dẫn HTTPS

1. Deploy service web sau khi đã lưu Variables.
2. Railway build image rồi chạy `python railway_prepare.py` ở bước **Pre-deploy**. Script chạy Alembic đến revision mới nhất, sau đó tạo demo nếu `SEED_DEMO=true`. Nếu bước này lỗi, deployment không được chuyển sang phục vụ.
3. Đợi healthcheck `/api/ready` đạt. Nginx và FastAPI đều phải hoạt động thì endpoint này mới trả 200.
4. Vào service web → **Settings → Networking → Public Networking → Generate Domain**. Dùng cổng mà app đang lắng nghe theo `PORT`; thông thường là 8080 khi chạy image này ngoài Railway.
5. Mở URL HTTPS Railway cấp, sau đó thử trên điện thoại bằng 4G/5G.

Để trống custom Start Command: image đã có lệnh khởi động. Không thay bằng `uvicorn main:app ...` vì sẽ bỏ qua Nginx và các giới hạn request. Giữ **1 replica, 1 Uvicorn worker** cho phiên bản đang có tác vụ nhắc bảo dưỡng chạy trong app.

Pre-deploy dùng container riêng và truy cập database qua mạng nội bộ. Schema và demo được ghi vào PostgreSQL; script không dựa vào dữ liệu ghi ra filesystem của container pre-deploy. [Pre-deploy command](https://docs.railway.com/deployments/pre-deploy-command)

Railway cấp HTTPS cho public domain. [Public networking](https://docs.railway.com/networking/public-networking)

## 5. Tài khoản demo và dữ liệu

| Vai trò       | Email                         |
| ------------- | ----------------------------- |
| Quản trị      | `admin.demo@autopro.com`      |
| Cố vấn        | `advisor.demo@autopro.com`    |
| Kế toán       | `accountant.demo@autopro.com` |
| Kỹ thuật viên | `mechanic.demo@autopro.com`   |
| Khách hàng    | `customer.demo@autopro.com`   |

Mật khẩu ban đầu là **giá trị `DEMO_PASSWORD` bạn đã đặt**, không phải mật khẩu local. Bộ demo gồm xe, kho, báo giá, phiếu sửa, chứng từ, bảo dưỡng, nhân sự và hội thoại như bản hiện tại, với ngày tạo neo vào ngày seed đầu tiên.

Deploy lại chỉ kiểm tra manifest demo; không tạo trùng, không cộng lại tồn kho, không đặt lại trạng thái phiếu hoặc mật khẩu. Đổi biến `DEMO_PASSWORD` sau khi đã tạo tài khoản cũng không tự đổi mật khẩu của chúng; dùng chức năng đổi/reset mật khẩu hiện có nếu cần.

Database Railway là database riêng. Dữ liệu và các thao tác bạn đã làm trên máy tính không tự chuyển lên Railway. Không restore bản local đè lên bộ demo Railway nếu chưa có kế hoạch chuyển dữ liệu và backup riêng. Tài khoản công khai có thể phát sinh thao tác demo; chỉ chia sẻ mật khẩu cho người cần thử ứng dụng.

## 6. Kiểm tra sau deploy

Mở `/api/health`, `/api/ready`, `/login`, lần lượt đăng nhập 5 vai trò. Có thể chạy bộ kiểm tra chỉ đọc từ máy tính:

```powershell
$env:DEMO_PASSWORD = 'mat-khau-demo-rieng-da-dat-tren-Railway'
python scripts/smoke-test.py --url https://TEN-THAT.up.railway.app --demo
Remove-Item Env:DEMO_PASSWORD
```

Thay URL và mật khẩu bằng giá trị thật. Script không in mật khẩu hoặc token và không tạo phiếu/thu chi. Nó đăng nhập, đọc API và kiểm tra quyền giữa các vai trò.

Nút Cài AutoPro dùng domain HTTPS mới. Dữ liệu nghiệp vụ vẫn cần mạng; việc cài PWA không tạo bản database offline. Biểu tượng đã cài từ tunnel hoặc IP local vẫn trỏ tới địa chỉ cũ, cần thêm lại từ URL Railway.

## 7. Lỗi thường gặp

| Hiện tượng                                           | Kiểm tra                                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Build không thấy `be/requirements.txt` hoặc `fe`     | Root Directory phải là `/`; dùng Dockerfile `deploy/railway/Dockerfile`                      |
| Không tìm thấy module/command khi pre-deploy         | Không đổi working directory `/app` của image; bỏ Start Command cũ                            |
| Lỗi kết nối PostgreSQL                               | `DATABASE_URL` phải tham chiếu service database đang chạy, không phải localhost              |
| Thiếu JWT secret hoặc mật khẩu demo                  | Điền Variables; không dùng giá trị rỗng/giá trị mẫu                                          |
| Pre-deploy thất bại lần đầu                          | Xem log migration/seed; chờ PostgreSQL sẵn sàng rồi Redeploy, không tự sửa `alembic_version` |
| Có tài khoản nhưng mật khẩu mới không đăng nhập được | Seed giữ mật khẩu cũ; thay Variables không phải thao tác reset mật khẩu                      |
| Public domain trả 502 hoặc healthcheck lỗi           | Xem log Nginx/FastAPI, kiểm tra target port khớp `PORT` và `/api/ready`                      |
| Không có dữ liệu local đã thao tác                   | Đây là bộ demo mới trên database Railway riêng                                               |

Nginx chỉ chuyển proxy headers do chính nó tạo cho FastAPI; Uvicorn chỉ tin proxy loopback. Trong image Railway, nhận diện client lấy từ `X-Real-IP` do Railway edge cung cấp, bỏ qua `X-Forwarded-For` của client. Image này cần được đặt sau Railway public edge như cấu hình trên. Ngoài môi trường Railway, image dùng IP kết nối trực tiếp. [Headers của Railway edge](https://docs.railway.com/networking/public-networking/specs-and-limits)

## 8. Diễn tập local bằng image Railway

Tại thư mục gốc repo, Docker Desktop phải đang chạy:

```powershell
docker build --file deploy/railway/Dockerfile --tag garagecar-railway-check .
docker compose -p garagecar-railway-check -f deploy/railway/compose.test.yml up --no-build -d --wait --wait-timeout 240
$env:DEMO_PASSWORD = 'RailwayLocalTest2026!'
python scripts/smoke-test.py --url http://localhost:3100 --demo
Remove-Item Env:DEMO_PASSWORD
docker compose -p garagecar-railway-check -f deploy/railway/compose.test.yml down
```

Stack này dùng cổng 3100, database tmpfs riêng và mật khẩu kiểm thử công khai chỉ phục vụ local. Dừng database sẽ mất bộ dữ liệu kiểm thử này; không trỏ stack vào database demo hiện có và không dùng file test để triển khai Railway.
