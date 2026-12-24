'use client';

import { Button, Icon, Modal } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AddressFormIsland, type SavedAddress } from '@/features/account/islands/address-form.island';
import { Notice } from '@/features/session/components/notice';
import { ChoiceCards } from '../components/choice-cards';

const placeTextOf = ({ shipping }: SavedAddress): string =>
  [shipping.address, shipping.ward, shipping.district, shipping.city].filter(Boolean).join(', ');

type Editor = 'closed' | 'new' | SavedAddress;

export interface IDeliverySectionIslandProps {
  readonly addresses: readonly SavedAddress[];
  /** Whether the carriers know the areas; without them the shop arranges the delivery by hand. */
  readonly hasAreas: boolean;
  readonly chosen: SavedAddress | undefined;
  readonly onChoose: (addressId: number) => void;
  /** An address was added or changed. */
  readonly onSaved: (address: SavedAddress) => void;
}

/** Where a carrier brings the order: one of the addresses of the account, or a new one that joins them. */
export const DeliverySectionIsland = ({
  addresses,
  hasAreas,
  chosen,
  onChoose,
  onSaved,
}: IDeliverySectionIslandProps) => {
  const t = useTranslations('checkout');
  const tAddresses = useTranslations('addresses');
  const [editor, setEditor] = useState<Editor>('closed');
  const isFirst = addresses.length === 0;
  const isWithoutAreas = hasAreas && chosen?.delivery === null;

  const close = (): void => {
    setEditor('closed');
  };
  const handleSaved = (address: SavedAddress): void => {
    close();
    onSaved(address);
  };

  if (isFirst)
    return (
      <div>
        <p className="mb-4 text-sm leading-6 text-muted">{t('firstAddress')}</p>
        <AddressFormIsland hasAreas={hasAreas} onSaved={handleSaved} />
      </div>
    );

  return (
    <div>
      <ChoiceCards
        legend={t('chooseAddress')}
        choices={addresses.map((address) => ({
          value: String(address.id),
          label: `${address.shipping.recipientName} · ${address.shipping.phone}`,
          hint: placeTextOf(address),
        }))}
        value={chosen && String(chosen.id)}
        onChange={(id) => {
          onChoose(Number(id));
        }}
      />
      {isWithoutAreas ? (
        <Notice tone="danger" className="mt-3">
          {t('addressNeedsAreas')}
        </Notice>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-1">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setEditor('new');
          }}
        >
          <Icon name="plus" size={16} />
          {tAddresses('add')}
        </Button>
        {chosen ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setEditor(chosen);
            }}
          >
            <Icon name="edit" size={16} />
            {t('editAddress')}
          </Button>
        ) : null}
      </div>

      <Modal
        isOpen={editor !== 'closed'}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
        title={tAddresses(editor === 'new' ? 'add' : 'edit')}
        closeLabel={tAddresses('cancel')}
        size="lg"
        shouldCloseOnOverlayClick={false}
      >
        <AddressFormIsland
          hasAreas={hasAreas}
          saved={typeof editor === 'string' ? undefined : editor}
          onSaved={handleSaved}
          onCancel={close}
        />
      </Modal>
    </div>
  );
};
