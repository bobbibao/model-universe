'use client';

import { Button, ConfirmDialog, EmptyState, Icon, Modal } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { useAccountProblem } from '../use-account-problem';
import { AddressFormIsland, type SavedAddress } from './address-form.island';

/** The limit of the server. */
const MAX_ADDRESSES = 20;

const placeOf = ({ shipping }: SavedAddress): string =>
  [shipping.address, shipping.ward, shipping.district, shipping.city].filter(Boolean).join(', ');

interface IAddressCardProps {
  readonly saved: SavedAddress;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
}

const AddressCard = ({ saved, onEdit, onRemove }: IAddressCardProps) => {
  const t = useTranslations('addresses');
  const { label, shipping } = saved;
  return (
    <li className="flex flex-col rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
      <h3 className="text-base font-semibold wrap-anywhere text-navy-950">{label}</h3>
      <p className="mt-2 text-sm text-ink">
        {shipping.recipientName} · <span className="tabular-nums">{shipping.phone}</span>
      </p>
      <p className="mt-1 grow text-sm leading-6 wrap-anywhere text-muted">{placeOf(saved)}</p>
      {shipping.note ? <p className="mt-1 text-sm wrap-anywhere text-muted">{shipping.note}</p> : null}
      <div className="mt-3 -ml-3.5 flex gap-1">
        <Button type="button" variant="ghost" aria-label={t('editOne', { label })} onClick={onEdit}>
          <Icon name="edit" size={16} />
          {t('editShort')}
        </Button>
        <Button type="button" variant="ghost" aria-label={t('removeOne', { label })} onClick={onRemove}>
          <Icon name="close" size={16} />
          {t('remove')}
        </Button>
      </div>
    </li>
  );
};

type Editor = 'closed' | 'new' | SavedAddress;

export const AddressBookIsland = () => {
  const t = useTranslations('addresses');
  const tAccount = useTranslations('account');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [addresses, setAddresses] = useState<readonly SavedAddress[]>();
  const [hasAreas, setHasAreas] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [editor, setEditor] = useState<Editor>('closed');
  const [removing, setRemoving] = useState<SavedAddress>();

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      const [saved, config] = await Promise.all([
        answerOf(visitorApi().GET('/api/v1/addresses')),
        answerOf(visitorApi().GET('/api/v1/shipping/config')),
      ]);
      setHasAreas(config.hasAreas);
      setAddresses(saved);
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaved = async (): Promise<void> => {
    setEditor('closed');
    notify({ tone: 'success', title: t('saved') });
    await load();
  };

  const remove = async ({ id, version }: SavedAddress): Promise<void> => {
    try {
      await answerOf(
        visitorApi().POST('/api/v1/addresses/{addressId}/remove', {
          params: { path: { addressId: id } },
          body: { expectedVersion: version },
        }),
      );
      notify({ tone: 'success', title: t('removed') });
      await load();
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  const addButton = (
    <Button
      type="button"
      disabled={addresses === undefined || addresses.length >= MAX_ADDRESSES}
      onClick={() => {
        setEditor('new');
      }}
    >
      <Icon name="plus" size={17} />
      {t('add')}
    </Button>
  );

  return (
    <section aria-labelledby="address-book-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="address-book-title" className="text-title-sm font-semibold text-navy-950">
            {t('title')}
          </h2>
          <p className="mt-1.5 text-sm text-muted">{t('intro')}</p>
        </div>
        {addButton}
      </div>

      {problem === undefined ? null : (
        <Notice tone="danger" className="mt-6">
          <p>{problem}</p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="min-h-11 cursor-pointer font-semibold underline"
          >
            {tAccount('retry')}
          </button>
        </Notice>
      )}

      {addresses === undefined && problem === undefined ? (
        <p role="status" className="mt-6 text-sm text-muted">
          {t('loading')}
        </p>
      ) : null}
      {addresses?.length === 0 ? (
        <EmptyState iconName="truck" title={t('empty')} description={t('note')} className="mt-6" />
      ) : null}
      {addresses && addresses.length > 0 ? (
        <>
          <p className="mt-6 text-sm text-muted">{t('count', { count: addresses.length, max: MAX_ADDRESSES })}</p>
          <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            {addresses.map((saved) => (
              <AddressCard
                key={saved.id}
                saved={saved}
                onEdit={() => {
                  setEditor(saved);
                }}
                onRemove={() => {
                  setRemoving(saved);
                }}
              />
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">{t('note')}</p>
        </>
      ) : null}

      <Modal
        isOpen={editor !== 'closed'}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditor('closed');
        }}
        title={t(editor === 'new' ? 'add' : 'edit')}
        closeLabel={t('cancel')}
        size="lg"
        shouldCloseOnOverlayClick={false}
      >
        <AddressFormIsland
          hasAreas={hasAreas}
          saved={typeof editor === 'string' ? undefined : editor}
          onSaved={handleSaved}
          onCancel={() => {
            setEditor('closed');
          }}
        />
      </Modal>

      <ConfirmDialog
        isOpen={removing !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRemoving(undefined);
        }}
        title={t('removeTitle')}
        description={removing?.label}
        tone="danger"
        confirmLabel={t('remove')}
        cancelLabel={t('cancel')}
        processingLabel={t('processing')}
        onConfirm={() => (removing ? remove(removing) : undefined)}
      />
    </section>
  );
};
