import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { Modal } from '@/components/dialogs/modal';
import { TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { PASSWORD_MIN } from '@/features/session/utils/fields';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { useAccountProblem } from '../hooks/use-account-problem';

const EMPTY_FORM = { oldPassword: '', newPassword: '', confirmPassword: '' };

export interface IPasswordModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/** Changes the signed-in customer's password. */
export const PasswordModal = ({ isOpen, onClose }: IPasswordModalProps) => {
  const t = useTranslations('profile');
  const tAccount = useTranslations('account');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const close = (): void => {
    setForm(EMPTY_FORM);
    setError(undefined);
    onClose();
  };

  const handleSubmit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!form.oldPassword || !form.newPassword || !form.confirmPassword) {
      setError(t('completeFields'));
      return;
    }
    if (form.newPassword.length < PASSWORD_MIN) {
      setError(t('passwordLength', { count: PASSWORD_MIN }));
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setError(t('passwordMismatch'));
      return;
    }
    setError(undefined);
    setIsSubmitting(true);
    try {
      await answerOf(
        visitorApi().POST('/api/v1/auth/change-password', {
          body: { oldPassword: form.oldPassword, newPassword: form.newPassword },
        }),
      );
      notify({ tone: 'success', title: tAccount('passwordChanged') });
      close();
    } catch (caught) {
      setError(problemText(caught));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal title={t('changePassword')} onClose={close}>
      <form
        method="post"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="flex flex-col gap-4"
        noValidate
      >
        <TextField
          label={t('oldPassword')}
          name="oldPassword"
          type="password"
          autoComplete="current-password"
          value={form.oldPassword}
          onChange={(event) => {
            setForm({ ...form, oldPassword: event.target.value });
          }}
        />
        <TextField
          label={t('newPassword')}
          name="newPassword"
          type="password"
          autoComplete="new-password"
          value={form.newPassword}
          onChange={(event) => {
            setForm({ ...form, newPassword: event.target.value });
          }}
        />
        <TextField
          label={t('confirmPassword')}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={(event) => {
            setForm({ ...form, confirmPassword: event.target.value });
          }}
          error={error}
        />
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={close}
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
