import { Button, Checkbox, FormPageSection, Skeleton, useToast } from '@mu/ui';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { Customer } from '../utils/customer';

const SCOPES = [
  { value: 'finance', label: 'Finance: kiểm tiền, duyệt hoàn tiền' },
  { value: 'compliance', label: 'Compliance: pháp lý, quyền sở hữu' },
] as const;
type Scope = (typeof SCOPES)[number]['value'];
const REASON_MAX = 1000;
const PER_PAGE = 100;

const loadScopes = async (userId: number): Promise<readonly Scope[]> => {
  const params = { query: { perPage: PER_PAGE } };
  const { items } = bodyOf(await shopApi.GET('/api/v1/admin/commerce/access', { params }));
  return items.find(({ id }) => id === userId)?.commerceScopes ?? [];
};

const ScopesForm = ({ userId }: { readonly userId: number }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [scopes, setScopes] = useState<readonly Scope[]>();
  const [loadProblem, setLoadProblem] = useState<string>();
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    let isGone = false;
    loadScopes(userId).then(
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
  }, [userId]);

  if (loadProblem) return <Alert>{loadProblem}</Alert>;
  if (!scopes) return <Skeleton className="h-24" />;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!reason.trim()) {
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
      {SCOPES.map(({ value, label }) => (
        <Checkbox
          key={value}
          label={label}
          checked={scopes.includes(value)}
          onCheckedChange={(checked) => {
            setScopes([...scopes.filter((scope) => scope !== value), ...(checked === true ? [value] : [])]);
          }}
        />
      ))}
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
      {role === 'ADMIN' ? (
        isOwn ? (
          <Alert tone="info">Chủ cửa hàng luôn có đủ quyền tài chính và pháp lý.</Alert>
        ) : (
          <ScopesForm userId={id} />
        )
      ) : null}
      {isOwn ? null : <SecondFactorForm userId={id} />}
    </FormPageSection>
  );
};
