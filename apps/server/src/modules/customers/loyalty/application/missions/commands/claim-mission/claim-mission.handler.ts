import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { isMission, MISSION_POINTS, missionReference } from '../../../../domain/missions/mission.policy.js';
import { type IMissionRecords, MISSION_RECORDS } from '../../ports/mission-records.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { requirePointsPolicy } from '../../../points/services/require-points-policy.js';
import { ClaimMissionCommand, type IMissionResult } from './claim-mission.command.js';

@CommandHandler(ClaimMissionCommand)
export class ClaimMissionHandler implements ICommandHandler<ClaimMissionCommand> {
  constructor(
    @Inject(MISSION_RECORDS) private readonly missions: IMissionRecords,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ userId, mission }: ClaimMissionCommand): Promise<IMissionResult> {
    if (!isMission(mission)) throw new NotFoundError('There is no such mission.');
    if (!(await this.missions.listDone(userId)).has(mission))
      throw new ConflictError('The mission is not done yet.', { reason: 'MISSION_INCOMPLETE' });
    const points = MISSION_POINTS[mission];
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      await this.ledger.lockMember(userId, transaction);
      const isFirst = await this.ledger.add(
        {
          userId,
          actorUserId: userId,
          sourceReference: missionReference(mission, userId),
          kind: 'mission',
          balanceDelta: points,
          lifetimeDelta: 0,
          usedDelta: 0,
          policyVersion: policy.version,
          reason: `Nhiệm vụ: ${mission}`,
          details: { mission },
        },
        transaction,
      );
      if (!isFirst) throw new ConflictError('The mission gave its points already.', { reason: 'MISSION_DONE' });
      return { mission, points };
    });
  }
}
