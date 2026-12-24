'use client';

import { Button, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useRestocks } from './saved-products.island';

export interface IRestockButtonIslandProps {
  readonly productId: number;
  readonly name: string;
  /** On a card there is room for a few words only. */
  readonly isOnCard?: boolean;
}

/** Asks the shop to tell when a sold-out product is back. */
export const RestockButtonIsland = ({ productId, name, isOnCard = false }: IRestockButtonIslandProps) => {
  const t = useTranslations('saved');
  const { isWaiting, isBusy, toggle } = useRestocks();
  const isActive = isWaiting(productId);

  return (
    <Button
      type="button"
      variant="secondary"
      size={isOnCard ? 'sm' : 'lg'}
      isFullWidth={isOnCard}
      isLoading={isBusy(productId)}
      aria-pressed={isActive}
      aria-label={isOnCard ? t(isActive ? 'stopAlertOf' : 'startAlertOf', { name }) : undefined}
      onClick={() => void toggle(productId)}
    >
      <Icon name="bell" size={isOnCard ? 15 : 18} className={isActive ? 'fill-current' : undefined} />
      {t(isActive ? 'stopAlert' : isOnCard ? 'startAlertShort' : 'startAlert')}
    </Button>
  );
};
