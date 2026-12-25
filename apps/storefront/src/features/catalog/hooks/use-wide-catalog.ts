'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ProductList } from '../utils/data';
import { type ICatalogSearch, PRODUCTS_PER_PAGE, toProductListQuery } from '../utils/search';

/** From here a row has five products, so three rows are more than a page of the server. */
const WIDE = '(min-width: 1720px)';
const PRODUCTS_ON_WIDE = 15;

const subscribe = (listener: () => void): (() => void) => {
  const media = globalThis.matchMedia(WIDE);
  media.addEventListener('change', listener);
  return () => {
    media.removeEventListener('change', listener);
  };
};

interface IWideAnswer {
  readonly asked: object;
  readonly products: ProductList | null;
}

interface ICatalogPage {
  /** `null` when the shop did not answer. */
  readonly products: ProductList | null;
  readonly perPage: number;
  readonly isLoading: boolean;
  readonly retry: () => void;
}

/** The products of the server; a very wide window asks for its longer page itself. */
export const useWideCatalog = (search: ICatalogSearch, onServer: ProductList | null): ICatalogPage => {
  const isWide = useSyncExternalStore(
    subscribe,
    () => globalThis.matchMedia(WIDE).matches,
    () => false,
  );
  const [attempt, setAttempt] = useState(0);
  const asked = useMemo(() => ({ query: toProductListQuery(search, PRODUCTS_ON_WIDE), attempt }), [search, attempt]);
  const [answer, setAnswer] = useState<IWideAnswer>();

  useEffect(() => {
    if (!isWide) return undefined;
    const controller = new AbortController();
    const { query } = asked;
    answerOf(visitorApi().GET('/api/v1/products', { params: { query }, signal: controller.signal })).then(
      (products) => {
        setAnswer({ asked, products });
      },
      () => {
        if (!controller.signal.aborted) setAnswer({ asked, products: null });
      },
    );
    return () => {
      controller.abort();
    };
  }, [isWide, asked]);

  const isLoading = isWide && answer?.asked !== asked;
  return {
    products: isWide ? (answer?.products ?? onServer) : onServer,
    perPage: isWide ? PRODUCTS_ON_WIDE : PRODUCTS_PER_PAGE,
    isLoading,
    retry: () => {
      setAttempt((count) => count + 1);
    },
  };
};
