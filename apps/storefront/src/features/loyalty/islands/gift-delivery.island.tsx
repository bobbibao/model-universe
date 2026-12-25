'use client';

import { useTranslations } from 'next-intl';
import type { HTMLInputAutoCompleteAttribute, SyntheticEvent } from 'react';
import { useToast } from '@/components/toast';
import { useSession } from '@/features/session/islands/session-provider.island';
import { useSending } from '@/features/session/use-sending';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { WalletItem } from '../membership';

const FIELDS = {
  recipientName: 'name',
  phone: 'tel',
  address: 'street-address',
  city: 'address-level1',
  note: 'off',
} as const satisfies Record<string, HTMLInputAutoCompleteAttribute>;
const NAMES = Object.keys(FIELDS) as (keyof typeof FIELDS)[];

export interface IGiftDeliveryIslandProps {
  readonly gift: WalletItem;
  readonly onSent: () => Promise<void>;
  readonly onClose: () => void;
}

/** Where a gift goes; it can change until the shop sends it. The account gives the first name and phone. */
export const GiftDeliveryIsland = ({ gift, onSent, onClose }: IGiftDeliveryIslandProps) => {
  const t = useTranslations('loyalty');
  const common = useTranslations('common');
  const checkout = useTranslations('checkout');
  const { notify } = useToast();
  const { account } = useSession();
  const { isSending, send } = useSending();
  const known = {
    recipientName: `${account?.lastName ?? ''} ${account?.firstName ?? ''}`.trim(),
    phone: account?.phone ?? '',
    ...{ address: '', city: '', note: '' },
  };

  const ask = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const valueOf = (name: keyof typeof FIELDS): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const note = valueOf('note');
    const shipping = {
      ...{ recipientName: valueOf('recipientName'), phone: valueOf('phone') },
      ...{ address: valueOf('address'), city: valueOf('city') },
      ...(note === '' ? {} : { note }),
    };
    void send(async () => {
      const params = { path: { redemptionId: gift.id } };
      await answerOf(
        visitorApi().POST('/api/v1/loyalty/gifts/{redemptionId}/delivery', { params, body: { shipping } }),
      );
      notify({ tone: 'success', title: t('giftDeliverySent') });
      onClose();
      await onSent();
    });
  };

  return (
    <form onSubmit={ask} className="mu-panel space-y-3 p-5">
      <h3 className="font-bold">
        {t('requestGift')} #{gift.id}
      </h3>
      {NAMES.map((name) => (
        <label key={name} className="mu-field">
          {checkout(name)}
          <input
            name={name}
            required={name !== 'note'}
            autoComplete={FIELDS[name]}
            defaultValue={gift.shipping?.[name] ?? known[name]}
          />
        </label>
      ))}
      <button type="submit" className="mu-button" disabled={isSending}>
        {common('confirm')}
      </button>
      <button type="button" className="mu-button mu-button-secondary ml-2" onClick={onClose}>
        {common('cancel')}
      </button>
    </form>
  );
};
