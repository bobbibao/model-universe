'use client';

import { useTranslations } from 'next-intl';
import { ContactIcon } from '@/components/icons/contact-icon';
import { useToast } from '@/components/feedback/toast';

/** Beside an address that a phone would otherwise only open in its mail program. */
export const CopyButton = ({ value }: { readonly value: string }) => {
  const t = useTranslations('contactHub');
  const { notify } = useToast();
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      notify({ id: `copy-${value}`, tone: 'success', title: t('copied', { value }) });
    } catch {
      notify({ id: `copy-${value}`, title: value });
    }
  };

  return (
    <button
      type="button"
      className="ch-copy"
      onClick={() => {
        void copy();
      }}
      aria-label={`${t('copy')} ${value}`}
      title={t('copy')}
    >
      <ContactIcon name="copy" size={16} />
    </button>
  );
};
