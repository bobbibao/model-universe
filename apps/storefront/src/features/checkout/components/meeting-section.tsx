'use client';

import { useTranslations } from 'next-intl';
import { TextField } from '@/components/text-field';
import type { ICheckoutDraft, Showroom } from '../utils/checkout';
import type { ContactErrors } from '../utils/shipping-errors';
import type { ChangeDraft } from '../hooks/use-checkout-draft';
import { ContactFields } from './contact-fields';
import { ShowroomCard, showroomMapUrl } from './showroom-card';
import { VisitPicker } from './visit-picker';

export const MESSAGE_MAX = 300;
const DEFAULT_LEAD_HOURS = 24;
const STEPS = ['hold', 'visit', 'pay'] as const;
/** Everything is paid before: nothing is left to pay at the shop. */
const PAID_STEPS = ['holdPaid', 'visit', 'collect'] as const;

export interface IMeetingSectionProps {
  readonly draft: ICheckoutDraft;
  readonly onChange: ChangeDraft;
  readonly errors: ContactErrors;
  /** `undefined` while it is asked for, `null` while the shop has not said where customers collect. */
  readonly showroom: Showroom | null | undefined;
}

/** See the model at the shop before taking it: where, how it goes, when, and who comes. */
export const MeetingSection = ({ draft, onChange, errors, showroom }: IMeetingSectionProps) => {
  const t = useTranslations('meeting');
  const tCheckout = useTranslations('checkout');
  const steps = draft.plan === 'full' ? PAID_STEPS : STEPS;

  return (
    <div className="meeting-section">
      {showroom === undefined ? (
        <p className="delivery-address-loading">{t('loading')}</p>
      ) : showroom ? (
        <ShowroomCard showroom={showroom} />
      ) : (
        <p className="prepayment-warning text-sm">{t('noShowroom')}</p>
      )}

      <ol className="meeting-steps">
        {steps.map((step, index) => (
          <li key={step}>
            <span>{index + 1}</span>
            <div>
              <strong>{t(`steps.${step}.title`)}</strong>
              <small>{t(`steps.${step}.text`)}</small>
            </div>
          </li>
        ))}
      </ol>
      <p className="meeting-perks">
        <span>{t('freeShipping')}</span>
        <span>{t('cancelPolicy')}</span>
      </p>

      <VisitPicker
        visit={draft.visit}
        onChange={(visit) => {
          onChange({ visit });
        }}
        leadHours={showroom?.leadHours ?? DEFAULT_LEAD_HOURS}
        phone={showroom?.phone}
        mapUrl={showroom ? showroomMapUrl(showroom) : undefined}
      />

      <ContactFields
        nameLabel={t('yourName')}
        contact={draft.contact}
        errors={errors}
        onChange={(contact) => {
          onChange({ contact });
        }}
      />
      <TextField
        label={tCheckout('messageToShop')}
        placeholder={t('notePlaceholder')}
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
