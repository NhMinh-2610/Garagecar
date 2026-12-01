# Đánh giá các cải tiến GarageCar — 18/11/2026

Phạm vi: đối chiếu 12 đề xuất với code hiện tại và thử các tình huống trọng yếu. Đây là báo cáo đánh giá, chưa triển khai các cải tiến vào ứng dụng. Các thay đổi script khởi động/tài liệu Docker của lượt trước được giữ nguyên.

Các phép thử ghi dữ liệu dùng một schema PostgreSQL `audit_review_*` riêng, áp dụng migrations 001–008, rồi gọi endpoint FastAPI thật qua HTTPX ASGI. Schema đã được xóa trong `finally`. Phép thử proxy chạy middleware Uvicorn 0.30.6 thật với header mô phỏng Nginx; chưa phải một phép thử xuyên toàn bộ chuỗi proxy qua mạng. Không thực hiện load test hoặc thử khai thác JWT trên tài khoản đang dùng.

## Kết luận theo từng đề xuất

| Mục | Mức đúng đắn và bằng chứng | Mức cần thiết, phạm vi xử lý |
| --- | --- | --- |
| Deadlock bảo dưỡng | **Đúng, đã tái hiện `40P01`.** Hai request ghi lịch sử cho hai xe khác nhau, mỗi request giữ khóa xe của mình rồi gọi quét toàn bộ. Barrier thử nghiệm chỉ ép hai request gặp nhau tại đúng điểm đang giữ khóa; không thay câu SQL. | **High.** Sửa lệnh quét trong endpoint ghi lịch sử thành chỉ xe vừa ghi. Worker đã có batch 50 và truy vấn quét đã sắp ID tăng dần; không cần viết lại phần đã đúng. API quét thủ công toàn hệ thống vẫn cần chia transaction/batch. |
| Giả IP qua proxy | **Đúng.** Nginx nối header do client gửi; Uvicorn tin `*`. Middleware hiện tại nhận IP giả `198.51.100.77` khi chuỗi XFF chứa IP giả đó ở đầu. | **High khi mở ra mạng không tin cậy.** Sửa ranh giới tin cậy theo topology thật, gồm cả tunnel nếu có. Giới hạn theo email ở login vẫn tồn tại; đây không phải bằng chứng vượt toàn bộ cơ chế chống brute force. |
| Retry nhập kho | **Đúng, đã tái hiện `5 → 7 → 9`** dù hai lần gửi cùng `Idempotency-Key`. Khóa dòng bảo đảm từng lần cộng nguyên tử, chưa nhận diện cùng một nghiệp vụ được gửi lại. | **High.** Lưu khóa, hash nội dung và kết quả cùng transaction với nhập kho. Hai lần nhập hợp lệ có nội dung giống nhau nhưng khóa khác nhau vẫn phải được phép. |
| JWT mặc định | **Đúng ở cấp cấu hình.** Settings vẫn chấp nhận giá trị mẫu. Container đang chạy dùng secret khác mẫu, dài 64 ký tự; không in giá trị secret. | **High để ngăn cấu hình sai; Critical nếu thực sự triển khai secret công khai.** Từ chối thiếu/rỗng/giá trị mẫu; giữ secret hợp lệ hiện tại, không tự đổi secret mỗi lần restart. |
| Endpoint công khai / Argon2 | **Đúng từ code.** Đăng ký và đặt lịch chưa có rate limit. Hash/verify/rehash mật khẩu được gọi đồng bộ trong endpoint async. Argon2 dùng `memory_cost=65536` KiB. | **High trước khi mở Internet; chưa xác định sức tải.** Giới hạn request công khai và công việc hash/verify. Offload sang thread pool có giới hạn đồng thời; không cần bổ sung một hệ thống queue phức tạp chỉ để làm việc này. |
| Phân công thợ bị khóa workshop | **Đúng, đã tái hiện tạo phiếu `201`, thợ lấy công việc `403`.** Picker `/service/resources` đã loại thợ này, nhưng `/mechanics` còn trả và validator phân công chưa xét `disabledPermissions`. | **Medium.** Dùng chung điều kiện đủ quyền cho API phân công và các picker. Giữ quy tắc hiện có của luồng legacy cho thợ chưa liên kết tài khoản, nếu luồng đó vẫn được hỗ trợ. |
| Mã đề nghị chi trùng | **Cần sửa nhận định.** Hai chuỗi giống hệt `AUDIT-001` bị unique chặn: `201`, rồi `409`. `AUDIT-001 `, `audit-001` và chuỗi ba dấu cách đều được chấp nhận `201`. | **Medium cho chuẩn hóa dữ liệu.** Đã có unique, thiếu chuẩn hóa trước validate/lưu. Chốt mã nội bộ hay mã chứng từ nhà cung cấp trước khi chọn phạm vi unique; không tự áp quy tắc hoa/thường hoặc phạm vi toàn cục mới cho mọi loại mã. |
| Thông tin phiếu đã thu thay đổi | **Đúng với chủ xe/xe.** Sau khi thanh toán, sửa hồ sơ xe làm phiếu trả từ `Original Customer / Toyota Vios` thành `other / Honda City`. Hạng mục và tổng tiền trong phép thử giữ nguyên; code đã lưu tên vật tư/giá/hạng mục trên phiếu. | **Medium, cần làm trước khi dùng chứng từ lịch sử thực tế.** Bổ sung snapshot phần người trả tiền và xe còn thiếu. Không cần viết lại cơ chế snapshot hạng mục đang có. Không thể khôi phục chính xác thông tin phát hành cũ chỉ từ hồ sơ hiện tại. |
| Phân trang server | **Đúng.** Phép thử có 501 lịch hẹn nhưng API chỉ trả 500, không `total/hasMore`. Lượt dịch vụ cắt 100, thu/chi cắt 1.000; một số danh sách khác lấy toàn bộ. | **Medium; tăng ưu tiên theo quy mô dữ liệu.** Thêm phân trang/lọc có thể đi hết dữ liệu, API đếm/tổng hợp riêng cho dashboard. Giữ tương thích response và tải dữ liệu của các màn hình hiện tại. |
| Retry ảnh | **Đúng, đã tái hiện hai ID khác nhau cùng SHA-256.** Cùng ảnh và cùng khóa gửi lại vẫn lưu hai lần. Hạn mức 12 là theo hạng mục/lần thực hiện. | **Medium.** UUID cho thao tác upload và unique theo phạm vi nghiệp vụ. Không đặt unique toàn cục trên SHA-256, vì tái sử dụng ảnh ở thao tác khác chưa chắc là retry. |
| Bcrypt / python-jose | **Đúng nhưng có điều kiện.** Image hiện tại thiếu cả passlib và bcrypt; nhánh xác thực bcrypt bắt mọi exception rồi trả False. python-jose đang ghim 3.3.0. | **Medium.** Cần test một bcrypt hash hợp lệ và bước nâng sang Argon2 trong môi trường cài sạch. Bổ sung bộ dependency tương thích và nâng JOSE sau kiểm tra advisory. Dùng bản thư viện có CVE không tự chứng minh luồng HS256 hiện tại khai thác được các CVE về JWE/khóa bất đối xứng. |
| Chart.js / báo cáo kiểm thử | **Đúng.** URL Chart.js không có phiên bản/SRI. Báo cáo 10/10 đã tự ghi là lịch sử; báo cáo 28–29/10 ghi 37 backend tests, trong cây code hiện tại đếm tĩnh được 40 hàm test. | **Low.** Ghim đúng bản đang sử dụng để tránh thay đổi biểu đồ ngoài ý muốn; có thể đóng gói local. Công bố kết quả test kèm commit/ngày/môi trường từ CI, giữ nguyên các báo cáo lịch sử. Đếm hàm test không phải kết quả chạy test. |

