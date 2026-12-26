import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { memberCodeTerms } from '../../../../domain/coupons/member-code.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../ports/coupon-catalog.interface.js';
import { IssueMemberCodeCommand } from './issue-member-code.command.js';

@CommandHandler(IssueMemberCodeCommand)
export class IssueMemberCodeHandler implements ICommandHandler<IssueMemberCodeCommand> {
  constructor(@Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog) {}

  async execute({ userId }: IssueMemberCodeCommand): Promise<void> {
    const template = await this.coupons.findMemberTemplate(new Date());
    if (template) await this.coupons.saveMemberCode(userId, memberCodeTerms(template));
    else await this.coupons.stopMemberCode(userId);
  }
}
