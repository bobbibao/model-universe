import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../../ports/checkout-session.repository.interface.js';
import { CheckoutPresenter } from '../../services/checkout.presenter.js';
import { CheckoutRefresher } from '../../services/checkout.refresher.js';
import type { ICheckoutView } from '../checkout.view.js';
import { ListOpenCheckoutsQuery } from './list-open-checkouts.query.js';

@QueryHandler(ListOpenCheckoutsQuery)
export class ListOpenCheckoutsHandler implements IQueryHandler<ListOpenCheckoutsQuery> {
  constructor(
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly refresher: CheckoutRefresher,
    private readonly presenter: CheckoutPresenter,
  ) {}

  async execute({ customerUserId }: ListOpenCheckoutsQuery): Promise<ICheckoutView[]> {
    const views: ICheckoutView[] = [];
    for (const open of await this.sessions.listOpen(customerUserId)) {
      const session = await this.refresher.refresh(open);
      if (session.props.status === 'OPEN') views.push(await this.presenter.present(session));
    }
    return views;
  }
}
