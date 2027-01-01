import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { TextField } from '@/components/forms/text-field';
import { draftOf, placeOf, type SavedAddress } from '@/features/account/utils/address';
import { DeliveryAddressPicker } from '@/features/delivery/components/delivery-address-picker';
import { Link } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { ICheckoutDraft } from '../utils/checkout';
import { ContactFields } from './contact-fields';
import { MESSAGE_MAX } from './meeting-section';
import type { ContactErrors } from '../utils/shipping-errors';
import type { ChangeDraft } from '../hooks/use-checkout-draft';

/** A Vietnamese number is the same written with +84, 84 or 0. */
const plainPhone = (phone: string): string => {
  const digits = phone.replaceAll(/\D/g, '');
  return digits.startsWith('84') && digits.length >= 11 ? `0${digits.slice(2)}` : digits;
};

/** The draft already names this address of the book. */
const isDrafted = ({ delivery, shipping }: SavedAddress, { contact, address }: ICheckoutDraft): boolean =>
  delivery !== null &&
  delivery.communeCode === address.communeCode &&
  delivery.street.trim().toLowerCase() === (address.street ?? '').trim().toLowerCase() &&
  plainPhone(shipping.phone) === plainPhone(contact.phone);

interface IAddressListProps {
  readonly rows: readonly SavedAddress[];
  readonly selectedId: number | undefined;
  readonly onChoose: (row: SavedAddress) => void;
  readonly onAdd: () => void;
}

