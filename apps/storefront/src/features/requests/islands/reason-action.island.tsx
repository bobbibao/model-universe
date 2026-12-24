'use client';

import { Button, ConfirmDialog, FormField, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { Notice } from '@/features/session/components/notice';

const REASON_MAX = 1000;

export interface IReasonActionIslandProps {
  /** The words on the button and on the one that confirms. */
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly reasonLabel: string;
  readonly isDanger?: boolean;
  readonly onSend: (reason: string) => Promise<void>;
}

/** A step the customer has to give a reason for. */
export const ReasonActionIsland = ({
  label,
  title,
  description,
  reasonLabel,
  isDanger = false,
  onSend,
}: IReasonActionIslandProps) => {
  const t = useTranslations('requests');
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const { problem, send } = useSending();

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="ghost"
        className={isDanger ? 'text-danger' : undefined}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {label}
      </Button>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <ConfirmDialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={title}
        description={description}
        tone={isDanger ? 'danger' : 'brand'}
        confirmLabel={label}
        cancelLabel={t('back')}
        processingLabel={t('processing')}
        isConfirmDisabled={reason.trim() === ''}
        onConfirm={() =>
          send(async () => {
            await onSend(reason.trim());
            setReason('');
          })
        }
      >
        <FormField label={reasonLabel} isRequired>
          {({ hasError, ...attrs }) => (
            <Textarea
              {...attrs}
              hasError={hasError}
              rows={3}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          )}
        </FormField>
      </ConfirmDialog>
    </div>
  );
};
