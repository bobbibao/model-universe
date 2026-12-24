'use client';

import { Button, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCopy } from '@/lib/use-copy';

/** Beside an address that a phone would otherwise only open in its mail program. */
export const CopyButtonIsland = ({ value }: { readonly value: string }) => {
  const t = useTranslations('contactHub');
  const copy = useCopy();
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      aria-label={t('copyNamed', { value })}
      onClick={() => {
        copy(value, t('copied', { value }), t('copyFailed'));
      }}
    >
      <Icon name="copy" size={15} />
      {t('copy')}
    </Button>
  );
};
