import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { decideWrite, type WriteDecision } from '../../../domain/agent/agent-write.policy.js';
import type { AgentWrite } from '../../../domain/agent/agent-write.js';
import { BUDGET_LEDGER, type IBudgetLedger } from '../../ads/ports/budget.ledger.interface.js';
import { GROWTH_SETTINGS_READER, type IGrowthSettingsReader } from '../ports/growth-settings.reader.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../shared/ports/marketing-records.interface.js';

const skuOf = (write: AgentWrite): string | null =>
  write.kind === 'create_post' ? write.post.sku : write.kind === 'create_ad' ? write.ad.sku : null;

/** Holds every write of the agent against the kill switch, the approvals and the limits, as they are at this moment. */
@Injectable()
export class AgentWriteGate {
  constructor(
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(GROWTH_SETTINGS_READER) private readonly settings: IGrowthSettingsReader,
    @Inject(BUDGET_LEDGER) private readonly ledger: IBudgetLedger,
  ) {}

  /** What it allows stays true until the transaction ends. */
  async decide(write: AgentWrite, isGranted: boolean, now: Date, transaction: ITransaction): Promise<WriteDecision> {
    await this.records.serialize(transaction);
    const sku = skuOf(write);
    const state = {
      ...(await this.records.readState(sku === null ? [] : [sku], now, transaction)),
      settings: await this.settings.read(transaction),
      budget: await this.ledger.read(now, transaction),
      now,
    };
    return decideWrite(write, state, isGranted);
  }
}
