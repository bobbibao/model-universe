import { VOUCHER_RULE_VERSION } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { memberCodeOf } from '../../../../domain/coupons/member-code.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { VoucherPresenter } from '../../services/voucher.presenter.js';
import { GetWalletQuery, type IWalletView } from './get-wallet.query.js';

@QueryHandler(GetWalletQuery)
export class GetWalletHandler implements IQueryHandler<GetWalletQuery> {
  constructor(
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    private readonly presenter: VoucherPresenter,
  ) {}

  async execute({ userId }: GetWalletQuery): Promise<IWalletView> {
    const vouchers = await this.presenter.present(await this.coupons.listWallet(userId, [], new Date()));
    const own = vouchers.find(({ code }) => code === memberCodeOf(userId));
    return { ruleVersion: VOUCHER_RULE_VERSION, memberCode: own?.code ?? null, vouchers };
  }
}
