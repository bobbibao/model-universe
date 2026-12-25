'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button, cn, ControlledFormField, Select } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Link, useRouter } from '@/i18n/navigation';
import { useRefusalText } from '@/lib/use-refusal-text';
import { answerOf, ApiProblem, visitorApi } from '@/lib/visitor-api';
import { Notice } from '../components/notice';
import { PasswordField } from '../components/password-field';
import { TextField } from '../components/text-field';
import {
  CODE_LENGTH,
  EMAIL_MAX,
  HOME_ADDRESS_MIN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PHONE_PATTERN,
  RESEND_SECONDS,
} from '../fields';
import { newPasswordField } from '../new-password.schema';
import { useCooldown } from '../use-cooldown';
import { useGuestsOnly } from '../use-guests-only';

const STEPS = ['email', 'code', 'profile'] as const;
type Step = (typeof STEPS)[number];
const STEP_LABELS = { email: 'stepEmail', code: 'stepOtp', profile: 'stepProfile' } as const;

const StepBar = ({ step }: { readonly step: Step }) => {
  const t = useTranslations('signUp');
  const current = STEPS.indexOf(step);
  return (
    <ol className="mb-8 grid grid-cols-3 gap-2 text-center text-xs">
      {STEPS.map((name, index) => (
        <li
          key={name}
          aria-current={name === step ? 'step' : undefined}
          className={cn(
            'border-t-4 pt-2',
            index <= current ? 'border-brand font-medium text-ink' : 'border-ivory-line text-muted',
          )}
        >
          {t(STEP_LABELS[name])}
        </li>
      ))}
    </ol>
  );
};

const EmailStep = ({
  email,
  onSend,
}: {
  readonly email: string;
  readonly onSend: (email: string) => Promise<void>;
}) => {
  const t = useTranslations('signUp');
  const schema = useMemo(() => z.object({ email: z.email(t('errors.email')) }), [t]);
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email } });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit((values) => onSend(values.email))(event);
      }}
    >
      <TextField
        control={control}
        name="email"
        label={t('email')}
        type="email"
        autoComplete="email"
        maxLength={EMAIL_MAX}
        placeholder={t('emailPlaceholder')}
        required
      />
      <Button type="submit" size="lg" isFullWidth isLoading={formState.isSubmitting}>
        {t('sendCode')}
      </Button>
    </form>
  );
};

