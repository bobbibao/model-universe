import { useTranslations } from 'next-intl';
import type { ChangeEvent } from 'react';
import { RefundHistory } from '@/features/requests/components/refund-history';
import { evidencePath } from '@/features/requests/utils/evidence';
import { RefundForm } from '@/features/requests/components/refund-form';
import { type IRefundRequest, refundableVnd } from '@/features/requests/utils/refund';
import { NoteForm } from '@/features/trade-in/components/note-form';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { HoldHistory } from './hold-history';
import { acceptedTermsOf, canAskDelivery, canCancel, deadlineTextOf, type Hold } from '../utils/hold';
import { isPayable, isUnderReview, mainAmountOf, takesEvidence } from '../utils/hold';
import { visitDay } from '@/features/orders/utils/order';
import { type HoldDelivery, HoldDeliveryForm } from './hold-delivery-form';
import { HoldPayment } from './hold-payment';

const REASON_MAX = 1000;

interface IHoldProps {
  readonly hold: Hold;
}

const Facts = ({ hold }: IHoldProps) => {
  const t = useTranslations('reservation');
  const { money } = useShopFormat();
  const { short } = useShownTime();
  const main = mainAmountOf(hold);
  const deadline = deadlineTextOf(hold);
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div>
        <dt className="mu-note">{t(main.label)}</dt>
        <dd className="text-xl font-bold">{money(main.amountVnd)}</dd>
      </div>
      <div>
        <dt className="mu-note">{t('deadline')}</dt>
        <dd>{deadline === null && hold.expiresAt !== null ? short(hold.expiresAt) : t(deadline ?? 'notStarted')}</dd>
      </div>
    </dl>
  );
};

const Evidence = ({ evidence }: Pick<Hold, 'evidence'>) => {
  const t = useTranslations('reservation');
  return evidence.length === 0 ? null : (
    <div>
      <h3 className="font-bold">{t('evidence')}</h3>
      {evidence.map(({ id, originalName }) => (
        <a className="mu-note block underline" key={id} href={evidencePath(id)} target="_blank" rel="noreferrer">
          {originalName}
        </a>
      ))}
    </div>
  );
};

/** Where the goods go once the shop confirms. */
const Asked = ({ hold: { deliveryMethod, recipient, remainingVnd } }: IHoldProps) => {
  const t = useTranslations('reservation');
  const tFulfillment = useTranslations('fulfillment');
  const { money } = useShopFormat();
  if (!recipient) return null;
  const { recipientName, phone, address, ward, district, city, note, meeting } = recipient;
  return (
    <div className="space-y-1 rounded-xl border border-slate-200 p-4 text-sm">
      <h3 className="font-bold">
        {t('requested')}: {t(deliveryMethod === 'pickup' ? 'pickup' : 'ship')}
      </h3>
      <p>
        {recipientName} · {phone}
      </p>
      <p>{[address, ward, district, city].filter(Boolean).join(', ')}</p>
      {meeting ? (
        <p>
          {tFulfillment('order.visitPlanned', {
            date: visitDay(meeting.date),
            slot: tFulfillment(`slots.${meeting.slot}`),
          })}
        </p>
      ) : null}
      {note ? <p className="mu-note">{note}</p> : null}
      <p className="mu-note">{t('codBalance', { amount: money(remainingVnd) })}</p>
    </div>
  );
};

const AcceptedTerms = ({ hold }: IHoldProps) => {
  const t = useTranslations('reservation');
  const { short } = useShownTime();
  const terms = acceptedTermsOf(hold);
  return terms ? (
    <details>
      <summary className="cursor-pointer text-sm font-semibold max-[640px]:py-2.5">{t('acceptedTerms')}</summary>
      <p className="mu-note mt-2">
        {terms.text} · {short(terms.acceptedAt)}
      </p>
    </details>
  ) : null;
};

export interface IHoldDetailProps extends IHoldProps {
  readonly isBusy: boolean;
  readonly onChange: (hold: Hold) => void;
  readonly onEvidence: (file: File) => void;
  readonly onDelivery: (delivery: HoldDelivery) => void;
  readonly onWithdraw: () => void;
  readonly onCancel: (reason: string) => void;
  readonly onDispute: (reason: string) => void;
  readonly onRefund: (request: IRefundRequest, requestKey: string) => Promise<void>;
}

/** One hold: its money, its time and every step the customer can take. */
export const HoldDetail = ({ hold, isBusy, onChange, onEvidence, ...on }: IHoldDetailProps) => {
  const t = useTranslations('reservation');
  const { money } = useShopFormat();
  const { id, events, orderId, status } = hold;
  const chooseEvidence = ({ target }: ChangeEvent<HTMLInputElement>): void => {
    const file = target.files?.[0];
    target.value = '';
    if (file) onEvidence(file);
  };
  return (
    <div id="hold-detail" className="mu-panel scroll-mt-24 space-y-5 p-6 max-[640px]:p-4">
      <div>
        <p className="mu-eyebrow">
          #{id} · {t(`status.${status}`)}
        </p>
        <h2 className="text-2xl font-bold">{hold.productName}</h2>
      </div>
      <Facts hold={hold} />
      {orderId === null ? null : (
        <Link className="mu-button" href={`/order-history?order=${String(orderId)}`}>
          {t('order')} #{orderId}
        </Link>
      )}
      <Evidence evidence={hold.evidence} />
      {isPayable(hold) && <HoldPayment key={`${String(id)}-${String(hold.paidVnd)}`} {...{ hold, onChange }} />}
      {status === 'cancel_requested' && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
          {t('cancelPending', { amount: money(hold.paidVnd) })}
        </p>
      )}
      {takesEvidence(hold) && (
        <label className="mu-field">
          {t('uploadEvidence')}
          <input disabled={isBusy} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseEvidence} />
          <span className="mu-note">{t('evidenceNotice')}</span>
        </label>
      )}
      {status === 'delivery_requested' && <Asked hold={hold} />}
      {canAskDelivery(hold) && (
        <HoldDeliveryForm key={`delivery-${String(id)}`} {...{ isBusy }} onAsk={on.onDelivery} />
      )}
      {status === 'delivery_requested' && (
        <button type="button" className="mu-button" disabled={isBusy} onClick={on.onWithdraw}>
          {t('cancelDelivery')}
        </button>
      )}
      {canCancel(hold) && (
        <NoteForm
          key={`cancel-${String(id)}`}
          isOneLine
          intro={t('cancelNotice')}
          label={t('cancelReason')}
          submitLabel={t('cancel')}
          buttonClassName="mu-button"
          maxLength={REASON_MAX}
          isBusy={isBusy}
          onSend={on.onCancel}
        />
      )}
      {isUnderReview(hold) && (
        <p
          role="status"
          className="rounded-lg bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100 p-3 text-sm"
        >
          {t('reviewPending')}
        </p>
      )}
      <RefundHistory refunds={hold.refunds} />
      <RefundForm
        key={`refund-${String(id)}`}
        maxVnd={refundableVnd(hold.unresolvedDepositVnd, hold.refunds)}
        onSend={on.onRefund}
      />
      <AcceptedTerms hold={hold} />
      <NoteForm
        key={`dispute-${String(id)}-${String(events.length)}`}
        className="space-y-3 border-t border-slate-200 pt-3"
        rows={2}
        label={t('supportLabel')}
        submitLabel={t('supportSubmit')}
        buttonClassName="mu-button"
        maxLength={REASON_MAX}
        isBusy={isBusy}
        onSend={on.onDispute}
      />
      <HoldHistory payments={hold.payments} events={events} />
    </div>
  );
};
