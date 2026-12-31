import { Button, formatDateTime, ListPage, Money, StatusBadge, Tabs } from '@mu/ui';
import { type ReactNode, useRef } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunction,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { bankNameOf } from '@mu/domain';
import { Alert } from '../../../components/feedback/alert';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { OPEN_REFUNDS, type Refund, REFUND_STATUSES, type RefundPage } from '../utils/refund';
import { RefundWork } from '../components/refund-work';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const before = Number(new URL(request.url).searchParams.get('before')) || undefined;
  const query = before === undefined ? {} : { before };
  return bodyOf(await shopApi.GET('/api/v1/admin/refunds', { params: { query } }));
};

/** The tabs divide the loaded list; only older records ask the server. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.href === nextUrl.href ||
  currentUrl.pathname !== nextUrl.pathname ||
  currentUrl.searchParams.get('before') !== nextUrl.searchParams.get('before');

const PURPOSES: Readonly<Record<Refund['purpose'], { readonly label: string; readonly path: (id: number) => string }>> =
  {
    purchase_refund: { label: 'Hoàn đơn hàng', path: (id) => `/orders/${id}` },
    hold_refund: { label: 'Hoàn cọc giữ hàng', path: (id) => `/reservations/${id}` },
    pawn_credit_refund: { label: 'Hoàn tiền gia hạn cầm cố', path: (id) => `/pawn/${id}` },
    pawn_disposal_surplus: { label: 'Trả tiền dư xử lý tài sản', path: (id) => `/pawn/${id}` },
  };

const ACTIONS: Readonly<Record<string, string>> = {
  requested: 'Lập yêu cầu hoàn',
  requested_to_source: 'Lập khoản hoàn về tài khoản đã thanh toán',
  auto_approved: 'Tự duyệt trong hạn mức',
  returned_to_review: 'Chuyển lại cho người duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  payos_submission_requested: 'Gửi lệnh chi payOS',
  payos_received: 'payOS đã nhận lệnh chi',
  payos_on_hold: 'payOS tạm giữ lệnh chi',
  payos_reversed: 'payOS hoàn lại lệnh chi',
  payos_processing: 'payOS đang xử lý',
  payos_succeeded: 'payOS chuyển thành công',
  payos_failed: 'payOS báo thất bại',
  payos_cancelled: 'payOS hủy lệnh',
  provider_confirmed: 'Ngân hàng xác nhận đã chuyển',
  owner_confirmed: 'Chủ cửa hàng xác nhận đã chuyển',
};

const FILTERS = {
  open: { label: 'Cần xử lý', statuses: OPEN_REFUNDS },
  completed: { label: 'Đã hoàn', statuses: ['completed'] },
  rejected: { label: 'Từ chối', statuses: ['rejected'] },
  all: { label: 'Tất cả', statuses: [...OPEN_REFUNDS, 'completed', 'rejected'] },
} as const satisfies Record<string, { label: string; statuses: readonly Refund['status'][] }>;
type Filter = keyof typeof FILTERS;
const FIRST_FILTER: Filter = 'open';
const isFilter = (value: string | null): value is Filter => value !== null && Object.hasOwn(FILTERS, value);

const wayText = ({ isManual, isPayoutEnabled, isAutomatic }: RefundPage): string => {
  if (isManual) return 'Chủ cửa hàng chuyển tiền trong ứng dụng ngân hàng rồi xác nhận kèm ảnh giao dịch.';
  if (!isPayoutEnabled) return 'Chưa cài đặt payOS chi hộ: chưa chuyển tiền được từ đây.';
  return isAutomatic
    ? 'payOS chi hộ đã kết nối. Khoản hoàn trong hạn mức được gửi tự động.'
    : 'payOS chi hộ đã kết nối. Mỗi khoản hoàn cần người duyệt.';
};

const Fact = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-muted dark:text-bodydark">{label}</dt>
    <dd className="font-medium wrap-anywhere">{children}</dd>
  </div>
);

interface IRefundCardProps {
  readonly refund: Refund;
  readonly page: RefundPage;
  readonly onChanged: () => Promise<void>;
}

const RefundCard = ({ refund, page, onChanged }: IRefundCardProps) => {
  const { id, status, purpose, entityId, amountVnd, account, paidFrom, reason, history, createdAt } = refund;
  const { label, path } = PURPOSES[purpose];
  const { label: statusLabel, look } = REFUND_STATUSES[status];
  return (
    <li className="space-y-3 rounded-card border border-ivory-line bg-surface p-4 text-sm shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold">
            {label}{' '}
            <Link to={path(entityId)} className="font-medium underline">
              #{entityId}
            </Link>
          </h2>
          <p className="text-xs text-muted dark:text-bodydark">
            Hồ sơ #{id} · {formatDateTime(createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Money amountVnd={amountVnd} size="md" />
          <StatusBadge status={look} label={statusLabel} />
        </div>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Fact label="Ngân hàng nhận">{bankNameOf(account.bank) ?? account.bank}</Fact>
        <Fact label="Số tài khoản">
          <span className="tabular-nums">{account.number}</span>
        </Fact>
        <Fact label="Chủ tài khoản">{account.holder}</Fact>
      </dl>
      {paidFrom ? (
        <p className="text-brand-deep dark:text-brand-glow">Đúng tài khoản đã thanh toán, theo xác nhận của payOS.</p>
      ) : null}
      <p className="wrap-anywhere">{reason}</p>
      <RefundWork refund={refund} page={page} onChanged={onChanged} />
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-medium">Lịch sử ({history.length})</summary>
        <ul className="space-y-1">
          {history.map(({ action, at, by, reason: note, reference, photos }) => (
            <li key={`${at} ${action}`} className="wrap-anywhere">
              {[formatDateTime(at), ACTIONS[action] ?? action, by && `tài khoản #${by}`, note, reference]
                .filter(Boolean)
                .join(' · ')}
              {photos?.map(({ id: photoId }, index) => (
                <a
                  key={photoId}
                  href={`/api/v1/files/${photoId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 font-medium underline"
                >
                  Ảnh {index + 1}
                </a>
              ))}
            </li>
          ))}
        </ul>
        {refund.externalReference ? (
          <p className="mt-2 wrap-anywhere">Mã giao dịch: {refund.externalReference}</p>
        ) : null}
      </details>
    </li>
  );
};

export const Page = () => {
  const page = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const pageContainer = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useSearchParams();
  const asked = search.get('tab');
  const filter = isFilter(asked) ? asked : FIRST_FILTER;
  const listOf = (key: Filter): readonly Refund[] => {
    const statuses: readonly Refund['status'][] = FILTERS[key].statuses;
    return page.refunds.filter(({ status }) => statuses.includes(status));
  };

  const handleChanged = async (): Promise<void> => {
    await revalidate();
    focusWhenLost(pageContainer);
  };

  return (
    <ListPage
      ref={pageContainer}
      title="Hoàn tiền"
      subtitle="Mỗi khoản hoàn được duyệt bởi người khác người lập, và chỉ xong khi ngân hàng xác nhận đã chuyển."
      banner={<Alert tone={page.isManual || page.isPayoutEnabled ? 'info' : 'warning'}>{wayText(page)}</Alert>}
    >
      <Tabs
        listLabel="Lọc hồ sơ hoàn tiền"
        value={filter}
        onValueChange={(next) => {
          setSearch((current) => {
            current.set('tab', next);
            return current;
          });
        }}
        items={(Object.keys(FILTERS) as Filter[]).map((key) => {
          const refunds = listOf(key);
          return {
            value: key,
            label: FILTERS[key].label,
            badge: String(refunds.length),
            content:
              refunds.length === 0 ? (
                <p className="rounded-card border border-ivory-line p-6 text-center text-sm text-muted dark:border-strokedark dark:text-bodydark">
                  {key === 'open' ? 'Không có khoản hoàn nào chờ xử lý.' : 'Chưa có hồ sơ trong mục này.'}
                </p>
              ) : (
                <ul className="space-y-3">
                  {refunds.map((refund) => (
                    <RefundCard
                      key={
                        refund.status === 'approved' && !page.isManual ? refund.id : `${refund.id} ${refund.version}`
                      }
                      refund={refund}
                      page={page}
                      onChanged={handleChanged}
                    />
                  ))}
                </ul>
              ),
          };
        })}
      />
      {page.nextBefore !== null ? (
        <Button asChild variant="secondary">
          <Link to={{ search: `?tab=${filter}&before=${page.nextBefore}` }}>Xem hồ sơ cũ hơn</Link>
        </Button>
      ) : null}
    </ListPage>
  );
};
