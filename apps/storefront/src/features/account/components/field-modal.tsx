import { useTranslations } from 'next-intl';
import { type ChangeEvent, type SyntheticEvent, useEffect, useState } from 'react';
import { Modal } from '@/components/dialogs/modal';
import { SelectField } from '@/components/forms/select-field';
import { TextField } from '@/components/forms/text-field';
import { isValidBirthDate, OLDEST_BIRTH_DATE, todayInVietnam } from '@/lib/utils/birth-date';

export interface IFieldModalProps {
  readonly isOpen: boolean;
  readonly label: string;
  readonly initialValue: string;
  readonly onClose: () => void;
  readonly onSave: (value: string) => Promise<string | undefined>;
  /** Input type and autofill hint, so a phone field opens the number keypad on phones. */
  readonly type?: 'text' | 'tel' | 'date';
  /** The last day a date can be. */
  readonly max?: string | undefined;
  /** A list to choose from in place of a line to type. */
  readonly options?: readonly { readonly value: string; readonly label: string }[] | undefined;
  readonly autoComplete?: string | undefined;
}

/** Edits a single profile field. */
export const FieldModal = ({
  isOpen,
  label,
  initialValue,
  onClose,
  onSave,
  type = 'text',
  autoComplete,
  max,
  options,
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
    const trimmed = value.trim();
    if (!trimmed) {
      setError(t('required', { field: label }));
      return;
    }
    if (type === 'date' && !isValidBirthDate(trimmed)) {
      setError(t('invalidBirthDate'));
      return;
    }
    setError(undefined);
    setIsSubmitting(true);
    try {
      const problem = await onSave(trimmed);
      if (problem === undefined) onClose();
      else setError(problem);
    } catch {
      setError(t('saveFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const field = {
    ...{ label, value, error, autoComplete, name: 'value', autoFocus: true },
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setValue(event.target.value);
    },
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
        {options ? (
          <SelectField {...field} options={options} placeholder={t('choose')} />
        ) : (
          <TextField
            {...field}
            type={type}
            min={type === 'date' ? OLDEST_BIRTH_DATE : undefined}
            max={type === 'date' ? (max ?? todayInVietnam()) : max}
          />
        )}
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
