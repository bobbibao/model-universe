import { Command } from '@nestjs/cqrs';

export interface IStoppedAds {
  readonly stoppedAds: number;
  /** Of those, how many their platform has not confirmed yet; the server goes on asking every minute. */
  readonly unconfirmedAds: number;
}

/** An admin stops one ad, or with `null` every ad of the agent. Always allowed. */
export class PauseAdsCommand extends Command<IStoppedAds> {
  constructor(
    readonly adRef: string | null,
    readonly byUserId: number,
  ) {
    super();
  }
}
