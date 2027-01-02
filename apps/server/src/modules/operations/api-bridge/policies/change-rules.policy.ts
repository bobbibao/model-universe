import { InvalidRequestError } from '#common/domain/errors.js';
import { type IChangeRule, type ILook, type Input, look } from './change-rule.js';
import { OWN_AT_ONCE, OWN_CONFIRMED } from './own-change-rules.policy.js';

/** Each is read and compared, so that nothing of a long list changes unseen. */
const MAX_LOOKS = 50;
const eachOf = (operation: string, name: string, ids: unknown): ILook[] => {
  const wanted: unknown[] = Array.isArray(ids) ? ids : [];
  if (wanted.length > MAX_LOOKS)
    throw new InvalidRequestError(`An application changes at most ${MAX_LOOKS} at a time. Split it up.`);
  return wanted.map((id) => ({ operation, input: { [name]: id } }));
};
const productsOf = ({ items }: Input): ILook[] =>
  eachOf(
    'AdminProduct.get',
    'productId',
    (Array.isArray(items) ? (items as readonly Input[]) : []).map(({ productId }) => productId),
  );
/** The list has no page numbers, only what comes before an id. */
const refundOf = ({ refundId }: Input): ILook[] => [
  {
    ...{ operation: 'AdminRefund.list', input: { before: Number(refundId) + 1 } },
    isRecord: ({ id }) => id === Number(refundId),
  },
];
/**
 * Everyday work that a later change puts right, that customers do not see, or that only makes the shop spend less: it is
 * done at once.
 */
const AT_ONCE: ReadonlySet<string> = new Set([
  ...['AdminAgentTasks.setStatus', 'AdminContacts.setStatus', 'AdminIncidents.changeStatus'],
  ...['AdminNotifications.resolve', 'ApplicationProposal.reject', 'Pricing.withdrawCosts'],
  ...['AdminCompetitorCampaigns.add', 'AdminCompetitorPrices.add', 'AdminCompetitorPrices.import'],
  ...['AdminCompetitors.create', 'AdminCompetitors.update', 'AdminCostTypes.create', 'AdminCostTypes.update'],
  ...['AdminExpenseDrafts.add', 'AdminExpenseDrafts.remove'],
  ...['AdminMarketing.addAsset', 'AdminMarketing.endCampaign', 'AdminMarketing.pauseAd'],
  ...['AdminMarketing.pauseAgentAds', 'AdminMarketingDrafts.change', 'AdminMarketingDrafts.create'],
  ...['AdminMarketingDrafts.end', 'AdminMarketingDrafts.pause', 'AdminPhotoText.findPlace', 'AdminPhotoText.save'],
  ...['AdminPartModels.create', 'AdminParts.uploadPictures'],
  ...['AdminOrderPayment.reconcile', 'AdminOrderReviews.save', 'AdminRefund.checkPayout'],
  ...['AdminProduct.addCondition', 'AdminProduct.uploadPictures'],
  ...['AdminCategories.create', 'AdminConditionTree.create', 'AdminConditionTypes.create'],
  ...['OrderShipment.quote', 'OrderShipment.refresh', 'OrderShipment.replan', 'PrintCenter.print'],
  ...['Supplier.create', 'Supplier.update'],
]);

