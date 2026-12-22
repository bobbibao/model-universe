import type { Request } from 'express';
import type { IActor } from '../../src/platform/auth/actor.interface.js';
import type { IActorResolver } from '../../src/platform/auth/actor-resolver.interface.js';

const HEADER = 'x-test-actor';

/** Signs in whoever `signedInAs()` names. */
export class FakeActorResolver implements IActorResolver {
  resolve(request: Request): Promise<IActor | null> {
    const actor = request.get(HEADER);
    return Promise.resolve(actor === undefined ? null : (JSON.parse(actor) as IActor));
  }
}

/** Request headers of a signed-in person: `request(server).get(url).set(signedInAs({ userId: 1, role: 'ADMIN' }))`. */
export const signedInAs = (actor: IActor): Record<string, string> => ({ [HEADER]: JSON.stringify(actor) });
