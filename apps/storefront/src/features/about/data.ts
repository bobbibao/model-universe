import type { IconName } from '@mu/ui';

export interface IAboutValueItem {
  readonly key: 'collection' | 'condition' | 'community';
  readonly iconName: IconName;
  readonly route: string;
}

export const ABOUT_VALUES: readonly IAboutValueItem[] = [
  { key: 'collection', iconName: 'box', route: '/cua-hang' },
  { key: 'condition', iconName: 'shield', route: '/services/sell' },
  { key: 'community', iconName: 'spark', route: '/services/loyalty' },
] as const;
