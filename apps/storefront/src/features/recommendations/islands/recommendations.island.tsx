'use client';

import { type IBannerLinkRenderProps, SlidingShelf, Tabs } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import { toProductCardData } from '@/features/catalog/product-card';
import { Link } from '@/i18n/navigation';
import type { AnswerOf } from '@/lib/api-answer';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { readBehavior, recordEvent, type Surface } from '../behavior';

type Recommendations = AnswerOf<'/api/v1/recommendations'>;
type Recommendation = Recommendations['items'][number];

const LIMIT = 10;
/** Loaded before somebody scrolls to it, so that nothing moves under their eyes. */
const NEAR_VIEW = '600px';

const renderLink = ({ href, className, title, children }: IBannerLinkRenderProps) => (
  <Link href={href} className={className} title={title}>
    {children}
  </Link>
);

export interface IRecommendationsIslandProps {
  readonly surface: Surface;
  /** The product whose page is open. */
  readonly productId?: number | undefined;
  /** What is in the bag, on its page. */
  readonly bag?: { readonly productIds: readonly number[]; readonly subtotalVnd: number } | undefined;
  /** Stands here until the answer, and when the shop recommends nothing. */
  readonly fallback?: ReactNode;
  readonly className?: string | undefined;
}

/** Products that fit this visitor and this place. The page is whole without them, so a failure only hides them. */
export const RecommendationsIsland = ({
  surface,
  productId,
  bag,
  fallback = null,
  className,
}: IRecommendationsIslandProps) => {
  const t = useTranslations('recommendations');
  const { locale } = useShopFormat();
  const place = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [sections, setSections] = useState<Recommendations['sections']>();
  const [chosen, setChosen] = useState<string>();
  const shown = useRef(new Set<string>());
  const cartProductIds = bag?.productIds.join(',') ?? '';
  const cartSubtotalVnd = bag?.subtotalVnd ?? 0;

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
    if (!isNear) return undefined;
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
  }, [isNear, surface, productId, cartProductIds, cartSubtotalVnd]);

  const section = sections?.find(({ strategy }) => strategy === chosen) ?? sections?.[0];

  const eventOf = ({ product, strategy }: Recommendation) => ({
    ...{ productId: product.id, strategy, surface },
    sourceProductId: productId ?? null,
  });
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

  if (sections && !section) return fallback;
  if (!section)
    return (
      <div ref={place}>
        {fallback ?? <SlidingShelf title={t(`sections.for_you.title`)} isLoading className={className} />}
      </div>
    );
  return (
    <SlidingShelf
      // Another choice begins at its first product.
      key={section.strategy}
      title={t(`sections.${section.strategy}.title`)}
      note={t(`sections.${section.strategy}.note`)}
      aside={
        sections && sections.length > 1 ? (
          <Tabs
            variant="pill"
            listLabel={t('label')}
            value={section.strategy}
            onValueChange={setChosen}
            items={sections.map(({ strategy }) => ({ value: strategy, label: t(`tabs.${strategy}`) }))}
            className="max-w-full"
          />
        ) : undefined
      }
      moreLabel={t('seeAll')}
      moreHref="/cua-hang"
      locale={locale}
      renderLink={renderLink}
      className={className}
      itemKeys={section.items.map(({ product }) => String(product.id))}
      items={section.items.map((item) => (
        <div
          key={item.product.id}
          className="h-full"
          onClickCapture={(event) => {
            const isLink = event.target instanceof Element && event.target.closest('a') !== null;
            if (isLink) recordEvent({ eventType: 'rec_click', ...eventOf(item) });
          }}
        >
          <ShopProductCardIsland locale={locale} product={toProductCardData(item.product)} />
        </div>
      ))}
    />
  );
};
