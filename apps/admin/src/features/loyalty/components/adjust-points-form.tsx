import { Button, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField } from '../../../components/forms/fields';
import { completeValues, WholeFields } from '../../../components/forms/whole-fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { CustomerPicker } from '../../orders/components/customer-picker';
import type { CustomerMatch } from '../../orders/utils/direct-sale';
import { REASON_MAX, reasonError } from '../utils/loyalty';

const POINTS_FIELD = [{ key: 'points', label: 'Số điểm', min: 1, max: 999_999_999 }] as const;
const DIRECTIONS = [
  { value: 'add', label: 'Cộng điểm' },
  { value: 'take', label: 'Trừ điểm' },
] as const;

/** Corrects what a member can spend. The rank of the member stays as it is. */
export const AdjustPointsForm = ({ onChanged }: { readonly onChanged: () => Promise<void> }) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [member, setMember] = useState<CustomerMatch>();
  const [direction, setDirection] = useState<(typeof DIRECTIONS)[number]['value'] | ''>('add');
  const [values, setValues] = useState<{ readonly points: number | null }>({ points: null });
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const adjust = async (): Promise<void> => {
    setIsChecked(true);
    const complete = completeValues(POINTS_FIELD, values);
    if (!member || !complete || reasonError(reason)) return;
    const change = {
      userId: member.id,
      pointsDelta: direction === 'take' ? -complete.points : complete.points,
      reason: reason.trim(),
    };
    const { isDone } = await write(async () => {
      // The same change sent again after a lost answer counts once.
      const requestKey = headersFor(change)['idempotency-key'];
      bodyOf(await shopApi.POST('/api/v1/admin/loyalty/adjustments', { body: { ...change, requestKey } }));
      await onChanged();
    });
    if (!isDone) return;
    notify({ tone: 'success', title: `Đã điều chỉnh điểm của ${member.name}.` });
    setMember(undefined);
    setValues({ points: null });
    setReason('');
    setIsChecked(false);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void adjust();
      }}
    >
      {member ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="min-w-0 wrap-anywhere">
            <span className="font-medium">{member.name}</span> · {member.email}
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setMember(undefined);
            }}
          >
            Chọn khách khác
          </Button>
        </div>
      ) : (
        <CustomerPicker hint="Theo số điện thoại, email hoặc tên." onPick={setMember} />
      )}
      {isChecked && !member ? <Alert>Chọn khách cần điều chỉnh.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Thay đổi" options={DIRECTIONS} value={direction} onValueChange={setDirection} />
        <WholeFields
          fields={POINTS_FIELD}
          values={values}
          isChecked={isChecked}
          onChange={(key, value) => {
            setValues({ [key]: value });
          }}
        />
      </div>
      <TextAreaField
        label="Lý do"
        hint="Khách đọc được lý do này trong lịch sử điểm."
        isRequired
        rows={2}
        maxLength={REASON_MAX}
        value={reason}
        error={isChecked ? reasonError(reason) : undefined}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" className="self-start" isLoading={isBusy}>
        Điều chỉnh điểm
      </Button>
    </form>
  );
};
