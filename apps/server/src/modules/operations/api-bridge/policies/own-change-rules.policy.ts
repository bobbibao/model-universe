import { type IChangeRule, look } from './change-rule.js';

/** What customers do with what is theirs: questions about prices, and small things they put right in a moment. */
export const OWN_AT_ONCE: ReadonlySet<string> = new Set([
  ...[
    'Buyback.estimate',
    'Cart.delivery',
    'Cart.quote',
    'ConditionCase.match',
    'Reservation.quote',
    'Vouchers.compare',
  ],
  ...['Addresses.add', 'Addresses.change', 'Profile.saveCheckoutContact', 'Profile.update'],
  ...['Restocks.follow', 'Wishlist.add', 'Wishlist.remove'],
  ...['Notices.markAllRead', 'Notices.markRead', 'Notices.savePreferences'],
  ...['Promotions.checkIn', 'Promotions.claimMission', 'Promotions.redeemReferral'],
  ...['Promotions.saveVoucher', 'Promotions.spin'],
  // Asks payOS or a carrier how things stand, or opens the QR of an amount that is agreed.
  ...['OrderPayment.createLink', 'OrderPayment.reconcile', 'OwnShipment.refresh', 'Reservation.reconcile'],
  ...['PartnerListing.create'],
]);

const MEMBERSHIP = look('Membership.get');

/** Everything else: buying, giving something up, what the shop and others read, and every agreement with the shop. */
export const OWN_CONFIRMED: Readonly<Record<string, IChangeRule>> = {
  // Orders, payments, reservations and returns.
  'Checkout.cancel': { sentence: 'Bỏ lần thanh toán đang chờ và trả hàng về kho' },
  'Checkout.open': { sentence: 'Đặt hàng: shop giữ hàng và mở mã QR, đơn có sau khi bạn trả tiền' },
  'Checkout.placeOrder': { sentence: 'Đặt hàng và chuyển khoản bằng tay' },
  'Order.cancel': { sentence: 'Hủy đơn hàng, hoặc gửi yêu cầu hủy cho shop' },
  'OrderRefund.request': { sentence: 'Yêu cầu shop trả lại tiền của đơn đã hủy vào tài khoản này' },
  'OwnMeeting.requestChange': { sentence: 'Xin đổi giờ đến shop nhận hàng' },
  'Reservation.attachEvidence': { sentence: 'Gửi ảnh chuyển khoản cho lần giữ hàng' },
  'Reservation.cancel': { sentence: 'Kết thúc lần giữ hàng, tiền cọc theo điều khoản giữ hàng' },
  'Reservation.cancelDelivery': { sentence: 'Rút lại yêu cầu nhận hàng đã giữ' },
  'Reservation.create': { sentence: 'Giữ hàng và đồng ý với điều khoản đặt cọc của shop' },
  'Reservation.dispute': { sentence: 'Khiếu nại về lần giữ hàng' },
  'Reservation.pay': { sentence: 'Mở mã QR để trả số tiền này cho lần giữ hàng' },
  'Reservation.requestDelivery': { sentence: 'Yêu cầu nhận hàng đã giữ' },
  'Reservation.requestRefund': { sentence: 'Yêu cầu shop trả lại tiền giữ hàng vào tài khoản này' },
  'Return.addEvidence': { sentence: 'Gửi thêm bằng chứng shop hỏi cho khiếu nại' },
  'Return.answer': { sentence: 'Đồng ý hoặc từ chối cách giải quyết đơn trả hàng của shop' },
  'Reviews.post': {
    sentence: 'Đăng đánh giá, mọi người đều đọc được',
    looks: look('Reviews.eligibility', 'productId'),
  },

  // Points.
  'Claims.update': {
    sentence: 'Bổ sung bằng chứng hoặc hủy yêu cầu tích điểm đơn hàng cũ',
    looks: look('Claims.get', 'claimId'),
  },
  'Claims.submit': { sentence: 'Xin cộng điểm cho lần mua trước đây' },
  'Membership.redeem': { sentence: 'Đổi điểm lấy phiếu giảm giá hoặc quà', looks: MEMBERSHIP },
  'Membership.requestDelivery': { sentence: 'Yêu cầu giao quà đổi điểm', looks: MEMBERSHIP },

  // Trade-in, pawn and selling in the shop.
  'Buyback.act': { sentence: 'Trả lời báo giá hoặc bổ sung cho yêu cầu bán lại' },
  'Buyback.submit': { sentence: 'Gửi yêu cầu bán lại hoặc đổi mô hình cho shop' },
  'ListingGuarantee.act': {
    sentence: 'Đồng ý với điều khoản bảo đảm của tin đăng, hoặc rút lại',
    looks: look('ListingGuarantee.get', 'listingId'),
  },
  'Partner.act': {
    sentence: 'Sửa hồ sơ người bán, đổi tài khoản nhận tiền hoặc ngừng bán, và đồng ý với điều khoản của shop',
    looks: look('Partner.own'),
  },
  'Partner.apply': { sentence: 'Đăng ký bán hàng trong shop và đồng ý với điều khoản của shop' },
  'PartnerListing.act': { sentence: 'Sửa tin đăng, gửi duyệt hoặc gỡ xuống' },
  'PartnerListing.upload': { sentence: 'Tải ảnh hàng lên và đồng ý cho shop đăng công khai' },
  'Pawn.act': { sentence: 'Trả lời hợp đồng cầm cố: đồng ý điều khoản, gửi bản đã ký, xin gia hạn hoặc hủy' },
  'Pawn.addEvidence': { sentence: 'Gửi ảnh shop cần để xét điều kiện cầm cố' },
  'Pawn.decideDisposal': { sentence: 'Đồng ý hoặc từ chối bảng thanh lý tài sản cầm cố' },
  'Pawn.requestCreditRefund': { sentence: 'Yêu cầu trả lại tiền gia hạn chưa dùng vào tài khoản này' },
  'Pawn.submit': { sentence: 'Gửi yêu cầu cầm cố mô hình cho shop' },

  // The account, and writing to the shop.
  'Addresses.remove': { sentence: 'Xóa địa chỉ khỏi sổ địa chỉ' },
  'Contact.send': { sentence: 'Gửi tin nhắn cho shop' },
  'CustomerMemory.forget': { sentence: 'Xóa một điều trợ lý của shop đã nhớ về bạn' },
  'CustomerMemory.forgetAll': { sentence: 'Xóa mọi điều trợ lý của shop đã nhớ về bạn' },
};
