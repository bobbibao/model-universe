import { Injectable } from '@nestjs/common';
import type { IActorResolver } from './actor-resolver.interface.js';

/** Until the identity module exists nobody can sign in, so only public routes answer. */
@Injectable()
export class SignedOutActorResolver implements IActorResolver {
  resolve(): Promise<null> {
    return Promise.resolve(null);
  }
}
