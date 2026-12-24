import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IWaybills, WaybillState } from '../ports/waybills.interface.js';

/** Shipping knows orders, so orders cannot know shipping: it introduces itself when the server starts. */
@Injectable()
export class WaybillRegistry implements IWaybills {
  private source: IWaybills | null = null;

  register(source: IWaybills): void {
    this.source = source;
  }

  stateOf(orderId: number, transaction?: ITransaction): Promise<WaybillState> {
    return this.waybills().stateOf(orderId, transaction);
  }

  cancelAll(orderId: number, reason: string): Promise<void> {
    return this.waybills().cancelAll(orderId, reason);
  }

  private waybills(): IWaybills {
    if (!this.source) throw new Error('No module knows the waybills of orders.');
    return this.source;
  }
}
