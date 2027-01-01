import { receivingAccount } from '#platform/config/receiving-account.js';
import { checkOf, empty, type ICheck, notice, ok, wrong } from '../check.js';

const PASSWORD_HINT = 'mật khẩu chỉ được có chữ và số (openssl rand -hex 24)';
const KEY_HINT = 'cần 32 byte ngẫu nhiên dạng base64 (openssl rand -base64 32)';
const URL_HINT = 'cần địa chỉ đầy đủ, bắt đầu bằng https://';
/** Clearer than what the schema says. */
const HINTS: Readonly<Record<string, string>> = {
  DATABASE_URL: `POSTGRES_PASSWORD: ${PASSWORD_HINT}`,
  REDIS_URL: `REDIS_PASSWORD: ${PASSWORD_HINT}`,
  SHOP_PUBLIC_URL: `SHOP_PUBLIC_URL ${URL_HINT}`,
  ADMIN_PUBLIC_URL: `ADMIN_PUBLIC_URL ${URL_HINT}`,
  MEDIA_PUBLIC_URL: `MEDIA_PUBLIC_URL ${URL_HINT}`,
  R2_ENDPOINT: `R2_ENDPOINT ${URL_HINT}`,
  SECOND_FACTOR_KEY: `SECOND_FACTOR_KEY ${KEY_HINT}`,
  CART_QUOTE_KEY: `CART_QUOTE_KEY ${KEY_HINT}`,
  CONNECTIONS_KEY: `CONNECTIONS_KEY ${KEY_HINT}`,
  BANK_EVENT_SIGNING_SECRET: 'BANK_EVENT_SIGNING_SECRET cần ít nhất 32 ký tự',
};

export const formCheck: ICheck = {
  title: 'Dạng của các giá trị',
  advice: 'sửa trong infra/.env.platform.',
  run: ({ wrong: mistakes, halfFilled }) => {
    const problems = [
      ...[...mistakes].map(([name, reason]) => HINTS[name] ?? `${name}: ${reason}`),
      ...halfFilled.map((name) => `nhóm của ${name} phải điền đủ hoặc bỏ trống cả nhóm`),
    ];
    return Promise.resolve(
      problems.length === 0
        ? ok('Máy chủ đọc được mọi giá trị trong infra/.env.platform.')
        : wrong(`Máy chủ sẽ không chạy: ${problems.join('; ')}.`, 'sửa trong infra/.env.platform.'),
    );
  },
};

const isLocal = (url: string): boolean =>
  /^(localhost|.+\.localhost|127\..+|\[::1\]|0\.0\.0\.0)$/.test(new URL(url).hostname);

export const testOnlyCheck: ICheck = {
  title: 'Cài đặt chỉ dành cho bản thử',
  advice: 'sửa trong infra/.env.platform.',
  run: ({ settings: { DISABLE_BACKGROUND_JOBS: hasNoJobs, SHOP_PUBLIC_URL: shopUrl } }) => {
    const problems = [
      ...(hasNoJobs
        ? ['DISABLE_BACKGROUND_JOBS=true tắt email, thông báo và mọi việc chạy định kỳ (đổi thành false)']
        : []),
      ...(shopUrl && isLocal(shopUrl)
        ? ['SHOP_PUBLIC_URL là localhost nên khách không mở được liên kết nào (đổi thành tên miền thật)']
        : []),
    ];
    return Promise.resolve(
      problems.length === 0
        ? ok('Không còn cài đặt nào của bản thử.')
        : wrong(`${problems.join('; ')}.`, 'sửa trong infra/.env.platform trước khi mở shop.'),
    );
  },
};

export const ownerCheck = checkOf({
  title: 'Tài khoản chủ shop',
  advice: 'điền ADMIN_EMAIL và ADMIN_PASSWORD.',
  needs: ['ADMIN_EMAIL'],
  whenEmpty: () => wrong('ADMIN_EMAIL để trống nên shop không có chủ.', 'điền ADMIN_EMAIL và ADMIN_PASSWORD.'),
  run: ({ ADMIN_PASSWORD: password }) =>
    password
      ? ok('Đã có email và mật khẩu đầu tiên của chủ shop.')
      : notice(
          'ADMIN_PASSWORD để trống. Máy đã có tài khoản quản trị thì không cần nữa.',
          'nếu là máy mới, điền ADMIN_PASSWORD, vì không có nó thì không ai đăng nhập được.',
        ),
});

export const bankAccountCheck = checkOf({
  title: 'Tài khoản ngân hàng nhận chuyển khoản tay',
  advice: 'kiểm tra ba dòng SHOP_BANK_*.',
  needs: ['SHOP_BANK_NAME', 'SHOP_BANK_ACCOUNT', 'SHOP_BANK_HOLDER'],
  whenEmpty: () => empty('Khách không thấy số tài khoản để chuyển tay; shop phải tự nhắn cho khách.'),
  run: (given) =>
    receivingAccount(given)
      ? ok('Đã điền đủ; hãy tự đọc lại số tài khoản và tên chủ tài khoản một lần nữa.')
      : wrong('Đây là tài khoản mẫu (có chữ "demo") nên shop không hiện cho khách.', 'điền tài khoản thật.'),
});
