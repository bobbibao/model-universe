import {
  Button,
  DataTable,
  formatDate,
  FormPageSection,
  formatVnd,
  type IDataTableColumn,
  ListPage,
  StatusBadge,
} from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { CouponForm } from '../../coupons/components/coupon-form';
import { type CouponRow, couponState } from '../../coupons/utils/coupon';
import { FREE_SHIPPING_START } from '../../coupons/utils/coupon-draft';
import { chanceOf, shareText } from '../../wheel/utils/wheel';
import { PointsRewards } from '../components/points-rewards';
import { loadFreeShipping } from '../utils/free-shipping';

export { loadFreeShipping as loader };

const COLUMNS: readonly IDataTableColumn<CouponRow>[] = [
  {
    key: 'code',
    header: 'Mã',
    isEssential: true,
    className: 'min-w-40',
    render: ({ code, title }) => (
      <>
        <span className="font-medium">{code}</span>
        <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">{title}</span>
      </>
    ),
  },
  {
    key: 'terms',
    header: 'Mức giảm',
    isEssential: true,
    className: 'min-w-48',
    render: ({ maxShippingVnd, minOrderVnd }) => (
      <>
        <span className="font-medium">{`Tới ${formatVnd(maxShippingVnd ?? 0)}`}</span>
        <span className="block text-xs text-muted dark:text-bodydark">
          {minOrderVnd > 0 ? `Đơn từ ${formatVnd(minOrderVnd)}` : 'Mọi đơn hàng'}
        </span>
      </>
    ),
  },
  {
    key: 'time',
    header: 'Thời gian',
    className: 'whitespace-nowrap',
    render: ({ startsAt, expiresAt }) => `${formatDate(startsAt)} đến ${formatDate(expiresAt)}`,
  },
  {
    key: 'usageCount',
    header: 'Đã dùng',
    className: 'whitespace-nowrap',
    render: ({ usageCount, usageLimit }) =>
      usageLimit === null ? `${usageCount} lượt` : `${usageCount}/${usageLimit} lượt`,
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: (coupon) => {
      const { look, label } = couponState(coupon, new Date());
      return <StatusBadge status={look} label={label} />;
    },
  },
];

interface IOpened {
  /** Left out for a new code. */
  readonly coupon?: CouponRow;
}

/** All the ways a customer gets free shipping, in one place: codes for everybody, for points and from the wheel. */
export const Page = () => {
  const { codes, rewards, prizes } = useLoaderData<typeof loadFreeShipping>();
  const { revalidate } = useRevalidator();
  const pageContainer = useRef<HTMLElement>(null);
  const [opened, setOpened] = useState<IOpened>();
  useReturnFocus(opened !== undefined, pageContainer);

  const onWheel = prizes.filter(({ prize, isActive }) => prize.kind === 'freeship' && isActive);
  const columns: readonly IDataTableColumn<CouponRow>[] = [
    ...COLUMNS,
    {
      key: 'actions',
      header: 'Thao tác',
      isEssential: true,
      render: (coupon) => (
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Sửa mã ${coupon.code}`}
          onClick={() => {
            setOpened({ coupon });
          }}
        >
          Sửa
        </Button>
      ),
    },
  ];

  return (
    <ListPage
      ref={pageContainer}
      title="Miễn phí vận chuyển"
      actions={
        <Button
          onClick={() => {
            setOpened({});
          }}
        >
          Thêm mã cho đợt sale
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <FormPageSection
          title="Mã cho mọi khách"
          description="Mã mặc định luôn chạy và tự gia hạn. Muốn giảm nhiều hơn trong một đợt sale, thêm mã có ngày bắt đầu và kết thúc. Khách thấy mã đang chạy ngay trên thẻ sản phẩm và trong giỏ."
        >
          <DataTable
            columns={columns}
            data={codes}
            rowKey={({ id }) => id}
            emptyText="Chưa có mã miễn phí vận chuyển nào cho mọi khách."
          />
        </FormPageSection>

        <PointsRewards key={JSON.stringify(rewards)} rewards={rewards} onSaved={revalidate} />

        <FormPageSection
          title="Vòng quay và điểm danh"
          description="Giải freeship của vòng quay sửa trong trang Vòng quay may mắn. Điểm danh đủ 7 ngày liền tặng mã giảm tới 30.000 ₫."
          actions={
            <Button asChild size="sm" variant="secondary">
              <Link to="/loyalty/wheel">Mở vòng quay</Link>
            </Button>
          }
        >
          {onWheel.length > 0 ? (
            <ul className="flex flex-col gap-2 text-sm">
              {onWheel.map((prize) => (
                <li key={prize.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-medium">{prize.label}</span>
                  <span className="text-muted tabular-nums dark:text-bodydark">
                    {`Trúng ${shareText(chanceOf(prize, prizes))}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted dark:text-bodydark">Vòng quay đang không có giải freeship.</p>
          )}
        </FormPageSection>
      </div>

      {opened ? (
        <CouponForm
          key={opened.coupon?.id ?? 'new'}
          coupon={opened.coupon}
          start={FREE_SHIPPING_START}
          onClose={() => {
            setOpened(undefined);
          }}
          onSaved={revalidate}
        />
      ) : null}
    </ListPage>
  );
};
