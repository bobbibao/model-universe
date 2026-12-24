import { formatVnd } from '@mu/ui';
import type { Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import type { ProductCardView } from '../data';
import { shopTerms } from '../shop-terms';

export interface IPurchaseTermsProps {
  readonly locale: Locale;
  readonly product: ProductCardView;
  readonly conditionText: string;
}

/** What people ask before they buy, as text that a search engine or an assistant can quote. */
export const PurchaseTerms = ({ locale, product, conditionText }: IPurchaseTermsProps) => {
  const t = textsFor(locale, 'product.terms');
  const { name, stock, salePriceVnd } = product;
  const price = t('price', { name, condition: conditionText, price: formatVnd(salePriceVnd, locale), stock });
  // A partner agrees delivery and returns with the buyer.
  const sentences = [price, ...(product.partnerId === null ? shopTerms(locale, salePriceVnd) : [])];
  return (
    <section aria-labelledby="purchase-terms-heading" className="space-y-1.5 text-sm leading-6 text-ink-muted">
      <h2 id="purchase-terms-heading" className="mb-2 text-base font-semibold text-navy-950">
        {t('title')}
      </h2>
      {sentences.map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
    </section>
  );
};
