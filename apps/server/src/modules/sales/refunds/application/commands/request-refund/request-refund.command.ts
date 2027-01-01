import { Command } from '@nestjs/cqrs';
import type { IRefundRequest } from '../../../domain/refund.entity.js';
import type { IRefundView } from '../../queries/refund.view.js';

/** Asks for money back to a named account. Nothing is paid before somebody else approves it. Safe to repeat. */
export class RequestRefundCommand extends Command<IRefundView> {
  constructor(
    readonly request: IRefundRequest,
    /** Set for a customer, who may only ask for their own money. */
    readonly ownerUserId?: number,
  ) {
    super();
  }
}
