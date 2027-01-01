import { ask } from '../ask.js';
import { checkOf, empty, notice, ok, wrong } from '../check.js';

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

const ADMIN_ADVICE = 'trỏ tên miền con admin về cùng chỗ với shop và giữ nguyên tên miền (Host) khi chuyển tiếp.';

const opensAdmin = async (address: string): Promise<boolean> => {
  try {
    const { ok: isOk, url } = await ask(address);
    return isOk && new URL(url).pathname.startsWith('/admin/');
  } catch {
    // A name that leads nowhere yet.
    return false;
  }
};

/** At an address of its own, which is wanted before the shop opens, or at `/admin/` of the shop, and never at both. */
export const adminAddressCheck = checkOf({
  title: 'Địa chỉ của trang quản trị',
  advice: ADMIN_ADVICE,
  needs: ['SHOP_PUBLIC_URL'],
  whenEmpty: isUnset,
  run: async ({ SHOP_PUBLIC_URL: shopUrl, ADMIN_PUBLIC_URL: adminUrl }) => {
    if (adminUrl !== undefined && adminUrl !== shopUrl) {
      if (!(await opensAdmin(adminUrl))) return wrong(`${adminUrl} chưa mở ra trang quản trị.`, ADMIN_ADVICE);
      return (await opensAdmin(`${shopUrl}/admin/`))
        ? wrong(`${shopUrl}/admin/ vẫn mở ra trang quản trị.`, 'chạy lại caddy để nhận ADMIN_PUBLIC_URL.')
        : ok(`Chỉ ở ${adminUrl}.`);
    }
    const url = new URL(shopUrl);
    url.hostname = `admin.${url.hostname}`;
    const [hasOwnHost, isInShop] = await Promise.all([opensAdmin(url.origin), opensAdmin(`${shopUrl}/admin/`)]);
    if (hasOwnHost) return ok(`${url.origin} dẫn tới trang quản trị.`);
    return isInShop
      ? notice(`Mở ở ${shopUrl}/admin/, còn ${url.origin} chưa dẫn tới đó. Bản chạy thử thì vậy là đủ.`, ADMIN_ADVICE)
      : wrong(`${shopUrl}/admin/ và ${url.origin} đều chưa mở ra trang quản trị.`, ADVICE);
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
