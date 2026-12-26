import { Query } from '@nestjs/cqrs';
import type { ICustomerFact } from '../../../../domain/assistant/customer-fact.js';
import type { CustomerData } from '../../../../domain/settings/saved-setting.js';

export interface ICustomerMemoryView {
  /** What of the account the assistant reads when this customer asks; empty while the shop switched it off. */
  readonly used: readonly CustomerData[];
  /** What the customer said, the latest first. */
  readonly facts: readonly ICustomerFact[];
}

/** For the customer alone: staff do not read it. */
export class GetCustomerMemoryQuery extends Query<ICustomerMemoryView> {
  constructor(readonly userId: number) {
    super();
  }
}
