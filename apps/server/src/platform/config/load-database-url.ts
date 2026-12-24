import { envSchema } from './env.schema.js';

/** For commands that run outside Nest (migrations); the app itself reads the config module. */
export const loadDatabaseUrl = (): string => envSchema.shape.DATABASE_URL.parse(process.env.DATABASE_URL);

/** One value a command cannot do without, even where the server can. */
export const loadSetting = (name: keyof typeof envSchema.shape): string => {
  const value: unknown = envSchema.shape[name].parse(process.env[name]);
  if (typeof value !== 'string') throw new Error(`Set ${name}.`);
  return value;
};
