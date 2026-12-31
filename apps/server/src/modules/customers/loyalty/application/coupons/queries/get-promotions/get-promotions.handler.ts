import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryBus, QueryHandler } from '@nestjs/cqrs';
import { MISSIONS } from '../../../../domain/points/mission.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../coupon.repository.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/purchase-records.interface.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../../points/wheel.repository.interface.js';
import { VoucherPresenter } from '../../voucher.presenter.js';
import { ListSaleEventsQuery } from '../../../sales/queries/list-sale-events/list-sale-events.query.js';
import { GetPromotionsQuery, type IPromotionsView } from './get-promotions.query.js';

const EVENT_PRODUCTS = 12;

@QueryHandler(GetPromotionsQuery)
export class GetPromotionsHandler implements IQueryHandler<GetPromotionsQuery> {
  constructor(
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    @Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository,
    private readonly presenter: VoucherPresenter,
    private readonly queryBus: QueryBus,
  ) {}

  async execute(): Promise<IPromotionsView> {
    const now = new Date();
    const [policy, standing, drops, prizes, events] = await Promise.all([
      this.purchases.findPointsPolicy(),
      this.coupons.listStanding(now),
      this.coupons.listDrops(now),
      this.wheel.list(),
      this.queryBus.execute(new ListSaleEventsQuery()),
    ]);
    const views = await this.presenter.present([...standing, ...drops]);
    return {
      loyaltyOpen: policy !== null,
      standing: views.slice(0, standing.length),
      drops: views.slice(standing.length).flatMap((view, index) => {
        const drop = drops[index];
        if (!drop) return [];
        const { claimLimit, claimedCount } = drop;
        const remaining = claimLimit === null ? null : Math.max(0, claimLimit - claimedCount);
        return { ...view, code: null, claimLimit, remaining };
      }),
      wheelPrizes: prizes.filter(({ isActive }) => isActive).map(({ id, label }) => ({ id, label })),
      missions: MISSIONS,
      events: events.map((event) => ({ ...event, products: event.products.slice(0, EVENT_PRODUCTS) })),
    };
  }
}
