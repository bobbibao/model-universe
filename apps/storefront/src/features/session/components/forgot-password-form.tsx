'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod/mini';
import { TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { useSending } from '../hooks/use-sending';
import { isEnglish } from '@/i18n/config';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './auth-card';
import { EMAIL_MAX, RESEND_SECONDS } from '../utils/fields';
import { useCooldown } from '../hooks/use-cooldown';
import { emailField } from '@/lib/utils/form-fields';

const SentNote = () => {
  const t = useTranslations('passwordReset');
  return (
    <div
      role="status"
      className="mb-6 rounded-xl border border-brand/40 bg-brand/10 p-4 text-sm leading-6 text-black dark:text-store-text"
    >
      <p className="font-semibold">{t('sentTitle')}</p>
      <p className="mt-1">{t('sentText')}</p>
    </div>
  );
};

export const ForgotPasswordForm = ({ email }: { readonly email: string }) => {
  const t = useTranslations('passwordReset');
  const tSignIn = useTranslations('signIn');
  const locale = useLocale();
  const { notify } = useToast();
  const { isSending, send } = useSending();
  const { secondsLeft, start } = useCooldown();
  const [isSent, setIsSent] = useState(false);

  const emailInvalid = tSignIn('emailInvalid');
  const schema = useMemo(() => z.object({ email: emailField(emailInvalid) }), [emailInvalid]);
  const { register, handleSubmit, setFocus, setError, clearErrors, formState } = useForm({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: { email },
    reValidateMode: 'onSubmit',
  });

  const requestLink = async (values: { readonly email: string }): Promise<void> => {
    if (secondsLeft > 0) return;
    const isAsked = await send(async () => {
      const body = { ...values, locale: isEnglish(locale) ? ('en' as const) : ('vi' as const) };
      await answerOf(visitorApi().POST('/api/v1/auth/forgot-password', { body }));
      notify({ tone: 'success', title: t('sentMessage') });
      setIsSent(true);
      start(RESEND_SECONDS);
    });
    if (!isAsked) setError('email', { message: t('notSent') });
  };

  const sendLabel = (): string => {
    if (isSending) return t('sending');
    if (secondsLeft > 0) return t('resendIn', { seconds: secondsLeft });
    return t(isSent ? 'resend' : 'send');
  };

  return (
    <>
      {isSent ? <SentNote /> : null}
      <form
        method="post"
        noValidate
        aria-busy={isSending}
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          void handleSubmit(requestLink)(event);
        }}
      >
        <TextField
          {...register('email', {
            onChange: () => {
              setIsSent(false);
              clearErrors();
            },
          })}
          // Drawn by the server, as in the form to sign in.
          defaultValue={email}
          label={tSignIn('email')}
          type="email"
          required
          autoComplete="email"
          maxLength={EMAIL_MAX}
          placeholder="you@example.com"
          className="[&_input]:rounded-xl"
          error={formState.errors.email?.message}
        />
        <button type="submit" className={PRIMARY_BUTTON} disabled={isSending || secondsLeft > 0}>
          {sendLabel()}
        </button>
        {isSent ? (
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => {
              setIsSent(false);
              start(0);
              setFocus('email');
            }}
          >
            {t('otherEmail')}
          </button>
        ) : null}
      </form>
    </>
  );
};
