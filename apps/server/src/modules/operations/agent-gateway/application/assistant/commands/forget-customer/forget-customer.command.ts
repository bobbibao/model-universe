import { Command } from '@nestjs/cqrs';

export class ForgetCustomerCommand extends Command<void> {
  constructor(
    readonly userId: number,
    /** `null`: everything. */
    readonly factId: number | null,
  ) {
    super();
  }
}
