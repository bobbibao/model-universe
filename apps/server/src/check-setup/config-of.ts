import { ConfigService } from '@nestjs/config';
import type { Env } from '#platform/config/env.schema.js';
import type { Settings } from '#platform/config/read-settings.js';

/** For the classes of the server that read their settings themselves. */
export const configOf = (settings: Settings): ConfigService<Env, true> => new ConfigService<Env, true>(settings);
