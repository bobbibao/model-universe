import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';
import { catalogAddress, type ICatalogSearch, parseCatalogSearch } from '../utils/search';

/** Dragging and typing a price waits until the hand rests. */
const PRICE_REST_MS = 300;
/** A price is being typed, so no address answers it yet. */
const EDITING = 'editing';

interface ICatalogFilters {
  /** What the controls show; ahead of the page until its products are there. */
  readonly draft: ICatalogSearch;
  readonly isLoading: boolean;
  readonly type: (q: string) => void;
  readonly change: (next: ICatalogSearch) => void;
  readonly open: (next: ICatalogSearch) => void;
  readonly reset: () => void;
  readonly reload: () => void;
}

/** `search` is what the page of the server answers; every choice opens the address that says it. */
export const useCatalogFilters = (search: ICatalogSearch, priceLimitVnd: number): ICatalogFilters => {
  const router = useRouter();
  const [isLoading, startLoading] = useTransition();
  const [draft, setDraft] = useState(search);
  const shown = useRef(search);
  const awaited = useRef<string>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Several quick choices pass over the pages in between; going back in the browser does not wait for any. The first
  // page is shown already, and words typed before the scripts were there stay.
  useEffect(() => {
    if (shown.current === search) return;
    shown.current = search;
    if (awaited.current !== undefined && awaited.current !== catalogAddress(search)) return;
    awaited.current = undefined;
    setDraft(search);
  }, [search]);

  useEffect(() => {
    const forget = (): void => {
      clearTimeout(timer.current);
      awaited.current = undefined;
    };
    globalThis.addEventListener('popstate', forget);
    return () => {
      forget();
      globalThis.removeEventListener('popstate', forget);
    };
  }, []);

  const open = (next: ICatalogSearch): void => {
    clearTimeout(timer.current);
    const isWithoutTop = priceLimitVnd > 0 && next.maxPrice !== undefined && next.maxPrice >= priceLimitVnd;
    const address = catalogAddress({ ...next, q: next.q.trim(), ...(isWithoutTop && { maxPrice: undefined }) });
    const isHere = address === catalogAddress(search);
    const isInFlight = awaited.current !== undefined && awaited.current !== EDITING;
    if (isHere && !isInFlight) {
      awaited.current = undefined;
      setDraft(search);
      return;
    }
    awaited.current = isHere ? undefined : address;
    if (isHere) setDraft(search);
    startLoading(() => {
      router.push(address, { scroll: false });
    });
  };

  return {
    draft,
    isLoading,
    type: (q) => {
      setDraft({ ...draft, q });
    },
    change: (next) => {
      setDraft(next);
      clearTimeout(timer.current);
      const first = { ...next, page: 1 };
      if (next.minPrice === draft.minPrice && next.maxPrice === draft.maxPrice) {
        open(first);
        return;
      }
      awaited.current = EDITING;
      timer.current = setTimeout(() => {
        open(first);
      }, PRICE_REST_MS);
    },
    open,
    reset: () => {
      open(parseCatalogSearch({}));
    },
    reload: () => {
      startLoading(() => {
        router.refresh();
      });
    },
  };
};
