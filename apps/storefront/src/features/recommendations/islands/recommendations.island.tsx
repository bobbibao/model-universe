'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Carousel } from '@/components/carousel';
import { PromoIcon } from '@/components/promo-icon';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import { type IShopProductCardData, toProductCardData } from '@/features/catalog/product-card';
import { ProductShelfIsland } from '@/features/home/islands/product-shelf.island';
import { Link } from '@/i18n/navigation';
import type { AnswerOf } from '@/lib/api-answer';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { readBehavior, recordEvent, type Surface } from '../behavior';

type Recommendations = AnswerOf<'/api/v1/recommendations'>;
type Section = Recommendations['sections'][number];
type Recommendation = Recommendations['items'][number];

const LIMIT = 10;
const AUTOPLAY_MS = 4500;
const LOOPS_FROM = 6;
const PLACEHOLDERS = [1, 2, 3, 4, 5] as const;
/** Loaded with the page; elsewhere shortly before somebody scrolls to them. */
const AT_ONCE: ReadonlySet<Surface> = new Set(['home', 'catalog', 'cart', 'product_detail']);
const NEAR_VIEW = '420px';

export interface IRecommendationsIslandProps {
  readonly surface: Surface;
  /** The product whose page is open. */
  readonly productId?: number | undefined;
  /** What is in the bag, on its page. */
  readonly bag?: { readonly productIds: readonly number[]; readonly subtotalVnd: number } | undefined;
  /** Shown when the shop recommends nothing. */
  readonly related?: readonly IShopProductCardData[];
  readonly className?: string | undefined;
}

const useRecommendations = (
  { surface, productId, bag }: Pick<IRecommendationsIslandProps, 'surface' | 'productId' | 'bag'>,
  isWanted: boolean,
): readonly Section[] | undefined => {
  const [sections, setSections] = useState<readonly Section[]>();
  const cartProductIds = bag?.productIds.join(',') ?? '';
  const cartSubtotalVnd = bag?.subtotalVnd ?? 0;

  useEffect(() => {
    if (!isWanted) return undefined;
    const controller = new AbortController();
    const query = {
      ...{ surface, limit: LIMIT, ...readBehavior() },
      ...(productId !== undefined && { productId }),
      ...(cartProductIds !== '' && { cartProductIds, cartSubtotalVnd }),
    };
    answerOf(visitorApi().GET('/api/v1/recommendations', { params: { query }, signal: controller.signal })).then(
      ({ isEnabled, ...answer }) => {
        setSections(isEnabled ? answer.sections : []);
      },
      () => {
        if (!controller.signal.aborted) setSections((before) => before ?? []);
      },
    );
    return () => {
      controller.abort();
    };
  }, [isWanted, surface, productId, cartProductIds, cartSubtotalVnd]);

  return sections;
};

interface IStrategyTabsProps {
  readonly sections: readonly Section[];
  readonly chosen: string;
  readonly onChoose: (strategy: string) => void;
}

const StrategyTabs = ({ sections, chosen, onChoose }: IStrategyTabsProps) => {
  const t = useTranslations('recommendations');
  return (
    <div className="smart-recommendations-controls">
      <div className="smart-strategy-tabs" role="tablist" aria-label={t('label')}>
        {sections.map(({ strategy }) => (
          <button
            key={strategy}
            type="button"
            role="tab"
            aria-selected={strategy === chosen}
            className={`smart-strategy-tab ${strategy === chosen ? 'is-active' : ''}`}
            onClick={() => {
              onChoose(strategy);
            }}
          >
            {t(`tabs.${strategy}`)}
          </button>
        ))}
      </div>
    </div>
  );
};

const RelatedProducts = ({ products }: { readonly products: readonly IShopProductCardData[] }) => {
  const t = useTranslations('commerceUX');
  return (
    <ProductShelfIsland
      title={t('relatedProducts')}
      note={t('relatedProductsNote')}
      moreHref="/cua-hang"
      products={products}
    />
  );
};

/** Products that fit this visitor and this place. The page is whole without them, so a failure only hides them. */
export const RecommendationsIsland = ({
  surface,
  productId,
  bag,
  related = [],
  className = '',
}: IRecommendationsIslandProps) => {
  const t = useTranslations('recommendations');
  const place = useRef<HTMLElement>(null);
  const [isNear, setIsNear] = useState(AT_ONCE.has(surface));
  const [chosen, setChosen] = useState<string>();
  const shown = useRef(new Set<string>());
  const sections = useRecommendations({ surface, productId, bag }, isNear);
  const section = sections?.find(({ strategy }) => strategy === chosen) ?? sections?.[0];

  useEffect(() => {
    if (!place.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) setIsNear(true);
      },
      { rootMargin: NEAR_VIEW },
    );
    observer.observe(place.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    for (const { product, strategy } of section?.items ?? []) {
      const key = `${strategy} ${String(product.id)}`;
      if (shown.current.has(key)) continue;
      shown.current.add(key);
      recordEvent({
        ...{ eventType: 'rec_impression', productId: product.id, strategy, surface },
        sourceProductId: productId ?? null,
      });
    }
  }, [section, surface, productId]);

  if (sections && !section) return <RelatedProducts products={related} />;
  // On the page of a product nothing announces them.
  if (!section && surface === 'product_detail') return null;

  const title = section ? t(`sections.${section.strategy}.title`) : t('title');
  const recordClick = ({ product, strategy }: Recommendation): void => {
    recordEvent({
      ...{ eventType: 'rec_click', productId: product.id, strategy, surface },
      sourceProductId: productId ?? null,
    });
  };

  return (
    <section
      ref={place}
      className={`product-rail ${surface === 'product_detail' ? 'product-recommendations' : 'mu-wrap'} smart-recommendations-rail ${className}`.trim()}
      aria-busy={!section}
      data-surface={surface}
      data-strategy={section?.strategy}
    >
      <header className="product-rail-head smart-recommendations-head">
        <div>
          <h2>{title}</h2>
          <p>{section ? t(`sections.${section.strategy}.note`) : t('note')}</p>
        </div>
        {sections && section && sections.length > 1 ? (
          <StrategyTabs sections={sections} chosen={section.strategy} onChoose={setChosen} />
        ) : null}
        <Link href="/cua-hang" className="product-rail-more">
          {t('seeAll')} <PromoIcon name="arrow" size={14} />
        </Link>
      </header>
      {section ? (
        <Carousel
          label={title}
          className="product-rail-carousel"
          autoplayMs={AUTOPLAY_MS}
          hasDots={false}
          isLoop={section.items.length >= LOOPS_FROM}
        >
          {section.items.map((item) => (
            <div
              key={`${item.strategy}-${String(item.product.id)}`}
              className="product-rail-item"
              onClickCapture={(event) => {
                const isLink = event.target instanceof Element && event.target.closest('a') !== null;
                if (isLink) recordClick(item);
              }}
            >
              <ShopProductCardIsland product={toProductCardData(item.product)} />
            </div>
          ))}
        </Carousel>
      ) : (
        <div className="product-rail-skeleton" aria-busy="true">
          {PLACEHOLDERS.map((index) => (
            <span key={index} />
          ))}
        </div>
      )}
    </section>
  );
};
