import { Command } from '@nestjs/cqrs';
import type { IDisposalCost } from '../../../../domain/pawns/pawn-disposal.policy.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

export interface IDisposalOfferInput {
  /** The order line that sold the unit. */
  readonly orderItemId: number;
  /** Each with its own paper. */
  readonly costs: readonly Omit<IDisposalCost, 'evidenceSha256'>[];
  readonly agreementText: string;
}

/** Staff show the customer what the sale brought in and where the money goes. */
export class OfferDisposalCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly input: IDisposalOfferInput,
  ) {
    super();
  }
}
