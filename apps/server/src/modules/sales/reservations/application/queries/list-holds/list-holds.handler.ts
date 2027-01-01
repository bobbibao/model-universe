import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { type IAdminHoldView, toHoldCustomer, toHoldView } from '../hold.view.js';
import { ListHoldsQuery } from './list-holds.query.js';

@QueryHandler(ListHoldsQuery)
export class ListHoldsHandler implements IQueryHandler<ListHoldsQuery> {
  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ isOverdueOnly }: ListHoldsQuery): Promise<IAdminHoldView[]> {
    const now = new Date();
    const holds = await (isOverdueOnly ? this.holds.listExpired(now) : this.holds.list());
    const customers = await this.identity.contactsOf(holds.map(({ props }) => props.customerUserId));
    return holds.map((hold) => ({
      ...toHoldView(hold, now),
      customer: toHoldCustomer(customers.get(hold.props.customerUserId)),
    }));
  }
}
