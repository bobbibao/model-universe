'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod/mini';
import { SelectField } from '@/components/forms/select-field';
import { Stepper } from '@/components/forms/stepper';
import { TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { useSending } from '../hooks/use-sending';
import { Link, useRouter } from '@/i18n/navigation';
import { answerOf, ApiProblem, visitorApi } from '@/lib/api/visitor-api';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './auth-card';
import {
  CODE_LENGTH,
  EMAIL_MAX,
  HOME_ADDRESS_MIN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PHONE_PATTERN,
  RESEND_SECONDS,
} from '../utils/fields';
import { newPasswordField } from '../utils/new-password.schema';
import { useCooldown } from '../hooks/use-cooldown';
import { useGuestsOnly } from '../hooks/use-guests-only';
import { emailField, textField } from '@/lib/utils/form-fields';

const STEPS = ['email', 'code', 'profile'] as const;
type Step = (typeof STEPS)[number];

const EmailStep = ({
  email,
  onSend,
}: {
  readonly email: string;
  readonly onSend: (email: string) => Promise<void>;
}) => {
  const t = useTranslations('signUp');
  const schema = useMemo(
    () =>
      z.object({
        email: emailField(t('errors.email')),
      }),
    [t],
  );
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: { email },
  });
  const { isSubmitting: isSending, errors } = formState;

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void handleSubmit((values) => onSend(values.email))(event);
      }}
    >
      <TextField
        {...register('email')}
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={EMAIL_MAX}
        placeholder={t('emailPlaceholder')}
        error={errors.email?.message}
      />
      <button type="submit" className={PRIMARY_BUTTON} disabled={isSending}>
        {t(isSending ? 'sendingCode' : 'sendCode')}
      </button>
    </form>
  );
};

const CodeStep = ({
  email,
  secondsLeft,
  isBusy,
  onVerify,
  onResend,
  onChangeEmail,
}: {
  readonly email: string;
  readonly secondsLeft: number;
  /** Something is being sent, a new code too. */
  readonly isBusy: boolean;
  readonly onVerify: (code: string) => Promise<void>;
  readonly onResend: () => void;
  readonly onChangeEmail: () => void;
}) => {
  const t = useTranslations('signUp');
  const schema = useMemo(
    () =>
      z.object({
        code: z.string().check(z.trim(), z.regex(new RegExp(`^\\d{${String(CODE_LENGTH)}}$`), t('errors.otp'))),
      }),
    [t],
  );
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: { code: '' },
  });
  const { isSubmitting: isVerifying, errors } = formState;

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void handleSubmit((values) => onVerify(values.code))(event);
      }}
    >
      <p className="text-body dark:text-store-muted">
        {t.rich('codeSentTo', {
          email: () => <span className="font-medium text-black [overflow-wrap:anywhere] dark:text-white">{email}</span>,
        })}
      </p>
      <TextField
        {...register('code')}
        onInput={(event) => {
          event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '');
        }}
        label={t('otpLabel')}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={CODE_LENGTH}
        placeholder={t('otpPlaceholder')}
        error={errors.code?.message}
      />
      <button type="submit" className={PRIMARY_BUTTON} disabled={isBusy}>
        {t(isVerifying ? 'verifying' : 'verify')}
      </button>
      <div className="flex justify-between text-sm">
        <button type="button" className="text-body hover:underline dark:text-store-muted" onClick={onChangeEmail}>
          {t('changeEmail')}
        </button>
        <button
          type="button"
          className="font-medium text-brand-hover hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          disabled={secondsLeft > 0 || isBusy}
          onClick={onResend}
        >
          {secondsLeft > 0 ? t('resendIn', { seconds: secondsLeft }) : t('resend')}
        </button>
      </div>
    </form>
  );
};

const GENDERS = ['M', 'F'] as const;

interface IProfileFields {
  readonly firstName: string;
  readonly lastName: string;
  readonly gender: (typeof GENDERS)[number] | '';
  readonly phone: string;
  readonly address: string;
  readonly password: string;
  readonly confirmPassword: string;
}

interface IProfileValues extends IProfileFields {
  readonly gender: (typeof GENDERS)[number];
}

