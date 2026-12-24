import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { LoyaltyFacade } from '../../../../../customers/loyalty/index.js';
import type { Hold } from '../../../domain/hold.entity.js';
import { HOLD_RULE_VERSION, HOLD_TERMS } from '../../../domain/hold-terms.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { HOLD_POLICY_READER, type IHoldPolicyReader } from '../../ports/hold-policy.reader.interface.js';
import { HoldChanger } from '../../services/hold.changer.js';
import { HoldOffers, type IHoldOffer } from '../../services/hold.offers.js';
import type { IHoldRequest } from './create-hold.command.js';
import { CreateHoldCommand } from './create-hold.command.js';

interface IAcceptedOffer {
  readonly customerUserId: number;
  readonly requestKey: string;
  readonly request: IHoldRequest;
  readonly offer: IHoldOffer;
  readonly policyVersion: number;
}

const assertSameRequest = ({ props, couponCode }: Hold, request: IHoldRequest): number => {
  if (props.productId !== request.productId || props.quantity !== request.quantity || couponCode !== request.couponCode)
    throw new ConflictError('The request key belongs to a different hold.', { reason: 'REQUEST_KEY_REUSED' });
  return props.id;
};

@CommandHandler(CreateHoldCommand)
export class CreateHoldHandler implements ICommandHandler<CreateHoldCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(HOLD_POLICY_READER) private readonly policies: IHoldPolicyReader,
    private readonly offers: HoldOffers,
    private readonly loyalty: LoyaltyFacade,
    private readonly changer: HoldChanger,
  ) {}

  execute({ customerUserId, requestKey, request, expectedTotalVnd }: CreateHoldCommand): Promise<number> {
    return this.unitOfWork.run(async (transaction) => {
      await this.holds.lockRequestKey(customerUserId, requestKey, transaction);
      const known = await this.holds.findByRequestKey(customerUserId, requestKey, transaction);
      if (known) return assertSameRequest(known, request);

      const policy = await this.policies.findLatest(transaction);
      if (policy?.ruleVersion !== HOLD_RULE_VERSION)
        throw new ConflictError('The shop has to approve the policy for holds first.', {
          reason: 'POLICY_APPROVAL_REQUIRED',
        });
      const offer = await this.offers.lock(customerUserId, request, transaction);
      if (offer.totalVnd !== expectedTotalVnd)
        throw new ConflictError('The price changed. Review the latest quote.', { reason: 'PRICE_CHANGED' });
      return this.add({ customerUserId, requestKey, request, offer, policyVersion: policy.version }, transaction);
    });
  }

  private async add(
    { customerUserId, requestKey, request, offer, policyVersion }: IAcceptedOffer,
    transaction: ITransaction,
  ): Promise<number> {
    const { item, benefits, totalVnd } = offer;
    const { couponCode, voucherDiscountVnd, discountVnd, snapshot: benefitSnapshot } = benefits;
    const acceptedTerms = { version: HOLD_RULE_VERSION, text: HOLD_TERMS, acceptedAt: new Date().toISOString() };
    const hold = await this.holds.add(
      {
        customerUserId,
        requestKey,
        policyVersion,
        productId: item.id,
        productName: item.name,
        imageUrl: item.imageUrl,
        quantity: request.quantity,
        unitPriceVnd: offer.unitPriceVnd,
        originalMerchandiseVnd: offer.merchandiseVnd,
        discountVnd,
        totalVnd,
        ruleVersion: HOLD_RULE_VERSION,
        acceptedTerms,
        benefitSnapshot,
        couponBudgetVnd: voucherDiscountVnd,
        isCouponReserved: couponCode !== null,
        snapshot: {
          partnerId: null,
          financeListUnitVnd: item.listPriceVnd,
          sku: item.sku,
          scale: item.scale,
          modelCode: item.modelCode,
          condition: item.condition,
          modelFamilyId: item.modelFamilyId,
          itemTypeKey: item.itemType,
          conditionNodeIds: item.conditionNodeIds,
          conditionLabels: item.conditionLabels,
        },
      },
      transaction,
    );
    const { id } = hold.props;
    await this.loyalty.reserve(benefits, { type: 'hold', id }, transaction);
    const note = {
      actorUserId: customerUserId,
      action: 'requested',
      reason: 'Accepted hold terms and net merchandise quote; no stock held before verified payment.',
      details: { terms: acceptedTerms, totalVnd, discountVnd },
    };
    await this.changer.write(hold, note, transaction);
    return id;
  }
}
