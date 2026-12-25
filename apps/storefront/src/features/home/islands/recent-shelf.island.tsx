'use client';

import { useEffect, useState } from 'react';
import type { IShopProductCardData } from '@/features/catalog/product-card';
import { viewedCards } from '@/features/recommendations/behavior';
import { ProductShelfIsland } from './product-shelf.island';

const SHOWN_FROM = 2;

export interface IRecentShelfIslandProps {
  readonly title: string;
  readonly note: string;
}

/** What this browser opened lately. */
export const RecentShelfIsland = (texts: IRecentShelfIslandProps) => {
  const [products, setProducts] = useState<readonly IShopProductCardData[]>([]);
  useEffect(() => {
    setProducts(viewedCards());
  }, []);
  return products.length < SHOWN_FROM ? null : <ProductShelfIsland {...texts} products={products} />;
};
