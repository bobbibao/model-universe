import { Command } from '@nestjs/cqrs';
import type { ConnectionScope } from '../../../domain/connection-scope.js';

/**
 * Blocks parts of what an admin allowed an application, or opens them again. Everybody changes their own connections,
 * the owner of the shop those of all admins. `expected`: what was open when the person looked.
 */
export class ChangeScopesCommand extends Command<void> {
  constructor(
    readonly connectionId: number,
    readonly wanted: readonly ConnectionScope[],
    readonly expected: readonly ConnectionScope[],
    readonly actor: { readonly userId: number; readonly isAdmin: boolean; readonly hasStepUp: boolean },
  ) {
    super();
  }
}
