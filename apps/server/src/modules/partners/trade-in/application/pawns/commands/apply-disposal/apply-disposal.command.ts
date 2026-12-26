import { Command } from '@nestjs/cqrs';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

/** Staff checked both signatures: the proceeds pay the costs, the principal and the interest. */
export class ApplyDisposalCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    /** The signed paper. */
    readonly amendmentReference: string,
  ) {
    super();
  }
}
