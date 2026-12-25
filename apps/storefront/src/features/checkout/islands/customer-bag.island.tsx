'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { LineIcon } from '@/components/line-icon';
import { useToast } from '@/components/toast';
import { countOf } from '@/features/bag/bag';
import { useBag } from '@/features/bag/use-bag';
import { toDelivery } from '@/features/delivery/areas';
import type { Account } from '@/features/session/islands/session-provider.island';
import { useShopFormat } from '@/lib/use-shop-format';
import { type CheckoutOrder, orderOf, shownTotalVnd, type Showroom } from '../checkout';
import { CarrierQuoteLine } from '../components/carrier-quote-line';
import { CartPage, EmptyCart } from '../components/cart-page';
import { DeliveryMethodSwitch } from '../components/delivery-method-switch';
import { MeetingSection } from '../components/meeting-section';
import { OrderConfirmSummary } from '../components/order-confirm-summary';
import { PaymentPlanPicker } from '../components/payment-plan-picker';
import { type ContactErrors, contactErrors } from '../shipping-errors';
import { useCheckoutDraft } from '../use-checkout-draft';
import { useChosenCodes } from '../use-chosen-codes';
import { useCodLimit, useShowroom } from '../use-delivery-facts';
import { useKeepContact } from '../use-keep-contact';
import { useOpenCheckout } from '../use-open-checkout';
import { usePlaceOrder } from '../use-place-order';
import { usePricedBag } from '../use-priced-bag';
import { useProblemToast } from '../use-problem-toast';
import { DeliveryAddressIsland } from './delivery-address.island';
import { PaymentModal, PendingCheckoutBar } from './open-checkout.island';

/** After the page has drawn: the fields may only show up with their errors. */
const goToField = (selector: string): void => {
  requestAnimationFrame(() => {
    const field = [...document.querySelectorAll<HTMLInputElement>(selector)].find(
      (input) => !input.disabled && (input.ariaInvalid === 'true' || !input.value.trim()),
    );
    const isStill = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    field?.focus();
    field?.scrollIntoView({ block: 'center', behavior: isStill ? 'auto' : 'smooth' });
  });
};

const useCheckoutForm = (account: Account) => {
  const { items } = useBag();
  const [draft, change] = useCheckoutDraft(account);
  const [codes, setCodes] = useChosenCodes();
  const isCourier = draft.method === 'COURIER_COD';
  const delivery = isCourier ? toDelivery(draft.address) : null;
  const bag = usePricedBag({ items, customerId: account.id, delivery, codes, isReady: true });
  const showroom = useShowroom(!isCourier);
  const { quote } = bag;
  const totalVnd = quote ? shownTotalVnd(quote, bag.shippingFeeVnd) : 0;
  const upfrontVnd = draft.plan === 'full' ? totalVnd : Math.min(quote?.depositVnd ?? 0, totalVnd);
  useKeepContact(account, draft);
  useProblemToast(bag.offerError);
  useProblemToast(bag.quoteError);
  return { items, draft, change, codes, setCodes, isCourier, delivery, bag, showroom, totalVnd, upfrontVnd };
};
type CheckoutForm = ReturnType<typeof useCheckoutForm>;

/** Says the first thing that is missing and leads there; `isReady` when nothing is. */
const useCheckForm = ({ draft, isCourier, delivery, bag, showroom }: CheckoutForm) => {
  const tFulfillment = useTranslations('fulfillment');
  const tMeeting = useTranslations('meeting');
  const { notify } = useToast();
  const [errors, setErrors] = useState<ContactErrors>({});

  const missingText = (): string | null => {
    if (isCourier && !delivery) return tFulfillment('addressRequired');
    if (isCourier && !bag.offer) return tFulfillment('feeQuoting');
    if (!isCourier && !showroom) return tMeeting('noShowroom');
    return !isCourier && !draft.visit.date ? tFulfillment('meetingDateRequired') : null;
  };

  const isReady = (): boolean => {
    const missing = missingText();
    if (missing !== null) {
      notify({ tone: 'danger', title: missing });
      if (isCourier && !delivery) goToField('#checkout .address-picker input');
      return false;
    }
    const found = contactErrors(draft.contact);
    setErrors(found);
    const hasErrors = Object.keys(found).length > 0;
    if (hasErrors) goToField('#checkout [aria-invalid="true"]');
    return !hasErrors;
  };
  return { errors, isReady };
};

interface IConfirmOrderProps {
  readonly form: CheckoutForm;
  readonly onConfirm: (order: CheckoutOrder, quoteId: string | null) => Promise<void>;
  readonly onClose: () => void;
}

const collectAt = (showroom: Showroom | null | undefined): string => showroom?.address ?? '';

