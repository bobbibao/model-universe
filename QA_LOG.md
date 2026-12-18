# QA log (nhánh claude/continuous-qa)

Nhật ký các vòng test và sửa lỗi tự động. Mỗi vòng ghi: đã test gì, lỗi tìm được, đã sửa gì, còn gì chưa làm.

## Cách chạy ở máy cloud
- Postgres cục bộ, database `web_ecommerce_demo` (seed chỉ chạy trên database tên đuôi `_test` hoặc `_demo`).
- `yarn lint`, `yarn type-check`, `yarn test`, `yarn build`, rồi `NODE_ENV=production PORT=6050 node dist/.next/server.js`.
- Browser test: `E2E_CHROMIUM_PATH=<chromium> E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... E2E_ALLOW_WRITES=1 yarn e2e`.
  Chromium lấy từ gói npm `@sparticuz/chromium` vì CDN của Playwright bị chặn.
- Agent: `cd apps/agent-service && uv sync --frozen --all-extras && uv run poe check`.

## Vòng 1 — 2026-12-17 (từ main 8fc5f64)
Kết quả kiểm tra:
- web: lint qua (chỉ cảnh báo), type-check qua, 90 bộ / 1.152 unit test qua, build qua.
- agent-service: 658 test qua, độ phủ 95,7%.
- Browser test: chạy 8 file đầu (account-hub → catalog-controls), 41/315 bài.

Đã sửa:
1. Trang Chi phí & đối soát (`/admin/finance`) bị tràn ngang trên điện thoại (trang rộng 537px ở màn 390px).
   Nguyên nhân: nhãn ẩn "Thao tác" của bảng (sr-only, position absolute) thoát khỏi khung cuộn của bảng.
   Sửa: `.finance-table-wrap { position: relative }`. Đã kiểm lại: trang rộng đúng 390px.
2. Câu hỏi đang gõ dở trong Copilot bị mất khi chuyển trang admin (ví dụ từ Đơn hàng sang Nhà cung cấp),
   vì nút Copilot trên header và nút nổi là hai component khác nhau. Sửa: giữ bản nháp trong sessionStorage
   của tab, xóa khi gửi. Có unit test `tests/unit/copilot-draft.test.ts`; browser test
   "command search, modal focus, persistent Copilot draft" đã qua.

Browser test còn đỏ, có vẻ do test cũ không theo kịp giao diện mới (chưa sửa, cần xem kỹ ở vòng sau):
- auth-recovery-ui: tìm tiêu đề "Chào mừng trở lại" trên trang đăng nhập, trang không còn tiêu đề này.
- catalog-controls: chờ H1 "Bộ sưu tập", trang cửa hàng giờ là "Cửa hàng mô hình lắp ráp".
- admin-workspace (mobile): chờ `.admin-table-toolbar h2` ở trang Sản phẩm, bảng này giờ gộp thanh công cụ nên không có h2.
- admin-navigation: chờ nút "Biểu đồ" trong menu nhân viên.
- branded-scrollbar: màu thanh cuộn sidebar tối khác giá trị test chờ.
- agent-demo: cần Agent Server chạy thật (ở đây không chạy).
- catalog-controls (admin picker, late filter), admin-workspace (catalog search...): hết thời gian chờ, chưa rõ nguyên nhân.

Việc tiếp theo: chạy tiếp browser test từ `catalog-multi-filters.spec.ts`; xem từng test đỏ ở trên là lỗi web hay test cũ.

## Vòng 1b — 2026-12-17
Quét tự động 37 trang cửa hàng và 49 trang admin, mỗi trang ở màn 390px và 1440px (lỗi JavaScript, request lỗi,
tràn ngang, chữ chưa dịch). Trang cửa hàng không có lỗi.

Đã sửa (trang admin tràn ngang trên điện thoại):
3. Duyệt giá (`/admin/pricing/approvals`, trang rộng 1006px) và Đối soát khuyến mãi (`/admin/pricing/reconciliation`,
   652px): lưới `.pa-page` không có cột co lại được, nên bảng kéo giãn cả trang. Sửa: `grid-template-columns: minmax(0, 1fr)`.
4. Phân tích tồn kho (`/admin/products/report`, 392px): bảng "Theo hãng" rộng hơn ô lưới. Sửa: mỗi bảng có khung cuộn riêng,
   cột lưới tối thiểu `min(300px, 100%)`.
Đã kiểm lại cả 5 trang admin có bảng (giá, đối soát, tồn kho, chính sách, tài chính): không còn tràn.

Ghi nhận, chưa sửa:
- Khi Agent Server chưa cấu hình, `/api/admin/agent/server/threads/search` và `/store/items/search` trả 500 trên mọi
  trang admin (chuông/hộp thư agent). Ở máy cloud không có Agent Server nên chưa rõ đây là lỗi hay chỉ do môi trường.
- Browser test (e2e) phần lớn đã cũ so với giao diện hiện tại (catalog-multi-filters, collector-studio, commerce-experience
  đỏ vì selector/chữ cũ). Chạy tới bài 36/274 thì dừng.

## Vòng 1c — 2026-12-17
Luồng khách: đăng nhập bằng tài khoản khách thử (tạo trong database demo), xem cửa hàng, mở sản phẩm, thêm vào giỏ,
vào giỏ, chọn "Xem tại shop", bấm "Kiểm tra đơn hàng"; xem hồ sơ, lịch sử đơn, yêu thích, địa chỉ, thông báo (390px).

Đã sửa:
5. Chọn "Xem tại shop" khi cửa hàng chưa nhập địa chỉ xem hàng: bấm "Kiểm tra đơn hàng" không có phản hồi gì (form thiếu
   địa chỉ nhưng không có ô nào báo lỗi, trang chỉ cuộn). Giờ hiện thông báo "Cửa hàng chưa cập nhật địa chỉ xem hàng..."
   và dừng lại. Đã kiểm lại trên trình duyệt.

Không test được ở máy cloud (do môi trường, không phải lỗi web):
- Đăng ký tài khoản: cần SMTP để gửi mã (máy cloud không có), API trả 503 kèm thông báo cho khách.
- Giao tận nơi: danh mục tỉnh/thành và phí ship lấy từ SuperAI (bị chặn), nên chưa đặt được đơn tới bước cuối.

Việc tiếp theo: nhập địa chỉ showroom trong admin (database demo) để đi hết luồng "Xem tại shop" tới trang cảm ơn;
test tìm kiếm và bộ lọc cửa hàng; test các form dịch vụ (thu mua, cầm cố, giữ hàng, trade).

## Cần Bobby quyết
- (chưa có)

## Round 2a — 2026-12-17 (dịch vụ thu mua, khách + admin)

Tested: khách gửi yêu cầu thu mua (mẫu ngoài danh mục, 3 ảnh, có/không ghi chú) ở 390 và 1440; admin mở yêu cầu, thử báo giá sơ bộ.

Fixed:
- Khách không khai lỗi gì nhưng yêu cầu vẫn lưu một "lỗi" có nội dung là chữ gợi ý "Mô tả lỗi, phần thiếu hoặc sửa chữa", nên shop đòi khách gửi "ảnh cận cảnh các lỗi đã khai báo". Giờ chỉ ghi lỗi khi khách tự viết "Mô tả thêm", và ghi đúng lời khách.
- Khách gửi chỉ có ảnh thì yêu cầu lập tức chuyển "Cần bổ sung ảnh/video" mà không báo trước. Giờ form báo ngay dưới phần ảnh rằng shop sẽ cần thêm video.
- Admin bấm "Thẩm định sơ bộ" khi tổ hợp tình trạng chưa duyệt thì bị từ chối. Giờ nút tắt sẵn và có dòng nói cần duyệt tổ hợp và giá S trước.

Notes:
- Dữ liệu demo không có model family nào, nên ô "Chọn mô hình" ở trang dịch vụ luôn trống; chỉ thử được đường "Mẫu không có trong danh mục".

## Round 2b — 2026-12-17 (thu mua trọn vòng, cầm cố)

How: seeded a separate local database with model families (`yarn seed:condition-demo --database=mu_condition_demo`) and ran a second server on port 6051 (`DB_NAME=mu_condition_demo PORT=6051`). Approved the buyback policy there through /admin/commerce/policies (local data only).

Tested end to end: khách gửi (mẫu trong danh mục) → admin báo giá sơ bộ → khách ghi vận đơn → admin nhận hàng → admin báo giá cuối có ảnh kiểm hàng → khách chấp nhận → admin ghi chi trả → khách thấy "Giao dịch đã hoàn tất". Cầm cố: khách gửi, admin mở hồ sơ, thử đề xuất điều khoản.

Fixed:
- Admin thấy trạng thái viết cho khách ("Chờ mô hình của bạn", "Chờ bạn quyết định giá cuối", cầm cố "Chờ bạn quyết định điều khoản"). Admin giờ thấy "Chờ khách ...".
- Trang admin thu mua không cho biết khách là ai, dù bước tiếp theo bảo "Chuyển tiền cho khách". Giờ hiện tên, số điện thoại, email và link hồ sơ khách.
- Form khách từ chối giá cuối dùng nhãn của admin ("Chi tiết tình trạng, thỏa thuận và quyết định") và nút xanh giống nút chấp nhận. Giờ có nhãn riêng và nút phụ.
- Cầm cố admin: nút "Đề xuất hoặc điều chỉnh thẩm định" bị từ chối khi tổ hợp chưa duyệt; giờ tắt sẵn và ghi lý do.
- Cầm cố khách chưa có hồ sơ: dòng "Hiển thị 1 - 0 / 0 hồ sơ" không còn hiện.

Cần Bobby quyết (ghi thêm):
- Shop chuyển tiền thu mua cho khách nhưng web không có chỗ để khách nhập tài khoản nhận tiền; nhân viên phải hỏi riêng. Có muốn thêm ô "tài khoản nhận tiền" không?
- Trang khách thu mua hiện "Tiền lời của shop (B) 17% × S". Code ghi rõ là cố ý, nhưng nên xác nhận có muốn khách thấy lời của shop không.
- Khi chính sách thu mua chưa được duyệt, admin vẫn báo giá được, nhưng khách bị chặn ở bước gửi hàng. Có thể chặn hoặc cảnh báo sớm từ phía admin.

## Round 2c — 2026-12-17 (giữ hàng / đặt cọc, hai phía)

Tested end to end on the local demo (port 6050): admin xác minh quyền sở hữu mẫu → khách mở trang sản phẩm, bấm "Đặt cọc giữ hàng", đồng ý điều khoản, tạo yêu cầu → admin ghi nhận tiền cọc 20% → hàng chuyển "Đang giữ" 10 ngày → khách gửi yêu cầu nhận hàng → admin xác nhận xuất hàng → đơn mua tạo đúng 300.000 ₫, đã cọc 60.000 ₫, COD 240.000 ₫, có mã thành viên. Approved the hold policy through /admin/commerce/policies (local data only).

Fixed:
- Cọc giữ hàng tính trên giá gốc trong khi trang sản phẩm và giỏ hàng hiện giá thành viên (−10%). Ví dụ mẫu 333.333 ₫: giỏ hàng tính 300.000 ₫ nhưng hộp giữ hàng tính 333.333 ₫. Giờ hộp giữ hàng tự dùng mã giảm tốt nhất khách đang có (thường là mã thành viên), hiện "Đang dùng mã … · Đổi mã".
- Nhân viên thiếu quyền Finance/Compliance chỉ thấy "Bạn không có quyền thực hiện thao tác này". Giờ thông báo nói rõ cần quyền nào và chủ shop cấp ở Tài chính → Duyệt hoàn tiền → Phân quyền.
- Trang admin giữ hàng không cho biết khách là ai. Giờ danh sách ghi tên khách, chi tiết có tên, điện thoại, email và link hồ sơ.
- Các trang admin dịch vụ (giữ hàng, cầm cố, thành viên) dùng câu mô tả viết cho khách ("mẫu bạn chọn"). Giờ có câu mô tả cho nhân viên.
- Ô "Số tiền chuyển (VND)" của khách bị bóp còn vài chữ số trên điện thoại. Giờ nút xuống dòng, ô đủ rộng.
- Form nhận hàng của khách tự điền sẵn tên và số điện thoại tài khoản.
- Ảnh trong mỗi dòng danh sách giữ hàng làm trình đọc màn hình đọc tên mẫu hai lần; ảnh giờ là trang trí.

Notes:
- Mẫu chỉ nhận giữ hàng sau khi nhân viên có quyền Compliance xác minh quyền sở hữu; dữ liệu demo chưa mẫu nào được xác minh, nên nút "Đặt cọc giữ hàng" không hiện cho đến bước đó.
- "Nhận trực tiếp" vẫn bắt nhập địa chỉ và tỉnh/thành; server cố ý lưu liên hệ của người nhận.

## Round 2d — 2026-12-17 (đổi hàng / trade, hai phía; form mật khẩu)

Tested end to end on the condition demo (port 6051): khách gửi yêu cầu Trade TM5 (món của khách thu 560.000 ₫, món shop 1.200.000 ₫, khách trả thêm 640.000 ₫) → khách chấp nhận báo giá cuối → admin ghi nhận đã nhận 640.000 ₫ và bàn giao → cả hai phía thấy hoàn tất.

