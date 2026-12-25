'use client';

import { MEETING_SLOTS } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect } from 'react';
import type { IVisit } from '../utils/checkout';
import { isSlotPossible, openDays, openSlots, shopDay } from '../utils/meeting';

const DAY_CHIPS = 7;
const DAY_MS = 86_400_000;

export interface IVisitPickerProps {
  readonly visit: IVisit;
  readonly onChange: (visit: IVisit) => void;
  /** How long the shop needs to prepare a model. */
  readonly leadHours: number;
  /** To arrange a visit that is sooner. */
  readonly phone?: string | null | undefined;
  readonly mapUrl?: string | undefined;
}

/** The next days the shop can take a visit and the hours of the chosen one. */
export const VisitPicker = ({ visit, onChange, leadHours, phone, mapUrl }: IVisitPickerProps) => {
  const t = useTranslations('meeting');
  const tFulfillment = useTranslations('fulfillment');
  const locale = useLocale();
  const now = Date.now();
  const days = openDays(DAY_CHIPS, leadHours, now);
  const first = days[0] ?? shopDay(now);
  const { date: chosen, slot: chosenSlot } = visit;

  /** The day, with the chosen hours where the shop can make them. */
  const visitOn = (date: string): IVisit => {
    const slots = openSlots(date, leadHours, now);
    return { date, slot: slots.includes(chosenSlot) ? chosenSlot : (slots[0] ?? chosenSlot) };
  };

  useEffect(() => {
    // A visit the shop can no longer prepare gives way to the first possible one.
    const isPossible = chosen >= first && openSlots(chosen, leadHours, Date.now()).length > 0;
    const next = visitOn(isPossible ? chosen : first);
    if (next.date !== chosen || next.slot !== chosenSlot) onChange(next);
  }, [chosen, chosenSlot, first, leadHours]);

  const labelOf = (date: string): { readonly top: string; readonly bottom: string } => {
    const [, month = '', day = ''] = date.split('-');
    const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString(locale === 'en' ? 'en-GB' : 'vi-VN', {
      ...{ weekday: 'short', timeZone: 'UTC' },
    });
    const named = date === shopDay(now) ? t('today') : date === shopDay(now + DAY_MS) ? t('tomorrow') : weekday;
    return { top: named, bottom: `${day}/${month}` };
  };
  const chips = days.includes(chosen) || !chosen ? days : [...days.slice(0, DAY_CHIPS - 1), chosen];

  return (
    <fieldset className="meeting-when">
      <legend>{t('when')}</legend>
      <div className="visit-days" role="radiogroup" aria-label={tFulfillment('meetingDate')}>
        {chips.map((date) => {
          const { top, bottom } = labelOf(date);
          return (
            <button
              key={date}
              type="button"
              role="radio"
              aria-checked={chosen === date}
              className={chosen === date ? 'is-selected' : ''}
              onClick={() => {
                onChange(visitOn(date));
              }}
            >
              <small>{top}</small>
              <strong>{bottom}</strong>
            </button>
          );
        })}
      </div>
      <div className="meeting-slots" role="radiogroup" aria-label={tFulfillment('meetingSlot')}>
        {MEETING_SLOTS.map((slot) => {
          const isOpen = isSlotPossible(chosen, slot, leadHours, now);
          return (
            <label
              key={slot}
              className={`${chosenSlot === slot ? 'is-selected' : ''}${isOpen ? '' : ' is-disabled'}`}
              title={isOpen ? undefined : t('slotFull')}
            >
              <input
                type="radio"
                name="meeting-slot"
                disabled={!isOpen}
                checked={chosenSlot === slot}
                onChange={() => {
                  onChange({ date: chosen, slot });
                }}
              />
              {tFulfillment(`slots.${slot}`)}
            </label>
          );
        })}
      </div>
      <p className="visit-note">
        {t('leadNote', { hours: leadHours, first: `${labelOf(first).top} ${labelOf(first).bottom}` })}
      </p>
      {phone && (
        <div className="visit-sooner">
          <div>
            <strong>{t('soonerTitle')}</strong>
            <span>{t('soonerText')}</span>
          </div>
          <a className="visit-call" href={`tel:${phone.replaceAll(/[^\d+]/g, '')}`}>
            {t('callNow', { phone })}
          </a>
          {mapUrl && (
            <a className="visit-map" href={mapUrl} target="_blank" rel="noreferrer">
              {t('directions')}
            </a>
          )}
        </div>
      )}
    </fieldset>
  );
};
