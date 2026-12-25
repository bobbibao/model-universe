import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { CatalogLock } from './catalog.lock.js';
import type {
  ConditionNodeDto,
  CreateConditionNodeDto,
  ListedConditionNodeDto,
  UpdateConditionNodeDto,
} from '../dto/condition-node.dto.js';
import { ConditionNodeModel } from '../models/condition-node.model.js';
import { type ConditionNodes, isInBranch, normalizeConditions, pathOf } from '../policies/condition-tree.policy.js';
import { ConditionUsageModel } from '../models/condition-usage.model.js';
import { ProductConditionsRegistry } from './product-conditions.registry.js';

type Nodes = ReadonlyMap<number, ConditionNodeDto>;

const inUse = (message: string) => new ConflictError(message, { reason: 'CONDITION_IN_USE' });

const toNode = (row: ConditionNodeModel): ConditionNodeDto => ({
  id: row.id as number,
  parentId: row.parentId,
  key: row.key,
  nameVi: row.nameVi,
  nameEn: row.nameEn,
  description: row.description,
  selectable: row.selectable,
  selectionMode: row.selectionMode,
  itemTypes: row.itemTypes,
  sortOrder: row.sortOrder,
  isActive: row.isActive,
  version: row.version,
});

const assertParent = (parentId: number | null | undefined, nodes: ConditionNodes, id?: number): void => {
  if (parentId === null || parentId === undefined) return;
  if (!nodes.has(parentId) || (id !== undefined && isInBranch(parentId, id, nodes)))
    throw new InvalidRequestError('The group above does not exist or is below this condition.', {
      reason: 'CONDITION_PARENT_INVALID',
    });
};

