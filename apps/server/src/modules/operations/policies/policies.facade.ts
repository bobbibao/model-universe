import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { AdminScope, StaffArea } from '#platform/auth/actor.interface.js';
import { type IApprovedPolicy, PoliciesService } from './services/policies.service.js';
import type { PolicyName } from './policies/policy-settings.policy.js';

interface IScopeChange {
  readonly userId: number;
  readonly scopes: readonly (AdminScope | StaffArea)[];
  readonly previousScopes: readonly (AdminScope | StaffArea)[];
  readonly assignedByUserId: number;
  readonly reason: string;
}

/** The approved rules of the shop, for the modules that follow them. */
@Injectable()
export class PoliciesFacade {
  constructor(private readonly policies: PoliciesService) {}

  /** `null` until somebody approved one: what needs the policy stays closed or uses its safe default. */
  findLatest(name: PolicyName, transaction?: ITransaction): Promise<IApprovedPolicy | null> {
    return this.policies.findLatest(name, transaction);
  }

  firstApprovedAt(name: PolicyName, transaction?: ITransaction): Promise<Date | null> {
    return this.policies.firstApprovedAt(name, transaction);
  }

  /** Who gave whom which scopes, and why. The account has to be locked in this transaction. */
  recordScopes(change: IScopeChange, transaction: ITransaction): Promise<void> {
    const { userId, scopes, previousScopes, assignedByUserId, reason } = change;
    const settings = { scopes, previousScopes };
    return this.policies.add(
      { name: `staff_access:${userId}`, settings, reason, approvedByUserId: assignedByUserId },
      transaction,
    );
  }
}
