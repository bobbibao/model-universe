'use client';

import { Button, FormField, Icon, Input } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { PHONE_PATTERN } from '@/features/session/fields';
import type { IVisit, Showroom } from '../checkout';
import { isSlotPossible } from '../meeting';
import { VisitTimeFields } from './visit-time-fields';

const NAME_MAX = 255;

export const isVisitComplete = ({ name, phone, date, slot }: IVisit, leadHours: number, now: number): boolean =>
  name.trim() !== '' && PHONE_PATTERN.test(phone.trim()) && slot !== '' && isSlotPossible(date, slot, leadHours, now);

export interface IVisitFieldsProps {
  readonly showroom: Showroom;
  readonly visit: IVisit;
  readonly onChange: (visit: IVisit) => void;
}

/** Who comes to the shop and when. */
export const VisitFields = ({ showroom, visit, onChange }: IVisitFieldsProps) => {
  const t = useTranslations('checkout');
  const isPhoneWrong = visit.phone.trim() !== '' && !PHONE_PATTERN.test(visit.phone.trim());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-ivory-line bg-paper p-4 text-sm">
        <div className="min-w-0">
          <p className="font-semibold text-navy-950">{showroom.name}</p>
          <p className="mt-1 leading-6 text-ink">
            {showroom.address}, {showroom.city}
          </p>
          {showroom.openingHours ? <p className="mt-1 text-muted">{showroom.openingHours}</p> : null}
          {showroom.directions ? <p className="mt-1 text-muted">{showroom.directions}</p> : null}
        </div>
        {showroom.phone ? (
          <Button asChild variant="secondary">
            <a href={`tel:${showroom.phone}`}>
              <Icon name="phone" size={16} />
              {t('callShop')}
            </a>
          </Button>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label={t('visitName')} isRequired>
          {({ hasError, ...attrs }) => (
            <Input
              {...attrs}
              hasError={hasError}
              inputSize="lg"
              autoComplete="name"
              maxLength={NAME_MAX}
              value={visit.name}
              onChange={(event) => {
                onChange({ ...visit, name: event.target.value });
              }}
            />
          )}
        </FormField>
        <FormField label={t('visitPhone')} error={isPhoneWrong ? t('phoneInvalid') : undefined} isRequired>
          {({ hasError, ...attrs }) => (
            <Input
              {...attrs}
              hasError={hasError}
              inputSize="lg"
              type="tel"
              autoComplete="tel"
              value={visit.phone}
              onChange={(event) => {
                onChange({ ...visit, phone: event.target.value });
              }}
            />
          )}
        </FormField>
      </div>
      <VisitTimeFields
        time={visit}
        leadHours={showroom.leadHours}
        onChange={(time) => {
          onChange({ ...visit, ...time });
        }}
      />
    </div>
  );
};