@Injectable()
export class ConditionTreeService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly catalogLock: CatalogLock,
    private readonly registry: ProductConditionsRegistry,
  ) {}

  /** By id, in display order. */
  async nodes(transaction?: ITransaction): Promise<Nodes> {
    const rows = await ConditionNodeModel.findAll({
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return new Map(rows.map(toNode).map((node) => [node.id, node]));
  }

  /** With the number of products that have the condition or one below it. */
  async listForAdmin(): Promise<ListedConditionNodeDto[]> {
    const [nodes, selections] = await Promise.all([this.nodes(), this.registry.products.listSelections()]);
    const counts = new Map<number, number>();
    for (const { nodeIds, products } of selections) {
      const branches = new Set(nodeIds.flatMap((id) => pathOf(id, nodes).map((node) => node.id)));
      for (const id of branches) counts.set(id, (counts.get(id) ?? 0) + products);
    }
    return [...nodes.values()].map((node) => ({ ...node, productCount: counts.get(node.id) ?? 0 }));
  }

  create(values: CreateConditionNodeDto, actorUserId: number): Promise<ConditionNodeDto> {
    return this.change(async (nodes, transaction) => {
      assertParent(values.parentId, nodes);
      const key = values.key ?? `custom-${randomUUID().slice(0, 18)}`;
      if ([...nodes.values()].some((node) => node.key === key))
        throw new ConflictError('Another condition has this key.', { reason: 'CONDITION_EXISTS' });
      const row = await ConditionNodeModel.create(
        {
          selectable: false,
          selectionMode: 'multiple',
          itemTypes: ['preowned'],
          sortOrder: nodes.size * 10,
          isActive: true,
          nameEn: values.nameVi,
          ...values,
          key,
        },
        { transaction: toSequelizeTransaction(transaction) },
      );
      return this.audited('create', toNode(row), actorUserId, transaction);
    });
  }

  update(
    id: number,
    { expectedVersion, confirmImpact, ...values }: UpdateConditionNodeDto,
    actorUserId: number,
  ): Promise<ConditionNodeDto> {
    return this.change(async (nodes, transaction) => {
      const current = this.requireNode(nodes, id, expectedVersion);
      assertParent(values.parentId, nodes, id);
      const { parentId = current.parentId, isActive = current.isActive } = values;
      const isImpactAccepted = confirmImpact || (parentId === current.parentId && isActive === current.isActive);
      // Every value a request leaves out is `undefined`, which must not hide the current one.
      const changed = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
      const after = new Map(nodes).set(id, { ...current, ...changed });
      await this.assertProductsKeepTheirs({ id, nodes, after, isImpactAccepted }, transaction);
      const [, [row]] = await ConditionNodeModel.update(
        { ...changed, version: current.version + 1 },
        { where: { id }, returning: true, transaction: toSequelizeTransaction(transaction) },
      );
      if (!row) throw new Error(`The condition ${id} is gone.`);
      return this.audited('update', toNode(row), actorUserId, transaction, current);
    });
  }

  /** Only what was never used; otherwise it is retired. */
  remove(id: number, expectedVersion: number, actorUserId: number): Promise<void> {
    return this.change(async (nodes, transaction) => {
      const node = this.requireNode(nodes, id, expectedVersion);
      if ([...nodes.values()].some(({ parentId }) => parentId === id))
        throw new ConflictError('Move or retire the conditions below it first.', { reason: 'CONDITION_HAS_CHILDREN' });
      const inTransaction = { transaction: toSequelizeTransaction(transaction) };
      const selections = await this.registry.products.listSelections(transaction);
      if (
        selections.some(({ nodeIds }) => nodeIds.includes(id)) ||
        (await ConditionUsageModel.count({ where: { nodeId: id }, ...inTransaction }))
      )
        throw inUse('The condition was used: retire it instead.');
      await ConditionNodeModel.destroy({ where: { id }, ...inTransaction });
      await this.audited('remove', node, actorUserId, transaction);
    });
  }

  private requireNode(nodes: Nodes, id: number, expectedVersion: number): ConditionNodeDto {
    const node = nodes.get(id);
    if (!node) throw new NotFoundError('The condition was not found.');
    if (node.version !== expectedVersion)
      throw new ConflictError('Somebody else just changed this condition.', { reason: 'CONDITION_CHANGED' });
    return node;
  }

  /** A change must not make the conditions of a product invalid, or make them another product. */
  private async assertProductsKeepTheirs(
    { id, nodes, after, isImpactAccepted }: { id: number; nodes: Nodes; after: Nodes; isImpactAccepted: boolean },
    transaction: ITransaction,
  ): Promise<void> {
    const selections = await this.registry.products.listSelections(transaction);
    for (const { nodeIds, itemType } of selections) {
      if (!nodeIds.some((nodeId) => isInBranch(nodeId, id, nodes))) continue;
      if (!isImpactAccepted)
        throw new ConflictError('Products have this condition: confirm that it is moved or retired.', {
          reason: 'CONDITION_IMPACT_CONFIRMATION',
        });
      if (!this.staysTheSame(nodeIds, after, itemType))
        throw inUse('The change would break conditions products have. Add a new condition instead.');
    }
  }

  private staysTheSame(nodeIds: readonly number[], after: Nodes, itemType: 'new' | 'preowned'): boolean {
    try {
      return JSON.stringify(normalizeConditions(nodeIds, after, itemType, nodeIds)) === JSON.stringify(nodeIds);
    } catch (error) {
      if (error instanceof InvalidRequestError) return false;
      throw error;
    }
  }

  private async audited(
    action: 'create' | 'remove' | 'update',
    node: ConditionNodeDto,
    actorUserId: number,
    transaction: ITransaction,
    before?: ConditionNodeDto,
  ): Promise<ConditionNodeDto> {
    await this.auditLog.record(
      {
        actorUserId,
        action: `conditions.${action}`,
        entityType: 'condition_node',
        entityId: node.id,
        details: { node, ...(before && { before }) },
      },
      transaction,
    );
    return node;
  }

  private change<T>(work: (nodes: Nodes, transaction: ITransaction) => Promise<T>): Promise<T> {
    return this.unitOfWork.run(async (transaction) => {
      await this.catalogLock.take(transaction);
      return work(await this.nodes(transaction), transaction);
    });
  }
}
