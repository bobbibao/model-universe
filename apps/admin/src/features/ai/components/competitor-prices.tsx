import {
  Button,
  DataTable,
  formatDate,
  formatIsoDateInTimeZone,
  formatVnd,
  type IDataTableColumn,
  Modal,
  Switch,
  useToast,
} from '@mu/ui';
import { type RefObject, useId, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { DateField, MoneyField, SelectField, TextField } from '../../../components/forms/fields';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { useWrite } from '../../../hooks/use-write';
import { ProductPicker } from '../../products/components/product-picker';
import {
  type Competitor,
  competitorOptions,
  fetchCompetitorPrices,
  isWebAddress,
  marketEmptyText,
  MAX_LENGTHS,
  type PriceDraft,
  type PricePage,
  SOURCES,
  textOrNull,
} from '../utils/market';
import { PriceImport } from './price-import';
import { type IRemoval, RemoveDialog } from './remove-dialog';

const PATH = '/api/v1/admin/market/prices';
type Price = PricePage['items'][number];

interface IForm {
  readonly competitorId: string;
  readonly product: { readonly sku: string; readonly name: string } | null;
  readonly url: string;
  readonly title: string;
  readonly priceVnd: number | null;
  readonly observedOn: string;
  readonly isWatched: boolean;
}

const emptyForm = (): IForm => ({
  competitorId: '',
  product: null,
  url: '',
  title: '',
  priceVnd: null,
  observedOn: formatIsoDateInTimeZone(new Date()),
  isWatched: false,
});

const errorsOf = ({ competitorId, product, url, priceVnd, observedOn, isWatched }: IForm) => ({
  competitor: competitorId ? undefined : 'Hãy chọn đối thủ.',
  product: (product ?? url.trim()) ? undefined : 'Hãy chọn sản phẩm của mình hoặc nhập đường dẫn của đối thủ.',
  price: priceVnd ? undefined : 'Hãy nhập giá của đối thủ.',
  url: (isWatched || url.trim()) && !isWebAddress(url) ? 'Hãy nhập địa chỉ đầy đủ, bắt đầu bằng https://.' : undefined,
  day: observedOn ? undefined : 'Hãy chọn ngày.',
});

/** How their price compares with ours: `-10` when they ask a tenth less. */
const gapPercent = (theirsVnd: number, oursVnd: number): number => ((theirsVnd - oursVnd) / oursVnd) * 100;

const Gap = ({ price: { priceVnd, ourProduct } }: { readonly price: Price }) => {
  if (!ourProduct?.listPriceVnd) return '—';
  const gap = gapPercent(priceVnd, ourProduct.listPriceVnd);
  return (
    <span className={gap < 0 ? 'text-danger' : 'text-success'}>
      {gap > 0 ? '+' : ''}
      {gap.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
    </span>
  );
};

const COLUMNS: readonly IDataTableColumn<Price>[] = [
  {
    key: 'observedAt',
    header: 'Ngày',
    className: 'whitespace-nowrap',
    render: ({ observedAt }) => formatDate(observedAt),
  },
  { key: 'competitor', header: 'Đối thủ', isEssential: true, render: ({ competitor }) => competitor.name },
  {
    key: 'product',
    header: 'Sản phẩm',
    isEssential: true,
    className: 'min-w-56',
    render: ({ ourProduct, title, url }) => (
      <>
        <span className="line-clamp-1 font-medium">{ourProduct?.name ?? title ?? '—'}</span>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted dark:text-bodydark">
          {ourProduct ? <span className="line-clamp-1 break-all">{ourProduct.sku}</span> : null}
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" className="hover:underline">
              Trang của đối thủ
            </a>
          ) : null}
        </span>
      </>
    ),
  },
  {
    key: 'priceVnd',
    header: 'Giá đối thủ',
    className: 'whitespace-nowrap tabular-nums',
    render: ({ priceVnd }) => formatVnd(priceVnd),
  },
  { key: 'gap', header: 'So với giá mình', className: 'tabular-nums', render: (price) => <Gap price={price} /> },
  {
    key: 'source',
    header: 'Nguồn',
    className: 'whitespace-nowrap',
    render: ({ source, isWatched }) => (
      <>
        {SOURCES[source]}
        {isWatched ? <span className="block text-xs text-muted dark:text-bodydark">Theo dõi tự động</span> : null}
      </>
    ),
  },
];

interface ICompetitorPricesProps {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly competitors: readonly Competitor[];
}

