/** Whose work an application does: of somebody who runs the shop, or of a customer with what is theirs. */
export type Audience = 'admin' | 'shop';

/** The parts of the admin site an admin opens to an application, or does not. */
type AdminArea = 'ai' | 'money' | 'orders' | 'products' | 'promotion' | 'shop' | 'trade';
/** The parts of their account a customer opens to one. */
type OwnArea = 'my-account' | 'my-orders' | 'my-points' | 'my-trade';
export type ConnectionArea = AdminArea | OwnArea;

/** Who the customers and partners are, how to reach them and what they wrote, in whatever area. */
export const PERSONAL_SCOPE = 'customers:read';

/** What an application may do with a connection, in the order of the page where a person allows it. */
const ADMIN_SCOPES = [
  'products:read',
  'products:write',
  'orders:read',
  'orders:write',
  'money:read',
  'money:write',
  'trade:read',
  'trade:write',
  'promotion:read',
  'promotion:write',
  'ai:read',
  'ai:write',
  'shop:read',
  'shop:write',
  PERSONAL_SCOPE,
] as const satisfies readonly (`${AdminArea}:${'read' | 'write'}` | typeof PERSONAL_SCOPE)[];
const OWN_SCOPES = [
  'my-orders:read',
  'my-orders:write',
  'my-points:read',
  'my-points:write',
  'my-trade:read',
  'my-trade:write',
  'my-account:read',
  'my-account:write',
] as const satisfies readonly `${OwnArea}:${'read' | 'write'}`[];

export const SCOPES_OF = { admin: ADMIN_SCOPES, shop: OWN_SCOPES } as const satisfies Record<
  Audience,
  readonly string[]
>;
export const CONNECTION_SCOPES = [...ADMIN_SCOPES, ...OWN_SCOPES] as const;
export type ConnectionScope = (typeof CONNECTION_SCOPES)[number];

/** The scopes of a list as OAuth writes it, apart from those that are not for this audience. */
export const connectionScopesIn = (scope: string | undefined, audience: Audience): ConnectionScope[] => {
  const asked = new Set(scope?.split(' '));
  return SCOPES_OF[audience].filter((known) => asked.has(known));
};
