import { formatDate, FormPageSection, ListPage, Money } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { orderCode, orderPath } from '../../orders/utils/order';
import { AddGiftForm } from '../components/add-gift-form';
import { AdjustPointsForm } from '../components/adjust-points-form';
import { GiftCard } from '../components/gift-card';
import { claimPath, type LoyaltyQueue } from '../utils/loyalty';

export const loader = async (): Promise<LoyaltyQueue> => bodyOf(await shopApi.GET('/api/v1/admin/loyalty'));

const Rows = ({ emptyText, children }: { readonly emptyText: string; readonly children: readonly ReactNode[] }) =>
  children.length > 0 ? (
    <ul className="divide-y divide-ivory-line dark:divide-strokedark">{children}</ul>
  ) : (
    <p className="text-sm text-muted dark:text-bodydark">{emptyText}</p>
  );

/** What members wait for, and the two things only an admin does with points. */
export const Page = () => {
  const { claims, gifts, holds, customers } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const nameOf = (userId: number): string => customers[userId]?.name ?? `Tài khoản #${userId}`;
  const { returnControlDays, orders } = holds;

  return (
    <ListPage title="Thành viên" subtitle="Điểm thưởng, quà và giao dịch cũ chờ xử lý">
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <FormPageSection title={`Giao dịch cũ chờ duyệt (${claims.length})`}>
            <Rows emptyText="Không có giao dịch chờ duyệt.">
              {claims.map(({ id, userId, transactionReference, claimedVnd, createdAt }) => (
                <li key={id} className="py-3 text-sm first:pt-0 last:pb-0">
                  <Link to={claimPath(id)} className="font-medium wrap-anywhere underline">
                    #{id} · {transactionReference}
                  </Link>
                  <p className="text-muted dark:text-bodydark">
                    {nameOf(userId)} · <Money amountVnd={claimedVnd} size="sm" /> · gửi {formatDate(createdAt)}
                  </p>
                </li>
              ))}
            </Rows>
          </FormPageSection>
          <FormPageSection title={`Quà chờ giao (${gifts.length})`}>
            <Rows emptyText="Không có quà chờ giao.">
              {gifts.map((gift) => (
                <GiftCard key={gift.id} gift={gift} memberName={nameOf(gift.userId)} onChanged={revalidate} />
              ))}
            </Rows>
          </FormPageSection>
          <FormPageSection
            title="Điểm chờ cộng"
            description={
              returnControlDays === null
                ? 'Chưa duyệt chính sách thành viên nên chưa cộng điểm.'
                : `Điểm được cộng sau khi giao hàng ${returnControlDays} ngày.`
            }
          >
            <Rows emptyText="Không có đơn nào đang chờ cộng điểm.">
              {orders.map(({ orderId, userId, points, creditsAt }) => (
                <li key={orderId} className="flex justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
                  <span className="min-w-0 wrap-anywhere">
                    <Link to={orderPath(orderId)} className="font-medium underline">
                      {orderCode(orderId)}
                    </Link>{' '}
                    · {nameOf(userId)} · {formatDate(creditsAt)}
                  </span>
                  <b>+{points.toLocaleString('vi-VN')}</b>
                </li>
              ))}
            </Rows>
          </FormPageSection>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <FormPageSection
            title="Điều chỉnh điểm"
            description="Chỉ đổi điểm khách dùng được. Hạng thành viên giữ nguyên."
          >
            <AdjustPointsForm onChanged={revalidate} />
          </FormPageSection>
          <FormPageSection
            title="Thêm quà đổi điểm"
            description="Chọn hàng của cửa hàng; quà trừ vào tồn kho khi khách đổi."
          >
            <AddGiftForm />
          </FormPageSection>
        </div>
      </div>
    </ListPage>
  );
};
