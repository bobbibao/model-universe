'use client';

import { useEffect } from 'react';
import { recordEvent, recordSearch, recordView } from '../behavior';

/** Shorter visits say nothing about a product. */
const MIN_DWELL_MS = 4000;

/** The page of a product was opened, and how long somebody stayed. */
export const ProductVisitIsland = ({ productId }: { readonly productId: number }) => {
  useEffect(() => {
    recordView(productId);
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
