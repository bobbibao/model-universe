import type { Locale } from '@/i18n/config';
import type { PartFilterChoices } from './data';

interface ILabel {
  readonly name: string;
  readonly nameEn: string | null;
}

/** The English name where there is one. */
export const nameIn = ({ name, nameEn }: ILabel, locale: Locale): string => (locale === 'en' ? (nameEn ?? name) : name);

type Category = PartFilterChoices['categories'][number];

/** "Vũ khí mô hình › Kiếm" */
export const categoryPath = (category: Category, categories: readonly Category[], locale: Locale): string => {
  const parent = categories.find(({ slug }) => slug === category.parentSlug);
  const name = nameIn(category, locale);
  return parent ? `${categoryPath(parent, categories, locale)} › ${name}` : name;
};
