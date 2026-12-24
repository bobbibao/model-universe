import { Button } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Alert } from '../../components/alert';
import { TextAreaField } from '../../components/fields';

const REASON_MAX = 1000;

interface IReasonFormProps {
  readonly submitLabel: string;
  readonly isDangerous?: boolean;
  readonly isBusy: boolean;
  readonly problem: string | undefined;
  /** Fields before the reason. */
  readonly children?: (isChecked: boolean) => ReactNode;
  readonly onSubmit: (reason: string) => void;
}

/** Every decision about a hold is written down with why it was made. */
export const ReasonForm = ({
  submitLabel,
  isDangerous = false,
  isBusy,
  problem,
  children,
  onSubmit,
}: IReasonFormProps) => {
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (reason.trim()) onSubmit(reason.trim());
      }}
    >
      {children?.(isChecked)}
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
      <Button type="submit" variant={isDangerous ? 'danger' : 'primary'} isLoading={isBusy}>
        {submitLabel}
      </Button>
    </form>
  );
};
