/** Which part of a list somebody asks for; the first page is 1. */
export interface IPageRequest {
  readonly page: number;
  readonly perPage: number;
}

export interface IPage<TItem> extends IPageRequest {
  readonly items: readonly TItem[];
  /** Of the whole list. */
  readonly total: number;
}
