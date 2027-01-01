import { Button, DataTable, formatDate, type IDataTableColumn, Modal, useToast } from '@mu/ui';
import { type RefObject, useId, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { DateField, SelectField, TextField } from '../../../components/forms/fields';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { useWrite } from '../../../hooks/use-write';
import {
  type CampaignDraft,
  type CampaignPage,
  type Competitor,
  competitorOptions,
  fetchCompetitorCampaigns,
  isWebAddress,
  marketEmptyText,
  MAX_LENGTHS,
  textOrNull,
} from '../utils/market';
import { type IRemoval, RemoveDialog } from './remove-dialog';

const PATH = '/api/v1/admin/market/campaigns';
type Campaign = CampaignPage['items'][number];

const EMPTY = { competitorId: '', title: '', category: '', discount: '', startsOn: '', endsOn: '', url: '' };
type Form = typeof EMPTY;

const percentOf = (text: string): number => Number(text.trim().replace(',', '.'));

const errorsOf = ({ competitorId, title, discount, startsOn, endsOn, url }: Form) => ({
  competitor: competitorId ? undefined : 'Hãy chọn đối thủ.',
  title: title.trim().length < 3 ? 'Hãy nhập nội dung chương trình.' : undefined,
  discount:
    discount.trim() && !(percentOf(discount) > 0 && percentOf(discount) <= 100)
      ? 'Mức giảm phải lớn hơn 0 và không quá 100.'
      : undefined,
  end: startsOn && endsOn && endsOn < startsOn ? 'Ngày kết thúc phải sau ngày bắt đầu.' : undefined,
  url: url.trim() && !isWebAddress(url) ? 'Hãy nhập địa chỉ đầy đủ, bắt đầu bằng https://.' : undefined,
});

const dayText = (moment: string | null): string => (moment ? formatDate(moment) : '…');

const COLUMNS: readonly IDataTableColumn<Campaign>[] = [
  { key: 'competitor', header: 'Đối thủ', isEssential: true, render: ({ competitor }) => competitor.name },
  {
    key: 'title',
    header: 'Chương trình',
    isEssential: true,
    className: 'min-w-56',
    render: ({ title, url }) =>
      url ? (
        <a href={url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
          {title}
        </a>
      ) : (
        <span className="font-medium">{title}</span>
      ),
  },
  {
    key: 'discountPercent',
    header: 'Mức giảm',
    render: ({ discountPercent }) => (discountPercent === null ? '—' : `${discountPercent.toLocaleString('vi-VN')}%`),
  },
  {
    key: 'days',
    header: 'Thời gian',
    className: 'whitespace-nowrap',
    render: ({ startsAt, endsAt }) => ((startsAt ?? endsAt) ? `${dayText(startsAt)} – ${dayText(endsAt)}` : '—'),
  },
  { key: 'category', header: 'Nhóm sản phẩm', render: ({ category }) => category ?? 'Tất cả' },
];

interface ICompetitorCampaignsProps {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly competitors: readonly Competitor[];
}

export const CompetitorCampaigns = ({ containerRef, competitors }: ICompetitorCampaignsProps) => {
  const [search, setSearch] = useSearchParams();
  const { role } = useOutletContext<IAdminSession>();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const formId = useId();
  const [form, setForm] = useState<Form>();
  const [isChecked, setIsChecked] = useState(false);
  const [removal, setRemoval] = useState<IRemoval>();
  const found = form ? errorsOf(form) : undefined;
  const errors = isChecked ? found : undefined;

  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const {
    data: campaigns,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef,
    page,
    queryKey: 'campaigns',
    layoutKey: 'campaigns',
    onPageChange: (nextPage) => {
      setSearch({ tab: 'campaigns', ...(nextPage > 1 && { page: String(nextPage) }) }, { replace: true });
    },
    load: fetchCompetitorCampaigns,
  });

  const change = (next: Partial<Form>): void => {
    if (form) setForm({ ...form, ...next });
  };

  const add = async (): Promise<void> => {
    if (!form || !found) return;
    setIsChecked(true);
    if (Object.values(found).some(Boolean)) return;
    const body: CampaignDraft = {
      competitorId: Number(form.competitorId),
      title: form.title.trim(),
      category: textOrNull(form.category),
      discountPercent: form.discount.trim() ? percentOf(form.discount) : null,
      startsOn: textOrNull(form.startsOn),
      endsOn: textOrNull(form.endsOn),
      url: textOrNull(form.url),
    };
    const { isDone } = await write(async () => {
      bodyOf(await shopApi.POST(PATH, { headers: headersFor(body), body }));
      await reload();
    });
    if (!isDone) return;
    setForm(undefined);
    notify({ tone: 'success', title: 'Đã thêm chương trình.' });
  };

  const remove = async (campaignId: number): Promise<void> => {
    const { isDone } = await write(async () => {
      const params = { path: { campaignId } };
      bodyOf(await shopApi.POST(`${PATH}/{campaignId}/remove`, { params, headers: headersFor(campaignId) }));
      await reload();
    });
    if (isDone) notify({ tone: 'success', title: 'Đã xóa chương trình.' });
  };

  const columns: readonly IDataTableColumn<Campaign>[] = [
    ...COLUMNS,
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: ({ id, title, competitor }) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          aria-label={`Xóa ${title}`}
          onClick={() => {
            clearProblem();
            setRemoval({
              title: 'Xóa chương trình này?',
              description: `${competitor.name}: ${title}`,
              remove: () => remove(id),
            });
          }}
        >
          Xóa
        </Button>
      ),
    },
  ];

  return (
    <>
      {problem && !form ? <Alert>{problem}</Alert> : null}
      {loadProblem ? (
        <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
          {loadProblem}
        </LoadProblem>
      ) : null}
      <DataTable
        columns={role === 'ADMIN' ? columns : columns.filter(({ key }) => key !== 'actions')}
        data={campaigns?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText={marketEmptyText(
          role,
          competitors,
          'Chưa có chương trình nào.',
          'Bấm "Thêm chương trình" để ghi lại khuyến mãi của đối thủ.',
        )}
        actions={
          role === 'ADMIN' ? (
            <Button
              size="sm"
              disabled={competitors.length === 0}
              onClick={() => {
                clearProblem();
                setIsChecked(false);
                setForm(EMPTY);
              }}
            >
              Thêm chương trình
            </Button>
          ) : undefined
        }
        pagination={campaigns ? paginationOf(campaigns) : undefined}
        onPageChange={(page) => {
          setSearch({ tab: 'campaigns', page: String(page) });
        }}
        labels={{ tableRegion: 'Chương trình của đối thủ', recordCount: (count) => `${count} chương trình` }}
      />
      <Modal
        isOpen={form !== undefined}
        onOpenChange={() => {
          if (!isBusy) setForm(undefined);
        }}
        title="Thêm chương trình của đối thủ"
        footer={
          <Button type="submit" form={formId} isLoading={isBusy}>
            Thêm chương trình
          </Button>
        }
      >
        {form ? (
          <form
            id={formId}
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void add();
            }}
          >
            <SelectField
              label="Đối thủ"
              isRequired
              placeholder="Chọn đối thủ"
              value={form.competitorId}
              options={competitorOptions(competitors)}
              error={errors?.competitor}
              onValueChange={(competitorId) => {
                change({ competitorId });
              }}
            />
            <TextField
              label="Nội dung chương trình"
              isRequired
              maxLength={MAX_LENGTHS.title}
              value={form.title}
              error={errors?.title}
              onValueChange={(title) => {
                change({ title });
              }}
            />
            <TextField
              label="Mức giảm (%)"
              inputMode="decimal"
              value={form.discount}
              error={errors?.discount}
              onValueChange={(discount) => {
                change({ discount });
              }}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <DateField
                label="Từ ngày"
                value={form.startsOn}
                onValueChange={(startsOn) => {
                  change({ startsOn });
                }}
              />
              <DateField
                label="Đến ngày"
                value={form.endsOn}
                error={errors?.end}
                onValueChange={(endsOn) => {
                  change({ endsOn });
                }}
              />
            </div>
            <TextField
              label="Nhóm sản phẩm của mình"
              hint="Đường dẫn của nhóm, để trống nếu áp dụng cho tất cả."
              maxLength={MAX_LENGTHS.title}
              value={form.category}
              onValueChange={(category) => {
                change({ category });
              }}
            />
            <TextField
              label="Đường dẫn"
              inputMode="url"
              maxLength={MAX_LENGTHS.address}
              value={form.url}
              error={errors?.url}
              onValueChange={(url) => {
                change({ url });
              }}
            />
            {problem ? <Alert>{problem}</Alert> : null}
          </form>
        ) : null}
      </Modal>
      <RemoveDialog
        removal={removal}
        onClose={() => {
          setRemoval(undefined);
        }}
      />
    </>
  );
};
