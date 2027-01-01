import { SignJWT } from 'jose';
import type { IAgentActor } from '../../application/approvals/ports/agent-server.interface.js';

const LIFETIME_SECONDS = 60;

/** Tells the Agent Server who asks, in the names it expects: packages/contracts/test-vectors/actor-token.json. */
export const signActorToken = (
  { role, subject }: IAgentActor,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> =>
  new SignJWT({ typ: 'agent_actor', role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('web-ecommerce')
    .setAudience('shop-agent')
    .setSubject(subject)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + LIFETIME_SECONDS)
    .sign(new TextEncoder().encode(secret));