/** Everything else, with what a person reads before it happens. */
const CONFIRMED: Readonly<Record<string, IChangeRule>> = {
  // Money that leaves the shop, and budgets.
  'AdminBuyback.settle': { sentence: 'Ghi nhận shop đã trả tiền thu mua cho khách', isCodeRequired: true },
  'AdminMarketingDrafts.activate': { sentence: 'Chạy quảng cáo, từ lúc này tốn tiền', isCodeRequired: true },
  'AdminMarketingDrafts.publish': {
    sentence: 'Đăng bài lên Facebook, hoặc tạo quảng cáo và giữ trước ngân sách',
    isCodeRequired: true,
  },
  'AdminPawn.disburse': { sentence: 'Ghi nhận shop đã giải ngân khoản cầm cố', isCodeRequired: true },
  'AdminRefund.confirm': {
    sentence: 'Ghi nhận đã chuyển trả đủ khoản hoàn tiền',
    isCodeRequired: true,
    looks: refundOf,
  },
  'AdminRefund.decide': {
    sentence: 'Duyệt hoặc từ chối yêu cầu hoàn tiền',
    isCodeRequired: ({ isApproved }) => isApproved !== false,
    looks: refundOf,
  },
  'AdminRefund.refundHoldToSource': {
    sentence: 'Hoàn tiền cọc giữ hàng về tài khoản đã trả',
    isCodeRequired: true,
    looks: look('AdminRefund.previewHoldToSource', 'reservationId'),
  },
  'AdminRefund.refundToSource': {
    sentence: 'Hoàn toàn bộ tiền của đơn về tài khoản đã trả',
    isCodeRequired: true,
    looks: look('AdminRefund.previewToSource', 'orderId'),
  },
  'AdminRefund.sendPayout': { sentence: 'Chuyển tiền hoàn cho khách qua payOS', isCodeRequired: true, looks: refundOf },
  'AdminReservation.reversePayment': {
    sentence: 'Ghi nhận ngân hàng đã lấy lại tiền của lần giữ hàng',
    isCodeRequired: true,
  },
  'SaleRefund.record': {
    sentence: 'Ghi nhận đã trả lại tiền cho đơn đã giao',
    isCodeRequired: true,
    looks: look('SaleRefund.list', 'orderId'),
  },
  'AdminBuyback.act': {
    sentence: 'Chuyển yêu cầu thu mua sang bước tiếp theo',
    isCodeRequired: ({ action }) => action === 'approve_trade_refund',
  },
  'AdminPartnerListing.recordTransfer': {
    sentence: 'Ghi nhận tiền bảo đảm của người bán đã đến, hoặc đã trả lại',
    isCodeRequired: ({ kind }) => kind !== 'receipt',
    looks: look('AdminPartnerListing.guarantee', 'listingId'),
  },
  'AdminPawnDisposal.pay': {
    sentence: 'Ghi nhận khách trả phần nợ còn lại, hoặc yêu cầu trả phần dư cho khách',
    isCodeRequired: ({ kind }) => kind !== 'repayment',
  },
  'AdminReturn.fulfill': {
    sentence: 'Ghi nhận shop đã làm xong điều khách chọn cho đơn trả hàng',
    isCodeRequired: ({ isMoneyVerified }) => isMoneyVerified === true,
  },
  'AdminCapital.record': {
    sentence: 'Ghi vốn chủ shop góp vào hoặc rút ra',
    isCodeRequired: ({ kind }) => kind === 'WITHDRAW',
    looks: look('AdminCapital.list'),
  },
  'AdminProfit.pay': { sentence: 'Ghi nhận chủ shop đã nhận tiền lời', isCodeRequired: true },
  // What the agent and everybody else may do.
  'AdminAgentProposals.decide': {
    sentence: 'Duyệt, từ chối hoặc trả lời đề xuất của trợ lý AI',
    // The route asks for the total of whatever costs something or is of high risk.
    isCodeRequired: ({ confirmTotalVnd }) => confirmTotalVnd !== undefined,
    looks: ({ threadId, optionId }) => [
      {
        ...{ operation: 'AdminAgentProposals.get', input: { threadId } },
        ...(optionId !== undefined && { list: 'options', isRecord: (option) => option.optionId === optionId }),
      },
    ],
  },
  'AdminAgentSettings.change': {
    sentence: 'Đổi giới hạn và quyền tự làm của trợ lý AI',
    isCodeRequired: true,
    looks: ({ change }) => [
      {
        ...{ operation: 'AdminAgentSettings.get', input: {}, list: 'settings' },
        isRecord: ({ key }) => key === (change as Input).key,
      },
    ],
  },
  'AdminPolicies.approve': {
    sentence: 'Duyệt chính sách mới của shop, có hiệu lực ngay',
    isCodeRequired: true,
    looks: look('AdminPolicies.list', 'name'),
  },

  // Money that comes in, or is only asked for.
  'AdminCapital.reverse': { sentence: 'Hủy một lần góp hoặc rút vốn bằng bút toán ngược' },
  'AdminProfit.allocate': { sentence: 'Chia lợi nhuận của tuần: phần tái đầu tư và phần chủ shop rút' },
  'AdminProfit.closeWeek': { sentence: 'Chốt lợi nhuận của một tuần' },
  'AdminProfit.reverseAllocation': { sentence: 'Hủy lần chia lợi nhuận của một tuần' },
  'AdminProfit.reversePayout': { sentence: 'Hủy một lần trả tiền lời, khoản đó chờ trả lại' },
  'AdminExpenseDrafts.pay': {
    sentence: 'Ghi nhận đã trả một khoản chi dự kiến',
    looks: ({ draftId }) => [
      { operation: 'AdminExpenseDrafts.list', input: {}, isRecord: ({ id }) => id === Number(draftId) },
    ],
  },
  'AdminExpenses.record': { sentence: 'Ghi một khoản chi' },
  'AdminExpenses.reverse': { sentence: 'Hủy một khoản chi bằng bút toán ngược' },
  'AdminOrderPayment.recordCollection': { sentence: 'Ghi nhận đã thu tiền khi giao hàng' },
  'AdminOrderPayment.recordPrepayment': { sentence: 'Ghi nhận khách đã chuyển khoản trước' },
  'AdminPawn.prepayExtension': { sentence: 'Ghi nhận khách trả trước tiền gia hạn cầm cố' },
  'AdminPawn.redeem': { sentence: 'Ghi nhận khách trả nợ cầm cố' },
  'AdminPawn.requestCreditRefund': { sentence: 'Yêu cầu trả lại tiền gia hạn khách chưa dùng' },
  'AdminRefund.request': { sentence: 'Tạo yêu cầu hoàn tiền cho đơn đã hủy, chờ người khác duyệt' },
  'AdminReservation.recordPayment': { sentence: 'Ghi nhận khách chuyển khoản cho lần giữ hàng' },
  'AdminReservation.requestRefund': { sentence: 'Yêu cầu hoàn tiền giữ hàng, chờ người khác duyệt' },

  // Products, prices and stock.
  'AdminCategories.remove': { sentence: 'Xóa danh mục' },
  'AdminCategories.update': { sentence: 'Đổi tên danh mục, khách thấy ngay' },
  'AdminConditionTree.remove': { sentence: 'Xóa một tình trạng chi tiết' },
  'AdminConditionTree.update': { sentence: 'Đổi một tình trạng chi tiết' },
  'AdminConditionTypes.remove': { sentence: 'Xóa một loại tình trạng' },
  'AdminConditionTypes.update': { sentence: 'Đổi một loại tình trạng' },
  'AdminPartCategories.create': { sentence: 'Thêm danh mục đồ lẻ, khách thấy ngay nếu không ẩn' },
  'AdminPartCategories.remove': { sentence: 'Xóa danh mục đồ lẻ chưa dùng', looks: look('AdminPartCategories.list') },
  'AdminPartCategories.reorder': { sentence: 'Đổi thứ tự danh mục đồ lẻ', looks: look('AdminPartCategories.list') },
  'AdminPartCategories.update': {
    sentence: 'Sửa, chuyển hoặc ẩn danh mục đồ lẻ, khách thấy ngay',
    looks: look('AdminPartCategories.list'),
  },
  'AdminPartConditions.create': { sentence: 'Thêm tình trạng đồ lẻ' },
  'AdminPartConditions.update': { sentence: 'Sửa hoặc ẩn tình trạng đồ lẻ', looks: look('AdminPartConditions.list') },
  'AdminPartModels.update': { sentence: 'Sửa hoặc ẩn mô hình tương thích, khách thấy ngay' },
  'AdminParts.add': { sentence: 'Thêm đồ lẻ, đăng bán ngay nếu chọn đang bán' },
  'AdminParts.edit': {
    sentence: 'Sửa đồ lẻ, giá hoặc trạng thái bán, khách thấy ngay nếu đang bán',
    looks: look('AdminParts.get', 'partId'),
  },
  'AdminPartStock.count': { sentence: 'Sửa số tồn đồ lẻ theo kiểm kho', looks: look('AdminParts.get', 'partId') },
  'AdminPartStock.issue': { sentence: 'Xuất đồ lẻ khỏi kho không qua đơn', looks: look('AdminParts.get', 'partId') },
  'AdminPartStock.receive': { sentence: 'Nhập đồ lẻ vào kho và lưu giá nhập', looks: look('AdminParts.get', 'partId') },
  'AdminProduct.add': { sentence: 'Thêm sản phẩm với giá này, khách thấy ngay nếu không ẩn' },
  'AdminProduct.archive': { sentence: 'Ngừng bán và lưu trữ sản phẩm' },
  'AdminProduct.edit': { sentence: 'Sửa, đăng bán hoặc ẩn sản phẩm, khách thấy ngay nếu không ẩn' },
  'AdminProduct.editInBulk': { sentence: 'Sửa nhiều sản phẩm cùng lúc', looks: productsOf },
  'AdminProduct.verifyOwnership': { sentence: 'Xác nhận hàng thuộc về shop, khách giữ hàng được' },
  'ApplicationProposal.approve': { sentence: 'Duyệt giá hoặc tồn kho theo đề xuất' },
  'Pricing.approveCosts': {
    sentence: 'Duyệt giá vốn do người khác đề xuất',
    looks: ({ costProfileId }) => [
      {
        ...{ operation: 'Pricing.list', input: {} },
        isRecord: ({ costs }) => (costs as readonly Input[]).some(({ id }) => id === Number(costProfileId)),
      },
    ],
  },
  'Pricing.approveSellingPrice': { sentence: 'Duyệt giá bán, shop sẽ nhận thu mua mẫu này' },
  'Pricing.proposeCosts': { sentence: 'Đề xuất giá vốn, chờ quản trị khác duyệt' },
  'Stock.adjust': { sentence: 'Sửa số tồn kho', looks: productsOf },
  'Stock.receive': { sentence: 'Nhập hàng vào kho và lưu giá nhập', looks: productsOf },
  'Stock.transfer': {
    sentence: 'Chuyển hàng sang tình trạng khác của cùng mẫu',
    looks: ({ fromProductId, toProductId }) => eachOf('AdminProduct.get', 'productId', [fromProductId, toProductId]),
  },
  'Supplier.remove': { sentence: 'Xóa nhà cung cấp' },

  // Orders, parcels and returns.
  'AdminOrder.changeStatus': { sentence: 'Chuyển trạng thái hoặc hủy đơn hàng' },
  'AdminOrder.confirm': {
    sentence: 'Xác nhận nhận đơn, khách được báo',
    looks: ({ orderIds }) => eachOf('AdminOrder.get', 'orderId', orderIds),
  },
  'AdminOrder.rejectCancellation': { sentence: 'Từ chối yêu cầu hủy đơn và báo lý do cho khách' },
  'AdminReturn.askForEvidence': { sentence: 'Hỏi khách thêm bằng chứng, khách có 24 giờ để gửi' },
  'AdminReturn.confirm': { sentence: 'Xác nhận khiếu nại và cấp mã cho khách' },
  'AdminReturn.open': {
    sentence: 'Mở khiếu nại giúp khách, xác nhận và cấp mã ngay',
    looks: look('AdminOrder.get', 'orderId'),
  },
  'AdminReturn.offer': { sentence: 'Đề nghị khách cách giải quyết đơn trả hàng' },
  'AdminReturn.restock': { sentence: 'Đưa hàng trả lại lên kệ' },
  'AdminReturn.review': { sentence: 'Ghi kết quả kiểm hàng trả, hoặc từ chối đơn trả' },
  'DirectSale.sell': { sentence: 'Bán tại quầy hoặc tạo đơn cho khách', looks: productsOf },
  'OrderMeeting.confirm': { sentence: 'Chốt giờ và nơi khách đến nhận hàng' },
  'OrderMeeting.handOver': { sentence: 'Giao hàng cho khách tại chỗ và thu phần tiền còn lại' },
  'OrderMeeting.reportMissed': { sentence: 'Ghi nhận khách không đến nhận hàng' },
  'OrderShipment.book': {
    sentence: 'Tạo vận đơn với đơn vị giao hàng, shop trả phí giao',
    looks: (input) => [...look('AdminOrder.get', 'orderId')(input), ...look('OrderShipment.get', 'orderId')(input)],
  },
  'OrderShipment.cancel': { sentence: 'Hủy vận đơn với đơn vị giao hàng' },
  'OrderShipment.correct': { sentence: 'Sửa trạng thái kiện hàng' },

  // Buyback, pawns, holds and partners.
  'AdminBuyback.decideCondition': { sentence: 'Chốt hàng thu mua được định giá như sản phẩm nào' },
  'AdminBuyback.publish': { sentence: 'Đưa hàng thu mua lên bán' },
  'AdminBuyback.review': { sentence: 'Ghi kết quả kiểm tra hàng thu mua' },
  'AdminBuyback.takeIn': { sentence: 'Nhập hàng thu mua vào kho' },
  'AdminPartner.decide': { sentence: 'Quyết định về hồ sơ hoặc tài khoản nhận tiền của người bán' },
  'AdminPartnerListing.moderate': { sentence: 'Duyệt, từ chối, đăng bán hoặc gỡ tin của người bán' },
  'AdminPawn.act': { sentence: 'Chuyển hợp đồng cầm cố sang bước tiếp theo' },
  'AdminPawn.decideCondition': { sentence: 'Chốt tài sản cầm cố được định giá như sản phẩm nào' },
  'AdminPawn.publish': { sentence: 'Đưa tài sản cầm cố lên bán' },
  'AdminPawn.takeIn': { sentence: 'Nhập tài sản cầm cố vào kho của shop' },
  'AdminPawnDisposal.apply': { sentence: 'Dùng tiền thanh lý như khách đã ký' },
  'AdminPawnDisposal.offer': { sentence: 'Gửi khách bảng tiền thanh lý, chi phí và phần còn lại' },
  'AdminReservation.cancel': { sentence: 'Kết thúc giữ hàng và trả hàng về kho' },
  'AdminReservation.confirmDelivery': { sentence: 'Tạo đơn giao hàng từ lần giữ hàng, chuyển cọc sang đơn' },
  'AdminReservation.dispute': { sentence: 'Tạm dừng lần giữ hàng vì có tranh chấp' },
  'AdminReservation.extend': { sentence: 'Gia hạn giữ hàng' },
  'AdminReservation.resolveDispute': { sentence: 'Kết thúc tranh chấp của lần giữ hàng' },

  // Promotions, points and the market.
  'AdminClaims.review': {
    sentence: 'Xử lý yêu cầu hoặc điều chỉnh điểm đơn hàng cũ',
    looks: look('AdminClaims.get', 'claimId'),
  },
  'AdminCompetitorCampaigns.remove': { sentence: 'Xóa chương trình của đối thủ' },
  'AdminCompetitorPrices.remove': { sentence: 'Xóa một giá của đối thủ' },
  'AdminCompetitors.remove': { sentence: 'Xóa đối thủ cùng mọi giá đã ghi' },
  'AdminCoupons.add': { sentence: 'Tạo mã giảm giá' },
  'AdminCoupons.change': { sentence: 'Đổi điều kiện của mã giảm giá' },
  'AdminCoupons.remove': { sentence: 'Xóa mã giảm giá' },
  'AdminGifts.add': { sentence: 'Thêm quà tặng kèm, đơn hàng đủ điều kiện được tặng ngay nếu đang bật' },
  'AdminGifts.change': { sentence: 'Đổi quà tặng kèm hoặc điều kiện tặng, có hiệu lực ngay' },
  'AdminGifts.changeStock': { sentence: 'Nhập thêm hoặc trừ số quà tặng trong kho' },
  'AdminGifts.remove': { sentence: 'Xóa quà tặng kèm' },
  'AdminLoyalty.addGift': { sentence: 'Thêm quà đổi điểm', looks: look('AdminProduct.get', 'productId') },
  'AdminLoyalty.adjust': { sentence: 'Sửa điểm của khách', looks: look('AdminCustomers.read', 'userId') },
  'AdminLoyalty.catchUp': { sentence: 'Cộng điểm cho các đơn hoàn tất trước đây' },
  'AdminLoyalty.saveFreeShipping': { sentence: 'Đổi các mức freeship khách lấy bằng điểm' },
  'AdminLoyalty.fulfillGift': {
    sentence: 'Ghi nhận đã giao quà đổi điểm',
    looks: ({ redemptionId }) => [
      { operation: 'AdminLoyalty.queue', input: {}, list: 'gifts', isRecord: ({ id }) => id === Number(redemptionId) },
    ],
  },
  'AdminRecommendations.saveSettings': {
    sentence: 'Đổi cách gợi ý sản phẩm, có hiệu lực ngay',
    looks: look('AdminRecommendations.getSettings'),
  },
  'AdminSales.cancel': { sentence: 'Kết thúc chương trình giảm giá' },
  'AdminSales.saveWeeklyRule': { sentence: 'Bật, tắt hoặc đổi giảm giá hằng tuần', looks: look('AdminSales.list') },
  'AdminSales.start': {
    sentence: 'Giảm giá các sản phẩm này trong một thời gian',
    looks: ({ productIds }) => eachOf('AdminProduct.get', 'productId', productIds),
  },
  'AdminWheel.add': { sentence: 'Thêm phần thưởng vào vòng quay may mắn' },
  'AdminWheel.change': { sentence: 'Đổi phần thưởng của vòng quay, áp dụng cho các lượt quay từ bây giờ' },
  'AdminWheel.remove': { sentence: 'Bỏ phần thưởng khỏi vòng quay; phần khách đã trúng vẫn giữ' },

  // The shop itself.
  'AdminAccount.changeStatus': {
    sentence: 'Khóa hoặc mở khóa tài khoản',
    looks: look('AdminCustomers.read', 'userId'),
  },
  'AdminAgentActions.revert': { sentence: 'Hoàn tác việc trợ lý AI đã làm' },
  'AdminAssistant.switchReflex': { sentence: 'Bật hoặc tắt một câu trả lời trợ lý đã học' },
  'AdminCostTypes.remove': { sentence: 'Bỏ một loại chi phí khỏi danh sách' },
  'AdminNotifications.retry': { sentence: 'Gửi lại một thông báo chưa gửi được' },
  'DeliverySetup.registerWebhook': {
    sentence: 'Đăng ký địa chỉ nhận tin giao hàng với SuperAI',
    looks: look('DeliverySetup.setup'),
  },
  'DeliverySetup.saveCarton': { sentence: 'Lưu một loại thùng đóng hàng', looks: look('DeliverySetup.setup') },
  'DeliverySetup.saveOrigin': { sentence: 'Đổi kho lấy hàng', looks: look('DeliverySetup.setup') },
  'DeliverySetup.savePacking': {
    sentence: 'Đổi cách đóng hàng và giới hạn của đơn vị giao',
    looks: look('DeliverySetup.setup'),
  },
  'DeliverySetup.saveShowroom': {
    sentence: 'Đổi thông tin nơi khách đến nhận hàng',
    looks: look('DeliverySetup.setup'),
  },
};

export const isDoneAtOnce = (operation: string): boolean => AT_ONCE.has(operation) || OWN_AT_ONCE.has(operation);

/** `undefined`: nobody decided yet how an application may do this, so none does. */
export const changeRuleOf = (operation: string): IChangeRule | undefined =>
  CONFIRMED[operation] ?? OWN_CONFIRMED[operation];

export const needsCode = ({ isCodeRequired: rule = false }: IChangeRule, body: Input): boolean =>
  typeof rule === 'function' ? rule(body) : rule;