const ConfirmOrder = ({ form, onConfirm, onClose }: IConfirmOrderProps) => {
  const t = useTranslations('checkout');
  const tFulfillment = useTranslations('fulfillment');
  const { items, draft, delivery, isCourier, bag, showroom, totalVnd, upfrontVnd } = form;
  const { quote, offer } = bag;
  if (!quote) return null;
  const { street, communeName, districtName, provinceName } = delivery ?? {};
  const { date, slot } = draft.visit;
  const order = orderOf(draft, items, quote, totalVnd);
  return (
    <ConfirmModal
      title={t('confirmTitle')}
      confirmLabel={t(quote.isOnlinePayment ? 'confirmPay' : 'confirm')}
      onConfirm={() => (order ? onConfirm(order, quote.quote?.id ?? null) : undefined)}
      onClose={onClose}
    >
      <OrderConfirmSummary
        quote={quote}
        itemCount={countOf(items)}
        offer={isCourier ? (offer ?? null) : null}
        recipient={`${draft.contact.recipientName} · ${draft.contact.phone}`}
        address={
          isCourier ? [street, communeName, districtName, provinceName].filter(Boolean).join(', ') : collectAt(showroom)
        }
        visit={isCourier ? undefined : `${date.split('-').reverse().join('/')} · ${tFulfillment(`slots.${slot}`)}`}
        totalVnd={totalVnd}
        upfrontVnd={upfrontVnd}
      />
    </ConfirmModal>
  );
};

/** The bag of somebody who is signed in, with the whole checkout under it. */
export const CustomerBagIsland = ({ account }: { readonly account: Account }) => {
  const t = useTranslations('checkout');
  const tFulfillment = useTranslations('fulfillment');
  const { money } = useShopFormat();
  const form = useCheckoutForm(account);
  const { items, draft, change, isCourier, bag, totalVnd, upfrontVnd } = form;
  const checkout = useOpenCheckout();
  const { errors, isReady } = useCheckForm(form);
  const isOnline = bag.quote?.isOnlinePayment ?? false;
  const order = usePlaceOrder({ checkout, isOnline, onRefused: bag.askAgain });
  const codLimitVnd = useCodLimit();
  const [isConfirming, setIsConfirming] = useState(false);
  const { session } = checkout;
  const pending = checkout.isWaiting ? session : undefined;
  const pendingPlan = pending?.paymentPlan;

  useEffect(() => {
    if (pendingPlan) change({ plan: pendingPlan });
  }, [pendingPlan, change]);

  if (items.length === 0) return <EmptyCart />;

  // What the carrier cannot collect is paid before.
  const isOverLimit = isCourier && codLimitVnd > 0 && totalVnd > codLimitVnd;
  const action = (className: string) => (
    <button
      type="button"
      disabled={!pending && (bag.isAsking || !bag.quote || bag.quote.hasIssues)}
      className={className}
      onClick={() => {
        if (pending) checkout.show();
        else if (isReady()) setIsConfirming(true);
      }}
    >
      {t(pending ? 'resumePayment' : isOnline ? 'payNow' : 'placeNow')}
      <LineIcon name="arrow" size={17} />
    </button>
  );

  return (
    <>
      <CartPage
        {...{
          items,
          bag,
          totalVnd,
          upfrontVnd,
          action,
          method: draft.method,
          codes: form.codes,
          onCodes: form.setCodes,
        }}
        banner={pending && <PendingCheckoutBar session={pending} checkout={checkout} />}
      >
        <section id="checkout" className="cart-delivery">
          <div className="cart-panel-heading">
            <h2>
              <LineIcon name="pin" size={18} />
              {t('shippingTitle')}
            </h2>
            <DeliveryMethodSwitch
              method={draft.method}
              onChange={(method) => {
                change({ method });
              }}
            />
          </div>
          <div className="cart-delivery-body">
            {isCourier ? (
              <DeliveryAddressIsland draft={draft} onChange={change} errors={errors}>
                <CarrierQuoteLine offer={bag.offer} isAsking={bag.isFeeAsked} />
              </DeliveryAddressIsland>
            ) : (
              <MeetingSection draft={draft} onChange={change} errors={errors} showroom={form.showroom} />
            )}
          </div>
          <PaymentPlanPicker
            plan={draft.plan}
            depositVnd={pending?.depositDueVnd ?? Math.min(bag.quote?.depositVnd ?? 0, totalVnd)}
            totalVnd={pending?.totalVnd ?? totalVnd}
            isInPerson={!isCourier}
            isLocked={isConfirming || checkout.isLoading || pending !== undefined}
            onChange={(plan) => {
              change({ plan });
            }}
          />
          {isOverLimit && (
            <p className="payment-plan-note">
              {tFulfillment('codLimitNote', { limit: money(codLimitVnd), minimum: money(upfrontVnd) })}
            </p>
          )}
          {isOnline && <p className="payment-plan-note">{tFulfillment('onlinePaymentNote')}</p>}
        </section>
      </CartPage>
      {isConfirming && (
        <ConfirmOrder
          form={form}
          onConfirm={async (request, quoteId) => {
            await order.send(request, quoteId);
            setIsConfirming(false);
          }}
          onClose={() => {
            if (!order.isSending) setIsConfirming(false);
          }}
        />
      )}
      {session && checkout.isShown && <PaymentModal session={session} checkout={checkout} />}
    </>
  );
};
