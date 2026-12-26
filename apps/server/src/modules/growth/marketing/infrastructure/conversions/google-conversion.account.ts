import { z } from 'zod';
import type { IConversionAccount } from '../../application/conversions/ports/conversion-account.interface.js';
import { PlatformError } from '../../domain/shared/platform.error.js';
import { googleAdsClient, type IGoogleAdsAccount } from '../google/google-ads.client.js';
import type { JsonHttpClient } from '../json-http.client.js';

export interface IGoogleConversionOptions extends IGoogleAdsAccount {
  /** The number of the conversion action "Purchase" of the ad account. */
  readonly conversionActionId: string;
}

const answerSchema = z.object({ partialFailureError: z.object({ message: z.string() }).optional() });

/** Offline conversions of Google Ads. */
export class GoogleConversionAccount implements IConversionAccount {
  readonly mode = 'live';
  private readonly http: JsonHttpClient;

  constructor(private readonly options: IGoogleConversionOptions) {
    this.http = googleAdsClient(options);
  }

  async send(event: object): Promise<void> {
    const { customerId, conversionActionId } = this.options;
    const conversionAction = `customers/${customerId}/conversionActions/${conversionActionId}`;
    const answer = await this.http.send(':uploadClickConversions', {
      method: 'POST',
      // The API takes clicks only this way: then it answers 200 also for one it refuses.
      body: { conversions: [{ ...event, conversionAction }], partialFailure: true },
    });
    const refusal = answerSchema.safeParse(answer).data?.partialFailureError;
    if (refusal) throw new PlatformError('Google Ads', refusal.message, { isRefused: true });
  }
}
