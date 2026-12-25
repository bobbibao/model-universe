import { useTranslations } from 'next-intl';

/** The highest discount, large beside the words. */
export const SaleMark = ({ percent }: { readonly percent: number }) => {
  const t = useTranslations('sales');
  return (
    <div className="sale-hero-mark" aria-label={t('maximum')}>
      <span>{t('upTo')}</span>
      <strong>
        {percent}
        <small>%</small>
      </strong>
      <span>{t('realStock')}</span>
    </div>
  );
};
