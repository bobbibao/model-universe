import { APIError } from '@payos/node';
import { PayosGateway } from '../../modules/sales/payments/infrastructure/payos/payos.gateway.js';
import { PayosPayoutGateway } from '../../modules/sales/refunds/infrastructure/payos/payos-payout.gateway.js';
import { checkOf, empty, notice, ok, wrong } from '../check.js';

/** No order of the shop gets this number. */
const UNKNOWN_ORDER_CODE = Number.MAX_SAFE_INTEGER;

/** payOS documents these words, but no code for them. */
const saysUnknownOrder = (error: unknown): boolean =>
  error instanceof Error &&
  error.cause instanceof APIError &&
  (error.cause.status === 404 || /mã thanh toán không tồn tại/i.test(error.cause.desc ?? ''));

export const payosCheck = checkOf({
  title: 'payOS (thu tiền bằng QR)',
  advice: 'chép lại PAYOS_CLIENT_ID và PAYOS_API_KEY từ kênh thanh toán ở my.payos.vn.',
  needs: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
  whenEmpty: () => empty('Khách chỉ chuyển khoản tay, nhân viên tự đối chiếu.'),
  run: async (given) => {
    const gateway = new PayosGateway({
      credentials: {
        clientId: given.PAYOS_CLIENT_ID,
        apiKey: given.PAYOS_API_KEY,
        checksumKey: given.PAYOS_CHECKSUM_KEY,
      },
    });
    try {
      await gateway.getLink(UNKNOWN_ORDER_CODE);
    } catch (error) {
      if (!saysUnknownOrder(error)) throw error;
    }
    return notice(
      'PAYOS_CLIENT_ID và PAYOS_API_KEY đúng; chưa tạo liên kết nào. PAYOS_CHECKSUM_KEY chỉ thử được khi có đơn thật.',
      'đặt một đơn nhỏ và trả thử: hiện được mã QR và đơn tự chuyển sang đã trả là khóa này đúng.',
    );
  },
});

const PAYOUT_ADVICE =
  'chép lại ba khóa PAYOS_PAYOUT_* của kênh chi, và thêm địa chỉ IPv4 của máy chủ này vào danh sách được phép ở payOS.';

export const payosPayoutCheck = checkOf({
  title: 'payOS (chi tiền hoàn)',
  advice: PAYOUT_ADVICE,
  needs: ['PAYOS_PAYOUT_CLIENT_ID', 'PAYOS_PAYOUT_API_KEY', 'PAYOS_PAYOUT_CHECKSUM_KEY'],
  whenEmpty: ({ REFUND_PAYOUT_WAY: way }) =>
    way === 'payos'
      ? wrong('REFUND_PAYOUT_WAY=payos nhưng chưa có khóa PAYOS_PAYOUT_* nào.', PAYOUT_ADVICE)
      : empty('Chủ shop tự chuyển tiền hoàn trong ứng dụng ngân hàng (REFUND_PAYOUT_WAY=manual).'),
  run: async (given) => {
    if (given.REFUND_PAYOUT_WAY === 'manual')
      return ok('Đã có khóa nhưng không dùng: REFUND_PAYOUT_WAY=manual nên chủ shop tự chuyển tiền hoàn.');
    const gateway = new PayosPayoutGateway({
      credentials: {
        clientId: given.PAYOS_PAYOUT_CLIENT_ID,
        apiKey: given.PAYOS_PAYOUT_API_KEY,
        checksumKey: given.PAYOS_PAYOUT_CHECKSUM_KEY,
      },
      canSend: false,
    });
    await gateway.findByReference('setup-check');
    return ok('Cả ba khóa đúng và payOS nhận địa chỉ của máy chủ này; chưa chuyển đồng nào.');
  },
});
