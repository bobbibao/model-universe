'use client';

import { type SyntheticEvent, useState } from 'react';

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
}: INoteFormProps) => {
  const [details, setDetails] = useState('');
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (details.trim() !== '') onSend(details.trim());
  };
  return (
    <form aria-label={formLabel} className={className} onSubmit={submit}>
      <label className="mu-field">
        {label}
        <textarea
          name="details"
          required
          maxLength={maxLength}
          value={details}
          onChange={(event) => {
            setDetails(event.target.value);
          }}
        />
      </label>
      <button type="submit" className={buttonClassName} disabled={isBusy}>
        {submitLabel}
      </button>
    </form>
  );
};
