import { MEETING_SLOTS, type MeetingSlot } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { DateTimeInput } from '@/components/forms/date-time-input/date-time-input';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { ShowroomCard } from '@/features/checkout/components/showroom-card';
import { shopDay } from '@/features/checkout/utils/meeting';
import { useShowroom } from '@/features/checkout/hooks/use-delivery-facts';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type Meeting, meetingOf, type Order, visitDay } from '../utils/order';

const NOTE_MAX = 500;
const LINK = 'underline max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center';

interface IChangeProps {
  readonly orderId: number;
  readonly onAsked: () => Promise<void>;
}

/** Asks for another day or time; it counts once the shop confirms it. */
const ChangeForm = ({ orderId, onAsked }: IChangeProps) => {
  const t = useTranslations('fulfillment');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<MeetingSlot>(MEETING_SLOTS[0]);
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    setIsBusy(true);
    try {
      const params = { path: { orderId } };
      const body = { date, slot, note: note.trim() || null };
      await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/meeting-change', { params, body }));
      await onAsked();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void send(event)}>
      <label className="mu-field">
        {t('meetingDate')}
        <DateTimeInput name="date" min={shopDay(Date.now())} value={date} onValue={setDate} required />
      </label>
      <label className="mu-field">
        {t('meetingSlot')}
        <select
          name="slot"
          value={slot}
          onChange={(event) => {
            setSlot(MEETING_SLOTS.find((each) => each === event.target.value) ?? slot);
          }}
        >
          {MEETING_SLOTS.map((each) => (
            <option key={each} value={each}>
              {t(`slots.${each}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="mu-field sm:col-span-2">
        {t('meetingNote')}
        <input
          name="note"
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </label>
      <button type="submit" className="mu-button sm:col-span-2" disabled={isBusy}>
        {t('order.changeSubmit')}
      </button>
    </form>
  );
};

const ChangeVisit = ({ orderId, onAsked }: IChangeProps) => {
  const t = useTranslations('fulfillment');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={LINK}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        {t('order.changeTitle')}
      </button>
      {isOpen && (
        <ChangeForm
          orderId={orderId}
          onAsked={async () => {
            await onAsked();
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
};

const HandoverCode = ({ code }: { readonly code: string }) => {
  const t = useTranslations('fulfillment.order');
  return (
    <p className="rounded-md bg-gray-2 p-3 dark:bg-store-panel">
      {t('handoverCode')}: <strong className="text-lg tracking-widest">{code}</strong>
      <br />
      <span className="mu-note">{t('handoverCodeNote')}</span>
    </p>
  );
};

interface IPlannedProps {
  readonly meeting: Meeting;
}

const Planned = ({ meeting: { requested, changeRequest, confirmedAt, confirmedAddress } }: IPlannedProps) => {
  const t = useTranslations('fulfillment');
  const { dateTime } = useShownTime();
  const wish = ({ date, slot }: Meeting['requested']) => ({ date: visitDay(date), slot: t(`slots.${slot}`) });
  return (
    <>
      <p className="mu-note">{t('order.visitPlanned', wish(requested))}</p>
      {changeRequest && <p className="mu-note">{t('order.visitChangePending', wish(changeRequest))}</p>}
      {confirmedAt && <p>{t('order.confirmed', { address: confirmedAddress ?? '', time: dateTime(confirmedAt) })}</p>}
    </>
  );
};

export interface IOrderVisitProps {
  readonly order: Order;
  readonly onChanged: () => Promise<void>;
}

/** The visit to the shop: when, where, the code to collect with, and another time. */
export const OrderVisit = ({ order, onChanged }: IOrderVisitProps) => {
  const t = useTranslations('fulfillment.order');
  const showroom = useShowroom(true);
  const meeting = meetingOf(order);
  const { id, status, handoverCode } = order;
  if (!meeting) return null;
  // A cancelled order has no visit left.
  if (status === 'CANCELLED')
    return (
      <p className="text-sm">
        {t('meetingStatusLabel')}: <strong>{t('meetingStatus.CANCELLED')}</strong>
      </p>
    );
  const isOver = meeting.status === 'COMPLETED' || meeting.status === 'NOT_HELD';
  return (
    <div className="space-y-2 text-sm">
      <p>
        {t('meetingStatusLabel')}: <strong>{t(`meetingStatus.${meeting.status}`)}</strong>
      </p>
      {showroom && <ShowroomCard showroom={showroom} />}
      <Planned meeting={meeting} />
      {handoverCode !== null && meeting.status !== 'COMPLETED' && <HandoverCode code={handoverCode} />}
      {status === 'PROCESSING' && !isOver && <ChangeVisit orderId={id} onAsked={onChanged} />}
    </div>
  );
};
