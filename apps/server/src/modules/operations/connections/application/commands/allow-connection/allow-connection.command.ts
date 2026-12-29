import { Command } from '@nestjs/cqrs';
import type { Audience, ConnectionScope } from '../../../domain/connection-scope.js';
import type { IBrowser } from '../../ports/authorization-server.interface.js';

/** A person lets an application in, with all it asked for or less. Answers with where the browser goes on. */
export class AllowConnectionCommand extends Command<string> {
  constructor(
    readonly requestId: string,
    readonly audience: Audience,
    readonly scopes: readonly ConnectionScope[],
    readonly userId: number,
    readonly browser: IBrowser,
  ) {
    super();
  }
}
