import { Command } from '@nestjs/cqrs';

/** The customer adds photos of a transfer. They prove nothing by themselves: staff look at the bank. */
export class AttachEvidenceCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly customerUserId: number,
    readonly fileIds: readonly number[],
  ) {
    super();
  }
}
