import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type AgentWriteResult,
  ApplyAgentWriteCommand,
  type IAgentWriteRecord,
} from './application/commands/apply-agent-write/apply-agent-write.command.js';
import { FollowUpDeliveriesCommand } from './application/commands/follow-up-deliveries/follow-up-deliveries.command.js';
import { RecordOutcomeCommand } from './application/commands/record-outcome/record-outcome.command.js';
import { type ISyncedMetrics, SyncMetricsCommand } from './application/commands/sync-metrics/sync-metrics.command.js';
import { UndoAgentWriteCommand } from './application/commands/undo-agent-write/undo-agent-write.command.js';
import { AgentWriteGate } from './application/services/agent-write.gate.js';
import type { WriteDecision } from './domain/agent-write.policy.js';
import type { AgentUndo, AgentWrite } from './domain/agent-write.js';
import type { IMeasuredOutcome } from './domain/outcome.js';

const LOOKBACK_DAYS = 2;

/**
 * What the worker and the gateway of the agent may ask of marketing. The gateway checks who calls, the grant and the
 * Idempotency-Key, and keeps the record; whether marketing may do it is decided here.
 */
@Injectable()
export class MarketingFacade {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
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

  /** The hourly job, and the agent when it wants fresh numbers. */
  syncMetrics(lookbackDays = LOOKBACK_DAYS): Promise<ISyncedMetrics> {
    return this.commandBus.execute(new SyncMetricsCommand(lookbackDays));
  }

  /** The minute job: stops that a platform did not confirm, and what a crash left half sent. */
  followUp(): Promise<void> {
    return this.commandBus.execute(new FollowUpDeliveriesCommand());
  }
}
