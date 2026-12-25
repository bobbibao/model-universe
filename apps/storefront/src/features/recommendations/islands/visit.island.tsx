'use client';

import { useEffect, useRef } from 'react';
import type { IShopProductCardData } from '@/features/catalog/product-card';
import { trackView } from '@/features/consent/tracking';
import { recordEvent, recordSearch, recordView } from '../behavior';

/** Shorter visits say nothing about a product. */
const MIN_DWELL_MS = 4000;

export interface IProductVisitIslandProps {
  readonly productId: number;
  readonly name: string;
  readonly priceVnd: number;
  /** What the home page shows of it later. */
  readonly card: IShopProductCardData;
}

/** The page of a product was opened, and how long somebody stayed. */
export const ProductVisitIsland = ({ productId, name, priceVnd, card }: IProductVisitIslandProps) => {
  const opened = useRef(card);

  useEffect(() => {
    trackView({ id: productId, name, priceVnd });
  }, [productId, name, priceVnd]);

  useEffect(() => {
    recordView(productId, opened.current);
    const openedAt = Date.now();
    let isTold = false;
    const tell = (): void => {
      const dwellMs = Date.now() - openedAt;
      if (isTold || dwellMs < MIN_DWELL_MS) return;
      isTold = true;
      recordEvent({ eventType: 'dwell', productId, dwellMs, surface: 'product_detail' });
    };
    globalThis.addEventListener('pagehide', tell);
    return () => {
      globalThis.removeEventListener('pagehide', tell);
      tell();
    };
  }, [productId]);

  return null;
};

export interface ICatalogVisitIslandProps {
  readonly search: string;
  readonly categorySlug: string | null;
}

/** What somebody looked for in the catalog. */
export const CatalogVisitIsland = ({ search, categorySlug }: ICatalogVisitIslandProps) => {
  useEffect(() => {
    if (search !== '') recordSearch(search, categorySlug);
    else if (categorySlug !== null) recordEvent({ eventType: 'category_view', categorySlug, surface: 'catalog' });
  }, [search, categorySlug]);

  return null;
};
