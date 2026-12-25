'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Modal } from '@/components/modal';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useSending } from '@/features/account/use-sending';
import { DeliverySectionIsland } from '@/features/checkout/islands/delivery-section.island';
import { useDeliverySetup } from '@/features/checkout/use-delivery-setup';
import { Notice } from '@/features/session/components/notice';
import { useSession } from '@/features/session/islands/session-provider.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { WalletItem } from '../membership';

const NOTE_MAX = 500;

export interface IGiftDeliveryIslandProps {
  readonly gift: WalletItem;
  readonly onSent: () => Promise<void>;
}

const GiftAddress = ({ gift, onSent }: IGiftDeliveryIslandProps) => {
  const t = useTranslations('loyalty');
  const common = useTranslations('common');
  const { notify } = useToast();
  const { account } = useSession();
  const { setup, error, reload, putAddress } = useDeliverySetup(account?.id ?? 0);
  const loadProblem = useShownProblem(error);
  const { isSending, problem, send } = useSending();
  const [addressId, setAddressId] = useState<number>();
  const [note, setNote] = useState(gift.shipping?.note ?? '');

  if (loadProblem !== undefined) {
    return (
      <Notice tone="danger">
        <p>{loadProblem}</p>
        <button
          type="button"
          className="mu-button mu-button-secondary mt-3"
          onClick={() => {
            void reload();
          }}
        >
          {common('retry')}
        </button>
      </Notice>
    );
  }
  if (!setup) {
    return (
      <p role="status" className="mu-note">
        {common('loading')}
      </p>
    );
  }
  const chosen = setup.addresses.find(({ id }) => id === addressId) ?? setup.addresses[0];

  const ask = (): Promise<void> =>
    send(async () => {
      if (!chosen) return;
      const { recipientName, phone, address, ward, district, city } = chosen.shipping;
      const shipping = {
        ...{ recipientName, phone, address, city },
        ...(ward ? { ward } : {}),
        ...(district ? { district } : {}),
        ...(note.trim() === '' ? {} : { note: note.trim() }),
      };
      const params = { path: { redemptionId: gift.id } };
      const body = { shipping };
      await answerOf(visitorApi().POST('/api/v1/loyalty/gifts/{redemptionId}/delivery', { params, body }));
      notify({ tone: 'success', title: t('giftDeliverySent') });
      await onSent();
    });

  return (
    <div className="space-y-5">
      <DeliverySectionIsland
        addresses={setup.addresses}
        hasAreas={setup.hasAreas}
        chosen={chosen}
        onChoose={setAddressId}
        onSaved={(address) => {
          putAddress(address);
          setAddressId(address.id);
        }}
      />
      {chosen ? (
        <>
          <TextField
            label={t('giftDeliveryNote')}
            name="note"
            autoComplete="off"
            maxLength={NOTE_MAX}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
          <button
            type="button"
            className="mu-button w-full"
            disabled={isSending}
            onClick={() => {
              void ask();
            }}
          >
            {t('sendGiftDelivery')}
          </button>
        </>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};

/** Where a gift goes; it can change until the shop sends it. */
export const GiftDeliveryIsland = ({ gift, onSent }: IGiftDeliveryIslandProps) => {
  const t = useTranslations('loyalty');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="promo-button is-ghost"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t(gift.status === 'requested' ? 'editGiftDelivery' : 'requestGift')}
      </button>
      {isOpen ? (
        <Modal
          title={`${t('requestGift')} #${String(gift.id)}`}
          onClose={() => {
            setIsOpen(false);
          }}
        >
          <GiftAddress
            gift={gift}
            onSent={async () => {
              setIsOpen(false);
              await onSent();
            }}
          />
        </Modal>
      ) : null}
    </>
  );
};
