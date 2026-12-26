import { errors, jwtVerify } from 'jose';
import { z } from 'zod';
import type { GrantCheck, IGrantVerifier } from '../application/approvals/ports/grant.verifier.interface.js';
import { grantProblem, type IGrantedRequest } from '../domain/approvals/approval-grant.js';

const CLOCK_LEEWAY_SECONDS = 10;

const grantSchema = z.object({
  typ: z.literal('approval'),
  jti: z.string().min(1),
  sub: z.string().min(1),
  exp: z.number(),
  actions: z.array(
    z.object({ action_id: z.string(), endpoint: z.string(), idempotency_key: z.string(), body_hash: z.string() }),
  ),
});

/** Grants the admin site signs with `AGENT_APPROVAL_SECRET` when a person approves. */
export class JoseGrantVerifier implements IGrantVerifier {
  constructor(private readonly secret: string | undefined) {}

  async verify(token: string, request: IGrantedRequest): Promise<GrantCheck> {
    if (this.secret === undefined) return { problem: 'AGENT_APPROVAL_SECRET is not configured' };
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, new TextEncoder().encode(this.secret), {
        algorithms: ['HS256'],
        clockTolerance: CLOCK_LEEWAY_SECONDS,
      }));
    } catch (error) {
      return { problem: error instanceof errors.JWTExpired ? 'grant expired' : 'invalid approval grant' };
    }
    const grant = grantSchema.safeParse(payload);
    if (!grant.success) return { problem: 'not an approval grant' };
    const problem = grantProblem(grant.data, request);
    return problem === null ? { grant: grant.data } : { problem };
  }
}
