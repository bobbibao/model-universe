import { SignJWT } from 'jose';

const LIFETIME_SECONDS = 60;

/**
 * Tells the Agent Server who asks. Only an admin gets this far, and there every admin acts as the owner. The names are
 * those the agent expects, packages/contracts/test-vectors/actor-token.json.
 */
export const signActorToken = (
  userId: number,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> =>
  new SignJWT({ typ: 'agent_actor', role: 'owner' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('web-ecommerce')
    .setAudience('shop-agent')
    .setSubject(String(userId))
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + LIFETIME_SECONDS)
    .sign(new TextEncoder().encode(secret));
