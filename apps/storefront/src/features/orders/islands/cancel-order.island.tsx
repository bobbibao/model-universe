'use client';

import { Button, ConfirmDialog, FormField, Textarea } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { ChoiceCards } from '@/features/checkout/components/choice-cards';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type Order, orderCode } from '../order';

const REASONS = [
  'changed_mind',
  'wrong_address',
  'wrong_item',
  'found_better_price',
  'delivery_too_slow',
  'duplicate_order',
  'other',
] as const;
type Reason = (typeof REASONS)[number];
const NOTE_MIN = 10;
const NOTE_MAX = 500;

export interface ICancelOrderIslandProps {
  readonly order: Order;
  readonly hasWaybill: boolean;
  /** What the customer said already. */
  readonly initialNote?: string | undefined;
  readonly onCancelled: (order: Order) => void;
}

/** Cancels an order nobody paid for at once; with money or a waybill it asks the shop. */
export const CancelOrderIsland = ({ order, hasWaybill, initialNote = '', onCancelled }: ICancelOrderIslandProps) => {
  const t = useTranslations('orders');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState<Reason>();
  const [note, setNote] = useState(initialNote);
  const [problem, setProblem] = useState<string>();
  const isRequest = order.prepaidVnd > 0 || hasWaybill;
  const isNoteShort = reason === 'other' && note.trim().length < NOTE_MIN;

  const cancel = async (): Promise<void> => {
    if (!reason) return;
    setProblem(undefined);
    try {
      const cancelled = await answerOf(
        visitorApi().PUT('/api/v1/orders/{orderId}/cancel', {
          params: { path: { orderId: order.id } },
          body: { reason, note: note.trim() },
        }),
      );
      notify({ tone: 'success', title: t(cancelled.status === 'CANCELLED' ? 'cancelled' : 'cancelAsked') });
      onCancelled(cancelled);
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="ghost"
        className="text-danger"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t(isRequest ? 'askCancel' : 'cancel')}
      </Button>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <ConfirmDialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t('cancelTitle', { code: orderCode(order.id) })}
        description={t(isRequest ? 'cancelRequestNote' : 'cancelNote')}
        tone="danger"
        confirmLabel={t(isRequest ? 'sendCancelRequest' : 'confirmCancel')}
        cancelLabel={t('keepOrder')}
        processingLabel={t('processing')}
        isConfirmDisabled={reason === undefined || isNoteShort}
        onConfirm={cancel}
      >
        <div className="max-h-[50dvh] space-y-4 overflow-y-auto p-1 text-left">
          <ChoiceCards
            legend={t('cancelReason')}
            className="gap-2"
            choices={REASONS.map((value) => ({ value, label: t(`cancelReasons.${value}`) }))}
            value={reason}
            onChange={setReason}
          />
          <FormField
            label={t('cancelNoteLabel')}
            hint={reason === 'other' ? t('cancelNoteNeeded', { min: NOTE_MIN }) : undefined}
            isRequired={reason === 'other'}
          >
            {({ hasError, ...attrs }) => (
              <Textarea
                {...attrs}
                hasError={hasError}
                rows={2}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                }}
              />
            )}
          </FormField>
        </div>
      </ConfirmDialog>
    </div>
  );
};
