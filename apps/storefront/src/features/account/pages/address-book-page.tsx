'use client';

import '../styles/address-book.css';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmModal } from '@/components/dialogs/confirm-modal';
import { LineIcon } from '@/components/icons/line-icon';
import { useToast } from '@/components/feedback/toast';
import { useSession } from '@/features/session/components/session-provider';
import { useRequiredAccount } from '@/features/session/hooks/use-required-account';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { placeOf, type SavedAddress } from '../utils/address';
import { readAddressDraft, removeAddressDraft, removeAddressRequestKey } from '../utils/address-draft';
import { useAccountProblem } from '../hooks/use-account-problem';
import { AddressForm } from '../components/address-form';

/** The limit of the server. */
const MAX_ADDRESSES = 20;

interface IAddressCardProps {
  readonly saved: SavedAddress;
  readonly isSelected: boolean;
  readonly heading: 'h2' | 'h3';
  readonly onEdit: () => void;
  readonly onRemove: () => void;
}

const AddressCard = ({ saved, isSelected, heading: Heading, onEdit, onRemove }: IAddressCardProps) => {
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  const { label, shipping } = saved;
  return (
    <article className={`address-book-card ${isSelected ? 'is-selected' : ''}`}>
      <div className="address-book-card-heading">
        <span className="address-book-icon" aria-hidden="true">
          <LineIcon name="truck" size={19} />
        </span>
        <Heading>{label}</Heading>
      </div>
      <p className="address-book-contact">
        <strong>{shipping.recipientName}</strong>
        <span>{shipping.phone}</span>
      </p>
      <p className="address-book-location">{placeOf(saved)}</p>
      {shipping.note && <p className="address-book-location">{shipping.note}</p>}
      <div className="address-book-actions">
        <button type="button" onClick={onEdit}>
          <LineIcon name="edit" size={15} />
          {t('editAddress')}
        </button>
        <button type="button" className="is-danger" onClick={onRemove}>
          <LineIcon name="close" size={15} />
          {tCommon('remove')}
        </button>
      </div>
    </article>
  );
};

/** The addresses of the signed-in customer; `undefined` until they are read. */
const useAddresses = (problemText: (error: unknown) => string) => {
  const [addresses, setAddresses] = useState<readonly SavedAddress[]>();
  const [problem, setProblem] = useState<string>();
  const requestId = useRef(0);
  const load = useCallback(async (): Promise<void> => {
    const ticket = ++requestId.current;
    try {
      const found = await answerOf(visitorApi().GET('/api/v1/addresses'));
      if (ticket !== requestId.current) return;
      setAddresses(found);
      setProblem(undefined);
    } catch (error) {
      if (ticket !== requestId.current) return;
      setProblem(problemText(error));
    }
  }, [problemText]);
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);
  return { addresses, problem, hasFailed: problem !== undefined, load };
};

const LoadFailed = ({ message, onRetry }: { readonly message?: string | undefined; readonly onRetry: () => void }) => {
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  return (
    <div role="alert" className="address-book-notice">
      <span>{message ?? t('addressLoadFailed')}</span>
      <button
        type="button"
        className="underline max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center"
        onClick={onRetry}
      >
        {tCommon('retry')}
      </button>
    </div>
  );
};

interface IEditorProps {
  readonly saved: SavedAddress | undefined;
  readonly heading: 'h2' | 'h3';
  readonly onSaved: () => Promise<void>;
  readonly onClose: () => void;
}

const Editor = ({ saved, heading: Heading, onSaved, onClose }: IEditorProps) => {
  const t = useTranslations('customerTools');
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  return (
    <section className="address-book-editor" aria-label={t('addressForm')}>
      <Heading tabIndex={-1} ref={headingRef}>
        {t(saved ? 'editAddress' : 'addAddress')}
      </Heading>
      <AddressForm saved={saved} onSaved={onSaved} onCancel={onClose} />
    </section>
  );
};

type Edited = 'none' | 'new' | SavedAddress;

export interface IAddressBookPageProps {
  /** It stands in the page of the account, which has a heading of its own. */
  readonly isEmbedded?: boolean;
}

