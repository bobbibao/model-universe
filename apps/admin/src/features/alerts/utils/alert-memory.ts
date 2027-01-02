/** Which alerts this browser has dealt with, for all its tabs, so that a card that was up once does not come back. */
interface IAlertMemory {
  /** Nothing was ever kept: everything that waits is from before this browser came here. */
  readonly isEmpty: () => boolean;
  readonly has: (id: number) => boolean;
  /** `below`: all before this one too, named or not. */
  readonly add: (ids: readonly number[], below?: number) => void;
}

interface IKept {
  readonly below: number;
  readonly ids: readonly number[];
}

const MOST_IDS = 200;

const isKept = (value: unknown): value is IKept =>
  typeof value === 'object' &&
  value !== null &&
  'below' in value &&
  typeof value.below === 'number' &&
  'ids' in value &&
  Array.isArray(value.ids);

export const alertMemory = (key: string): IAlertMemory => {
  /** Where the browser keeps nothing, it holds until the page is closed. */
  let unsaved: IKept | undefined;
  const read = (): IKept | undefined => {
    if (unsaved) return unsaved;
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return isKept(kept) ? kept : undefined;
    } catch {
      return undefined;
    }
  };
  return {
    isEmpty: () => read() === undefined,
    has: (id) => {
      const kept = read();
      return kept !== undefined && (id < kept.below || kept.ids.includes(id));
    },
    add: (added, below = 0) => {
      const before = read();
      const ids = [...new Set([...(before?.ids ?? []), ...added])].toSorted((a, b) => a - b);
      const dropped = ids.slice(0, -MOST_IDS);
      const kept = {
        below: Math.max(before?.below ?? 0, below, (dropped.at(-1) ?? -1) + 1),
        ids: ids.slice(-MOST_IDS),
      };
      try {
        localStorage.setItem(key, JSON.stringify(kept));
        unsaved = undefined;
      } catch {
        unsaved = kept;
      }
    },
  };
};
