import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type AgentWriteResult,
  ApplyAgentWriteCommand,
  type IAgentWriteRecord,
} from './application/agent/commands/apply-agent-write/apply-agent-write.command.js';
import { FollowUpDeliveriesCommand } from './application/campaigns/commands/follow-up-deliveries/follow-up-deliveries.command.js';
import { RecordOutcomeCommand } from './application/campaigns/commands/record-outcome/record-outcome.command.js';
import {
  type ISyncedMetrics,
  SyncMetricsCommand,
} from './application/ads/commands/sync-metrics/sync-metrics.command.js';
import { UndoAgentWriteCommand } from './application/agent/commands/undo-agent-write/undo-agent-write.command.js';
import { AD_REPOSITORY, type IAdRepository } from './application/ads/ports/ad.repository.interface.js';
import {
  CAMPAIGN_REPOSITORY,
  type ICampaignRepository,
} from './application/campaigns/ports/campaign.repository.interface.js';
import {
  type IOutcomeCount,
  type IOutcomeRepository,
  OUTCOME_REPOSITORY,
} from './application/campaigns/ports/outcome.repository.interface.js';
import { AgentWriteGate } from './application/agent/services/agent-write.gate.js';
import type { WriteDecision } from './domain/agent/agent-write.policy.js';
import type { AgentUndo, AgentWrite } from './domain/agent/agent-write.js';
import { adCapability, type AgentCapability } from './domain/shared/capability.js';
import type { IMeasuredOutcome } from './domain/campaigns/outcome.js';
import { SendConversionsCommand } from './application/conversions/commands/send-conversions/send-conversions.command.js';

const LOOKBACK_DAYS = 2;

/**
 * What the worker and the gateway of the agent may ask of marketing. The gateway checks who calls, the grant and the
 * Idempotency-Key, and keeps the record; whether marketing may do it is decided here.
 */
@Injectable()
export class MarketingFacade {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(OUTCOME_REPOSITORY) private readonly outcomes: IOutcomeRepository,
    private readonly commandBus: CommandBus,
    private readonly gate: AgentWriteGate,
  ) {}

  /** For a dry run: whether the write would be allowed now. Changes nothing. */
  checkAgentWrite(write: AgentWrite, isGranted: boolean): Promise<WriteDecision> {
    return this.unitOfWork.run((transaction) => this.gate.decide(write, isGranted, new Date(), transaction));
  }

  /** Call it outside a transaction: it asks the ad platforms and Facebook. */
  applyAgentWrite(write: AgentWrite, isGranted: boolean, record: IAgentWriteRecord): Promise<AgentWriteResult> {
    return this.commandBus.execute(new ApplyAgentWriteCommand(write, isGranted, record));
  }

  /** The same. Also after the owner switched the agent off. Doing it twice changes nothing more. */
  undoAgentWrite(undo: AgentUndo): Promise<string> {
    return this.commandBus.execute(new UndoAgentWriteCommand(undo));
  }

  /** `true`: this was one negative result too many, and the agent has to ask again before it uses the capability. */
  recordOutcome(outcome: IMeasuredOutcome, transaction: ITransaction): Promise<boolean> {
    return this.commandBus.execute(new RecordOutcomeCommand(outcome, transaction));
  }

  /** How the campaigns of the agent did since then. */
  countOutcomes(capability: AgentCapability, since: Date, transaction: ITransaction): Promise<IOutcomeCount> {
    return this.outcomes.count(capability, since, transaction);
  }

  /** Every campaign there is, for codes and discounts that name one. */
  listCampaignRefs(transaction: ITransaction): Promise<ReadonlySet<string>> {
    return this.campaigns.listRefs(transaction);
  }

  /** By the ref of the ad: which capability of the agent runs it. */
  async capabilitiesOfAds(
    refs: readonly string[],
    transaction: ITransaction,
  ): Promise<ReadonlyMap<string, AgentCapability>> {
    const platforms = await this.ads.platformsOf(refs, transaction);
    return new Map([...platforms].map(([ref, platform]) => [ref, adCapability(platform)]));
  }

  /** The hourly job, and the agent when it wants fresh numbers. */
  syncMetrics(lookbackDays = LOOKBACK_DAYS): Promise<ISyncedMetrics> {
    return this.commandBus.execute(new SyncMetricsCommand(lookbackDays));
  }

  /** The minute job: stops that a platform did not confirm, what a crash left half sent, and purchases to report. */
  async followUp(): Promise<void> {
    await this.commandBus.execute(new FollowUpDeliveriesCommand());
    await this.commandBus.execute(new SendConversionsCommand());
  }
}
