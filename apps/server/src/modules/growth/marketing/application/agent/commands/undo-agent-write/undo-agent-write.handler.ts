import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import type { Ad } from '../../../../domain/ads/ad.entity.js';
import type { AgentUndo } from '../../../../domain/agent/agent-write.js';
import { AD_REPOSITORY, type IAdRepository } from '../../../ads/ports/ad.repository.interface.js';
import {
  CAMPAIGN_REPOSITORY,
  type ICampaignRepository,
} from '../../../campaigns/ports/campaign.repository.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { AdBudgetChanger } from '../../../ads/services/ad-budget.changer.js';
import { AdCloser } from '../../../ads/services/ad.closer.js';
import { AdDelivery } from '../../../ads/services/ad.delivery.js';
import { PostPublisher } from '../../../posts/services/post.publisher.js';
import { UndoAgentWriteCommand } from './undo-agent-write.command.js';

type UndoOf<TKind extends AgentUndo['kind']> = Extract<AgentUndo, { readonly kind: TKind }>;

@CommandHandler(UndoAgentWriteCommand)
export class UndoAgentWriteHandler implements ICommandHandler<UndoAgentWriteCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    private readonly budgets: AdBudgetChanger,
    private readonly closer: AdCloser,
    private readonly delivery: AdDelivery,
    private readonly publisher: PostPublisher,
  ) {}

  async execute({ undo }: UndoAgentWriteCommand): Promise<string> {
    switch (undo.kind) {
      case 'campaign':
        return this.undoCampaign(undo.ref);
      case 'post':
        return this.publisher.remove(undo.ref);
      case 'ad':
        return this.stopFor(undo.ref, (ad, transaction) => this.undoAd(ad, transaction));
      case 'activation':
        return this.stopFor(undo.ref, (ad, transaction) => this.undoActivation(ad, transaction));
      case 'budget':
        return this.undoBudget(undo);
      case 'objective':
        return this.undoObjective(undo);
    }
  }

  private undoCampaign(ref: string): Promise<string> {
    return this.unitOfWork.run(async (transaction) => {
      const campaign = await this.campaigns.lock(ref, transaction);
      if (!campaign || campaign.status === 'reverted') return `campaign ${ref} already reverted`;
      await this.campaigns.setStatus(ref, 'reverted', transaction);
      return `campaign ${ref} reverted`;
    });
  }

  private async stopFor(ref: string, stop: (ad: Ad, transaction: ITransaction) => Promise<string>): Promise<string> {
    const { ad, detail } = await this.unitOfWork.run(async (transaction) => {
      await this.records.serialize(transaction);
      const found = await this.ads.lock(ref, transaction);
      return found
        ? { ad: found, detail: await stop(found, transaction) }
        : { ad: null, detail: `ad ${ref} no longer exists` };
    });
    if (ad) await this.delivery.stop([ad]);
    return detail;
  }

  private async undoAd(ad: Ad, transaction: ITransaction): Promise<string> {
    const { ref, status } = ad.props;
    if (status === 'reverted') return `ad ${ref} already reverted`;
    const releasedVnd = await this.closer.close(ad, 'reverted', transaction);
    return `ad ${ref} stopped; ${releasedVnd} VND released`;
  }

  private async undoActivation(ad: Ad, transaction: ITransaction): Promise<string> {
    const { ref, status } = ad.props;
    if (!ad.pause()) return `ad ${ref} is ${status}; left as is`;
    await this.ads.save(ad, transaction);
    return `ad ${ref} paused`;
  }

  private async undoBudget({ ref, reservedVnd, ...before }: UndoOf<'budget'>): Promise<string> {
    if (!(await this.ads.find(ref))) return `ad ${ref} no longer exists`;
    await this.budgets.revertRaise(ref, before, reservedVnd);
    return `ad ${ref} back to ${before.dailyBudgetVnd} VND a day`;
  }

  private async undoObjective({ ref, objective }: UndoOf<'objective'>): Promise<string> {
    const ad = await this.ads.find(ref);
    if (!ad) return `ad ${ref} no longer exists`;
    if (ad.props.objective === objective) return `ad ${ref} already optimises for ${objective}`;
    await this.delivery.switchObjective(ref, objective);
    return `ad ${ref} back to ${objective}`;
  }
}
