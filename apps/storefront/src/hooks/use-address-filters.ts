import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';

/** What every list of goods keeps in its address, beside its own filters. */
export interface IAddressSearch {
  readonly q: string;
  readonly minPrice: number | undefined;
  readonly maxPrice: number | undefined;
  readonly page: number;
}

/** Dragging and typing a price waits until the hand rests. */
const PRICE_REST_MS = 300;
/** A price is being typed, so no address answers it yet. */
const EDITING = 'editing';

export interface IAddressFilters<TSearch extends IAddressSearch> {
  /** What the controls show; ahead of the page until its products are there. */
  readonly draft: TSearch;
  readonly isLoading: boolean;
  readonly type: (q: string) => void;
  readonly change: (next: TSearch) => void;
  readonly open: (next: TSearch) => void;
  readonly reset: () => void;
  readonly reload: () => void;
}

export interface IAddressFiltersOptions<TSearch extends IAddressSearch> {
  /** What the page of the server answers. */
  readonly search: TSearch;
  /** The search without any filter. */
  readonly empty: TSearch;
  readonly priceLimitVnd: number;
  readonly addressOf: (search: TSearch) => string;
}

/** Every choice opens the address that says it. */
export const useAddressFilters = <TSearch extends IAddressSearch>({
  search,
  empty,
  priceLimitVnd,
  addressOf,
}: IAddressFiltersOptions<TSearch>): IAddressFilters<TSearch> => {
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
    if (awaited.current !== undefined && awaited.current !== addressOf(search)) return;
    awaited.current = undefined;
    setDraft(search);
  }, [search, addressOf]);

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

  const open = (next: TSearch): void => {
    clearTimeout(timer.current);
    const isWithoutTop = next.maxPrice !== undefined && next.maxPrice >= priceLimitVnd;
    const address = addressOf({ ...next, q: next.q.trim(), ...(isWithoutTop && { maxPrice: undefined }) });
    const isHere = address === addressOf(search);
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
      open(empty);
    },
    reload: () => {
      startLoading(() => {
        router.refresh();
      });
    },
  };
};
