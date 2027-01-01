'use client';

import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/icons/line-icon';
import { WorkspaceHeader } from '@/components/layout/workspace-header';
import { useBag } from '@/features/bag/hooks/use-bag';
import { useSession } from '@/features/session/components/session-provider';
import { signInPath } from '@/features/session/utils/return-path';
import { Link } from '@/i18n/navigation';
import { CartFrame, EmptyCart } from '../components/cart-frame';
import { type IChosenCodes, usePricedBag } from '../hooks/use-priced-bag';
import { useProblemToast } from '../hooks/use-problem-toast';
import { CustomerBag } from '../components/customer-bag';

const NO_CODES: IChosenCodes = { typed: [] };

const GuestBag = () => {
  const t = useTranslations('checkout');
  const { items } = useBag();
  const bag = usePricedBag({ items, customerId: null, delivery: null, codes: NO_CODES, isReady: true });
  useProblemToast(bag.quoteError);
  return (
    <CartFrame
      {...{ items, bag, codes: null, upfrontVnd: null }}
      method="COURIER_COD"
      onCodes={() => undefined}
      totalVnd={bag.quote?.totalVnd ?? 0}
      action={(className) => (
        <Link href={signInPath('/cart')} className={className}>
          {t('signIn')}
          <LineIcon name="arrow" size={17} />
        </Link>
      )}
    />
  );
};

const LoadingCart = () => {
  const t = useTranslations('checkout');
  const tCommon = useTranslations('common');
  return (
    <section className="mu-wrap store-workspace cart-workspace">
      <WorkspaceHeader title={t('title')} icon="bag" />
      <p className="mu-note py-12 text-center" role="status">
        {tCommon('loading')}
      </p>
    </section>
  );
};

/** The bag and the checkout on one page. A guest sees the prices and signs in to order. */
export const CartPage = () => {
  const { account, status } = useSession();
  const { items, isReady } = useBag();
  if (!isReady || status === 'loading') return <LoadingCart />;
  // Another person in the same tab starts with an empty form.
  if (account) return <CustomerBag key={account.id} account={account} />;
  return items.length > 0 ? <GuestBag /> : <EmptyCart />;
};
