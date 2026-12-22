import type { ModuleMetadata } from '@nestjs/common';

/** The business modules, the same in the api and the worker process. */
export const FEATURE_MODULES: NonNullable<ModuleMetadata['imports']> = [];
