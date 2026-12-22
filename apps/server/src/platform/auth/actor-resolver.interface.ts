import type { Request } from 'express';
import type { IActor } from './actor.interface.js';

/** Who sends a request. The identity module (Phase 2) reads the session cookie; tests sign in a fake person. */
export interface IActorResolver {
  resolve(request: Request): Promise<IActor | null>;
}

export const ACTOR_RESOLVER = Symbol('ACTOR_RESOLVER');
