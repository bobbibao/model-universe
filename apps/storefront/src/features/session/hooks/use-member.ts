import { useToast } from '@/components/feedback/toast';
import { useTranslations } from 'next-intl';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useSession } from '../components/session-provider';
import { signInPath } from '../utils/return-path';

/** `true` when somebody is signed in; a guest is offered to sign in and to come back to this page. */
export const useMember = (): ((title: string) => boolean) => {
  const t = useTranslations('saved');
  const tCommon = useTranslations('common');
  const refusalText = useRefusalText('saved.refusals');
  const { status, error, refresh } = useSession();
  const { notify } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  return (title) => {
    if (status === 'signed-in') return true;
    if (status === 'loading') return false;
    if (status === 'failed') {
      notify({
        tone: 'danger',
        title: refusalText(error),
        action: {
          label: tCommon('retry'),
          onClick: () => {
            void refresh();
          },
        },
      });
      return false;
    }
    notify({
      title,
      action: {
        label: t('signIn'),
        onClick: () => {
          router.push(signInPath(`${pathname}${globalThis.location.search}`));
        },
      },
    });
    return false;
  };
};
