import { Injectable } from '@nestjs/common';
import { InvalidRequestError } from '#common/domain/errors.js';
import { PublicWebReader } from '#platform/http/public-web.reader.js';

/** As much as the admin site takes for one picture. */
const LIMITS = { maxBytes: 5 * 1024 * 1024, timeoutMs: 10_000, accept: 'image/*', maxRedirects: 3 } as const;

/** Applications send no files, only addresses of pictures. */
@Injectable()
export class PictureReader {
  constructor(private readonly web: PublicWebReader) {}

  async read(address: string): Promise<Uint8Array> {
    // Why is nobody's business: the answer would tell what is inside our network.
    const answer = await this.web.read(address, LIMITS).catch(() => null);
    if (answer?.status !== 200)
      throw new InvalidRequestError(
        `The picture ${address} could not be read. It takes a public https address of a file up to 5 MB.`,
        { reason: 'PICTURE_UNREADABLE' },
      );
    return answer.content;
  }
}
