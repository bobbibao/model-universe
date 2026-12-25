'use client';

import { Button, FormField, Modal, QuantityStepper, Select, Textarea } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { type Order, orderCode } from '@/features/orders/order';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { isVideo } from '@/features/requests/evidence';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type OrderReturns, RETURN_REASONS, type ReturnReason } from '../return';

const NOTE_MAX = 1000;

interface IWantedLine {
  readonly quantity: number;
  readonly reason: ReturnReason | undefined;
}
const NOT_WANTED: IWantedLine = { quantity: 0, reason: undefined };

interface IReturnWish extends IWantedLine {
  readonly orderItemId: number;
}

export interface IReturnRequestIslandProps {
  readonly order: Order;
  readonly lines: OrderReturns['lines'];
  /** What the customer said already. */
  readonly initial?: { readonly lines: readonly IReturnWish[]; readonly note?: string | undefined } | undefined;
  readonly onClose: () => void;
  readonly onRequested: () => void;
}

/** What goes back and why, with the video of opening the parcel. */
export const ReturnRequestIsland = ({ order, lines, initial, onClose, onRequested }: IReturnRequestIslandProps) => {
  const t = useTranslations('returns');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [wanted, setWanted] = useState<Readonly<Record<number, IWantedLine>>>(() =>
    Object.fromEntries((initial?.lines ?? []).map(({ orderItemId, ...line }) => [orderItemId, line])),
  );
  const [note, setNote] = useState(initial?.note ?? '');
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const evidence = useEvidence('return', () => {
    setProblem(undefined);
  });

  const change = (orderItemId: number, values: Partial<IWantedLine>): void => {
    setProblem(undefined);
    setWanted((current) => ({
      ...current,
      [orderItemId]: { ...(current[orderItemId] ?? NOT_WANTED), ...values },
    }));
  };

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const chosen = Object.entries(wanted).filter(([, { quantity }]) => quantity > 0);
    const complete = chosen.flatMap(([orderItemId, { quantity, reason }]) =>
      reason ? [{ orderItemId: Number(orderItemId), quantity, reason }] : [],
    );
    if (chosen.length === 0) {
      setProblem(t('chooseLine'));
      return;
    }
    if (complete.length < chosen.length) {
      setProblem(t('chooseReasons'));
      return;
    }
    if (!evidence.files.some(({ mimeType }) => isVideo(mimeType))) {
      setProblem(t('videoNeeded'));
      return;
    }
    setProblem(undefined);
    setIsSending(true);
    try {
      const body = { orderId: order.id, lines: complete, note: note.trim() || null, evidenceIds: evidence.ids };
      await answerOf(visitorApi().POST('/api/v1/returns', { body }));
      notify({ tone: 'success', title: t('sent') });
      onRequested();
    } catch (error) {
      setProblem(problemText(error));
      setIsSending(false);
    }
  };

  return (
    <Modal
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      size="lg"
      variant="sheet"
      shouldCloseOnOverlayClick={false}
      title={t('requestTitle', { code: orderCode(order.id) })}
      description={t('requestIntro')}
      closeLabel={t('close')}
    >
      <form className="space-y-5" noValidate onSubmit={(event) => void send(event)}>
        <ul className="space-y-3">
          {order.items.map(({ id, productName }) => {
            const max = lines.find(({ orderItemId }) => orderItemId === id)?.returnable ?? 0;
            const { quantity, reason } = wanted[id] ?? NOT_WANTED;
            return (
              <li key={id} className="space-y-3 rounded-card border border-ivory-line p-4 text-sm">
                <p className="font-medium wrap-anywhere text-ink">{productName}</p>
                {max === 0 ? (
                  <p className="text-muted">{t('allRequested')}</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <QuantityStepper
                      value={quantity}
                      min={0}
                      max={max}
                      quantityLabel={t('quantityOf', { name: productName })}
                      decreaseLabel={t('decrease', { name: productName })}
                      increaseLabel={t('increase', { name: productName })}
                      onValueChange={(next) => {
                        change(id, { quantity: next });
                      }}
                    />
                    <span className="text-muted">{t('atMost', { max })}</span>
                    {quantity > 0 ? (
                      <div className="w-full">
                        <Select
                          aria-label={t('reasonOf', { name: productName })}
                          placeholder={t('chooseReason')}
                          options={RETURN_REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
                          value={reason ?? ''}
                          onValueChange={(value) => {
                            const known = RETURN_REASONS.find((each) => each === value);
                            if (known) change(id, { reason: known });
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <FormField label={t('note')}>
          {({ hasError, ...attrs }) => (
            <Textarea
              {...attrs}
              hasError={hasError}
              rows={3}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
          )}
        </FormField>

        <EvidenceField evidence={evidence} label={t('evidence')} hint={t('evidenceNote')} isRequired />

        <p className="text-sm leading-6 text-muted">{t('ownerNote')}</p>
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <Button type="submit" className="w-full" isLoading={isSending} disabled={evidence.isUploading}>
          {t('send')}
        </Button>
      </form>
    </Modal>
  );
};
