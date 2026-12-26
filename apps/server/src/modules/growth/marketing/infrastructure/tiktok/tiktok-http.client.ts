import { z } from 'zod';
import { PlatformError } from '../../domain/shared/platform.error.js';
import { JsonHttpClient } from '../json-http.client.js';

const API_URL = 'https://business-api.tiktok.com/open_api/v1.3';
/** Too many requests, and errors of the system. */
const RETRYABLE_CODES = new Set([40_100, 50_000, 50_002]);

/** TikTok answers 200 for everything; `code` 0 is success. */
const answerSchema = z.object({ code: z.number(), message: z.string().default(''), data: z.unknown().optional() });

export class TiktokHttpClient {
  private readonly http: JsonHttpClient;

  constructor(accessToken: string, baseUrl = API_URL) {
    this.http = new JsonHttpClient({
      platform: 'TikTok',
      baseUrl,
      headers: () => Promise.resolve({ 'Access-Token': accessToken }),
      explain: (answer) => ({ message: answerSchema.safeParse(answer).data?.message }),
    });
  }

  /** What `data` of the answer holds; a refusal is thrown. */
  async send(...request: Parameters<JsonHttpClient['send']>): Promise<unknown> {
    const { code, message, data } = answerSchema.parse(await this.http.send(...request));
    if (code === 0) return data;
    throw new PlatformError('TikTok', message, { isRefused: true, isRetryable: RETRYABLE_CODES.has(code) });
  }
}