const CodeStep = ({
  email,
  secondsLeft,
  onVerify,
  onResend,
  onChangeEmail,
}: {
  readonly email: string;
  readonly secondsLeft: number;
  readonly onVerify: (code: string) => Promise<void>;
  readonly onResend: () => Promise<void>;
  readonly onChangeEmail: () => void;
}) => {
  const t = useTranslations('signUp');
  const schema = useMemo(
    () =>
      z.object({
        code: z
          .string()
          .trim()
          .regex(new RegExp(`^\\d{${String(CODE_LENGTH)}}$`), t('errors.otp')),
      }),
    [t],
  );
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { code: '' } });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit((values) => onVerify(values.code))(event);
      }}
    >
      <p className="text-sm leading-6 text-muted" role="status">
        {t.rich('codeSentTo', {
          email,
          strong: (chunks) => <strong className="font-semibold break-words text-ink">{chunks}</strong>,
        })}
      </p>
      <TextField
        control={control}
        name="code"
        label={t('otpLabel')}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={CODE_LENGTH}
        placeholder={t('otpPlaceholder')}
        required
      />
      <Button type="submit" size="lg" isFullWidth isLoading={formState.isSubmitting}>
        {t('verify')}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onChangeEmail}>
          {t('changeEmail')}
        </Button>
        <Button
          type="button"
          variant="link"
          disabled={secondsLeft > 0 || formState.isSubmitting}
          onClick={() => {
            void onResend();
          }}
        >
          {secondsLeft > 0 ? t('resendIn', { seconds: secondsLeft }) : t('resend')}
        </Button>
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
          firstName: z.string().trim().min(1, t('errors.firstName')),
          lastName: z.string().trim().min(1, t('errors.lastName')),
          gender: z.enum(['', ...GENDERS]).pipe(z.enum(GENDERS, t('errors.gender'))),
          phone: z.string().trim().regex(PHONE_PATTERN, t('errors.phone')),
          address: z.string().trim().min(HOME_ADDRESS_MIN, t('errors.address')),
          password: newPasswordField(t('errors.password', { min: PASSWORD_MIN, max: PASSWORD_MAX })),
          confirmPassword: z.string(),
        })
        .refine(({ password, confirmPassword }) => password === confirmPassword, {
          path: ['confirmPassword'],
          error: t('errors.confirmPassword'),
        }),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<IProfileFields, unknown, IProfileValues>({
    resolver: zodResolver(schema),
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

  return (
    <form
      method="post"
      noValidate
      className="grid grid-cols-1 gap-5 sm:grid-cols-2"
      onSubmit={(event) => {
        void handleSubmit(onRegister)(event);
      }}
    >
      <TextField control={control} name="lastName" label={t('lastName')} autoComplete="family-name" required />
      <TextField control={control} name="firstName" label={t('firstName')} autoComplete="given-name" required />
      <ControlledFormField
        control={control}
        name="gender"
        label={t('gender')}
        isRequired
        render={({ field, controlAttrs }) => (
          <Select
            id={controlAttrs.id}
            aria-describedby={controlAttrs['aria-describedby']}
            hasError={controlAttrs.hasError}
            selectSize="lg"
            value={field.value}
            onValueChange={field.onChange}
            placeholder={t('genderPlaceholder')}
            options={[
              { value: 'M', label: t('male') },
              { value: 'F', label: t('female') },
            ]}
          />
        )}
      />
      <TextField control={control} name="phone" label={t('phone')} type="tel" autoComplete="tel" required />
      <TextField
        control={control}
        name="address"
        label={t('address')}
        autoComplete="street-address"
        fieldClassName="sm:col-span-2"
        required
      />
      <PasswordField control={control} name="password" label={t('password')} autoComplete="new-password" required />
      <PasswordField
        control={control}
        name="confirmPassword"
        label={t('confirmPassword')}
        autoComplete="new-password"
        required
      />
      <Button type="submit" size="lg" isFullWidth isLoading={formState.isSubmitting} className="sm:col-span-2">
        {t('submit')}
      </Button>
      <Button type="button" variant="ghost" isFullWidth onClick={onBack} className="sm:col-span-2">
        {t('back')}
      </Button>
    </form>
  );
};

export const SignUpFormIsland = () => {
  const t = useTranslations('signUp');
  const router = useRouter();
  useGuestsOnly('/');
  const refusalText = useRefusalText();
  const { secondsLeft, start } = useCooldown();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [refusal, setRefusal] = useState<string>();

  const goTo = (next: Step): void => {
    setRefusal(undefined);
    setStep(next);
  };

  const attempt = async (work: () => Promise<void>): Promise<void> => {
    setRefusal(undefined);
    try {
      await work();
    } catch (error) {
      if (error instanceof ApiProblem && error.reason === 'REGISTRATION_EXPIRED') setStep('email');
      setRefusal(refusalText(error));
    }
  };

  const sendCode = (address: string): Promise<void> =>
    attempt(async () => {
      try {
        await answerOf(visitorApi().POST('/api/v1/auth/register/request-otp', { body: { email: address } }));
      } catch (error) {
        // The page was loaded again, often while the person looked for the mail: its code still works.
        if (!(error instanceof ApiProblem && error.reason === 'CODE_JUST_SENT')) throw error;
      }
      setEmail(address);
      start(RESEND_SECONDS);
      goTo('code');
    });

  const verifyCode = (otp: string): Promise<void> =>
    attempt(async () => {
      const answer = await answerOf(visitorApi().POST('/api/v1/auth/register/verify-otp', { body: { email, otp } }));
      setRegistrationToken(answer.registrationToken);
      goTo('profile');
    });

  const register = (values: IProfileValues): Promise<void> =>
    attempt(async () => {
      const { firstName, lastName, gender, phone, address, password } = values;
      const body = { registrationToken, firstName, lastName, gender, phone, address, password };
      const { user } = await answerOf(visitorApi().POST('/api/v1/auth/register', { body }));
      router.push(`/auth/signin?${new URLSearchParams({ email: user.email, created: '1' }).toString()}`);
    });

  return (
    <>
      <StepBar step={step} />
      {refusal === undefined ? null : (
        <Notice tone="danger" className="mb-6">
          {refusal}
        </Notice>
      )}
      {step === 'email' ? <EmailStep email={email} onSend={sendCode} /> : null}
      {step === 'code' ? (
        <CodeStep
          email={email}
          secondsLeft={secondsLeft}
          onVerify={verifyCode}
          onResend={() => sendCode(email)}
          onChangeEmail={() => {
            goTo('email');
          }}
        />
      ) : null}
      {step === 'profile' ? (
        <ProfileStep
          onRegister={register}
          onBack={() => {
            goTo('email');
          }}
        />
      ) : null}
      <p className="mt-6 text-center text-sm text-muted">
        {t('haveAccount')}{' '}
        <Button asChild variant="link">
          <Link href="/auth/signin">{t('signIn')}</Link>
        </Button>
      </p>
    </>
  );
};
