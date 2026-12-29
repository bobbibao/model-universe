import { Command } from '@nestjs/cqrs';
import type { ConnectionScope } from '../../../domain/connection-scope.js';
import type { IBrowser } from '../../ports/authorization-server.interface.js';

/** An admin lets an application in, with all it asked for or less. Answers with where the browser goes on. */
export class AllowConnectionCommand extends Command<string> {
  constructor(
    readonly requestId: string,
    readonly scopes: readonly ConnectionScope[],
    readonly userId: number,
    readonly browser: IBrowser,
  ) {
    super();
  }
}
