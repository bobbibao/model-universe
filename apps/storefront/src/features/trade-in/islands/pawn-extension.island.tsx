'use client';

import { Button, FormField, Input, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { Notice } from '@/features/session/components/notice';
import { NOTE_MAX } from '../trade-in';

const DAY_MS = 86_400_000;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;

/** "2026-12-24" of the calendar in Vietnam. */
const dayOf = (at: number): string => new Date(at).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

export interface IPawnExtensionIslandProps {
  readonly dueAt: string;
  readonly onAsk: (proposedDueAt: string, details: string) => Promise<void>;
}

/** Asks for more time; the shop decides. */
export const PawnExtensionIsland = ({ dueAt, onAsk }: IPawnExtensionIslandProps) => {
  const t = useTranslations('tradeIn.pawn');
  const { isSending, problem, send } = useSending();
  const due = Date.parse(dueAt);
  const [day, setDay] = useState(() => dayOf(due + DEFAULT_DAYS * DAY_MS));
  const [reason, setReason] = useState('');

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    // The same time of the day as the due date of now, so one more day is one whole day.
    const added = Date.parse(day) - Date.parse(dayOf(due));
    await send(() => onAsk(new Date(due + added).toISOString(), reason.trim()));
  };

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <p className="text-sm leading-6 text-muted">{t('extensionNote')}</p>
      <FormField label={t('newDueDay')} isRequired>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            type="date"
            required
            min={dayOf(due + DAY_MS)}
            max={dayOf(due + MAX_DAYS * DAY_MS)}
            value={day}
            onChange={(event) => {
              setDay(event.target.value);
            }}
          />
        )}
      </FormField>
      <FormField label={t('extensionReason')} isRequired>
        {({ hasError, ...attrs }) => (
          <Textarea
            {...attrs}
            hasError={hasError}
            rows={2}
            maxLength={NOTE_MAX}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        )}
      </FormField>
      <Button type="submit" variant="secondary" isLoading={isSending} disabled={day === '' || reason.trim() === ''}>
        {t('askExtension')}
      </Button>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </form>
  );
};
