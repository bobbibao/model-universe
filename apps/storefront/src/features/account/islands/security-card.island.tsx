'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Modal } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Notice } from '@/features/session/components/notice';
import { PasswordField } from '@/features/session/components/password-field';
import { stopBrowserPush } from '@/features/notices/browser-push';
import { PASSWORD_MIN } from '@/features/session/fields';
import { useSession } from '@/features/session/islands/session-provider.island';
import { newPasswordSchema } from '@/features/session/new-password.schema';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { AccountCard } from '../components/account-card';
import { useAccountProblem } from '../use-account-problem';

interface IPasswordValues {
  readonly oldPassword: string;
  readonly newPassword: string;
  readonly repeatPassword: string;
}

const PasswordForm = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useTranslations('account');
  const tSignIn = useTranslations('signIn');
  const tReset = useTranslations('passwordReset');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [problem, setProblem] = useState<string>();

  const schema = useMemo(
    () =>
      z.object({ oldPassword: z.string().min(PASSWORD_MIN, tSignIn('passwordLength', { min: PASSWORD_MIN })) }).and(
        newPasswordSchema({
          length: (limits) => tReset('passwordLength', limits),
          mismatch: tReset('passwordMismatch'),
        }),
      ),
    [tSignIn, tReset],
  );
  const { register, handleSubmit, formState } = useForm<IPasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { oldPassword: '', newPassword: '', repeatPassword: '' },
  });

  const change = async ({ oldPassword, newPassword }: IPasswordValues): Promise<void> => {
    setProblem(undefined);
    try {
      await answerOf(visitorApi().POST('/api/v1/auth/change-password', { body: { oldPassword, newPassword } }));
      notify({ tone: 'success', title: t('passwordChanged') });
      onClose();
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(change)(event);
      }}
    >
      <PasswordField
        {...register('oldPassword')}
        label={t('oldPassword')}
        autoComplete="current-password"
        required
        error={formState.errors.oldPassword?.message}
      />
      <PasswordField
        {...register('newPassword')}
        label={tReset('newPassword')}
        autoComplete="new-password"
        required
        error={formState.errors.newPassword?.message}
      />
      <PasswordField
        {...register('repeatPassword')}
        label={tReset('repeatPassword')}
        autoComplete="new-password"
        required
        error={formState.errors.repeatPassword?.message}
      />
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button type="submit" isLoading={formState.isSubmitting}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
};

export const SecurityCardIsland = () => {
  const t = useTranslations('account');
  const { setAccount } = useSession();
  const problemText = useAccountProblem();
  const [isChanging, setIsChanging] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [problem, setProblem] = useState<string>();

  const signOut = async (): Promise<void> => {
    setIsSigningOut(true);
    setProblem(undefined);
    try {
      // While the session still allows it. A browser that cannot be reached must not keep anybody signed in.
      await stopBrowserPush().catch(() => undefined);
      await answerOf(visitorApi().POST('/api/v1/auth/logout'));
      setAccount(null);
    } catch (error) {
      setProblem(problemText(error));
      setIsSigningOut(false);
    }
  };

  return (
    <AccountCard
      title={t('securityTitle')}
      iconName="shield"
      action={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setIsChanging(true);
            }}
          >
            {t('changePassword')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            isLoading={isSigningOut}
            onClick={() => {
              void signOut();
            }}
          >
            {t('signOut')}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-6 text-muted">{t('securityNote')}</p>
      <p className="mt-2 text-sm leading-6 text-muted">{t('sessionNote')}</p>
      {problem === undefined ? null : (
        <Notice tone="danger" className="mt-4">
          {problem}
        </Notice>
      )}
      <Modal isOpen={isChanging} onOpenChange={setIsChanging} title={t('changePassword')} closeLabel={t('cancel')}>
        <PasswordForm
          onClose={() => {
            setIsChanging(false);
          }}
        />
      </Modal>
    </AccountCard>
  );
};
