import type { Request } from 'express';
import type { IActor } from './actor.interface.js';

/** A request the access guard let through; `actor` is missing on public routes. */
export interface IActorRequest extends Request {
  actor?: IActor;
}