const ProfileStep = ({
  onRegister,
  onBack,
}: {
  readonly onRegister: (profile: IProfileValues) => Promise<void>;
  readonly onBack: () => void;
}) => {
  const t = useTranslations('signUp');
  const schema = useMemo(
    () =>
      z
        .object({
          firstName: textField(1, t('errors.firstName')),
          lastName: textField(1, t('errors.lastName')),
          gender: z.pipe(z.enum(['', ...GENDERS]), z.enum(GENDERS, t('errors.gender'))),
          phone: z.string().check(z.trim(), z.regex(PHONE_PATTERN, t('errors.phone'))),
          address: textField(HOME_ADDRESS_MIN, t('errors.address')),
          password: newPasswordField(t('errors.password', { min: PASSWORD_MIN, max: PASSWORD_MAX })),
          confirmPassword: z.string(),
        })
        .check(
          z.refine(({ password, confirmPassword }) => password === confirmPassword, {
            path: ['confirmPassword'],
            error: t('errors.confirmPassword'),
          }),
        ),
    [t],
  );
  const { register, handleSubmit, formState } = useForm<IProfileFields, unknown, IProfileValues>({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: {
      firstName: '',
      lastName: '',
      gender: '',
      phone: '',
      address: '',
      password: '',
      confirmPassword: '',
    },
  });
  const { errors, isSubmitting } = formState;

  return (
    <form
      method="post"
      noValidate
      className="grid grid-cols-1 gap-5 sm:grid-cols-2"
      onSubmit={(event) => {
        void handleSubmit(onRegister)(event);
      }}
    >
      <TextField
        {...register('firstName')}
        label={t('firstName')}
        autoComplete="given-name"
        error={errors.firstName?.message}
      />
      <TextField
        {...register('lastName')}
        label={t('lastName')}
        autoComplete="family-name"
        error={errors.lastName?.message}
      />
      <SelectField
        {...register('gender')}
        label={t('gender')}
        placeholder={t('genderPlaceholder')}
        options={[
          { value: 'M', label: t('male') },
          { value: 'F', label: t('female') },
        ]}
        error={errors.gender?.message}
      />
      <TextField
        {...register('phone')}
        label={t('phone')}
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
      />
      <TextField
        {...register('address')}
        label={t('address')}
        autoComplete="street-address"
        className="sm:col-span-2"
        error={errors.address?.message}
      />
      <TextField
        {...register('password')}
        label={t('password')}
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
      />
      <TextField
        {...register('confirmPassword')}
        label={t('confirmPassword')}
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
      />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <button type="submit" className={PRIMARY_BUTTON} disabled={isSubmitting}>
          {t(isSubmitting ? 'submitting' : 'submit')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={onBack} disabled={isSubmitting}>
          {t('back')}
        </button>
      </div>
    </form>
  );
};

export const SignUpForm = () => {
  const t = useTranslations('signUp');
  const router = useRouter();
  useGuestsOnly('/');
  const { notify } = useToast();
  const { isSending, send } = useSending();
  const { secondsLeft, start } = useCooldown();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');

  const sendCode = async (address: string): Promise<void> => {
    await send(async () => {
      try {
        await answerOf(visitorApi().POST('/api/v1/auth/register/request-otp', { body: { email: address } }));
        notify({ tone: 'success', title: t('codeSent') });
      } catch (error) {
        // The page was loaded again, often while the person looked for the mail: its code still works.
        if (!(error instanceof ApiProblem && error.reason === 'CODE_JUST_SENT')) throw error;
      }
      setEmail(address);
      start(RESEND_SECONDS);
      setStep('code');
    });
  };

  const verifyCode = async (otp: string): Promise<void> => {
    await send(async () => {
      const answer = await answerOf(visitorApi().POST('/api/v1/auth/register/verify-otp', { body: { email, otp } }));
      notify({ tone: 'success', title: t('emailVerified') });
      setRegistrationToken(answer.registrationToken);
      setStep('profile');
    });
  };

  const createAccount = async (values: IProfileValues): Promise<void> => {
    await send(async () => {
      const { firstName, lastName, gender, phone, address, password } = values;
      const body = { registrationToken, firstName, lastName, gender, phone, address, password };
      try {
        const { user } = await answerOf(visitorApi().POST('/api/v1/auth/register', { body }));
        notify({ tone: 'success', title: t('done') });
        router.push(`/auth/signin?${new URLSearchParams({ email: user.email }).toString()}`);
      } catch (error) {
        if (error instanceof ApiProblem && error.reason === 'REGISTRATION_EXPIRED') setStep('email');
        throw error;
      }
    });
  };

  const backToEmail = (): void => {
    setStep('email');
  };

  return (
    <>
      <div className="mb-8">
        <Stepper steps={[t('stepEmail'), t('stepOtp'), t('stepProfile')]} currentStep={STEPS.indexOf(step)} />
      </div>
      {step === 'email' ? <EmailStep email={email} onSend={sendCode} /> : null}
      {step === 'code' ? (
        <CodeStep
          email={email}
          secondsLeft={secondsLeft}
          isBusy={isSending}
          onVerify={verifyCode}
          onResend={() => {
            void sendCode(email);
          }}
          onChangeEmail={backToEmail}
        />
      ) : null}
      {step === 'profile' ? <ProfileStep onRegister={createAccount} onBack={backToEmail} /> : null}
      <p className="mt-6 text-center text-body dark:text-store-muted">
        {t('haveAccount')}{' '}
        <Link href="/auth/signin" className="-my-3 inline-block py-3 font-medium text-brand-hover hover:underline">
          {t('signIn')}
        </Link>
      </p>
    </>
  );
};
