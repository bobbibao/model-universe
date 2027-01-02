import { Command } from '@nestjs/cqrs';
import type { IWantedReturn } from '../../../domain/return.policy.js';

export interface IReportedComplaint {
  readonly orderId: number;
  readonly lines: readonly IWantedReturn[];
  /** What the customer told the shop, and where. */
  readonly note: string;
  /** Files the admin uploaded; what the customer sent elsewhere may be all there is. */
  readonly evidenceIds: readonly number[];
}

/**
 * An admin writes down a complaint the customer brought by another way, such as Zalo after the time on the site. It is
 * confirmed at once. Answers with its id.
 */
export class OpenComplaintCommand extends Command<number> {
  constructor(
    readonly adminUserId: number,
    readonly complaint: IReportedComplaint,
  ) {
    super();
  }
}
