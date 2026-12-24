import { isEnglish } from '@/i18n/config';
import type { IGuide } from './guide';
import { EN_GUIDES } from './texts/en';
import { VI_GUIDES } from './texts/vi';

/** The same guides at the same addresses in both languages. */
export const guidesIn = (locale: string): readonly IGuide[] => (isEnglish(locale) ? EN_GUIDES : VI_GUIDES);

export const findGuide = (locale: string, slug: string): IGuide | undefined =>
  guidesIn(locale).find((guide) => guide.slug === slug);
