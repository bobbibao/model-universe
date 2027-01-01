import type { paths } from '@mu/api-client';
import { MEETING_SLOTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { ShowroomCard, showroomMapUrl } from '@/features/checkout/components/showroom-card';
import { VisitPicker } from '@/features/checkout/components/visit-picker';
import { useShowroom } from '@/features/checkout/hooks/use-delivery-facts';
import type { IVisit } from '@/features/checkout/utils/checkout';
import { useSession } from '@/features/session/components/session-provider';

export type HoldDelivery =
  paths['/api/v1/reservations/{reservationId}/delivery']['post']['requestBody']['content']['application/json'];

const TEXT_MAX = 255;
const NOTE_MAX = 500;
const FIELDS = [
  { name: 'recipientName', autoComplete: 'name' },
  { name: 'phone', autoComplete: 'tel' },
  { name: 'address', autoComplete: 'street-address' },
  { name: 'city', autoComplete: undefined },
  { name: 'note', autoComplete: undefined },
] as const;
type FieldName = (typeof FIELDS)[number]['name'];
/** Who comes to the shop needs no address of their own. */
const ONLY_FOR_DELIVERY: ReadonlySet<FieldName> = new Set(['address', 'city']);

interface IVisitFieldsProps {
  readonly showroom: ReturnType<typeof useShowroom>;
  readonly visit: IVisit;
  readonly onChange: (visit: IVisit) => void;
}

/** Where to collect the goods, and when. */
const VisitFields = ({ showroom, visit, onChange }: IVisitFieldsProps) => {
  const t = useTranslations('meeting');
  if (showroom === undefined) return <p className="mu-note">{t('loading')}</p>;
  if (showroom === null) return <p className="prepayment-warning text-sm">{t('noShowroom')}</p>;
  return (
    <>
      <ShowroomCard showroom={showroom} />
      <VisitPicker
        visit={visit}
        onChange={onChange}
        leadHours={showroom.leadHours}
        phone={showroom.phone}
        mapUrl={showroomMapUrl(showroom)}
      />
    </>
  );
};

export interface IHoldDeliveryFormProps {
  readonly isBusy: boolean;
  readonly onAsk: (delivery: HoldDelivery) => void;
}

/** Asks for the goods: brought to an address, or collected at the shop at a time the customer chooses. */
export const HoldDeliveryForm = ({ isBusy, onAsk }: IHoldDeliveryFormProps) => {
  const t = useTranslations('reservation');
  const { account } = useSession();
  const [isPickup, setIsPickup] = useState(false);
  const [visit, setVisit] = useState<IVisit>({ date: '', slot: MEETING_SLOTS[0] });
  const showroom = useShowroom(isPickup);
  // The name and phone of the account to start from; the customer can change them.
  const known: Partial<Record<FieldName, string>> = {
    recipientName: [account?.lastName, account?.firstName].filter(Boolean).join(' '),
    phone: account?.phone ?? '',
  };
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: FieldName): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const note = text('note');
    const contact = {
      ...{ recipientName: text('recipientName'), phone: text('phone') },
      ...(note === '' ? {} : { note }),
    };
    onAsk(
      isPickup
        ? { deliveryMethod: 'pickup', recipient: contact, meeting: visit }
        : { deliveryMethod: 'delivery', recipient: { ...contact, address: text('address'), city: text('city') } },
    );
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="font-bold">{t('delivery')}</h3>
      <label className="mu-field">
        {t('method')}
        <select
          name="deliveryMethod"
          value={isPickup ? 'pickup' : 'delivery'}
          onChange={(event) => {
            setIsPickup(event.target.value === 'pickup');
          }}
        >
          <option value="delivery">{t('ship')}</option>
          <option value="pickup">{t('pickup')}</option>
        </select>
      </label>
      {isPickup && <VisitFields showroom={showroom} visit={visit} onChange={setVisit} />}
      {FIELDS.filter(({ name }) => !isPickup || !ONLY_FOR_DELIVERY.has(name)).map(({ name, autoComplete }) => (
        <label className="mu-field" key={name}>
          {t(name)}
          <input
            name={name}
            required={name !== 'note'}
            maxLength={name === 'note' ? NOTE_MAX : TEXT_MAX}
            defaultValue={known[name]}
            autoComplete={autoComplete}
          />
        </label>
      ))}
      <p className="mu-note">{t('deliveryNotice')}</p>
      <button type="submit" className="mu-button" disabled={isBusy || (isPickup && (!showroom || visit.date === ''))}>
        {t('requestDelivery')}
      </button>
    </form>
  );
};
