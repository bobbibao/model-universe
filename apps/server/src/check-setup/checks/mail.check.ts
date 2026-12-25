import { SmtpMailer } from '#platform/mail/smtp.mailer.js';
import { checkOf, empty, ok, wrong } from '../check.js';
import { configOf } from '../config-of.js';

const ADVICE =
  'kiểm tra SMTP_HOST, SMTP_PORT (465 hoặc 587), tên đăng nhập và mật khẩu; Gmail cần mật khẩu ứng dụng, không phải mật khẩu thường.';

export const mailCheck = checkOf({
  title: 'Hộp thư chung (SMTP)',
  advice: ADVICE,
  needs: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
  whenEmpty: () => empty('Shop không gửi được email nào, kể cả mã đăng ký và liên kết đặt lại mật khẩu.'),
  run: async (given) => {
    await new SmtpMailer(configOf(given)).verify('general');
    return ok('Đăng nhập được; chưa gửi email nào.');
  },
});

export const ordersMailCheck = checkOf({
  title: 'Hộp thư đơn hàng (SMTP)',
  advice: ADVICE,
  needs: ['SMTP_ORDERS_USER', 'SMTP_ORDERS_PASS'],
  whenEmpty: () => empty('Email về đơn hàng gửi từ hộp thư chung.'),
  run: async (given) => {
    if (!given.SMTP_HOST) return wrong('Có hộp thư đơn hàng nhưng SMTP_HOST để trống.', 'điền SMTP_HOST.');
    await new SmtpMailer(configOf(given)).verify('orders');
    return ok('Đăng nhập được; chưa gửi email nào.');
  },
});
