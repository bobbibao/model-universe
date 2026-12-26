'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod/mini';
import { TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { useSending } from '../hooks/use-sending';
import { Link, useRouter } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { PRIMARY_BUTTON } from './auth-card';
import { PasswordField } from './password-field';
import { EMAIL_MAX, PASSWORD_MIN } from '../utils/fields';
import { withoutLocale } from '../utils/return-path';
import { useGuestsOnly } from '../hooks/use-guests-only';
import { useSession } from './session-provider';
import { emailField } from '@/lib/utils/form-fields';

export interface ISignInFormProps {
  readonly email: string;
  /** A page of this site, with or without the language. */
  readonly returnPath: string;
  readonly isGoogleRefused: boolean;
}

interface ISignInValues {
  readonly email: string;
  readonly password: string;
}

const GoogleMark = () => (
  <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20">
    <path
      fill="#4285F4"
      d="M43.6 20.5H24v8h11.3C33.8 33.1 29.8 36 24 36a12 12 0 1 1 8.5-20.5l5.7-5.7A20 20 0 1 0 24 44c11.5 0 20-8.1 20-20 0-1.2-.1-2.4-.4-3.5Z"
    />
    <path
      fill="#34A853"
      d="m8.3 36.3 6.6-5.1A12 12 0 0 0 24 36c3 0 5.5-.8 7.5-2.3l6.4 5C34.4 42.1 29.6 44 24 44c-6.4 0-12.1-3-15.7-7.7Z"
    />
    <path fill="#FBBC05" d="M4 24c0-3.2.7-6.2 2.1-8.9l6.7 5.2a12 12 0 0 0 0 7.4l-6.7 5.2A20 20 0 0 1 4 24Z" />
    <path fill="#EA4335" d="M24 4c5.4 0 10.1 2 14.2 5.8l-5.7 5.7A12 12 0 0 0 14.9 17l-6.6-5.1A20 20 0 0 1 24 4Z" />
  </svg>
);

const GoogleSignIn = ({ returnPath }: Pick<ISignInFormProps, 'returnPath'>) => {
  const t = useTranslations('signIn');
  const locale = useLocale();
  const [isOffered, setIsOffered] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    answerOf(visitorApi().GET('/api/v1/auth/providers')).then(
      ({ google }) => {
        if (isCurrent) setIsOffered(google);
      },
      // Without an answer the visitor still has the email form.
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  if (!isOffered) return null;
  const query = new URLSearchParams({ locale, redirect: `/${locale}${withoutLocale(returnPath)}` });
  return (
    <>
      <a
        href={`/api/auth/google?${query.toString()}`}
        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-stroke bg-white px-4 py-3 font-semibold text-black transition hover:bg-gray focus-visible:outline focus-visible:outline-brand-hover"
      >
        <GoogleMark />
        {t('google')}
      </a>
      <div className="my-6 flex items-center gap-4 text-xs text-body dark:text-store-muted">
        <span className="h-px flex-1 bg-stroke dark:bg-store-card" />
        {t('orEmail')}
        <span className="h-px flex-1 bg-stroke dark:bg-store-card" />
      </div>
    </>
  );
};

export const SignInForm = ({ email, returnPath, isGoogleRefused }: ISignInFormProps) => {
  const t = useTranslations('signIn');
  const router = useRouter();
  useGuestsOnly(withoutLocale(returnPath));
  const { setAccount } = useSession();
  const { notify } = useToast();
  const { isSending, send } = useSending();
  const [hasFailed, setHasFailed] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        email: emailField(t('emailInvalid')),
        password: z.string().check(z.minLength(PASSWORD_MIN, t('passwordLength', { min: PASSWORD_MIN }))),
      }),
    [t],
  );
  const { register, handleSubmit, watch, formState } = useForm<ISignInValues>({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: { email, password: '' },
  });

  const signIn = async (values: ISignInValues): Promise<void> => {
    setHasFailed(false);
    const isIn = await send(async () => {
      const { user } = await answerOf(visitorApi().POST('/api/v1/auth/login', { body: values }));
      setAccount(user);
      notify({ tone: 'success', title: t('done') });
      router.push(withoutLocale(returnPath));
    });
    setHasFailed(!isIn);
  };

  const typedEmail = watch('email').trim();
  const { errors } = formState;

  return (
    <>
      {isGoogleRefused && (
        <p role="alert" className="mb-5 rounded-xl bg-danger/10 p-4 text-sm text-danger">
          {t('googleFailed')}
        </p>
      )}
      <GoogleSignIn returnPath={returnPath} />
      {hasFailed && (
        <p role="alert" className="mb-4 rounded-xl bg-danger/10 p-3 text-sm text-danger">
          {t('failed')}
        </p>
      )}
      {/* POST: without the script of the page, the browser must not put the password into the address. */}
      <form
        method="post"
        noValidate
        aria-busy={isSending}
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          void handleSubmit(signIn)(event);
        }}
      >
        <TextField
          {...register('email')}
          // Drawn by the server: a visitor who is faster than the scripts does not find the field empty.
          defaultValue={email}
          label={t('email')}
          type="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          placeholder="you@example.com"
          required
          className="[&_input]:rounded-xl"
          error={errors.email?.message}
        />
        <PasswordField
          {...register('password')}
          label={t('password')}
          autoComplete="current-password"
          placeholder={t('passwordPlaceholder')}
          required
          error={errors.password?.message}
        />
        <div className="-mt-2 text-right">
          <Link
            href={`/auth/forgot-password${typedEmail ? `?${new URLSearchParams({ email: typedEmail }).toString()}` : ''}`}
            className="-my-3 inline-block rounded py-3 text-sm font-medium text-brand-hover hover:underline focus-visible:outline focus-visible:outline-brand-hover"
          >
            {t('forgot')}
          </Link>
        </div>
        <button type="submit" className={PRIMARY_BUTTON} disabled={isSending}>
          {t(isSending ? 'submitting' : 'submit')}
        </button>
      </form>
      <p className="mt-6 text-center text-body dark:text-store-muted">
        {t('noAccount')}{' '}
        <Link href="/auth/signup" className="-my-3 inline-block py-3 font-medium text-brand-hover hover:underline">
          {t('signUp')}
        </Link>
      </p>
    </>
  );
};
