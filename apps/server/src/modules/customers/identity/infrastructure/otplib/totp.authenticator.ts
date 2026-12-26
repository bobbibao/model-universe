import { Injectable } from '@nestjs/common';
import { generateSecret, generateURI, verify } from 'otplib';
import type { IAuthenticator } from '../../application/second-factor/ports/authenticator.interface.js';

const ISSUER = 'Model Universe';
/** One code earlier or later, for a phone whose clock is a little off. */
const TOLERANCE_SECONDS = 30;

@Injectable()
export class TotpAuthenticator implements IAuthenticator {
  createSecret(): string {
    return generateSecret();
  }

  setupUri(email: string, secret: string): string {
    return generateURI({ issuer: ISSUER, label: email, secret });
  }

  async verify(secret: string, code: string, afterTimeStep: number): Promise<number | null> {
    if (!/^\d{6}$/.test(code)) return null;
    const result = await verify({ secret, token: code, epochTolerance: TOLERANCE_SECONDS, afterTimeStep });
    return result.valid && 'timeStep' in result ? result.timeStep : null;
  }
}
