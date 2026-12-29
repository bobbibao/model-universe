import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';
import { PublicWebReader } from '#platform/http/public-web.reader.js';
import { MediaFacade } from '../../../../catalog/media/index.js';
import type { IPictureImporter } from '../../application/ports/picture-importer.interface.js';
import type { IRecordedChange } from '../../application/services/change.recorder.js';

/** As much as the admin site takes for one picture. */
const LIMITS = { maxBytes: 5 * 1024 * 1024, timeoutMs: 10_000, accept: 'image/*', maxRedirects: 3 } as const;

@Injectable()
export class PictureImporter implements IPictureImporter {
  private readonly shopUrl: string;

  constructor(
    private readonly web: PublicWebReader,
    private readonly media: MediaFacade,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  async bringFor(
    { addresses, shown = [] }: { readonly addresses: readonly string[]; readonly shown?: readonly string[] },
    change: (urls: readonly string[]) => Promise<IRecordedChange>,
  ): Promise<IRecordedChange> {
    const stored: string[] = [];
    const urls: string[] = [];
    let isUsed = false;
    try {
      for (const address of addresses) {
        const own = this.ownAddress(address);
        if (shown.includes(own) || this.media.isUploadedPicture(own)) urls.push(own);
        else {
          const url = await this.media.savePublicPicture(await this.read(address));
          stored.push(url);
          urls.push(url);
        }
      }
      const recorded = await change(urls);
      isUsed = !recorded.isRepeated;
      return recorded;
    } finally {
      if (!isUsed) await Promise.all(stored.map((url) => this.media.removePublicPicture(url)));
    }
  }

  /** The tools give a file of the site itself with its host in front. */
  private ownAddress(address: string): string {
    return address.startsWith(`${this.shopUrl}/`) ? address.slice(this.shopUrl.length) : address;
  }

  private async read(address: string): Promise<Uint8Array> {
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
