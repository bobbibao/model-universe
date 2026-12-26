import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AD_PLATFORM_ACCOUNTS, type AdPlatforms } from '../../../ads/ports/ad-platform.interface.js';
import { FACEBOOK_PAGE, type IFacebookPage } from '../../../posts/ports/facebook-page.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { GetOptionsQuery, type IMarketingChoices } from './get-options.query.js';

@QueryHandler(GetOptionsQuery)
export class GetOptionsHandler implements IQueryHandler<GetOptionsQuery> {
  constructor(
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(AD_PLATFORM_ACCOUNTS) private readonly accounts: AdPlatforms,
    @Inject(FACEBOOK_PAGE) private readonly page: IFacebookPage,
  ) {}

  async execute(): Promise<IMarketingChoices> {
    const { meta, google, tiktok } = this.accounts;
    return {
      assets: await this.records.listAssets(),
      products: await this.records.listProducts(),
      modes: { facebook: this.page.mode, meta: meta.mode, google: google.mode, tiktok: tiktok.mode },
    };
  }
}
