'use client';

import { Button, CheckoutLayout, ConfirmDialog, EmptyState, FormField, Icon, Skeleton, Textarea } from '@mu/ui';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { useShownProblem } from '@/features/account/use-account-problem';
import { countOf } from '@/features/bag/bag';
import { useBag } from '@/features/bag/use-bag';
import { RecommendationsIsland } from '@/features/recommendations/islands/recommendations.island';
import { Notice } from '@/features/session/components/notice';
import { type Account, useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { type DeliveryMethod, type IVisit, type IWish, orderOf, type PaymentPlan, shownTotalVnd } from '../checkout';
import { BagLines } from '../components/bag-lines';
import { ChoiceCards } from '../components/choice-cards';
import { OrderTotal } from '../components/order-total';
import { SectionCard } from '../components/section-card';
import { isVisitComplete, VisitFields } from '../components/visit-fields';
import { type IDeliverySetup, useDeliverySetup } from '../use-delivery-setup';
import { useOpenCheckout } from '../use-open-checkout';
import { useKeepContact } from '../use-keep-contact';
import { usePlaceOrder } from '../use-place-order';
import { type IChosenCodes, type PricedBag, usePricedBag } from '../use-priced-bag';
import { CODE_PARAMS } from '../use-voucher-check';
import { DeliverySectionIsland } from './delivery-section.island';
import { OpenCheckoutIsland } from './open-checkout.island';
import { VoucherSectionIsland } from './voucher-section.island';

const MESSAGE_MAX = 500;
const CART_PATH = '/cart';

const LinesCard = ({ bag }: { readonly bag: PricedBag }) => {
  const t = useTranslations('bag');
  const quoteProblem = useShownProblem(bag.quoteError);
  const { items, setQuantity } = useBag();
  const lines = bag.quote?.lines ?? [];
  const gone = lines.filter(({ status }) => status === 'UNAVAILABLE' || status === 'OUT_OF_STOCK');

  return (
    <SectionCard title={t('lines', { count: countOf(items) })}>
      {quoteProblem === undefined ? null : (
        <Notice tone="danger" className="mb-3">
          <p>{quoteProblem}</p>
          <button type="button" onClick={bag.askAgain} className="min-h-11 cursor-pointer font-semibold underline">
            {t('retry')}
          </button>
        </Notice>
      )}
      {bag.quote?.hasIssues ? (
        <Notice tone="danger" className="mb-3">
          <p>{t('issues')}</p>
          {gone.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                for (const { productId } of gone) setQuantity(productId, 0);
              }}
              className="min-h-11 cursor-pointer font-semibold underline"
            >
              {t('removeGone')}
            </button>
          ) : null}
        </Notice>
      ) : null}
      <BagLines items={items} lines={lines} />
    </SectionCard>
  );
};

/** What goes well with the goods of the bag, once the shop named their prices. */
const BagRecommendations = ({ quote }: Pick<PricedBag, 'quote'>) =>
  quote ? (
    <RecommendationsIsland
      surface="cart"
      bag={{ productIds: quote.lines.map(({ productId }) => productId), subtotalVnd: quote.subtotalVnd }}
      className="mu-wrap py-12"
    />
  ) : null;

interface IHeaderProps {
  /** The title of the page, above whatever the bag has to say. */
  readonly header: ReactNode;
}

const GuestBag = ({ header }: IHeaderProps) => {
  const t = useTranslations('checkout');
  const { items } = useBag();
  const bag = usePricedBag({ items, customerId: null, delivery: null, codes: { typed: [] }, isReady: true });

  return (
    <>
      <CheckoutLayout
        header={header}
        summaryAriaLabel={t('summary')}
        summary={
          <SectionCard title={t('summary')}>
            <OrderTotal bag={bag} delivery="unknown" />
            <Button asChild size="lg" isFullWidth className="mt-5">
              <Link href={signInPath(CART_PATH)}>{t('signIn')}</Link>
            </Button>
            <p className="mt-3 text-sm leading-6 text-muted">{t('signInNote')}</p>
          </SectionCard>
        }
      >
        <LinesCard bag={bag} />
      </CheckoutLayout>
      <BagRecommendations quote={bag.quote} />
    </>
  );
};

type DeliveryKind = 'carrier' | 'pickup' | 'by-hand' | 'unknown';

/** The codes the customer chose, first those of the link to this page: the assistant leads here with one. */
const useChosenCodes = () => {
  const search = useSearchParams();
  const coupon = search.get(CODE_PARAMS.discount) ?? undefined;
  const freeship = search.get(CODE_PARAMS.freeship) ?? undefined;
  const linked: IChosenCodes = {
    ...(coupon !== undefined && { coupon }),
    ...(freeship !== undefined && { freeship }),
    typed: [coupon, freeship].filter((code) => code !== undefined),
  };
  const link = linked.typed.join(' ');
  const [chosen, setChosen] = useState({ link, codes: linked });
  if (chosen.link !== link) setChosen({ link, codes: linked });
  const setCodes = (codes: IChosenCodes): void => {
    setChosen({ link, codes });
  };
  return [chosen.codes, setCodes] as const;
};

