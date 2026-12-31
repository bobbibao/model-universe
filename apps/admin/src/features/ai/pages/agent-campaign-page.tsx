import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  formatDateTime,
  FormPageSection,
  formatVnd,
  type IDataTableColumn,
  ListPage,
  Pagination,
  useToast,
} from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Link, useLoaderData, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { proposalPath } from '../utils/proposal';
import { AD_PLATFORMS, type AgentCampaign, loadAgentCampaigns, PER_PAGE } from '../../marketing/utils/marketing';
import { MarketingStatusBadge } from '../../marketing/components/marketing-status';

export { loadAgentCampaigns as loader };

type Ad = AgentCampaign['ads'][number];
type Stop =
  { readonly kind: 'all' } | { readonly kind: 'ad' | 'campaign'; readonly ref: string; readonly name: string };

/** Stopping is always allowed; the agent needs a new approval to start again. */
const stopping = (stop: Stop, headers: { readonly 'idempotency-key': string }) => {
  if (stop.kind === 'all') return shopApi.POST('/api/v1/admin/marketing/ads/pause', { headers });
  const params = { path: { ref: stop.ref } };
  return stop.kind === 'ad'
    ? shopApi.POST('/api/v1/admin/marketing/ads/{ref}/pause', { params, headers })
    : shopApi.POST('/api/v1/admin/marketing/campaigns/{ref}/end', { params, headers });
};

const questionOf = (stop: Stop): { readonly title: string; readonly description: string; readonly label: string } => {
  switch (stop.kind) {
    case 'all':
      return {
        title: 'Tạm dừng toàn bộ quảng cáo của AI?',
        description: 'Mọi quảng cáo đang chạy của AI sẽ dừng. Các quản trị viên sẽ nhận được thông báo.',
        label: 'Tạm dừng tất cả',
      };
    case 'ad':
      return {
        title: 'Tạm dừng quảng cáo này?',
        description: `${stop.name} sẽ ngừng phân phối trên nền tảng.`,
        label: 'Tạm dừng',
      };
    case 'campaign':
      return {
        title: `Kết thúc ${stop.name}?`,
        description:
          'Mã giảm giá, giảm giá sản phẩm và quảng cáo của chiến dịch sẽ dừng. Ngân sách chưa chi được hoàn lại.',
        label: 'Kết thúc chiến dịch',
      };
  }
};

const adColumns = (onPause: (ad: Ad) => void): readonly IDataTableColumn<Ad>[] => [
  {
    key: 'platform',
    header: 'Quảng cáo',
    isEssential: true,
    render: ({ platform, ref }) => (
      <>
        <span className="font-medium">{AD_PLATFORMS[platform]}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{ref}</span>
      </>
    ),
  },
  { key: 'status', header: 'Trạng thái', render: ({ status }) => <MarketingStatusBadge status={status} /> },
  {
    key: 'dailyBudgetVnd',
    header: 'Mỗi ngày',
    className: 'whitespace-nowrap tabular-nums',
    render: ({ dailyBudgetVnd }) => formatVnd(dailyBudgetVnd),
  },
  {
    key: 'spentVnd',
    header: 'Đã chi / tổng',
    className: 'whitespace-nowrap tabular-nums',
    render: ({ spentVnd, totalBudgetVnd }) => `${formatVnd(spentVnd)} / ${formatVnd(totalBudgetVnd)}`,
  },
  {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    isEssential: true,
    render: (ad) =>
      ad.status === 'active' ? (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          aria-label={`Tạm dừng ${ad.ref}`}
          onClick={() => {
            onPause(ad);
          }}
        >
          Tạm dừng
        </Button>
      ) : null,
  },
];

const Part = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <div className="text-sm">
    <h3 className="mb-1 font-semibold">{title}</h3>
    {children}
  </div>
);

interface ICampaignProps {
  readonly campaign: AgentCampaign;
  readonly onStop: (stop: Stop) => void;
}

