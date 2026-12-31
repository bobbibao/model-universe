import type { operations } from '@mu/api-client';
import { ApiProblem } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';

type CurrentAdmin = operations['AdminSessionController_me_v1']['responses'][200]['content']['application/json'];

export type StaffRole = Exclude<NonNullable<CurrentAdmin['user']>['role'], 'USER'>;

export interface IAdminSession {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly isOwner: boolean;
  /** What the owner lets an admin do beyond the usual, such as `finance`; of staff, where they work. */
  readonly scopes: readonly string[];
}

const sessionsBySignal = new WeakMap<AbortSignal, Promise<IAdminSession | null>>();
let pendingSession: Promise<IAdminSession | null> | null = null;

const fetchSession = async (): Promise<IAdminSession | null> => {
  const { data, error, response } = await shopApi.GET('/api/v1/admin/auth/me');
  if (!data) throw new ApiProblem(response, error);
  const { user, isOwner, scopes } = data;
  if (!user || user.role === 'USER') return null;
  const { id, firstName, lastName, email, role } = user;
  return { id, name: `${lastName} ${firstName}`.trim() || email, email, role, isOwner, scopes };
};

/** Who is signed in to the admin site; `null` for nobody. Callers in the same navigation share one request. */
export const loadSession = (args?: { readonly request?: Request }): Promise<IAdminSession | null> => {
  const signal = args?.request?.signal;
  const known = signal ? sessionsBySignal.get(signal) : undefined;
  if (known) return known;
  const loading = (pendingSession ??= fetchSession().finally(() => {
    pendingSession = null;
  }));
  if (signal) sessionsBySignal.set(signal, loading);
  return loading;
};

export const signOut = async (): Promise<void> => {
  const { error, response } = await shopApi.POST('/api/v1/admin/auth/logout');
  if (!response.ok) throw new ApiProblem(response, error);
};

export type WorkArea = 'shop' | 'ai';

/** What the owner lets staff do who work with loose parts alone. */
const PART_SCOPES = ['warehouse', 'warehouse-costs', 'warehouse-counts', 'collaborator'] as const;

/**
 * The shop, the AI or both; none for staff who work with loose parts alone. Staff without an answer of the owner work in
 * the shop.
 */
export const areasOf = ({ role, scopes }: Pick<IAdminSession, 'role' | 'scopes'>): readonly WorkArea[] => {
  if (role === 'ADMIN') return ['shop', 'ai'];
  const given = (['shop', 'ai'] as const).filter((area) => scopes.includes(area));
  return given.length > 0 || PART_SCOPES.some((scope) => scopes.includes(scope)) ? given : ['shop'];
};

/** What this person does with loose parts. The server decides again on every call. */
export const partRightsOf = (session: Pick<IAdminSession, 'role' | 'scopes'>) => {
  const isManager = session.role === 'ADMIN';
  const has = (scope: (typeof PART_SCOPES)[number]): boolean => isManager || session.scopes.includes(scope);
  const isInShop = areasOf(session).includes('shop');
  return {
    /** Prices, categories, statuses and everything else. */
    isManager,
    canRead: isInShop || PART_SCOPES.some(has),
    canPrepare: isInShop || has('warehouse') || has('collaborator'),
    canMoveStock: has('warehouse'),
    canSeeCosts: has('warehouse-costs'),
    canCount: has('warehouse-counts'),
  };
};
export type PartRights = ReturnType<typeof partRightsOf>;

/** Refunds and money of holds are for admins the owner trusts with money. The server decides again on every call. */
export const mayManageRefunds = ({
  role,
  isOwner,
  scopes,
}: Pick<IAdminSession, 'role' | 'isOwner' | 'scopes'>): boolean =>
  role === 'ADMIN' && (isOwner || scopes.includes('finance'));

/** Who settles a dispute about money, apart from those who move it. */
export const maySettleDisputes = ({
  role,
  isOwner,
  scopes,
}: Pick<IAdminSession, 'role' | 'isOwner' | 'scopes'>): boolean =>
  role === 'ADMIN' && (isOwner || scopes.includes('compliance'));
