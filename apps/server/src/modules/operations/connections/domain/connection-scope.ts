/** What an application may do with a connection: read the products, stock and orders, or change products as well. */
export const CONNECTION_SCOPES = ['products:read', 'products:write'] as const;
export type ConnectionScope = (typeof CONNECTION_SCOPES)[number];

/** The scopes of a list as OAuth writes it, apart from those that are not ours. */
export const connectionScopesIn = (scope: string | undefined): ConnectionScope[] => {
  const asked = new Set(scope?.split(' '));
  return CONNECTION_SCOPES.filter((known) => asked.has(known));
};