const OwnAddresses = ({ accountId, isEmbedded = false }: IAddressBookPageProps & { readonly accountId: number }) => {
  const Heading = isEmbedded ? 'h2' : 'h1';
  const itemHeading = isEmbedded ? 'h3' : 'h2';
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const { addresses, problem, hasFailed, load } = useAddresses(problemText);
  const [edited, setEdited] = useState<Edited>('none');
  const [removing, setRemoving] = useState<SavedAddress>();
  const addButton = useRef<HTMLButtonElement>(null);
  const hasRestoredDraft = useRef(false);
  const isMounted = useRef(true);
  const isEditing = edited !== 'none';
  const selected = typeof edited === 'string' ? undefined : edited;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!addresses || hasRestoredDraft.current) return;
    hasRestoredDraft.current = true;
    const draft = readAddressDraft(accountId);
    if (!draft) return;
    if (draft.addressId === null) {
      if (addresses.length < MAX_ADDRESSES) setEdited('new');
      else removeAddressDraft(accountId);
      return;
    }
    const match = addresses.find(({ id }) => id === draft.addressId);
    if (match) setEdited(match);
    else removeAddressDraft(accountId);
  }, [accountId, addresses]);

  const openEditor = (next: Exclude<Edited, 'none'>): void => {
    const nextId = next === 'new' ? null : next.id;
    const existing = readAddressDraft(accountId);
    if (existing && existing.addressId !== nextId) {
      removeAddressDraft(accountId);
      removeAddressRequestKey(accountId);
    }
    setEdited(next);
  };

  const closeEditor = (): void => {
    removeAddressDraft(accountId);
    removeAddressRequestKey(accountId);
    setEdited('none');
    requestAnimationFrame(() => addButton.current?.focus());
  };

  const remove = async ({ id, version }: SavedAddress): Promise<void> => {
    try {
      const params = { path: { addressId: id } };
      const body = { expectedVersion: version };
      await answerOf(visitorApi().POST('/api/v1/addresses/{addressId}/remove', { params, body }));
      if (!isMounted.current) return;
      if (selected?.id === id) {
        removeAddressDraft(accountId);
        setEdited('none');
      }
      setRemoving(undefined);
      await load();
    } catch (error) {
      if (isMounted.current) notify({ tone: 'danger', title: problemText(error) });
    }
  };

  return (
    <section
      className={`address-book ${isEmbedded ? 'is-embedded' : 'mu-wrap mu-section'}`}
      aria-labelledby="address-book-title"
    >
      <header className="address-book-header">
        <div>
          <Heading id="address-book-title">{t('addresses')}</Heading>
          <p>{t('addressBookIntro')}</p>
        </div>
        <button
          ref={addButton}
          className="mu-button"
          type="button"
          disabled={!addresses || isEditing || addresses.length >= MAX_ADDRESSES}
          onClick={() => {
            openEditor('new');
          }}
        >
          <LineIcon name="plus" size={17} />
          {t('addAddress')}
        </button>
      </header>
      {hasFailed && (
        <LoadFailed
          message={problem}
          onRetry={() => {
            void load();
          }}
        />
      )}
      {!addresses && !hasFailed && (
        <p role="status" className="mu-note">
          {tCommon('loading')}
        </p>
      )}
      <div className={`address-book-layout ${isEditing ? 'is-editing' : ''}`}>
        <div className="address-book-list">
          {addresses && <p className="address-book-count">{t('addressCount', { count: addresses.length })}</p>}
          {addresses?.length === 0 && (
            <div className="address-book-empty">
              <LineIcon name="truck" size={30} />
              <p>{t('noAddresses')}</p>
            </div>
          )}
          {addresses?.map((saved) => (
            <AddressCard
              key={saved.id}
              saved={saved}
              isSelected={selected?.id === saved.id}
              heading={itemHeading}
              onEdit={() => {
                openEditor(saved);
              }}
              onRemove={() => {
                setRemoving(saved);
              }}
            />
          ))}
          {addresses && <p className="address-book-policy">{t('addressNote')}</p>}
        </div>
        {addresses && isEditing && (
          <Editor
            key={selected?.id ?? 'new'}
            saved={selected}
            heading={itemHeading}
            onSaved={async () => {
              await load();
              closeEditor();
            }}
            onClose={closeEditor}
          />
        )}
      </div>
      {removing && (
        <ConfirmModal
          isDanger
          title={t('removeAddressTitle')}
          confirmLabel={tCommon('remove')}
          onConfirm={() => remove(removing)}
          onClose={() => {
            setRemoving(undefined);
          }}
        >
          {removing.label}
        </ConfirmModal>
      )}
    </section>
  );
};

/** The addresses an account delivers to: the checkout offers them, here they are changed. */
export const AddressBookPage = (props: IAddressBookPageProps) => {
  const t = useTranslations('common');
  const refusalText = useRefusalText();
  const account = useRequiredAccount();
  const { status, error, refresh } = useSession();

  if (account) return <OwnAddresses key={account.id} accountId={account.id} {...props} />;
  if (status === 'failed') {
    return (
      <section className={props.isEmbedded ? 'address-book is-embedded' : 'address-book mu-wrap mu-section'}>
        <LoadFailed
          message={refusalText(error)}
          onRetry={() => {
            void refresh();
          }}
        />
      </section>
    );
  }
  return (
    <p role="status" className="mu-note">
      {t('loading')}
    </p>
  );
};
