'use client';

import { useEffect, useState } from 'react';
import type { IShopProductCardData } from '@/features/catalog/utils/product-card';
import { viewedCards } from '@/features/recommendations/utils/behavior';
import { ProductShelf } from './product-shelf';

const SHOWN_FROM = 2;

export interface IRecentShelfProps {
  readonly title: string;
  readonly note: string;
}

/** What this browser opened lately. */
export const RecentShelf = (texts: IRecentShelfProps) => {
  const [products, setProducts] = useState<readonly IShopProductCardData[]>([]);
  useEffect(() => {
    setProducts(viewedCards());
  }, []);
  return products.length < SHOWN_FROM ? null : <ProductShelf {...texts} products={products} />;
};
