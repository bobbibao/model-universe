import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { stopBrowserPush } from '@/features/notices/utils/browser-push';
import { useSession } from '@/features/session/components/session-provider';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { clearAccountDrafts } from '@/lib/utils/account-draft';

export interface ISignOutButtonProps {
  readonly className?: string;
}

/** Signs the customer out of the storefront, matching today's studio-signout control. */
export const SignOutButton = ({ className = '' }: ISignOutButtonProps) => {
  const t = useTranslations('nav');
  const { account, setAccount } = useSession();
  const [isBusy, setIsBusy] = useState(false);
  const [isFailed, setIsFailed] = useState(false);

  const signOut = async (): Promise<void> => {
    if (isBusy) return;
    setIsBusy(true);
    setIsFailed(false);
    try {
      await stopBrowserPush().catch(() => undefined);
      await answerOf(visitorApi().POST('/api/v1/auth/logout'));
      clearAccountDrafts(account?.id);
      setAccount(null);
    } catch {
      setIsFailed(true);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className={`studio-signout ${className}`.trim()}>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => {
          void signOut();
        }}
      >
        {t(isBusy ? 'signingOut' : 'logout')}
      </button>
      {isFailed ? <span role="alert">{t('logoutFailed')}</span> : null}
    </div>
  );
};
