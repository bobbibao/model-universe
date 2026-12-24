'use client';

import { MEETING_SLOTS } from '@mu/domain';
import { FormField, Input } from '@mu/ui';
import { useTranslations } from 'next-intl';
import type { IVisit } from '../checkout';
import { isSlotPossible, meetingDays } from '../meeting';
import { ChoiceCards } from './choice-cards';

export type VisitTime = Pick<IVisit, 'date' | 'slot'>;

export interface IVisitTimeFieldsProps {
  readonly time: VisitTime;
  /** How long the shop needs to prepare a model. */
  readonly leadHours: number;
  readonly onChange: (time: VisitTime) => void;
}

/** The day of a visit and the hours the shop can make. */
export const VisitTimeFields = ({ time: { date, slot }, leadHours, onChange }: IVisitTimeFieldsProps) => {
  const t = useTranslations('visit');
  const now = Date.now();
  const days = meetingDays(now);

  return (
    <>
      <FormField label={t('date')} hint={t('lead', { hours: leadHours })} isRequired>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            inputSize="lg"
            type="date"
            min={days.first}
            max={days.last}
            value={date}
            onChange={(event) => {
              onChange({ date: event.target.value, slot });
            }}
          />
        )}
      </FormField>
      <ChoiceCards
        legend={t('slot')}
        className="grid-cols-2"
        choices={MEETING_SLOTS.map((value) => ({
          value,
          label: t(`slots.${value}`),
          isDisabled: date !== '' && !isSlotPossible(date, value, leadHours, now),
        }))}
        value={slot || undefined}
        onChange={(chosen) => {
          onChange({ date, slot: chosen });
        }}
      />
    </>
  );
};
