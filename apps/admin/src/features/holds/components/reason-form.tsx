import { Button } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';

const REASON_MAX = 1000;

interface IReasonFormProps {
  readonly submitLabel: string;
  readonly isDangerous?: boolean;
  readonly isBusy: boolean;
  readonly problem: string | undefined;
  /** Fields before the reason. */
  readonly children?: (isChecked: boolean) => ReactNode;
  /** Returns true when saved so typed input is preserved on validation or server errors. */
  readonly onSubmit: (reason: string) => Promise<boolean> | boolean;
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
  const form = useRef<HTMLFormElement>(null);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const submit = async (): Promise<void> => {
    setIsChecked(true);
    if (!reason.trim()) {
      focusFirstError(form);
      return;
    }
    const isDone = await onSubmit(reason.trim());
    if (isDone) {
      setReason('');
      setIsChecked(false);
    } else {
      focusFirstError(form);
    }
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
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
