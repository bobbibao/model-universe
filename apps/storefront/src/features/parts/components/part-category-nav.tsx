import { useLocale, useTranslations } from 'next-intl';
import { isEnglish } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import type { PartFilterChoices } from '../utils/data';
import { nameIn } from '../utils/labels';
import { PARTS_PATH, partsWith } from '../utils/search';

export interface IPartCategoryNavProps {
  readonly categories: PartFilterChoices['categories'];
  /** Slugs of the categories the list shows. */
  readonly chosen: readonly string[];
}

/** The ways into the shelf: what lies directly below the chosen category, or the top ones. */
export const PartCategoryNav = ({ categories, chosen }: IPartCategoryNavProps) => {
  const t = useTranslations('parts');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const current = chosen.length === 1 ? categories.find(({ slug }) => slug === chosen[0]) : undefined;
  const isParent = categories.some(({ parentSlug }) => current !== undefined && parentSlug === current.slug);
  const level = isParent ? current?.slug : (current?.parentSlug ?? null);
  const shown = categories.filter(({ parentSlug }) => parentSlug === level);
  if (shown.length === 0) return null;
  return (
    <nav className="part-categories" aria-label={t('categories')}>
      <Link href={PARTS_PATH} aria-current={chosen.length === 0 ? 'page' : undefined}>
        {t('all')}
      </Link>
      {shown.map((category) => (
        <Link
          key={category.slug}
          href={partsWith({ category: [category.slug] })}
          aria-current={category === current ? 'page' : undefined}
        >
          {nameIn(category, locale)}
          <small>{category.partCount}</small>
        </Link>
      ))}
    </nav>
  );
};
