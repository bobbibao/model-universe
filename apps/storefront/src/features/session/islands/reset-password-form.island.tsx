'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from '@/i18n/navigation';
import { useRefusalText } from '@/lib/use-refusal-text';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { Notice } from '../components/notice';
import { PasswordField } from '../components/password-field';
import { newPasswordSchema } from '../new-password.schema';
import { useSession } from './session-provider.island';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

type LinkState = 'checking' | 'invalid' | 'valid' | 'done';

export const ResetPasswordFormIsland = () => {
  const t = useTranslations('passwordReset');
  const tSignIn = useTranslations('signIn');
  const { setAccount } = useSession();
  const refusalText = useRefusalText();
  const [linkState, setLinkState] = useState<LinkState>('checking');
  const [token, setToken] = useState('');
  const [refusal, setRefusal] = useState<string>();

  useEffect(() => {
    // The token is in the fragment, which no request or referrer carries; the history should not keep it either.
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    if (value !== '') window.history.replaceState(window.history.state, '', window.location.pathname);
    const isValid = TOKEN_PATTERN.test(value);
    // A second run finds no fragment any more and keeps what the first one read.
    if (isValid) setToken(value);
    setLinkState((current) => (current === 'checking' ? (isValid ? 'valid' : 'invalid') : current));
  }, []);

  const schema = useMemo(
    () => newPasswordSchema({ length: (limits) => t('passwordLength', limits), mismatch: t('passwordMismatch') }),
    [t],
  );
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', repeatPassword: '' },
  });

  const save = async ({ newPassword }: { readonly newPassword: string }): Promise<void> => {
    setRefusal(undefined);
    try {
      await answerOf(visitorApi().POST('/api/v1/auth/reset-password', { body: { token, password: newPassword } }));
      setAccount(null);
      setLinkState('done');
    } catch (error) {
      setRefusal(refusalText(error));
    }
  };

  if (linkState === 'checking') return <p role="status">{t('checking')}</p>;

  if (linkState === 'done')
    return (
      <>
        <Notice tone="success" className="mb-6">
          <strong className="font-semibold">{t('doneTitle')}</strong>
          <p>{t('doneText')}</p>
        </Notice>
        <Button asChild size="lg" isFullWidth>
          <Link href="/auth/signin">{tSignIn('submit')}</Link>
        </Button>
      </>
    );

  const newLink = (
    <Button asChild variant="secondary" isFullWidth>
      <Link href="/auth/forgot-password">{t('newLink')}</Link>
    </Button>
  );

  if (linkState === 'invalid')
    return (
      <>
        <Notice tone="danger" className="mb-6">
          {t('invalidLink')}
        </Notice>
        {newLink}
      </>
    );

  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(save)(event);
      }}
    >
      <PasswordField
        control={control}
        name="newPassword"
        label={t('newPassword')}
        autoComplete="new-password"
        required
      />
      <PasswordField
        control={control}
        name="repeatPassword"
        label={t('repeatPassword')}
        autoComplete="new-password"
        required
      />
      {refusal === undefined ? null : <Notice tone="danger">{refusal}</Notice>}
      <Button type="submit" size="lg" isFullWidth isLoading={formState.isSubmitting}>
        {t('save')}
      </Button>
      {refusal === undefined ? null : newLink}
    </form>
  );
};
