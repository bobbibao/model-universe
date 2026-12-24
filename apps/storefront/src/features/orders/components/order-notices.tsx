'use client';

import { useTranslations } from 'next-intl';
import { Notice } from '@/features/session/components/notice';
import { CONTACT } from '@/lib/contact';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Order } from '../order';

/** What happened to an order that is or shall be cancelled, and to its money. */
export const OrderNotices = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('orders');
  const { money, time } = useShopFormat();
  const { status, cancelReason, cancelNote, cancelledBy, cancelRequest, prepaidVnd, refunds, isRefundedToSource } =
    order;
  const isCancelled = status === 'CANCELLED';
  const isAccountNeeded = isCancelled && prepaidVnd > 0 && refunds.length === 0 && !isRefundedToSource;

  return (
    <>
      {isCancelled && cancelReason ? (
        <Notice tone="danger">
          {cancelReason === 'customer_request'
            ? t('requestAccepted')
            : t('cancelledBecause', {
                by: t(`cancelledBy.${cancelledBy ?? 'staff'}`),
                reason: t(`cancelReasons.${cancelReason}`),
              })}
          {cancelNote ? ` ${cancelNote}` : ''}
        </Notice>
      ) : null}
      {!isCancelled && cancelRequest?.status === 'PENDING' ? (
        <Notice tone="success">{t('requestPending')}</Notice>
      ) : null}
      {status === 'PROCESSING' && cancelRequest?.status === 'REJECTED' ? (
        <Notice tone="danger">{t('requestRejected', { note: cancelRequest.decisionNote ?? '' })}</Notice>
      ) : null}
      {refunds.map(({ id, amountVnd, status: refundStatus, completedAt, paidFrom, isPayoutFailed }) => (
        <Notice key={id} tone="success">
          <p className="font-semibold">
            {t('refund', { amount: money(amountVnd) })} · {t(`refundStatus.${refundStatus}`)}
          </p>
          {completedAt ? <p>{time(completedAt)}</p> : null}
          {paidFrom ? (
            <p>{t('refundTo', { account: [paidFrom.bankName, paidFrom.maskedAccount].filter(Boolean).join(' ') })}</p>
          ) : null}
          {isPayoutFailed ? <p>{t('refundRetried')}</p> : null}
        </Notice>
      ))}
      {isRefundedToSource ? <Notice tone="success">{t('refundToSource')}</Notice> : null}
      {isAccountNeeded ? (
        <Notice tone="success">
          {t('refundNeedsAccount')}{' '}
          <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            {t('messageShop')}
          </a>
        </Notice>
      ) : null}
    </>
  );
};
