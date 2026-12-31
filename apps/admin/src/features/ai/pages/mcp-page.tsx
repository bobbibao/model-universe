import { type operations } from '@mu/api-client';
import {
  Button,
  DataTable,
  FormPageSection,
  type IDataTableColumn,
  ListPage,
  SeriesChartCard,
  StatCard,
  Switch,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import { useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { CopyButton } from '../../../components/feedback/copy-button';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { IAdminSession } from '../../session/utils/session';

const PATH = '/api/v1/admin/mcp';
type McpView = operations['AdminMcpController_get_v1']['responses'][200]['content']['application/json'];
type McpTool = McpView['tools'][number];

export const loader = async (): Promise<McpView> => bodyOf(await shopApi.GET(PATH));

const TOOL_LABELS: Readonly<Record<string, { readonly label: string; readonly note: string }>> = {
  search_products: { label: 'Tìm sản phẩm', note: 'Tên, giá và tồn kho lúc hỏi' },
  get_product: { label: 'Xem một sản phẩm', note: 'Mô tả, tình trạng, lỗi, bản khác của cùng mẫu' },
  list_product_filters: { label: 'Danh mục và bộ lọc', note: 'Nhóm, hãng, tỉ lệ, khoảng giá' },
  get_store_policies: { label: 'Chính sách cửa hàng', note: 'Thanh toán, cọc, giao hàng, đổi trả' },
};
const countText = (count: number): string => count.toLocaleString('vi-VN');
const dayText = (day: string): string => day.slice('YYYY-'.length).split('-').toReversed().join('/');

const COUNTS: readonly IDataTableColumn<McpTool>[] = [
  {
    key: 'name',
    header: 'Công cụ',
    isEssential: true,
    className: 'min-w-56',
    render: ({ name, title }) => (
      <>
        <span className="font-medium">{TOOL_LABELS[name]?.label ?? title}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{TOOL_LABELS[name]?.note ?? name}</span>
      </>
    ),
  },
  { key: 'calls', header: 'Lượt gọi', render: ({ calls }) => countText(calls) },
  { key: 'errors', header: 'Lỗi', render: ({ errors }) => countText(errors) },
  { key: 'blocked', header: 'Bị chặn', render: ({ blocked }) => countText(blocked) },
];

interface IMcpChange {
  readonly isOn?: boolean;
  readonly messageLimit?: number;
  readonly closedTools?: readonly string[];
}

const LimitForm = ({ view, isBusy, onSave }: { view: McpView; isBusy: boolean; onSave: (limit: number) => void }) => {
  const { messageLimit, minMessageLimit, maxMessageLimit } = view;
  const [text, setText] = useState(String(messageLimit));
  const [isChecked, setIsChecked] = useState(false);
  const limit = Number(text);
  const isValid = Number.isInteger(limit) && limit >= minMessageLimit && limit <= maxMessageLimit;
  return (
    <form
      noValidate
      className="flex flex-wrap items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (isValid) onSave(limit);
      }}
    >
      <TextField
        className="min-w-0 flex-1"
        label="Số tin mỗi địa chỉ được gửi trong 15 phút"
        hint="Một câu hỏi thường cần khoảng ba tin."
        inputMode="numeric"
        value={text}
        error={isChecked && !isValid ? `Nhập từ ${minMessageLimit} đến ${maxMessageLimit}.` : undefined}
        onValueChange={setText}
      />
      <Button type="submit" variant="secondary" className="mt-7" disabled={limit === messageLimit} isLoading={isBusy}>
        Lưu giới hạn
      </Button>
    </form>
  );
};