## Vị trí code và điều chỉnh tối thiểu

1. **Bảo dưỡng:** [routers/maintenance.py](../be/routers/maintenance.py) dòng 208 giữ khóa xe, dòng 245 gọi `scan_reminders(db)` không lọc. [maintenance_service.py](../be/services/maintenance_service.py) dòng 170–179 đã sắp thứ tự ID. [reminder_worker.py](../be/services/reminder_worker.py) dòng 26 đã chia batch 50. Phép thử thêm gọi quét theo một xe sau khi giữ khóa riêng hoàn tất cả hai transaction; điều này xác nhận cách sửa đúng với tình huống đã tái hiện, không chứng minh toàn hệ thống hết mọi loại deadlock.

2. **Proxy:** [nginx.conf](../be/nginx.conf) dòng 27 và [docker-compose.yml](../docker-compose.yml) dòng 30 tạo chuỗi tin cậy quá rộng; [auth.py](../be/routers/auth.py) dòng 124 dùng `request.client.host`. Nếu có Cloudflare/tunnel phía trước Nginx, ghi đè XFF đơn thuần bằng IP của tunnel sẽ gom người dùng vào một IP. Phải xác định proxy hợp lệ ở từng hop và kiểm tra cả IP thật lẫn scheme HTTPS/redirect.

3. **Kho:** [inventory.py](../be/routers/inventory.py) dòng 118–139. Khóa idempotency nên được giới hạn theo người gọi/phạm vi thao tác, kèm hash body chuẩn hóa. Cùng khóa/khác nội dung trả lỗi xung đột; cùng khóa/cùng nội dung trả kết quả đã lưu. Kiểm tra quyền trước khi trả lại kết quả cũ. Client phải giữ UUID qua lần thử lại, không sinh lại UUID chỉ vì mất response.

