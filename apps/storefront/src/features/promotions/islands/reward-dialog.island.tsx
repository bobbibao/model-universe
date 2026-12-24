'use client';

import { Button, Icon, Modal } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import type { IReward } from '../promotions';

export interface IRewardDialogIslandProps {
  readonly reward: IReward | undefined;
  /** The points the member can spend now. */
  readonly balance: number | undefined;
  readonly onClose: () => void;
}

/** Shows what somebody just got: points, or a code to copy. */
export const RewardDialogIsland = ({ reward, balance, onClose }: IRewardDialogIslandProps) => {
  const t = useTranslations('reward');
  const { locale } = useShopFormat();
  const copy = useCopy();
  const code = reward?.code;
  const points = reward?.points ?? 0;

  return (
    <Modal
      isOpen={reward !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      title={reward?.title ?? ''}
      closeLabel={t('close')}
      size="sm"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand">
          <Icon name={code ? 'ticket' : 'gift'} size={26} />
        </span>
        {points > 0 ? (
          <p className="text-title-md font-semibold text-brand tabular-nums">{t('points', { points })}</p>
        ) : null}
        {reward?.from === undefined ? null : <p className="text-sm text-ink">{reward.from}</p>}
        {points > 0 && balance !== undefined ? (
          <p className="text-sm text-muted">{t('balance', { points: balance.toLocaleString(locale) })}</p>
        ) : null}
        {code ? (
          <>
            <p className="rounded-control border border-dashed border-brand px-4 py-2 font-mono text-lg font-semibold wrap-anywhere text-navy-950">
              {code}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  copy(code, t('copied', { code }), t('copyFailed'));
                }}
              >
                {t('copy')}
              </Button>
              <Button asChild>
                <Link href="/cart">{t('useNow')}</Link>
              </Button>
            </div>
          </>
        ) : null}
        {reward?.from === undefined ? null : (
          <Button asChild className="mt-2">
            <Link href="/services/loyalty" onClick={onClose}>
              {t('openWallet')}
            </Link>
          </Button>
        )}
      </div>
    </Modal>
  );
};
