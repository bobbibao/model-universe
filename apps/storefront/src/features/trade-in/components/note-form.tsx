'use client';

import { type ChangeEvent, type SyntheticEvent, useState } from 'react';

const DETAILS_MAX = 1500;

export interface INoteFormProps {
  readonly label: string;
  readonly submitLabel: string;
  readonly isBusy: boolean;
  readonly onSend: (details: string) => void;
  readonly formLabel?: string | undefined;
  readonly className?: string;
  readonly buttonClassName?: 'mu-button' | 'mu-button-secondary';
  readonly maxLength?: number;
  readonly rows?: number;
  /** A line of text is enough. */
  readonly isOneLine?: boolean;
  /** Above the field. */
  readonly intro?: string;
}

/** A step that needs a few words of the customer. */
export const NoteForm = ({
  label,
  submitLabel,
  isBusy,
  onSend,
  formLabel,
  className = 'space-y-3',
  buttonClassName = 'mu-button-secondary',
  maxLength = DETAILS_MAX,
  rows,
  isOneLine = false,
  intro,
}: INoteFormProps) => {
  const [details, setDetails] = useState('');
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (details.trim() !== '') onSend(details.trim());
  };
  const field = {
    ...{ name: 'details', required: true, maxLength, value: details },
    onChange: ({ target }: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDetails(target.value);
    },
  };
  return (
    <form aria-label={formLabel} className={className} onSubmit={submit}>
      {intro === undefined ? null : <p className="mu-note">{intro}</p>}
      <label className="mu-field">
        {label}
        {isOneLine ? <input {...field} /> : <textarea {...field} rows={rows} />}
      </label>
      <button type="submit" className={buttonClassName} disabled={isBusy}>
        {submitLabel}
      </button>
    </form>
  );
};
