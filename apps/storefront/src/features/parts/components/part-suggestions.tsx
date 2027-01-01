import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ProductImage } from '@/components/product/product-image';
import { useShopFormat } from '@/hooks/use-shop-format';
import { isEnglish } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { usePartSuggestions } from '../hooks/use-part-suggestions';
import { nameIn } from '../utils/labels';
import { partPath, partsWith } from '../utils/search';

export interface IPartSuggestionsProps {
  /** What is being typed. */
  readonly text: string;
  /** What the list shows already; nothing is suggested for it. */
  readonly shownText: string;
}

/** Under the field while somebody types: parts to open, and models and categories to look through. */
export const PartSuggestions = ({ text, shownText }: IPartSuggestionsProps) => {
  const t = useTranslations('parts');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { money } = useShopFormat();
  const place = useRef<HTMLDivElement>(null);
  const suggestions = usePartSuggestions(text === shownText ? '' : text);
  const [closedFor, setClosedFor] = useState<string>();

  // The field stands beside it in the same form.
  useEffect(() => {
    const form = place.current?.parentElement;
    if (!form) return undefined;
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setClosedFor(text);
    };
    const closeOutside = ({ target }: Event): void => {
      if (target instanceof Node && !form.contains(target)) setClosedFor(text);
    };
    form.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      form.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [text]);

  const { parts = [], models = [], categories = [] } = suggestions ?? {};
  const isShown = closedFor !== text && parts.length + models.length + categories.length > 0;
  const choose = (): void => {
    setClosedFor(text);
  };
  return (
    <div ref={place} className="part-suggestions" hidden={!isShown} role="group" aria-label={t('suggestions')}>
      {categories.map((category) => (
        <Link key={category.slug} href={partsWith({ category: [category.slug] })} onClick={choose}>
          <small>{t('category')}</small>
          {nameIn(category, locale)}
        </Link>
      ))}
      {models.map(({ code, name }) => (
        <Link key={code} href={partsWith({ model: [code] })} onClick={choose}>
          <small>{t('partsFor')}</small>
          {name}
        </Link>
      ))}
      {parts.map(({ id, slug, name, imageUrl, salePriceVnd }) => (
        <Link key={id} href={partPath(slug)} onClick={choose}>
          <span className="part-suggestion-photo">
            <ProductImage src={imageUrl} alt="" sizes="40px" />
          </span>
          {name}
          <strong>{money(salePriceVnd)}</strong>
        </Link>
      ))}
    </div>
  );
};