const useCheckoutForm = (account: Account, setup: IDeliverySetup) => {
  const { items } = useBag();
  const [method, setMethod] = useState<DeliveryMethod>('COURIER_COD');
  const [addressId, setAddressId] = useState<number>();
  const [visit, setVisit] = useState<IVisit>({
    name: `${account.lastName} ${account.firstName}`.trim(),
    phone: account.phone ?? '',
    date: '',
    slot: '',
  });
  const [message, setMessage] = useState('');
  const [plan, setPlan] = useState<PaymentPlan>('deposit');
  const [codes, setCodes] = useChosenCodes();

  const isPickup = method === 'DIRECT_MEETING';
  const address = setup.addresses.find(({ id }) => id === addressId) ?? setup.addresses[0];
  const delivery = isPickup || !setup.hasAreas ? null : (address?.delivery ?? null);
  const bag = usePricedBag({ items, customerId: account.id, delivery, codes, isReady: true });

  const kind = ((): DeliveryKind => {
    if (isPickup) return 'pickup';
    if (delivery) return 'carrier';
    return setup.hasAreas || !address ? 'unknown' : 'by-hand';
  })();
  const wish: IWish = {
    ...{ items, method, address, visit, message: message.trim(), plan },
    couponCode: bag.quote?.couponCode ?? null,
    freeshipCode: bag.quote?.freeshipCode ?? null,
  };
  useKeepContact(account, wish);

  return { ...{ bag, wish, kind, codes }, setMethod, setAddressId, setVisit, setMessage, setPlan, setCodes, message };
};

interface ICustomerBagProps extends IHeaderProps {
  readonly account: Account;
  readonly setup: IDeliverySetup;
  readonly putAddress: ReturnType<typeof useDeliverySetup>['putAddress'];
}