const Campaign = ({ campaign, onStop }: ICampaignProps) => {
  const { ref, status, startsAt, endsAt, budgetVnd, threadId, ads, posts, coupons, activeDiscounts } = campaign;
  const name = campaign.name || ref;
  return (
    <FormPageSection
      title={
        <span className="flex flex-wrap items-center gap-2">
          {name} <MarketingStatusBadge status={status} />
        </span>
      }
      description={
        <>
          {startsAt ? formatDateTime(startsAt) : 'Chưa bắt đầu'} – {endsAt ? formatDateTime(endsAt) : 'chưa hẹn ngày'} ·
          Ngân sách {formatVnd(budgetVnd)}
          {threadId ? (
            <>
              {' · '}
              <Link to={proposalPath(threadId)} className="hover:underline">
                Xem đề xuất
              </Link>
            </>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {ads.length > 0 ? (
          <DataTable
            columns={adColumns((ad) => {
              onStop({ kind: 'ad', ref: ad.ref, name: `Quảng cáo ${ad.ref}` });
            })}
            data={ads}
            rowKey={(ad) => ad.ref}
            labels={{ tableRegion: `Quảng cáo của ${name}`, recordCount: (count) => `${count} quảng cáo` }}
          />
        ) : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <Part title="Bài đăng Facebook">
            {posts.length === 0 ? <p className="text-muted dark:text-bodydark">Không có</p> : null}
            {posts.map((post) => (
              <p key={post.ref} className="flex flex-wrap items-center gap-2 py-1">
                {post.link ? (
                  <a href={post.link} target="_blank" rel="noreferrer" className="hover:underline">
                    {post.ref}
                  </a>
                ) : (
                  post.ref
                )}
                <MarketingStatusBadge status={post.status} />
                {post.at ? <span className="text-muted dark:text-bodydark">{formatDateTime(post.at)}</span> : null}
              </p>
            ))}
          </Part>
          <Part title="Khuyến mãi">
            <p className="text-muted dark:text-bodydark">Giảm giá sản phẩm đang chạy: {activeDiscounts}</p>
            {coupons.map(({ code, percent, isUsable }) => (
              <p key={code} className="flex flex-wrap items-center gap-2 py-1">
                {code} giảm {percent}% <MarketingStatusBadge status={isUsable ? 'active' : 'ended'} />
              </p>
            ))}
          </Part>
        </div>
        {status === 'draft' || status === 'active' || status === 'paused' ? (
          <Button
            variant="secondary"
            className="self-start text-danger"
            onClick={() => {
              onStop({ kind: 'campaign', ref, name });
            }}
          >
            Kết thúc chiến dịch
          </Button>
        ) : null}
      </div>
    </FormPageSection>
  );
};

/** What the agent runs with an approval, and the ways to stop it. */
export const Page = () => {
  const { items, page, total, activeAds } = useLoaderData<typeof loadAgentCampaigns>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, headersFor, problem, clearProblem } = useWrite();
  const [stop, setStop] = useState<Stop>();
  const question = stop && questionOf(stop);

  const ask = (next: Stop): void => {
    clearProblem();
    setStop(next);
  };
  const confirm = async (wanted: Stop): Promise<void> => {
    await write(async () => {
      const { unconfirmedAds } = bodyOf(await stopping(wanted, headersFor(wanted)));
      await revalidate();
      notify(
        unconfirmedAds > 0
          ? {
              tone: 'warning',
              title: `${unconfirmedAds} quảng cáo chưa được nền tảng xác nhận. Hệ thống sẽ tự thử lại mỗi phút.`,
            }
          : { tone: 'success', title: wanted.kind === 'campaign' ? 'Đã kết thúc chiến dịch.' : 'Đã tạm dừng.' },
      );
    });
  };

  return (
    <ListPage
      title="Chiến dịch của AI"
      subtitle={`${activeAds} quảng cáo đang chạy`}
      actions={
        <Button
          variant="danger"
          disabled={activeAds === 0}
          onClick={() => {
            ask({ kind: 'all' });
          }}
        >
          Tạm dừng toàn bộ quảng cáo
        </Button>
      }
      banner={problem ? <Alert>{problem}</Alert> : undefined}
    >
      {items.length === 0 ? (
        <EmptyState
          iconName="megaphone"
          title="AI chưa tạo chiến dịch nào"
          description="Chiến dịch khuyến mãi và quảng cáo do AI tạo sẽ hiện tại đây."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {items.map((campaign) => (
            <Campaign key={campaign.ref} campaign={campaign} onStop={ask} />
          ))}
        </div>
      )}
      {total > PER_PAGE ? (
        <Pagination
          page={page}
          totalPages={Math.ceil(total / PER_PAGE)}
          onPageChange={(next) => {
            setSearch({ page: String(next) });
          }}
        />
      ) : null}
      {stop && question ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setStop(undefined);
          }}
          tone="danger"
          title={question.title}
          description={question.description}
          confirmLabel={question.label}
          onConfirm={() => confirm(stop)}
        />
      ) : null}
    </ListPage>
  );
};
