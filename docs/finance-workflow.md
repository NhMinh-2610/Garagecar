# Thu chi thống nhất giữa quản trị và kế toán

Admin và kế toán dùng chung màn hình, API và cách tính số liệu. Phân quyền vẫn được kiểm tra tại máy chủ.

| Công việc                             | Kế toán                                  | Admin                               |
| ------------------------------------- | ---------------------------------------- | ----------------------------------- |
| Xem tổng thu chi, chứng từ, thông báo | Có                                       | Có nếu có quyền tài chính           |
| Thu đủ tiền phiếu sửa đã hoàn thành   | Có, sau nghiệm thu nếu phiếu qua báo giá | Có, cùng điều kiện                  |
| Lập đề nghị chi                       | Có                                       | Có; không tự duyệt đề nghị của mình |
| Duyệt / từ chối chi                   | Không                                    | Có, đề nghị của người khác          |
| Ghi nhận đã chi                       | Sau khi đề nghị được duyệt               | Cùng điều kiện                      |
| Hủy đề nghị chưa duyệt                | Đề nghị của mình                         | Bất kỳ đề nghị chưa duyệt           |
| Sửa khoản đã thu / đã chi             | Không                                    | Không                               |

Luồng chi: **Chờ duyệt → Đã duyệt, chờ chi → Đã chi**. Từ trạng thái chờ duyệt, admin có thể từ chối với lý do, hoặc người có quyền có thể hủy. Chứng từ đã từ chối/hủy không được chi; cần lập chứng từ mới với mã riêng khi điều chỉnh hồ sơ.

Duyệt chi chưa làm thay đổi dòng tiền. Chỉ ghi chi sau khi tiền thực tế đã được trả. Tính năng ghi sổ không tự chuyển tiền ngân hàng.

## Thao tác

1. Kế toán vào **Tài chính → Đề nghị chi & Sổ thu → Lập đề nghị chi**, nhập người nhận, mã hóa đơn/chứng từ, số tiền và căn cứ.
2. Admin mở nút **Thu chi** trên thanh trên cùng, chọn **Chi chờ duyệt**. Đối chiếu chứng từ và chọn Duyệt hoặc Từ chối. Từ chối phải có lý do.
3. Kế toán mở **Đã duyệt chờ chi**, đối chiếu tiền thực tế đã trả, ghi phương thức và mã giao dịch khi chuyển khoản/thẻ.
4. Tra cứu theo trạng thái, mã chứng từ, người nhận hoặc người lập; danh sách đề nghị chi và sổ phiếu thu phân trang trên máy chủ, 10 bản ghi/trang.
5. Để thu khách, vào **Thu tiền**, chọn phiếu đã hoàn thành. Phiếu đi qua báo giá phải có nghiệm thu. Chọn phương thức, mã giao dịch và chỉ xác nhận sau khi đã nhận đủ tiền. Phiếu thu có thể xem/in lại.

Thông báo cho biết phiếu sẵn sàng thu, phiếu chờ nghiệm thu, chi chờ duyệt và chi đã duyệt chờ chi. Số việc cần xử lý của admin bao gồm đề nghị người khác đang chờ mình duyệt; kế toán không được tính nhiệm vụ duyệt. Đây là hàng đợi công việc hiện tại, không phải số tin nhắn chưa đọc.

Hai trình duyệt cập nhật dữ liệu qua cùng API, tự làm mới khi không thao tác. Số liệu/thông báo thu chi được tải riêng khoảng mỗi 20 giây khi trang hiển thị, giữ nguyên biểu mẫu đang nhập. Nút **Làm mới tài chính** tải lại ngay. Khi mất kết nối, màn hình thông báo chưa đồng bộ và giữ dữ liệu đã tải.

## Quy tắc số liệu và lịch sử

- Tổng chờ thu: các phiếu sửa đã hoàn thành nhưng chưa thu, bao gồm phiếu còn chờ nghiệm thu.
- Sẵn sàng thu: phiếu đã hoàn thành và đủ điều kiện nghiệm thu; phiếu cũ ngoài luồng báo giá giữ điều kiện hiện có.
- Đã thu tháng: tổng phiếu đã thanh toán theo ngày thực thu, cùng cách tính với báo cáo doanh thu.
- Đã chi tháng: chỉ khoản `paid`, theo ngày thực chi.
- Thu trừ chi: chênh lệch hai khoản trên; không phải lợi nhuận kế toán hoặc số dư quỹ đầu kỳ.
- Ranh giới tháng theo múi giờ Việt Nam. Đề nghị đang chờ hoặc đã duyệt chưa được tính là chi.
- Lưu người lập, người duyệt, người quyết định, thời điểm, ghi chú/lý do, người chi, phương thức và mã giao dịch.
- Mã chứng từ mới được bỏ khoảng trắng thừa và viết hoa; mã trùng bị từ chối.
- Phiếu thu cũ thiếu người nhận/phương thức được giữ nguyên lịch sử; không tự tạo dữ liệu chứng từ thay thế.

API chung: `GET /api/finance/overview`, `GET /api/finance/ledger`. Các endpoint danh sách cũ vẫn được giữ để tương thích. Migration `009_finance_decisions` chỉ thêm cột lịch sử quyết định và chỉ mục, không đổi số tiền hoặc trạng thái chứng từ cũ.

## Cài ứng dụng và logo

Nút **Cài AutoPro** luôn có ở cuối menu mỗi vai trò. Khi trình duyệt cho phép cài, nút mở hộp thoại cài đặt; nếu chưa hỗ trợ, nút mở hướng dẫn. Một ứng dụng dùng chung cho các vai trò. Logo trong trang làm việc mở Tổng quan và giữ bản nháp ở các mục khác; logo trên trang giới thiệu đưa tài khoản đã đăng nhập về Tổng quan của vai trò đó.
