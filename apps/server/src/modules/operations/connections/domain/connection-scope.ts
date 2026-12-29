/** The parts of the admin site an admin opens to an application, or does not. */
export type ConnectionArea = 'ai' | 'money' | 'orders' | 'products' | 'promotion' | 'shop' | 'trade';

/** Who the customers and partners are, how to reach them and what they wrote, in whatever area. */
export const PERSONAL_SCOPE = 'customers:read';

/** What an application may do with a connection, in the order of the page where an admin allows it. */
export const CONNECTION_SCOPES = [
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
] as const satisfies readonly (`${ConnectionArea}:${'read' | 'write'}` | typeof PERSONAL_SCOPE)[];
export type ConnectionScope = (typeof CONNECTION_SCOPES)[number];

/** The scopes of a list as OAuth writes it, apart from those that are not ours. */
export const connectionScopesIn = (scope: string | undefined): ConnectionScope[] => {
  const asked = new Set(scope?.split(' '));
  return CONNECTION_SCOPES.filter((known) => asked.has(known));
};
