import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../../../catalog/products/index.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import { type IPackagePlan, withOrderItems } from '../../../../domain/packing/package-plan.js';
import { GONE_STATUSES } from '../../../../domain/shipments/shipment.entity.js';
import {
  type IPackagePlanRepository,
  type IStoredPlan,
  type NewPlan,
  PACKAGE_PLAN_REPOSITORY,
} from '../../ports/package-plan.repository.interface.js';
import {
  type IShipmentRepository,
  SHIPMENT_REPOSITORY,
} from '../../../shipments/ports/shipment.repository.interface.js';
import { PackagePlanner } from '../../services/package.planner.js';
import { lineIds, PackagePlans } from '../../services/package.plans.js';
import { ReplanPackagesCommand } from './replan-packages.command.js';

type NextPlan = Pick<NewPlan, 'plan' | 'alternatives' | 'estimatedProductIds'>;

/** The plan of now becomes an alternative itself, so that staff can go back. */
const chooseAlternative = (
  { plan, alternatives, estimatedProductIds }: IStoredPlan,
  chosen: number | null,
): NextPlan | null => {
  const next = alternatives.find((_, index) => index === chosen);
  if (!next) return null;
  return { plan: next, alternatives: [plan, ...alternatives.filter((other) => other !== next)], estimatedProductIds };
};

@CommandHandler(ReplanPackagesCommand)
export class ReplanPackagesHandler implements ICommandHandler<ReplanPackagesCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly repository: IPackagePlanRepository,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly orders: OrdersFacade,
    private readonly products: ProductsFacade,
    private readonly planner: PackagePlanner,
    private readonly plans: PackagePlans,
  ) {}

  async execute({ orderId, choice, staffUserId }: ReplanPackagesCommand): Promise<void> {
    const { expectedVersion, alternative, note } = choice;
    // The carriers are asked before the transaction.
    const planned = alternative === null ? await this.planAgain(orderId) : null;
    await this.unitOfWork.run(async (transaction) => {
      const order = (await this.orders.lock([orderId], transaction)).get(orderId);
      if (!order) throw new NotFoundError('The requested record was not found.');
      if (order.fulfillmentMethod !== 'COURIER_COD' || order.status !== 'PROCESSING')
        throw new ConflictError('Only an order that waits for its courier can be packed another way.', {
          reason: 'PLAN_LOCKED',
        });
      const shipments = await this.shipments.listOfOrder(orderId, transaction);
      if (shipments.some(({ props }) => !GONE_STATUSES.includes(props.status)))
        throw new ConflictError('Cancel the waybills of this order first.', { reason: 'PLAN_IN_USE' });
      const current = await this.plans.current(order, transaction);
      if ((current?.version ?? 0) !== expectedVersion)
        throw new ConflictError('Somebody changed the plan meanwhile. Load it again.', { reason: 'PLAN_CHANGED' });
      const next = planned ?? (current && chooseAlternative(current, alternative));
      if (!next) throw new InvalidRequestError('This plan has no such alternative.', { reason: 'PLAN_UNKNOWN' });
      const chargedFeeVnd = current?.chargedFeeVnd ?? order.shippingFeeVnd;
      await this.repository.add(orderId, { ...next, chargedFeeVnd, createdByUserId: staffUserId, note }, transaction);
    });
  }

  private async planAgain(orderId: number): Promise<NextPlan> {
    const [order, delivery] = await Promise.all([this.orders.find(orderId), this.orders.findDelivery(orderId)]);
    if (!order || !delivery) throw new NotFoundError('The requested record was not found.');
    const lines = order.lines.toSorted((a, b) => a.id - b.id);
    const products = await this.products.findSaleItems(lines.map(({ productId }) => productId));
    const { quote, alternatives, estimatedProductIds } = await this.planner.plan(
      lines.map(({ productId, productName, quantity, unitPriceVnd }) => ({
        productId,
        name: productName,
        quantity,
        lineTotalVnd: quantity * unitPriceVnd,
        packaging: products.get(productId)?.packaging ?? null,
      })),
      {
        provinceCode: delivery.provinceCode ?? '',
        provinceName: delivery.city,
        districtCode: delivery.districtCode ?? '',
        districtName: delivery.district ?? '',
        communeCode: delivery.communeCode ?? '',
        communeName: delivery.ward ?? '',
        street: delivery.address,
        latitude: null,
        longitude: null,
      },
    );
    const ofOrder = (plan: IPackagePlan) => withOrderItems(plan, lineIds(order));
    return { plan: ofOrder(quote.plan), alternatives: alternatives.map(ofOrder), estimatedProductIds };
  }
}
