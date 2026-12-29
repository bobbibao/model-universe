import https from 'node:https';
import { Injectable } from '@nestjs/common';
import { RequestFilteringHttpsAgent } from 'request-filtering-agent';

export interface IPublicWebLimits {
  /** Counted while reading, whatever the sender says about the size. */
  readonly maxBytes: number;
  readonly timeoutMs: number;
  /** The kinds of content that are asked for, as in the header `Accept`. */
  readonly accept: string;
}

export interface IPublicWebAnswer {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly content: Buffer;
}

/**
 * Reads an address that somebody else chose, which could be a way into our own network: only https, and only a public
 * address, compared with where the connection really goes. Follows no redirect.
 */
@Injectable()
export class PublicWebReader {
  private readonly agent = new RequestFilteringHttpsAgent();

  read(address: string, { maxBytes, timeoutMs, accept }: IPublicWebLimits): Promise<IPublicWebAnswer> {
    return new Promise((resolve, reject) => {
      const url = new URL(address);
      if (url.protocol !== 'https:' || url.username || url.password)
        throw new TypeError('Only a plain https address is read.');
      const headers = { accept, 'user-agent': 'ModelUniverse' };
      const sent = https.request(
        url,
        { agent: this.agent, signal: AbortSignal.timeout(timeoutMs), headers },
        (answer) => {
          const chunks: Buffer[] = [];
          let size = 0;
          answer.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > maxBytes) answer.destroy(new RangeError(`More than ${maxBytes} bytes.`));
            else chunks.push(chunk);
          });
          answer.on('error', reject);
          answer.on('end', () => {
            const known = Object.entries(answer.headers).map(([name, value]) => [name, String(value)]);
            resolve({
              status: answer.statusCode ?? 0,
              headers: Object.fromEntries(known) as Record<string, string>,
              content: Buffer.concat(chunks),
            });
          });
        },
      );
      sent.on('error', reject).end();
    });
  }
}
