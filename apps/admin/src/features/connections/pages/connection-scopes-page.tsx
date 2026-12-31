import { Button, DetailPage, FormPageSection, Select, useToast } from '@mu/ui';
import { type SubmitEvent, useRef, useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import {
  areasOf,
  type Connection,
  missingAreasOf,
  openScopesOf,
  PERSONAL_SCOPE,
  type Scope,
  withScope,
} from '../utils/connection';

/** `undefined`: it has ended, or is the one of another admin. */
export const loader = async ({ params: { connectionId } }: LoaderFunctionArgs): Promise<Connection | undefined> => {
  const { connections } = bodyOf(await shopApi.GET('/api/v1/admin/connections'));
  return connections.find(({ id }) => String(id) === connectionId);
};

const ALLOW = 'allow';
const CHOICES = [
  { value: ALLOW, label: 'Cho phép' },
  { value: 'block', label: 'Chặn' },
];

interface IRow {
  readonly scope: Scope;
  readonly label: string;
}
interface IScopeGroupProps {
  readonly title: string;
  readonly description: string;
  readonly rows: readonly IRow[];
  readonly open: readonly Scope[];
  readonly onChange: (scopes: readonly Scope[], isWanted: boolean) => void;
}

/** One answer for each area, and one above them for all. */
const ScopeGroup = ({ title, description, rows, open, onChange }: IScopeGroupProps) => {
  const choice = (name: string, scopes: readonly Scope[]) => {
    const openCount = scopes.filter((scope) => open.includes(scope)).length;
    const isMixed = openCount > 0 && openCount < scopes.length;
    return (
      <Select
        aria-label={name}
        options={CHOICES}
        value={isMixed ? '' : openCount > 0 ? ALLOW : 'block'}
        placeholder="Từng khu"
        className="w-36 shrink-0"
        onValueChange={(next) => {
          onChange(scopes, next === ALLOW);
        }}
      />
    );
  };
  if (rows.length === 0) return null;
  return (
    <section aria-label={title} className="rounded-control border border-line dark:border-strokedark">
      <div className="flex items-center justify-between gap-4 border-b border-line p-3 dark:border-strokedark">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">
            {title} <span className="font-normal text-muted dark:text-bodydark">({rows.length} khu)</span>
          </h3>
          <p className="text-xs text-muted dark:text-bodydark">{description}</p>
        </div>
        {choice(
          `${title}: tất cả`,
          rows.map(({ scope }) => scope),
        )}
      </div>
      <ul className="divide-y divide-line px-3 dark:divide-strokedark">
        {rows.map(({ scope, label }) => (
          <li key={scope} className="flex items-center justify-between gap-4 py-2">
            <span className="min-w-0 text-sm">{label}</span>
            {choice(`${title}: ${label}`, [scope])}
          </li>
        ))}
      </ul>
    </section>
  );
};

const ScopesForm = ({ connection }: { readonly connection: Connection }) => {
  const { id, application, scopes } = connection;
  const before = openScopesOf(connection);
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(before);
  const [password, setPassword] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const isOpening = open.some((scope) => !before.includes(scope));
  const isChanged = isOpening || open.length !== before.length;
  const missing = missingAreasOf(scopes);
  const areas = areasOf(scopes);

  const change = (changed: readonly Scope[], isWanted: boolean): void => {
    setOpen(changed.reduce((allowed, scope) => withScope(scopes, allowed, scope, isWanted), open));
  };
  const save = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    setIsChecked(true);
    if (isOpening && !password) {
      focusFirstError(form);
      return;
    }
    const { isDone, reason } = await write(async () => {
      if (isOpening) assertDone(await shopApi.POST('/api/v1/admin/auth/step-up', { body: { password } }));
      assertDone(
        await shopApi.PUT('/api/v1/admin/connections/{connectionId}/scopes', {
          params: { path: { connectionId: id } },
          body: { scopes: [...open], expectedScopes: [...before] },
        }),
      );
    });
    if (isDone) notify({ tone: 'success', title: `Đã lưu quyền của ${application}.` });
    if (isDone || reason === 'SETTINGS_CHANGED' || reason === 'CONNECTION_ENDED') await revalidate();
  };

  return (
    <form ref={form} noValidate className="flex flex-col gap-5" onSubmit={(event) => void save(event)}>
      <ScopeGroup
        title="Chỉ xem"
        description="Đọc thông tin, không thay đổi gì."
        rows={[
          ...areas.flatMap(({ label, read }) => (read ? [{ scope: read, label }] : [])),
          ...(scopes.includes(PERSONAL_SCOPE)
            ? [{ scope: PERSONAL_SCOPE, label: 'Dữ liệu cá nhân của khách và đối tác' }]
            : []),
        ]}
        open={open}
        onChange={change}
      />
      <ScopeGroup
        title="Thay đổi"
        description="Thêm, sửa, xóa. Chặn xem một khu là chặn luôn thay đổi ở khu đó."
        rows={areas.flatMap(({ label, write: scope }) => (scope ? [{ scope, label }] : []))}
        open={open}
        onChange={change}
      />
      <div className="flex flex-col gap-1 text-xs text-muted dark:text-bodydark">
        <p>
          Cho phép không bỏ bước xác nhận: việc về tiền, giá, tồn kho, hủy, xóa vẫn phải xác nhận, và khi shop trả tiền
          hoặc chi ngân sách vẫn cần mã 6 số.
        </p>
        <p>Muốn được hỏi trước mỗi lần dùng công cụ thì chọn trong phần quyền của chính ứng dụng.</p>
        {missing.length > 0 ? (
          <p>Chưa cấp lúc kết nối: {missing.join('; ')}. Muốn thêm thì kết nối lại từ ứng dụng.</p>
        ) : null}
      </div>
      {isOpening ? (
        <TextField
          label="Mật khẩu của bạn"
          hint="Cần khi mở lại quyền đã chặn."
          type="password"
          autoComplete="current-password"
          isRequired
          value={password}
          error={isChecked && !password ? 'Nhập mật khẩu của bạn.' : undefined}
          onValueChange={setPassword}
        />
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      <div>
        <Button type="submit" isLoading={isBusy} disabled={!isChanged}>
          Lưu
        </Button>
      </div>
    </form>
  );
};

/** What one application may do, for each area of the shop. The server holds to it at the next call. */
export const Page = () => {
  const connection = useLoaderData<typeof loader>();
  return (
    <DetailPage
      title={connection ? `Quyền của ${connection.application}` : 'Kết nối này đã kết thúc'}
      subtitle={connection ? `${connection.returnHost}, thay cho ${connection.allowedBy}` : undefined}
      contentClassName="max-w-2xl"
      backAction={
        <Button asChild variant="ghost">
          <Link to="/ai/connections">Ứng dụng kết nối</Link>
        </Button>
      }
    >
      {connection ? (
        <FormPageSection
          title="Quyền theo từng khu"
          description="Chọn ứng dụng được làm gì. Có hiệu lực ngay từ lần gọi tiếp theo."
        >
          <ScopesForm key={openScopesOf(connection).join()} connection={connection} />
        </FormPageSection>
      ) : (
        <p className="text-sm">Ứng dụng muốn làm việc tiếp thì phải kết nối lại.</p>
      )}
    </DetailPage>
  );
};
