import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { MarketingFacade } from '../../../../../growth/marketing/index.js';
import type { AutonomyModes } from '../../../domain/settings/agent-settings.js';
import {
  INCIDENT_DAYS,
  type ITrackRecord,
  OUTCOME_DAYS,
  recordProblems,
  toActAlone,
  waitingForBrand,
} from '../../../domain/settings/autonomy-ramp.js';
import type { AgentCapability } from '../../../domain/settings/capability.js';
import {
  AGENT_ACTION_REPOSITORY,
  type IAgentActionRepository,
} from '../../actions/ports/agent-action.repository.interface.js';

const daysAgo = (days: number): Date => new Date(Date.now() - days * 86_400_000);
const AD_ENDPOINT = /^marketing\/ads\/([^/]+)\//;

interface IModesChange {
  readonly before: AutonomyModes;
  readonly after: AutonomyModes;
  readonly isBrandApproved: boolean;
  /** The owner takes the risk of a capability that has not earned it. */
  readonly isForced: boolean;
}

/** Lets a capability act with less supervision only when it has earned it. More supervision is always allowed. */
@Injectable()
export class RampGate {
  constructor(
    @Inject(AGENT_ACTION_REPOSITORY) private readonly actions: IAgentActionRepository,
    private readonly marketing: MarketingFacade,
  ) {}

  async assertAllowed({ before, after, isBrandApproved, isForced }: IModesChange, unit: ITransaction): Promise<void> {
    const waiting = isBrandApproved ? [] : waitingForBrand(before, after);
    if (waiting.length > 0)
      throw new InvalidRequestError('Approve the brand guide first; until then these stay off or shadow.', {
        reason: 'BRAND_NOT_APPROVED',
        details: waiting.map((capability) => ({ path: capability, message: 'the brand guide is not approved' })),
      });
    if (isForced) return;
    const details: { path: string; message: string }[] = [];
    for (const capability of toActAlone(before, after))
      for (const message of recordProblems(await this.recordOf(capability, unit)))
        details.push({ path: capability, message });
    if (details.length > 0)
      throw new InvalidRequestError('These have not earned to act alone yet.', { reason: 'NOT_EARNED_YET', details });
  }

  private async recordOf(capability: AgentCapability, transaction: ITransaction): Promise<ITrackRecord> {
    const outcomes = await this.marketing.countOutcomes(capability, daysAgo(OUTCOME_DAYS), transaction);
    const stopped = await this.actions.listIncidentEndpoints(daysAgo(INCIDENT_DAYS), transaction);
    const adRefs = stopped.flatMap((endpoint) => AD_ENDPOINT.exec(endpoint)?.[1] ?? []);
    const ofAds = await this.marketing.capabilitiesOfAds(adRefs, transaction);
    const capabilityOf = (endpoint: string) =>
      endpoint.startsWith('promotions/') ? 'promotion' : ofAds.get(AD_ENDPOINT.exec(endpoint)?.[1] ?? '');
    return { ...outcomes, incidents: stopped.filter((endpoint) => capabilityOf(endpoint) === capability).length };
  }
}
