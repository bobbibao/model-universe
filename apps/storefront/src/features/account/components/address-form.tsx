import type { IAddressDraft } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';
import { TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import type { IContact } from '@/features/checkout/utils/checkout';
import { type ContactErrors, contactErrors } from '@/features/checkout/utils/shipping-errors';
import { toDelivery } from '@/features/delivery/utils/areas';
import { DeliveryAddressPicker } from '@/features/delivery/components/delivery-address-picker';
import { useSession } from '@/features/session/components/session-provider';
import { useRequestKey } from '@/hooks/use-request-key';
import { answerOf, ApiProblem, visitorApi } from '@/lib/api/visitor-api';
import { draftOf, type SavedAddress } from '../utils/address';
import { ADDRESS_KEY_SCOPE, readAddressDraft, removeAddressDraft, writeAddressDraft } from '../utils/address-draft';
import { useAccountProblem } from '../hooks/use-account-problem';

const LABEL_MAX = 80;

type Delivery = NonNullable<ReturnType<typeof toDelivery>>;

const placeText = ({ street, communeName, districtName, provinceName }: Delivery): string =>
  [street, communeName, districtName, provinceName].filter(Boolean).join(', ');

/** Sends a new address, or a changed one when nobody changed it meanwhile. */
const useSaveAddress = (saved: SavedAddress | undefined, accountId: number | undefined) => {
  const keyStorage = useMemo(
    () => (accountId === undefined ? undefined : { accountId, scope: ADDRESS_KEY_SCOPE }),
    [accountId],
  );
  const withKey = useRequestKey(keyStorage);
  return (label: string, contact: IContact, note: string, delivery: Delivery): Promise<SavedAddress> => {
    const { street: address, communeName: ward, districtName: district, provinceName: city } = delivery;
    const shipping = { ...contact, note, address, ward, district, city };
    const body = { label: label || placeText(delivery).slice(0, LABEL_MAX), shipping, delivery };
    if (!saved)
      return withKey(body, (requestKey) =>
        answerOf(visitorApi().POST('/api/v1/addresses', { body: { ...body, requestKey } })),
      );
    const params = { path: { addressId: saved.id } };
    return answerOf(
      visitorApi().PUT('/api/v1/addresses/{addressId}', {
        params,
        body: { ...body, expectedVersion: saved.version },
      }),
    );
  };
};

export interface IAddressFormProps {
  readonly saved?: SavedAddress | undefined;
  readonly onSaved: (address: SavedAddress) => Promise<void> | void;
  /** Without it the form is part of the page and cannot be left. */
  readonly onCancel?: () => void;
}

/** One address of the book. The page has to load the texts `address`, `checkout` and `customerTools`. */
export const AddressForm = ({ saved, onSaved, onCancel }: IAddressFormProps) => {
  const t = useTranslations('customerTools');
  const tCheckout = useTranslations('checkout');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const { account } = useSession();
  const accountId = account?.id;
  const targetId = saved?.id ?? null;
  const problemText = useAccountProblem();
  const saveAddress = useSaveAddress(saved, accountId);
  const [restored] = useState(() => {
    const kept = accountId === undefined ? undefined : readAddressDraft(accountId);
    return kept?.addressId === targetId ? kept : undefined;
  });
  const [label, setLabel] = useState(() => restored?.label ?? saved?.label ?? '');
  const [contact, setContact] = useState<IContact>(
    () =>
      restored?.contact ?? {
        recipientName: saved?.shipping.recipientName ?? '',
        phone: saved?.shipping.phone ?? '',
      },
  );
  const [note, setNote] = useState(() => restored?.note ?? saved?.shipping.note ?? '');
  const [place, setPlace] = useState<IAddressDraft>(() => restored?.place ?? (saved ? draftOf(saved) : {}));
  const [errors, setErrors] = useState<ContactErrors>({});
  const [isPlaceMissing, setIsPlaceMissing] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const initialDraft = useRef(
    JSON.stringify({
      label: saved?.label ?? '',
      contact: { recipientName: saved?.shipping.recipientName ?? '', phone: saved?.shipping.phone ?? '' },
      note: saved?.shipping.note ?? '',
      place: saved ? draftOf(saved) : {},
    }),
  );

  useEffect(() => {
    if (accountId === undefined) return;
    const current = { label, contact, note, place };
    if (JSON.stringify(current) === initialDraft.current) {
      if (restored !== undefined) removeAddressDraft(accountId);
      return;
    }
    writeAddressDraft(accountId, { addressId: targetId, ...current });
  }, [accountId, targetId, label, contact, note, place, restored]);

  const save = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const wrong = contactErrors(contact);
    const delivery = toDelivery(place);
    setErrors(wrong);
    setIsPlaceMissing(delivery === null);
    if (Object.keys(wrong).length > 0 || delivery === null) return;
    setIsBusy(true);
    try {
      const savedAddress = await saveAddress(label.trim(), contact, note.trim(), delivery);
      if (accountId !== undefined) removeAddressDraft(accountId);
      await onSaved(savedAddress);
    } catch (error) {
      if (accountId !== undefined && error instanceof ApiProblem && error.isSignedOut) {
        writeAddressDraft(accountId, { addressId: targetId, label, contact, note, place });
      }
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsBusy(false);
    }
  };

  const contactField = (key: keyof IContact) => ({
    ...{ name: key, value: contact[key] },
    error: errors[key] && tCheckout(`validation.${errors[key]}`),
    onChange: (event: { readonly target: { readonly value: string } }): void => {
      setContact({ ...contact, [key]: event.target.value });
    },
  });

  return (
    <form
      onSubmit={(event) => {
        // Inside another form the address is saved on its own.
        event.stopPropagation();
        void save(event);
      }}
    >
      <fieldset disabled={isBusy}>
        <TextField
          label={t('addressLabel')}
          name="addressLabel"
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
          }}
          maxLength={LABEL_MAX}
          placeholder={t('addressLabelHint')}
        />
        <div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label={tCheckout('recipientName')} autoComplete="name" {...contactField('recipientName')} />
            <TextField label={tCheckout('phone')} type="tel" autoComplete="tel" {...contactField('phone')} />
            <TextField
              label={tCheckout('note')}
              placeholder={tCheckout('optional')}
              className="sm:col-span-2"
              name="note"
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
          </div>
        </div>
        <DeliveryAddressPicker value={place} onChange={setPlace} idPrefix="address-book" isCompact />
        {isPlaceMissing && (
          <p role="alert" className="text-sm text-danger">
            {t('addressIncomplete')}
          </p>
        )}
        <div className="address-book-form-actions">
          <button type="submit" className="mu-button">
            {tCommon(isBusy ? 'processing' : 'submit')}
          </button>
          {onCancel && (
            <button type="button" className="mu-button-secondary" onClick={onCancel}>
              {tCommon('cancel')}
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
};
