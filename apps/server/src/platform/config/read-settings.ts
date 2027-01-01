import { z } from 'zod';
import { type Env, envSchema } from './env.schema.js';

type Required = 'ADMIN_PUBLIC_URL' | 'DATABASE_URL' | 'REDIS_URL' | 'SHOP_PUBLIC_URL';
export type Settings = Omit<Env, Required> & Partial<Pick<Env, Required>>;

export interface ISettingsReading {
  /** A wrong value is left out, or is the default. */
  readonly settings: Settings;
  /** Why a value is wrong, by the name of its variable. */
  readonly wrong: ReadonlyMap<string, string>;
  /** Settings that need the rest of their group; looked at once no value is wrong. */
  readonly halfFilled: readonly string[];
  /** What must never be shown. */
  readonly secrets: readonly string[];
}

const SECRET_NAME = /KEY|TOKEN|SECRET|PASS/;
const PASSWORD_IN_URL = /^\w+:\/\/[^:/]*:(.+)@/;
/** Shorter ones would blot out ordinary words. */
const MIN_SECRET_LENGTH = 4;

const secretsOf = (variables: NodeJS.ProcessEnv): string[] =>
  Object.keys(envSchema.shape)
    .flatMap((name) => {
      const value = variables[name]?.trim() ?? '';
      return SECRET_NAME.test(name) ? [value] : [PASSWORD_IN_URL.exec(value)?.[1] ?? ''];
    })
    .filter((secret) => secret.length >= MIN_SECRET_LENGTH);

/** For the command that checks the settings: a wrong one is told instead of stopping the process. */
export const readSettings = (variables: NodeJS.ProcessEnv = process.env): ISettingsReading => {
  const { localeError: error } = z.locales.vi();
  const wrong = new Map<string, string>();
  const settings = Object.fromEntries(
    Object.entries(envSchema.shape).map(([name, schema]) => {
      const read = schema.safeParse(variables[name], { error });
      if (read.success) return [name, read.data];
      wrong.set(name, read.error.issues[0]?.message ?? '');
      return [name, schema.safeParse(undefined).data];
    }),
  ) as Settings;
  // Leaving out a wrong value would make its group look half filled.
  const groups = wrong.size === 0 ? (envSchema.safeParse(variables).error?.issues ?? []) : [];
  return {
    settings,
    wrong,
    halfFilled: groups.map(({ path }) => String(path[0])),
    secrets: secretsOf(variables),
  };
};
