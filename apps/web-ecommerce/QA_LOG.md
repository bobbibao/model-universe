
## Vòng 3r (18/12): giỏ hàng phía khách, dò quyền truy cập dữ liệu người khác

- Dò quyền (khách qa.customer xem/sửa dữ liệu của người khác): đơn hàng, thanh toán, theo dõi, trả hàng, bằng chứng, ký gửi, phiên thanh toán, thông báo đã đọc, yêu cầu hoàn tiền, quyết định trả hàng. Tất cả đều chặn (404 hoặc 403), không có lỗ hổng.
- API báo giá giỏ: số lượng 0, âm, lẻ, quá lớn, trùng dòng, sản phẩm không còn, phí ship âm hay chữ: đều xử lý đúng (bỏ dòng sai, gộp dòng trùng, chặn tối đa 999, bỏ qua phí ship do khách gửi).
- Sửa: khi giỏ có mô hình không đủ hàng hoặc không còn bán, dòng "Tổng (11 món)" ghi cả những món không được tính tiền, trong khi số tiền chỉ tính món hợp lệ. Nay số món ở phần tóm tắt và thanh tổng trên điện thoại chỉ đếm món được tính tiền, và tổng tiền của dòng bị loại được gạch ngang.
- Sửa: nút tăng, giảm, xóa và ô số lượng trong giỏ nay đọc kèm tên mô hình ("Xóa CD-02 … khỏi giỏ"), để người dùng trình đọc màn hình biết đang thao tác món nào. Cập nhật e2e store-workspaces theo tên mới.
- Kiểm: type-check, 1175 unit test, build; xem lại /vi/cart 390 và /en/cart 1280 với giỏ có món vượt tồn kho và món đã bị xóa, không tràn ngang.
