import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { CheckoutPresenter } from '../../services/checkout.presenter.js';
import { CheckoutRefresher } from '../../services/checkout.refresher.js';
import type { ICheckoutView } from '../checkout.view.js';
import { GetCheckoutQuery } from './get-checkout.query.js';

@QueryHandler(GetCheckoutQuery)
export class GetCheckoutHandler implements IQueryHandler<GetCheckoutQuery> {
  constructor(
    private readonly refresher: CheckoutRefresher,
    private readonly presenter: CheckoutPresenter,
  ) {}

  async execute({ id, customerUserId }: GetCheckoutQuery): Promise<ICheckoutView> {
    return this.presenter.present(await this.refresher.getOwn(id, customerUserId));
  }
}
