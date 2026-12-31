import { conditionPath } from '@mu/domain';
import type { Locale } from '@/i18n/config';
import type { IFilterChoices } from './data';

/** A condition with the groups above it: "Khớp / Lỏng / Tay trái". */
export const conditionLabel = (id: number, nodes: IFilterChoices['conditionNodes'], locale: Locale): string =>
  conditionPath(id, nodes)
    .toReversed()
    .map(({ nameEn, nameVi }) => (locale === 'en' ? nameEn : nameVi) || nameVi)
    .join(' / ');

/** English pages use "Pre-owned"; Vietnamese uses "2hand". */
export const itemTypeLabel = (itemType: 'new' | 'preowned', locale: Locale = 'vi'): string =>
  itemType === 'new' ? 'New' : locale === 'en' ? 'Pre-owned' : '2hand';

export const conditionTypeLabel = (key: string, types: IFilterChoices['conditionTypes'], locale: Locale): string => {
  if (key === 'new' || key === 'preowned') return itemTypeLabel(key, locale);
  return types.find((type) => type.key === key)?.[locale === 'en' ? 'nameEn' : 'nameVi'] ?? key;
};
