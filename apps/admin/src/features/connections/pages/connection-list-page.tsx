import {
  Button,
  ConfirmDialog,
  DataTable,
  formatDate,
  formatDateTime,
  FormPageSection,
  type IDataTableColumn,
  ListPage,
  Switch,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { CopyButton } from '../../../components/feedback/copy-button';
import { useWrite } from '../../../hooks/use-write';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { IAdminSession } from '../../session/utils/session';
import { ApplicationLog, loadApplicationWork } from '../components/application-log';
import { type Connection, type ConnectionSwitch, openScopesOf, scopesText, SWITCHES } from '../utils/connection';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const page = Math.max(1, Math.trunc(Number(new URL(request.url).searchParams.get('page'))) || 1);
  const [view, work] = await Promise.all([shopApi.GET('/api/v1/admin/connections'), loadApplicationWork(page)]);
  return { ...bodyOf(view), work };
};

const COLUMNS: readonly IDataTableColumn<Connection>[] = [
  {
    key: 'application',
    header: 'Ứng dụng',
    isEssential: true,
    className: 'min-w-40',
    render: ({ application, returnHost }) => (
      <>
        <span className="font-medium">{application}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{returnHost}</span>
      </>
    ),
  },
  {
    key: 'scopes',
    header: 'Quyền',
    className: 'min-w-28',
    render: (connection) => scopesText(openScopesOf(connection)) || 'Đang chặn tất cả',
  },
  { key: 'allowedBy', header: 'Người cho phép', className: 'min-w-32', render: ({ allowedBy }) => allowedBy },
  {
    key: 'lastUsedAt',
    header: 'Dùng lần cuối',
    render: ({ lastUsedAt }) => (lastUsedAt === null ? 'Chưa dùng' : formatDateTime(lastUsedAt)),
  },
  { key: 'expiresAt', header: 'Hết hạn', render: ({ expiresAt }) => formatDate(expiresAt) },
];

/** Claude, ChatGPT and others that work in the name of an admin, and what they did. */
export const Page = () => {
  const { switches, isConfigured, address, customerCount, connections, work } = useLoaderData<typeof loader>();
  const { isOwner } = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [leaving, setLeaving] = useState<Connection>();

  const isOn = switches.some((known) => known.name === 'admin' && known.isOn);
  const canSwitch = isOwner && !isBusy && (isOn || isConfigured);

  const change = async ({ name, version }: ConnectionSwitch, isWanted: boolean): Promise<void> => {
    const { isDone, reason } = await write(async () => {
      const body = { name, isOn: isWanted, expectedVersion: version };
      assertDone(await shopApi.PUT('/api/v1/admin/connections/switch', { body }));
    });
    if (isDone) notify({ tone: 'success', title: `${isWanted ? 'Đã bật' : 'Đã tắt'}: ${SWITCHES[name].label}` });
    if (isDone || reason === 'SETTINGS_CHANGED') await revalidate();
  };
  const withdraw = async ({ id, application }: Connection): Promise<void> => {
    const { isDone, reason } = await write(async () => {
      const params = { path: { connectionId: id } };
      assertDone(await shopApi.DELETE('/api/v1/admin/connections/{connectionId}', { params }));
    });
    setLeaving(undefined);
    if (isDone) notify({ tone: 'success', title: `Đã rút quyền của ${application}.` });
    if (isDone || reason === 'CONNECTION_ENDED') await revalidate();
  };

  const columns: readonly IDataTableColumn<Connection>[] = [
    ...COLUMNS,
    {
      key: 'manage',
      header: 'Quản lý',
      isEssential: true,
      render: (connection) => (
        <span className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="secondary">
            <Link
              to={`/ai/connections/${connection.id}`}
              aria-label={`Chỉnh quyền của ${connection.application}, ${connection.allowedBy}`}
            >
              Chỉnh
            </Link>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Rút quyền của ${connection.application}, ${connection.allowedBy}`}
            disabled={isBusy}
            onClick={() => {
              setLeaving(connection);
            }}
          >
            Rút
          </Button>
        </span>
      ),
    },
  ];

  return (
    <ListPage
      title="Ứng dụng kết nối"
      subtitle="Claude, ChatGPT và Claude Code làm việc với cửa hàng thay cho người đã cho phép."
      contentClassName="flex flex-col gap-4"
      banner={problem ? <Alert>{problem}</Alert> : undefined}
    >
      <FormPageSection title="Cho phép" className="p-4 sm:p-5">
        <div className="flex flex-col gap-5">
          {switches.map((known) => (
            <Switch
              key={known.name}
              {...SWITCHES[known.name]}
              checked={known.isOn}
              disabled={!isOwner || isBusy || (!known.isOn && !isConfigured)}
              onCheckedChange={(isWanted) => void change(known, isWanted)}
            />
          ))}
          {isOwner ? null : <p className="text-sm text-muted dark:text-bodydark">Chỉ chủ cửa hàng bật và tắt được.</p>}
          {isConfigured ? null : (
            <Alert tone="warning">
              Máy chủ chưa cấu hình khóa kết nối ứng dụng nên chưa bật được. Hãy báo người quản lý hệ thống thiết lập
              rồi tải lại trang.
            </Alert>
          )}
          {isOn ? (
            <div className="text-sm">
              <p className="text-muted dark:text-bodydark">
                Địa chỉ của quản trị viên, để thêm vào Claude, ChatGPT hoặc Claude Code
              </p>
              <p className="flex items-center gap-1 font-medium break-all">
                {address} <CopyButton text={address} name="địa chỉ" />
              </p>
            </div>
          ) : null}
          {customerCount > 0 ? <p className="text-sm">Khách đang có {customerCount} ứng dụng kết nối.</p> : null}
        </div>
      </FormPageSection>
      <DataTable
        title={isOwner ? 'Kết nối của quản trị viên' : 'Kết nối của bạn'}
        columns={columns}
        data={connections}
        rowKey={({ id }) => String(id)}
        labels={{ tableRegion: 'Các kết nối', recordCount: (count) => `${count} kết nối` }}
        emptyText={
          isOn
            ? 'Chưa có ứng dụng nào. Thêm địa chỉ ở trên vào ứng dụng, rồi cho phép.'
            : canSwitch
              ? 'Chưa có ứng dụng nào. Bật mục Cho phép ở trên để bắt đầu kết nối ứng dụng.'
              : 'Chưa có ứng dụng nào.'
        }
      />
      <ApplicationLog work={work} />
      {leaving ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setLeaving(undefined);
          }}
          tone="danger"
          title={`Rút quyền của ${leaving.application}?`}
          description="Ứng dụng mất quyền ngay. Muốn dùng lại thì phải kết nối và cho phép lại từ đầu."
          confirmLabel="Rút quyền"
          onConfirm={() => withdraw(leaving)}
        />
      ) : null}
    </ListPage>
  );
};
