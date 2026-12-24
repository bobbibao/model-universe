'use client';

import {
  Button,
  FormField,
  Icon,
  IconButton,
  Modal,
  QuantityStepper,
  Select,
  Spinner,
  Textarea,
  useToast,
} from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type SyntheticEvent, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { type Order, orderCode } from '@/features/orders/order';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import {
  EVIDENCE_TYPES,
  evidenceTypeOf,
  isVideo,
  MAX_EVIDENCE,
  type OrderReturns,
  RETURN_REASONS,
  type ReturnReason,
} from '../return';
import { type IEvidence, uploadEvidence } from '../upload-evidence';

const NOTE_MAX = 1000;

interface IWantedLine {
  readonly quantity: number;
  readonly reason: ReturnReason | undefined;
}
const NOT_WANTED: IWantedLine = { quantity: 0, reason: undefined };

export interface IReturnRequestIslandProps {
  readonly order: Order;
  readonly lines: OrderReturns['lines'];
  readonly onClose: () => void;
  readonly onRequested: () => void;
}

/** What goes back and why, with the video of opening the parcel. */
export const ReturnRequestIsland = ({ order, lines, onClose, onRequested }: IReturnRequestIslandProps) => {
  const t = useTranslations('returns');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [wanted, setWanted] = useState<Readonly<Record<number, IWantedLine>>>({});
  const [note, setNote] = useState('');
  const [evidence, setEvidence] = useState<readonly IEvidence[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();

  const change = (orderItemId: number, values: Partial<IWantedLine>): void => {
    setProblem(undefined);
    setWanted((current) => ({
      ...current,
      [orderItemId]: { ...(current[orderItemId] ?? NOT_WANTED), ...values },
    }));
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const mimeType = evidenceTypeOf(file);
    if (!mimeType) {
      setProblem(t('fileType'));
      input.value = '';
      return;
    }
    setProblem(undefined);
    setIsUploading(true);
    try {
      const saved = await uploadEvidence(file, mimeType);
      setEvidence((current) => [...current, saved]);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsUploading(false);
      input.value = '';
    }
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
    if (!evidence.some(({ mimeType }) => isVideo(mimeType))) {
      setProblem(t('videoNeeded'));
      return;
    }
    setProblem(undefined);
    setIsSending(true);
    try {
      const evidenceIds = evidence.map(({ id }) => id);
      const body = { orderId: order.id, lines: complete, note: note.trim() || null, evidenceIds };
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

        <FormField label={t('evidence')} hint={t('evidenceNote')} isRequired>
          {({ id, 'aria-describedby': describedBy }) => (
            <input
              id={id}
              aria-describedby={describedBy}
              type="file"
              accept={EVIDENCE_TYPES.join(',')}
              disabled={isUploading || evidence.length >= MAX_EVIDENCE}
              className="block min-h-11 w-full min-w-0 text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-ivory-line file:bg-paper file:px-4 file:text-sm file:font-semibold file:text-ink disabled:opacity-60"
              onChange={(event) => void upload(event)}
            />
          )}
        </FormField>
        {isUploading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted">
            <Spinner size="sm" />
            {t('uploading')}
          </p>
        ) : null}
        {evidence.length > 0 ? (
          <ul className="divide-y divide-ivory-line rounded-card border border-ivory-line">
            {evidence.map(({ id, name, mimeType }) => (
              <li key={id} className="flex items-center gap-3 py-1 pr-1 pl-4 text-sm">
                <span className="min-w-0 grow wrap-anywhere text-ink">{name}</span>
                <span className="shrink-0 text-muted">{t(isVideo(mimeType) ? 'video' : 'photo')}</span>
                <IconButton
                  type="button"
                  variant="ghost"
                  aria-label={t('removeFile', { name })}
                  onClick={() => {
                    setEvidence((current) => current.filter((file) => file.id !== id));
                  }}
                >
                  <Icon name="close" size={16} />
                </IconButton>
              </li>
            ))}
          </ul>
        ) : null}

        <p className="text-sm leading-6 text-muted">{t('ownerNote')}</p>
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <Button type="submit" className="w-full" isLoading={isSending} disabled={isUploading}>
          {t('send')}
        </Button>
      </form>
    </Modal>
  );
};
