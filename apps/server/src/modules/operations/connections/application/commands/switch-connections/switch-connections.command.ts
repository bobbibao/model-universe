import { Command } from '@nestjs/cqrs';
import type { IConnectionSwitch } from '../../ports/connection-switch.repository.interface.js';

/** Opens the endpoint for applications, or closes it with its sign-in. `version` is the one the person saw. */
export class SwitchConnectionsCommand extends Command<void> {
  constructor(
    readonly wanted: IConnectionSwitch,
    readonly actorUserId: number,
  ) {
    super();
  }
}
