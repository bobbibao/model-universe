import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, ForbiddenError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import type { ApprovePolicyDto, PolicyDto } from '../dto/policy.dto.js';
import { PolicyModel } from '../models/policy.model.js';
import {
  approvedSettings,
  isLegalApproval,
  type PolicyName,
  type PolicySettings,
} from '../policies/policy-settings.policy.js';

export interface IApprovedPolicy {
  readonly id: number;
  readonly version: number;
  readonly settings: PolicySettings;
}

const toPolicy = (row: PolicyModel): PolicyDto => ({
  id: row.id as number,
  name: row.name,
  version: row.version,
  settings: { ...row.settings },
  reason: row.reason,
  approvedByUserId: row.approvedByUserId,
  createdAt: (row.createdAt as Date).toISOString(),
});

const latestOf = (name: string, transaction?: ITransaction): Promise<PolicyModel | null> =>
  PolicyModel.findOne({
    where: { name },
    order: [['version', 'DESC']],
    transaction: transaction ? toSequelizeTransaction(transaction) : null,
  });

/** Which rules the shop approved, by whom and why. A new approval is a new version; the earlier ones stay. */
@Injectable()
export class PoliciesService {
  constructor(
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async list(name: PolicyName | undefined, { page, perPage }: IPageRequest): Promise<IPage<PolicyDto>> {
    const { rows, count } = await PolicyModel.findAndCountAll({
      where: name ? { name } : {},
      order: ['name', ['version', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toPolicy), page, perPage, total: count };
  }

  /** Sent again, it is refused: the version it expects is no longer the latest. */
  approve(name: PolicyName, { expectedVersion, reason, ...body }: ApprovePolicyDto, actor: IActor): Promise<PolicyDto> {
    const { userId: actorUserId, scopes = [] } = actor;
    if (name === 'stock-cost' && !actor.isOwner)
      throw new ForbiddenError('Only the owner may change the stock cost method.', { reason: 'OWNER_REQUIRED' });
    const settings = approvedSettings(name, body.settings, actorUserId);
    if (isLegalApproval(name, settings) && !scopes.includes('compliance'))
      throw new ForbiddenError('Requires compliance authorization.', { reason: 'COMPLIANCE_SCOPE_REQUIRED' });
    return this.unitOfWork.run(async (unit) => {
      const latest = await latestOf(name, unit);
      const version = expectedVersion + 1;
      // Of two approvals at the same time the unique version lets one in.
      const [row] =
        expectedVersion === (latest?.version ?? 0)
          ? await PolicyModel.bulkCreate([{ name, version, settings, reason, approvedByUserId: actorUserId }], {
              ignoreDuplicates: true,
              returning: true,
              transaction: toSequelizeTransaction(unit),
            })
          : [];
      if (!row?.id) throw new ConflictError('The policy changed. Load it again.', { reason: 'POLICY_CHANGED' });
      const policy = toPolicy(row);
      await this.auditLog.record(
        {
          actorUserId,
          action: 'policies.approve',
          entityType: 'commerce_policy',
          entityId: policy.id,
          details: { name, version, reason },
        },
        unit,
      );
      return policy;
    });
  }

  /** The caller keeps other changes of this name out until its transaction ends. */
  async add(
    entry: Pick<PolicyModel, 'name' | 'settings' | 'reason' | 'approvedByUserId'>,
    transaction: ITransaction,
  ): Promise<void> {
    const latest = await latestOf(entry.name, transaction);
    await PolicyModel.create(
      { ...entry, version: (latest?.version ?? 0) + 1 },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async findLatest(name: PolicyName, transaction?: ITransaction): Promise<IApprovedPolicy | null> {
    const row = await latestOf(name, transaction);
    return row && { id: row.id as number, version: row.version, settings: row.settings };
  }

  async firstApprovedAt(name: PolicyName, transaction?: ITransaction): Promise<Date | null> {
    const row = await PolicyModel.findOne({
      where: { name },
      order: ['version'],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row ? (row.createdAt as Date) : null;
  }
}
