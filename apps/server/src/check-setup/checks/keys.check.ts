import type { Env } from '#platform/config/env.schema.js';
import { checkOf, empty, ok, wrong } from '../check.js';

const MIN_SECRET_LENGTH = 32;

/** `null` when no two of them are the same. */
const findRepeated = (keys: Readonly<Partial<Record<keyof Env, string>>>): string | null => {
  const names = Object.entries(keys);
  const repeated = names.filter(([name, value]) => names.some(([other, same]) => other !== name && same === value));
  return repeated.length === 0 ? null : repeated.map(([name]) => name).join(', ');
};

const SHOP_KEYS_ADVICE = 'tạo từng khóa bằng openssl rand -base64 32 và cất một bản SECOND_FACTOR_KEY ngoài máy chủ.';

export const shopKeysCheck = checkOf({
  title: 'Khóa bảo mật của shop',
  advice: SHOP_KEYS_ADVICE,
  needs: ['SECOND_FACTOR_KEY', 'CART_QUOTE_KEY'],
  whenEmpty: () =>
    wrong(
      'SECOND_FACTOR_KEY và CART_QUOTE_KEY để trống: không nhân viên nào đăng nhập được, và giá trong giỏ mất mỗi lần khởi động lại.',
      SHOP_KEYS_ADVICE,
    ),
  run: ({ SECOND_FACTOR_KEY, CART_QUOTE_KEY }) =>
    findRepeated({ SECOND_FACTOR_KEY, CART_QUOTE_KEY })
      ? wrong('SECOND_FACTOR_KEY và CART_QUOTE_KEY giống nhau.', SHOP_KEYS_ADVICE)
      : ok('Hai khóa đủ dài và khác nhau. Nhớ cất một bản SECOND_FACTOR_KEY ngoài máy chủ.'),
});

const CONNECTIONS_KEY_ADVICE = 'tạo khóa bằng openssl rand -base64 32, khác các khóa còn lại.';

export const connectionsKeyCheck = checkOf({
  title: 'Khóa để kết nối Claude và ChatGPT',
  advice: CONNECTIONS_KEY_ADVICE,
  needs: ['CONNECTIONS_KEY'],
  whenEmpty: () => empty('CONNECTIONS_KEY để trống nên không kết nối được Claude và ChatGPT.'),
  run: ({ CONNECTIONS_KEY, SECOND_FACTOR_KEY = '', CART_QUOTE_KEY = '' }) =>
    [SECOND_FACTOR_KEY, CART_QUOTE_KEY].includes(CONNECTIONS_KEY)
      ? wrong('CONNECTIONS_KEY giống một khóa khác của shop.', CONNECTIONS_KEY_ADVICE)
      : ok('Đã có khóa riêng. Kết nối vẫn tắt cho đến khi chủ shop bật ở trang quản trị.'),
});

const AGENT_KEYS_ADVICE = 'tạo ba khóa khác nhau, mỗi khóa bằng openssl rand -hex 32.';

export const agentKeysCheck = checkOf({
  title: 'Khóa của trợ lý AI',
  advice: AGENT_KEYS_ADVICE,
  needs: ['AGENT_ACTOR_SECRET', 'AGENT_API_TOKEN', 'AGENT_APPROVAL_SECRET'],
  whenEmpty: ({ AGENT_SERVER_URL: agentUrl }) =>
    agentUrl
      ? wrong('Có AGENT_SERVER_URL nhưng chưa có khóa nào.', AGENT_KEYS_ADVICE)
      : empty('Trợ lý AI đang tắt. Không dùng thì cũng đặt SHOP_HAS_ASSISTANT=false và bỏ trống COMPOSE_PROFILES.'),
  run: ({ AGENT_ACTOR_SECRET, AGENT_API_TOKEN, AGENT_APPROVAL_SECRET }) => {
    const keys = { AGENT_ACTOR_SECRET, AGENT_API_TOKEN, AGENT_APPROVAL_SECRET };
    const short = Object.entries(keys).filter(([, value]) => value.length < MIN_SECRET_LENGTH);
    if (short.length > 0)
      return wrong(
        `Ngắn hơn ${MIN_SECRET_LENGTH} ký tự: ${short.map(([name]) => name).join(', ')}.`,
        AGENT_KEYS_ADVICE,
      );
    const repeated = findRepeated(keys);
    return repeated ? wrong(`Giống nhau: ${repeated}.`, AGENT_KEYS_ADVICE) : ok('Ba khóa đủ dài và khác nhau.');
  },
});
