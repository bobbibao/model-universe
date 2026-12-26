import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { PricingFacade } from '../../../../../catalog/pricing/index.js';
import { LoyaltyFacade } from '../../../../../customers/loyalty/index.js';
import { AgentRefusedError } from '../../../domain/actions/agent-refused.error.js';
import type { IAgentOutcome } from '../agent-order.js';
import type { IApprovalGrant } from '../../../domain/approvals/approval-grant.js';
import { decideApproval } from '../../../domain/approvals/approval.policy.js';
import {
  checkCoupon,
  checkDiscount,
  checkEnd,
  type ICouponRequest,
  type IDiscountRequest,
  type IPromotionState,
  isLowRiskPromotion,
  promotionPeriod,
  type PromotionWrite,
} from '../../../domain/actions/promotion.policy.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../settings/ports/agent-settings.repository.interface.js';
import { type IShopStateReader, SHOP_STATE_READER } from '../ports/shop-state.reader.interface.js';

type Applied = Pick<IAgentOutcome, 'detail' | 'undo'>;
interface IWriteContext {
  readonly state: IPromotionState;
  readonly isGranted: boolean;
  readonly agentActionId: number;
  readonly transaction: ITransaction;
}

/** Lower prices and codes of the agent, held against the limits of the shop as it is at this moment. */
@Injectable()
export class PromotionWriter {
  constructor(
    @Inject(SHOP_STATE_READER) private readonly shop: IShopStateReader,
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  async write(
    write: PromotionWrite,
    grant: IApprovalGrant | null,
    agentActionId: number,
    transaction: ITransaction,
    now: Date,
  ): Promise<IAgentOutcome> {
    await this.shop.serialize(transaction);
    const settings = await this.settings.read(transaction);
    const isGranted = grant !== null;
    const approval =
      write.kind === 'end_promotions'
        ? 'protective'
        : decideApproval(settings, { capability: 'promotion', isGranted, isLowRisk: isLowRiskPromotion(write) });
    const code = write.kind === 'create_coupon' ? write.code : null;
    const state = {
      ...(await this.shop.readPromotions(code, now, transaction)),
      marginFloorPercent: settings.marginFloorPercent,
      now,
    };
    return {
      ...(await this.apply(write, { state, isGranted, agentActionId, transaction })),
      writeClass: approval === 'protective' ? 'protective' : 'shop_change',
      approval,
      capabilities: ['promotion'],
      grant,
    };
  }

  private apply(write: PromotionWrite, context: IWriteContext): Promise<Applied> {
    if (write.kind === 'start_discount') return this.startDiscount(write, context);
    if (write.kind === 'create_coupon') return this.createCoupon(write, context);
    return this.end(write.ref, context);
  }

  private async startDiscount(
    request: IDiscountRequest,
    { state, isGranted, agentActionId, transaction }: IWriteContext,
  ): Promise<Applied> {
    const { products: checked, replacedActionIds } = checkDiscount(request, state, isGranted);
    // A seller prices its own goods: a category leaves them out, and naming one is refused.
    const products = checked.filter(({ isOfPartner }) => !isOfPartner);
    if (!products.length || ('skus' in request.target && products.length < checked.length))
      throw new AgentRefusedError(
        'approval_required',
        'Partner merchandise requires the seller moderation workflow.',
        'seller_workflow_required',
      );
    const { percent, campaignRef } = request;
    const { startsAt, endsAt } = promotionPeriod(request, state.now);
    const undo = await this.pricing.startAgentDiscounts(
      {
        items: products.map(({ id: productId }) => ({ productId, percent })),
        startsAt,
        endsAt,
        campaignRef,
        agentActionId,
        replacedActionIds,
      },
      transaction,
    );
    const ended = undo.replacedIds.length;
    return {
      detail:
        `${percent}% off ${products.length} SKU(s) from ${startsAt.toISOString()} until ${endsAt.toISOString()}` +
        (ended ? `; ended ${ended} earlier agent discount(s)` : ''),
      undo: { module: 'pricing', ...undo },
    };
  }

  private async createCoupon(
    request: ICouponRequest,
    { state, isGranted, agentActionId, transaction }: IWriteContext,
  ): Promise<Applied> {
    checkCoupon(request, state, isGranted);
    const { code, title, percent, minOrderVnd, usageLimit, campaignRef } = request;
    const { startsAt, endsAt: expiresAt } = promotionPeriod(request, state.now);
    const terms = { code, title, discountPercent: percent, minOrderVnd, usageLimit, campaignRef };
    const couponId = await this.loyalty.addAgentCoupon({ ...terms, startsAt, expiresAt, agentActionId }, transaction);
    return {
      detail: `coupon ${code}: ${percent}% from ${startsAt.toISOString()} until ${expiresAt.toISOString()}`,
      undo: { module: 'loyalty', couponId },
    };
  }

  /** Promotions of people go on. Ending twice is harmless. */
  private async end(ref: string, { state, transaction }: IWriteContext): Promise<Applied> {
    checkEnd(ref, state);
    const isCodeEnded = await this.loyalty.endAgentCoupon({ code: ref }, transaction);
    const coupons = (await this.loyalty.endCampaignCoupons(ref, transaction)) + Number(isCodeEnded);
    const discounts = await this.pricing.endAgentDiscounts(ref, transaction);
    return { detail: `ended ${coupons} coupon(s) and ${discounts} discount(s) of ${ref}`, undo: null };
  }
}
