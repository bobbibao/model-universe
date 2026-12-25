'use client';

import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useSession } from '../components/session-provider';
import { signInPath } from '../utils/return-path';

/** `true` when somebody is signed in; a guest is offered to sign in and to come back to this page. */
export const useMember = (): ((title: string, hint?: string) => boolean) => {
  const t = useTranslations('saved');
  const { status } = useSession();
  const { notify } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  return (title, hint) => {
    if (status === 'signed-in') return true;
    if (status === 'loading') return false;
    notify({
      title,
      description: hint,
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
