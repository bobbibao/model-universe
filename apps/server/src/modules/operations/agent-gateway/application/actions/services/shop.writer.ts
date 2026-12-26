import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IProductPlacement, ProductsFacade } from '../../../../../catalog/products/index.js';
import { AgentRefusedError } from '../../../domain/actions/agent-refused.error.js';
import type { IAgentOutcome } from '../agent-order.js';
import type { IApprovalGrant } from '../../../domain/approvals/approval-grant.js';
import { decideApproval } from '../../../domain/approvals/approval.policy.js';
import { DAY_MS } from '../../../domain/actions/promotion.policy.js';
import { capabilityOf, isLowRiskShopWrite, type ShopWrite } from '../../../domain/actions/shop-write.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../settings/ports/agent-settings.repository.interface.js';
import { AGENT_TASK_REPOSITORY, type IAgentTaskRepository } from '../../tasks/ports/agent-task.repository.interface.js';
import { ShippingFacade } from '../../../../../sales/shipping/index.js';

type Applied = Pick<IAgentOutcome, 'detail' | 'undo'>;
type WriteOf<TKind extends ShopWrite['kind']> = Extract<ShopWrite, { readonly kind: TKind }>;

/** Where goods stand, tasks for people and steps of the instructions. */
@Injectable()
export class ShopWriter {
  constructor(
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    @Inject(AGENT_TASK_REPOSITORY) private readonly tasks: IAgentTaskRepository,
    private readonly shipping: ShippingFacade,
    private readonly products: ProductsFacade,
  ) {}

  async write(
    write: ShopWrite,
    grant: IApprovalGrant | null,
    agentActionId: number,
    transaction: ITransaction,
    now: Date,
  ): Promise<IAgentOutcome> {
    const capability = capabilityOf(write);
    const approval = decideApproval(await this.settings.read(transaction), {
      capability,
      isGranted: grant !== null,
      isLowRisk: isLowRiskShopWrite(write),
    });
    const applied = await this.apply(write, agentActionId, transaction, now);
    return { ...applied, writeClass: 'shop_change', approval, capabilities: [capability], grant };
  }

  private apply(write: ShopWrite, agentActionId: number, transaction: ITransaction, now: Date): Promise<Applied> {
    switch (write.kind) {
      case 'adjust_inventory':
        return this.adjustInventory(write, transaction);
      case 'switch_channel':
        return this.switchChannel(write, transaction);
      case 'create_task':
        return this.createTask(write, agentActionId, transaction, now);
      case 'add_checklist_items':
        return this.addChecklistItems(write, agentActionId, transaction);
    }
  }

  private async adjustInventory(
    { sku, status, reason }: WriteOf<'adjust_inventory'>,
    transaction: ITransaction,
  ): Promise<Applied> {
    const [product] = await this.lock([sku], transaction);
    if (!product) throw new AgentRefusedError('not_found', `unknown SKU(s): ${sku}`);
    const { inventoryStatus: from } = product;
    // A person lifts a hold on the product page. The agent takes its own back with a revert, which does not come here.
    if (status === 'available' && from !== 'available')
      throw new AgentRefusedError(
        'conflict',
        `${sku} is on hold (${from}); an admin must release it before it can be restocked`,
      );
    await this.products.changePlacement({ ...product, inventoryStatus: status }, transaction);
    return {
      detail: `${sku}: ${from} -> ${status}${reason === null ? '' : ` (${reason})`}`,
      undo: { module: 'products', column: 'inventoryStatus', changes: [{ sku, from, to: status }] },
    };
  }

  private async switchChannel(
    { skus, channel }: WriteOf<'switch_channel'>,
    transaction: ITransaction,
  ): Promise<Applied> {
    const products = await this.lock(skus, transaction);
    for (const product of products)
      await this.products.changePlacement({ ...product, salesChannel: channel }, transaction);
    const changes = products.map(({ sku, salesChannel: from }) => ({ sku, from, to: channel }));
    return {
      detail: `${products.length} SKU(s) moved to ${channel}`,
      undo: { module: 'products', column: 'salesChannel', changes },
    };
  }

  private async createTask(
    { title, assigneeRole, description, dueInDays }: WriteOf<'create_task'>,
    agentActionId: number,
    transaction: ITransaction,
    now: Date,
  ): Promise<Applied> {
    const dueAt = dueInDays === null ? null : new Date(now.getTime() + dueInDays * DAY_MS);
    const taskId = await this.tasks.add({ title, assigneeRole, description, dueAt, agentActionId }, transaction);
    return { detail: `task #${taskId} for ${assigneeRole}: ${title}`, undo: { module: 'tasks', taskId } };
  }

  private async addChecklistItems(
    { sopId, items }: WriteOf<'add_checklist_items'>,
    agentActionId: number,
    transaction: ITransaction,
  ): Promise<Applied> {
    const itemIds = await this.shipping.addSopSteps({ sopId, texts: items, agentActionId }, transaction);
    return { detail: `${itemIds.length} item(s) added to ${sopId}`, undo: { module: 'checklists', itemIds } };
  }

  private async lock(skus: readonly string[], transaction: ITransaction): Promise<IProductPlacement[]> {
    const wanted = [...new Set(skus)];
    const products = (await this.products.lockPlacements(wanted, transaction)).filter(({ isArchived }) => !isArchived);
    const known = new Set(products.map(({ sku }) => sku));
    const missing = wanted.filter((sku) => !known.has(sku));
    if (missing.length) throw new AgentRefusedError('not_found', `unknown SKU(s): ${missing.join(', ')}`);
    if (products.some(({ partnerId }) => partnerId !== null))
      throw new AgentRefusedError(
        'approval_required',
        'Partner merchandise requires the seller moderation workflow.',
        'seller_workflow_required',
      );
    return products;
  }
}
