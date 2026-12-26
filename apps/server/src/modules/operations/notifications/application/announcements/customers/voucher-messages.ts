import type { z } from 'zod';
import type { voucherExpiringEvent } from '#events/loyalty.events.js';
import type { ICustomerNotice } from '../../notices/services/notices.service.js';
import { vndText } from '../shared/notice-email.js';
import { timeText } from '../orders/order-messages.js';
import { serviceNotice } from '../shared/service-notice.js';

type Voucher = z.infer<typeof voucherExpiringEvent.schema>;

const benefitText = ({ discountPercent, fixedAmountVnd, maxDiscountVnd, maxShippingVnd }: Voucher): string => {
  if (maxShippingVnd !== null) return `Giảm phí giao hàng, tối đa ${vndText(maxShippingVnd)}`;
  if (fixedAmountVnd > 0) return `Giảm ${vndText(fixedAmountVnd)}`;
  return `Giảm ${discountPercent}%${maxDiscountVnd === null ? '' : `, tối đa ${vndText(maxDiscountVnd)}`}`;
};

export const voucherExpiringNotice = (voucher: Voucher, shopUrl: string): ICustomerNotice => {
  const { couponId, userId, code, hours, expiresAt } = voucher;
  const description = benefitText(voucher);
  return serviceNotice(
    {
      badge: 'Ưu đãi',
      path: '/vi/cua-hang',
      linkText: 'Dùng mã ngay',
      customerUserId: userId,
      kind: 'voucher_expiring',
      entityId: couponId,
      dedupeKey: `voucher-expiry:${couponId}:${hours}`,
      details: { code, description, expiresAt, hours },
      title: `Mã ưu đãi ${code} của bạn sắp hết hạn!`,
      rows: [
        { label: 'Mã ưu đãi', value: code, isHighlighted: true },
        { label: 'Ưu đãi', value: description },
        { label: 'Hết hạn', value: timeText(new Date(expiresAt)), isHighlighted: true },
      ],
    },
    shopUrl,
  );
};