export const CompetitorPrices = ({ containerRef, competitors }: ICompetitorPricesProps) => {
  const [search, setSearch] = useSearchParams();
  const { role } = useOutletContext<IAdminSession>();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const formId = useId();
  const [form, setForm] = useState<IForm>();
  const [isChecked, setIsChecked] = useState(false);
  const [removal, setRemoval] = useState<IRemoval>();
  const found = form ? errorsOf(form) : undefined;
  const errors = isChecked ? found : undefined;

  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const {
    data: prices,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef,
    page,
    queryKey: 'prices',
    layoutKey: 'prices',
    onPageChange: (nextPage) => {
      setSearch({ tab: 'prices', ...(nextPage > 1 && { page: String(nextPage) }) }, { replace: true });
    },
    load: fetchCompetitorPrices,
  });

  const change = (next: Partial<IForm>): void => {
    if (form) setForm({ ...form, ...next });
  };

  const add = async (): Promise<void> => {
    if (!form || !found) return;
    setIsChecked(true);
    const { priceVnd } = form;
    if (priceVnd === null || Object.values(found).some(Boolean)) return;
    const body: PriceDraft = {
      competitorId: Number(form.competitorId),
      sku: form.product?.sku ?? null,
      url: textOrNull(form.url),
      title: textOrNull(form.title),
      priceVnd,
      observedOn: form.observedOn,
      isWatched: form.isWatched,
    };
    const { isDone } = await write(async () => {
      bodyOf(await shopApi.POST(PATH, { headers: headersFor(body), body }));
      await reload();
    });
    if (!isDone) return;
    setForm(undefined);
    notify({ tone: 'success', title: 'Đã thêm giá.' });
  };

  const remove = async (priceId: number): Promise<void> => {
    const { isDone } = await write(async () => {
      const params = { path: { priceId } };
      bodyOf(await shopApi.POST(`${PATH}/{priceId}/remove`, { params, headers: headersFor(priceId) }));
      await reload();
    });
    if (isDone) notify({ tone: 'success', title: 'Đã xóa giá.' });
  };

  const columns: readonly IDataTableColumn<Price>[] = [
    ...COLUMNS,
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: ({ id, competitor, priceVnd }) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-danger"
          aria-label={`Xóa giá ${formatVnd(priceVnd)} của ${competitor.name}`}
          onClick={() => {
            clearProblem();
            setRemoval({
              title: 'Xóa giá này?',
              description: `${competitor.name}: ${formatVnd(priceVnd)}`,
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
        data={prices?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText={marketEmptyText(
          role,
          competitors,
          'Chưa có giá đối thủ nào.',
          'Bấm "Thêm giá" hoặc nhập từ tệp CSV để AI theo dõi chênh lệch giá.',
        )}
        actions={
          role === 'ADMIN' ? (
            <>
              <PriceImport onImported={reload} />
              <Button
                size="sm"
                disabled={competitors.length === 0}
                onClick={() => {
                  clearProblem();
                  setIsChecked(false);
                  setForm(emptyForm());
                }}
              >
                Thêm giá
              </Button>
            </>
          ) : undefined
        }
        pagination={prices ? paginationOf(prices) : undefined}
        onPageChange={(page) => {
          setSearch({ tab: 'prices', page: String(page) });
        }}
        storageKey="admin-market-prices"
        labels={{ tableRegion: 'Giá của đối thủ', recordCount: (count) => `${count} giá` }}
      />
      <Modal
        isOpen={form !== undefined}
        onOpenChange={() => {
          if (!isBusy) setForm(undefined);
        }}
        title="Thêm giá đối thủ"
        footer={
          <Button type="submit" form={formId} isLoading={isBusy}>
            Thêm giá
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
            {form.product ? (
              <div className="flex items-center justify-between gap-3 rounded-control border border-ivory-line px-4 py-2 text-sm dark:border-strokedark">
                <span>
                  <span className="font-medium">{form.product.name}</span>
                  <span className="block text-xs text-muted dark:text-bodydark">{form.product.sku}</span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    change({ product: null });
                  }}
                >
                  Đổi
                </Button>
              </div>
            ) : (
              <div>
                <ProductPicker
                  label="Sản phẩm của mình"
                  onPick={({ sku, name }) => {
                    change({ product: { sku, name } });
                  }}
                />
                {errors?.product ? (
                  <p role="alert" className="mt-1.5 text-sm text-danger">
                    {errors.product}
                  </p>
                ) : null}
              </div>
            )}
            <MoneyField
              label="Giá của đối thủ"
              isRequired
              valueVnd={form.priceVnd}
              error={errors?.price}
              onValueVndChange={(priceVnd) => {
                change({ priceVnd });
              }}
            />
            <TextField
              label="Đường dẫn sản phẩm của đối thủ"
              inputMode="url"
              maxLength={MAX_LENGTHS.address}
              value={form.url}
              error={errors?.url}
              onValueChange={(url) => {
                change({ url });
              }}
            />
            <TextField
              label="Tên sản phẩm của đối thủ"
              maxLength={MAX_LENGTHS.title}
              value={form.title}
              onValueChange={(title) => {
                change({ title });
              }}
            />
            <DateField
              label="Ngày quan sát"
              isRequired
              value={form.observedOn}
              error={errors?.day}
              onValueChange={(observedOn) => {
                change({ observedOn });
              }}
            />
            <Switch
              label="Theo dõi tự động trang này"
              description="Chỉ dùng được với trang trên website riêng của đối thủ."
              checked={form.isWatched}
              onCheckedChange={(isWatched) => {
                change({ isWatched });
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