const AddressList = ({ rows, selectedId, onChoose, onAdd }: IAddressListProps) => {
  const t = useTranslations('checkout.savedAddresses');
  return (
    <div className="delivery-address-list">
      <div className="delivery-address-list-head">
        <strong>{t('choose')}</strong>
        <Link className="store-text-link" href="/account/addresses">
          {t('manage')}
        </Link>
      </div>
      <div role="radiogroup" aria-label={t('choose')}>
        {rows.map((row, index) => (
          <label key={row.id} className={`delivery-address-option${row.id === selectedId ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="saved-address"
              checked={row.id === selectedId}
              onChange={() => {
                onChoose(row);
              }}
            />
            <span>
              <strong>
                {row.shipping.recipientName || row.label}
                {row.shipping.phone && <em>{row.shipping.phone}</em>}
                {index === 0 && <i>{t('latest')}</i>}
              </strong>
              <small>{placeOf(row)}</small>
              {!row.delivery && <small className="text-warning">{t('needsAreas')}</small>}
            </span>
          </label>
        ))}
      </div>
      <button type="button" className="delivery-address-add" onClick={onAdd}>
        <LineIcon name="plus" size={16} />
        {t('add')}
      </button>
    </div>
  );
};

export interface IDeliveryAddressProps {
  readonly draft: ICheckoutDraft;
  readonly onChange: ChangeDraft;
  readonly errors: ContactErrors;
  /** The carrier and its fee, under the address. */
  readonly children: ReactNode;
}

/**
 * Where a carrier brings the order: the newest address of the book as a card, another one of it, or a new one, which
 * joins the book with the order.
 */
export const DeliveryAddress = ({ draft, onChange, errors, children }: IDeliveryAddressProps) => {
  const t = useTranslations('checkout');
  const tSaved = useTranslations('checkout.savedAddresses');
  const tCommon = useTranslations('common');
  const [rows, setRows] = useState<readonly SavedAddress[]>();
  const [hasFailed, setHasFailed] = useState(false);
  const [isEnteringNew, setIsEnteringNew] = useState(false);
  const [round, setRound] = useState(0);
  const [selected, setSelected] = useState<SavedAddress>();
  const [isChoosing, setIsChoosing] = useState(false);
  const latestDraft = useRef(draft);
  const latestOnChange = useRef(onChange);

  useEffect(() => {
    latestDraft.current = draft;
    latestOnChange.current = onChange;
  }, [draft, onChange]);

  const choose = (row: SavedAddress): void => {
    const { recipientName, phone } = row.shipping;
    setSelected(row);
    setIsChoosing(false);
    setIsEnteringNew(false);
    latestOnChange.current({
      contact: {
        recipientName: recipientName || latestDraft.current.contact.recipientName,
        phone: phone || latestDraft.current.contact.phone,
      },
      address: draftOf(row),
    });
  };
  const addNew = (): void => {
    setSelected(undefined);
    setIsChoosing(false);
    setIsEnteringNew(true);
    onChange({ address: {} });
  };
  const retry = (): void => {
    setRows(undefined);
    setHasFailed(false);
    setRound((count) => count + 1);
  };

  useEffect(() => {
    let isCurrent = true;
    answerOf(visitorApi().GET('/api/v1/addresses')).then(
      (book) => {
        if (!isCurrent) return;
        setRows(book);
        setHasFailed(false);
        const currentDraft = latestDraft.current;
        const drafted = book.find((row) => isDrafted(row, currentDraft));
        if (drafted) {
          setSelected(drafted);
          setIsEnteringNew(false);
        } else if (!currentDraft.address.communeCode && !currentDraft.address.street && book[0]) {
          choose(book[0]);
        }
      },
      () => {
        if (isCurrent) setHasFailed(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [round]);

  if (!rows && !hasFailed) return <p className="delivery-address-loading">{tSaved('loading')}</p>;
  if (hasFailed && !isEnteringNew) {
    return (
      <div className="delivery-address">
        <div role="alert" className="delivery-address-error">
          <p>{tSaved('loadFailed')}</p>
          <div className="delivery-address-error-actions">
            <button type="button" className="store-text-link" onClick={retry}>
              {tCommon('retry')}
            </button>
            <button
              type="button"
              className="delivery-address-add"
              onClick={() => {
                setIsEnteringNew(true);
              }}
            >
              <LineIcon name="plus" size={16} />
              {tSaved('add')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  const savedRows = rows ?? [];
  const openList = (): void => {
    setIsChoosing(true);
  };
  if (isChoosing)
    return <AddressList {...{ rows: savedRows, selectedId: selected?.id }} onChoose={choose} onAdd={addNew} />;

  // A card, unless something of it has to be put right.
  const isCard = selected?.delivery && !errors.recipientName && !errors.phone;
  return (
    <div className="delivery-address">
      {isCard ? (
        <div className="delivery-address-card">
          <span className="delivery-address-icon">
            <LineIcon name="pin" size={18} />
          </span>
          <span className="delivery-address-text">
            <strong>
              {draft.contact.recipientName}
              <em>{draft.contact.phone}</em>
            </strong>
            <small>{placeOf(selected)}</small>
          </span>
          <button type="button" className="delivery-address-change" onClick={openList}>
            {tSaved('change')}
          </button>
        </div>
      ) : (
        <div className="delivery-address-form">
          {hasFailed && (
            <div role="alert" className="delivery-address-error-inline">
              <span>{tSaved('loadFailed')}</span>
              <button type="button" className="store-text-link" onClick={retry}>
                {tCommon('retry')}
              </button>
            </div>
          )}
          <div className="delivery-address-list-head">
            <strong>{selected ? placeOf(selected) : tSaved('newTitle')}</strong>
            {savedRows.length > 0 && (
              <button type="button" className="store-text-link" onClick={openList}>
                {tSaved('useSaved')}
              </button>
            )}
          </div>
          {selected && !selected.delivery && <p className="mu-note text-sm text-warning">{tSaved('needsAreas')}</p>}
          <ContactFields
            nameLabel={t('recipientName')}
            contact={draft.contact}
            errors={errors}
            onChange={(contact) => {
              onChange({ contact });
            }}
          />
          <DeliveryAddressPicker
            value={draft.address}
            onChange={(address) => {
              onChange({ address });
            }}
            idPrefix="checkout-address"
            isCompact
          />
          {!selected && <p className="payment-plan-note">{tSaved(savedRows.length > 0 ? 'newHint' : 'firstHint')}</p>}
        </div>
      )}
      {children}
      <TextField
        label={t('messageToShop')}
        placeholder={t('messagePlaceholder')}
        name="note"
        value={draft.note}
        maxLength={MESSAGE_MAX}
        onChange={(event) => {
          onChange({ note: event.target.value });
        }}
      />
    </div>
  );
};
