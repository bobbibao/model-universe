import type { IConversionAccount } from '../../application/conversions/ports/conversion-account.interface.js';
import { TiktokHttpClient } from '../tiktok/tiktok-http.client.js';

export interface ITiktokConversionOptions {
  readonly pixelId: string;
  readonly token: string;
  /** Another server, for tests. */
  readonly baseUrl?: string | undefined;
}

/** The Events API of TikTok. */
export class TiktokConversionAccount implements IConversionAccount {
  readonly mode = 'live';
  private readonly http: TiktokHttpClient;

  constructor(private readonly options: ITiktokConversionOptions) {
    this.http = new TiktokHttpClient(options.token, options.baseUrl);
  }

  async send(event: object): Promise<void> {
    const body = { event_source: 'web', event_source_id: this.options.pixelId, data: [event] };
    await this.http.send('/event/track/', { method: 'POST', body });
  }
}
