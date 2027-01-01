import { Command } from '@nestjs/cqrs';

/** Compliance checked that the shop owns the goods; only then customers can hold them. */
export class VerifyOwnershipCommand extends Command<void> {
  constructor(
    readonly productId: number,
    readonly reference: string,
    readonly verifiedByUserId: number,
  ) {
    super();
  }
}