4. **JWT:** [settings.py](../be/config/settings.py) dòng 14 và [security.py](../be/core/security.py) dòng 91–99. Việc middleware đọc quyền hiện tại từ DB vẫn tốt, nhưng không thay thế được tính bí mật của khóa ký. Dùng secret riêng cho tests khi bổ sung fail-fast.

5. **Tài nguyên xác thực:** [auth.py](../be/routers/auth.py) dòng 30, 45, 138, 149; [accounts.py](../be/routers/accounts.py) cũng hash/verify trực tiếp. [bookings.py](../be/routers/bookings.py) dòng 41 nhận request công khai. Giới hạn đồng thời cần được lấy trước khi bắt đầu công việc Argon2; chỉ chuyển mọi việc vào thread pool mặc định có thể làm tăng số hash chạy cùng lúc và RAM.

6. **Thợ:** [repair_service.py](../be/services/repair_service.py) dòng 22–36 chỉ xét hồ sơ, trạng thái tài khoản và vai trò; [service.py](../be/routers/service.py) dòng 514–525 đã lọc quyền cho một picker. Cần đồng nhất cả tạo phiếu, đổi thợ, phân công chẩn đoán và chuyển báo giá.

7. **Chứng từ chi:** [professional.py (schema)](../be/schemas/professional.py) dòng 34 dùng `str` với min/max length, không strip; [professional.py (model)](../be/models/professional.py) dòng 66 đã có `unique=True`. Khi thêm unique trên mã chuẩn hóa, phải báo cáo và xử lý các mã xung đột cũ trước migration, giữ dấu vết chứng từ gốc.

8. **Snapshot:** [repair.py](../be/schemas/repair.py) dòng 39–47 đọc thông tin xe hiện tại; [finance.js](../fe/admin/js/finance.js) dòng 35–40 lấy thông tin đó để xem/in. [repair_service.py](../be/services/repair_service.py) đã giữ giá/tên vật tư trên hạng mục, chặn thay hạng mục phiếu đã thu. Snapshot thiếu nên được ghi cùng transaction phát hành/thu tiền. Dữ liệu legacy cần có cách nhận biết fallback, không gán thông tin hiện tại thành lịch sử đã xác minh. Quyền sở hữu hiện tại và dữ liệu lịch sử là hai quy tắc cần giữ tách biệt.

9. **Danh sách:** [service.py](../be/routers/service.py) dòng 140, [bookings.py](../be/routers/bookings.py) dòng 56, [finance_operations.py](../be/routers/finance_operations.py) dòng 33/48. Chat đã có cơ chế con trỏ riêng, không cần thay hàng loạt các endpoint đã làm đúng. [workspace.js](../fe/shared/workspace.js) dòng 850 trở đi còn tải danh sách để tính chỉ số; revenue đã có API tổng hợp riêng. Đổi `data` từ mảng thành object sẽ làm hỏng nhiều caller `.map/.filter`; nên thêm metadata cạnh `data` và chuyển từng caller có kiểm thử.

10. **Ảnh:** [evidence.py](../be/routers/evidence.py) dòng 95, 127–141 và [evidence.js](../fe/shared/evidence.js) dòng 95–121. `saved` ở frontend chỉ được đánh dấu sau khi có response, nên không xử lý được trường hợp server đã commit nhưng response bị mất. Khóa thao tác phải bao gồm ngữ cảnh phù hợp như hạng mục/lần thực hiện/loại ảnh, và giữ qua lần thử lại.

11. **Thư viện:** [security.py](../be/core/security.py) dòng 49–56 và [requirements.txt](../be/requirements.txt). Upstream ghi bản 3.4.0 sửa CVE-2024-33663/33664; PyPI đang có 3.5.0. Cần kiểm tra advisory hiện hành và đường gọi thực tế, không chỉ chọn số phiên bản lớn hơn. Ứng dụng hiện giới hạn `algorithms=["HS256"]`, dùng secret đối xứng và không gọi giải mã JWE, nên chưa có bằng chứng hai đường khai thác nêu trong changelog đi tới được từ ứng dụng này.

12. **Frontend/tài liệu:** [admin/index.html](../fe/admin/index.html) dòng 1161; [verification.md](../docs/verification.md); [testing-and-demo.md](../docs/report/testing-and-demo.md). Ghim phiên bản đang chạy và so sánh biểu đồ; không kết hợp việc ghim với nâng major hoặc đổi lựa chọn hiển thị.

## Thứ tự triển khai đề nghị khi được giao thực hiện

