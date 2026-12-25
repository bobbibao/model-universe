'use client';

import type { paths } from '@mu/api-client';
import { useTranslations } from 'next-intl';
import type { SyntheticEvent } from 'react';
import { useSession } from '@/features/session/islands/session-provider.island';

export type HoldDelivery =
  paths['/api/v1/reservations/{reservationId}/delivery']['post']['requestBody']['content']['application/json'];

const TEXT_MAX = 255;
const NOTE_MAX = 500;
const FIELDS = [
  { name: 'recipientName', autoComplete: 'name' },
  { name: 'phone', autoComplete: 'tel' },
  { name: 'address', autoComplete: 'street-address' },
  { name: 'city', autoComplete: undefined },
  { name: 'note', autoComplete: undefined },
] as const;

export interface IHoldDeliveryIslandProps {
  readonly isBusy: boolean;
  readonly onAsk: (delivery: HoldDelivery) => void;
}

/** Asks for the goods: brought to an address, or collected as agreed with the shop. */
export const HoldDeliveryIsland = ({ isBusy, onAsk }: IHoldDeliveryIslandProps) => {
  const t = useTranslations('reservation');
  const { account } = useSession();
  // The name and phone of the account to start from; the customer can change them.
  const known: Partial<Record<(typeof FIELDS)[number]['name'], string>> = {
    recipientName: [account?.lastName, account?.firstName].filter(Boolean).join(' '),
    phone: account?.phone ?? '',
  };
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const note = text('note');
    onAsk({
      deliveryMethod: text('deliveryMethod') === 'pickup' ? 'pickup' : 'delivery',
      recipient: {
        ...{ recipientName: text('recipientName'), phone: text('phone') },
        ...{ address: text('address'), city: text('city') },
        ...(note === '' ? {} : { note }),
      },
    });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="font-bold">{t('delivery')}</h3>
      <label className="mu-field">
        {t('method')}
        <select name="deliveryMethod">
          <option value="delivery">{t('ship')}</option>
          <option value="pickup">{t('pickup')}</option>
        </select>
      </label>
      {FIELDS.map(({ name, autoComplete }) => (
        <label className="mu-field" key={name}>
          {t(name)}
          <input
            name={name}
            required={name !== 'note'}
            maxLength={name === 'note' ? NOTE_MAX : TEXT_MAX}
            defaultValue={known[name]}
            autoComplete={autoComplete}
          />
        </label>
      ))}
      <p className="mu-note">{t('deliveryNotice')}</p>
      <button type="submit" className="mu-button" disabled={isBusy}>
        {t('requestDelivery')}
      </button>
    </form>
  );
};
