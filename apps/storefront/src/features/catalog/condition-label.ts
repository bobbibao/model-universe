import { conditionPath } from '@mu/domain';
import type { Locale } from '@/i18n/config';
import type { IFilterChoices } from './data';

/** A condition with the groups above it: "Khớp / Lỏng / Tay trái". */
export const conditionLabel = (id: number, nodes: IFilterChoices['conditionNodes'], locale: Locale): string =>
  conditionPath(id, nodes)
    .toReversed()
    .map(({ nameEn, nameVi }) => (locale === 'en' ? nameEn : nameVi) || nameVi)
    .join(' / ');
