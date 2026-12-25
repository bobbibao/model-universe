import { conditionPath } from '@mu/domain';
import type { Locale } from '@/i18n/config';
import type { IFilterChoices } from './data';

/** A condition with the groups above it: "Khớp / Lỏng / Tay trái". */
export const conditionLabel = (id: number, nodes: IFilterChoices['conditionNodes'], locale: Locale): string =>
  conditionPath(id, nodes)
    .toReversed()
    .map(({ nameEn, nameVi }) => (locale === 'en' ? nameEn : nameVi) || nameVi)
    .join(' / ');

/** The first two are called the same in both languages, whatever staff name them. */
const FIXED_LABELS: Readonly<Record<string, string>> = { new: 'New', preowned: '2hand' };

export const conditionTypeLabel = (key: string, types: IFilterChoices['conditionTypes'], locale: Locale): string =>
  FIXED_LABELS[key] ?? types.find((type) => type.key === key)?.[locale === 'en' ? 'nameEn' : 'nameVi'] ?? key;

export const itemTypeLabel = (itemType: 'new' | 'preowned'): string => (itemType === 'new' ? 'New' : '2hand');
