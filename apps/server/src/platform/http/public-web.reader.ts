import https from 'node:https';
import { Injectable } from '@nestjs/common';
import { RequestFilteringHttpsAgent } from 'request-filtering-agent';

export interface IPublicWebLimits {
  /** Counted while reading, whatever the sender says about the size. */
  readonly maxBytes: number;
  readonly timeoutMs: number;
  /** The kinds of content that are asked for, as in the header `Accept`. */
  readonly accept: string;
  /** None, when left out. The time and the size are for all of it together. */
  readonly maxRedirects?: number;
}

export interface IPublicWebAnswer {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly content: Buffer;
}

const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/**
 * Reads an address that somebody else chose, which could be a way into our own network: only https, and only a public
 * address, compared with where the connection really goes. The same holds for each address it is sent on to.
 */
@Injectable()
export class PublicWebReader {
  private readonly agent = new RequestFilteringHttpsAgent();

  async read(
    address: string,
    { maxBytes, timeoutMs, accept, maxRedirects = 0 }: IPublicWebLimits,
  ): Promise<IPublicWebAnswer> {
    const signal = AbortSignal.timeout(timeoutMs);
    let answer = await this.ask(address, { maxBytes, accept, signal });
    for (let count = 0, from = address; count < maxRedirects; count += 1) {
      const { location } = answer.headers;
      if (!REDIRECTS.has(answer.status) || location === undefined) break;
      from = new URL(location, from).href;
      answer = await this.ask(from, { maxBytes, accept, signal });
    }
    return answer;
  }

  private ask(
    address: string,
    { maxBytes, accept, signal }: Pick<IPublicWebLimits, 'accept' | 'maxBytes'> & { readonly signal: AbortSignal },
  ): Promise<IPublicWebAnswer> {
    return new Promise((resolve, reject) => {
      const url = new URL(address);
      if (url.protocol !== 'https:' || url.username || url.password)
        throw new TypeError('Only a plain https address is read.');
      const headers = { accept, 'user-agent': 'ModelUniverse' };
      const sent = https.request(
        url,
        { agent: this.agent, signal, headers },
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
