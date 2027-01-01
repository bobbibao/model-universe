import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/empty-state';
import { LineIcon } from '@/components/icons/line-icon';
import { PromoIcon } from '@/components/icons/promo-icon';
import { WorkspaceHeader } from '@/components/layout/workspace-header';
import { countOf, type IBagItem } from '@/features/bag/utils/bag';
import { CartContactHelp } from '@/features/contact/components/cart-contact-help';
import { signInPath } from '@/features/session/utils/return-path';
import { Link } from '@/i18n/navigation';
import { useOwnHeight } from '@/hooks/use-own-height';
import { useShopFormat } from '@/hooks/use-shop-format';
import { type DeliveryMethod, type ICheckoutDraft, isMemberCode, memberSavingVnd } from '../utils/checkout';
import { useOrderMessage } from '../hooks/use-order-message';
import type { IChosenCodes, PricedBag } from '../hooks/use-priced-bag';
import { VoucherSection } from './voucher-section';
import { CartLines } from './cart-lines';
import { CartTotals, savedOf } from './cart-totals';
import { FreeshipProgress } from './freeship-progress';

export const EmptyCart = () => {
  const t = useTranslations('checkout');
  return (
    <section className="mu-wrap store-workspace cart-workspace">
      <WorkspaceHeader title={t('title')} icon="bag" />
      <EmptyState icon="bag" hasMascot title={t('emptyTitle')} description={t('empty')}>
        <Link href="/cua-hang" className="mu-button">
          {t('continue')}
          <LineIcon name="arrow" size={16} />
        </Link>
      </EmptyState>
    </section>
  );
};

interface IOffersProps {
  readonly items: readonly IBagItem[];
  readonly bag: PricedBag;
  readonly method: DeliveryMethod;
  /** `null` for a guest, who has no codes. */
  readonly codes: IChosenCodes | null;
  readonly onCodes: (codes: IChosenCodes) => void;
}

/** Only one voucher applies to the goods: says when the one of every member saves more. */
const MemberHint = ({ bag, isGuest }: { readonly bag: PricedBag; readonly isGuest: boolean }) => {
  const t = useTranslations('checkout.memberHint');
  const { money } = useShopFormat();
  const { quote, vouchers, isAsking } = bag;
  const savingVnd = memberSavingVnd(quote?.lines ?? []);
  const usedVnd = quote?.voucherDiscountVnd ?? 0;
  const isUsed = isMemberCode(quote?.couponCode ?? null) && usedVnd > 0;
  const isUsable = vouchers?.options.some(({ code, refusal }) => isMemberCode(code) && refusal === null) ?? false;
  if (savingVnd <= usedVnd || isUsed || (!isGuest && (isAsking || !isUsable))) return null;
  return (
    <p className="cart-member-hint">
      <LineIcon name="spark" size={14} />
      {isGuest ? (
        <Link href={signInPath('/cart')}>{t('guest', { amount: money(savingVnd) })}</Link>
      ) : (
        <span>{t('other', { amount: money(savingVnd) })}</span>
      )}
    </p>
  );
};

const CartOffers = ({ items, bag, method, codes, onCodes }: IOffersProps) => {
  const t = useTranslations('checkout');
  const tVouchers = useTranslations('voucherPicker');
  const { quote, shippingFeeVnd } = bag;
  const isGuest = codes === null;
  return (
    <div className="cart-offers">
      {method === 'COURIER_COD' && quote && quote.benefitSubtotalVnd > 0 && (
        <FreeshipProgress
          subtotalVnd={quote.benefitSubtotalVnd}
          appliedVnd={quote.shippingDiscountVnd}
          isGuest={isGuest}
          hasFee={shippingFeeVnd > 0}
        />
      )}
      <div className="cart-summary-group">
        <h3>{t('couponTitle')}</h3>
        {!isGuest && (
          <Link href="/uu-dai" className="cart-summary-link">
            {tVouchers('huntShort')}
          </Link>
        )}
      </div>
      {isGuest ? (
        <section className="voucher-section">
          <Link href={signInPath('/cart')} className="voucher-row is-guest">
            <span className="voucher-row-icon">
              <PromoIcon name="ticket" size={18} />
            </span>
            <span className="voucher-row-label">{tVouchers('signIn')}</span>
            <PromoIcon name="arrow" size={16} />
          </Link>
        </section>
      ) : (
        <VoucherSection items={items} bag={bag} codes={codes} onChange={onCodes} />
      )}
      <MemberHint bag={bag} isGuest={isGuest} />
    </div>
  );
};

export interface ICartFrameProps extends IOffersProps {
  readonly totalVnd: number;
  readonly upfrontVnd: number | null;
  /** The one step to go on, in the summary and in the bar of a phone. */
  readonly action: (className: string) => ReactNode;
  readonly banner?: ReactNode;
  /** What the customer filled in; a guest has no form. */
  readonly draft?: ICheckoutDraft;
  /** The form of the delivery and the payment. */
  readonly children?: ReactNode;
}

/** The goods, what comes under them, and the total with the way on. */
export const CartFrame = ({ totalVnd, upfrontVnd, action, banner, draft, children, ...offers }: ICartFrameProps) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const { items, bag, method, codes } = offers;
  const { quote, isAsking } = bag;
  const saved = savedOf(bag);
  const sidebarRef = useOwnHeight<HTMLElement>();
  // Never show or copy an order message from a previous or failed quote.
  const message = useOrderMessage(isAsking || bag.quoteError !== undefined ? undefined : quote, draft);
  // What cannot be bought now has no part in the total.
  const pricedCount = countOf(quote?.lines.filter(({ status }) => status === 'OK') ?? []);
  const isMemberPriced = codes !== null && (isAsking || !quote || isMemberCode(quote.couponCode));

  return (
    <section className="mu-wrap store-workspace cart-workspace">
      <WorkspaceHeader
        title={t('title')}
        count={t('countChip', { count: countOf(items) })}
        actions={
          <Link href="/cua-hang" className="store-text-link">
            {t('continue')}
            <LineIcon name="arrow" size={16} />
          </Link>
        }
      />
      {banner}
      <div className="cart-workspace-layout">
        <div className="cart-main">
          <CartLines
            items={items}
            quote={quote}
            isMemberPriced={isMemberPriced}
            isLoading={isAsking && !quote}
            hasError={bag.quoteError !== undefined}
            onRetry={bag.askAgain}
          />
          {children}
        </div>
        <aside ref={sidebarRef} className="cart-sidebar" aria-label={t('summaryTitle')}>
          <section className="cart-order-summary" aria-busy={isAsking}>
            <header className="cart-summary-head">
              <h2>{t('summaryTitle')}</h2>
              <span>{t('countChip', { count: pricedCount })}</span>
            </header>
            <CartOffers {...offers} />
            <CartTotals {...{ bag, method, totalVnd, upfrontVnd }} action={action('mu-button cart-review-button')} />
          </section>
          <CartContactHelp message={message} />
        </aside>
      </div>
      <div className="cart-mobile-bar">
        <div>
          <span>{t('mobileTotal', { count: pricedCount })}</span>
          <strong>{money(totalVnd)}</strong>
          {saved.vnd > 0 && <small>{t('savedShort', { percent: saved.percent })}</small>}
        </div>
        {action('mu-button cart-mobile-bar-button')}
      </div>
    </section>
  );
};
