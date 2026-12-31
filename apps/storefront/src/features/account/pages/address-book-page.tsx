'use client';

import '../styles/address-book.css';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmModal } from '@/components/dialogs/confirm-modal';
import { LineIcon } from '@/components/icons/line-icon';
import { useToast } from '@/components/feedback/toast';
import { useSession } from '@/features/session/components/session-provider';
import { useRequiredAccount } from '@/features/session/hooks/use-required-account';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { placeOf, type SavedAddress } from '../utils/address';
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
const useAddresses = () => {
  const [addresses, setAddresses] = useState<readonly SavedAddress[]>();
  const [hasFailed, setHasFailed] = useState(false);
  const load = useCallback(async (): Promise<void> => {
    try {
      setAddresses(await answerOf(visitorApi().GET('/api/v1/addresses')));
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { addresses, hasFailed, load };
};

const LoadFailed = ({ onRetry }: { readonly onRetry: () => void }) => {
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  return (
    <div role="alert" className="address-book-notice">
      <span>{t('addressLoadFailed')}</span>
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

const OwnAddresses = ({ isEmbedded = false }: IAddressBookPageProps) => {
  const Heading = isEmbedded ? 'h2' : 'h1';
  const itemHeading = isEmbedded ? 'h3' : 'h2';
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const { addresses, hasFailed, load } = useAddresses();
  const [edited, setEdited] = useState<Edited>('none');
  const [removing, setRemoving] = useState<SavedAddress>();
  const addButton = useRef<HTMLButtonElement>(null);
  const isEditing = edited !== 'none';
  const selected = typeof edited === 'string' ? undefined : edited;

  const closeEditor = (): void => {
    setEdited('none');
    requestAnimationFrame(() => addButton.current?.focus());
  };

  const remove = async ({ id, version }: SavedAddress): Promise<void> => {
    try {
      const params = { path: { addressId: id } };
      const body = { expectedVersion: version };
      await answerOf(visitorApi().POST('/api/v1/addresses/{addressId}/remove', { params, body }));
      if (selected?.id === id) setEdited('none');
      setRemoving(undefined);
      await load();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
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
            setEdited('new');
          }}
        >
          <LineIcon name="plus" size={17} />
          {t('addAddress')}
        </button>
      </header>
      {hasFailed && (
        <LoadFailed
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
                setEdited(saved);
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
  const account = useRequiredAccount();
  const { status, refresh } = useSession();

  if (account) return <OwnAddresses {...props} />;
  if (status === 'failed') {
    return (
      <section className={props.isEmbedded ? 'address-book is-embedded' : 'address-book mu-wrap mu-section'}>
        <LoadFailed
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
