interface IPageSlice<TItem> {
  readonly items: readonly TItem[];
  readonly pagination: {
    readonly page: number;
    readonly total: number;
    readonly totalPages: number;
  };
}

/** Keeps client-filtered tables to one screen of rows at a time while preserving totals. */
export const slicePage = <TItem>(rows: readonly TItem[], requestedPage: number, perPage: number): IPageSlice<TItem> => {
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(Math.max(1, Math.trunc(requestedPage) || 1), totalPages);
  const start = (page - 1) * perPage;
  return { items: rows.slice(start, start + perPage), pagination: { page, total, totalPages } };
};