Fixed:
- Sau khi khách chấp nhận đổi hàng mà khách phải trả thêm, "Bước tiếp theo" phía khách ghi "Shop đang chuyển tiền cho bạn", phía shop ghi "chi trả cho khách". Giờ câu nói đúng chiều tiền và số tiền (khách trả thêm, shop trả khách, hoặc ngang giá).
- Form tất toán đổi hàng của admin dùng nhãn thu mua ("Mã giao dịch chi trả thực tế", "đã chi trả cho khách", "Xác nhận chi trả đã thực hiện") cả khi tiền đi từ khách về shop. Giờ nhãn ô số tiền, mã giao dịch, ô xác minh và nút theo đúng chiều tiền.
- Giao dịch đổi hàng xong hiện "Đã trả tiền, chuyển quyền sở hữu", và phía khách hiện "Đã nhận khoản chênh lệch" như thể khách được nhận tiền. Giờ là "Đã tất toán, hoàn tất đổi hàng" và "Shop đã nhận chênh lệch bạn trả".
- Bấm các nút xử lý thu mua / trade không có phản hồi nào ngoài việc trang đổi. Giờ có thông báo "Đã cập nhật. Trạng thái: …".
- Khi script của trang chưa tải (mạng chậm, đang cập nhật bản mới), bấm Đăng nhập gửi form kiểu GET và đưa email, mật khẩu lên thanh địa chỉ. Bốn form có mật khẩu (đăng nhập, đăng ký, đặt lại mật khẩu, đổi mật khẩu) giờ dùng POST; đã kiểm bằng cách chặn script: địa chỉ không còn chứa mật khẩu.

Cần Bobby quyết (ghi thêm):
- Khách chưa có cách trả phần chênh lệch đổi hàng trong web (chỉ theo hướng dẫn của nhân viên). Có nên thêm hướng dẫn chuyển khoản / mã QR như phần giữ hàng không?
- Đổi hàng ngang giá (chênh lệch 0) vẫn bắt nhập mã giao dịch tối thiểu 8 ký tự.
- Trang của khách vẫn hiện "Tiền lời của shop (B) 20% × S" trong phần định giá.

## Round 2e — 2026-12-17 (thành viên / tích điểm, hai phía)

Tested on the local demo (port 6050): khách gửi "Bổ sung giao dịch cũ" kèm ảnh chứng từ → admin mở hàng chờ, xem chứng từ, duyệt 1.250.000 ₫ → khách được +31 điểm (1 điểm / 40.000 ₫), hạng còn 119 điểm. Từ chối một giao dịch khác hiện đúng lý do ở phía khách. Dùng lại mã giao dịch đã tích điểm bị chặn đúng ("Giao dịch đã xác minh này đã được tích điểm.").

Fixed:
- Hàng chờ thành viên của admin (giao dịch cũ, giao quà, điểm chờ cộng) chỉ ghi "ID tài khoản thành viên 29". Giờ ghi tên khách; trang duyệt có tên, điện thoại, email và link hồ sơ. Phần lấy tên/liên hệ khách dùng chung với giữ hàng (CustomerSummary).
- Ô "Giá trị hợp lệ đã xác minh" để trống, nhân viên phải gõ lại số khách đã khai. Giờ điền sẵn số khách khai, vẫn sửa được.
- Trang duyệt có tiêu đề "Xem bằng chứng #1", ô chọn quyết định ghi "Đã duyệt", nhãn "Mã giao dịch kinh tế đã xác minh". Giờ là "Duyệt giao dịch cũ #1", "Duyệt và cộng điểm / Từ chối", "Mã giao dịch đã đối chiếu".
- Duyệt hoặc giao quà xong không có phản hồi nào. Giờ hiện "Đã lưu.".
- Phía khách: nút "Gửi xác minh" bị tắt mà không nói vì sao; gửi xong không báo gì; ảnh đã tải không xóa được; danh sách giao dịch đã gửi không ghi số tiền. Giờ có dòng "Tải lên ít nhất một ảnh bằng chứng để gửi.", thông báo đã gửi, nút Xóa từng ảnh, và số tiền trên từng dòng.

Cần Bobby quyết (ghi thêm):
- tests/db/loyalty.test.ts có 5 ca lỗi ngay trên code hiện tại (không do vòng này): test cho rằng chưa duyệt chính sách thành viên thì không cộng điểm, nhưng LoyaltyService đang dùng "Chính sách mặc định" khi chưa có chính sách, nên đơn giao xong vẫn được cộng điểm. Cần chọn: giữ chính sách mặc định (thì sửa test theo ý mới) hay bỏ nó (thì code phải chờ chính sách được duyệt). Vòng QA không tự đổi test.

## Round 2f — 2026-12-17 (đổi điểm lấy quà, điều chỉnh điểm)

Tested on the local demo (port 6050): admin tạo quà từ SKU trong kho (20 điểm) → admin cộng điểm tay cho khách → khách mở tab "Quà hiện có", đổi quà, đăng ký giao → admin ghi nhận giao quà với mã vận đơn → quà rời hàng chờ.

Fixed:
- Khách đổi điểm (voucher hoặc quà) và gửi thông tin giao quà mà không thấy phản hồi nào. Giờ có thông báo cho từng bước, chỉ chỗ voucher / quà nằm trong ví.
- Form giao quà để trống hết. Giờ điền sẵn tên và số điện thoại tài khoản, có autocomplete; quà đã đăng ký thì nút ghi "Sửa thông tin giao".
- Địa chỉ giao quà phía admin in theo thứ tự lưu trữ (thành phố, điện thoại, địa chỉ, tên). Giờ in như nhãn gửi hàng: tên · điện thoại · địa chỉ, thành phố · ghi chú.
- Điều chỉnh điểm bắt admin nhập ID tài khoản (số nội bộ). Giờ nhập email khách hoặc ID; email không khớp ai thì báo rõ, không gửi.

## Round 2g — 2026-12-17 (đối tác bán hàng, hai phía)

Tested on the local demo (port 6050): khách QA đăng ký làm đối tác → admin xác minh, đặt hạn mức → đối tác tạo tin 2hand (3 ảnh thật), lưu nháp, gửi kiểm duyệt → admin duyệt nội dung → admin phê duyệt chính sách "Đối tác bán hàng" (chỉ trên DB demo) → đối tác chấp nhận điều khoản ký quỹ 10% (65.000 ₫) → admin ghi nhận đã nhận ký quỹ → admin ẩn tin → admin hoàn ký quỹ. Đối tác thấy đúng lịch sử nhận / hoàn.

Fixed:
- Form đăng ký đối tác để trống tên, số điện thoại, chủ tài khoản. Giờ điền sẵn từ tài khoản, có autocomplete và bàn phím số; nút gửi bị tắt khi chưa có ảnh thì có dòng giải thích; gửi xong có thông báo.
- Admin duyệt hồ sơ đối tác không có phản hồi, và không biết hồ sơ thuộc tài khoản nào. Giờ có thông báo kèm trạng thái mới, đầu hồ sơ ghi tên + email tài khoản, có link hồ sơ khách.
- Đối tác lưu nháp, sửa tin, gửi kiểm duyệt; admin duyệt / ẩn tin: không có phản hồi nào. Giờ có thông báo kèm trạng thái.
- Trang kiểm duyệt tin không cho biết ai đăng. Giờ có dòng "Đối tác: tên (link) · trạng thái · giá tối đa mỗi tin".
- Chưa duyệt chính sách thì phần ký quỹ vừa báo "chờ duyệt rõ điều khoản marketplace và cách làm tròn VND" vừa báo "Cần duyệt nội dung trước…" dù nội dung đã duyệt. Giờ chỉ một câu: đối tác được biết chưa cần làm gì; admin được link tới trang phê duyệt chính sách.
- Chấp nhận điều khoản ký quỹ xong, đối tác không được biết chuyển bao nhiêu, ghi nội dung gì, chuyển vào đâu. Giờ có khối "Chờ bạn chuyển khoản ký quỹ": số tiền, nội dung KQ<số>, tài khoản shop (từ SHOP_BANK_*, dùng chung với đơn hàng qua ShopBankAccount) hoặc câu "Shop sẽ gửi số tài khoản…" khi chưa cấu hình. Admin thấy cùng nội dung để đối chiếu.
- Sau khi nhận ký quỹ, admin luôn thấy form "Xác nhận đã hoàn ký quỹ" với nút bị tắt. Giờ chỉ hiện form khi tin đã ẩn; trước đó là một dòng giải thích.

Cần Bobby quyết (ghi thêm):
- Tin đối tác đã duyệt nội dung và đã nhận ký quỹ vẫn không có cách nào công khai bán: phần công khai, giao hàng nhiều người bán, khiếu nại và đối soát cho đối tác chưa được xây (implementation-handoff ghi "still outstanding"). Cần Bobby chốt phí bán hàng và cách đối soát trước khi làm.
- Danh mục trong form đăng tin hiện tên tiếng Anh trên trang tiếng Việt (Gunpla kits, Tools and supplies…) vì tên danh mục là dữ liệu admin nhập. Có thể đổi tên danh mục trong trang Danh mục, hoặc thêm tên song ngữ cho danh mục.
- tests/db/partners.test.ts có 1 ca lỗi trên code hiện tại (cùng gốc với loyalty.test.ts): test cho rằng bảng commerce_policy trống, nhưng chính sách tích điểm mặc định được tự tạo.

## Round 2h — Cầm cố (pawn), khách và admin (local demo mu_condition_demo, không dùng dữ liệu thật)

Luồng đã chạy hết: khách gửi #1 → shop duyệt tổ hợp tình trạng (giá S 700.000) → đề xuất điều khoản (gốc 350.000, 0,3%/ngày, 30 ngày) → khách chấp nhận → khách gửi ảnh thỏa thuận ký → shop xác minh thỏa thuận, giấy tờ, nhận giữ → giải ngân (cần quyền Finance) → khách chuyển chuộc nội dung CC1 → shop xác nhận tiền chuộc → trả mô hình → hoàn tất.

Đã sửa:
- Duyệt giá S: nút duyệt bị khóa mà không nói vì sao → thêm dòng gợi ý (chưa thuộc dòng mô hình / chưa chọn mẫu / chưa nhập S / cần lý do); dịch các nhãn tiếng Anh còn sót (Listed selling price (S), View model, Review note).
- Mọi thao tác cầm cố có thông báo kết quả (trạng thái mới); gửi ảnh thỏa thuận có thông báo riêng và dòng "shop đang kiểm tra chữ ký".
- Khách không còn thấy ghi chú nội bộ của shop (C50, "kiểm giấy tờ trước khi quyết định", "chính sách vận hành chủ shop"); khách thấy "Điều khoản cầm cố" và câu lãi.
- Lịch sử: không còn mã thô (condition_case_resolved, verify_documents, demo_fixture…) và không còn "Phiên bản yêu cầu NaN".
- Ảnh thỏa thuận đã ký hiển thị riêng, không lẫn vào "Ảnh chụp thực tế tài sản cầm cố".
- Nhận giữ tài sản: nút khóa kèm hướng dẫn khi chưa kiểm giấy tờ (trước đây bấm mới báo lỗi 409).
- Khách đang cầm có khối "Chuộc lại mô hình bằng chuyển khoản": số tiền, nội dung CCx, số tài khoản shop (khi SHOP_BANK_* thật) hoặc "shop sẽ gửi số tài khoản"; admin thấy nội dung để đối chiếu.
- Giao dịch phía khách đọc tự nhiên ("Shop đã chuyển tiền cầm cho bạn", "Shop đã nhận tiền chuộc") thay vì nhãn nút của nhân viên.
- Trang Tài chính: thông báo thiếu quyền Finance không còn chỉ tới mục "bên dưới" mà tài khoản không phải chủ shop không thấy.

Cần Bobby quyết:
- Lãi kép 0,3%/ngày tính liên tục theo thời gian thực (sau vài phút đã có 2 ₫) trong khi điều khoản ghi "Tính số ngày đã hoàn tất" và màn hình ghi "0 ngày tính lãi". Chọn một: tính theo ngày đã hoàn tất (sửa công thức) hay theo thời gian thực (sửa câu điều khoản).
- Sau khi đã xác minh thỏa thuận ký, admin vẫn thấy form "Đề xuất hoặc điều chỉnh thẩm định" (đổi điều khoản sẽ bắt khách chấp nhận và ký lại). Có muốn ẩn form này sau khi đã ký?
- Hồ sơ mẫu #2–#4 hiển thị "Shop chưa thể giải ngân hồ sơ này" vì dữ liệu mẫu không có chính sách đã duyệt (chỉ dữ liệu demo).

## Round 2i · Giữ hàng chạy trọn vòng hai phía (17/12/2026)

Luồng đã chạy trên bản build cục bộ (6050): admin xác minh quyền sở hữu CD-02 → khách tạo giữ hàng #2 (2.900.000 ₫, tối thiểu 580.000 ₫) → khách tải chứng từ → admin xác nhận 580.000 ₫ → khách yêu cầu giao hàng, COD 2.320.000 ₫ → admin xác nhận xuất hàng, tạo đơn #919 → Đang giao → Đã giao → admin ghi nhận COD → giữ hàng HOÀN TẤT, đơn PAID. Kiểm tra màn hình khách ở từng bước, cả /vi và /en.

