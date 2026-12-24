import { Command } from '@nestjs/cqrs';

export interface ISavedVoucher {
  readonly couponId: number;
  readonly code: string;
}

/** Saves a voucher that is given out in a limited number to the wallet, once per member. */
export class SaveVoucherCommand extends Command<ISavedVoucher> {
  constructor(
    readonly userId: number,
    readonly couponId: number,
  ) {
    super();
  }
}