/** The door for the assistants of other companies: open or closed, tool by tool, and who used it how much. */
export const Page = () => {
  const view = useLoaderData<typeof loader>();
  const { role } = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const { isOn, address, tools, days, version, messageLimit } = view;
  const canChange = role === 'ADMIN';
  const closed = tools.filter((tool) => !tool.isOn).map(({ name }) => name);
  const sumOf = (key: 'calls' | 'errors' | 'blocked') => tools.reduce((sum, tool) => sum + tool[key], 0);

  const change = async (wanted: IMcpChange): Promise<void> => {
    const { isDone, reason } = await write(async () => {
      const next = { isOn, messageLimit, closedTools: closed, ...wanted };
      const body = { ...next, closedTools: [...next.closedTools], expectedVersion: version };
      bodyOf(await shopApi.PUT(PATH, { body }));
    });
    if (isDone) notify({ tone: 'success', title: 'Đã lưu.' });
    if (isDone || reason === 'SETTINGS_CHANGED') await revalidate();
  };

  const columns: readonly IDataTableColumn<McpTool>[] = [
    ...COUNTS,
    {
      key: 'isOn',
      header: 'Cho phép',
      isEssential: true,
      render: ({ name, isOn: isToolOn, title }) => (
        <Switch
          aria-label={`Cho phép ${TOOL_LABELS[name]?.label ?? title}`}
          checked={isToolOn}
          disabled={!canChange || isBusy}
          onCheckedChange={(isWanted) =>
            void change({ closedTools: isWanted ? closed.filter((tool) => tool !== name) : [...closed, name] })
          }
        />
      ),
    },
  ];

  return (
    <ListPage
      title="Kết nối MCP"
      subtitle="Trợ lý AI của khách (ChatGPT, Claude…) hỏi hàng, giá và chính sách của cửa hàng qua đây. Chỉ đọc những gì ai cũng xem được trên web."
      contentClassName="flex flex-col gap-4"
      banner={problem ? <Alert>{problem}</Alert> : undefined}
    >
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Trạng thái"
          value={isOn ? 'Đang mở' : 'Đã đóng'}
          tone={isOn ? 'lead' : 'warning'}
          detail={isOn ? 'Khách kết nối được' : 'Mọi câu hỏi bị từ chối'}
        />
        <StatCard label="Lượt gọi" value={countText(sumOf('calls'))} detail="30 ngày qua" />
        <StatCard label="Lỗi" value={countText(sumOf('errors'))} detail="Cửa hàng không trả lời được" />
        <StatCard label="Bị chặn" value={countText(sumOf('blocked'))} detail="Đã đóng, đã tắt hoặc hỏi quá nhiều" />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <FormPageSection title="Cho phép" className="p-4 sm:p-5">
          <div className="flex flex-col gap-5">
            <Switch
              label="Mở cho trợ lý AI bên ngoài"
              description="Tắt là đóng ngay, không ảnh hưởng web và trợ lý của cửa hàng."
              checked={isOn}
              disabled={!canChange || isBusy}
              onCheckedChange={(isWanted) => void change({ isOn: isWanted })}
            />
            {canChange ? (
              <LimitForm
                key={version}
                view={view}
                isBusy={isBusy}
                onSave={(limit) => void change({ messageLimit: limit })}
              />
            ) : (
              <p className="text-sm">Mỗi địa chỉ được gửi {countText(messageLimit)} tin trong 15 phút.</p>
            )}
            <div className="text-sm">
              <p className="text-muted dark:text-bodydark">Địa chỉ để khách thêm vào trợ lý</p>
              <p className="flex items-center gap-1 font-medium break-all">
                {address} <CopyButton text={address} name="địa chỉ" />
              </p>
            </div>
          </div>
        </FormPageSection>
        <SeriesChartCard
          title="Lượt gọi theo ngày"
          categories={days.map(({ day }) => dayText(day))}
          series={[
            { name: 'Lượt gọi', type: 'bar', values: days.map(({ calls }) => calls) },
            { name: 'Bị chặn', type: 'bar', color: '#FB7185', values: days.map(({ blocked }) => blocked) },
          ]}
          formatValue={(count) => (Number.isInteger(count) ? countText(count) : '')}
          emptyLabel="Chưa có trợ lý nào hỏi trong 30 ngày qua"
        />
      </div>
      <DataTable
        title="Các công cụ"
        columns={columns}
        data={tools}
        rowKey={({ name }) => name}
        labels={{ tableRegion: 'Các công cụ', recordCount: (count) => `${count} công cụ` }}
      />
    </ListPage>
  );
};