- **Đợt 1:** sửa quét một xe; sửa proxy trust; bổ sung idempotency nhập kho; chặn secret mẫu. Khi công khai hệ thống, bổ sung giới hạn request và offload Argon2 có giới hạn trước khi cho sử dụng rộng.
- **Đợt 2:** đồng nhất phân công thợ; chuẩn hóa mã chứng từ theo quy tắc đã chốt; idempotency ảnh; sửa dependency bcrypt và nâng JOSE có kiểm thử tương thích.
- **Đợt 3:** snapshot thông tin xe/người trả tiền và migration tương thích dữ liệu cũ; phân trang server kèm chuyển caller/dashboard. Đây là hai nhóm có nguy cơ đổi hành vi đọc dữ liệu cao nhất, cần tách đợt và kiểm tra riêng.
- **Đợt 4:** ghim Chart.js và cập nhật cách công bố kết quả kiểm thử.

Đợt 2 và 3 có thể đổi thứ tự nếu đã dùng chứng từ lịch sử thực tế hoặc dữ liệu đã vượt giới hạn API.

## Điều kiện để giữ giao diện và tính năng ổn định

- Giữ bố cục, HTML/CSS, tên nút, màn hình và luồng nghiệp vụ. UUID ẩn trong JavaScript và metadata API không cần thêm thao tác cho người dùng.
- Giữ URL, quyền theo 5 vai trò, các trường response đang dùng, giá/tổng tiền, xuất/hoàn kho, QC trước thu và quy tắc chỉ thu một lần. Các trường/lược đồ mới phải tương thích ngược trong giai đoạn chuyển đổi.
- Migration bổ sung phải đúng nhánh/revision database thực tế, có backup và kiểm tra dữ liệu xung đột. Không sửa lịch sử migration hay `alembic_version` để vượt lỗi phiên bản, không ghi đè chứng từ cũ.
- Mỗi thay đổi có ca hồi quy cho lỗi đã chứng minh và luồng thành công hiện tại: hai xe ghi đồng thời; hai lần nhập hợp lệ khác khóa; retry kho/ảnh cùng khóa; đổi thợ hợp lệ; chứng từ cũ; danh sách vượt giới hạn; đăng nhập và đổi mật khẩu Argon2/bcrypt; 5 vai trò; Nginx/HTTPS.
- Sau thay đổi frontend loader hoặc Chart.js, kiểm tra cùng bộ dữ liệu trước/sau trên các portal, phân trang/lọc, tổng hợp và in chứng từ. Không dùng số test đạt để thay cho kiểm tra trực quan hoặc đo tải.

## Bằng chứng thực nghiệm của lượt đánh giá

| Probe | Kết quả |
| --- | --- |
| Nhập kho hai lần cùng khóa | `5, 7, 9` |
| Mã `AUDIT-001` lần 1/lần 2 | `201, 409` |
| Mã có dấu cách cuối / chữ thường / chỉ dấu cách | `201, 201, 201` |
| Tạo phiếu cho thợ khóa workshop / thợ đọc công việc | `201 / 403` |
| Picker dịch vụ / picker thợ chung còn chứa thợ khóa | `false / true` |
| Upload cùng ảnh hai lần cùng khóa | Hai ID khác nhau, SHA-256 giống nhau |
| Phiếu paid sau đổi hồ sơ xe | Chủ/hãng/dòng thay đổi; hạng mục/tổng tiền giữ nguyên |
| Hai request ghi bảo dưỡng, quét toàn bộ | Một `40P01`, một `201` |
| Hai transaction giữ xe riêng, quét đúng xe | Cả hai hoàn tất |
| Danh sách lịch hẹn | Có 501, nhận 500; response không có metadata phân trang |
| Middleware proxy tin `*` | IP client thành IP giả trong đầu XFF |
| Settings nhận secret mẫu | Vẫn chấp nhận |
| Secret container đang chạy | Khác mẫu, 64 ký tự; không công bố giá trị |
| Image đang chạy | `python-jose 3.3.0`, không passlib/bcrypt |
| Dọn schema thử | Đã xóa |

Không chạy lại toàn bộ pytest/jsdom và không đo tải trong lượt đánh giá này. Con số 40 là số hàm test đếm từ AST, không phải 40 tests đã đạt. Phép thử chẩn đoán nằm ở `tmp/review-improvements.py`, không được đưa vào mã chạy ứng dụng.

## Nguồn upstream đã đối chiếu

- [Mã Uvicorn 0.30.6 về ProxyHeadersMiddleware](https://github.com/Kludex/uvicorn/blob/0.30.6/uvicorn/middleware/proxy_headers.py).
- [Changelog python-jose](https://github.com/mpdavis/python-jose/blob/master/CHANGELOG.md).
- [PyPI python-jose](https://pypi.org/project/python-jose/).
- [Argon2-cffi: mức dùng RAM và lưu ý trong Docker](https://argon2-cffi.readthedocs.io/en/stable/howto.html).
