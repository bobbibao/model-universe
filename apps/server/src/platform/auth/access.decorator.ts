import { SetMetadata } from '@nestjs/common';
import type { Permission } from './permissions.js';

export type Access = 'public' | 'signed-in' | { readonly permission: Permission };
export const ACCESS_METADATA = 'mu:access';

/** Every route needs exactly one of these on the method or its controller; without one the guard refuses the request. */
export const Public = () => SetMetadata<string, Access>(ACCESS_METADATA, 'public');
/** Any signed-in person, for their own records: the use case must check the owner. */
export const SignedIn = () => SetMetadata<string, Access>(ACCESS_METADATA, 'signed-in');
export const RequirePermission = (permission: Permission) =>
  SetMetadata<string, Access>(ACCESS_METADATA, { permission });
