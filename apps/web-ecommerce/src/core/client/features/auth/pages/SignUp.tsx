'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import { useRouter } from '@/i18n/navigation';

import Stepper from '@/components/Stepper/Stepper';
import TextField from '@/components/FormElements/TextField';
import SelectField from '@/components/FormElements/SelectField';
import AuthApi from '@/core/client/api/Auth';
import type { RegisterProfile } from '@/shared/types/user';
import AuthCard, { primaryButtonClassName, secondaryButtonClassName } from '../components/AuthCard';

const RESEND_SECONDS = 60;
const MIN_PASSWORD_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s.-]{8,15}$/;

const emptyProfile: RegisterProfile = {
  firstName: '',
  lastName: '',
  gender: '',
  phone: '',
  address: '',
  password: '',
  confirmPassword: '',
};

type ProfileErrors = Partial<Record<keyof RegisterProfile, string>>;
type ProfileMessages = Record<keyof RegisterProfile, string>;

const validateProfile = (profile: RegisterProfile, messages: ProfileMessages): ProfileErrors => {
  const errors: ProfileErrors = {};
  if (!profile.firstName.trim()) errors.firstName = messages.firstName;
  if (!profile.lastName.trim()) errors.lastName = messages.lastName;
  if (!profile.gender) errors.gender = messages.gender;
  if (!PHONE_PATTERN.test(profile.phone.trim())) errors.phone = messages.phone;
  if (profile.address.trim().length < 4) errors.address = messages.address;
  if (profile.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = messages.password;
  }
  if (profile.confirmPassword !== profile.password) errors.confirmPassword = messages.confirmPassword;
  return errors;
};

const SignUp = () => {
  const t = useTranslations('signUp');
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState<string>();
  const [resendIn, setResendIn] = useState(0);
  const [registrationToken, setRegistrationToken] = useState('');
  const [profile, setProfile] = useState<RegisterProfile>(emptyProfile);
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendOtp = async () => {
    if (!EMAIL_PATTERN.test(email.trim())) {
      setEmailError(t('errors.email'));
      return;
    }
    setEmailError(undefined);
    setSubmitting(true);
    const sent = await AuthApi.requestRegisterOtp(email.trim());
    setSubmitting(false);
    if (sent) {
      setOtp('');
      setResendIn(RESEND_SECONDS);
      setStep(1);
    }
  };

  const handleEmailSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await sendOtp();
  };

  const handleOtpSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setOtpError(t('errors.otp'));
      return;
    }
    setOtpError(undefined);
    setSubmitting(true);
    const token = await AuthApi.verifyRegisterOtp(email.trim(), otp.trim());
    setSubmitting(false);
    if (token) {
      setRegistrationToken(token);
      setStep(2);
    }
  };

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateProfile(profile, {
      firstName: t('errors.firstName'),
      lastName: t('errors.lastName'),
      gender: t('errors.gender'),
      phone: t('errors.phone'),
      address: t('errors.address'),
      password: t('errors.password', { min: MIN_PASSWORD_LENGTH }),
      confirmPassword: t('errors.confirmPassword'),
    });
    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    const user = await AuthApi.register(registrationToken, profile);
    setSubmitting(false);
    if (user) {
      router.push(`/auth/signin?email=${encodeURIComponent(user.email)}`);
    }
  };

  const updateProfile = (field: keyof RegisterProfile) => (value: string) =>
    setProfile((current) => ({ ...current, [field]: value }));

  return (
    <AuthCard title={t('title')}>
      <div className="mb-8">
        <Stepper steps={[t('stepEmail'), t('stepOtp'), t('stepProfile')]} currentStep={step} />
      </div>

      {step === 0 && (
        <form onSubmit={handleEmailSubmit} className="flex flex-col gap-5" noValidate>
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder={t('emailPlaceholder')}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={emailError}
          />
          <button type="submit" className={primaryButtonClassName} disabled={submitting}>
            {submitting ? t('sendingCode') : t('sendCode')}
          </button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={handleOtpSubmit} className="flex flex-col gap-5" noValidate>
          <p className="text-body dark:text-store-muted">
            {t.rich('codeSentTo', {
              email: () => (
                <span className="font-medium text-black [overflow-wrap:anywhere] dark:text-white">{email}</span>
              ),
            })}
          </p>
          <TextField
            label={t('otpLabel')}
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder={t('otpPlaceholder')}
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
            error={otpError}
          />
          <button type="submit" className={primaryButtonClassName} disabled={submitting}>
            {submitting ? t('verifying') : t('verify')}
          </button>
          <div className="flex justify-between text-sm">
            <button
              type="button"
              className="text-body hover:underline dark:text-store-muted"
              onClick={() => setStep(0)}
            >
              {t('changeEmail')}
            </button>
            <button
              type="button"
              className="font-medium text-brand-hover hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              disabled={resendIn > 0 || submitting}
              onClick={sendOtp}
            >
              {resendIn > 0 ? t('resendIn', { seconds: resendIn }) : t('resend')}
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form method="post" onSubmit={handleProfileSubmit} className="grid grid-cols-1 gap-5 sm:grid-cols-2" noValidate>
          <TextField
            label={t('firstName')}
            name="firstName"
            autoComplete="given-name"
            value={profile.firstName}
            onChange={(event) => updateProfile('firstName')(event.target.value)}
            error={profileErrors.firstName}
          />
          <TextField
            label={t('lastName')}
            name="lastName"
            autoComplete="family-name"
            value={profile.lastName}
            onChange={(event) => updateProfile('lastName')(event.target.value)}
            error={profileErrors.lastName}
          />
          <SelectField
            label={t('gender')}
            name="gender"
            placeholder={t('genderPlaceholder')}
            options={[
              { value: 'M', label: t('male') },
              { value: 'F', label: t('female') },
            ]}
            value={profile.gender}
            onChange={(event) => updateProfile('gender')(event.target.value)}
            error={profileErrors.gender}
          />
          <TextField
            label={t('phone')}
            name="phone"
            type="tel"
            autoComplete="tel"
            value={profile.phone}
            onChange={(event) => updateProfile('phone')(event.target.value)}
            error={profileErrors.phone}
          />
          <TextField
            label={t('address')}
            name="address"
            autoComplete="street-address"
            className="sm:col-span-2"
            value={profile.address}
            onChange={(event) => updateProfile('address')(event.target.value)}
            error={profileErrors.address}
          />
          <TextField
            label={t('password')}
            name="password"
            type="password"
            autoComplete="new-password"
            value={profile.password}
            onChange={(event) => updateProfile('password')(event.target.value)}
            error={profileErrors.password}
          />
          <TextField
            label={t('confirmPassword')}
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={profile.confirmPassword}
            onChange={(event) => updateProfile('confirmPassword')(event.target.value)}
            error={profileErrors.confirmPassword}
          />
          <div className="flex flex-col gap-3 sm:col-span-2">
            <button type="submit" className={primaryButtonClassName} disabled={submitting}>
              {submitting ? t('submitting') : t('submit')}
            </button>
            <button type="button" className={secondaryButtonClassName} onClick={() => setStep(0)} disabled={submitting}>
              {t('back')}
            </button>
          </div>
        </form>
      )}

      <p className="mt-6 text-center text-body dark:text-store-muted">
        {t('haveAccount')}{' '}
        <Link href="/auth/signin" className="-my-3 inline-block py-3 font-medium text-brand-hover hover:underline">
          {t('signIn')}
        </Link>
      </p>
    </AuthCard>
  );
};

export default SignUp;
