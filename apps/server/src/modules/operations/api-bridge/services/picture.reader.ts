import { Injectable } from '@nestjs/common';
import { InvalidRequestError } from '#common/domain/errors.js';
import { PublicWebReader } from '#platform/http/public-web.reader.js';

/** As much as the admin site takes for one picture. */
const LIMITS = { maxBytes: 5 * 1024 * 1024, timeoutMs: 10_000, accept: 'image/*', maxRedirects: 3 } as const;

/** Pictures reach the shop as addresses: of the web, or for a short time of a file somebody attached. */
@Injectable()
export class PictureReader {
  constructor(private readonly web: PublicWebReader) {}

  /** `name`: for the person, in place of an address that opens the file for everybody who reads it. */
  async read(address: string, name = `The picture ${address}`): Promise<Uint8Array> {
    const answer = await this.web.read(address, LIMITS).catch((error: unknown) => {
      if (error instanceof RangeError)
        throw new InvalidRequestError(`${name} is larger than 5 MB.`, { reason: 'FILE_TOO_LARGE' });
      // Why else is nobody's business: the answer would tell what is inside our network.
      return null;
    });
    if (answer?.status !== 200)
      throw new InvalidRequestError(
        `${name} could not be read. It takes a public https address of a file up to 5 MB, and a link can be over.`,
        { reason: 'PICTURE_UNREADABLE' },
      );
    return answer.content;
  }
}
