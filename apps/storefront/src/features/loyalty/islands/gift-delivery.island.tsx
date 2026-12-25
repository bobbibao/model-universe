'use client';

import { Button, FormField, Input, Modal, Skeleton } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccount } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useSending } from '@/features/account/use-sending';
import { DeliverySectionIsland } from '@/features/checkout/islands/delivery-section.island';
import { useDeliverySetup } from '@/features/checkout/use-delivery-setup';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { WalletItem } from '../membership';

const NOTE_MAX = 500;

export interface IGiftDeliveryIslandProps {
  readonly gift: WalletItem;
  readonly onSent: () => Promise<void>;
}

const GiftAddress = ({ gift, onSent }: IGiftDeliveryIslandProps) => {
  const t = useTranslations('loyalty');
  const { notify } = useToast();
  const { id: customerId } = useAccount();
  const { setup, error, reload, putAddress } = useDeliverySetup(customerId);
  const loadProblem = useShownProblem(error);
  const { isSending, problem, send } = useSending();
  const [addressId, setAddressId] = useState<number>();
  const [note, setNote] = useState(gift.shipping?.note ?? '');

  if (loadProblem !== undefined)
    return (
      <Notice tone="danger">
        <p>{loadProblem}</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => void reload()}>
          {t('retry')}
        </Button>
      </Notice>
    );
  if (!setup) return <Skeleton className="h-40 rounded-card" />;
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
          <FormField label={t('giftDeliveryNote')}>
            {({ hasError, ...attrs }) => (
              <Input
                {...attrs}
                hasError={hasError}
                autoComplete="off"
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                }}
              />
            )}
          </FormField>
          <Button type="button" className="w-full" isLoading={isSending} onClick={() => void ask()}>
            {t('sendGiftDelivery')}
          </Button>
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
      <Button
        type="button"
        variant={gift.status === 'issued' ? 'primary' : 'secondary'}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t(gift.status === 'issued' ? 'askGiftDelivery' : 'changeGiftDelivery')}
      </Button>
      <Modal
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t('giftDeliveryTitle')}
        closeLabel={t('close')}
        shouldCloseOnOverlayClick={false}
      >
        <GiftAddress
          gift={gift}
          onSent={async () => {
            setIsOpen(false);
            await onSent();
          }}
        />
      </Modal>
    </>
  );
};
