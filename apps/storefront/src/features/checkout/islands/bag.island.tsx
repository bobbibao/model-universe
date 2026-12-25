'use client';

import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/line-icon';
import { useBag } from '@/features/bag/use-bag';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link } from '@/i18n/navigation';
import { CartPage, EmptyCart } from '../components/cart-page';
import { type IChosenCodes, usePricedBag } from '../use-priced-bag';
import { useProblemToast } from '../use-problem-toast';
import { CustomerBagIsland } from './customer-bag.island';

const NO_CODES: IChosenCodes = { typed: [] };

const GuestBag = () => {
  const t = useTranslations('checkout');
  const { items } = useBag();
  const bag = usePricedBag({ items, customerId: null, delivery: null, codes: NO_CODES, isReady: true });
  useProblemToast(bag.quoteError);
  return (
    <CartPage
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

/** The bag and the checkout on one page. A guest sees the prices and signs in to order. */
export const BagIsland = () => {
  const { account } = useSession();
  const { items } = useBag();
  // Another person in the same tab starts with an empty form.
  if (account) return <CustomerBagIsland key={account.id} account={account} />;
  return items.length > 0 ? <GuestBag /> : <EmptyCart />;
};
