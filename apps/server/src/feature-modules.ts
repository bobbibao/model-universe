import type { ModuleMetadata } from '@nestjs/common';
import { IdentityModule } from './modules/customers/identity/index.js';
import { PaymentsModule } from './modules/sales/payments/index.js';

/** The business modules, the same in the api and the worker process. */
export const FEATURE_MODULES: NonNullable<ModuleMetadata['imports']> = [IdentityModule, PaymentsModule];
