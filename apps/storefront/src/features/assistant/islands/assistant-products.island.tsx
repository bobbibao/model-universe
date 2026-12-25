'use client';

import { useTranslations } from 'next-intl';
import { useToast } from '@/components/toast';
import { useBag } from '@/features/bag/use-bag';
import { toPrices } from '@/features/catalog/product-card';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { AssistantProduct } from '../assistant';
import { useAssistant } from './assistant-provider.island';

const ProductRow = ({ product }: { readonly product: AssistantProduct }) => {
  const t = useTranslations('assistant');
  const catalog = useTranslations('catalog');
  const { money } = useShopFormat();
  const { notify } = useToast();
  const { items, add } = useBag();
  const { answer, setQuestion } = useAssistant();
  const { id, name, brandName, slug, imageUrl, stock, rating, reviewCount } = product;
  const { salePriceVnd, priceVnd } = toPrices(product);
  const inBag = items.find(({ productId }) => productId === id)?.quantity ?? 0;
  const isBusy = answer !== undefined;

  return (
    <article className="agent-product-card">
      <Link href={`/san-pham/${slug}`} className="agent-product-link">
        <img src={imageUrl} alt={name} loading="lazy" />
        <span>
          <small>{brandName}</small>
          <strong>{name}</strong>
          <b>{money(salePriceVnd ?? priceVnd)}</b>
          <small>
            {stock > 0 ? catalog('inStock') : catalog('soldOut')}
            {reviewCount > 0 ? ` · ${rating.toFixed(1)} ★ (${String(reviewCount)})` : null}
          </small>
        </span>
      </Link>
      <div className="agent-product-buttons">
        <button
          type="button"
          disabled={isBusy || stock <= 0 || inBag >= stock}
          aria-label={t('addNamed', { name })}
          onClick={() => {
            add({ productId: id, quantity: 1 });
            notify({ tone: 'success', title: t('done.added', { quantity: 1, name }) });
          }}
        >
          {t(stock <= 0 ? 'soldOut' : 'addToBag')}
        </button>
        <button
          type="button"
          disabled={isBusy}
          aria-label={t('askNamed', { name })}
          onClick={() => {
            setQuestion(t('askAbout', { name }));
          }}
        >
          {t('ask')}
        </button>
      </div>
    </article>
  );
};

export const AssistantProductsIsland = ({ products }: { readonly products: readonly AssistantProduct[] }) =>
  products.length === 0 ? null : (
    <div className="agent-products">
      {products.map((product) => (
        <ProductRow key={product.id} product={product} />
      ))}
    </div>
  );
