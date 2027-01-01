import { HIGHEST_BUYBACK_PERCENT, HOLD_DAYS, MINIMUM_HOLD_PERCENT, PAWN_LOAN_PERCENT } from '@mu/domain';
import type { LineIconName } from '@/components/icons/line-icon';

/** What the pages say of the rules the server counts with. */
export const SERVICE_FACTS = {
  sellMaxPercent: HIGHEST_BUYBACK_PERCENT,
  pawnPercent: PAWN_LOAN_PERCENT,
  holdMinPercent: MINIMUM_HOLD_PERCENT,
  holdMinDays: Math.min(...HOLD_DAYS),
  holdMaxDays: Math.max(...HOLD_DAYS),
} as const;

export type CollectorServiceKey = 'sell' | 'trade' | 'pawn' | 'partner' | 'reserve' | 'loyalty';

/** Loyalty belongs to the membership. */
export type GuideServiceKey = Exclude<CollectorServiceKey, 'loyalty'>;

interface ICollectorServiceMeta<TKey extends CollectorServiceKey = CollectorServiceKey> {
  readonly key: TKey;
  readonly iconName: LineIconName;
  readonly route: string;
}

const ALL_SERVICES: readonly ICollectorServiceMeta[] = [
  { key: 'sell', iconName: 'bag', route: '/services/sell' },
  { key: 'trade', iconName: 'exchange', route: '/services/trade' },
  { key: 'pawn', iconName: 'shield', route: '/services/pawn' },
  { key: 'partner', iconName: 'users', route: '/services/partner' },
  { key: 'reserve', iconName: 'calendar', route: '/services/reserve' },
  { key: 'loyalty', iconName: 'spark', route: '/services/loyalty' },
] as const;

export const COLLECTOR_SERVICES = ALL_SERVICES.filter(
  (service): service is ICollectorServiceMeta<GuideServiceKey> => service.key !== 'loyalty',
);
