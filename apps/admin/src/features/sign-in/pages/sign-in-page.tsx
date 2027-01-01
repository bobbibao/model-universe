import { useState } from 'react';
import { Navigate, useLoaderData, useNavigate, useSearchParams } from 'react-router';
import { problemMessage } from '../../../lib/api/api-problem';
import { returnPathOf } from '../../session/utils/return-path';
import type { IAdminSession } from '../../session/utils/session';
import { CodeForm } from '../components/code-form';
import { PasswordForm } from '../components/password-form';
import { RecoveryCodes } from '../components/recovery-codes';
import { SetupGuide } from '../components/setup-guide';
import { confirmSetup, type ICredentials, signIn, type SignInStep } from '../utils/sign-in';

export const SignInPage = () => {
  const session = useLoaderData<IAdminSession | null>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [step, setStep] = useState<SignInStep>({ name: 'password' });
  const [credentials, setCredentials] = useState<ICredentials>({ email: '', password: '' });
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const returnPath = returnPathOf(search);

  if (session) return <Navigate to={returnPath} replace />;

  const leave = () => void navigate(returnPath, { replace: true });

  const attempt = async (action: () => Promise<SignInStep>): Promise<void> => {
    setIsBusy(true);
    setProblem(undefined);
    try {
      const next = await action();
      setStep(next);
      if (next.name === 'done') leave();
    } catch (error) {
      setProblem(problemMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  const formProps = { problem, isBusy };

  return (
    <main className="flex min-h-screen items-center justify-center bg-mist p-4 text-mist-ink">
      <title>Đăng nhập quản trị | Model Universe</title>
      <div className="w-full max-w-md">
        <p className="mb-6 flex animate-word items-center justify-center gap-3 font-wordmark text-lg font-semibold">
          <span className="flex size-10 items-center justify-center rounded-[14px] bg-night">
            <img src={`${import.meta.env.BASE_URL}icon-48.png`} alt="" width={26} height={26} className="rounded-md" />
          </span>
          Model Universe
        </p>
        <section className="flex flex-col gap-5 animate-arrive rounded-mist bg-surface p-6 [--from-y:2.5rem] sm:p-8">
          {step.name === 'password' || step.name === 'done' ? (
            <PasswordForm
              {...formProps}
              onSubmit={(entered) => {
                setCredentials(entered);
                void attempt(() => signIn(entered));
              }}
            />
          ) : null}
          {step.name === 'code' ? (
            <CodeForm
              {...formProps}
              title="Nhập mã xác thực"
              hint="Mã 6 số trong ứng dụng xác thực. Mất điện thoại? Dùng một mã khôi phục đã lưu."
              onSubmit={(code) => void attempt(() => signIn(credentials, code))}
            />
          ) : null}
          {step.name === 'setup' ? (
            <CodeForm
              {...formProps}
              title="Bật xác thực hai lớp"
              hint="Mã 6 số ứng dụng đang hiện cho Model Universe."
              onSubmit={(code) => void attempt(() => confirmSetup(credentials, code))}
            >
              <SetupGuide secret={step.secret} uri={step.uri} />
            </CodeForm>
          ) : null}
          {step.name === 'recovery' ? <RecoveryCodes codes={step.codes} onDone={leave} /> : null}
        </section>
      </div>
    </main>
  );
};
