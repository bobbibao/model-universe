import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { UnavailableError } from '#common/domain/errors.js';
import type { IGrantSigner, IGrantToSign } from '../application/approvals/ports/grant.signer.interface.js';

/** The agent sends what was approved within a day, or asks again. */
const GRANT_LIFETIME = '24h';

/** The other half of `JoseGrantVerifier`. */
export class JoseGrantSigner implements IGrantSigner {
  constructor(private readonly secret: string | undefined) {}

  async sign({ approverUserId, threadId, of, actions }: IGrantToSign) {
    if (this.secret === undefined) throw new UnavailableError('AGENT_APPROVAL_SECRET is not configured.');
    const jti = randomUUID();
    const token = await new SignJWT({ typ: 'approval', thread_id: threadId, ...of, actions })
      .setProtectedHeader({ alg: 'HS256' })
      .setJti(jti)
      .setSubject(String(approverUserId))
      .setIssuedAt()
      .setExpirationTime(GRANT_LIFETIME)
      .sign(new TextEncoder().encode(this.secret));
    return { token, jti };
  }
}
