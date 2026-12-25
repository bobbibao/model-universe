import type { LineIconName } from '@/components/line-icon';

// Exact service facts from apps/web-ecommerce rules (buyback-pricing, pawn-rules, reservation).
export const SERVICE_FACTS = {
  sellMaxPercent: 83,
  pawnPercent: 50,
  holdMinPercent: 20,
  holdMinDays: 10,
  holdMaxDays: 45,
} as const;

export type CollectorServiceKey = 'sell' | 'trade' | 'pawn' | 'partner' | 'reserve' | 'loyalty';

/** Loyalty belongs to the membership. */
export type GuideServiceKey = Exclude<CollectorServiceKey, 'loyalty'>;

interface ICollectorServiceMeta<TKey extends CollectorServiceKey = CollectorServiceKey> {
  readonly key: TKey;
  readonly iconName: LineIconName;
  readonly route: string;
}

export const ALL_SERVICES: readonly ICollectorServiceMeta[] = [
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
