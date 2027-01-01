import type { z } from 'zod';
import type {
  guaranteeAcceptedEvent,
  guaranteeTransferRecordedEvent,
  listingModeratedEvent,
  listingSubmittedEvent,
  listingWithdrawnEvent,
  partnerDecidedEvent,
  partnerReviewRequestedEvent,
} from '#events/marketplace.events.js';
import type { IAlert, ICustomerNotice } from '../../notices/notices.service.js';
import { vndText } from '#common/domain/vnd-text.js';
import { serviceNotice } from '../service-notice.js';

type PartnerDecided = z.infer<typeof partnerDecidedEvent.schema>;
type ListingModerated = z.infer<typeof listingModeratedEvent.schema>;

const PARTNER_TITLES: Readonly<Record<PartnerDecided['decision'], string>> = {
  verify: 'Hồ sơ đối tác đã được duyệt',
  request_changes: 'Shop cần bạn bổ sung hồ sơ đối tác',
  reject: 'Hồ sơ đối tác chưa được duyệt',
  restrict: 'Hạn mức bán của gian hàng đã thay đổi',
  suspend: 'Gian hàng tạm ngừng bán',
  restore: 'Gian hàng đã được bán lại bình thường',
  close: 'Hồ sơ đối tác đã đóng',
  verify_bank_change: 'Đã xác minh tài khoản nhận tiền mới',
  reject_bank_change: 'Chưa đổi được tài khoản nhận tiền',
};
const LISTING_TITLES: Readonly<Record<ListingModerated['decision'], string>> = {
  approve: 'Tin đăng bán đã được duyệt nội dung',
  reject: 'Shop cần bạn chỉnh sửa tin đăng bán',
  publish: 'Tin đăng bán đã lên cửa hàng',
  hide: 'Shop đã ẩn tin đăng bán',
};
const badge = 'Đối tác bán hàng';
const inventory = { badge, path: '/vi/partner/inventory', linkText: 'Xem kho hàng đối tác' };

const alert = (
  page: 'partners' | 'partner-listings',
  facts: Pick<IAlert, 'dedupeKey' | 'title' | 'lines'>,
): IAlert => ({
  kind: 'partner_listing_submitted',
  orderId: null,
  page,
  ...facts,
});

export const partnerReviewAlert = (review: z.infer<typeof partnerReviewRequestedEvent.schema>): IAlert => {
  const { partnerId, version, subject } = review;
  return subject === 'application'
    ? alert('partners', {
        dedupeKey: `partner:${partnerId}:applied:${version}`,
        title: `Đăng ký người bán ký gửi mới #${partnerId}`,
        lines: ['Kiểm tra giấy tờ và duyệt hồ sơ người bán.'],
      })
    : alert('partners', {
        dedupeKey: `partner:${partnerId}:bank-change:${version}`,
        title: `Người bán #${partnerId} xin đổi tài khoản nhận tiền`,
        lines: ['Kiểm tra ảnh bằng chứng rồi xác minh hoặc từ chối tài khoản mới.'],
      });
};

export const partnerDecidedNotice = (decided: PartnerDecided, shopUrl: string): ICustomerNotice => {
  const { partnerId, sellerUserId, version, decision, status, reason } = decided;
  return serviceNotice(
    {
      badge,
      path: '/vi/services/partner',
      linkText: 'Xem hồ sơ đối tác',
      customerUserId: sellerUserId,
      kind: 'partner_update',
      entityId: partnerId,
      dedupeKey: `partner:${partnerId}:${version}:${decision}`,
      details: { action: decision, status, reason, partnerId },
      title: `${PARTNER_TITLES[decision]} · #${partnerId}`,
      message: [`Lý do từ shop: ${reason}`],
      rows: [{ label: 'Mã hồ sơ', value: `#${partnerId}`, isHighlighted: true }],
    },
    shopUrl,
  );
};

export const listingSubmittedAlert = (listing: z.infer<typeof listingSubmittedEvent.schema>): IAlert =>
  alert('partner-listings', {
    dedupeKey: `partner-listing:${listing.listingId}:review:${listing.version}`,
    title: `Tin ký gửi chờ duyệt #${listing.listingId}`,
    lines: [`${listing.name} · ${vndText(listing.priceVnd)}`, `Người bán #${listing.partnerId}`],
  });

export const listingWithdrawnAlert = (listing: z.infer<typeof listingWithdrawnEvent.schema>): IAlert =>
  alert('partner-listings', {
    dedupeKey: `partner-listing:${listing.listingId}:withdrawn:${listing.version}`,
    title: `Người bán rút tin #${listing.listingId} còn ký quỹ`,
    lines: [`${listing.name}: kiểm tra và hoàn ký quỹ nếu không còn nghĩa vụ.`],
  });

export const listingModeratedNotice = (moderated: ListingModerated, shopUrl: string): ICustomerNotice => {
  const { listingId, sellerUserId, version, name, decision, reason } = moderated;
  return serviceNotice(
    {
      ...inventory,
      customerUserId: sellerUserId,
      kind: 'partner_listing_update',
      entityId: listingId,
      dedupeKey: `partner-listing:${listingId}:${version}:${decision}`,
      details: { action: decision, listingId, productName: name, reason },
      title: `${LISTING_TITLES[decision]} · #${listingId}`,
      subtitle: name,
      message: [`Lý do từ shop: ${reason}`],
      rows: [{ label: 'Mã tin', value: `#${listingId}`, isHighlighted: true }],
    },
    shopUrl,
  );
};

export const guaranteeAcceptedAlert = (accepted: z.infer<typeof guaranteeAcceptedEvent.schema>): IAlert =>
  alert('partner-listings', {
    dedupeKey: `partner-guarantee:${accepted.guaranteeId}:accepted`,
    title: `Người bán chấp nhận ký quỹ · tin #${accepted.listingId}`,
    lines: [`Số tiền: ${vndText(accepted.amountVnd)}`, `Nội dung chuyển khoản: ${accepted.transferMemo}`],
  });

export const guaranteeTransferNotice = (
  transfer: z.infer<typeof guaranteeTransferRecordedEvent.schema>,
  shopUrl: string,
): ICustomerNotice => {
  const { guaranteeId, listingId, sellerUserId, amountVnd, kind } = transfer;
  const isReceipt = kind === 'receipt';
  return serviceNotice(
    {
      ...inventory,
      customerUserId: sellerUserId,
      kind: 'partner_listing_update',
      entityId: listingId,
      dedupeKey: `partner-guarantee:${guaranteeId}:${kind}`,
      details: { action: isReceipt ? 'guarantee_received' : 'guarantee_refunded', listingId, amountVnd },
      title: `${isReceipt ? 'Shop đã nhận ký quỹ' : 'Shop đã hoàn ký quỹ'} · tin #${listingId}`,
      message: [
        isReceipt
          ? 'Shop đã đối chiếu và ghi nhận khoản ký quỹ của bạn.'
          : 'Shop đã chuyển trả khoản ký quỹ về tài khoản nhận tiền đã xác minh của bạn.',
      ],
      rows: [
        { label: 'Mã tin', value: `#${listingId}`, isHighlighted: true },
        { label: 'Số tiền', value: vndText(amountVnd), isHighlighted: true },
      ],
    },
    shopUrl,
  );
};