Đã sửa:
- Khi chưa cấu hình cổng thanh toán, nút tạo QR trả lỗi chung. Nay khách thấy hướng dẫn chuyển khoản tay: số tiền, nội dung GH<mã>, tài khoản shop (hoặc thông báo shop sẽ gửi), và admin thấy nội dung CK cần đối chiếu.
- Sau khi đã đủ cọc tối thiểu, khối thanh toán vẫn ghi "Tối thiểu ... để kích hoạt" và "Shop bắt đầu giữ hàng khi thấy tiền vào". Nay ghi đúng là cọc thêm/đang giữ.
- Khối thanh toán, xác minh quyền sở hữu (admin sản phẩm), đối soát/tranh chấp (admin) và vài nhãn giữ hàng còn chữ tiếng Việt cứng trên /en: đã đưa vào vi/en.
- Xác minh quyền sở hữu và ghi nhận tiền COD không có thông báo thành công: đã thêm.
- Khách gửi "Cần hỗ trợ / tranh chấp" thì thông báo hiện mã thô `reservation.done.dispute`: đã thêm câu.
- Giữ hàng đã chuyển thành đơn vẫn ghi "Số tiền còn lại 2.320.000 ₫" (dù đơn đã thu đủ) và vẫn mời khách tải chứng từ: nay ghi "Đã cọc khi giữ hàng" và ẩn ô tải chứng từ.
- Lịch sử giữ hàng của khách hiện tên kỹ thuật (`payment_confirmed`...) và ghi chú nội bộ tiếng Anh của hệ thống/nhân viên; dòng tiền ghi "Xác nhận nhận tiền" như nút bấm. Nay hiện nhãn dễ đọc, khách chỉ thấy lời của chính mình, dòng tiền ghi "Đã nhận tiền".

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; test DB giữ hàng 2 bộ / 36 đạt; build OK.

Cần Bobby quyết:
- Trên dữ liệu demo 0/99 mẫu đã xác minh quyền sở hữu, nên không mẫu nào mở nhận cọc giữ hàng cho tới khi nhân viên bấm xác minh từng mẫu. Có cần thao tác xác minh hàng loạt cho hàng shop tự nhập?
- Khi khách đã yêu cầu giao hàng với COD phần còn lại, khối chuyển khoản vẫn gợi ý "Số tiền nên chuyển lần này". Giữ (cho khách trả thêm trước) hay ẩn khi đã chọn COD?

## Round 2j · Gia hạn cầm cố chạy trọn vòng hai phía (17/12/2026)

Luồng đã chạy trên bản build cục bộ (6051): khách gửi cầm CD-01 → admin báo giá 600.000 ₫ / 30 ngày → khách chấp nhận và tải thỏa thuận đã ký → admin xác nhận hợp đồng, kiểm giấy tờ, nhận giữ tài sản, giải ngân → khách xin gia hạn tới 15/02/2027 → khách thấy số tiền lãi gia hạn cần trả trước 61.031 ₫ và nội dung CK "CC5 GIA HAN" → admin ghi nhận tiền → admin duyệt → hạn mới 15/02/2027 hiện ở cả hai phía. Kiểm tra cả /vi và /en, màn hình điện thoại 390px.

Đã sửa:
- Hợp đồng mẫu không cho gia hạn online nhưng khách vẫn thấy form; bấm gửi thì báo nhầm "đã có một yêu cầu gia hạn đang chờ". Nay form ẩn, khách thấy câu "liên hệ shop", và server báo đúng lý do.
- Sau khi giải ngân, khách vẫn thấy tiêu đề "Shop chưa thể giải ngân hồ sơ này". Nay ghi "Điều khoản cầm cố".
- Khối điều khoản, gia hạn, hỗ trợ của cầm cố còn chữ tiếng Việt cứng trên /en: đã đưa vào vi/en.
- Khách xin gia hạn không biết phải trả gì: nay thấy số tiền, nội dung chuyển khoản và tài khoản shop (hoặc "shop sẽ gửi"). Gửi yêu cầu gia hạn có thông báo thành công.
- Admin chọn "Chấp nhận ngày đề nghị" khi chưa ghi tiền gia hạn thì bị lỗi 409. Nay lựa chọn đó khóa kèm hướng dẫn cho tới khi đã ghi đủ; admin thấy "Đã ghi x / cần y" và form ghi tiền ẩn khi đã đủ; khách thấy "Shop đã nhận ... đang chờ duyệt".
- Khách thấy "Credit dư cần đối soát" (nhãn nội bộ) ngay sau khi trả trước tiền gia hạn. Nay khách thấy "Tiền lãi bạn đã trả trước"; dòng tiền dư chỉ hiện khi đã tất toán và còn tiền hoàn.

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; test DB cầm cố 3 bộ / 44 đạt; build OK.

Cần Bobby quyết:
- Khối gia hạn của admin vẫn dùng chữ "credit", "Gốc + lãi trước credit / trần". Đổi sang lời thường ("tiền lãi trả trước", "tổng nợ dự kiến / mức tối đa 80%") cho nhân viên mới?
- Ô chọn ngày giờ hiện mẫu dạng 2027-02-15T10:00 khi gõ tay. Đổi sang dd/mm/yyyy hh:mm cho quen mắt?

## Round 2k · Cầm cố quá hạn hai phía (17/12/2026)

Luồng đã chạy trên bản build cục bộ (6051): dời hạn hợp đồng #2 về 10 ngày trước → chạy tác vụ quá hạn một lần → hợp đồng chuyển "Chờ xem xét quá hạn" → khách xem lời nhắc và chi tiết → admin ghi thông báo hợp lệ (kèm ảnh) → Pháp chế duyệt → thử Tài chính duyệt bằng cùng người (bị chặn đúng) → thử xử lý tài sản sớm.

Đã sửa:
- Khách quá hạn thấy "Quá hạn — cần nhân viên kiểm tra" (lời của nhân viên) và lời nhắc mời "gửi yêu cầu gia hạn" dù hợp đồng quá hạn không còn gia hạn online. Nay khách thấy "Hợp đồng đã quá hạn. Bạn vẫn có thể chuộc lại…" và lời nhắc mở hợp đồng để xem khoản cần trả.
- Hợp đồng đã trả tài sản vẫn hiện "Gốc còn lại 350.000 ₫". Nay hợp đồng đã đóng không còn dòng gốc/lãi còn lại.
- Admin xem hợp đồng mẫu đã giải ngân thấy tiêu đề "Hồ sơ chưa đủ điều kiện giải ngân". Nay ghi "Đã giải ngân theo điều khoản khách đã chấp nhận".
- Nút "Cho phép xử lý tài sản" bấm được khi chưa đủ điều kiện rồi mới báo 409. Nay có danh sách điều kiện (ân hạn, thông báo, Pháp chế, Tài chính, không còn yêu cầu gia hạn) đánh dấu cái nào đã đủ; nút khóa tới khi đủ.
- Mọi lỗi 403/404 có lý do riêng ("Tài chính và Pháp chế phải là hai người duyệt độc lập", "Tài khoản của bạn đã bị khoá", "Không tìm thấy đơn hàng"…) bị trình duyệt thay bằng câu chung "Bạn không có quyền thực hiện thao tác này". Nay trang tiếng Việt hiện đúng lý do; trang tiếng Anh giữ câu chung.
- Ghi chú trần lãi ghi "Lãi đơn" trong khi điều khoản là lãi kép: đổi thành "Tổng lãi không vượt quá tiền gốc ban đầu".
- "Chờ định giá" trong danh sách hồ sơ cầm cố nay có bản tiếng Anh.

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; test DB cầm cố + giữ hàng 4 bộ / 52 đạt; build OK.

Cần Bobby quyết:
- Dữ liệu demo chỉ có một tài khoản quản trị, nên không thể chạy hết bước xử lý tài sản (Tài chính phải khác người Pháp chế). Có muốn thêm một tài khoản nhân viên Tài chính vào dữ liệu demo?
- Hợp đồng mẫu #2 ghi "Thời gian ân hạn 7 ngày" nhưng hệ thống chỉ cho chính sách 2 ngày và tác vụ quá hạn dùng 2 ngày. Chỉ là dữ liệu demo, nhưng khách sẽ đọc thấy 7.

## Round 2l · Khách huỷ giữ hàng, shop xử lý tiền cọc (17/12/2026)

