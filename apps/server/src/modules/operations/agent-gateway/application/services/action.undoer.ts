import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { PricingFacade } from '../../../../catalog/pricing/index.js';
import { type IProductPlacement, ProductsFacade } from '../../../../catalog/products/index.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import type { AgentUndo } from '../agent-undo.js';
import { AGENT_TASK_REPOSITORY, type IAgentTaskRepository } from '../ports/agent-task.repository.interface.js';
import { type IShopStateReader, SHOP_STATE_READER } from '../ports/shop-state.reader.interface.js';
import { type ISopChecklist, SOP_CHECKLIST } from '../ports/sop-checklist.interface.js';

type UndoOf<TModule extends AgentUndo['module']> = Extract<AgentUndo, { readonly module: TModule }>;

/** Takes back what one action wrote in the shop. Answers what happened, for the record of the agent. */
@Injectable()
export class ActionUndoer {
  constructor(
    @Inject(SHOP_STATE_READER) private readonly shop: IShopStateReader,
    @Inject(AGENT_TASK_REPOSITORY) private readonly tasks: IAgentTaskRepository,
    @Inject(SOP_CHECKLIST) private readonly checklist: ISopChecklist,
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  async undo(undo: AgentUndo | null, transaction: ITransaction): Promise<string> {
    await this.shop.serialize(transaction);
    switch (undo?.module) {
      case 'products':
        return this.restoreProducts(undo, transaction);
      case 'pricing': {
        const { endedCount, resumedCount } = await this.pricing.undoAgentDiscounts(undo, transaction);
        return `${endedCount} discount(s) ended${resumedCount ? `; ${resumedCount} replaced discount(s) resumed` : ''}`;
      }
      case 'loyalty':
        return (await this.loyalty.endAgentCoupon({ id: undo.couponId }, transaction))
          ? 'coupon disabled'
          : 'coupon already disabled';
      case 'tasks':
        return this.cancelTask(undo.taskId, transaction);
      case 'checklists':
        return `${await this.checklist.remove(undo.itemIds, transaction)} checklist item(s) removed`;
      case 'marketing':
      case undefined:
        return 'nothing to undo';
    }
  }

  /** Only where the product still has what the agent gave it; what somebody changed since stays, and is named. */
  private async restoreProducts(undo: UndoOf<'products'>, transaction: ITransaction): Promise<string> {
    const products = await this.products.lockPlacements(
      undo.changes.map(({ sku }) => sku),
      transaction,
    );
    const bySku = new Map(products.map((product) => [product.sku, product]));
    const skipped: string[] = [];
    for (const { sku, from, to } of undo.changes) {
      const product = bySku.get(sku);
      if (product?.[undo.column] !== to) {
        skipped.push(sku);
        continue;
      }
      const restored: IProductPlacement = { ...product, [undo.column]: from };
      await this.products.changePlacement(restored, transaction);
    }
    const restoredCount = undo.changes.length - skipped.length;
    return (
      `${restoredCount} SKU(s) restored` +
      (skipped.length ? `; left unchanged (modified since): ${skipped.join(', ')}` : '')
    );
  }

  private async cancelTask(id: number, transaction: ITransaction): Promise<string> {
    const task = await this.tasks.cancel(id, transaction);
    if (!task) return 'task no longer exists';
    return task.isCancelled ? `task #${id} cancelled` : `task #${id} left as ${task.status}`;
  }
}
