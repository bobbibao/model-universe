'use client';

import { useToast } from '@/components/feedback/toast';
import { useTranslations } from 'next-intl';
import { createContext, useContext, type ReactNode } from 'react';
import { recordEvent, surfaceOf } from '@/features/recommendations/utils/behavior';
import { useMember } from '@/features/session/hooks/use-member';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { AnswerOf } from '@/lib/api/api-answer';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type IOwnList, useOwnList } from '../hooks/use-own-list';

export type SavedProduct = AnswerOf<'/api/v1/wishlist'>[number];
export type Restock = AnswerOf<'/api/v1/restocks'>[number];

interface ISavedProducts {
  readonly wishlist: IOwnList<SavedProduct>;
  readonly restocks: IOwnList<Restock>;
}

const loadWishlist = () => answerOf(visitorApi().GET('/api/v1/wishlist'));
const loadRestocks = () => answerOf(visitorApi().GET('/api/v1/restocks'));

const SavedProductsContext = createContext<ISavedProducts | undefined>(undefined);

/** Every heart and every stock alert of a page agree, because they read the same two lists. */
export const SavedProductsProvider = ({ children }: { readonly children: ReactNode }) => {
  const wishlist = useOwnList(loadWishlist);
  const restocks = useOwnList(loadRestocks);
  return <SavedProductsContext value={{ wishlist, restocks }}>{children}</SavedProductsContext>;
};

const useSavedProducts = (): ISavedProducts => {
  const saved = useContext(SavedProductsContext);
  if (!saved) throw new Error('SavedProductsProvider is missing.');
  return saved;
};

export const useWishlist = () => {
  const t = useTranslations('wishlistToast');
  const { notify } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const isMember = useMember();
  const { wishlist } = useSavedProducts();
  const { items, change } = wishlist;
  const itemOf = (productId: number): SavedProduct | undefined => items?.find((item) => item.productId === productId);

  const remove = ({ id, productId }: Pick<SavedProduct, 'id' | 'productId'>): Promise<boolean> =>
    change(productId, () =>
      answerOf(visitorApi().DELETE('/api/v1/wishlist/{itemId}', { params: { path: { itemId: id } } })),
    );

  const toggle = async (productId: number, name: string): Promise<void> => {
    if (!isMember(t('signInTitle'), t('signInHint'))) return;
    const saved = itemOf(productId);
    const isDone = saved
      ? await remove(saved)
      : await change(productId, () => answerOf(visitorApi().POST('/api/v1/wishlist', { body: { productId } })));
    if (!isDone) return;
    if (!saved) recordEvent({ eventType: 'wishlist_add', productId, surface: surfaceOf(pathname) });
    notify({
      tone: saved ? 'plain' : 'success',
      title: t(saved ? 'removedTitle' : 'savedTitle'),
      description: saved ? t('removedHint') : t('savedHint', { name }),
      action: {
        label: t('viewSaved'),
        onClick: () => {
          router.push('/wishlist');
        },
      },
    });
  };

  return { ...wishlist, isSaved: (productId: number): boolean => itemOf(productId) !== undefined, remove, toggle };
};

export const useRestocks = () => {
  const t = useTranslations('saved');
  const { notify } = useToast();
  const isMember = useMember();
  const { restocks } = useSavedProducts();
  const isWaiting = (productId: number): boolean =>
    restocks.items?.some((restock) => restock.productId === productId && restock.isActive) ?? false;

  const toggle = async (productId: number): Promise<void> => {
    if (!isMember(t('signInForAlert'), t('signInHint'))) return;
    const isActive = !isWaiting(productId);
    const isDone = await restocks.change(productId, () =>
      answerOf(
        visitorApi().PUT('/api/v1/restocks/{productId}', { params: { path: { productId } }, body: { isActive } }),
      ),
    );
    if (isDone) notify({ tone: isActive ? 'success' : 'info', title: t(isActive ? 'alertStarted' : 'alertStopped') });
  };

  return { ...restocks, isWaiting, toggle };
};
