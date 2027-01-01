import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiCookieAuth, ApiExtension, ApiSecurity } from '@nestjs/swagger';
import type { Permission } from './permissions.js';
import { ADMIN_COOKIE, SHOP_COOKIE } from './session-cookies.js';

export type Access = 'public' | 'optional' | 'signed-in' | { readonly permission: Permission };
export const ACCESS_METADATA = 'mu:access';

const access = (value: Access) => SetMetadata<string, Access>(ACCESS_METADATA, value);

/** Every route needs exactly one of these on the method or its controller; without one the guard refuses the request. */
export const Public = () => applyDecorators(access('public'), ApiSecurity({}));
/** Everybody; the route also learns who a signed-in person is, see `@OptionalActor()`. */
export const PublicOrSignedIn = () => applyDecorators(access('optional'), ApiSecurity({}), ApiCookieAuth(SHOP_COOKIE));
/** Any signed-in person, for their own records: the use case must check the owner. */
export const SignedIn = () =>
  applyDecorators(access('signed-in'), ApiCookieAuth(SHOP_COOKIE), ApiCookieAuth(ADMIN_COOKIE));
/** Only for a session of the admin site. */
export const RequirePermission = (permission: Permission) =>
  applyDecorators(access({ permission }), ApiCookieAuth(ADMIN_COOKIE), ApiExtension('x-permission', permission));
