import type { operations } from '@mu/api-client';
import { ApiProblem } from '../../lib/api-problem';
import { shopApi } from '../../lib/shop-api';

type CurrentAdmin = operations['AdminSessionController_me_v1']['responses'][200]['content']['application/json'];

export type StaffRole = Exclude<NonNullable<CurrentAdmin['user']>['role'], 'USER'>;

export interface IAdminSession {
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly isOwner: boolean;
}

/** Who is signed in to the admin site; `null` for nobody. */
export const loadSession = async (): Promise<IAdminSession | null> => {
  const { data, error, response } = await shopApi.GET('/api/v1/admin/auth/me');
  if (!data) throw new ApiProblem(response, error);
  const { user, isOwner } = data;
  if (!user || user.role === 'USER') return null;
  const { firstName, lastName, email, role } = user;
  return { name: `${firstName} ${lastName}`.trim() || email, email, role, isOwner };
};

export const signOut = async (): Promise<void> => {
  const { error, response } = await shopApi.POST('/api/v1/admin/auth/logout');
  if (!response.ok) throw new ApiProblem(response, error);
};
