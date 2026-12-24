'use client';

import { Button, Icon, Tabs, Timeline } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { parcelsOf, type Shipment } from '../order';

const FINAL: ReadonlySet<Shipment['status']> = new Set(['CANCELLED', 'DELIVERED', 'RETURNED']);
const TROUBLE: ReadonlySet<Shipment['status']> = new Set(['DELIVERY_FAILED', 'EXCEPTION', 'RETURNING', 'RETURNED']);

const Parcel = ({ shipment }: { readonly shipment: Shipment }) => {
  const t = useTranslations('orders');
  const { money, time } = useShopFormat();
  const copy = useCopy();
  const { carrierName, trackingCode, trackingUrl, codAmountVnd, history } = shipment;
  const events = [...history].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="space-y-5">
      <dl className="grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted">{t('carrier')}</dt>
          <dd className="font-semibold text-ink">{carrierName ?? t('carrierUnknown')}</dd>
        </div>
        <div>
          <dt className="text-muted">{t('trackingCode')}</dt>
          <dd className="font-semibold wrap-anywhere text-ink">{trackingCode ?? t('trackingPending')}</dd>
        </div>
        <div>
          <dt className="text-muted">{t('collect')}</dt>
          <dd className="font-semibold text-ink tabular-nums">
            {codAmountVnd > 0 ? money(codAmountVnd) : t('collectNothing')}
          </dd>
        </div>
      </dl>
      {trackingCode ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              copy(trackingCode, t('codeCopied'), t('codeNotCopied'));
            }}
          >
            <Icon name="copy" size={16} />
            {t('copyCode')}
          </Button>
          {trackingUrl ? (
            <Button asChild variant="ghost">
              <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
                {t('lookUp')}
                <Icon name="external-link" size={15} />
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}
      <Timeline
        aria-label={t('trackingTitle')}
        size="sm"
        items={events.map(({ at, status, reason }, index) => ({
          id: `${at} ${status}`,
          title: t(`shipment.${status}`),
          description: reason ?? undefined,
          timestamp: time(at),
          status: TROUBLE.has(status) ? 'warning' : index === 0 ? 'current' : 'completed',
        }))}
      />
    </div>
  );
};

export interface IShipmentTrackingIslandProps {
  readonly orderId: number;
  readonly shipments: readonly Shipment[];
  readonly onChange: (shipments: readonly Shipment[]) => void;
}

/** Each parcel of the order with its carrier, its code and everything that happened to it, the newest first. */
export const ShipmentTrackingIsland = ({ orderId, shipments, onChange }: IShipmentTrackingIslandProps) => {
  const t = useTranslations('orders');
  const problemText = useAccountProblem();
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const parcels = parcelsOf(shipments);
  const [first] = parcels;
  if (!first) return <p className="text-sm leading-6 text-muted">{t('noWaybill')}</p>;

  const refresh = async (): Promise<void> => {
    setIsAsking(true);
    setProblem(undefined);
    try {
      const params = { path: { orderId } };
      onChange(await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/shipments/refresh', { params })));
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="space-y-5">
      {parcels.length === 1 ? (
        <Parcel shipment={first} />
      ) : (
        <Tabs
          listLabel={t('parcels', { count: parcels.length })}
          defaultValue={String(first.parcelIndex)}
          items={parcels.map((shipment) => ({
            value: String(shipment.parcelIndex),
            label: t('parcel', { index: shipment.parcelIndex, count: parcels.length }),
            content: <Parcel shipment={shipment} />,
          }))}
        />
      )}
      {parcels.some(({ status }) => !FINAL.has(status)) ? (
        <Button
          type="button"
          variant="ghost"
          isLoading={isAsking}
          onClick={() => {
            void refresh();
          }}
        >
          <Icon name="refresh" size={16} />
          {t('refresh')}
        </Button>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};
