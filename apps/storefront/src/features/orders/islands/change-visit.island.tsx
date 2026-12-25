'use client';

import { Button, FormField, Input, Modal } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { VisitTimeFields, type VisitTime } from '@/features/checkout/components/visit-time-fields';
import { isSlotPossible } from '@/features/checkout/meeting';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';

const NOTE_MAX = 500;

export interface IChangeVisitIslandProps {
  readonly orderId: number;
  readonly onAsked: () => void;
}

/** Asks for another day or time; it counts once the shop confirms it. */
export const ChangeVisitIsland = ({ orderId, onAsked }: IChangeVisitIslandProps) => {
  const t = useTranslations('visit');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [isOpen, setIsOpen] = useState(false);
  const [leadHours, setLeadHours] = useState<number>();
  const [time, setTime] = useState<VisitTime>({ date: '', slot: '' });
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const isLoading = isOpen && leadHours === undefined;

  useEffect(() => {
    if (!isLoading) return;
    answerOf(visitorApi().GET('/api/v1/shipping/showroom')).then(
      ({ showroom }) => {
        setLeadHours(showroom?.leadHours ?? 0);
      },
      (error: unknown) => {
        setProblem(problemText(error));
      },
    );
  }, [isLoading, problemText]);

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!time.slot || leadHours === undefined || !isSlotPossible(time.date, time.slot, leadHours, Date.now())) {
      setProblem(t('incomplete'));
      return;
    }
    setProblem(undefined);
    setIsSending(true);
    try {
      await answerOf(
        visitorApi().POST('/api/v1/orders/{orderId}/meeting-change', {
          params: { path: { orderId } },
          body: { date: time.date, slot: time.slot, note: note.trim() || null },
        }),
      );
      notify({ tone: 'success', title: t('asked') });
      setIsOpen(false);
      onAsked();
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      variant="sheet"
      title={t('changeTitle')}
      description={t('changeNote')}
      closeLabel={t('close')}
      trigger={
        <Button type="button" variant="secondary">
          {t('change')}
        </Button>
      }
    >
      <form className="space-y-5" noValidate onSubmit={(event) => void send(event)}>
        <VisitTimeFields time={time} leadHours={leadHours ?? 0} onChange={setTime} />
        <FormField label={t('note')}>
          {({ hasError, ...attrs }) => (
            <Input
              {...attrs}
              hasError={hasError}
              inputSize="lg"
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
          )}
        </FormField>
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <Button type="submit" className="w-full" isLoading={isSending} disabled={leadHours === undefined}>
          {t('send')}
        </Button>
      </form>
    </Modal>
  );
};