Luồng đã chạy trên bản build cục bộ (6050): khách giữ CD-02 (#3) rồi huỷ khi chưa cọc → khách giữ lại (#4), tải chứng từ → admin xác nhận cọc 580.000 ₫ → khách huỷ → admin duyệt huỷ → admin gửi yêu cầu hoàn cọc. Xem cả /vi và /en, phía khách (390px) và phía admin.

Đã sửa:
- Khách huỷ giữ hàng chưa cọc thì bị báo "Đã gửi yêu cầu huỷ… shop sẽ xử lý tiền cọc" dù đã huỷ ngay và không có cọc. Nay báo "Đã huỷ giữ hàng"; chi tiết ghi "Giá trị giữ hàng" thay vì "Tiền chờ đối soát 0 ₫".
- Danh sách giữ hàng đã thành đơn ghi "Tiền đã xác nhận: 580.000 ₫ / 2.900.000 ₫" như còn nợ. Nay ghi "Đã cọc 580.000 ₫ · phần còn lại thanh toán theo đơn #919".
- Khi chờ shop duyệt huỷ, khách vẫn thấy ô tải chứng từ chuyển khoản và không biết cọc sẽ ra sao. Nay ô tải ẩn, khách thấy "Shop đang xét yêu cầu huỷ. Khoản cọc … sẽ được hoàn hoặc giữ lại theo điều khoản bạn đã chấp nhận".
- Admin mở giữ hàng khách xin huỷ thì ô thao tác mặc định là "Xác nhận nhận tiền" và lý do huỷ của khách nằm dưới lịch sử. Nay thao tác mặc định là "Hủy giữ hàng" và có khung ghi yêu cầu, số cọc, lý do của khách.
- Form "Yêu cầu hoàn tiền" (dùng ở giữ hàng, cầm cố, đơn hàng) và lịch sử hoàn tiền chỉ có tiếng Việt cứng; thông báo gửi ghi "tài khoản bạn đã nhập" cả khi nhân viên gửi. Nay có vi/en và lời trung tính.

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; test DB giữ hàng 2 bộ đạt; build OK.

Cần Bobby quyết:
- Khi khách huỷ giữ hàng đã cọc, nhân viên phải tự nhập số tài khoản nhận hoàn của khách (khách không có chỗ nhập trước). Muốn cho khách nhập tài khoản nhận hoàn ngay lúc xin huỷ?

## Round 2m · Thu mua chạy trọn vòng hai phía (17/12/2026)

Luồng đã chạy trên bản build cục bộ (6051): khách gửi yêu cầu thu mua CD-01 từ danh mục (TM13) → hệ thống yêu cầu thêm video → khách gửi video → admin duyệt tổ hợp tình trạng → báo giá sơ bộ 996.000 ₫ → khách xác nhận đã gửi hàng (vận đơn) → admin nhận hàng, tải video mở kiện, báo giá cuối → khách chấp nhận → admin ghi nhận chi trả → bước QC nhập kho. Xem /vi và /en, khách 390px và admin 1280px.

Đã sửa:
- Khách gửi yêu cầu xong không thấy thông báo gì. Nay báo "Đã gửi N yêu cầu. Shop sẽ báo giá cho bạn sớm."
- Yêu cầu chọn từ danh mục bị chuyển ngay sang "Cần bổ sung ảnh/video", khách được bảo "gửi bổ sung" nhưng không có ô tải lên (ô chỉ hiện với yêu cầu không có tổ hợp tình trạng). Khách bị kẹt. Nay ô "Tải thêm ảnh/video" hiện cho mọi yêu cầu đang chờ bổ sung; đã thử gửi video và yêu cầu chuyển sang "Đã gửi để kiểm tra".
- Nhãn "Shop cần bổ sung" (nghe như shop thiếu) đổi thành "Shop cần bạn gửi thêm" phía khách và "Đã yêu cầu khách gửi thêm" phía admin; khách gửi rồi thì khung này ẩn.
- Ghi chú công thức phía admin viết "giá thu theo 3 mức (30%/20%/17% giá bán thực S)", đọc như giá thu bằng 30% S. Nay ghi đúng: giá thu = S trừ tiền lời của shop (30%/20%/17% của S tùy mức giá, tối thiểu 100.000đ).
- Bước gửi hàng của khách dùng chữ nội bộ ("SHIP COD đầu vào…", "Ghi nhận phương án giao không COD"). Nay ghi "Gửi mô hình không thu hộ (không COD) hoặc mang trực tiếp đến shop…", nút "Xác nhận đã gửi mô hình", ô "Mã vận đơn (hoặc ghi "giao trực tiếp")".

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; test DB thu mua 7 đạt; build OK.

Cần Bobby quyết:
- Thu mua từ xa: khách chấp nhận giá thì được báo "Shop đang chuyển tiền cho bạn", nhưng hệ thống không hỏi số tài khoản nhận tiền của khách và admin không thấy tài khoản nào để chuyển. Muốn cho khách nhập tài khoản nhận tiền khi chấp nhận giá, hay shop tự liên hệ qua Zalo/điện thoại?
- Khách gửi thêm video cho yêu cầu đã duyệt tổ hợp tình trạng thì tổ hợp quay về "Chờ thẩm định", admin phải duyệt lại trước khi báo giá. Giữ vậy (an toàn) hay chỉ cần duyệt lại khi tổ hợp đang chờ bằng chứng?
- Trang thu mua bản tiếng Anh còn nhiều chữ tiếng Việt cứng (tab, bộ lọc, tiến trình, "Vận đơn", "Giá chốt"…). Sẽ dịch ở vòng sau.

## Round 2n · Trang thu mua / trade bản tiếng Anh (17/12/2026)

Xem /en/services/sell ở 390px: phần lớn trang (tab, bộ lọc, số trang, nhãn "Thu mua", "Chốt:", "Chờ định giá", tiến trình 6 bước, "Xem nhật ký", ảnh/video, khung đối chiếu khai báo và kiểm tra, "Xem công thức định giá") là tiếng Việt cứng.

Đã sửa:
- Thanh lọc yêu cầu và tiến trình dùng chung cho dịch vụ nay có vi/en.
- Danh sách và chi tiết yêu cầu thu mua / trade, khung ảnh và video, khung đối chiếu khai báo và kiểm tra nay có vi/en. Bản tiếng Việt giữ nguyên chữ cũ (chỉ sửa "Bạn chưa có bản ghi nào trong hệ thống" thành "Bạn chưa có yêu cầu nào").

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; build OK; xem lại /vi và /en phía khách, /vi phía admin.

Cần Bobby quyết: không có.

## Round 2o · Trade chạy trọn vòng hai phía (17/12/2026)

Luồng đã chạy trên bản build cục bộ (6051): khách gửi trade CD-01 lấy CD-01B (TM14) → gửi thêm video → admin duyệt tổ hợp, báo giá sơ bộ → khách xác nhận giao trực tiếp → admin nhận hàng, báo giá cuối (chênh lệch 1.704.000 ₫) → khách chấp nhận → admin ghi nhận đã nhận chênh lệch và bàn giao. Kho CD-01B giảm 2 → 1.

Đã sửa:
- Khách chấp nhận đổi thì được bảo "chuyển chênh lệch theo hướng dẫn của nhân viên" nhưng trang không có hướng dẫn nào. Nay mục Đổi hàng hiện "Chuyển 1.704.000 ₫ chênh lệch cho shop", nội dung chuyển khoản TM14 và tài khoản của shop (khi shop đã cấu hình tài khoản thật; nếu chưa thì ghi shop sẽ gửi số tài khoản, có thể trả tại quầy). Admin thấy mã TM14 để đối chiếu sao kê.
- Báo giá trade hiện mã nội bộ "Chưa đủ (INCOMPLETE)" và "Chênh lệch D". Nay ghi "Chưa tính được" và "Chênh lệch".
- Phía khách, dòng chênh lệch ghi "Khách trả thêm…" như nói về người khác. Nay ghi "Bạn trả thêm…" / "Shop trả lại bạn…"; admin giữ nguyên.

Kiểm thử: type-check 0 lỗi; 91 bộ / 1155 test đạt; test DB thu mua 7 đạt (thêm kiểm tra hướng dẫn chuyển chênh lệch); build OK.

Cần Bobby quyết: không có mới.

## Vòng 2p (17/12, đối tác, cả hai phía)
Chạy trọn: khách gửi hồ sơ → shop yêu cầu bổ sung → khách sửa ảnh và gửi lại → shop xác minh, cấp hạn mức 5 tin / 3.000.000đ → khách xin đổi tài khoản nhận tiền → shop xác minh tài khoản mới.
Đã sửa:
- Admin: thẻ "Chờ người bán bổ sung" luôn hiện 0 vì API đổi khóa `changes_requested` thành `changesRequested`.
- Khách: dòng "bước tiếp theo" theo từng trạng thái; lời shop yêu cầu bổ sung / lý do từ chối hiện ngay đầu trang (trước đây chỉ nằm cuối lịch sử); lịch sử mới nhất lên đầu như phía admin.
- Khách: khi hồ sơ đang chờ duyệt, form sửa ẩn sau nút "Sửa hồ sơ" (trước đây cả bản tóm tắt và form đầy đủ hiện cùng lúc).
- Khách: số tài khoản nhận tiền (cả tài khoản mới đang chờ duyệt) chỉ hiện 4 số cuối; admin vẫn thấy đủ để xác minh.
- Đổi tài khoản nhận tiền: báo đã gửi, nhắc cần ảnh trước khi nút Gửi bật, nhãn lý do đúng khi đóng tài khoản, trạng thái báo việc đăng bán tạm dừng trong lúc chờ.
- Test DB partners: migration giờ tạo sẵn chính sách tích điểm, nên kiểm "không tạo điều khoản marketplace" chỉ đếm chính sách marketplace (ý của test giữ nguyên).

## Vòng 2q (17/12, đăng bán của đối tác, cả hai phía)
Chạy: người bán tạo tin vượt hạn mức (bị chặn đúng) → tạo tin 2.500.000đ → gửi kiểm duyệt → shop duyệt nội dung; tin thứ hai → shop yêu cầu sửa → người bán thấy lý do.
Đã sửa:
- Người bán: trang kho hàng hiện hạn mức (số tin đang dùng / tối đa, giá trị mỗi tin = đơn giá × số lượng), và nhắc ngay dưới ô giá. Trước đây chỉ biết khi bị từ chối lúc lưu.
- Thông báo lỗi vượt hạn mức nói đúng luật (giá trị một tin, không phải "tổng giá trị").
- Người bán: lời shop yêu cầu chỉnh sửa / lý do ẩn tin hiện ngay đầu tin, không chỉ trong lịch sử.
- Nhãn khi xem tin bỏ phần hướng dẫn nhập "(mỗi dòng một mục)"; câu giải thích dùng thống nhất "ký quỹ" thay cho "khoản bảo đảm".
- Admin: phần ký quỹ không còn nói "tiền ký quỹ của bạn" với nhân viên.
Chưa chạy được: bước ký quỹ và mở bán, vì dữ liệu demo chưa có chính sách đối tác bán hàng được phê duyệt (đây là quyết định về phí, tôi không tự phê duyệt). Test DB của luồng này vẫn qua.

## Vòng 2r — Lịch sử dịch vụ của khách (/services → "Yêu cầu của tôi")
- Lỗi: toàn bộ chữ trong trang lịch sử viết cứng tiếng Việt, trang /en vẫn hiện tiếng Việt. Đã chuyển sang namespace `serviceHub` (vi + en).
- Lỗi: cách nhóm trạng thái sai so với trang xử lý — "awaiting_payout" bị tính là "Đã hoàn tất", "need_more_evidence" không được tính là "Cần bạn xử lý". Nay nhóm theo đúng các nhóm của BuybackWorkspace; trade đang chờ khách trả phần chênh lệch được tính là "Cần bạn xử lý".
- Lỗi: thẻ trade ghi "Giá chốt" cho món khách đưa vào thay vì số tiền chênh lệch; nay ghi "Bạn trả thêm" / "Shop trả lại bạn". Thẻ cầm cố ghi "Tiền cầm" thay vì "Hạn mức".
- Lỗi: hồ sơ cầm cố chưa nhận hàng hiện ngày "bây giờ" (new Date()); nay dùng ngày tạo.
- Lỗi: "Xem chi tiết" chỉ mở trang dịch vụ, không mở đúng yêu cầu. Nay link kèm `?yeucau=<id>`; BuybackWorkspace và PawnWorkspace mở yêu cầu đó khi có trong danh sách. Đã kiểm tra TM2 (thu mua) và #1 (cầm cố) ở 390px.
- Nhỏ: thẻ không lặp lại tên mô hình khi mã mô hình trùng tên.
- Kiểm tra: type-check 0, unit 91/1155, build OK, /vi và /en ở 390px không tràn ngang.
- Ghi chú để xem tiếp: trang cầm cố hiện "Phiên bản yêu cầu 0" (số nội bộ) và "Shop chưa thể giải ngân hồ sơ này" cho hồ sơ mới gửi.

## Vòng 2s — Cầm cố, cả hai phía (bản demo tình trạng, hồ sơ #6)
- Đã chạy trọn vòng: khách gửi → shop duyệt tổ hợp và báo điều khoản → khách chấp nhận → khách gửi ảnh thỏa thuận ký → shop xác minh thỏa thuận, giấy tờ → lưu giữ → giải ngân → khách chuộc → shop trả hàng. Mọi bước đều có thông báo và đúng trạng thái trong DB.
- Lỗi: khách thấy "Phiên bản yêu cầu N" (số phiên bản nội bộ để chống ghi đè) ở đầu hồ sơ và trong lịch sử. Nay chỉ nhân viên thấy; khách thấy phiên bản của mô hình.
- Lỗi: hồ sơ mới gửi (chưa có điều khoản) hiện tiêu đề "Shop chưa thể giải ngân hồ sơ này" và "Lãi và kỳ hạn áp dụng đúng điều khoản đã chấp thuận". Nay ghi "Shop đang thẩm định, chưa có điều khoản cầm" và nói rõ khách chỉ bị ràng buộc khi chấp nhận.
- Lỗi: khách thấy nhãn dành cho nhân viên ("Tiền gốc (VND, mặc định 50% giá bán thực S)", "C50", "Chi tiết thỏa thuận, kiểm tra hoặc quyết định" ở ô hủy/gia hạn). Nay có nhãn riêng cho khách: "Tiền cầm bạn nhận", "Giá trị shop thẩm định", "Thời hạn cầm (ngày)", "Ghi chú cho shop", "Mã biên nhận lưu giữ".
- Lỗi: thẻ cầm cố ghi "Hạn mức:" cho số tiền cầm (bản tiếng Anh ghi đúng "Loan amount"). Nay ghi "Tiền cầm:".
- Nhỏ: lãi suất hiện "0.3%" ở trang tiếng Việt → "0,3%"; ngày đáo hạn và lịch sử không còn hiện giây.
- Lịch sử dịch vụ: trade đã xong ghi "Đã tất toán, hoàn tất đổi hàng" như trang trade, không còn "Đã trả tiền, chuyển quyền sở hữu".
- Kiểm tra: type-check 0, unit 91/1155, build OK, 390px không tràn ngang.

Cần Bobby quyết (ghi thêm):
- Hợp đồng cầm cố mới (lãi kép 0,3%/ngày) tính lãi theo thời gian thực, từng phút: chuộc sau 3 phút đã phát sinh 4 ₫, nên khách chuyển đúng số "ước tính" thì hợp đồng vẫn còn nợ lẻ. Trong khi đó điều khoản hiển thị cho khách lại ghi "Tính số ngày đã hoàn tất". Cần chọn: tính theo ngày (đúng chữ đang hiện) hay sửa chữ cho khớp cách tính, và có cho phép bỏ qua phần lẻ vài đồng khi chuộc không.
- Cầm cố từ xa: khách chưa có chỗ khai tài khoản nhận tiền giải ngân (giống câu hỏi thu mua từ xa).

## Vòng 2t — Thanh tiến trình dịch vụ bị cắt
- Lỗi: thanh "Tiến trình xử lý" (6 bước) có chiều rộng tối thiểu 560px, nên trên điện thoại và ở trang thu mua của shop (1280px, cột chi tiết hẹp) bước cuối "Chi trả & Hoàn tất" bị cắt, phải kéo ngang mới thấy. Nay 6 cột chia đều theo chiều rộng thật, đường nối chạy đúng từ tâm vòng đầu tới tâm vòng cuối. Đã xem ảnh ở 390px.
- Nhỏ: khối "Thông tin khai báo" — nhãn dài không còn đẩy giá trị ra ngoài khung.
- Kiểm tra: build OK; trang thu mua và cầm cố của shop ở 1280px không còn phần tử nào vượt khung.

## Vòng 2u (17/12, giữ hàng hai phía trên bản demo chính)

Đã thử trọn vòng: khách tạo yêu cầu giữ CD-02 (mã thành viên MEMBER-29 được trừ 322.222 ₫, tổng 2.900.000 ₫) → tải chứng từ → admin ghi nhận cọc 580.000 ₫ (giữ 10 ngày) → khách gửi yêu cầu nhận trực tiếp → admin xác nhận xuất hàng, tạo đơn #920 với cọc chuyển sang đơn và còn thu 2.320.000 ₫. Mọi bước trả 200/201, không tràn ngang ở 390 và 1280.

Đã sửa:
- Ô lý do khi khách hủy giữ hàng ghi "Lý do ghi nhận" (chữ dành cho nhân viên) → "Lý do bạn muốn hủy".
- Câu lưu ý khi hủy và khi chuyển cọc dùng chữ "đối soát", "tịch thu"; viết lại cho khách dễ hiểu (vi và en).
- Câu "Xác nhận của cửa hàng mới dừng hết hạn..." khó hiểu → nói rõ hạn giữ chỉ dừng khi shop xác nhận yêu cầu nhận hàng.
- Ngày giờ ở trang giữ hàng bỏ giây, dạng ngắn theo ngôn ngữ.
- Ba nhãn tiếng Việt viết cứng ("Khách:", "Căn cứ đối chiếu ngân hàng") chuyển vào file ngôn ngữ.
- Ghi chú đơn hàng (của khách và dòng "Từ giữ hàng #…") bị dính vào một dòng ở trang đơn của khách và admin → giữ xuống dòng.

Ghi nhận, chưa sửa:
- Đơn tạo từ giữ hàng không có phương thức nhận hàng (fulfillmentMethod rỗng), kể cả khi khách chọn nhận trực tiếp. Theo ghi chú trong OrderService đây là lối cũ "nhân viên tự giao tay", nên không tạo được vận đơn SuperAI cho đơn từ giữ hàng. Muốn nối vào luồng vận chuyển tự động thì cần địa chỉ chuẩn (mã tỉnh/xã) ngay ở form nhận hàng của giữ hàng; đây là thay đổi lớn, để Bobby quyết.

## Vòng 2v (17/12, trade hai phía trên bản demo tình trạng)

Đã thử trọn vòng TM15: khách chọn CD-01 New, chọn món muốn nhận CD-01B 2hand thiếu súng → gửi 3 ảnh (chưa có video) → bổ sung video → admin duyệt tổ hợp tình trạng, báo giá sơ bộ 996.000 ₫ → khách xác nhận đã gửi → admin nhận hàng, tải video kiểm hàng, báo giá cuối → khách chấp nhận → admin ghi nhận khách trả 894.000 ₫ chênh lệch và bàn giao. Mọi bước trả 200/201, tồn kho món đổi giảm 1, không tràn ngang ở 390 và 1280.

Đã sửa:
- Danh sách "Món bạn muốn nhận" hiện cùng một mẫu 4 lần chỉ khác giá, khách không biết món nào New hay 2hand, lỗi gì → mỗi dòng và món đã chọn ghi "New" hoặc "2hand · Thiếu súng, …" (hàm unitConditionLabel dùng chung, có unit test).
- Gửi yêu cầu khi chưa có video báo "Shop sẽ báo giá cho bạn sớm" nhưng yêu cầu lập tức chuyển sang "Cần bổ sung ảnh/video" → thông báo nói rõ shop cần thêm video trước khi báo giá.
- Trang chi tiết của khách ghi "Khách khai báo", "Thông tin khách khai báo" → "Bạn khai báo", "Thông tin bạn đã khai báo".
- Sau báo giá sơ bộ, mục đổi hàng của khách chỉ ghi "Chưa tính được" → hiện "Dự kiến theo giá sơ bộ: bạn trả thêm 894.000 ₫"; câu trạng thái báo giá cho khách đổi sang ngôi "bạn" ("Bạn đã chấp nhận báo giá này").
- Khách bấm "Xác nhận đã gửi mô hình" xong thấy trạng thái "Chờ mô hình của bạn" (như thể chưa gửi) → "Shop đang chờ nhận hàng"; phía admin "Chờ khách gửi mô hình" → "Khách đã gửi, chờ nhận hàng".
- Trade đã chấp nhận hiện "Đã chấp nhận, chờ chi trả" dù khách là người phải trả → ghi theo bên nợ chênh lệch: "Đã đồng ý, chờ bạn chuyển chênh lệch" / admin "Khách đã đồng ý, chờ nhận chênh lệch" (cả ở trang lịch sử dịch vụ).

Ghi nhận, chưa sửa: món đổi trong báo giá của khách vẫn hiện mã SKU nội bộ (DEMO-COND-02-4); API không trả tình trạng của món đổi nên chưa thay bằng "2hand · Thiếu súng".

## Vòng 2w — Giữ hàng đã cọc bị hủy → khách xin hoàn cọc → admin duyệt (17/12 tối)

Luồng chạy trên 6050, giữ hàng #6 (cọc 580.000 ₫): admin ghi cọc → gia hạn 3 ngày → khách xin hủy → admin hủy → khách gửi yêu cầu hoàn (BIDV, số tài khoản, chủ tài khoản, ghi chú) → admin (Tài chính) duyệt hồ sơ #2. Mọi gọi API 200; khách thấy trạng thái cập nhật ngay.

Đã sửa:
- Khách thấy chữ kế toán ("Tiền chờ đối soát", "Yêu cầu được duyệt độc lập…", "Lý do / hồ sơ đối soát") → khách nay thấy "Tiền cọc shop đang xử lý", "Shop sẽ duyệt yêu cầu rồi chuyển khoản về tài khoản bạn nhập…", "Ghi chú cho shop (lý do hoàn tiền)". Màn admin (đường /admin) giữ chữ nghiệp vụ.
- Lịch sử hoàn của khách ghi "#2 · 20:26:08 17/12/2026" → "Yêu cầu #2 · gửi lúc 20:26 17/12/26"; trạng thái đã duyệt "Đã duyệt · chờ ngân hàng" → "Đã duyệt · shop đang chuyển khoản".
- Thẻ hồ sơ hoàn ở Tài chính chỉ ghi "Tài khoản #29" → "Yêu cầu bởi QA Khách (qa.customer@example.com)", để người duyệt biết đang hoàn cho ai.
- Trang Tài chính > Duyệt hoàn tiền tràn ngang 14px trên điện thoại 390px (lưới một cột giãn theo nội dung) → cột được co lại, hết tràn.

Câu hỏi cũ "khách hủy giữ hàng đã cọc không có chỗ nhập tài khoản nhận hoàn": nay đã có — sau khi admin hủy, khách tự gửi yêu cầu hoàn kèm tài khoản.

Ghi nhận, chưa sửa: sau khi duyệt, nút duy nhất là "Chuyển tiền thật qua payOS" (tắt khi chưa có khóa payOS); không có nút "ghi nhận đã chuyển khoản tay". Hồ sơ chỉ hoàn tất khi có xác nhận ngân hàng có chữ ký. Nếu shop định chuyển khoản tay thì cần thêm bước ghi nhận — để Bobby quyết.

Cần Bobby quyết (ghi thêm):
- Hoàn tiền đã duyệt khi chưa bật payOS chi hộ: có cần nút để nhân viên ghi nhận đã chuyển khoản tay (kèm mã giao dịch) không?

## Vòng 2x — Khách hủy đơn đã cọc → admin chấp nhận → khách xin hoàn → admin duyệt; hộp thư khách (17/12 tối)

Luồng chạy trên 6050, đơn MU918 (đơn từ giữ hàng #1, đã cọc 60.000 ₫): khách bấm "Yêu cầu huỷ đơn" (đổi ý + ghi chú) → admin "Chấp nhận và huỷ đơn" → khách gửi tài khoản nhận hoàn → admin Tài chính duyệt hồ sơ #3. Thử thêm: admin tự duyệt hồ sơ chính mình lập → bị chặn đúng ("Người lập yêu cầu không được tự duyệt…"). Mọi gọi API 200 (riêng tự duyệt 403 đúng thiết kế). Không tràn ngang ở 390px.

Đã sửa:
- Khách xin hủy, shop chấp nhận, nhưng khách đọc "Đơn đã bị huỷ bởi cửa hàng. Lý do: Khách hàng yêu cầu huỷ" → "Shop đã chấp nhận yêu cầu huỷ của bạn".
- Dòng "Hoàn tiền 60.000 ₫ · shop đang hoàn lại" hiện cả khi shop còn chờ khách gửi tài khoản → nay ghi "chờ bạn gửi tài khoản nhận hoàn" cho tới khi có yêu cầu (hoặc shop tự hoàn về tài khoản đã trả).
- Câu "Shop tự hoàn … về đúng tài khoản đã thanh toán" chỉ có tiếng Việt → có vi/en.
- Hộp thư khách: thông báo hoàn cọc giữ hàng không ghi giữ hàng nào → nay có "Giữ hàng #6". Cả trang hộp thư (bộ lọc, nhãn mục, "Mã:", hạn, đánh dấu đã đọc…) chỉ có tiếng Việt → có vi/en; trạng thái hoàn tiền hiện theo ngôn ngữ người đọc (thông báo chuyển tiền thất bại vẫn ghi đúng là chuyển chưa thành công). Ngày giờ gọn hơn (bỏ giây).

Cần Bobby quyết: không có mới.

## Vòng 2y — Trang cầm cố bản tiếng Anh, thẻ đơn hàng (17/12 tối)

Đã sửa:
- Trang cầm cố /en của khách còn chữ Việt cứng: "Hiển thị 1 - 6 / 6 hồ sơ", nhãn "Cầm cố" trên mỗi hồ sơ, nút trang "← Trước"/"Sau →", dòng credit gia hạn/hoàn credit dư phía nhân viên → có vi/en.
- Khung tình trạng (thu mua/cầm cố/trade) cho khách hiện "Mẫu định giá: SKU #5" (mã nội bộ) → khách chỉ thấy giá niêm yết và nút xem mô hình; nhân viên vẫn thấy mã. Bản tiếng Anh ghi "2hand (Đã qua sử dụng)" → "2hand (used)".
- Thẻ đơn đã giao: dòng "Đánh giá trước … để nhận điểm" sát mép thẻ trên điện thoại → thẳng hàng với chữ của thẻ.

Ghi nhận, chưa sửa: nhãn tình trạng (Hộp / Thiếu hộp, Khớp / Lỏng khớp…) và tên sản phẩm "(màu gốc)" là dữ liệu tiếng Việt nên vẫn hiện như vậy ở /en.

Cần Bobby quyết: không có mới.

## Vòng 2z — Khung ảnh/video của dịch vụ (17/12 tối)

Đã sửa: khung xem ảnh/video ở thu mua, cầm cố, trade (đếm "3 tệp", "Xem lớn", "Mở tab mới", nút đóng/trước/sau cho trình đọc màn hình) chỉ có tiếng Việt → có vi/en.

Rà /en/services/sell (390px, tài khoản khách): không còn chữ Việt cứng ngoài dữ liệu đã lưu (tên sản phẩm, ghi chú kiểm hàng, nhãn lưu trong yêu cầu cũ). Không tràn ngang.

Cần Bobby quyết: không có mới.

## Vòng 3a · Đối tác: đổi tài khoản nhận tiền (khách và admin), 17/12

Luồng đã chạy trên demo 6050 ở 390px: người bán gửi yêu cầu đổi sang Techcombank kèm ảnh → admin xác minh → người bán gửi yêu cầu đổi tiếp sang MB Bank → admin từ chối. Không tràn ngang ở cả hai phía.

Đã sửa:
- Trong lúc chờ xác minh tài khoản mới, trang đối tác của người bán và khung hồ sơ bên admin vẫn ghi "Đã xác minh danh tính và ngân hàng" → nay ghi "Đã xác minh danh tính · đang xác minh tài khoản nhận tiền mới".
- Ô xác nhận của admin khi duyệt tài khoản mới ghi "tài khoản ngân hàng hiện tại" → nay ghi "tài khoản nhận tiền mới".
- Sau khi admin lưu quyết định, ô xác nhận cũ vẫn hiện dù đã hết thao tác đó → quyết định được xoá sau mỗi lần lưu.
- Người bán không nhận được thông báo nào khi shop duyệt, yêu cầu bổ sung, từ chối, giới hạn, tạm ngừng hay xử lý đổi tài khoản → nay có thông báo "Cập nhật hồ sơ đối tác" trong hộp thư (vi/en, nhóm "Đối tác", dẫn về trang đối tác, kèm lý do của shop) và một email. Lý do được thoát HTML trong email. Có thêm kiểm thử DB.
- Số tài khoản gõ có dấu cách ("0333 222 111") bị che thành "•••• 111" → nay che theo 4 số cuối ("•••• 2111").

Cần Bobby quyết: không có mới.

## Vòng 3b · Đối tác: tin đăng bán (khách và admin), 17/12

Luồng đã chạy trên 6050 ở 390px: người bán sửa giá tin #117 đang ẩn → lưu nháp → gửi kiểm duyệt → admin duyệt → người bán sửa giá lần nữa, gửi lại → admin yêu cầu sửa. Không tràn ngang.

Đã sửa:
- Hàng chờ kiểm duyệt của admin xếp theo lần sửa gần nhất, tin chờ duyệt bị lẫn giữa tin đã duyệt và không ghi tên gian hàng → tin chờ kiểm duyệt lên đầu, mỗi dòng ghi tên gian hàng.
- Người bán không được báo khi tin được duyệt, bị yêu cầu sửa hay bị ẩn → có thông báo "Cập nhật tin đăng bán" (vi/en, nhóm "Đối tác", dẫn về kho hàng đối tác, kèm lý do của shop) và email. Lý do trong email được thoát HTML (đã thử với "<rõ hơn>"). Có thêm kiểm thử DB.

Ghi nhận, chưa sửa: tên danh mục sản phẩm ("Gunpla kits", "Tools and supplies"…) là dữ liệu tiếng Anh trong bảng category, hiện cả trên trang tiếng Việt.

Cần Bobby quyết: tên danh mục nên để tiếng Anh hay đổi sang tiếng Việt (đây là dữ liệu cửa hàng, tôi không tự đổi).

## Vòng 3c · Đối tác: ký quỹ (khách và admin), 18/12

Luồng đã chạy trên 6050 ở 390px: tin #117 gửi lại và được duyệt → người bán chấp nhận ký quỹ (#2, 63.000 ₫, nội dung KQ2) → admin ghi nhận đã nhận tiền → người bán rút tin → admin ghi nhận đã hoàn ký quỹ. Không tràn ngang.

Đã sửa:
- Admin không được báo khi người bán chấp nhận ký quỹ, xin đổi tài khoản nhận tiền, hay rút tin đang giữ ký quỹ → nay có cảnh báo cho admin (cảnh báo ký quỹ ghi nội dung chuyển khoản KQ{số}).
- Người bán không được báo khi shop đã nhận hay đã hoàn ký quỹ → có thông báo trong hộp thư (vi/en, kèm số tiền) và email.
- Trong khung ký quỹ, người bán thấy số tài khoản đầy đủ của mình → nay che còn 4 số cuối; admin vẫn thấy đủ.
- Trong hộp thư, dòng "shop đã làm gì" hiện sau khối số tiền → nay hiện trước.
- Kịch bản QA thêm bước FORM: để gửi đúng biểu mẫu khi trang có nhiều nút "Gửi".

Cần Bobby quyết: không có mới.

## Vòng 3d · Hộp thư khách và ghi chú của shop trên tin đăng, 18/12

Đã chạy trên 6050 ở 390px: hộp thư khách (lọc "Đơn hàng", "Dịch vụ & Thẩm định") và kho hàng đối tác (tin #117 do người bán tự rút).

Đã sửa:
- Thông báo hoàn tiền không thuộc bộ lọc nào ngoài "Tất cả" và mang nhãn chung "Thông báo" → nay có nhãn "Hoàn tiền"; hoàn tiền đơn hàng nằm trong "Đơn hàng", hoàn tiền giữ hàng và cầm cố nằm trong "Dịch vụ & Thẩm định".
- Người bán tự rút tin #117, nhưng trang tin vẫn hiện khung "Shop cần bạn chỉnh sửa" với lý do của một lần shop ẩn tin trước đó → khung chỉ dựa vào bước gần nhất; tin bị shop ẩn có tiêu đề "Lý do shop ẩn tin" thay vì "Shop cần bạn chỉnh sửa". Lý do người bán gửi kèm khi tự ẩn không còn được lưu như lời của shop. Có thêm kiểm thử DB.

Cần Bobby quyết: không có mới.

## Vòng 3e · Huỷ đơn có cọc và hoàn tiền (khách và admin), 18/12

Luồng đã chạy trên 6050 ở 390px: khách yêu cầu huỷ đơn MU920 (đã cọc 580.000 ₫ từ giữ hàng #5) → admin thấy yêu cầu, chấp nhận và huỷ → khách gửi tài khoản nhận hoàn → yêu cầu #4 hiện ở Tài chính → Duyệt hoàn tiền. Không bấm chuyển tiền thật. Không tràn ngang.

Đã sửa:
- Khi khách đang yêu cầu huỷ, nút "Xác nhận đơn" đã bị khoá nhưng nút "Chuyển sang Đang giao" vẫn bấm được, nên nhân viên có thể giao một đơn khách muốn huỷ → nút bị khoá kèm dòng "Khách đang yêu cầu huỷ: xử lý yêu cầu huỷ trước.", và máy chủ cũng từ chối đổi trạng thái cho tới khi yêu cầu huỷ được chấp nhận hoặc từ chối. Có thêm kiểm thử DB.
- Khách gửi tài khoản nhận hoàn nhưng không ai được báo (cảnh báo cũ chỉ nói "khi có thì duyệt") → admin nhận cảnh báo "Khách đã gửi tài khoản nhận hoàn" với số tiền và việc cần làm. Có thêm kiểm thử DB.

Ghi nhận, chưa sửa: đơn MU920 tạo từ giữ hàng "nhận trực tiếp" nhưng thanh tiến trình của khách vẫn ghi "Đang vận chuyển / Đã giao", vì đơn từ giữ hàng không có cách giao hàng (cùng câu hỏi "đơn từ giữ hàng chưa vào luồng giao hàng" đã ghi).

Cần Bobby quyết: không có mới.

## Vòng 3f · Trả hàng sau khi nhận (khách và admin), 18/12

Luồng đã chạy trên 6050 ở 390px và 1280px: khách gửi yêu cầu hỗ trợ #80 cho đơn MU919 (lý do "Mô hình lỗi", kèm video và ảnh) → admin có cảnh báo → admin ghi nhận đã nhận hàng (tình trạng "Đã mở hộp") → khách thấy thông báo trong hộp thư (vi và en). Không tràn ngang.

Đã sửa:
- Mức hoàn tối đa khi nhận hàng trả lấy theo giá niêm yết của dòng hàng, chưa trừ giảm giá của đơn. Đơn MU919 khách trả 2.900.000 ₫ (giảm 322.222 ₫) nhưng ô "Đề xuất hoàn" điền sẵn và cho phép tới 3.222.222 ₫ → nay mức tối đa là phần khách thực trả cho số lượng trả lại (giảm giá chia theo giá trị từng dòng, như phần thỏa thuận hỗ trợ đang làm). Máy chủ cũng chặn số lớn hơn. Có thêm kiểm thử DB (tests/db/return-intake.test.ts).
- Khách không được báo khi shop nhận hàng trả hay từ chối yêu cầu trả hàng → có thông báo "Shop đã nhận hàng trả lại" (kèm số tiền shop đề xuất hoàn và ghi chú) hoặc "Yêu cầu trả hàng chưa được chấp nhận" (kèm lý do), trong hộp thư (mục Đơn hàng, vi/en) và email. Mỗi quyết định chỉ báo một lần.
- Thanh tiến trình đơn của khách: đơn giao xong mà không có mốc vận chuyển (MU919) vẫn để bước "Đang vận chuyển" như chưa qua → mọi bước trước bước hiện tại được đánh dấu đã qua.

Ghi nhận, chưa sửa: tests/db/support-resolutions.test.ts lỗi cả 5 ca ngay ở phần chuẩn bị, cùng gốc với loyalty.test.ts và partners.test.ts đã ghi (chính sách tích điểm mặc định được tự tạo, nên bước duyệt chính sách phiên bản 0 trong test bị từ chối). Chờ cùng quyết định đó.

Cần Bobby quyết: không có mới.

## Vòng 3g · Từ chối trả hàng và thỏa thuận hỗ trợ (khách và admin), 18/12

Luồng đã chạy trên 6050 ở 390px: admin từ chối yêu cầu #68 có ghi lý do → khách có thông báo kèm lý do. Với yêu cầu #80 (đơn MU919): admin đề xuất "Hoàn tiền một phần" → khách yêu cầu sửa → admin đề xuất lại (phiên bản 2) → khách thấy thông báo trong hộp thư và đồng ý → admin có cảnh báo "Khách đồng ý phương án đổi trả #80". Chưa ghi nhận hoàn tất (bước đó ghi khoản chi thật). Không tràn ngang.

Đã sửa:
- Khách không được báo khi shop đưa phương án hỗ trợ, dù phương án đó phải chờ khách đồng ý → có thông báo "Shop đề xuất phương án hỗ trợ, chờ bạn đồng ý" (kèm tên phương án và số tiền nếu có) cho mỗi phiên bản đề xuất, và "Phương án hỗ trợ đã hoàn tất" khi shop ghi nhận xong; trong hộp thư (mục Đơn hàng, vi/en) và email.
- Ô "Tiền hoàn" trong form đề xuất của admin để trống và không có mức tối đa → nay tự điền số shop đã đề xuất khi nhận hàng (hoặc toàn bộ tiền hàng khi chọn hoàn toàn bộ), có mức tối đa và dòng giải thích.
- Ở trang đơn của khách, yêu cầu đã được shop nhận hàng nhưng chưa có phương án vẫn chỉ hiện nhãn "Đang kiểm tra" → khi chưa có phương án, nhãn cho biết trạng thái của yêu cầu (chờ kiểm tra, đã nhận hàng, từ chối).
- Ô lọc trạng thái ở trang Trả hàng của admin không có tên cho trình đọc màn hình → có nhãn "Lọc theo trạng thái".

Ghi nhận, chưa sửa: khi khách bấm "Yêu cầu sửa phương án", khách không ghi được muốn sửa gì, nên shop phải liên hệ riêng (đã sửa ở vòng 3h).

Cần Bobby quyết: không có mới.

## Vòng 3h · Khách ghi điều muốn sửa trong phương án hỗ trợ, 18/12

Luồng đã chạy trên 6050 ở 390px: khách mở yêu cầu #80, ghi "Shop kiểm tra giúp phần khớp tay, nếu sửa được thì sửa thay vì hoàn tiền." rồi bấm "Yêu cầu sửa phương án" → admin có cảnh báo, mở #80 thấy dòng "Khách muốn sửa: …" trong lịch sử quyết định. Không tràn ngang.

Đã sửa:
- Khách yêu cầu sửa phương án mà không nói được muốn sửa gì → có ô "Bạn muốn shop sửa gì?" (không bắt buộc). Nội dung được lưu cùng quyết định và hiện trong lịch sử cho cả khách và shop. Cảnh báo cho admin chỉ báo là khách có ghi chú, không chép lời khách vào, vì nội dung cảnh báo được dựng thành email cho nhân viên và đường link trong đó thành nút bấm. Có thêm kiểm thử DB.
- Tiêu đề khung luôn là "Phương án xử lý đã thỏa thuận", kể cả khi shop mới đề xuất hoặc khách đang yêu cầu sửa → chỉ ghi "đã thỏa thuận" khi khách đã đồng ý; trước đó ghi "Phương án xử lý".

Ghi nhận, chưa sửa: email cảnh báo cho nhân viên (renderAdminAlertEmail) không thoát ký tự HTML và lấy đường link đầu tiên trong nội dung làm nút bấm. Hiện các cảnh báo tôi đã xem chỉ dùng chữ do hệ thống tạo, nhưng nếu sau này có lời của khách lọt vào thì có thể bị chèn link. Nên thoát HTML và chỉ nhận link của trang quản trị.

Cần Bobby quyết: không có mới.

## Vòng 3i · Email cảnh báo cho nhân viên an toàn với chữ khách gõ, 18/12

Kiểm tra từ ghi nhận ở vòng 3h: chữ khách gõ có đi vào cảnh báo admin ở nhiều chỗ, ví dụ tên người gửi form liên hệ (ai cũng gửi được, không cần đăng nhập), tên mô hình và ghi chú tình trạng trong thu mua và cầm cố, tên tin đăng của người bán.

Đã sửa:
- Email cảnh báo gửi nhân viên đưa nguyên chữ đó vào HTML, và lấy đường link đầu tiên trong nội dung làm nút bấm. Ví dụ một người gửi form liên hệ với tên chứa thẻ HTML hoặc link trang giả là có thể chèn vào email nhân viên → tiêu đề, nội dung và các dòng chi tiết được thoát HTML; chỉ link tới chính trang của shop mới thành nút bấm, link khác giữ nguyên dạng chữ. Có thêm kiểm thử (tests/unit/email-template.test.ts). Telegram đã thoát HTML từ trước nên không đổi.

Ghi nhận, chưa sửa: email thông báo chung cho khách (CommerceEmailService, mục 6) cũng đưa nguyên giá trị chi tiết vào HTML; hiện các giá trị đó do hệ thống hoặc nhân viên ghi, rủi ro thấp hơn.

Cần Bobby quyết: không có mới.

## Vòng 3j · Form liên hệ ở cả hai phía, 18/12

Đã thử: khách vãng lai gửi form /vi/contact (báo lỗi khi email sai và nội dung dưới 10 ký tự; gửi đúng thì hiện lời cảm ơn và lưu kèm chủ đề), admin mở tin ở /vi/admin/contacts và đánh dấu đã xử lý (200).

Đã sửa:
- Form liên hệ không cần đăng nhập và mỗi tin gửi cảnh báo tới mọi admin, nhưng chỉ chịu giới hạn chung 30 lần mỗi 15 phút → riêng /api/contact giới hạn 5 lần mỗi 15 phút cho mỗi địa chỉ IP (lần thứ 6 nhận 429). Đường dẫn có dấu / ở cuối cũng bị tính. Có thêm kiểm thử (tests/unit/contact-rate-limit.test.ts).
- Trang Tin nhắn liên hệ và trang Nhà cung cấp: ô lọc trạng thái không có tên cho trình đọc màn hình, ô tìm kiếm chỉ có chữ gợi ý → thêm nhãn. Quét thêm các trang danh sách admin khác (trả hàng, khách hàng, thu mua, cầm cố, giữ hàng, đối tác, tài chính, sản phẩm, khách thân thiết) không thấy điều khiển thiếu tên.

Cần Bobby quyết: không có mới.

## Vòng 3k · Email thông báo cho khách đọc được, 18/12

Kiểm tra từ ghi nhận ở vòng 3i: email chung gửi khách (CommerceEmailService) khi thông báo không có email riêng.

Đã sửa:
- Khi shop nhận cọc giữ mẫu (reservation_confirmed), email chỉ ghi "Đơn giữ hàng #6 có cập nhật", mất tên mô hình, số đã trả, số còn lại và hạn chót → email lấy đúng tiêu đề như hộp thư trên web ("Shop đã nhận cọc và đang giữ mẫu cho bạn") và có đủ các dòng đó.
- Email chung in thẳng tên khoá kỹ thuật ("confirmed Paid Vnd", "return Id", "outcome: partial_refund") và số tiền chưa định dạng → chỉ hiện các dòng có tên tiếng Việt (mã đơn, mô hình, số tiền, đã trả, còn phải trả, hạn chót, lý do, nội dung…), tiền dạng "870.000 ₫", giờ theo giờ Việt Nam.
- Email cầm cố quá hạn ghi mã nội bộ "(DUE_GRACE)", "(OVERDUE_REVIEW)" và lặp dòng mã hợp đồng, dòng giai đoạn → chữ thường ngày, mỗi dòng một lần. Email nhắc hạn giữ hàng cũng hết lặp dòng mã.
- Tên khách, mã voucher, lý do, tên mô hình và chữ nhân viên ghi được thoát HTML trước khi vào email.
- Có thêm kiểm thử (tests/unit/commerce-email.test.ts). Đã thử trên bản demo bằng mã đã build với một thông báo giữ hàng thật.

Ghi nhận: email chung chỉ chạy khi có cấu hình SMTP (SMTP_HOST), nên bản demo không tự gửi; tôi dựng email trực tiếp từ thông báo để kiểm tra.

Cần Bobby quyết: không có mới.

## Vòng 3l · Nhập lại kho hàng trả và ô tên ngân hàng, 18/12

Đã thử: admin mở yêu cầu trả hàng #80 (đã nhận hàng, tình trạng "đã mở hộp, có thể bán") và nhập lại kho. Hộp xác nhận ghi rõ số lượng và tên mô hình, PUT 200, tồn kho CD-02 từ 6 lên 7, dòng hàng hiện "Đã nhập lại kho 18/12/2026" và nút biến mất. Có ghi phiếu nhập (nguồn: trả hàng). Không thấy lỗi.

Đã sửa:
- Các ô người dùng tự gõ tên ngân hàng nhận tiền (đơn đăng ký đối tác, yêu cầu đổi tài khoản của đối tác, tài khoản nhận tiền dư khi thanh lý hàng cầm) không gợi ý gì, nên cùng một ngân hàng có thể ghi nhiều kiểu và nhân viên khó đối chiếu khi chuyển tiền → ô vẫn cho gõ tự do nhưng gợi ý 48 ngân hàng Việt Nam theo đúng tên dùng ở form hoàn tiền. Ô số tài khoản mở bàn phím số trên điện thoại.

Ghi nhận: hàng trả "đã mở hộp" được nhập vào cùng kho với hàng mới nguyên hộp, bán cùng giá. Nếu Bobby muốn bán riêng hàng mở hộp thì cần quyết cách làm.

Cần Bobby quyết: hàng trả về đã mở hộp có nhập chung kho hàng mới, cùng giá, hay tách riêng?

## Vòng 3m · Báo hàng có lại, cả hai phía, 18/12

Đã thử trên bản demo tình trạng (mu_condition_demo): khách bật "Nhận thông báo khi có hàng" cho mẫu #8 đang hết hàng (200, có thông báo xác nhận). Admin nhập kho 2 cái qua trang Nhập kho, ba bước, POST 201. Ngay sau đó khách có thông báo "Mô hình đã lưu có hàng" trong hộp thư, email được xếp hàng gửi, và đăng ký tự tắt. Không thấy lỗi trong luồng.

Đã sửa:
- Lệnh quét toàn bộ đăng ký báo hàng của cả shop (/api/notifications/restocks/run) không kiểm tra quyền, nên khách nào đã đăng nhập cũng chạy được → chỉ admin chạy được, khách nhận 403. Việc quét định kỳ vẫn chạy như cũ. Có thêm kiểm thử (tests/unit/restock-run-admin.test.ts).
- Email báo hàng có lại đưa nguyên tên sản phẩm và địa chỉ ảnh vào HTML, và ảnh tải lên lưu dạng đường dẫn trong shop (/uploads/...) nên trong email ảnh bị vỡ → tên và địa chỉ được thoát HTML, ảnh tải lên có đủ địa chỉ trang shop, địa chỉ ảnh không phải web thì bỏ. Có thêm kiểm thử.
- Trang Nhập kho: ô số lượng và giá nhập không có tên cho trình đọc màn hình → thêm nhãn theo từng dòng.

Ghi nhận: bản demo có 5 sản phẩm cùng tên "CD-01B - Azure Dragon / Black Dragon (Nemesis Black)", chỉ khác SKU. Ô chọn sản phẩm khi nhập kho có hiện SKU và tồn kho nên vẫn chọn đúng, nhưng email báo hàng chỉ ghi tên nên khách không biết là bản nào. Đây là dữ liệu demo; nếu cửa hàng thật có nhiều bản cùng tên thì nên đặt tên khác nhau.

Cần Bobby quyết: không có mới.

## Vòng 3n · Đánh giá sản phẩm và điểm thưởng, 18/12

Đã thử trên bản demo chính: khách qa.customer đánh giá mẫu CD-02 đã nhận, tải lên 1 ảnh thật (201) và gửi kèm thêm 2 địa chỉ ảnh giả. Đánh giá chỉ lưu ảnh thật, khách được +40 điểm (mức có ảnh), admin nhận thông báo "Đánh giá mới" ghi đúng 1 ảnh/video, trang sản phẩm hiện đánh giá, ảnh tải được, không tràn ngang trên điện thoại.

Đã sửa:
- Khi gửi đánh giá, máy chủ nhận mọi địa chỉ ảnh/video khách gửi lên mà không kiểm tra. Khách có thể gắn ảnh từ trang web bất kỳ lên trang sản phẩm công khai, và chỉ cần một địa chỉ giả là được thưởng điểm mức "có ảnh" mà không tải gì → chỉ giữ ảnh/video thật sự đã tải lên qua mục đánh giá của shop (đúng thư mục, đúng loại file, file có trên máy chủ), loại ảnh/video lấy theo file chứ không theo lời khách, tối đa 6 file, bỏ trùng. Có thêm kiểm thử (tests/unit/review-media.test.ts); kiểm thử điểm thưởng trên Postgres giờ tạo file ảnh mẫu thật.
- Trang sản phẩm: chữ "Đã mua hàng" luôn tiếng Việt kể cả trang tiếng Anh → theo ngôn ngữ ("Verified buyer"). Ảnh của khách lấy tên file làm chú thích (ví dụ IMG_1234.jpg) và nút xem video không có tên → mỗi nút có tên "Xem ảnh của người mua 1". Khung xem ảnh lớn giờ là hộp thoại, mở lên thì nút Đóng được chọn sẵn, bấm Esc để đóng và quay lại đúng ảnh vừa bấm; chữ trong khung theo ngôn ngữ.

Cần Bobby quyết: admin chưa có trang xem và ẩn đánh giá (ví dụ đánh giá có lời lẽ không phù hợp hoặc ảnh sai), hiện chỉ có thông báo khi có đánh giá mới. Làm trang này cần thêm một cột vào bảng đánh giá. Bobby có muốn làm không? Nếu có: khi ẩn một đánh giá thì khách vẫn giữ điểm đã nhận, hay bị trừ lại?

## Vòng 3o · Thông báo lỗi còn tiếng Anh, 18/12

Máy chủ dịch thông báo lỗi sang tiếng Việt qua một bảng tra (MessagesVi.ts), lập ngày 3/12. Tôi quét toàn bộ mã: 492 thông báo lỗi viết bằng tiếng Anh, 24 câu chưa có trong bảng nên người dùng thấy nguyên tiếng Anh.

Đã sửa:
- Thêm tiếng Việt cho cả 24 câu. Phía khách: chọn tỉnh/thành và phường/xã khi nhập địa chỉ giao hàng, "hiện chưa có mã ưu đãi thành viên". Phía admin: điều chỉnh tồn kho (lý do, số lượng, tồn kho vừa thay đổi, tin đăng đối tác), đóng gói và vận đơn, cầm cố (trả nợ hay chi tiền dư), duyệt chính sách bán hàng, hoàn tiền, tiền bảo đảm đối tác. "request key không hợp lệ" (nửa Anh nửa Việt) thành "Mã yêu cầu không hợp lệ. Hãy tải lại trang và thử lại."
- Câu "Enter the counted quantity…" ghép nhãn tiếng Anh vào giữa câu nên không dịch được → tách thành hai câu cố định.
- Thêm kiểm thử quét mã (tests/unit/messages-vi-coverage.test.ts): từ nay thông báo lỗi tiếng Anh mới nào chưa có tiếng Việt sẽ làm kiểm thử báo lỗi, kèm tên file và dòng.

Đã thử trên bản demo tình trạng: admin điều chỉnh tồn kho mẫu #8 với số âm thì thấy "Nhập số lượng đếm được là số nguyên từ 0 đến 100000.", với tồn kho cũ thì thấy "Tồn kho của DEMO-COND-02-3 vừa thay đổi. Hãy tải lại trước khi ghi điều chỉnh." Không có gì bị ghi.

Cần Bobby quyết: không có mới.

## Vòng 3p · Mã giảm giá lệch giờ, 18/12

Đã thử trên bản demo tình trạng, trình duyệt đặt giờ Việt Nam: admin tạo mã giảm 5% từ 18/12 đến 20/12 trên trang Khuyến mãi. Mã được lưu bắt đầu lúc 7:00 sáng 18/12 (không phải 0:00) và hết hạn lúc 6:59 sáng 21/12 (không phải 23:59 ngày 20/12). Mở mã ra rồi bấm Lưu mà không sửa gì: giờ bắt đầu lùi thành 14:00 và hạn dùng thành 22/12. Mỗi lần lưu lại, mã bắt đầu muộn thêm 7 giờ và dùng được thêm 1 ngày.

Nguyên nhân: trang gửi ngày giờ không kèm múi giờ, máy chủ chạy giờ UTC (Dockerfile không đặt múi giờ) nên đọc thành giờ UTC, tức trễ 7 tiếng so với giờ Việt Nam.

Đã sửa:
- Trang Khuyến mãi gửi ngày giờ theo giờ của người nhập (kèm múi giờ). Đã thử lại: mã mới bắt đầu 0:00 18/12, hết hạn 23:59:59 20/12, lưu lại hai lần vẫn giữ nguyên.
- Cầm cố, mục ghi nhận thông báo cho khách (ngày gửi thông báo, ngày sớm nhất được xử lý tài sản) có cùng lỗi: nhập giờ vừa gửi xong sẽ bị báo "ở tương lai" trong 7 tiếng đầu. Đã sửa cùng cách.
- Thêm kiểm thử cho phần chuyển ngày giờ (tests/unit/date-values.test.ts). Các trang khác có ô ngày giờ (chiến dịch giảm giá, gia hạn cầm cố) đã gửi đúng từ trước.
- Phía khách: kiểm tra mã khi thanh toán vẫn đúng (gõ chữ thường được, mã không tồn tại báo "Mã giảm giá không tồn tại."). Hai mã thử đã xóa.

Cần Bobby quyết: các mã giảm giá đã tạo trên trang Khuyến mãi trước bản sửa này (nếu máy chủ thật chạy giờ UTC) đang bắt đầu lúc 7:00 sáng và hết hạn lúc 6:59 sáng hôm sau ngày hết hạn; mã nào đã được mở ra lưu lại thì lệch nhiều hơn. Bobby có muốn rà lại ngày của các mã đang chạy không? Tôi không tự sửa dữ liệu mã trên máy chủ thật.

## Vòng 3q · Trang không tìm thấy (404) theo ngôn ngữ, 18/12

Quét chữ tiếng Việt còn sót trên các trang tiếng Anh của khách (giỏ hàng, đơn hàng, điểm thưởng, thông báo, yêu thích). Trang báo "không tìm thấy" luôn hiện tiếng Việt, kể cả khi khách đang xem bản tiếng Anh, và tab trình duyệt vẫn mang tiêu đề trang chủ.

Đã sửa: trang 404 theo ngôn ngữ đang xem ("Page not found", "Back to home", "Browse models" trên bản tiếng Anh), tiêu đề tab là "Không tìm thấy trang | Model Universe". Đã thử /en/no-such-page, /vi/no-such-page và đường dẫn không có ngôn ngữ: đều trả 404 với đúng chữ.

Ghi nhận, chưa sửa: nội dung thông báo trong hộp thư và lý do cộng/trừ điểm được lưu sẵn bằng tiếng Việt lúc tạo, nên trên bản tiếng Anh vẫn là tiếng Việt. Một phần là ghi chú admin tự gõ, nên giữ nguyên là hợp lý.

Cần Bobby quyết: không có mới.

## Vòng 3r (18/12): giỏ hàng phía khách, dò quyền truy cập dữ liệu người khác

- Dò quyền (khách qa.customer xem/sửa dữ liệu của người khác): đơn hàng, thanh toán, theo dõi, trả hàng, bằng chứng, ký gửi, phiên thanh toán, thông báo đã đọc, yêu cầu hoàn tiền, quyết định trả hàng. Tất cả đều chặn (404 hoặc 403), không có lỗ hổng.
- API báo giá giỏ: số lượng 0, âm, lẻ, quá lớn, trùng dòng, sản phẩm không còn, phí ship âm hay chữ: đều xử lý đúng (bỏ dòng sai, gộp dòng trùng, chặn tối đa 999, bỏ qua phí ship do khách gửi).
- Sửa: khi giỏ có mô hình không đủ hàng hoặc không còn bán, dòng "Tổng (11 món)" ghi cả những món không được tính tiền, trong khi số tiền chỉ tính món hợp lệ. Nay số món ở phần tóm tắt và thanh tổng trên điện thoại chỉ đếm món được tính tiền, và tổng tiền của dòng bị loại được gạch ngang.
- Sửa: nút tăng, giảm, xóa và ô số lượng trong giỏ nay đọc kèm tên mô hình ("Xóa CD-02 … khỏi giỏ"), để người dùng trình đọc màn hình biết đang thao tác món nào. Cập nhật e2e store-workspaces theo tên mới.
- Kiểm: type-check, 1175 unit test, build; xem lại /vi/cart 390 và /en/cart 1280 với giỏ có món vượt tồn kho và món đã bị xóa, không tràn ngang.

## Vòng 3s (18/12): tìm kiếm phía admin không phân biệt dấu

- Phát hiện: ở Bán trực tiếp, ô tìm khách gõ "tang thao" hoặc gõ đúng tên như hiển thị "Tăng Thảo Trang" đều không ra khách (chỉ so từng trường tên riêng và phải đúng dấu). Ô tìm mô hình gõ "bach ho" không ra "Bạch Hổ". Danh sách đơn gõ "%" lại ra toàn bộ đơn.
- Sửa: thêm FoldedSearch (src/shared/server/utils) so khớp không dấu, không phân biệt hoa thường, theo cả hai thứ tự họ tên; ký tự % và _ được tìm đúng nghĩa đen. Áp dụng cho: tìm khách và mô hình ở Bán trực tiếp, danh sách khách hàng admin, tìm đơn theo tên người nhận. Số điện thoại gõ có dấu cách hoặc dấu chấm vẫn tìm được.
- Không cần thêm extension Postgres (dùng translate), chạy được trên mọi phiên bản.
- Test: unit folded-search (3), DB folded-search (3) cùng admin-list-overviews và direct-sales đều qua; 1178 unit test; type-check; build. Kiểm trên demo 6050: "tang thao", "Tăng Thảo Trang" ra đúng khách; "bach ho" ra CD-02; "%" ra 0 đơn.

## Vòng 3t (18/12): mã giảm giá trong giỏ (khách đã đăng nhập)

- Kiểm báo giá với các mã: WELCOME10 (cả chữ thường, có dấu cách), mã chưa đến ngày, hết hạn, tạm dừng, hết lượt, không tồn tại, mã giảm giá nhập vào ô freeship, mã là số: đều báo đúng bằng tiếng Việt và tính đúng tiền.
- Sửa: khi khách đã dùng một mã khác tiết kiệm bằng hoặc hơn mã thành viên (ví dụ WELCOME10 10%), giỏ vẫn nhắc "Chọn mã thành viên để tiết kiệm 266.667 ₫" dù đổi sang cũng không rẻ hơn (mỗi đơn chỉ một mã chính). Nay chỉ nhắc khi mã thành viên thật sự tiết kiệm hơn mã đang dùng.
- Sửa: nút "Chi tiết" của từng voucher trong hộp chọn voucher nay đọc kèm mã ("Chi tiết: MEMBER-29").
- Ghi nhận, chưa sửa: nút phóng to/thu nhỏ bản đồ địa chỉ vẫn ghi "Zoom in/Zoom out" tiếng Anh (mặc định của thư viện bản đồ).
- Kiểm: type-check, 1178 unit test, build; xem lại giỏ 390 khi dùng WELCOME10 và khi chưa đăng nhập (vẫn nhắc đăng nhập để có giá thành viên).

## Vòng 3u (18/12): bản đồ địa chỉ theo ngôn ngữ trang

- Sửa: bản đồ chọn địa chỉ giao hàng (giỏ hàng, sổ địa chỉ) có nút "Zoom in/Zoom out" tiếng Anh trên trang tiếng Việt. Nay các nút, ghim vị trí và nút nguồn bản đồ theo ngôn ngữ trang ("Phóng to", "Thu nhỏ"…).
- Kiểm: type-check, 1178 unit test, build; /vi/cart và /en/cart 390 khi đã đăng nhập.

## Vòng 3v (18/12): Bán trực tiếp phía admin

- Trang admin tiếng Anh /en/admin: chữ hiển thị theo tiếng Anh, còn nhãn cho trình đọc màn hình vẫn tiếng Việt vì khu admin đặt lang="vi" (dùng tiếng Việt theo thiết kế). Không đổi.
- Sửa: lỗi "quá dài" của form Bán trực tiếp hiện tên kỹ thuật ("recipientName: tối đa 150 ký tự."). Nay ghi tên trường như trên form ("Tên người nhận: tối đa 150 ký tự."). Form đã chặn độ dài, nên lỗi này chủ yếu gặp khi gọi qua trợ lý hoặc API. Thêm unit test.

## Vòng 3w (2026-12-18): nút sao chép
- Lỗi: nhiều nút "Sao chép" (hộp chuyển khoản của đơn, QR thanh toán, mã vận đơn, mã chuyển khoản ở trang cảm ơn, mã quà điểm thưởng, số điện thoại và địa chỉ ở trang đơn admin) không báo gì khi trình duyệt từ chối clipboard. Khách tưởng đã chép rồi dán nội dung cũ vào app ngân hàng. Hộp chuyển khoản của đơn còn chép số tiền dạng "2.400.000 ₫", app ngân hàng không nhận.
- Sửa: hàm chung `copyText` báo "Đã sao chép …" khi được, "Không sao chép được … Hãy chọn và sao chép thủ công." khi không; số tiền chép dạng chữ số trần; nút admin có tên riêng ("Sao chép số điện thoại", "Sao chép địa chỉ").
- Kiểm tra: type-check, lint, 1179 unit test, build; trên 6051 đơn #1: có quyền clipboard thì chép đúng "0901234567" và địa chỉ kèm thông báo; không có quyền thì hiện thông báo lỗi.

## Vòng 3x (2026-12-18): xử lý đơn bán trực tiếp phía admin
- Đã test trên 6051 (đơn #1, #2, bán qua chat, giao tận nơi, thu khi giao): Đang chuẩn bị → Đang giao → Đã giao → ghi nhận tiền COD. Hộp xác nhận, thông báo và trạng thái thanh toán đều đúng.
- Lỗi: sau khi đã ghi nhận tiền COD, dòng thông tin đơn vẫn ghi "Chưa thu tiền · thu khi giao". Sửa: hiện "Thu khi giao · đã thu tiền" khi đơn đã thanh toán.
- Lỗi: nhập sai số tiền COD chỉ báo "phải bằng đúng tiền COD còn phải thu" mà không nói là bao nhiêu. Sửa: báo "Xác nhận đã nhận đúng số tiền còn lại 333.333 VND." (dùng lại câu đã có ở luồng giao hàng).
- Kiểm tra: type-check, 1179 unit test, build, chạy lại luồng trên đơn #2.

## Vòng 3y (2026-12-18): hủy đơn, hai phía
- Đã test trên 6050 với qa.customer (đơn #921–#923, bán qua chat, thu khi giao): khách tự hủy đơn chưa thanh toán (hủy ngay, hoàn lại tồn kho, admin thấy lý do); cửa hàng hủy đơn với lý do và ghi chú (khách thấy "bị huỷ bởi cửa hàng", có thông báo trong tài khoản).
- Lỗi: tiến trình đơn COD phía khách có bước "Đã thanh toán" trước "Đang vận chuyển", dù khách trả tiền khi nhận hàng. Sửa: đơn COD không trả trước bỏ bước này; dòng thanh toán bên dưới vẫn ghi đã thu hay chưa.
- Lỗi: trang đơn admin ghi "Đơn đã bị huỷ bởi bạn" khi khách hủy (câu viết cho khách). Sửa: phía admin ghi "bởi khách hàng".
- Lỗi: đơn đã hủy vẫn hiện "Xác nhận giao hàng không đồng nghĩa với cửa hàng đã nhận tiền COD." Sửa: ẩn khi đơn đã hủy.
- Lỗi: câu lưu ý khi cửa hàng hủy đơn "Hủy và tiền đã trả được xem xét…" khó hiểu. Sửa thành "Tiền khách đã trả (nếu có) được đối soát rồi hoàn qua bước duyệt hoàn tiền; tiền cọc không bị tự động giữ lại."
- Cải tiến: ghi chú hủy của cửa hàng hiện cho khách, nên hộp hủy giờ ghi rõ "Khách hàng sẽ thấy ghi chú này trong đơn của họ."
- Kiểm tra: type-check, 1179 unit test, build, chạy lại luồng.

## Vòng 3z (2026-12-18): yêu cầu hủy đơn đã trả và hoàn tiền
- Đã test trên 6050 (đơn #924, khách qa.customer, chuyển khoản đã kiểm tra): khách gửi yêu cầu hủy; admin từ chối kèm lý do (khách thấy lý do, gửi lại được); khách gửi lại; admin chấp nhận; khách nhập tài khoản nhận hoàn (yêu cầu #5, chờ duyệt). Mọi bước đúng.
- Lỗi: máy chủ nhận mọi giá trị ngân hàng và số tài khoản khi lập yêu cầu hoàn tiền (ví dụ "Vietcombank", "abc12"). payOS chỉ chuyển được tới mã BIN 6 số và số tài khoản toàn chữ số, nên lỗi chỉ lộ ra khi Tài chính bấm chuyển. Sửa: từ chối ngay khi lập yêu cầu ("Hãy chọn ngân hàng nhận trong danh sách.", "Số tài khoản nhận phải gồm 4 đến 34 chữ số."). Riêng tiền dư thanh lý cầm cố giữ nguyên vì tài khoản theo biên bản khách đã ký. Đã cập nhật dữ liệu mẫu trong các DB test và thêm 2 ca kiểm tra.
- Kiểm tra: type-check, 1179 unit test, 77 DB test liên quan, build, gọi thử API.
- Phát hiện (chưa sửa, có sẵn trước vòng này): tests/db/loyalty.test.ts lỗi 5/13. Nguyên nhân: commit 5ae46fb (bobbibao, 13/12) thêm "Chính sách mặc định" trong LoyaltyService, nên đơn đã giao vẫn được cộng điểm khi chưa có chính sách tích điểm được duyệt; test vẫn giữ quy tắc cũ "chưa duyệt chính sách thì không cộng điểm". Đây là quyết định sản phẩm, tôi không tự sửa test hay code (xem câu hỏi bên dưới).

### Cần Bobby quyết (vòng 3z)
- Tích điểm khi chưa duyệt chính sách: giữ "Chính sách mặc định" (đơn giao xong là cộng điểm ngay) và cập nhật test cho khớp, hay quay lại quy tắc cũ (chỉ cộng điểm sau khi chính sách được duyệt, đơn cũ cộng qua bước bù điểm của admin)?

## Vòng 4a (2026-12-18): trả hàng và hỗ trợ sau khi giao, hai phía
- Đã test trên 6050 (đơn #925 giao xong, khách qa.customer): khách gửi yêu cầu hỗ trợ #81 (chọn số lượng, lý do, ảnh và video mở hàng, ghi chú); admin xem được ảnh và video, đề xuất "Sửa chữa" (bản 1); khách yêu cầu sửa kèm ghi chú; admin đề xuất "Hoàn tiền một phần" 200.000 ₫ (bản 2); khách đồng ý. Chưa ghi nhận hoàn tất vì bước đó ghi một khoản chi.
- Lỗi và sửa:
  - Nhãn trạng thái của đơn trong "Đơn hàng của bạn" luôn là "Trả hàng: chờ shop kiểm tra", kể cả khi cửa hàng đã gửi phương án và đang chờ khách. Giờ nhãn theo đúng bước: "chờ bạn phản hồi phương án", "đã thống nhất phương án", "đã xử lý xong", và đổi ngay sau khi khách gửi yêu cầu hoặc trả lời, không cần tải lại trang.
  - Phương án sửa chữa (không có tiền) vẫn nhắc khách "Kiểm tra số tiền…". Giờ là "Đọc kỹ nội dung và phiên bản đề xuất trước khi đồng ý."
  - Phía admin, khi khách yêu cầu sửa, dòng trạng thái ghi "Đang yêu cầu phương án mới" (không rõ ai yêu cầu). Giờ là "Khách yêu cầu phương án mới"; phía khách là "Chờ cửa hàng gửi phương án mới". Cột danh sách đổi tên từ "Phương án xử lý đã thỏa thuận" thành "Phương án xử lý" vì cột hiện mọi bước, không chỉ khi đã thỏa thuận.
  - Form gửi yêu cầu: tệp tải nhầm không bỏ ra được (chỉ có cách đóng form làm lại). Thêm nút "Xóa" cho từng tệp. Thông báo lỗi cũ (ví dụ "Vui lòng tải lên video…") còn nằm đó sau khi đã sửa; giờ tự mất khi khách thay đổi, và được đọc cho trình đọc màn hình.
- Kiểm tra: type-check, lint, 1179 unit test, build, chạy lại cả luồng trên trình duyệt (đơn #925, #926).
- Ghi nhận, chưa sửa: khách không xem lại được ảnh, video và ghi chú mình đã gửi trong chi tiết yêu cầu; cột "Khoản hoàn dự kiến" ở danh sách admin vẫn trống khi phương án hoàn tiền đã được đồng ý (cột chỉ lấy số đề xuất lúc nhận hàng).
