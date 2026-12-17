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

## Cần Bobby quyết
- (chưa có)
