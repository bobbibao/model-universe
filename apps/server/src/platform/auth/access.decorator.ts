import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiCookieAuth, ApiSecurity } from '@nestjs/swagger';
import type { Permission } from './permissions.js';

export type Access = 'public' | 'signed-in' | { readonly permission: Permission };
export const ACCESS_METADATA = 'mu:access';

const access = (value: Access) => SetMetadata<string, Access>(ACCESS_METADATA, value);

/** Every route needs exactly one of these on the method or its controller; without one the guard refuses the request. */
export const Public = () => applyDecorators(access('public'), ApiSecurity({}));
/** Any signed-in person, for their own records: the use case must check the owner. */
export const SignedIn = () => applyDecorators(access('signed-in'), ApiCookieAuth());
export const RequirePermission = (permission: Permission) => applyDecorators(access({ permission }), ApiCookieAuth());
