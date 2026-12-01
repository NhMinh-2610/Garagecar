# Kế hoạch demo AutoPro — 15 phút trình diễn, 5 phút hỏi đáp

Kế hoạch soạn ngày 19/11/2026, **cập nhật sau khi kiểm tra database và API thực tế ngày 20/11/2026**. Phạm vi trình diễn là ứng dụng FastAPI/AutoPro hiện tại. Cây Django legacy không thuộc buổi demo này.

Thời lượng đã thống nhất: **15 phút demo + 5 phút hỏi đáp**. Bộ đang kiểm tra là project Docker `garagecar-demo`, web `http://localhost:3000`, database revision `009_finance_decisions`, dữ liệu seed neo ngày 18/11/2026. Cả ba service healthy; 5 tài khoản đăng nhập thành công; **72 kiểm tra HTTP đạt**. Các truy vấn dữ liệu chạy trong transaction READ ONLY. Smoke test có đăng nhập, cập nhật thông tin phiên/lần đăng nhập thông thường, nhưng không duyệt báo giá, tạo phiếu, xuất kho, thu tiền hay giao xe. Chưa chạy trọn luồng ghi trên giao diện để giữ City cho buổi demo; các cập nhật thu chi đã được áp dụng, xem [luồng tài chính](finance-workflow.md).

## 1. Mục tiêu và câu chuyện

Thông điệp chính: **một hồ sơ xe được tiếp nối giữa khách hàng, cố vấn, xưởng, kho và kế toán; mỗi vai trò chỉ thực hiện công việc được giao**.

Xe chính là **Honda City, biển số `DEMOCITY`**. Hồ sơ đã được tiếp nhận, có chẩn đoán và báo giá chính thức chờ khách duyệt. Trình diễn trực tiếp phần còn lại đến bàn giao xe. Phần tiếp nhận/sơ bộ trước đó được giới thiệu bằng lịch sử có sẵn; không nói rằng các bước chuẩn bị đã được làm trực tiếp trên sân khấu.

Ba kết quả cần cho người xem thấy:

- Khách duyệt đúng báo giá, garage chuyển đúng hạng mục sang phiếu và xuất kho.
- Thợ nộp bằng chứng/mã vật tư; cố vấn nghiệm thu; kế toán mới thu tiền.
- Tài chính, nhân sự, bảo dưỡng và hỗ trợ khách hàng dùng chung hệ thống dữ liệu.

## 2. Người thao tác và phiên đăng nhập

Một người có thể trình bày toàn bộ. Nếu có hai người, người A dẫn chuyện và dùng Admin/Cố vấn/Kế toán; người B dùng Khách hàng/Thợ. Tập trước việc chuyển cửa sổ và thống nhất biển số, SKU, số tiền.

| Phiên          | Email                         | Portal        | Mở sẵn tại                         |
| -------------- | ----------------------------- | ------------- | ---------------------------------- |
| A — Admin      | `admin.demo@autopro.com`      | `/admin`      | Kho, sổ chi, nhân sự và báo cáo    |
| B — Cố vấn     | `advisor.demo@autopro.com`    | `/advisor`    | Kiểm tra & Báo giá, lọc `DEMOCITY` |
| C — Khách hàng | `customer.demo@autopro.com`   | `/customer`   | Báo giá của `DEMOCITY`             |
| D — Thợ        | `mechanic.demo@autopro.com`   | `/mechanic`   | Công việc được giao                |
| E — Kế toán    | `accountant.demo@autopro.com` | `/accountant` | Thu tiền & Lịch sử thanh toán      |

Mật khẩu ban đầu của cả năm tài khoản: `Demo123456!`. Nếu đã đổi, dùng mật khẩu hiện tại; seed không reset mật khẩu.

Dùng **năm profile/context trình duyệt độc lập** và đặt tên cửa sổ theo vai trò. Các tab cùng profile dùng chung localStorage; đăng nhập vai trò khác có thể ghi đè phiên. Kiểm tra đúng email ở từng cửa sổ trước khi bắt đầu.

## 3. Bộ dữ liệu cần chuẩn bị

**Kết luận: đủ dữ liệu cho kịch bản 15 phút**, có hồ sơ chính và hồ sơ dự phòng ở từng giai đoạn. Số liệu thực tế ngày 20/11:

