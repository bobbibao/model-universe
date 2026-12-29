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
import type { ConnectionRequest } from '../utils/connection';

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
  const [canWrite, setCanWrite] = useState(true);
  const [password, setPassword] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const params = { path: { requestId } };

  const answer = async (send: () => Promise<{ readonly continueTo: string }>): Promise<void> => {
    let next = '';
    const { isDone } = await write(async () => {
      next = (await send()).continueTo;
    });
    if (!isDone) return;
    // The buttons stay off while the browser goes back to the application.
    setIsLeaving(true);
    window.location.assign(next);
  };
  const allow = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    setIsChecked(true);
    if (!password) {
      focusFirstError(form);
      return;
    }
    await answer(async () => {
      assertDone(await shopApi.POST('/api/v1/admin/auth/step-up', { body: { password } }));
      const body = { scopes: scopes.filter((scope) => scope !== 'products:write' || canWrite) };
      return bodyOf(await shopApi.POST(`${PATH}/allow`, { params, body }));
    });
  };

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
        <dt className="text-muted dark:text-bodydark">Được làm</dt>
        <dd>
          <ul className="list-disc pl-5">
            {scopes.includes('products:read') ? (
              <li>Xem sản phẩm, giá, tồn kho và đơn hàng, không có tên khách</li>
            ) : null}
            {scopes.includes('products:write') ? <li>Sửa sản phẩm thay bạn</li> : null}
          </ul>
        </dd>
      </dl>
      {isOnOwnComputer ? (
        <Alert tone="warning">Chỉ cho phép khi chính bạn vừa bấm đăng nhập trong {application} trên máy này.</Alert>
      ) : null}
      {scopes.length === 2 ? (
        <Checkbox
          label="Cho sửa sản phẩm. Bỏ chọn thì chỉ được xem."
          checked={canWrite}
          onCheckedChange={(checked) => {
            setCanWrite(checked === true);
          }}
        />
      ) : null}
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
        <Button type="submit" isLoading={isBusy || isLeaving} disabled={scopes.length === 0}>
          Cho phép
        </Button>
        <Button
          variant="secondary"
          disabled={isBusy || isLeaving}
          onClick={() => void answer(async () => bodyOf(await shopApi.POST(`${PATH}/refuse`, { params })))}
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
