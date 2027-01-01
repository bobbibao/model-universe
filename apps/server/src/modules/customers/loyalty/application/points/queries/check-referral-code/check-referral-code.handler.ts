import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { IdentityFacade } from '../../../../../identity/index.js';
import { referrerIdOf } from '../../../../domain/points/referral.policy.js';
import { CheckReferralCodeQuery, type IReferralCodeCheck } from './check-referral-code.query.js';

@QueryHandler(CheckReferralCodeQuery)
export class CheckReferralCodeHandler implements IQueryHandler<CheckReferralCodeQuery> {
  constructor(private readonly identity: IdentityFacade) {}

  async execute({ code }: CheckReferralCodeQuery): Promise<IReferralCodeCheck> {
    const referrerId = referrerIdOf(code);
    const referrer = referrerId === null ? null : await this.identity.findAccount(referrerId);
    return { isValid: referrer?.isActive ?? false };
  }
}
