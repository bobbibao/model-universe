import { resaleCandidates } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { pricesForMember, voucherLimits } from '../../../domain/voucher-calculator.policy.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { readVoucherPolicy } from '../../services/read-voucher-policy.js';
import { CalculateVoucherLimitsQuery, type ICalculatorView } from './calculate-voucher-limits.query.js';

@QueryHandler(CalculateVoucherLimitsQuery)
export class CalculateVoucherLimitsHandler implements IQueryHandler<CalculateVoucherLimitsQuery> {
  constructor(@Inject(SHOP_RECORDS) private readonly records: IShopRecords) {}

  async execute({ amounts }: CalculateVoucherLimitsQuery): Promise<ICalculatorView> {
    const { buybackVnd, targetMemberVnd, unitCostVnd, isBasket } = amounts;
    const memberPrice = targetMemberVnd ? pricesForMember(targetMemberVnd) : null;
    const { policy } = await readVoucherPolicy(this.records);
    return {
      resaleCandidates: buybackVnd ? resaleCandidates(buybackVnd) : [],
      memberPrice,
      limits:
        memberPrice && unitCostVnd
          ? voucherLimits(memberPrice.listPriceVnd, unitCostVnd, policy, Boolean(isBasket))
          : null,
    };
  }
}
