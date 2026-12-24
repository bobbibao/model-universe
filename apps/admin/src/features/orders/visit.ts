import type { Order } from './order';

const STATUS_LABELS = {
  WAITING_FOR_APPOINTMENT: 'Chờ cửa hàng xác nhận lịch hẹn',
  CHANGE_REQUESTED: 'Khách đề nghị đổi lịch, chờ cửa hàng xác nhận',
  APPOINTMENT_CONFIRMED: 'Đã xác nhận lịch hẹn',
  COMPLETED: 'Đã bàn giao',
  NOT_HELD: 'Buổi hẹn chưa diễn ra',
} as const;
type VisitStatus = keyof typeof STATUS_LABELS;
export const VISIT_STATUS_LABELS: Readonly<Record<VisitStatus, string>> = STATUS_LABELS;

const ACTION_LABELS: Readonly<Record<string, string>> = {
  requested: 'Khách chọn lịch',
  change_requested: 'Khách đề nghị đổi lịch',
  confirmed: 'Cửa hàng xác nhận lịch',
  not_held: 'Buổi hẹn chưa diễn ra',
  handover: 'Đã bàn giao',
};

interface IWish {
  readonly date: string;
  readonly slot: string;
  readonly place: string;
}

export interface IVisit {
  readonly status: VisitStatus;
  readonly requested: IWish;
  readonly changeRequest: IWish | null;
  readonly confirmedAddress: string | null;
  readonly confirmedAt: string | null;
  readonly history: readonly { readonly at: string; readonly label: string }[];
}

type Json = Readonly<Record<string, unknown>>;
const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const wishOf = (value: unknown): IWish | null =>
  isJson(value)
    ? {
        date: text(value.date),
        slot: text(value.slot),
        place: [text(value.address), text(value.city)].filter(Boolean).join(', '),
      }
    : null;

/** When the customer comes for an order; the API describes it as free JSON. `null` for an order a carrier brings. */
export const visitOf = ({ meeting }: Pick<Order, 'meeting'>): IVisit | null => {
  const requested = wishOf(meeting?.requested);
  const status = (Object.keys(STATUS_LABELS) as VisitStatus[]).find((known) => known === meeting?.status);
  if (!meeting || !requested || !status) return null;
  const history: readonly unknown[] = Array.isArray(meeting.history) ? meeting.history : [];
  return {
    status,
    requested,
    changeRequest: wishOf(meeting.changeRequest),
    confirmedAddress: text(meeting.confirmedAddress) || null,
    confirmedAt: text(meeting.confirmedAt) || null,
    history: history.filter(isJson).map(({ at, action }) => ({
      at: text(at),
      label: ACTION_LABELS[text(action)] ?? text(action),
    })),
  };
};

export const wishText = ({ date, slot }: IWish): string => {
  const [year, month, day] = date.split('-');
  const [from, to] = slot.split('-').map(Number);
  return `${day}/${month}/${year}, ${from}h – ${to}h`;
};

const VIETNAM_OFFSET_MS = 7 * 3_600_000;

/** `YYYY-MM-DDTHH:mm` on the clock of the shop, and back. */
const shopClock = (instant: string): string =>
  new Date(Date.parse(instant) + VIETNAM_OFFSET_MS).toISOString().slice(0, 16);
export const instantOf = (clock: string): string => new Date(`${clock}:00+07:00`).toISOString();

/** Where and when the shop would agree to meet, from what the customer asked for last. */
export const proposalOf = ({ requested, changeRequest, confirmedAddress, confirmedAt }: IVisit) => {
  const wish = changeRequest ?? requested;
  return {
    address: changeRequest?.place ?? confirmedAddress ?? requested.place,
    at: confirmedAt && !changeRequest ? shopClock(confirmedAt) : `${wish.date}T${wish.slot.slice(0, 2)}:00`,
  };
};
