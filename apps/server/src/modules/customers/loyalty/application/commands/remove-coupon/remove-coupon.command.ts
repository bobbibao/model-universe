import { Command } from '@nestjs/cqrs';

/** Deletes a code nobody used; a used one can only be stopped. */
export class RemoveCouponCommand extends Command<void> {
  constructor(
    readonly couponId: number,
    readonly staffUserId: number,
  ) {
    super();
  }
}
