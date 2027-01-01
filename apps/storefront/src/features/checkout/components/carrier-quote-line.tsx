import { useTranslations } from 'next-intl';
import { DeliveryEta } from '@/components/product/delivery-eta';
import { LineIcon } from '@/components/icons/line-icon';
import { useSession } from '@/features/session/components/session-provider';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { DeliveryOffer } from '../utils/checkout';

/** The prices of the other carriers, for the staff to check the choice. */
const StaffOffers = ({ offer: { options, carrier } }: { readonly offer: DeliveryOffer }) => {
  const t = useTranslations('fulfillment');
  const { money } = useShopFormat();
  return (
    <details className="carrier-quote-staff">
      <summary>{t('cheapestOf', { count: options.length })}</summary>
      <ul>
        {options.map(({ carrierId, carrierName, feeVnd, estimatedDelivery }) => (
          <li key={carrierId} className={carrierId === carrier?.carrierId ? 'is-chosen' : ''}>
            <span>{carrierName}</span>
            <span>{money(feeVnd)}</span>
            {estimatedDelivery && <small>{estimatedDelivery}</small>}
          </li>
        ))}
      </ul>
    </details>
  );
};

export interface ICarrierQuoteLineProps {
  readonly offer: DeliveryOffer | undefined;
  readonly isAsking: boolean;
  readonly hasError?: boolean;
  readonly onRetry?: () => void;
}

/** The carrier for this address, its fee and its days. The shop takes the cheapest, so customers choose none. */
export const CarrierQuoteLine = ({ offer, isAsking, hasError = false, onRetry }: ICarrierQuoteLineProps) => {
  const t = useTranslations('fulfillment');
  const tCommon = useTranslations('common');
  const { money } = useShopFormat();
  const { account } = useSession();
  const answer = isAsking ? undefined : offer;
  const carrier = answer?.carrier;
  return (
    <div className="carrier-quote" aria-live="polite">
      <div className="carrier-quote-line">
        <LineIcon name="truck" size={18} />
        <span>
          {isAsking ? (
            <strong>{t('feeQuoting')}</strong>
          ) : hasError ? (
            <strong role="alert" className="text-danger">
              {t('feeFailed')}
            </strong>
          ) : answer ? (
            <>
              <strong>{carrier ? carrier.carrierName : t('feeEstimated', { amount: money(answer.feeVnd) })}</strong>
              {answer.parcels > 1 && (
                <small className="carrier-quote-parcels">{t('parcels', { count: answer.parcels })}</small>
              )}
            </>
          ) : (
            <small>{t('carrierPending')}</small>
          )}
        </span>
        {!isAsking && hasError && onRetry && (
          <button type="button" className="store-text-link" onClick={onRetry}>
            {tCommon('retry')}
          </button>
        )}
        {answer && carrier && <b>{money(answer.feeVnd)}</b>}
      </div>
      {carrier?.estimatedDelivery && <DeliveryEta estimate={carrier.estimatedDelivery} />}
      {answer && account?.role === 'ADMIN' && answer.options.length > 1 && <StaffOffers offer={answer} />}
    </div>
  );
};
