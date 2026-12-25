import { ask } from '../ask.js';
import { checkOf, empty, ok, wrong } from '../check.js';

const ADVICE = 'chạy shop trước, rồi kiểm tra tên miền và đường hầm (tunnel) dẫn về máy này.';
const isUnset = () => wrong('Chưa có địa chỉ của shop.', 'điền SHOP_PUBLIC_URL.');

export const shopAddressCheck = checkOf({
  title: 'Địa chỉ của shop',
  advice: ADVICE,
  needs: ['SHOP_PUBLIC_URL'],
  whenEmpty: isUnset,
  run: async ({ SHOP_PUBLIC_URL: shopUrl }) => {
    if (!shopUrl.startsWith('https://'))
      return wrong('SHOP_PUBLIC_URL không bắt đầu bằng https://.', 'điền tên miền thật, có https://.');
    const { ok: isOk, status } = await ask(`${shopUrl}/api/health/ready`);
    return isOk
      ? ok(`${shopUrl} mở được và máy chủ sẵn sàng.`)
      : wrong(`${shopUrl} trả về lỗi HTTP ${status}.`, ADVICE);
  },
});

export const adminAddressCheck = checkOf({
  title: 'Địa chỉ của trang quản trị',
  advice: 'trỏ tên miền con admin về cùng chỗ với shop.',
  needs: ['SHOP_PUBLIC_URL'],
  whenEmpty: isUnset,
  run: async ({ SHOP_PUBLIC_URL: shopUrl }) => {
    const url = new URL(shopUrl);
    url.hostname = `admin.${url.hostname}`;
    const { ok: isOk, status, url: reached } = await ask(url.origin);
    if (isOk && new URL(reached).pathname.startsWith('/admin/')) return ok(`${url.origin} dẫn tới trang quản trị.`);
    return wrong(
      isOk ? `${url.origin} mở ra trang khác, không phải trang quản trị.` : `${url.origin} trả về lỗi HTTP ${status}.`,
      'trỏ tên miền con admin về cùng chỗ với shop và giữ nguyên tên miền (Host) khi chuyển tiếp.',
    );
  },
});

export const agentServerCheck = checkOf({
  title: 'Máy chủ của trợ lý AI',
  advice: 'thêm assistant vào COMPOSE_PROFILES, chạy shop, rồi xem nhật ký của dịch vụ agent.',
  needs: ['AGENT_SERVER_URL'],
  whenEmpty: () => empty('Trợ lý AI đang tắt.'),
  run: async ({ AGENT_SERVER_URL: agentUrl }) => {
    const { ok: isOk, status } = await ask(`${agentUrl}/health`);
    return isOk
      ? ok('Đang chạy và trả lời.')
      : wrong(`Trả về lỗi HTTP ${status}.`, 'xem nhật ký của dịch vụ agent (logs agent).');
  },
});
