/** When this browser last told of each alert that waits, for all its tabs, so that only one of them tells it again. */
interface IAlertClock {
  /** The wait of these begins now. */
  readonly start: (ids: readonly number[]) => void;
  /** Whether one of these waits as long as this. One it did not know begins to wait; all others are forgotten. */
  readonly isOverdue: (ids: readonly number[], waitMs: number) => boolean;
}

type Times = Readonly<Record<string, number>>;

const isTimes = (value: unknown): value is Times =>
  typeof value === 'object' && value !== null && Object.values(value).every((time) => typeof time === 'number');

export const alertClock = (key: string): IAlertClock => {
  /** Where the browser keeps nothing, it holds until the page is closed. */
  let unsaved: Times | undefined;
  const read = (): Times => {
    if (unsaved) return unsaved;
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return isTimes(kept) ? kept : {};
    } catch {
      return {};
    }
  };
  const keep = (times: Times): void => {
    try {
      localStorage.setItem(key, JSON.stringify(times));
      unsaved = undefined;
    } catch {
      unsaved = times;
    }
  };
  return {
    start: (ids) => {
      const now = Date.now();
      keep({ ...read(), ...Object.fromEntries(ids.map((id) => [id, now])) });
    },
    isOverdue: (ids, waitMs) => {
      const now = Date.now();
      const known = read();
      const times = ids.map((id) => [id, known[id] ?? now] as const);
      keep(Object.fromEntries(times));
      return times.some(([, time]) => now - time >= waitMs);
    },
  };
};
