'use client';

import { Button, Image, PriceTag } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useBag } from '@/features/bag/use-bag';
import { toPrices } from '@/features/catalog/product-card';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { AssistantProduct } from '../assistant';
import { useAssistant } from './assistant-provider.island';

const ProductRow = ({ product }: { readonly product: AssistantProduct }) => {
  const t = useTranslations('assistant');
  const { locale } = useShopFormat();
  const { notify } = useToast();
  const { items, add } = useBag();
  const { setQuestion } = useAssistant();
  const { id, name, brandName, slug, imageUrl, stock } = product;
  const inBag = items.find(({ productId }) => productId === id)?.quantity ?? 0;

  return (
    <li className="rounded-card border border-ivory-line bg-surface p-3">
      <Link href={`/san-pham/${slug}`} className="flex gap-3">
        <span className="relative h-18 w-18 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
          <Image src={imageUrl} alt="" fit="contain" isFill sizes="72px" className="p-1" />
        </span>
        <span className="min-w-0 text-sm">
          <span className="block text-xs text-muted">{brandName}</span>
          <span className="line-clamp-2 font-semibold wrap-anywhere text-navy-950">{name}</span>
          <PriceTag {...toPrices(product)} locale={locale} className="mt-1" />
        </span>
      </Link>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={inBag >= stock}
          aria-label={t('addNamed', { name })}
          onClick={() => {
            add({ productId: id, quantity: 1 });
            notify({ tone: 'success', title: t('done.added', { quantity: 1, name }) });
          }}
        >
          {t(stock <= 0 ? 'soldOut' : 'add')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={t('askNamed', { name })}
          onClick={() => {
            setQuestion(t('askAbout', { name }));
          }}
        >
          {t('ask')}
        </Button>
      </div>
    </li>
  );
};

export const AssistantProductsIsland = ({ products }: { readonly products: readonly AssistantProduct[] }) =>
  products.length === 0 ? null : (
    <ul className="grid grid-cols-1 gap-2">
      {products.map((product) => (
        <ProductRow key={product.id} product={product} />
      ))}
    </ul>
  );
