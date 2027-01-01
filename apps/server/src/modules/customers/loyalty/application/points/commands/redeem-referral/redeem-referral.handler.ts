import { REFERRAL_LIMIT } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../../identity/index.js';
import {
  assertReferral,
  referralLimitStart,
  referrerEntry,
  referrerIdOf,
  welcomeEntry,
  welcomeReference,
} from '../../../../domain/points/referral.policy.js';
import { type IPointLedger, POINT_LEDGER } from '../../point-ledger.interface.js';
import { PointRecorder } from '../../point.recorder.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../purchase-records.interface.js';
import { type IReferralResult, RedeemReferralCommand } from './redeem-referral.command.js';

@CommandHandler(RedeemReferralCommand)
export class RedeemReferralHandler implements ICommandHandler<RedeemReferralCommand> {
  constructor(
    private readonly identity: IdentityFacade,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    private readonly recorder: PointRecorder,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ userId, code, enteredAt }: RedeemReferralCommand): Promise<IReferralResult> {
    const referrerId = referrerIdOf(code);
    const [newcomer, signUpCode, referrer] = await Promise.all([
      this.identity.findAccount(userId),
      this.identity.findSignUpCode(userId),
      referrerId === null ? null : this.identity.findAccount(referrerId),
    ]);
    if (!newcomer) throw new NotFoundError('The account was not found.');
    if (!referrer?.isActive) throw new NotFoundError('No member has this code.', { reason: 'REFERRAL_UNKNOWN' });
    assertReferral({ id: userId, createdAt: newcomer.createdAt, signUpCode }, referrer.id, enteredAt);

    return this.unitOfWork.run(async (transaction) => {
      // The older account first, always: two codes at the same moment never wait for each other.
      await this.ledger.lockMember(referrer.id, transaction);
      await this.ledger.lockMember(userId, transaction);
      if (await this.ledger.find(welcomeReference(userId), transaction))
        throw new ConflictError('This account entered a code already.', { reason: 'REFERRAL_USED' });
      const version = (await this.records.findPointsPolicy(transaction))?.version ?? 1;
      const welcome = welcomeEntry(userId, version);
      await this.recorder.record(welcome, { source: 'welcome', entityId: userId }, transaction);
      const { friends } = await this.ledger.friendsBrought(referrer.id, referralLimitStart(new Date()), transaction);
      if (friends < REFERRAL_LIMIT)
        await this.recorder.record(
          referrerEntry(referrer.id, userId, version),
          { source: 'referral', entityId: referrer.id },
          transaction,
        );
      return { points: welcome.balanceDelta };
    });
  }
}
