import { Button, Checkbox, DetailPage, FormPageSection } from '@mu/ui';
import { type SubmitEvent, useRef, useState } from 'react';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { ApiProblem } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { areasOf, type ConnectionRequest, PERSONAL_SCOPE, type Scope, withScope } from '../utils/connection';

const PATH = '/api/v1/admin/connections/requests/{requestId}';

interface IWaitingRequest {
  readonly requestId: string;
  /** `undefined`: it has ended, or began in another browser. */
  readonly request: ConnectionRequest | undefined;
}

export const loader = async ({ params: { requestId = '' } }: LoaderFunctionArgs): Promise<IWaitingRequest> => {
  try {
    return { requestId, request: bodyOf(await shopApi.GET(PATH, { params: { path: { requestId } } })) };
  } catch (error) {
    // An id nobody gave out is `invalid_request`.
    if (error instanceof ApiProblem && [400, 404].includes(error.status)) return { requestId, request: undefined };
    throw error;
  }
};

const RequestForm = ({ requestId, request }: { readonly requestId: string; readonly request: ConnectionRequest }) => {
  const { application, returnHost, isOnOwnComputer, scopes } = request;
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  // Who the customers are is a decision of its own.
  const [allowed, setAllowed] = useState<readonly Scope[]>(scopes.filter((scope) => scope !== PERSONAL_SCOPE));
  const [password, setPassword] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [pendingAction, setPendingAction] = useState<'allow' | 'refuse'>();
  const [isLeaving, setIsLeaving] = useState(false);
  const params = { path: { requestId } };
  const isPending = isBusy || isLeaving;

  const answer = async (
    action: 'allow' | 'refuse',
    send: () => Promise<{ readonly continueTo: string }>,
  ): Promise<void> => {
    let next = '';
    const { isDone } = await write(async () => {
      setPendingAction(action);
      try {
        next = (await send()).continueTo;
      } catch (error) {
        setPendingAction(undefined);
        throw error;
      }
    });
    if (!isDone) return;
    // The buttons stay off while the browser goes back to the application.
    setIsLeaving(true);
    window.location.assign(next);
  };
  const allow = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    setIsChecked(true);
    if (!password || allowed.length === 0) {
      focusFirstError(form);
      return;
    }
    await answer('allow', async () => {
      assertDone(await shopApi.POST('/api/v1/admin/auth/step-up', { body: { password } }));
      return bodyOf(await shopApi.POST(`${PATH}/allow`, { params, body: { scopes: [...allowed] } }));
    });
  };

  const choice = (scope: Scope, label: string, description?: string) => (
    <Checkbox
      label={label}
      description={description}
      checked={allowed.includes(scope)}
      onCheckedChange={(checked) => {
        setAllowed(withScope(scopes, allowed, scope, checked === true));
      }}
    />
  );

  return (
    <form ref={form} noValidate className="flex flex-col gap-5" onSubmit={(event) => void allow(event)}>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-muted dark:text-bodydark">Ứng dụng</dt>
        <dd className="font-medium">{application}</dd>
        <dt className="text-muted dark:text-bodydark">Trả quyền về</dt>
        <dd className="font-medium break-all">
          {returnHost}
          {isOnOwnComputer ? ' (máy tính bạn đang dùng)' : null}
        </dd>
      </dl>
      {isOnOwnComputer ? (
        <Alert tone="warning">Chỉ cho phép khi chính bạn vừa bấm đăng nhập trong {application} trên máy này.</Alert>
      ) : null}
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">Ứng dụng được làm gì thay bạn</legend>
        <div className="divide-y divide-line rounded-control border border-line px-3 dark:divide-strokedark dark:border-strokedark">
          {areasOf(scopes).map(({ label, read, write }) => (
            <div key={label} role="group" aria-label={label} className="flex flex-wrap items-center gap-x-4 py-1">
              <span aria-hidden className="min-w-52 flex-1 text-sm">
                {label}
              </span>
              <div className="flex gap-x-4">
                {read ? choice(read, 'Xem') : null}
                {write ? choice(write, 'Thay đổi') : null}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted dark:text-bodydark">
          Việc về tiền, giá, tồn kho, hủy, xóa, đăng hoặc báo cho khách luôn hỏi bạn trước. Khi shop trả tiền hoặc chi
          ngân sách, bạn nhập thêm mã 6 số.
        </p>
        {scopes.includes(PERSONAL_SCOPE)
          ? choice(
              PERSONAL_SCOPE,
              'Xem dữ liệu cá nhân của khách và đối tác',
              'Tên, số điện thoại, địa chỉ, tài khoản ngân hàng và lời nhắn. Không chọn thì ứng dụng không thấy.',
            )
          : null}
        {isChecked && allowed.length === 0 ? <Alert>Chọn ít nhất một quyền, hoặc từ chối.</Alert> : null}
      </fieldset>
      <TextField
        label="Mật khẩu của bạn"
        hint="Quyền hết hạn sau 90 ngày, hoặc sau 30 ngày không dùng. Bạn rút lại được bất cứ lúc nào."
        type="password"
        autoComplete="current-password"
        isRequired
        value={password}
        error={isChecked && !password ? 'Nhập mật khẩu của bạn.' : undefined}
        onValueChange={setPassword}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          isLoading={isPending && pendingAction === 'allow'}
          disabled={isPending || scopes.length === 0}
        >
          Cho phép
        </Button>
        <Button
          variant="secondary"
          isLoading={isPending && pendingAction === 'refuse'}
          disabled={isPending}
          onClick={() => void answer('refuse', async () => bodyOf(await shopApi.POST(`${PATH}/refuse`, { params })))}
        >
          Từ chối
        </Button>
      </div>
    </form>
  );
};

/** Where an application sends an admin who connects it. */
export const Page = () => {
  const { requestId, request } = useLoaderData<typeof loader>();
  return (
    <DetailPage
      title={request ? `Cho ${request.application} kết nối với cửa hàng?` : 'Yêu cầu kết nối đã hết hạn'}
      contentClassName="max-w-xl"
    >
      <FormPageSection title={request ? 'Kiểm tra trước khi cho phép' : 'Kết nối lại từ đầu'}>
        {request ? (
          <RequestForm key={requestId} requestId={requestId} request={request} />
        ) : (
          <p className="text-sm">
            Hãy đóng trang này và kết nối lại từ ứng dụng. Dùng một trình duyệt từ đầu đến cuối và trả lời trong 15
            phút.
          </p>
        )}
      </FormPageSection>
    </DetailPage>
  );
};
