import type { IActor } from '#platform/auth/actor.interface.js';
import type { Account } from '../domain/account.entity.js';

/** What somebody of the shop may do at the admin site, by their account as it is now. */
export const backOfficeActor = (account: Account): IActor => ({
  userId: account.props.id,
  role: account.props.role,
  scopes: account.grantedScopes,
});
