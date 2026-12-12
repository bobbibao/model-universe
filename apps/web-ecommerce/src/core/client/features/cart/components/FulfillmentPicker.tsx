'use client';

import DeliveryEta from '@/components/Delivery/DeliveryEta';
import { useLocale, useTranslations } from 'next-intl';
import { useCheckoutDraft } from '@/shared/client/providers/CheckoutDraftProvider';
import { formatVND } from '@/shared/server/utils/utils';
import AdminIcon from '@/components/Admin/AdminIcon';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import type { CarrierQuote, FulfillmentMethod } from '@/shared/fulfillment';

export interface FeeQuote {
  feeVnd: number;
  carrier: CarrierQuote | null;
  options: CarrierQuote[];
  source: 'superai' | 'estimate';
  // How many parcels (waybills) the package optimizer ships the order in.
  parcels?: number;
}

// Checkout delivery choice (docs/business/deposit-delivery-specification.md): courier delivery with the rest collected
// on delivery, or coming to the shop to see and collect it (MeetingSection). A compact two-way switch.
export default function FulfillmentPicker() {
  const t = useTranslations('fulfillment');
  const { fulfillmentMethod, setFulfillmentMethod } = useCheckoutDraft();
  return (
    <>
      <div className="fulfillment-switch" role="radiogroup" aria-label={t('method.title')}>
        {(['COURIER_COD', 'DIRECT_MEETING'] as const).map((method: FulfillmentMethod) => (
          <label
            key={method}
            className={fulfillmentMethod === method ? 'is-selected' : ''}
            title={t(`method.${method}Hint`)}
          >
            <input
              type="radio"
              name="fulfillment-method"
              checked={fulfillmentMethod === method}
              onChange={() => setFulfillmentMethod(method)}
            />
            <AdminIcon name={method === 'COURIER_COD' ? 'truck' : 'users'} size={16} />
            {t(`method.${method}Short`)}
          </label>
        ))}
      </div>
    </>
  );
}

// The courier for the address (SuperAI quotes every carrier; the cheapest is used and its fee added to the order) in
// one line. Customers never pick a carrier, so the other carriers' prices are not shown to them; staff signed in as
// admin still see every carrier's price and delivery time folded underneath, to check the choice.
export function CarrierQuoteLine({ quote, quoting }: { quote: FeeQuote | null; quoting: boolean }) {
  const t = useTranslations('fulfillment'),
    locale = useLocale();
  const carrier = quote?.carrier;
  const { user } = useCurrentUser();
  return (
    <div className="carrier-quote" aria-live="polite">
      <div className="carrier-quote-line">
        <AdminIcon name="truck" size={18} />
        <span>
          {quoting ? (
            <strong>{t('feeQuoting')}</strong>
          ) : quote ? (
            <>
              <strong>
                {carrier ? carrier.carrierName : t('feeEstimated', { amount: formatVND(quote.feeVnd, locale) })}
              </strong>
              {(quote.parcels ?? 1) > 1 && (
                <small className="carrier-quote-parcels">{t('parcels', { count: quote.parcels! })}</small>
              )}
            </>
          ) : (
            <small>{t('carrierPending')}</small>
          )}
        </span>
        {!quoting && carrier && <b>{formatVND(quote.feeVnd, locale)}</b>}
      </div>
      {!quoting && carrier?.estimatedDelivery && <DeliveryEta estimate={carrier.estimatedDelivery} />}
      {user?.role === 'ADMIN' && !quoting && quote && quote.options.length > 1 && (
        <details className="carrier-quote-staff">
          <summary>{t('cheapestOf', { count: quote.options.length })}</summary>
          <ul>
            {quote.options.map((option) => (
              <li key={option.carrierId} className={option.carrierId === carrier?.carrierId ? 'is-chosen' : ''}>
                <span>{option.carrierName}</span>
                <span>{formatVND(option.feeVnd, locale)}</span>
                {option.estimatedDelivery && <small>{option.estimatedDelivery}</small>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