const CustomerBag = ({ header, account, setup, putAddress }: ICustomerBagProps) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const { items } = useBag();
  const checkout = useOpenCheckout();
  const form = useCheckoutForm(account, setup);
  const { bag, wish, kind } = form;
  const offerProblem = useShownProblem(bag.offerError);
  const { method, address, visit, plan } = wish;
  const { showroom, codLimitVnd } = setup;
  const order = usePlaceOrder({ checkout, onRefused: bag.askAgain });
  const isPickup = method === 'DIRECT_MEETING';
  const isOnline = bag.quote?.isOnlinePayment ?? true;
  const depositText = bag.quote && !bag.quote.hasIssues ? ` · ${money(bag.quote.depositVnd)}` : '';

  /** The first thing the customer still has to do. */
  const missingText = (): string | null => {
    if (bag.quote?.hasIssues) return t('missing.stock');
    if (isPickup) {
      const isComplete = showroom !== null && isVisitComplete(visit, showroom.leadHours, Date.now());
      return isComplete ? null : t('missing.visit');
    }
    if (!address) return t('missing.address');
    if (setup.hasAreas && !address.delivery) return t('addressNeedsAreas');
    return offerProblem ?? null;
  };

  const place = (isByHand: boolean): Promise<void> => {
    const { quote } = bag;
    const missing = missingText();
    const request = quote && orderOf(wish, shownTotalVnd(quote, kind === 'carrier' ? bag.shippingFeeVnd : 0));
    if (missing !== null || !request) {
      order.setProblem(missing ?? t('missing.stock'));
      return Promise.resolve();
    }
    return order.send(request, quote.quote?.id ?? null, isByHand);
  };

  const openCheckout = <OpenCheckoutIsland checkout={checkout} />;
  if (items.length === 0)
    return (
      <CheckoutLayout header={header} banner={openCheckout}>
        <EmptyBag />
      </CheckoutLayout>
    );

  return (
    <>
      <CheckoutLayout
        header={header}
        banner={openCheckout}
        summaryAriaLabel={t('summary')}
        summary={
          <SectionCard title={t('summary')}>
            <OrderTotal bag={bag} delivery={kind} plan={plan} />
            <Button
              type="button"
              size="lg"
              isFullWidth
              className="mt-5"
              isLoading={order.isSending}
              disabled={bag.isAsking || !bag.quote || bag.quoteError !== undefined || checkout.isWaiting}
              onClick={() => {
                void place(!isOnline);
              }}
            >
              {t(isOnline ? 'pay' : 'byHandConfirm')}
            </Button>
            {order.problem === undefined ? null : (
              <Notice tone="danger" className="mt-3">
                {order.problem}
              </Notice>
            )}
            <p className="mt-3 text-sm leading-6 text-muted">
              {t(checkout.isWaiting ? 'payWaiting' : isOnline ? 'payNote' : 'byHandNote')}
            </p>
          </SectionCard>
        }
      >
        <LinesCard bag={bag} />

        <SectionCard title={t('delivery')}>
          <div className="space-y-6">
            <ChoiceCards
              legend={t('delivery')}
              isLegendHidden
              className="sm:grid-cols-2"
              choices={[
                { value: 'COURIER_COD', label: t('courier'), hint: t('courierHint') },
                {
                  value: 'DIRECT_MEETING',
                  label: t('pickup'),
                  hint: t(showroom ? 'pickupHint' : 'pickupMissing'),
                  isDisabled: !showroom,
                },
              ]}
              value={method}
              onChange={form.setMethod}
            />
            {isPickup && showroom ? (
              <VisitFields showroom={showroom} visit={visit} onChange={form.setVisit} />
            ) : (
              <DeliverySectionIsland
                addresses={setup.addresses}
                hasAreas={setup.hasAreas}
                chosen={address}
                onChoose={form.setAddressId}
                onSaved={(saved) => {
                  putAddress(saved);
                  form.setAddressId(saved.id);
                }}
              />
            )}
            {!isPickup && offerProblem !== undefined && !bag.quote?.hasIssues ? (
              <Notice tone="danger">{offerProblem}</Notice>
            ) : null}
            {!isPickup && bag.offer?.carrier?.estimatedDelivery ? (
              <p className="flex items-center gap-2 text-sm text-ink">
                <Icon name="truck" size={17} className="text-brand" />
                {t('estimate', { time: bag.offer.carrier.estimatedDelivery })}
              </p>
            ) : null}
            <FormField label={t('message')}>
              {({ hasError, ...attrs }) => (
                <Textarea
                  {...attrs}
                  hasError={hasError}
                  rows={2}
                  maxLength={MESSAGE_MAX}
                  placeholder={t('messagePlaceholder')}
                  value={form.message}
                  onChange={(event) => {
                    form.setMessage(event.target.value);
                  }}
                />
              )}
            </FormField>
          </div>
        </SectionCard>

        <VoucherSectionIsland
          items={items}
          bag={bag}
          codes={form.codes}
          onChange={form.setCodes}
          hasShippingFee={kind === 'carrier'}
        />

        <SectionCard title={t('payment')}>
          <ChoiceCards
            legend={t('payment')}
            isLegendHidden
            className="sm:grid-cols-2"
            choices={[
              {
                value: 'deposit',
                label: `${t('deposit')}${depositText}`,
                hint: isPickup
                  ? t('depositPickupHint')
                  : [t('depositHint'), codLimitVnd > 0 ? t('depositLimit', { limit: money(codLimitVnd) }) : '']
                      .filter(Boolean)
                      .join(' '),
              },
              { value: 'full', label: t('full'), hint: t(isPickup ? 'fullPickupHint' : 'fullHint') },
            ]}
            value={plan}
            onChange={form.setPlan}
          />
        </SectionCard>
      </CheckoutLayout>
      <BagRecommendations quote={bag.quote} />

      <ConfirmDialog
        isOpen={order.hasNoQr}
        onOpenChange={order.setHasNoQr}
        title={t('byHandTitle')}
        description={t('byHandNote')}
        confirmLabel={t('byHandConfirm')}
        cancelLabel={t('back')}
        processingLabel={t('processing')}
        onConfirm={() => place(true)}
      />
    </>
  );
};

const EmptyBag = () => {
  const t = useTranslations('bag');
  return (
    <EmptyState
      iconName="bag"
      title={t('empty')}
      description={t('emptyNote')}
      action={
        <Button asChild>
          <Link href="/cua-hang">{t('browse')}</Link>
        </Button>
      }
    />
  );
};

const LoadingBag = () => {
  const t = useTranslations('bag');
  return (
    <div role="status" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-72 rounded-panel" />
      <Skeleton className="h-56 rounded-panel" />
    </div>
  );
};

/** The bag and the checkout on one page. A guest sees the prices and signs in to order. */
export const BagIsland = ({ header }: IHeaderProps) => {
  const t = useTranslations('bag');
  const { status, account } = useSession();
  const { items, isReady } = useBag();
  const { setup, error, reload, putAddress } = useDeliverySetup(account?.id ?? null);
  const problem = useShownProblem(error);

  if (isReady && status !== 'loading' && !account && items.length > 0) return <GuestBag header={header} />;
  if (isReady && account && setup)
    // Another person in the same tab starts with an empty form.
    return <CustomerBag key={account.id} {...{ header, account, setup, putAddress }} />;

  const isLoading = !isReady || status === 'loading' || (account !== null && error === undefined);
  return (
    <CheckoutLayout header={header}>
      {isLoading ? <LoadingBag /> : null}
      {!isLoading && !account ? <EmptyBag /> : null}
      {!isLoading && account ? (
        <EmptyState
          iconName="alert"
          title={t('setupFailed')}
          description={problem}
          action={
            <Button
              type="button"
              onClick={() => {
                void reload();
              }}
            >
              {t('retry')}
            </Button>
          }
        />
      ) : null}
    </CheckoutLayout>
  );
};
