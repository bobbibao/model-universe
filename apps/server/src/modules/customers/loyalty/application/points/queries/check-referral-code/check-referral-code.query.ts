import { Query } from '@nestjs/cqrs';

export interface IReferralCodeCheck {
  readonly isValid: boolean;
}

/** Whether a member has this code, before somebody signs up with it. Says nothing about whom. */
export class CheckReferralCodeQuery extends Query<IReferralCodeCheck> {
  constructor(readonly code: string) {
    super();
  }
}
