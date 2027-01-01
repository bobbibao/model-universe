import { formatDateTime, formatVnd } from '@mu/ui';
import { Link } from 'react-router';
import { orderCode, orderPath } from '../../orders/utils/order';
import type { Customer } from '../utils/customer';

type Entry = Customer['loyalty']['history'][number];

const KIND_LABELS: Readonly<Record<Entry['kind'], string>> = {
  earn: 'Mua hàng hoàn tất',
  reverse: 'Tính lại điểm do hoàn tiền',
  redeem: 'Đổi điểm',
  adjust: 'Cửa hàng điều chỉnh',
  historical: 'Giao dịch cũ đã xác minh',
  checkin: 'Điểm danh',
  wheel: 'Vòng quay may mắn',
  mission: 'Hoàn thành nhiệm vụ',
};
/** Points for a review or a complete profile are earned too. */
const ACTION_LABELS: Readonly<Record<string, string>> = {
  review_reward: 'Thưởng đánh giá sản phẩm',
  referral_friend: 'Bạn bè đăng ký bằng mã giới thiệu',
  referral_welcome: 'Nhập mã giới thiệu',
  profile_completion: 'Thưởng hoàn thiện hồ sơ',
};

const textIn = (details: Entry['details'], key: string): string => {
  const value = details[key];
  return typeof value === 'string' ? value : '';
};
const numberIn = (details: Entry['details'], key: string): number | null => {
  const value = details[key];
  return typeof value === 'number' ? value : null;
};

/** Where the points of a customer came from, the latest first. */
export const PointsHistory = ({ entries }: { readonly entries: readonly Entry[] }) => (
  <ol className="flex flex-col gap-3 text-sm">
    {entries.map(({ id, kind, details, reason, balanceDelta, lifetimeDelta, createdAt }) => {
      const orderId = numberIn(details, 'orderId');
      const goodsVnd = numberIn(details, 'eligibleVnd') ?? numberIn(details, 'recognizedVnd');
      return (
        <li key={id} className="flex justify-between gap-3">
          <span className="min-w-0">
            <span className="font-medium">{ACTION_LABELS[textIn(details, 'action')] ?? KIND_LABELS[kind]}</span>
            {orderId === null ? null : (
              <>
                {' · '}
                <Link to={orderPath(orderId)} className="underline">
                  {orderCode(orderId)}
                </Link>
              </>
            )}
            <span className="block wrap-anywhere">
              {goodsVnd === null ? reason : `Tính trên ${formatVnd(goodsVnd)}`}
            </span>
            <span className="block text-xs text-muted dark:text-bodydark">
              {formatDateTime(createdAt)}
              {balanceDelta > 0 && lifetimeDelta === 0 ? ' · không tính vào hạng' : ''}
            </span>
          </span>
          <b className={balanceDelta < 0 ? 'text-danger' : 'text-success'}>
            {balanceDelta > 0 ? '+' : ''}
            {balanceDelta.toLocaleString('vi-VN')}
          </b>
        </li>
      );
    })}
  </ol>
);