| Nhóm          | Dữ liệu thực tế                                                              | Đánh giá                                                |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| Tài khoản     | 5 tài khoản, đủ 5 vai trò, đều active, không khóa nhóm quyền                 | Đã đăng nhập và đọc API thành công                      |
| Xe và dịch vụ | 8 xe, 13 lượt dịch vụ, 24 báo giá                                            | Có tiếp nhận, chẩn đoán, chờ duyệt và sẵn sàng giao thợ |
| Xưởng         | 9 phiếu, 24 hạng mục: 1 draft, 1 working, 1 completed, 6 paid                | Đủ xem tiến độ và làm hồ sơ dự phòng                    |
| Kho           | 12 vật tư, 29 biến động; `DEMO-WIPER` còn 3, giá 340.000đ; ledger khớp 3     | Đủ xuất 1 cho City; thợ đủ quyền                        |
| Bằng chứng    | 35 ảnh JPEG trong DB; file mẫu 46.034 byte, 960×540, đọc ảnh thành công      | Đủ xem ảnh và chuẩn bị upload mô phỏng                  |
| Thu–chi       | 6 phiếu thu; 4 đề nghị chi ở submitted/approved/paid/cancelled               | Đủ xem quy trình và báo cáo                             |
| Lịch hẹn      | 4 lịch: 2 pending ngày 19/11, 1 confirmed ngày 20/11, 1 cancelled ngày 21/11 | Có dữ liệu; pending đã ở ngày trước                     |
| Nhân sự       | 4 hồ sơ, 6 ca ngày 18–19/11; 3 chứng chỉ; 3 đơn nghỉ                         | Đủ trình bày lịch sử; chưa có ca 20/11                  |
| Bảo dưỡng     | 8 hồ sơ xe, 9 lịch, 3 lịch sử, 15 nhắc hạn: 8 published, 7 pending           | Đủ dữ liệu; liên kết nguồn cần cách mở phù hợp bên dưới |
| Hỗ trợ        | 3 hội thoại, 6 tin nhắn; hội thoại VF 8 đang mở và đã có cố vấn              | Đủ gửi/nhận trực tiếp                                   |

### 3.1. Bản đồ hồ sơ đã xác minh

| Dữ liệu                            | Trạng thái kiểm tra ngày 20/11/2026                                     | Dùng để trình bày                                  |
| ---------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------- |
| `DEMOCITY` — Honda City            | Xe #3; lượt #10; báo giá #20, final v2 pending, 420.000đ; chưa có phiếu | Luồng chính từ duyệt đến giao xe                   |
| `DEMOSELTOS` — Kia Seltos          | Tiếp nhận, báo giá sơ bộ pending                                        | Minh họa đầu vào, hoặc bài demo dài hơn            |
| `DEMOC200` — Mercedes-Benz C-Class | Đang chẩn đoán                                                          | Dự phòng cho câu hỏi về kiểm tra kỹ                |
| `DEMOVF5` — VinFast VF 5           | Báo giá chính thức approved, sẵn sàng tạo phiếu                         | Dự phòng nếu luồng duyệt City không thực hiện được |
| `DEMOVF8` — VinFast VF 8           | Phiếu #7 working, 1/2 hạng mục xong; hội thoại #1 mở, cố vấn #2         | Dự phòng phần xưởng, bảo dưỡng và chat             |
| `DEMOVIOS` — Toyota Vios           | Phiếu #8 draft, 0/2 hạng mục xong, 860.000đ                             | Dự phòng bắt đầu sửa, ảnh và checklist             |
| `DEMOACCENT` — Hyundai Accent      | Phiếu #9 completed, 2/2 hạng mục xong, đã QC, chưa thu, 1.350.000đ      | Dự phòng phần thu tiền                             |
| `DEMORANGER` — Ford Ranger         | Lịch sử các phiếu paid, xe đã giao                                      | Lịch sử, phiếu thu và doanh thu                    |

Dữ liệu cho xe chính đã đối chiếu giữa báo giá, kho, sổ biến động và tài khoản:

- Hạng mục: `[DEMO] Thay bộ gạt mưa`.
- Vật tư: SKU **`DEMO-WIPER`**, một đơn vị.
- Đơn giá vật tư: **340.000đ**; tiền công: **80.000đ**; tổng báo giá: **420.000đ**.
- Tồn hiện tại: **3**, sổ biến động cũng bằng **3**. Chưa xuất khi báo giá còn chờ; sau khi tạo phiếu thành công: **2**.
- Nếu đã có giao dịch khác, ghi tồn thực tế là `S0` và đối chiếu sau tạo phiếu bằng `S0 - 1`; không sửa tồn để ép số trình diễn.
- Người thực hiện: tài khoản thợ mẫu `mechanic.demo@autopro.com`.
- Mã thanh toán mẫu: `DEMO-CITY-001`; đây là mã minh họa do người thao tác nhập, không phải giao dịch ngân hàng thật.

