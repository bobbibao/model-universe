import { formatVnd } from '@mu/ui';
import { Link, useOutletContext } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { holdPath } from '../../holds/utils/hold';
import { orderCode, orderPath } from '../../orders/utils/order';
import { type IAdminSession, mayManageRefunds } from '../../session/utils/session';
import type { Difference } from '../utils/finance-query';

interface IKind {
  readonly title: string;
  readonly expected: string;
  readonly actual: string;
  readonly isStock?: boolean;
  readonly linkOf: (difference: Difference) => { readonly text: string; readonly to: string | null };
}

const ofOrder = ({ recordId }: Difference) => ({ text: orderCode(recordId), to: orderPath(recordId) });
const ofHold = ({ recordId }: Difference) => ({ text: `Phiếu giữ #${recordId}`, to: holdPath(recordId) });

const KINDS: Readonly<Record<Difference['kind'], IKind>> = {
  order_deposit: { title: 'Tiền trả trước của đơn', expected: 'Đơn ghi', actual: 'Sổ thanh toán', linkOf: ofOrder },
  order_collection: { title: 'Tiền thu của đơn', expected: 'Đơn ghi', actual: 'Sổ thanh toán', linkOf: ofOrder },
  order_refund: { title: 'Hoàn nhiều hơn đã thu', expected: 'Đã thu', actual: 'Đã hoàn', linkOf: ofOrder },
  hold_deposit: { title: 'Tiền cọc giữ hàng', expected: 'Phiếu ghi', actual: 'Sổ cọc', linkOf: ofHold },
  unbooked_transfer: {
    ...{ title: 'Tiền payOS chưa vào sổ đủ', expected: 'payOS nhận', actual: 'Đã vào sổ' },
    linkOf: ({ recordId }) => ({ text: `Giao dịch #${recordId}`, to: null }),
  },
  unbooked_refund: {
    ...{ title: 'Khoản hoàn chưa vào sổ đủ', expected: 'Đã hoàn', actual: 'Đã vào sổ' },
    linkOf: ({ recordId }) => ({ text: `Hồ sơ hoàn #${recordId}`, to: '/finance/refunds' }),
  },
  product_stock: {
    ...{ title: 'Tồn kho của sản phẩm', expected: 'Theo sổ kho', actual: 'Đang ghi', isStock: true },
    linkOf: ({ recordId }) => ({ text: `Sản phẩm #${recordId}`, to: `/products/${recordId}` }),
  },
  order_stock: { title: 'Hàng xuất cho đơn', expected: 'Cần xuất', actual: 'Đã xuất', isStock: true, linkOf: ofOrder },
  hold_stock: { title: 'Hàng giữ', expected: 'Cần giữ', actual: 'Đang giữ', isStock: true, linkOf: ofHold },
};

/** Where two records of the shop do not say the same right now. Nothing is corrected by itself. */
export const DifferencesTab = ({ differences }: { readonly differences: readonly Difference[] }) => {
  const session = useOutletContext<IAdminSession>();
  const canOpenRefunds = mayManageRefunds(session);
  if (differences.length === 0)
    return <Alert tone="info">Đơn hàng, thanh toán và tồn kho đang khớp nhau. Không có gì cần xử lý.</Alert>;
  const kinds = (Object.keys(KINDS) as Difference['kind'][])
    .map((kind) => ({ kind, found: differences.filter((difference) => difference.kind === kind) }))
    .filter(({ found }) => found.length > 0);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted dark:text-bodydark">
        Số liệu lúc này, không theo kỳ. Mỗi loại hiện tối đa 100 dòng, cũ nhất trước. Hãy kiểm tra chứng từ rồi sửa ở
        trang tương ứng.
      </p>
      <div className={`grid grid-cols-1 items-start gap-4 ${kinds.length > 1 ? 'xl:grid-cols-2' : ''}`}>
        {kinds.map(({ kind, found }) => {
          const { title, expected, actual, isStock = false, linkOf } = KINDS[kind];
          const textOf = (value: number) => (isStock ? `${value} chiếc` : formatVnd(value));
          return (
            <section key={kind} aria-label={title} className="space-y-2">
              <h2 className="text-sm font-semibold">
                {title} ({found.length})
              </h2>
              <ul className="divide-y divide-ivory-line rounded-card border border-ivory-line bg-surface px-4 text-sm dark:divide-strokedark dark:border-strokedark dark:bg-boxdark">
                {found.map((difference) => {
                  const { text, to: rawTo } = linkOf(difference);
                  const to = rawTo === '/finance/refunds' && !canOpenRefunds ? null : rawTo;
                  const { recordId, productId } = difference;
                  return (
                    <li
                      key={`${recordId} ${productId}`}
                      className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"
                    >
                      <span>
                        {to ? (
                          <Link to={to} className="font-medium underline">
                            {text}
                          </Link>
                        ) : (
                          <span className="font-medium">{text}</span>
                        )}
                        {productId !== null && kind === 'order_stock' ? (
                          <>
                            {' '}
                            · <Link to={`/products/${productId}`}>sản phẩm #{productId}</Link>
                          </>
                        ) : null}
                      </span>
                      <span>
                        {expected} <strong>{textOf(difference.expected)}</strong> · {actual}{' '}
                        <strong className="text-danger">{textOf(difference.actual)}</strong>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
};
