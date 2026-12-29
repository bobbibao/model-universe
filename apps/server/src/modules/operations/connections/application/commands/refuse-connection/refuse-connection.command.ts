import { Command } from '@nestjs/cqrs';
import type { Audience } from '../../../domain/connection-scope.js';
import type { IBrowser } from '../../ports/authorization-server.interface.js';

/** The application learns that the person said no. Answers with where the browser goes on. */
export class RefuseConnectionCommand extends Command<string> {
  constructor(
    readonly requestId: string,
    readonly audience: Audience,
    readonly browser: IBrowser,
  ) {
    super();
  }
}
