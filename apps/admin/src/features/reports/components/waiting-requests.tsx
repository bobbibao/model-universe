import { Arrive, cn, Icon, type IconName } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { IAdminSession } from '../../session/utils/session';
import { mayOpenPath } from '../../shell/utils/navigation';
import { countWaitingProposals } from '../../shell/utils/waiting-proposals';

/** What customers, partners and the AI wait for an answer on. */
export const loadWaitingRequests = async () => bodyOf(await shopApi.GET('/api/v1/admin/reports/waiting-work'));
type WaitingRequests = Awaited<ReturnType<typeof loadWaitingRequests>>;

interface IRequestKind {
  readonly key: keyof WaitingRequests | 'aiProposals';
  readonly to: string;
  readonly label: string;
  readonly iconName: IconName;
}

const KINDS: readonly IRequestKind[] = [
  { key: 'partners', to: '/partners', label: 'Đối tác chờ duyệt', iconName: 'users' },
  { key: 'partnerListings', to: '/partner-listings', label: 'Hàng đối tác chờ duyệt', iconName: 'store' },
  { key: 'buybacks', to: '/buyback', label: 'Thu mua, đổi hàng', iconName: 'exchange' },
  { key: 'pawns', to: '/pawn', label: 'Cầm cố', iconName: 'lock' },
  { key: 'returns', to: '/returns', label: 'Yêu cầu hỗ trợ mô hình', iconName: 'refresh' },
  { key: 'holds', to: '/reservations', label: 'Giữ hàng cần trả lời', iconName: 'calendar' },
  { key: 'contacts', to: '/contacts?status=NEW', label: 'Tin nhắn mới', iconName: 'chat' },
  { key: 'pointClaims', to: '/loyalty', label: 'Tích điểm chờ duyệt', iconName: 'star' },
  { key: 'priceApprovals', to: '/pricing/approvals?filter=pending', label: 'Giá vốn chờ duyệt', iconName: 'percent' },
  { key: 'aiProposals', to: '/ai/inbox', label: 'Đề xuất của AI', iconName: 'spark' },
  {
    ...{ key: 'applicationProposals', to: '/ai/connections/proposals' },
    ...{ label: 'Đề xuất từ ứng dụng', iconName: 'bolt' },
  },
];

interface IWaitingRequestsBoardProps {
  readonly requests: WaitingRequests;
  readonly session: IAdminSession;
}

/** Everything that waits for an answer of the shop, each a link to the page where it is given. */
export const WaitingRequestsBoard = ({ requests, session }: IWaitingRequestsBoardProps) => {
  // The AI service is another machine: the page does not wait for it, and without it there is no tile.
  const [aiProposals, setAiProposals] = useState<number>();
  useEffect(() => {
    let isGone = false;
    void countWaitingProposals().then((count) => {
      if (!isGone) setAiProposals(count);
    });
    return () => {
      isGone = true;
    };
  }, []);

  const tiles = KINDS.flatMap((kind) => {
    const count = kind.key === 'aiProposals' ? aiProposals : requests[kind.key];
    return count === undefined || !mayOpenPath(session, kind.to.split('?')[0] ?? kind.to) ? [] : [{ ...kind, count }];
  }).sort((one, other) => Number(other.count > 0) - Number(one.count > 0));
  const waitingCount = tiles.filter(({ count }) => count > 0).length;

  return (
    <Arrive order={2}>
      <section aria-labelledby="waiting-requests" className="rounded-mist bg-mist-card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="waiting-requests" className="text-lg font-semibold tracking-tight text-mist-ink">
            Yêu cầu và phê duyệt
          </h2>
          <p className="text-sm text-mist-muted">
            {waitingCount > 0 ? `${waitingCount} nhóm việc đang chờ bạn` : 'Không có yêu cầu nào đang chờ'}
          </p>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]">
          {tiles.map(({ key, to, label, iconName, count }) => (
            // On a phone only what waits takes up room.
            <li key={key} className={count === 0 ? 'max-sm:hidden' : undefined}>
              <Link
                to={to}
                className={cn(
                  'flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink',
                  count > 0
                    ? 'bg-night text-night-ink hover:bg-night-line'
                    : 'bg-mist/80 text-mist-muted hover:bg-mist-deep',
                )}
              >
                <Icon name={iconName} size={18} className="shrink-0" />
                <span className="min-w-0 flex-1 text-sm leading-snug font-medium">{label}</span>
                <span className={cn('text-lg font-semibold tabular-nums', count > 0 && 'text-gold')}>{count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Arrive>
  );
};
