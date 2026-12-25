'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Modal } from './modal';

export interface IConfirmModalProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly confirmLabel?: string;
  readonly isDanger?: boolean;
  readonly onConfirm: () => Promise<void> | void;
  readonly onClose: () => void;
}

/** Asks once more before a step that counts. */
export const ConfirmModal = ({
  title,
  children,
  confirmLabel,
  isDanger = false,
  onConfirm,
  onClose,
}: IConfirmModalProps) => {
  const t = useTranslations('common');
  const [isSending, setIsSending] = useState(false);
  const confirm = async (): Promise<void> => {
    setIsSending(true);
    try {
      await onConfirm();
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-4 py-2 font-medium text-body hover:underline"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              void confirm();
            }}
            disabled={isSending}
            className={`rounded-md px-4 py-2 font-semibold disabled:opacity-60 ${
              isDanger ? 'bg-danger text-white hover:opacity-90' : 'bg-brand text-brand-ink hover:bg-brand-hover'
            }`}
          >
            {isSending ? t('processing') : (confirmLabel ?? t('confirm'))}
          </button>
        </>
      }
    >
      <div className="text-black dark:text-bodydark1">{children}</div>
    </Modal>
  );
};
