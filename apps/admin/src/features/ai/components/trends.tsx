import {
  Badge,
  Button,
  DataTable,
  formatDate,
  formatDateTime,
  FormPageSection,
  type IBadgeProps,
  type IDataTableColumn,
  Input,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import { useOutletContext, useRevalidator } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import { saveSetting, type ValueOf } from '../utils/agent-settings';
import { type loadMarket, type MarketSource } from '../utils/market';

type TrendData = Extract<Awaited<ReturnType<typeof loadMarket>>, { readonly tab: 'trends' }>;
type Keywords = ValueOf<'market.trend_keywords'>;

const MAX_KEYWORDS = 20;

const STATUSES: Readonly<
  Record<MarketSource['status'], { readonly label: string; readonly tone: IBadgeProps['tone'] }>
> = {
  ok: { label: 'Bình thường', tone: 'success' },
  degraded: { label: 'Chập chờn', tone: 'warning' },
  blocked: { label: 'Bị chặn, đã dừng', tone: 'danger' },
  off: { label: 'Tắt', tone: 'neutral' },
};
const COLLECTORS: Readonly<Record<string, string>> = {
  trends: 'Google Trends',
  competitor_sites: 'Website đối thủ',
  fixture: 'Dữ liệu mẫu',
};

const momentText = (moment: string | null): string => (moment ? formatDateTime(moment) : 'chưa có');

const KeywordForm = ({ keywords, version }: { readonly keywords: Keywords; readonly version: number }) => {
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [rows, setRows] = useState(() =>
    keywords.map(({ keyword, category }) => ({ id: crypto.randomUUID(), keyword, category: category ?? '' })),
  );
  const change = (id: string, next: { readonly keyword?: string; readonly category?: string }): void => {
    setRows(rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  };
  const save = async (): Promise<void> => {
    const value = rows
      .filter(({ keyword }) => keyword.trim())
      .map(({ keyword, category }) => ({ keyword: keyword.trim(), category: category.trim() || null }));
    const { isDone } = await write(async () => {
      await saveSetting({ key: 'market.trend_keywords', value }, version);
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: 'Đã lưu từ khóa.' });
  };

  return (
    <FormPageSection
      title="Từ khóa xu hướng (Google Trends)"
      description={`Tối đa ${MAX_KEYWORDS} từ khóa. Có thể gắn mỗi từ khóa với đường dẫn của một nhóm sản phẩm.`}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {rows.map(({ id, keyword, category }, index) => (
          <div key={id} className="flex items-center gap-2">
            <Input
              aria-label={`Từ khóa ${index + 1}`}
              placeholder="Từ khóa"
              maxLength={100}
              value={keyword}
              onChange={(event) => {
                change(id, { keyword: event.target.value });
              }}
            />
            <Input
              aria-label={`Nhóm sản phẩm của từ khóa ${index + 1}`}
              placeholder="Nhóm"
              maxLength={255}
              value={category}
              onChange={(event) => {
                change(id, { category: event.target.value });
              }}
            />
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              aria-label={`Bỏ từ khóa ${index + 1}`}
              onClick={() => {
                setRows(rows.filter((row) => row.id !== id));
              }}
            >
              Bỏ
            </Button>
          </div>
        ))}
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            disabled={rows.length >= MAX_KEYWORDS}
            onClick={() => {
              setRows([...rows, { id: crypto.randomUUID(), keyword: '', category: '' }]);
            }}
          >
            Thêm từ khóa
          </Button>
          <Button type="submit" isLoading={isBusy}>
            Lưu từ khóa
          </Button>
        </div>
      </form>
    </FormPageSection>
  );
};

const EVENT_COLUMNS: readonly IDataTableColumn<TrendData['events'][number]>[] = [
  { key: 'name', header: 'Sự kiện', isEssential: true, className: 'min-w-40' },
  {
    key: 'days',
    header: 'Thời gian',
    className: 'whitespace-nowrap',
    render: ({ startsOn, endsOn }) => `${formatDate(startsOn)} – ${formatDate(endsOn)}`,
  },
  { key: 'leadDays', header: 'Chuẩn bị trước', render: ({ leadDays }) => `${leadDays} ngày` },
  {
    key: 'categories',
    header: 'Nhóm sản phẩm',
    render: ({ categories }) => categories.join(', ') || 'Tất cả',
  },
];

export const Trends = ({ keywords, sources, events }: Omit<TrendData, 'tab'>) => {
  const { role } = useOutletContext<IAdminSession>();
  return (
    <>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {role === 'ADMIN' ? (
          <KeywordForm key={keywords.version} keywords={keywords.value} version={keywords.version} />
        ) : (
          <FormPageSection title="Từ khóa xu hướng (Google Trends)">
            <p className="text-sm">
              {keywords.value.map(({ keyword }) => keyword).join(', ') || 'Chưa có từ khóa nào.'}
            </p>
          </FormPageSection>
        )}
        <FormPageSection title="Nguồn dữ liệu tự động">
          {sources.length === 0 ? (
            <p className="text-sm text-muted dark:text-bodydark">AI chưa chạy lượt thu thập nào.</p>
          ) : (
            <ul className="flex flex-col gap-4 text-sm">
              {sources.map(({ name, status, detail, lastRunAt, lastSuccessAt }) => (
                <li key={name}>
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {COLLECTORS[name] ?? name}
                    <Badge tone={STATUSES[status].tone}>{STATUSES[status].label}</Badge>
                  </span>
                  <span className="block text-muted dark:text-bodydark">
                    Lần chạy gần nhất {momentText(lastRunAt)} · thành công gần nhất {momentText(lastSuccessAt)}
                  </span>
                  {detail ? <span className="block text-muted dark:text-bodydark">{detail}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </FormPageSection>
      </div>
      <DataTable
        title="Sự kiện bán lẻ sắp tới"
        columns={EVENT_COLUMNS}
        data={events}
        rowKey={({ id }) => id}
        emptyText="Chưa có sự kiện bán lẻ nào sắp tới. Các dịp mua sắm lớn sẽ hiện tại đây để AI chuẩn bị trước."
        labels={{ tableRegion: 'Sự kiện bán lẻ sắp tới', recordCount: (count) => `${count} sự kiện` }}
      />
    </>
  );
};
