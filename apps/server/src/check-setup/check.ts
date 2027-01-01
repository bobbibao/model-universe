import type { Env } from '#platform/config/env.schema.js';
import type { ISettingsReading, Settings } from '#platform/config/read-settings.js';

export type FindingState = 'ok' | 'wrong' | 'empty' | 'notice';

/** What the owner reads, in Vietnamese. */
export interface IFinding {
  readonly state: FindingState;
  readonly message: string;
}

export interface ICheck {
  readonly title: string;
  /** What to do when it fails. */
  readonly advice: string;
  readonly run: (reading: ISettingsReading) => Promise<IFinding>;
}

const withAdvice = (message: string, advice: string): string => `${message} Cần làm: ${advice}`;

export const ok = (message: string): IFinding => ({ state: 'ok', message });
export const empty = (message: string): IFinding => ({ state: 'empty', message });
export const notice = (message: string, advice: string): IFinding => ({
  state: 'notice',
  message: withAdvice(message, advice),
});
export const wrong = (message: string, advice: string): IFinding => ({
  state: 'wrong',
  message: withAdvice(message, advice),
});

type Given<K extends keyof Env> = Settings & { readonly [P in K]: NonNullable<Env[P]> };

interface ICheckPlan<K extends keyof Env> {
  readonly title: string;
  readonly advice: string;
  /** Settings that belong together: all of them, or none. */
  readonly needs: readonly K[];
  /** Without any of them. */
  readonly whenEmpty: (settings: Settings) => IFinding;
  /** An error it throws is told with the advice. */
  readonly run: (given: Given<K>) => Promise<IFinding> | IFinding;
}

/** A check of one group of settings. */
export const checkOf = <K extends keyof Env>({ title, advice, needs, whenEmpty, run }: ICheckPlan<K>): ICheck => ({
  title,
  advice,
  run: async ({ settings, wrong: mistakes }) => {
    const missing = needs.filter((name) => settings[name] === undefined);
    if (missing.length === 0) return run(settings as Given<K>);
    const whenNone = whenEmpty(settings);
    const isEmpty = missing.length === needs.length && !missing.some((name) => mistakes.has(name));
    if (isEmpty) return whenNone;
    return wrong(
      `Còn thiếu hoặc sai dạng: ${missing.join(', ')}.`,
      whenNone.state === 'wrong'
        ? 'điền đủ, đúng dạng như ghi chú trong infra/platform.env.example.'
        : 'điền đủ cả nhóm, hoặc bỏ trống cả nhóm nếu chưa dùng.',
    );
  },
});
