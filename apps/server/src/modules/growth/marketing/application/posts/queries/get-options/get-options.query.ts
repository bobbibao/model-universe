import { Query } from '@nestjs/cqrs';
import type { MarketingChannel } from '../../../../domain/posts/marketing-draft.js';
import type { PlatformMode } from '../../../ads/ad-platform.interface.js';
import type { IMarketedProduct, IMarketingAsset } from '../../../marketing-records.interface.js';

/** What a draft can be made of. */
export interface IMarketingChoices {
  readonly assets: readonly IMarketingAsset[];
  readonly products: readonly IMarketedProduct[];
  /** Whether each channel is connected, simulated or off. */
  readonly modes: Readonly<Record<MarketingChannel, PlatformMode>>;
}

export class GetOptionsQuery extends Query<IMarketingChoices> {}
