import { Command } from '@nestjs/cqrs';

/** An admin on the admin site approves what an application proposed, which changes the price or the stock, or not. */
export class DecideProposalCommand extends Command<void> {
  constructor(
    readonly proposalId: number,
    readonly decision: 'approved' | 'rejected',
    readonly userId: number,
  ) {
    super();
  }
}
