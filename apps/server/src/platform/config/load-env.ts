import { type Env, envSchema } from './env.schema.js';

/** For commands that run outside Nest (migrations); the app itself reads the config module. */
export const loadEnv = (): Env => envSchema.parse(process.env);
