import { Command } from '@nestjs/cqrs';
import type { SourceRefundPurpose } from '../../../domain/refund.entity.js';
import type { IRefundView } from '../../queries/refund.view.js';

/**
 * Gives back everything the shop still owes for a cancelled record, to the account that paid it. Within the owner's
 * limits it is sent at once; otherwise a second person decides.
 */
export class RefundToSourceCommand extends Command<IRefundView> {
  constructor(
    readonly purpose: SourceRefundPurpose,
    readonly entityId: number,
    /** `null` for the background job, which leaves every record alone that already had a refund. */
    readonly staffUserId: number | null,
  ) {
    super();
  }
}
