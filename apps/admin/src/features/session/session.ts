import type { operations } from '@mu/api-client';
import { ApiProblem } from '../../lib/api-problem';
import { shopApi } from '../../lib/shop-api';

type CurrentAdmin = operations['AdminSessionController_me_v1']['responses'][200]['content']['application/json'];

export type StaffRole = Exclude<NonNullable<CurrentAdmin['user']>['role'], 'USER'>;

export interface IAdminSession {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly isOwner: boolean;
  /** What the owner lets an admin do beyond the usual, such as `finance`. */
  readonly scopes: readonly string[];
}

/** Who is signed in to the admin site; `null` for nobody. */
export const loadSession = async (): Promise<IAdminSession | null> => {
  const { data, error, response } = await shopApi.GET('/api/v1/admin/auth/me');
  if (!data) throw new ApiProblem(response, error);
  const { user, isOwner, scopes } = data;
  if (!user || user.role === 'USER') return null;
  const { id, firstName, lastName, email, role } = user;
  return { id, name: `${lastName} ${firstName}`.trim() || email, email, role, isOwner, scopes };
};

export const signOut = async (): Promise<void> => {
  const { error, response } = await shopApi.POST('/api/v1/admin/auth/logout');
  if (!response.ok) throw new ApiProblem(response, error);
};

/** Refunds and money of holds are for admins the owner trusts with money. The server decides again on every call. */
export const mayManageRefunds = ({ role, scopes }: IAdminSession): boolean =>
  role === 'ADMIN' && scopes.includes('finance');

/** Who settles a dispute about money, apart from those who move it. */
export const maySettleDisputes = ({ role, scopes }: IAdminSession): boolean =>
  role === 'ADMIN' && scopes.includes('compliance');
