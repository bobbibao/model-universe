import type { operations } from '@mu/api-client';
import { formatIsoDateInTimeZone } from '@mu/ui';

type QueueQuery = NonNullable<operations['PrintCenterController_queue_v1']['parameters']['query']>;
export type PrintState = NonNullable<QueueQuery['state']>;

export interface IPrintQuery {
  readonly state: PrintState;
  /** When the waybills were made; `null` for every day. */
  readonly day: string | null;
}

export const PRINT_STATES: Readonly<Record<PrintState, string>> = {
  unprinted: 'Chưa in',
  printed: 'Đã in',
  all: 'Tất cả',
};
const EVERY_DAY = 'all';

/** The list as its address says: without one, what was made today and is not printed yet. */
export const readPrintQuery = (search: URLSearchParams, now = new Date()): IPrintQuery => {
  const day = search.get('day');
  const state = (Object.keys(PRINT_STATES) as PrintState[]).find((key) => key === search.get('state'));
  if (day === EVERY_DAY) return { state: state ?? 'unprinted', day: null };
  return {
    state: state ?? 'unprinted',
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : formatIsoDateInTimeZone(now),
  };
};

export const printSearch = ({ state, day }: IPrintQuery): Record<string, string> => ({
  ...(state !== 'unprinted' && { state }),
  day: day ?? EVERY_DAY,
});
