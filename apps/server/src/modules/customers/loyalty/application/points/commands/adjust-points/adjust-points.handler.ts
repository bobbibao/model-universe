import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../../identity/index.js';
import type { ILedgerEntry } from '../../../../domain/points/ledger-entry.js';
import { type IPointLedger, POINT_LEDGER } from '../../ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../ports/purchase-records.interface.js';
import { requirePointsPolicy } from '../../services/require-points-policy.js';
import { AdjustPointsCommand } from './adjust-points.command.js';

@CommandHandler(AdjustPointsCommand)
export class AdjustPointsHandler implements ICommandHandler<AdjustPointsCommand> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    private readonly identity: IdentityFacade,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ staffUserId, adjustment }: AdjustPointsCommand): Promise<ILedgerEntry> {
    const { userId, pointsDelta, reason, requestKey } = adjustment;
    // A mistyped id is a mistake in the form, so it is no 404.
    if (!(await this.identity.contactsOf([userId])).get(userId)?.isActive)
      throw new InvalidRequestError('No active member has this id.', { reason: 'MEMBER_NOT_FOUND' });
    const sourceReference = `adjustment:${requestKey}`;
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      await this.ledger.lockMember(userId, transaction);
      const isNew = await this.ledger.add(
        {
          userId,
          actorUserId: staffUserId,
          sourceReference,
          kind: 'adjust',
          balanceDelta: pointsDelta,
          lifetimeDelta: 0,
          usedDelta: 0,
          policyVersion: policy.version,
          reason,
          details: {},
        },
        transaction,
      );
      const entry = await this.ledger.find(sourceReference, transaction);
      if (entry?.userId !== userId || entry.balanceDelta !== pointsDelta)
        throw new ConflictError('The request key was used for another adjustment.', { reason: 'REQUEST_KEY_REUSED' });
      if (isNew)
        await this.auditLog.record(
          {
            actorUserId: staffUserId,
            action: 'loyalty.adjustPoints',
            entityType: 'user',
            entityId: userId,
            details: { pointsDelta, reason, sourceReference },
          },
          transaction,
        );
      return entry;
    });
  }
}
