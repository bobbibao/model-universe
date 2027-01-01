import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { type IActingApplication, rememberApplication } from '../context/acting-application.js';
import type { IActor } from './actor.interface.js';

const HEADER = 'x-acting-for';

/**
 * Lets this process ask its own API in the name of a person it knows already. The id in the header means something only
 * here, only while that one request runs, and is never logged; from outside nobody can know one.
 */
@Injectable()
export class ActingFor {
  private readonly people = new Map<string, { readonly actor: IActor; readonly application: IActingApplication }>();

  async run<T>(
    actor: IActor,
    application: IActingApplication,
    send: (headers: Readonly<Record<string, string>>) => Promise<T>,
  ): Promise<T> {
    const id = randomUUID();
    this.people.set(id, { actor, application });
    try {
      return await send({ [HEADER]: id });
    } finally {
      this.people.delete(id);
    }
  }

  /** Whom the request is for. What it does is the work of the application from now on. */
  recognize(request: Request): IActor | undefined {
    const id = request.get(HEADER);
    const known = id === undefined ? undefined : this.people.get(id);
    if (known) rememberApplication(known.application);
    return known?.actor;
  }
}
