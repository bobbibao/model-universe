import { OpenmapClient } from '../../modules/sales/shipping/infrastructure/geocoding/openmap.client.js';
import { SUPERAI_URL } from '../../modules/sales/shipping/infrastructure/superai/superai-options.interface.js';
import { SuperAiGateway } from '../../modules/sales/shipping/infrastructure/superai/superai.gateway.js';
import { checkOf, empty, notice, ok, wrong } from '../check.js';

export const superAiCheck = checkOf({
  title: 'SuperAI (đơn vị vận chuyển)',
  advice: 'chép lại SUPERAI_TOKEN từ tài khoản SuperAI.',
  needs: ['SUPERAI_TOKEN'],
  whenEmpty: () => empty('Phí giao hàng chỉ là ước tính và không đặt được đơn vị vận chuyển.'),
  run: async ({ SUPERAI_TOKEN: token, SUPERAI_PREVIOUS_TOKEN: previousToken, SUPERAI_ORDER_MODE: mode }) => {
    const gateway = new SuperAiGateway({ token, previousToken, mode, baseUrl: SUPERAI_URL });
    // The provinces are public; the warehouses are the smallest list that needs the token.
    const [provinces, warehouses] = await Promise.all([gateway.listProvinces(2), gateway.listWarehouses()]);
    if (provinces.length === 0) return wrong('SuperAI không trả về tỉnh nào.', 'thử lại sau ít phút.');
    if (warehouses.length === 0)
      return notice('Token đúng nhưng tài khoản chưa có kho lấy hàng.', 'tạo kho lấy hàng ở trang của SuperAI.');
    return mode === 'live'
      ? ok('Token đúng, vận đơn là thật (SUPERAI_ORDER_MODE=live).')
      : notice(
          'Token đúng nhưng SUPERAI_ORDER_MODE vẫn là simulate: mã vận đơn là giả, không ai đến lấy hàng.',
          'đổi thành live khi bắt đầu giao hàng thật.',
        );
  },
});

export const openmapCheck = checkOf({
  title: 'Openmap (tìm địa chỉ)',
  advice: 'chép lại OPENMAP_API_KEY từ tài khoản Openmap.vn; khóa này không được giới hạn theo tên miền.',
  needs: ['OPENMAP_API_KEY'],
  whenEmpty: () => empty('Shop tìm địa chỉ bằng Photon và bản đồ OpenStreetMap, kém chính xác hơn ở Việt Nam.'),
  run: async ({ OPENMAP_API_KEY: apiKey, OPENMAP_MAP_KEY: mapKey }) => {
    const found = await new OpenmapClient(apiKey).search('Hồ Hoàn Kiếm, Hà Nội', true);
    if (found.length === 0) return wrong('Openmap trả lời nhưng không tìm ra Hồ Hoàn Kiếm.', 'kiểm tra gói dịch vụ.');
    return mapKey && mapKey !== apiKey
      ? ok('Tìm được địa chỉ. Nhớ giới hạn OPENMAP_MAP_KEY theo tên miền của shop.')
      : notice(
          'Tìm được địa chỉ, nhưng chưa có khóa bản đồ riêng nên trình duyệt của khách thấy luôn OPENMAP_API_KEY.',
          'tạo khóa thứ hai chỉ dùng được ở tên miền của shop và điền vào OPENMAP_MAP_KEY.',
        );
  },
});