Chuẩn bị ảnh bao bì/nhãn và ảnh hoàn thành ở vị trí dễ chọn, JPEG/PNG nhỏ hơn 3 MB. Có thể dùng [ảnh minh họa có sẵn](../be/data/demo_evidence.jpg), nhưng phải nói rõ đó là ảnh mô phỏng. Hệ thống kiểm tra mã nhập và định dạng ảnh, chưa tự đọc mã từ ảnh hoặc chứng minh phụ tùng chính hãng.

Không ghi cứng ID phiếu/lượt trong lời dẫn: ID được xác định từ dữ liệu đang chạy. Tìm bằng biển số và ghi lại ID sau khi tạo phiếu.

### 3.2. Điểm cần chuẩn bị hoặc nói rõ

1. **Nguồn lịch bảo dưỡng:** cả 9 lịch vẫn lưu URL cũ `http://localhost:8000/static/demo/maintenance.html`. Frontend đã được sửa để nhận diện đúng URL demo cũ này và mở `/static/demo/maintenance.html` trên cùng origin/cổng đang dùng; không sửa bản ghi lịch sử hoặc liên kết nguồn khác. Trang đúng qua bộ Docker là [trang mô phỏng trên cổng 3000](http://localhost:3000/static/demo/maintenance.html). Làm mới trình duyệt để nhận JavaScript đã sửa trước buổi.
2. **Ca làm hôm nay:** chưa có ca ngày 20/11; phần nhân sự xem các ca mẫu ngày 18–19/11 và ghi rõ là lịch sử. Nếu muốn demo phân ca hôm nay thì cần tạo thêm trước buổi hoặc dành riêng thời gian thao tác; kịch bản 15 phút không yêu cầu thêm.
3. **Lịch hẹn:** dùng lịch confirmed ngày 20/11 khi giới thiệu lịch trong ngày. Hai lịch pending hiện thuộc 19/11; không giới thiệu chúng là lịch mới của hôm nay.
4. **Cách ly hai khách hàng:** chỉ có một tài khoản customer, đang sở hữu cả 8 xe. Đủ trình bày 5 vai trò; chưa đủ trình diễn trực tiếp hai chủ xe không xem được xe nhau nếu không bổ sung bộ dữ liệu khách thứ hai.
5. **Ảnh và bảo dưỡng:** ảnh hiện có là ảnh mô phỏng, lịch có mốc giả lập. Đủ kiểm tra luồng lưu/đọc/đối chiếu mã; không phải bằng chứng sửa xe thật hoặc tài liệu hãng thật.
6. **Chứng chỉ:** EV safety còn hiệu lực đến 18/11/2027; diagnostics đến 18/03/2027. Chứng chỉ air conditioning đã hết hạn 08/11/2026, dùng để minh họa tình trạng hết hạn nếu được hỏi.

Hiện chưa cần thêm dữ liệu nghiệp vụ để chạy luồng City. Các điểm còn lại được xử lý bằng chọn đúng dữ liệu/kỳ hiển thị; chưa tạo thêm ca/khách hoặc sửa trạng thái City. Việc sửa lỗi ứng dụng không đồng nghĩa các hạng mục review cần migration dữ liệu như idempotency kho/ảnh, snapshot chứng từ hoặc phân trang server đã được triển khai.

## 4. Chuẩn bị trước buổi demo

### Trước một ngày

1. Tập đầy đủ luồng trên database dành cho diễn tập. Đo thời gian, nhất là chọn ảnh và chuyển năm phiên đăng nhập.
2. Chuẩn bị cửa sổ theo thứ tự A–E; đặt cùng mức zoom dễ đọc, kiểm tra trên đúng màn hình trình chiếu.
3. Chuẩn bị ba ảnh chụp hoặc video ngắn từ lần chạy thử thật: báo giá được duyệt, phiếu đủ bằng chứng, phiếu đã thu. Ghi rõ đây là phương án dự phòng đã quay trước.
4. Kiểm tra bản đồ dữ liệu ở mục 3; lưu tồn SKU gạt mưa trước thao tác, báo giá, tiền công và tổng tiền.
5. Giữ một bộ dữ liệu chưa thao tác cho buổi chính. Chạy lại `seed.py --demo` **không** đưa xe/phiếu đã thay đổi về trạng thái ban đầu.

Có thể tạo project Docker riêng để tập, dùng các cổng khác với bộ đang chạy:

```powershell
$env:COMPOSE_PROJECT_NAME = "garagecar-rehearsal01"
$env:WEB_PORT = "3001"
$env:API_PORT = "8003"
$env:DB_PORT = "5436"
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

Mở `http://localhost:3001`. Các tài khoản demo giống mục 2 nhưng dữ liệu nằm trong volume của project diễn tập. Khi tập xong có thể dừng bằng `docker compose -p garagecar-rehearsal01 down`, giữ nguyên volume. Lượt tập mới từ đầu dùng tên project mới sau khi giải phóng các cổng; không xóa manifest hoặc dữ liệu cũ để ép seed lại.

### Trước 60–30 phút

Chọn đúng bộ demo đã dùng trong dự án, với project riêng `garagecar-demo`:

```powershell
$env:COMPOSE_PROJECT_NAME = "garagecar-demo"
$env:WEB_PORT = "3000"
$env:API_PORT = "8002"
$env:DB_PORT = "5435"
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
docker compose -p garagecar-demo ps
python scripts/smoke-test.py --url http://localhost:3000 --demo
```

Chỉ bắt đầu trình diễn khi cả ba service healthy, smoke test thành công và City còn ở bước chờ duyệt. Nếu bộ này đã được diễn tập làm thay đổi trạng thái, chuẩn bị một project demo mới với cổng chưa dùng và thay nhất quán URL của năm phiên; không sửa database cũ bằng tay.

Làm việc này đủ sớm để tải/build xong. Không cài thư viện, build image hoặc nâng migration trong 15 phút trình diễn. Bộ PostgreSQL Docker cũ ở project khác có thể thuộc revision khác; sử dụng đúng project demo đã xác nhận.

### Trước 10 phút

- Đăng nhập đủ năm phiên; kiểm tra quyền mặc định, đặc biệt quyền workshop của thợ.
- Xác nhận City còn báo giá pending, SKU đúng, tồn đủ, giá kho khớp báo giá và khách hàng liên kết đúng.
- Mở sẵn ảnh, danh sách công việc, trang thu tiền, một nhắc hạn đã published và hội thoại VF 8 đã có cố vấn.
- Chọn đúng tháng có dữ liệu cho báo cáo doanh thu.
- Giữ Docker và laptop hoạt động; tắt thông báo gây gián đoạn. Kiểm tra CDN/tài nguyên biểu đồ đã tải trong điều kiện mạng sẽ dùng.
- Không bấm duyệt báo giá, chuyển phiếu, thu tiền hoặc giao xe chỉ để kiểm tra nút trước giờ diễn: những thao tác này làm thay đổi dữ liệu.

## 5. Kịch bản thao tác đúng 15 phút

| Thời gian   | Phiên    | Thao tác cụ thể                                                                                                                                                                                    | Kết quả cần cho thấy / lời dẫn                                                                                                                              |
| ----------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00:00–00:45 | A        | Mở trang tổng quan, nêu đối tượng sử dụng                                                                                                                                                          | “AutoPro kết nối tiếp nhận, xưởng, kho và kế toán trên cùng hồ sơ xe.” Nêu có 5 vai trò.                                                                    |
| 00:45–01:30 | A → B    | Chỉ nhanh các nhóm chức năng; chuyển sang cố vấn                                                                                                                                                   | Nhân sự thuộc Admin; cố vấn phụ trách tiếp nhận, báo giá, điều phối và QC.                                                                                  |
| 01:30–03:00 | B        | Mở `DEMOCITY`; xem nhu cầu, kiểm tra đầu vào, chẩn đoán, lịch sử sơ bộ và báo giá final v2                                                                                                         | Nói rõ các bước trước đã chuẩn bị. Chỉ hạng mục gạt mưa, số lượng 1, 340.000đ + 80.000đ = 420.000đ. Ghi tồn `S0` từ phiên A đã mở sẵn.                      |
| 03:00–04:00 | C        | Vào **Báo giá & Xác nhận**, mở City, **Xem & Xác nhận** rồi **Đồng ý báo giá**                                                                                                                     | Cố vấn thấy hồ sơ sẵn sàng tạo phiếu. Khách xác nhận đúng phiên bản, chưa thu tiền.                                                                         |
| 04:00–05:15 | B → A    | Chọn **Tạo phiếu & Giao thợ**, chọn thợ mẫu, xác nhận. Chuyển sang Kho và làm mới                                                                                                                  | Ghi ID phiếu. Tồn giảm đúng `S0 - 1`; xem biến động xuất theo phiếu. Hạng mục và tổng tiền được dùng lại từ báo giá.                                        |
| 05:15–07:45 | D        | Vào **Công việc của tôi**, mở phiếu City, **Bắt đầu sửa**, tích checkbox hạng mục để mở form ảnh. Chọn ảnh bao bì/kết quả, thử `SAI-MA-DEMO`, sửa thành `DEMO-WIPER`, gửi ảnh rồi hoàn thành phiếu | Thử sai mã một lần để thấy kiểm soát nghiệp vụ. Nút **Ảnh & Bằng chứng** dùng xem gallery; form gửi nằm ở checkbox công việc. Không diễn retry do mất mạng. |
| 07:45–08:30 | E        | Làm mới phần thu tiền, chọn đúng phiếu City vừa hoàn thành                                                                                                                                         | Chỉ ra trạng thái chưa nghiệm thu và thao tác thu chưa được mở. Không dùng DevTools để ép request.                                                          |
| 08:30–09:15 | B        | Mở hồ sơ City, **Nghiệm thu**, xác nhận công việc/an toàn và nhập nội dung chạy thử/lý do mô phỏng                                                                                                 | Hồ sơ có người/thời điểm QC; chuyển sang chờ thu. Nội dung là kịch bản mô phỏng, không phải xác nhận xe thật.                                               |
| 09:15–10:30 | E        | Làm mới **Thu tiền & Phiếu thu**, chọn **Thu toàn bộ**, phương thức chuyển khoản, mã `DEMO-CITY-001`; xem **Chi tiết** và **Sổ phiếu thu**                                                         | Phiếu thành paid, có phiếu thu 420.000đ và người thu. Đây là ghi nhận tại quầy, chưa tích hợp ngân hàng/cổng thanh toán.                                    |
| 10:30–11:00 | B        | Chọn City trong tiếp nhận, **Giao xe**                                                                                                                                                             | Xe chuyển sang delivered, hồ sơ dịch vụ kết thúc; lịch sử vẫn xem được.                                                                                     |
| 11:00–12:00 | A        | Xem `DEMO-EXP-001` chờ duyệt, `002` đã duyệt, `003` đã chi; xem ca 18–19/11, chứng chỉ/đơn nghỉ của thợ                                                                                            | Nêu tách lập–duyệt–chi và quản lý hồ sơ nhân sự. Không gọi dữ liệu ca cũ là ca hôm nay.                                                                     |
| 12:00–13:00 | C hoặc B | Mở **Bảo dưỡng & Nhắc hạn**, VF 8/nhắc published #1, xem lịch và bấm nguồn demo                                                                                                                    | Nhắc #1 đang soon; nhắc City #5 đang due. Nguồn demo theo origin hiện tại, cổng 3000 khi chạy Docker. Mốc DEMO là giả lập.                                  |
| 13:00–14:00 | C → B    | Dùng hội thoại VF 8 đã phân cố vấn: khách gửi câu hỏi ngắn, cố vấn trả lời                                                                                                                         | Minh họa hội thoại theo xe và dữ liệu cập nhật. Nếu chờ quá lâu, xem tin có sẵn rồi chuyển tiếp.                                                            |
| 14:00–15:00 | A        | Chọn tháng **11/2026**, đối chiếu phiếu City với doanh thu. Nhắc lại ba kết quả; chuyển hỏi đáp                                                                                                    | Hiện tháng 11 có 1 phiếu Ford, 1.370.000đ. Nếu chỉ thu thêm City: 2 phiếu, 1.790.000đ. Nêu giới hạn và phần còn phát triển.                                 |

Tổng cộng: **15 phút**. Nếu quá giờ, cắt theo thứ tự: chat trực tiếp → xem sâu nhân sự → xem sổ chi. Giữ phần chính đến thu tiền và bàn giao; không cắt bước nghiệm thu.

### 5.1. Phiếu thao tác cho người trực tiếp bấm

**Bước 1 — Mở và đối chiếu hồ sơ (Cố vấn).** Vào **Kiểm tra & Báo giá**, tìm `DEMOCITY`. Đối chiếu lượt #10, final v2 (#20), tổng 420.000đ; có chẩn đoán, chưa có phiếu sửa. Không chọn **Ghi kiểm tra kỹ** hoặc **Lập báo giá chính thức** lần nữa vì thay đổi đó có thể yêu cầu khách duyệt lại. Chuyển Admin xem SKU `DEMO-WIPER`, tồn 3.

**Bước 2 — Khách duyệt.** Ở phiên Customer, vào **Báo giá & Xác nhận**, chọn City, **Xem & Xác nhận**. Nhập ghi chú `Đồng ý báo giá phiên bản 2, tổng 420.000đ.` rồi chọn **Đồng ý báo giá**. Cố vấn làm mới khi cần; trạng thái chuyển từ awaiting_approval sang ready, còn tồn 3 vì chưa tạo phiếu.

**Bước 3 — Tạo phiếu và xuất kho (Cố vấn).** Chọn **Tạo phiếu & Giao thợ**, chọn thợ mẫu đang liên kết `mechanic.demo@autopro.com`, bấm **Tạo phiếu sửa chữa**. Ghi lại số phiếu mới từ kết quả, dùng số đó ở các cửa sổ sau. Kết quả mong đợi: phiếu draft, tổng 420.000đ; lượt in_workshop, báo giá converted; tồn gạt mưa 3 → 2. Không nhập lại hạng mục hoặc đổi đơn giá.

**Bước 4 — Bắt đầu sửa (Thợ).** Vào **Công việc của tôi**, làm mới/tìm `DEMOCITY` và số phiếu vừa tạo. Chọn **Bắt đầu sửa**. Phiếu phải thành working, checklist được mở.

**Bước 5 — Bằng chứng và kiểm soát mã (Thợ).** Tích checkbox của hạng mục thay gạt mưa để mở form **Ảnh kết quả & Xác nhận công việc**. Điền:

| Trường                     | Giá trị dùng khi demo                                                               |
| -------------------------- | ----------------------------------------------------------------------------------- |
| Ảnh kết quả sau thực hiện  | File mô phỏng đã chuẩn bị                                                           |
| Ảnh bao bì / nhãn sản phẩm | File mô phỏng đã chuẩn bị; có thể dùng cùng ảnh có dấu DEMO nếu chỉ minh họa luồng  |
| Mã sản phẩm / mã vạch      | Thử `SAI-MA-DEMO` một lần; sau đó sửa thành `DEMO-WIPER`                            |
| Số lô / serial             | `DEMO-LOT-CITY-001` hoặc để trống                                                   |
| Kết quả / số đo / ghi chú  | `DEMO: Thay bộ gạt mưa và kiểm tra theo kịch bản mô phỏng, không phải sửa xe thật.` |

Chọn **Gửi ảnh & Xác nhận hoàn thành**. Lần mã sai phải báo không khớp; giữ file/ghi chú và sửa mã đúng để gửi. Thành công sẽ lưu ảnh bao bì + kết quả và đánh dấu hạng mục xong. Nút **Ảnh & Bằng chứng** trên card dùng xem lại ảnh, không phải điểm mở form gửi. Nếu submit lỗi mạng, không bấm liên tiếp; chuyển phương án dự phòng thay vì thử khẳng định retry idempotent.

**Bước 6 — Hoàn thành phiếu (Thợ).** Sau khi checklist 1/1, chọn **Hoàn thành phiếu** và xác nhận. Phiếu completed; lượt City chưa có QC nên chưa được thu.

**Bước 7 — Chứng minh chặn thu trước QC (Kế toán).** Mở **Thu tiền & Phiếu thu**, làm mới; tìm đúng số phiếu City, không chọn phiếu Accent #9. City phải hiện **Chờ nghiệm thu** và **Thu toàn bộ** chưa khả dụng. Chỉ cho thấy điều kiện này, không ép request ngoài giao diện.

**Bước 8 — Nghiệm thu (Cố vấn).** Trở lại City trong **Kiểm tra & Báo giá**, chọn **Nghiệm thu**. Tích cả `Đã kiểm tra các công việc đã thực hiện` và `Đã kiểm tra an toàn`; nhập kết quả `DEMO: Đã đối chiếu ảnh và công việc theo kịch bản; không chạy xe thật.`. Lưu. Lượt phải thành qc_passed.

**Bước 9 — Thu tiền (Kế toán).** Làm mới, chọn đúng City → **Thu toàn bộ**. Chọn `Chuyển khoản`, mã giao dịch `DEMO-CITY-001`, đối chiếu **420.000đ** rồi xác nhận trong môi trường mô phỏng. Phiếu paid; xem **Chi tiết** và **Sổ phiếu thu**, đối chiếu người nhận/thời điểm. Không cộng báo giá sơ bộ 100.000đ vào tổng final đang dùng là 420.000đ.

**Bước 10 — Giao xe (Cố vấn).** Vào **Tiếp nhận & Lịch hẹn**, tìm City, bấm **Giao xe** và xác nhận nếu có. Xe delivered; lượt #10 closed; phiếu paid và lịch sử vẫn được giữ.

**Bước 11 — Các phân hệ phụ.** Admin mở sổ chi `DEMO-EXP-001` 2.300.000đ submitted, `002` 1.750.000đ approved, `003` 850.000đ paid; xem ca 18–19/11 và đơn nghỉ pending ngày 23/11. Customer mở **Bảo dưỡng & Nhắc hạn**, chọn VF 8; mở nguồn đúng cổng 3000 ở tab đã chuẩn bị. Trong hội thoại VF 8 #1, khách gửi `DEMO: Garage cho tôi biết tiến độ kiểm tra xe nhé.`; cố vấn trả lời `DEMO: Garage đã cập nhật tiến độ trong hồ sơ xe của anh/chị.`.

**Bước 12 — Kiểm tra kết quả (Admin).** Mở báo cáo tháng 11/2026, làm mới. Nếu chỉ phát sinh lần thu City: doanh thu 1.370.000đ → 1.790.000đ, số phiếu tháng 1 → 2; kho gạt mưa còn 2. Đối chiếu bằng phiếu mới, không dùng một con số cố định nếu có người thao tác thêm trong lúc trình diễn.

### 5.2. Các mốc để biết thao tác đã đúng

| Mốc                | Dấu hiệu mong đợi                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Trước demo         | City awaiting_approval, quote #20 pending, chưa có phiếu; tồn 3; tháng 11 có 1 phiếu thu/1.370.000đ                |
| Sau khách duyệt    | City ready; báo giá approved; tồn vẫn 3                                                                            |
| Sau tạo phiếu      | Có phiếu mới draft; báo giá converted; tồn 2                                                                       |
| Sau thợ hoàn thành | Checklist 1/1; phiếu completed; chưa thu khi chưa QC                                                               |
| Sau QC             | Lượt qc_passed; kế toán được thu                                                                                   |
| Sau thu/giao       | Phiếu paid; xe delivered; lượt closed; 1 phiếu thu mới 420.000đ                                                    |
| Sau cả buổi        | Nếu chỉ làm đúng luồng City: 10 phiếu sửa, 7 phiếu thu, 37 ảnh và 30 biến động kho; tháng 11 có 2 phiếu/1.790.000đ |

Các số cuối là kết quả dự kiến, chưa được ghi vào database trong lượt kiểm tra sẵn sàng. Nếu có thêm thao tác khác, đối chiếu theo phiếu/biến động cụ thể thay vì cố khớp tổng đếm.

## 6. Hai điểm kiểm soát nên trình diễn

1. **Mã vật tư không khớp:** gửi `SAI-MA-DEMO` ở phần ảnh bao bì phải bị từ chối; sửa thành mã thật trong dữ liệu mẫu `DEMO-WIPER` mới lưu. Không tuyên bố hệ thống đã đọc mã từ ảnh.
2. **Chưa QC chưa thu:** sau khi thợ hoàn thành, kế toán thấy chưa được thu; sau QC hợp lệ thì mới thu được. Dùng UI bình thường để thể hiện đúng quy trình.

Trong buổi 15 phút không cần chủ động tái hiện deadlock, giả IP, lỗi JWT mặc định hoặc lỗi dữ liệu của cây legacy. Nếu được hỏi về review, trình bày trung thực các phát hiện còn mở; không nói chúng đã được sửa.

## 7. Phương án dự phòng và mốc chuyển

| Tình huống                                          | Xử lý ngay trong buổi demo                                                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| City đã được duyệt trước giờ diễn                   | Kiểm tra chưa có phiếu; nói rõ báo giá đã duyệt rồi bắt đầu tại tạo phiếu. Cho xem ảnh/video bước khách duyệt.                               |
| City đã tạo phiếu hoặc đã thu                       | Dùng `DEMOVF5` cho chuyển báo giá, `DEMOVIOS` cho bắt đầu sửa hoặc `DEMOVF8` cho phiếu working. Nói rõ đang chuyển sang hồ sơ mẫu khác.      |
| Không tạo được phiếu do giá/tồn/trạng thái thay đổi | Giữ thông báo để giải thích kiểm tra server; không sửa kho/DB tại chỗ. Sau tối đa 20–30 giây, chuyển phiếu dự phòng và video thao tác trước. |
| Chọn ảnh/camera gặp vấn đề                          | Dùng file ảnh đã chuẩn bị trên laptop. Nếu vẫn thất bại, mở bằng chứng có sẵn của VF 8 để trình bày quy tắc.                                 |
| Thu City chưa sẵn sàng và hết thời gian             | Dùng `DEMOACCENT` chỉ khi đã kiểm tra completed + QC trước buổi; nhấn mạnh đây là hồ sơ khác.                                                |
| Chat chưa cập nhật sau khoảng 10 giây               | Làm mới một lần, xem lịch sử tin có sẵn rồi chuyển mục tiếp.                                                                                 |
| Một phiên sai vai trò/nhận 401                      | Chuyển đúng profile, đăng nhập lại một lần; không khóa/mở quyền hoặc reset password ngay trên sân khấu.                                      |
| API/Docker ngừng hoạt động                          | Sau tối đa 30 giây chẩn đoán, chuyển video/ảnh từ lần chạy thử thật; công khai rằng phần đang xem là bản ghi trước.                          |
| Đồng hồ đến 12 phút mà chưa thu xong                | Bỏ các mục phụ 11:00–14:00, hoàn tất QC–thu–giao và kết luận trong thời gian còn lại.                                                        |

Các xe dự phòng cũng phải được kiểm tra và giữ đúng trạng thái trước buổi. Không dùng seed như nút reset và không sửa trực tiếp database để bỏ qua điều kiện nghiệp vụ.

## 8. Chuẩn bị 5 phút hỏi đáp

| Chủ đề có thể được hỏi        | Câu trả lời ngắn, đúng phạm vi hiện tại                                                                                                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kiến trúc và lưu dữ liệu      | “Frontend HTML/CSS/JavaScript, API FastAPI và PostgreSQL. Docker gồm database, backend và Nginx. Dữ liệu demo là giả lập nhưng được lưu trong PostgreSQL.”                                                           |
| Tồn kho và đồng thời          | “Chuyển báo giá sang phiếu và xuất kho trong một transaction, có khóa vật tư và kiểm tra lại tồn/giá. Retry nhập kho và upload ảnh còn cần bổ sung idempotency theo kết quả review.”                                 |
| Phân quyền và xác thực        | “Có JWT, Argon2 và kiểm tra vai trò/quyền ở API. Cấu hình secret/proxy và offload hash còn có hạng mục cần gia cố; chưa tuyên bố sẵn sàng production.”                                                               |
| Bảo dưỡng, ảnh và xe điện     | “Lịch dựa trên cấu hình và nguồn xác minh; lịch trong bộ DEMO là giả lập. Ảnh/mã hỗ trợ truy vết, chưa chứng minh phụ tùng chính hãng. Công việc cao áp có kiểm tra chứng chỉ được lưu trong hệ thống.”              |
| Kiểm thử, di động và giới hạn | “Có kiểm thử nghiệp vụ, frontend và smoke HTTP; phải ghi rõ kết quả của lần chạy nào. PWA cần kiểm tra HTTPS/thiết bị thật; chưa có app native, AI, thanh toán một phần, tính lương hoặc đồng bộ offline nghiệp vụ.” |

Hỏi đáp là thời gian trả lời câu hỏi thực tế, không phải năm phút đọc liên tục bảng trên. Chuẩn bị sẵn file kiến trúc/test/roadmap và một màn hình minh chứng cho từng câu hỏi.

## 9. Tiêu chí sẵn sàng và kết thúc

Trước buổi: ba service healthy; năm tài khoản đăng nhập đúng profile; City/xe dự phòng đúng trạng thái; giá/tồn khớp báo giá; ảnh sẵn có; chạy thử dưới 15 phút; video/ảnh dự phòng đã mở được.

Kết thúc buổi thành công khi người xem thấy được một chuỗi liên tục **duyệt báo giá → tạo phiếu/xuất kho → bằng chứng → QC → thu → giao**, biết vai trò chịu trách nhiệm ở từng bước và hiểu dữ liệu nào là mô phỏng. Nếu phải chuyển hồ sơ dự phòng hoặc dùng bản ghi trước, nêu rõ tại thời điểm chuyển.

Sau buổi: ghi lại project Docker, biển số, ID phiếu, các thao tác đã ghi và lỗi phát sinh. Giữ dữ liệu để đối chiếu; lên kế hoạch chuẩn bị bộ demo mới cho lần sau.

Tham khảo: [dữ liệu demo](demo-data.md), [nghiệp vụ](workflows.md), [Docker](deployment.md), [kiểm thử và trình diễn](report/testing-and-demo.md), [định hướng](roadmap.md).
