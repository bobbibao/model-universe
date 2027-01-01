import { Button, Checkbox, FormPageSection, Skeleton, useToast } from '@mu/ui';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { ADMIN_SCOPE_LABELS, type Customer } from '../utils/customer';

const SCOPES = {
  ADMIN: [
    { value: 'finance', label: `${ADMIN_SCOPE_LABELS.finance}: kiểm tiền, duyệt hoàn tiền` },
    { value: 'compliance', label: `${ADMIN_SCOPE_LABELS.compliance}: pháp lý, quyền sở hữu` },
  ],
  STAFF: [
    { value: 'shop', label: 'Bán hàng: đơn hàng, sản phẩm, giao hàng' },
    { value: 'ai', label: 'Vận hành AI: xem đề xuất và làm việc AI giao, không duyệt' },
    { value: 'warehouse', label: 'Kho đồ lẻ: thêm, sửa bản nháp và nhập xuất kho đồ lẻ' },
    { value: 'warehouse-costs', label: 'Kho đồ lẻ: xem giá vốn' },
    { value: 'warehouse-counts', label: 'Kho đồ lẻ: sửa số tồn khi kiểm kho' },
    { value: 'collaborator', label: 'Cộng tác viên đồ lẻ: thêm bản nháp, ảnh, mô tả và mô hình tương thích' },
  ],
} as const;
type ScopedRole = keyof typeof SCOPES;
type Scope = (typeof SCOPES)[ScopedRole][number]['value'];
const REASON_MAX = 1000;
const PER_PAGE = 100;

const loadScopes = async (userId: number, role: ScopedRole): Promise<readonly Scope[]> => {
  const params = { query: { perPage: PER_PAGE } };
  const { items } = bodyOf(await shopApi.GET('/api/v1/admin/commerce/access', { params }));
  const scopes = items.find(({ id }) => id === userId)?.commerceScopes ?? [];
  // Staff nobody decided about work in the shop.
  return role === 'STAFF' && scopes.length === 0 ? ['shop'] : scopes;
};

const ScopesForm = ({ userId, role }: { readonly userId: number; readonly role: ScopedRole }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [scopes, setScopes] = useState<readonly Scope[]>();
  const [loadProblem, setLoadProblem] = useState<string>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    let isGone = false;
    loadScopes(userId, role).then(
      (found) => {
        if (!isGone) setScopes(found);
      },
      (error: unknown) => {
        if (!isGone) setLoadProblem(problemMessage(error));
      },
    );
    return () => {
      isGone = true;
    };
  }, [userId, role, loadAttempt]);

  if (loadProblem)
    return (
      <LoadProblem
        onRetry={() => {
          setLoadProblem(undefined);
          setLoadAttempt((attempt) => attempt + 1);
        }}
      >
        {loadProblem}
      </LoadProblem>
    );
  if (!scopes) return <Skeleton className="h-24" />;

  const isNowhere = role === 'STAFF' && scopes.length === 0;
  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!reason.trim() || isNowhere) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      const body = { scopes: [...scopes], reason: reason.trim() };
      bodyOf(await shopApi.POST('/api/v1/admin/commerce/access/{userId}', { params: { path: { userId } }, body }));
    });
    if (!isDone) return;
    notify({ tone: 'success', title: 'Đã lưu quyền.' });
    setReason('');
    setIsChecked(false);
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {SCOPES[role].map(({ value, label }) => (
        <Checkbox
          key={value}
          label={label}
          checked={scopes.includes(value)}
          onCheckedChange={(checked) => {
            setScopes([...scopes.filter((scope) => scope !== value), ...(checked === true ? [value] : [])]);
          }}
        />
      ))}
      {isChecked && isNowhere ? <Alert>Chọn ít nhất một khu vực.</Alert> : null}
      <TextAreaField
        label="Lý do"
        isRequired
        rows={2}
        maxLength={REASON_MAX}
        value={reason}
        error={isChecked && !reason.trim() ? 'Ghi lý do.' : undefined}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" size="sm" className="self-start" isLoading={isBusy}>
        Lưu quyền
      </Button>
    </form>
  );
};

/** For somebody who lost the phone with the codes. */
const SecondFactorForm = ({ userId }: { readonly userId: number }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const reset = async (): Promise<void> => {
    setIsChecked(true);
    if (!password) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      assertDone(await shopApi.POST('/api/v1/admin/auth/step-up', { body: { password } }));
      const params = { path: { userId } };
      assertDone(await shopApi.DELETE('/api/v1/admin/users/{userId}/second-factor', { params }));
    });
    if (!isDone) return;
    setPassword('');
    setIsChecked(false);
    notify({ tone: 'success', title: 'Đã đặt lại. Người này phải đăng nhập và quét mã mới.' });
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark"
      onSubmit={(event) => {
        event.preventDefault();
        void reset();
      }}
    >
      <p className="text-sm">
        Mất điện thoại nhận mã? Đặt lại ứng dụng xác thực; người này bị đăng xuất ở mọi nơi và quét mã mới khi đăng
        nhập.
      </p>
      <TextField
        label="Mật khẩu của bạn"
        type="password"
        autoComplete="current-password"
        isRequired
        value={password}
        error={isChecked && !password ? 'Nhập mật khẩu của bạn.' : undefined}
        onValueChange={setPassword}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" size="sm" variant="danger" className="self-start" isLoading={isBusy}>
        Đặt lại ứng dụng xác thực
      </Button>
    </form>
  );
};

interface IAccessSectionProps {
  readonly account: Pick<Customer['account'], 'id' | 'role'>;
  readonly isOwn: boolean;
}

/** What the owner alone decides about somebody who works at the shop. */
export const AccessSection = ({ account: { id, role }, isOwn }: IAccessSectionProps) => {
  if (role !== 'ADMIN' && isOwn) return null;
  return (
    <FormPageSection title="Quyền và xác thực" description="Chỉ chủ cửa hàng thấy phần này.">
      {isOwn ? <Alert tone="info">Chủ cửa hàng luôn có đủ quyền tài chính và pháp chế.</Alert> : null}
      {!isOwn && role !== 'USER' ? <ScopesForm key={role} userId={id} role={role} /> : null}
      {isOwn ? null : <SecondFactorForm userId={id} />}
    </FormPageSection>
  );
};
