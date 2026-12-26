import type { z } from 'zod';
import type { contactReceivedEvent, productRestockedEvent, reviewPostedEvent } from '#events/engagement.events.js';
import type { IAlert, ICustomerNotice } from '../../notices/services/notices.service.js';
import { serviceNotice } from '../shared/service-notice.js';

/** The message itself stays in the admin site: an alert goes to other places. */
export const contactReceivedAlert = (contact: z.infer<typeof contactReceivedEvent.schema>): IAlert => ({
  kind: 'contact_received',
  orderId: null,
  page: 'contacts',
  dedupeKey: `contact:${contact.messageId}`,
  title: `Tin nhắn liên hệ mới #${contact.messageId}`,
  lines: [`Từ ${contact.senderName}. Đăng nhập quản trị để xem và phản hồi.`],
});

export const restockNotice = (
  restocked: z.infer<typeof productRestockedEvent.schema>,
  observedAt: Date,
  shopUrl: string,
): ICustomerNotice => {
  const { subscriptionId, cycle, userId, productId, productName, slug, stock } = restocked;
  return serviceNotice(
    {
      badge: 'Hàng về',
      path: `/vi/san-pham/${encodeURIComponent(slug)}`,
      linkText: 'Xem sản phẩm',
      customerUserId: userId,
      kind: 'restock',
      entityId: productId,
      dedupeKey: `restock:${subscriptionId}:${cycle}`,
      details: { productName, observedStock: stock, observedAt: observedAt.toISOString() },
      title: `Sản phẩm "${productName}" đã có hàng trở lại tại Model Universe!`,
      message: ['Mô hình bạn chờ đã có hàng. Shop chưa giữ riêng cho bạn, số lượng có thể hết sớm.'],
      rows: [
        { label: 'Mô hình', value: productName, isHighlighted: true },
        { label: 'Số lượng còn', value: String(stock) },
      ],
    },
    shopUrl,
  );
};

const MAX_STARS = 5;
const EXCERPT_LENGTH = 400;

/** The review is public, so its words may go to other places. */
export const reviewPostedAlert = (review: z.infer<typeof reviewPostedEvent.schema>): IAlert => {
  const { reviewId, listingId, productName, rating, title, content, mediaCount } = review;
  return {
    kind: 'review_posted',
    orderId: null,
    page: `products/${listingId}`,
    dedupeKey: `review:${reviewId}:posted`,
    title: `${'★'.repeat(rating)}${'☆'.repeat(MAX_STARS - rating)} Đánh giá mới · ${productName}`,
    lines: [title, content?.slice(0, EXCERPT_LENGTH) ?? '', mediaCount > 0 ? `${mediaCount} ảnh/video` : ''],
  };
};
