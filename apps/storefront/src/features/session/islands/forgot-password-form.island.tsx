'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { isEnglish } from '@/i18n/config';
import { useRefusalText } from '@/lib/use-refusal-text';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { Notice } from '../components/notice';
import { TextField } from '../components/text-field';
import { EMAIL_MAX, RESEND_SECONDS } from '../fields';
import { useCooldown } from '../use-cooldown';

export const ForgotPasswordFormIsland = ({ email }: { readonly email: string }) => {
  const t = useTranslations('passwordReset');
  const tSignIn = useTranslations('signIn');
  const locale = useLocale();
  const refusalText = useRefusalText();
  const { secondsLeft, start } = useCooldown();
  const [isSent, setIsSent] = useState(false);
  const [refusal, setRefusal] = useState<string>();

  const emailInvalid = tSignIn('emailInvalid');
  const schema = useMemo(() => z.object({ email: z.email(emailInvalid) }), [emailInvalid]);
  const { control, handleSubmit, setFocus, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email },
  });

  const requestLink = async (values: { readonly email: string }): Promise<void> => {
    setRefusal(undefined);
    try {
      await answerOf(
        visitorApi().POST('/api/v1/auth/forgot-password', {
          body: { ...values, locale: isEnglish(locale) ? 'en' : 'vi' },
        }),
      );
      setIsSent(true);
      start(RESEND_SECONDS);
    } catch (error) {
      setRefusal(refusalText(error));
    }
  };

  const sendLabel = isSent ? t('resend') : t('send');

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(requestLink)(event);
      }}
    >
      {isSent ? (
        <Notice tone="success">
          <strong className="font-semibold">{t('sentTitle')}</strong>
          <p>{t('sentText')}</p>
        </Notice>
      ) : null}
      <TextField
        control={control}
        name="email"
        label={tSignIn('email')}
        type="email"
        autoComplete="email"
        maxLength={EMAIL_MAX}
        placeholder="you@example.com"
        readOnly={isSent}
        required
      />
      {refusal === undefined ? null : <Notice tone="danger">{refusal}</Notice>}
      <Button type="submit" size="lg" isFullWidth disabled={secondsLeft > 0} isLoading={formState.isSubmitting}>
        {secondsLeft > 0 ? t('resendIn', { seconds: secondsLeft }) : sendLabel}
      </Button>
      {isSent ? (
        <Button
          type="button"
          variant="secondary"
          isFullWidth
          onClick={() => {
            setIsSent(false);
            start(0);
            setFocus('email');
          }}
        >
          {t('otherEmail')}
        </Button>
      ) : null}
    </form>
  );
};
