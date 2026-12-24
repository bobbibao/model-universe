'use client';

import { cn, Icon, IconButton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useWishlist } from './saved-products.island';

export interface ISaveButtonIslandProps {
  readonly productId: number;
  readonly name: string;
}

export const SaveButtonIsland = ({ productId, name }: ISaveButtonIslandProps) => {
  const t = useTranslations('saved');
  const { isSaved, isBusy, toggle } = useWishlist();
  const isInList = isSaved(productId);
  const isSending = isBusy(productId);

  return (
    <IconButton
      variant="secondary"
      shape="circle"
      aria-pressed={isInList}
      aria-label={t(isInList ? 'unsave' : 'save', { name })}
      aria-busy={isSending ? true : undefined}
      disabled={isSending}
      onClick={() => void toggle(productId, name)}
      className={cn('shrink-0', isInList && 'border-sale/30')}
    >
      <Icon name="heart" size={19} className={isInList ? 'fill-sale text-sale' : 'text-ink'} />
    </IconButton>
  );
};
