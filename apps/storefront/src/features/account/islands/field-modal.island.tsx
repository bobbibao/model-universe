'use client';

import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { Modal } from '@/components/modal';
import { TextField } from '@/components/text-field';

export interface IFieldModalProps {
  readonly isOpen: boolean;
  readonly label: string;
  readonly initialValue: string;
  readonly onClose: () => void;
  readonly onSave: (value: string) => Promise<string | undefined>;
  /** Input type and autofill hint, so a phone field opens the number keypad on phones. */
  readonly type?: 'text' | 'tel';
  readonly autoComplete?: string | undefined;
}

/** Edits a single profile field. */
export const FieldModalIsland = ({
  isOpen,
  label,
  initialValue,
  onClose,
  onSave,
  type = 'text',
  autoComplete,
}: IFieldModalProps) => {
  const t = useTranslations('profile');
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue);
      setError(undefined);
    }
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  const handleSubmit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!value.trim()) {
      setError(t('required', { field: label }));
      return;
    }
    setIsSubmitting(true);
    try {
      const problem = await onSave(value.trim());
      if (problem === undefined) onClose();
      else setError(problem);
    } catch {
      setError(t('saveFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal title={t('updateField', { field: label })} onClose={onClose}>
      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="flex flex-col gap-4"
        noValidate
      >
        <TextField
          label={label}
          name="value"
          type={type}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
          }}
          error={error}
          autoFocus
        />
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-md px-4 py-2 font-medium text-body hover:underline"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-11 rounded-md bg-brand px-4 py-2 font-semibold text-brand-ink hover:bg-brand-hover disabled:opacity-60"
          >
            {isSubmitting ? t('updating') : t('update')}
          </button>
        </div>
      </form>
    </Modal>
  );
};
