import { type IAddressFilters, useAddressFilters } from '@/hooks/use-address-filters';
import { catalogAddress, type ICatalogSearch, parseCatalogSearch } from '../utils/search';

const EMPTY = parseCatalogSearch({});

export const useCatalogFilters = (search: ICatalogSearch, priceLimitVnd: number): IAddressFilters<ICatalogSearch> =>
  useAddressFilters({ search, empty: EMPTY, priceLimitVnd, addressOf: catalogAddress });
