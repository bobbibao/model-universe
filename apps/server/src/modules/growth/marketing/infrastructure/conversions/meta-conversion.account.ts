import type { IConversionAccount } from '../../application/conversions/ports/conversion-account.interface.js';
import { explainGraphError, GRAPH_URL } from '../facebook/graph-error.js';
import { JsonHttpClient } from '../json-http.client.js';

export interface IMetaConversionOptions {
  readonly pixelId: string;
  /** Made for this pixel in the Events Manager. */
  readonly token: string;
  readonly version: string;
  /** Another server, for tests. */
  readonly baseUrl?: string | undefined;
}

/** The Conversions API of Meta. */
export class MetaConversionAccount implements IConversionAccount {
  readonly mode = 'live';
  private readonly http: JsonHttpClient;

  constructor({ pixelId, token, version, baseUrl = GRAPH_URL }: IMetaConversionOptions) {
    this.http = new JsonHttpClient({
      platform: 'Meta',
      baseUrl: `${baseUrl}/${version}/${pixelId}`,
      headers: () => Promise.resolve({ Authorization: `Bearer ${token}` }),
      explain: explainGraphError,
    });
  }

  async send(event: object): Promise<void> {
    await this.http.send('/events', { method: 'POST', body: { data: [event] } });
  }
}
