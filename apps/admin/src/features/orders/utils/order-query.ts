import type { operations } from '@mu/api-client';
import type { IDataTableSortState, ISelectOption } from '@mu/ui';
import { CHANNEL_LABELS, type OrderStatus, type SalesChannel, STATUS_LABELS } from './order';
import { FIGURES_PX, rowsInWindow } from '../../../lib/utils/list-size';

type ListQuery = NonNullable<operations['AdminOrderController_list_v1']['parameters']['query']>;
type SortKey = NonNullable<ListQuery['sort']>;
type Attention = NonNullable<ListQuery['attention']>;

const SORT_KEYS: readonly SortKey[] = ['id', 'totalVnd', 'status', 'createdAt', 'updatedAt'];

const optionsOf = <TValue extends string>(labels: Readonly<Record<TValue, string>>) =>
  (Object.keys(labels) as TValue[]).map((value) => ({ value, label: labels[value] })) satisfies ISelectOption[];

export const STATUS_OPTIONS = optionsOf<OrderStatus>(STATUS_LABELS);
export const CHANNEL_OPTIONS = optionsOf<SalesChannel>(CHANNEL_LABELS);
export const ATTENTION_OPTIONS = optionsOf<Attention>({
  to_confirm: 'Chờ xác nhận',
  unpaid: 'Chưa thu đủ tiền',
  cancellation: 'Khách yêu cầu hủy',
});

export interface IOrderQuery {
  readonly page: number;
  readonly q: string;
  /** None means all; the same for the channels. */
  readonly status: readonly OrderStatus[];
  readonly channel: readonly SalesChannel[];
  readonly attention: Attention | undefined;
  readonly sort: SortKey;
  readonly direction: 'asc' | 'desc';
}

export const NO_FILTERS = { q: '', status: [], channel: [], attention: undefined } as const;

const chosen = <TValue extends string>(options: readonly { readonly value: TValue }[], value: string | null) =>
  options.find((option) => option.value === value)?.value;

const allChosen = <TValue extends string>(
  options: readonly { readonly value: TValue }[],
  values: readonly string[],
): TValue[] => options.map(({ value }) => value).filter((value) => values.includes(value));

/** The list as its address says; what the address has wrong is left out. */
export const readOrderQuery = (search: URLSearchParams): IOrderQuery => ({
  page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
  q: search.get('q')?.trim() ?? '',
  status: allChosen(STATUS_OPTIONS, search.getAll('status')),
  channel: allChosen(CHANNEL_OPTIONS, search.getAll('channel')),
  attention: chosen(ATTENTION_OPTIONS, search.get('attention')),
  sort: SORT_KEYS.find((key) => key === search.get('sort')) ?? 'createdAt',
  direction: search.get('direction') === 'asc' ? 'asc' : 'desc',
});

/** The address of a list; a page number only holds for the filters it was reached with. */
export const orderSearch = ({
  page,
  q,
  status,
  channel,
  attention,
  sort,
  direction,
}: IOrderQuery): Record<string, string | string[]> => ({
  ...(q && { q }),
  ...(status.length > 0 && { status: [...status] }),
  ...(channel.length > 0 && { channel: [...channel] }),
  ...(attention && { attention }),
  ...((sort !== 'createdAt' || direction !== 'desc') && { sort, direction }),
  ...(page > 1 && { page: String(page) }),
});

export const requestOf = ({ page, q, status, channel, attention, sort, direction }: IOrderQuery): ListQuery => ({
  page,
  perPage: rowsInWindow(FIGURES_PX),
  sort,
  direction,
  ...(q && { q }),
  ...(status.length > 0 && { status: [...status] }),
  ...(channel.length > 0 && { channel: [...channel] }),
  ...(attention && { attention }),
});

export const toSortState = ({ sort, direction }: IOrderQuery): IDataTableSortState => ({ key: sort, direction });

export const isSortKey = (key: string): key is SortKey => SORT_KEYS.some((sortKey) => sortKey === key);
