/** Where OAuth clients look first. The standards put these beside `/api`, not below it; `infra/Caddyfile` lists them too. */
export const AUTHORIZATION_SERVER_PATH = '/.well-known/oauth-authorization-server';
const PROTECTED_RESOURCE_PATH = '/.well-known/oauth-protected-resource';

export const WELL_KNOWN_PATHS = [
  AUTHORIZATION_SERVER_PATH,
  PROTECTED_RESOURCE_PATH,
  `${PROTECTED_RESOURCE_PATH}/api/mcp/admin`,
  `${PROTECTED_RESOURCE_PATH}/api/mcp/account`,
] as const;
