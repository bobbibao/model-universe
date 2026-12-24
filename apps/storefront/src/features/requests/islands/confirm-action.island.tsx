'use client';

import { Button, ConfirmDialog } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { Notice } from '@/features/session/components/notice';

export interface IConfirmActionIslandProps {
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly isDisabled?: boolean;
  readonly isDanger?: boolean;
  readonly onSend: () => Promise<void>;
}

/** A step that binds the customer, so the page asks once more. */
export const ConfirmActionIsland = ({
  label,
  title,
  description,
  isDisabled = false,
  isDanger = false,
  onSend,
}: IConfirmActionIslandProps) => {
  const t = useTranslations('requests');
  const [isOpen, setIsOpen] = useState(false);
  const { problem, send } = useSending();

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant={isDanger ? 'secondary' : 'primary'}
        disabled={isDisabled}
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
        onConfirm={() => send(onSend)}
      />
    </div>
  );
};
