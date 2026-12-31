import { earnedPoints } from '@mu/domain';
import { DateField, SelectField, TextField } from '../../../components/forms/fields';
import { formatIsoDateInTimeZone, formatDate, FormPageSection, ListPage, Money, Tabs } from '@mu/ui';
import { useState, type ReactNode } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { orderCode, orderPath } from '../../orders/utils/order';
import { AddGiftForm } from '../components/add-gift-form';
import { AdjustPointsForm } from '../components/adjust-points-form';
import { GiftCard } from '../components/gift-card';
import { CLAIM_LABELS, recordedOrdersOf, relatedClaims, claimPath, type LoyaltyQueue } from '../utils/loyalty';

export const loader = async (): Promise<LoyaltyQueue> => bodyOf(await shopApi.GET('/api/v1/admin/loyalty'));

const Rows = ({ emptyText, children }: { readonly emptyText: string; readonly children: readonly ReactNode[] }) =>
  children.length > 0 ? (
    <ul className="divide-y divide-ivory-line dark:divide-strokedark">{children}</ul>
  ) : (
    <p className="text-sm text-muted dark:text-bodydark">{emptyText}</p>
  );

/** What members wait for, and the two things only an admin does with points. */
export const Page = () => {
  const queue = useLoaderData<typeof loader>();
  const { claims, gifts, holds, customers } = queue;
  const [search, setSearch] = useState('');
  const [day, setDay] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('recent');
  const related = relatedClaims(queue);
  const suspects = new Set(
    claims
      .filter(
        (item) => (related.get(item.id)?.size ?? 0) > 0 || recordedOrdersOf(item, queue.recordedOrders).length > 0,
      )
      .map((item) => item.id),
  );
  const visible = claims
    .filter((item) => {
      const person = customers[item.userId];
      if (status === 'duplicates' ? !suspects.has(item.id) : status && item.status !== status) return false;
      if (day && formatIsoDateInTimeZone(new Date(item.createdAt)) !== day) return false;
      return [
        `#${item.id}`,
        person?.phone,
        person?.email,
        person?.name,
        item.productName,
        item.orderCode,
        item.transferCode,
        item.trackingCode,
        item.transactionReference,
      ].some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()));
    })
    .sort((left, right) =>
      sort === 'recent' ? right.id - left.id : (left.claimedVnd - right.claimedVnd) * (sort === 'low' ? 1 : -1),
    );
  const pending = claims.reduce(
    (sum, item) =>
      sum + (['submitted', 'needs_evidence', 'checking'].includes(item.status) ? earnedPoints(item.claimedVnd) : 0),
    0,
  );
  const granted = claims.reduce((sum, item) => sum + (item.awardedPoints ?? 0), 0);
  const { revalidate } = useRevalidator();
  const nameOf = (userId: number): string => customers[userId]?.name ?? `Tài khoản #${userId}`;
  const { returnControlDays, orders } = holds;

  return (
    <ListPage title="Thành viên" subtitle="Điểm thưởng, quà và giao dịch cũ chờ xử lý">
      <div className="space-y-4">
        <FormPageSection
          title={`Điểm chờ cộng (${orders.length})`}
          description={
            returnControlDays === null
              ? 'Chưa duyệt chính sách thành viên nên chưa cộng điểm.'
              : `Điểm được cộng sau khi giao hàng ${returnControlDays} ngày.`
          }
          className="p-4 sm:p-5"
        >
          {orders.length > 0 ? (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {orders.map(({ orderId, userId, points, creditsAt }) => (
                <li
                  key={orderId}
                  className="flex items-center justify-between gap-3 rounded-control border border-ivory-line px-3 py-2 text-sm dark:border-strokedark"
                >
                  <span className="min-w-0 wrap-anywhere">
                    <Link to={orderPath(orderId)} className="font-medium underline">
                      {orderCode(orderId)}
                    </Link>{' '}
                    · {nameOf(userId)} · {formatDate(creditsAt)}
                  </span>
                  <b className="shrink-0 tabular-nums">+{points.toLocaleString('vi-VN')}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted dark:text-bodydark">Không có đơn nào đang chờ cộng điểm.</p>
          )}
        </FormPageSection>

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <FormPageSection
            title="Duyệt tích điểm đơn hàng cũ"
            description={`${pending} điểm chờ duyệt · ${granted} điểm đã cấp`}
            className="p-4 sm:p-5"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Tìm yêu cầu"
                placeholder="Khách, liên hệ, sản phẩm hoặc mã"
                value={search}
                onValueChange={setSearch}
              />
              <DateField label="Ngày gửi" value={day} onValueChange={setDay} />
              <SelectField
                label="Trạng thái"
                value={status}
                onValueChange={setStatus}
                emptyLabel="Tất cả"
                options={[
                  ...Object.entries(CLAIM_LABELS).map(([value, label]) => ({ value, label })),
                  { value: 'duplicates', label: 'Có dấu hiệu trùng' },
                ]}
              />
              <SelectField
                label="Sắp xếp"
                value={sort}
                onValueChange={setSort}
                options={[
                  { value: 'recent', label: 'Mới nhất' },
                  { value: 'high', label: 'Giá trị cao nhất' },
                  { value: 'low', label: 'Giá trị thấp nhất' },
                ]}
              />
            </div>
            <Rows emptyText="Không có yêu cầu phù hợp.">
              {visible.map(
                ({
                  id,
                  userId,
                  transactionReference,
                  productName,
                  orderCode: code,
                  status: state,
                  claimedVnd,
                  createdAt,
                }) => (
                  <li key={id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                    <Link to={claimPath(id)} className="font-medium wrap-anywhere underline">
                      #{id} · {productName ?? code ?? transactionReference}
                    </Link>
                    <p>
                      {CLAIM_LABELS[state]}
                      {suspects.has(id) ? ' · Kiểm tra trùng mã hoặc bằng chứng' : ''}
                    </p>
                    <p className="text-xs text-muted dark:text-bodydark">
                      {nameOf(userId)} · <Money amountVnd={claimedVnd} size="sm" /> · gửi {formatDate(createdAt)}
                    </p>
                  </li>
                ),
              )}
            </Rows>
          </FormPageSection>

          <FormPageSection title={`Quà chờ giao (${gifts.length})`} className="p-4 sm:p-5">
            <Rows emptyText="Không có quà chờ giao.">
              {gifts.map((gift) => (
                <GiftCard key={gift.id} gift={gift} memberName={nameOf(gift.userId)} onChanged={revalidate} />
              ))}
            </Rows>
          </FormPageSection>
        </div>

        <FormPageSection
          title="Thao tác quản trị"
          description="Điều chỉnh điểm khả dụng hoặc thêm quà đổi điểm từ sản phẩm trong kho."
          className="p-4 sm:p-5"
        >
          <Tabs
            listLabel="Thao tác thành viên"
            variant="pill"
            defaultValue="adjust"
            items={[
              {
                value: 'adjust',
                label: 'Điều chỉnh điểm',
                content: (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs text-muted dark:text-bodydark">
                      Chỉ đổi điểm khách dùng được. Hạng thành viên giữ nguyên.
                    </p>
                    <AdjustPointsForm onChanged={revalidate} />
                  </div>
                ),
              },
              {
                value: 'gift',
                label: 'Thêm quà đổi điểm',
                content: (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs text-muted dark:text-bodydark">
                      Chọn hàng của cửa hàng; quà trừ vào tồn kho khi khách đổi.
                    </p>
                    <AddGiftForm />
                  </div>
                ),
              },
            ]}
          />
        </FormPageSection>
      </div>
    </ListPage>
  );
};
