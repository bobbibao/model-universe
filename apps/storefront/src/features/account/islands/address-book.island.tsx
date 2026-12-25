'use client';

import '../address-book.css';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LineIcon } from '@/components/line-icon';
import { Modal } from '@/components/modal';
import { useToast } from '@/components/toast';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { useAccountProblem } from '../use-account-problem';
import { AddressFormIsland, type SavedAddress } from './address-form.island';

/** The limit of the server. */
const MAX_ADDRESSES = 20;

const placeOf = ({ shipping }: SavedAddress): string =>
  [shipping.address, shipping.ward, shipping.district, shipping.city].filter(Boolean).join(', ');

type Editor = 'closed' | 'new' | SavedAddress;

export interface IAddressBookIslandProps {
  readonly embedded?: boolean;
}

/** Customer address book matching today's address-book.css layout and inline editor. */
export const AddressBookIsland = ({ embedded = false }: IAddressBookIslandProps) => {
  const Heading = embedded ? 'h2' : 'h1';
  const ItemHeading = embedded ? 'h3' : 'h2';
  const t = useTranslations('addresses');
  const tTools = useTranslations('customerTools');
  const common = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [addresses, setAddresses] = useState<readonly SavedAddress[]>();
  const [hasAreas, setHasAreas] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [editor, setEditor] = useState<Editor>('closed');
  const [removing, setRemoving] = useState<SavedAddress>();
  const [isBusy, setIsBusy] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);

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

  const selected = typeof editor === 'string' ? undefined : editor;
  const isEditorOpen = editor !== 'closed';

  useEffect(() => {
    if (isEditorOpen) editorHeading.current?.focus();
  }, [isEditorOpen, selected?.id]);

  const closeEditor = (): void => {
    if (isBusy) return;
    setEditor('closed');
    requestAnimationFrame(() => addButton.current?.focus());
  };

  const handleSaved = async (): Promise<void> => {
    setEditor('closed');
    notify({ tone: 'success', title: t('saved') });
    await load();
    requestAnimationFrame(() => addButton.current?.focus());
  };

  const remove = async (): Promise<void> => {
    if (!removing || isBusy) return;
    setIsBusy(true);
    try {
      await answerOf(
        visitorApi().POST('/api/v1/addresses/{addressId}/remove', {
          params: { path: { addressId: removing.id } },
          body: { expectedVersion: removing.version },
        }),
      );
      if (selected?.id === removing.id) setEditor('closed');
      setRemoving(undefined);
      notify({ tone: 'success', title: t('removed') });
      await load();
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsBusy(false);
    }
  };

  const isLoaded = addresses !== undefined;

  return (
    <section
      className={`address-book ${embedded ? 'is-embedded' : 'mu-wrap mu-section'}`}
      aria-labelledby="address-book-title"
    >
      <header className="address-book-header">
        <div>
          <Heading id="address-book-title">{tTools('addresses')}</Heading>
          <p>{tTools('addressBookIntro')}</p>
        </div>
        <button
          ref={addButton}
          className="mu-button"
          type="button"
          disabled={!isLoaded || isBusy || isEditorOpen || addresses.length >= MAX_ADDRESSES}
          onClick={() => {
            setEditor('new');
          }}
        >
          <LineIcon name="plus" size={17} />
          {tTools('addAddress')}
        </button>
      </header>

      {problem === undefined ? null : (
        <div role="alert" className="address-book-notice">
          <span>{problem}</span>
          <button
            type="button"
            className="underline max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center"
            onClick={() => {
              void load();
            }}
            disabled={isBusy}
          >
            {common('retry')}
          </button>
        </div>
      )}

      {!isLoaded && problem === undefined ? (
        <p role="status" className="mu-note">
          {common('loading')}
        </p>
      ) : null}

      <div className={`address-book-layout ${isEditorOpen ? 'is-editing' : ''}`}>
        <div className="address-book-list">
          {isLoaded ? (
            <p className="address-book-count">{tTools('addressCount', { count: addresses.length })}</p>
          ) : null}
          {isLoaded && addresses.length === 0 ? (
            <div className="address-book-empty">
              <LineIcon name="truck" size={30} />
              <p>{tTools('noAddresses')}</p>
            </div>
          ) : null}
          {addresses?.map((row) => (
            <article className={`address-book-card ${selected?.id === row.id ? 'is-selected' : ''}`} key={row.id}>
              <div className="address-book-card-heading">
                <span className="address-book-icon" aria-hidden="true">
                  <LineIcon name="truck" size={19} />
                </span>
                <ItemHeading>{row.label}</ItemHeading>
              </div>
              <p className="address-book-contact">
                <strong>{row.shipping.recipientName}</strong>
                <span>{row.shipping.phone}</span>
              </p>
              <p className="address-book-location">{placeOf(row)}</p>
              {row.shipping.note ? <p className="address-book-location">{row.shipping.note}</p> : null}
              <div className="address-book-actions">
                <button
                  type="button"
                  aria-label={t('editOne', { label: row.label })}
                  disabled={isBusy}
                  onClick={() => {
                    setEditor(row);
                  }}
                >
                  <LineIcon name="edit" size={15} />
                  {tTools('editAddress')}
                </button>
                <button
                  type="button"
                  className="is-danger"
                  aria-label={t('removeOne', { label: row.label })}
                  disabled={isBusy}
                  onClick={() => {
                    setRemoving(row);
                  }}
                >
                  <LineIcon name="close" size={15} />
                  {common('remove')}
                </button>
              </div>
            </article>
          ))}
          {isLoaded ? <p className="address-book-policy">{tTools('addressNote')}</p> : null}
        </div>

        {isLoaded && isEditorOpen ? (
          <div className="address-book-editor">
            <ItemHeading tabIndex={-1} ref={editorHeading}>
              {selected ? tTools('editAddress') : tTools('addAddress')}
            </ItemHeading>
            <AddressFormIsland
              key={selected?.id ?? 'new'}
              hasAreas={hasAreas}
              saved={selected}
              onSaved={handleSaved}
              onCancel={closeEditor}
            />
          </div>
        ) : null}
      </div>

      {removing ? (
        <Modal
          title={tTools('removeAddressTitle')}
          onClose={() => {
            if (!isBusy) setRemoving(undefined);
          }}
          footer={
            <>
              <button
                type="button"
                className="mu-button-secondary"
                disabled={isBusy}
                onClick={() => {
                  setRemoving(undefined);
                }}
              >
                {common('cancel')}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-md bg-danger px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-60"
                disabled={isBusy}
                onClick={() => {
                  void remove();
                }}
              >
                {isBusy ? common('processing') : common('remove')}
              </button>
            </>
          }
        >
          <p className="text-sm text-body">{removing.label}</p>
        </Modal>
      ) : null}
    </section>
  );
};
