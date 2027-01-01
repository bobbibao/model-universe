import { Button, useToast } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';

export const NOTE_MAX = 1000;

interface IReasonFormProps {
  /** What the button says before anybody opened the form, and on the form itself. */
  readonly label: string;
  readonly ariaLabel?: string;
  readonly done: string;
  readonly hint?: ReactNode;
  readonly reverse: (body: { readonly note: string }, key: { readonly 'idempotency-key': string }) => Promise<void>;
  readonly onSaved: () => Promise<void>;
}

/** Nothing in the books is removed: a mistake gets an opposite entry, with the reason. */
export const ReasonForm = ({ label, ariaLabel, done, hint, reverse, onSaved }: IReasonFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const body = { note: note.trim() };
    if (!body.note) return;
    const { isDone } = await write(async () => {
      await reverse(body, headersFor(body));
      await onSaved();
    });
    if (!isDone) return;
    notify({ tone: 'success', title: done });
    setIsOpen(false);
  };

  if (!isOpen)
    return (
      <Button
        size="sm"
        variant="ghost"
        aria-label={ariaLabel}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {label}
      </Button>
    );
  return (
    <form
      noValidate
      className="w-full space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextAreaField
        label="Lý do"
        isRequired
        rows={2}
        maxLength={NOTE_MAX}
        hint={hint}
        value={note}
        error={isChecked && !note.trim() ? 'Ghi rõ lý do.' : undefined}
        onValueChange={setNote}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" isLoading={isBusy}>
          {label}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={isBusy}
          onClick={() => {
            setIsOpen(false);
          }}
        >
          Thôi
        </Button>
      </div>
    </form>
  );
};
