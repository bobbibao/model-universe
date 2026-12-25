'use client';

import { Button, FormField, Skeleton, Textarea } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccount } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useSending } from '@/features/account/use-sending';
import { ChoiceCards } from '@/features/checkout/components/choice-cards';
import { DeliverySectionIsland } from '@/features/checkout/islands/delivery-section.island';
import { useDeliverySetup } from '@/features/checkout/use-delivery-setup';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Hold } from '../hold';

const METHODS = ['delivery', 'pickup'] as const;
type Method = (typeof METHODS)[number];
const NOTE_MAX = 500;

export interface IHoldDeliveryIslandProps {
  readonly hold: Hold;
  readonly onChange: (hold: Hold) => void;
}

/** Asks for the goods: brought to one of the addresses of the account, or collected as agreed with the shop. */
export const HoldDeliveryIsland = ({ hold, onChange }: IHoldDeliveryIslandProps) => {
  const t = useTranslations('holds');
  const { id: customerId } = useAccount();
  const { notify } = useToast();
  const { setup, error, reload, putAddress } = useDeliverySetup(customerId);
  const loadProblem = useShownProblem(error);
  const { isSending, problem, send } = useSending();
  const [method, setMethod] = useState<Method>('delivery');
  const [addressId, setAddressId] = useState<number>();
  const [note, setNote] = useState('');

  if (loadProblem !== undefined)
    return (
      <Notice tone="danger">
        <p>{loadProblem}</p>
        <button
          type="button"
          onClick={() => {
            void reload();
          }}
          className="min-h-11 cursor-pointer font-semibold underline"
        >
          {t('retry')}
        </button>
      </Notice>
    );
  if (!setup) return <Skeleton className="h-40 rounded-card" />;

  const chosen = setup.addresses.find(({ id }) => id === addressId) ?? setup.addresses[0];

  const ask = (): Promise<void> =>
    send(async () => {
      if (!chosen) return;
      const recipient = { ...chosen.shipping, note: [note.trim(), chosen.shipping.note].find(Boolean) ?? null };
      const params = { path: { reservationId: hold.id } };
      const body = { deliveryMethod: method, recipient };
      onChange(await answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/delivery', { params, body })));
      notify({ tone: 'success', title: t('deliveryAsked') });
    });

  return (
    <div className="space-y-5">
      <ChoiceCards
        legend={t('method')}
        className="sm:grid-cols-2"
        choices={METHODS.map((value) => ({ value, label: t(`methods.${value}`), hint: t(`methodNotes.${value}`) }))}
        value={method}
        onChange={setMethod}
      />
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
          <FormField label={t('deliveryNote')}>
            {({ hasError, ...attrs }) => (
              <Textarea
                {...attrs}
                hasError={hasError}
                rows={2}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                }}
              />
            )}
          </FormField>
          <p className="text-sm leading-6 text-muted">{t('deliveryNotice')}</p>
          <Button type="button" isLoading={isSending} onClick={() => void ask()}>
            {t('askDelivery')}
          </Button>
        </>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};
