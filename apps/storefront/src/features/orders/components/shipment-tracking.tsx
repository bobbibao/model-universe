import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DeliveryEta } from '@/components/product/delivery-eta';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useCopy } from '@/hooks/use-copy';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { arrivalOf, type IOrderView, parcelsOf, type Shipment } from '../utils/order';
import { type TimelineEntry, timelineOf } from '../utils/tracking';
import { useStepTime } from '../hooks/use-step-time';

const FINAL: ReadonlySet<Shipment['status']> = new Set(['CANCELLED', 'DELIVERED', 'RETURNED']);

interface IParcelTabsProps {
  readonly parcels: readonly Shipment[];
  readonly shown: Shipment | undefined;
  readonly onPick: (parcelIndex: number) => void;
}

const ParcelTabs = ({ parcels, shown, onPick }: IParcelTabsProps) => {
  const t = useTranslations('purchases');
  const count = parcels.length;
  return (
    <div className="shipment-parcels" role="tablist" aria-label={t('tracking.parcels', { count })}>
      {parcels.map((parcel) => (
        <button
          key={parcel.id}
          type="button"
          role="tab"
          aria-selected={parcel === shown}
          className={parcel === shown ? 'is-selected' : ''}
          onClick={() => {
            onPick(parcel.parcelIndex);
          }}
        >
          <strong>{t('tracking.parcel', { index: parcel.parcelIndex, count })}</strong>
          <small>{t(`shipment.${parcel.status}`)}</small>
        </button>
      ))}
    </div>
  );
};

interface IWaybillProps {
  readonly shipment: Shipment;
  readonly arrival: ReturnType<typeof arrivalOf>;
}

const Waybill = ({ shipment, arrival }: IWaybillProps) => {
  const t = useTranslations('purchases');
  const tCommon = useTranslations('common');
  const { money } = useShopFormat();
  const copy = useCopy();
  const { status, trackingUrl, codAmountVnd } = shipment;
  const carrier = shipment.carrierName ?? '';
  const code = shipment.trackingCode ?? '';
  const isCancelled = status === 'CANCELLED';
  return (
    <>
      <header className="shipment-tracking-head">
        <span className="shipment-carrier-badge" aria-hidden="true">
          {carrier.slice(0, 2).toUpperCase()}
        </span>
        <span className="shipment-tracking-id">
          <strong>{carrier}</strong>
          <span>
            {t('tracking.code')}: <code>{code}</code>
            <button
              type="button"
              onClick={() => {
                copy(code, t('tracking.copied', { code }), tCommon('copyFailed'));
              }}
            >
              {t('tracking.copy')}
            </button>
          </span>
        </span>
        {trackingUrl && !isCancelled && (
          <a className="mu-button-secondary" href={trackingUrl} target="_blank" rel="noreferrer">
            {t('tracking.lookUp', { carrier })} ↗
          </a>
        )}
      </header>
      {arrival && <DeliveryEta {...arrival} />}
      {!isCancelled && (
        <div className="shipment-tracking-facts">
          <span>
            <small>{t('tracking.collect')}</small>
            <strong>{codAmountVnd > 0 ? money(codAmountVnd) : t('tracking.nothingToCollect')}</strong>
          </span>
          <span>
            <small>{t('tracking.status')}</small>
            <strong>{t(`shipment.${status}`)}</strong>
          </span>
        </div>
      )}
    </>
  );
};

const useEntryTitle = (): ((entry: TimelineEntry) => string) => {
  const t = useTranslations('purchases');
  const { money } = useShopFormat();
  return (entry) => {
    if (entry.kind === 'shipment') return t(`shipment.${entry.status}`);
    if (entry.kind !== 'payment') return t(`timeline.${entry.kind}`);
    const { kind, amountVnd } = entry.payment;
    return t(`timeline.payment.${kind}`, { amount: money(amountVnd) });
  };
};

const TrackingTimeline = ({ entries }: { readonly entries: readonly TimelineEntry[] }) => {
  const titleOf = useEntryTitle();
  const { hour, day } = useStepTime();
  return (
    <ol className="shipment-timeline">
      {entries.map((entry, index) => (
        <li key={entry.key} className={`${index === 0 ? 'is-latest' : ''} is-${entry.tone}`}>
          <time dateTime={entry.at}>
            <strong>{hour(entry.at)}</strong>
            <small>{day(entry.at)}</small>
          </time>
          <span className="shipment-timeline-dot" aria-hidden="true" />
          <span>
            <strong>{titleOf(entry)}</strong>
            {entry.kind === 'shipment' && entry.reason && <small>{entry.reason}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
};

export interface IShipmentTrackingProps {
  readonly order: IOrderView;
  readonly onChanged: () => Promise<void>;
}

/** The waybill of each parcel and everything that happened to the order, the newest first. */
export const ShipmentTracking = ({ order, onChanged }: IShipmentTrackingProps) => {
  const t = useTranslations('purchases.tracking');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const parcels = parcelsOf(order.shipments);
  const [parcelIndex, setParcelIndex] = useState<number>();
  const [isBusy, setIsBusy] = useState(false);
  const shown = parcels.find((parcel) => parcel.parcelIndex === parcelIndex) ?? parcels[0] ?? order.shipments.at(-1);

  const refresh = async (): Promise<void> => {
    setIsBusy(true);
    try {
      const params = { path: { orderId: order.id } };
      await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/shipments/refresh', { params }));
      await onChanged();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="shipment-tracking" aria-label={t('title')}>
      {parcels.length > 1 && <ParcelTabs parcels={parcels} shown={shown} onPick={setParcelIndex} />}
      {shown ? (
        <Waybill shipment={shown} arrival={arrivalOf(order, order.shipments)} />
      ) : (
        <p className="shipment-tracking-empty">{t('noWaybill')}</p>
      )}
      <TrackingTimeline entries={timelineOf(order, shown)} />
      {parcels.some(({ status }) => !FINAL.has(status)) && (
        <button
          type="button"
          className="shipment-tracking-refresh"
          disabled={isBusy}
          onClick={() => {
            void refresh();
          }}
        >
          {t(isBusy ? 'refreshing' : 'refresh')}
        </button>
      )}
    </section>
  );
};
