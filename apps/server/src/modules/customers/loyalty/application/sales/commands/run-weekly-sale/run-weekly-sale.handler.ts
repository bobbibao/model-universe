import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import { discountRefOf, planWeeklySale, saleWeek } from '../../../../domain/sales/sale-campaign.policy.js';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { SaleGoodsReader } from '../../services/sale-goods.reader.js';
import { RunWeeklySaleCommand } from './run-weekly-sale.command.js';

@CommandHandler(RunWeeklySaleCommand)
export class RunWeeklySaleHandler implements ICommandHandler<RunWeeklySaleCommand> {
  constructor(
    @Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository,
    private readonly goods: SaleGoodsReader,
    private readonly pricing: PricingFacade,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(): Promise<void> {
    const saved = await this.campaigns.findWeeklyRule();
    if (!saved?.rule.enabled) return;
    const now = new Date();
    const { key, title, endsAt } = saleWeek(now);
    if (await this.campaigns.findByKey(key)) return;
    // `pricing` checks the profit floor again whenever it gives a price, so a change since now does no harm.
    const products = planWeeklySale(await this.goods.list(now), saved.rule);
    await this.unitOfWork.run(async (transaction) => {
      // Also without products: a week that had nothing to offer is not tried again.
      const campaign = await this.campaigns.add(
        {
          key,
          kind: 'weekly',
          title,
          description: 'Mô hình tuyển chọn mỗi tuần. Số lượng theo tồn kho thực tế.',
          startsAt: now,
          endsAt,
          createdByUserId: saved.createdByUserId,
          products,
        },
        transaction,
      );
      if (!campaign || !products.length) return;
      await this.pricing.startDiscounts(
        {
          campaignRef: discountRefOf(campaign.id),
          startsAt: now,
          endsAt,
          items: products.map(({ id, percent }) => ({ productId: id, percent })),
        },
        transaction,
      );
    });
  }
}
