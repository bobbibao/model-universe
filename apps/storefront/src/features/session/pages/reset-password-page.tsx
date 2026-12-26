'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useToast } from '@/components/feedback/toast';
import { useSending } from '../hooks/use-sending';
import { Link } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { AuthCard, PRIMARY_BUTTON } from '../components/auth-card';
import { PasswordField } from '../components/password-field';
import { PASSWORD_MAX } from '../utils/fields';
import { newPasswordSchema } from '../utils/new-password.schema';
import { useSession } from '../components/session-provider';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

type LinkState = 'checking' | 'invalid' | 'valid' | 'done';

/** The token is in the fragment, which no request or referrer carries; the history should not keep it either. */
const useLinkToken = () => {
  const [linkState, setLinkState] = useState<LinkState>('checking');
  const [token, setToken] = useState('');

  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    if (value !== '') window.history.replaceState(window.history.state, '', window.location.pathname);
    const isValid = TOKEN_PATTERN.test(value);
    // A second run finds no fragment any more and keeps what the first one read.
    if (isValid) setToken(value);
    setLinkState((current) => (current === 'checking' ? (isValid ? 'valid' : 'invalid') : current));
  }, []);

  return { linkState, setLinkState, token };
};

const NewPasswordForm = ({ token, onDone }: { readonly token: string; readonly onDone: () => void }) => {
  const t = useTranslations('passwordReset');
  const { setAccount } = useSession();
  const { notify } = useToast();
  const { isSending, send } = useSending();
  const [hasFailed, setHasFailed] = useState(false);
  const schema = useMemo(
    () => newPasswordSchema({ length: (limits) => t('passwordLength', limits), mismatch: t('passwordMismatch') }),
    [t],
  );
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: { newPassword: '', repeatPassword: '' },
  });

  const save = async ({ newPassword }: { readonly newPassword: string }): Promise<void> => {
    setHasFailed(false);
    const isSaved = await send(async () => {
      await answerOf(visitorApi().POST('/api/v1/auth/reset-password', { body: { token, password: newPassword } }));
      notify({ tone: 'success', title: t('doneMessage') });
      setAccount(null);
      onDone();
    });
    setHasFailed(!isSaved);
  };

  return (
    <form
      method="post"
      noValidate
      aria-busy={isSending}
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void handleSubmit(save)(event);
      }}
    >
      {hasFailed && (
        <p role="alert" className="rounded-xl bg-danger/10 p-4 text-sm text-danger">
          {t('notSaved')}
        </p>
      )}
      <PasswordField
        {...register('newPassword')}
        label={t('newPassword')}
        autoComplete="new-password"
        required
        maxLength={PASSWORD_MAX}
        error={formState.errors.newPassword?.message}
      />
      <PasswordField
        {...register('repeatPassword')}
        label={t('repeatPassword')}
        autoComplete="new-password"
        required
        maxLength={PASSWORD_MAX}
        error={formState.errors.repeatPassword?.message}
      />
      <button type="submit" className={PRIMARY_BUTTON} disabled={isSending}>
        {t(isSending ? 'saving' : 'save')}
      </button>
    </form>
  );
};

export const ResetPasswordPage = () => {
  const t = useTranslations('passwordReset');
  const tSignIn = useTranslations('signIn');
  const { linkState, setLinkState, token } = useLinkToken();

  if (linkState === 'done')
    return (
      <AuthCard title={t('doneTitle')} intro={t('doneText')}>
        <Link href="/auth/signin" className={`${PRIMARY_BUTTON} block text-center`}>
          {tSignIn('submit')}
        </Link>
      </AuthCard>
    );

  return (
    <AuthCard title={t('resetTitle')} intro={t('resetIntro')}>
      {linkState === 'checking' && <p role="status">{t('checking')}</p>}
      {linkState === 'invalid' && (
        <p role="alert" className="rounded-xl bg-danger/10 p-4 text-sm text-danger">
          {t('invalidLink')}
        </p>
      )}
      {linkState === 'valid' && (
        <NewPasswordForm
          token={token}
          onDone={() => {
            setLinkState('done');
          }}
        />
      )}
      <p className="mt-6 text-center text-sm">
        <Link
          href="/auth/forgot-password"
          className="-my-3 inline-block py-3 font-medium text-brand-hover hover:underline"
        >
          {t('newLink')}
        </Link>
      </p>
    </AuthCard>
  );
};
