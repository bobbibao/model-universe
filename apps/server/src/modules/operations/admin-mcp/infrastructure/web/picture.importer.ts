import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '#platform/config/env.schema.js';
import { PictureReader } from '../../../api-bridge/index.js';
import { MediaFacade } from '../../../../catalog/media/index.js';
import type { IPictureImporter } from '../../application/ports/picture-importer.interface.js';
import type { IRecordedChange } from '../../application/services/change.recorder.js';

@Injectable()
export class PictureImporter implements IPictureImporter {
  private readonly shopUrl: string;

  constructor(
    private readonly reader: PictureReader,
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
          const url = await this.media.savePublicPicture(await this.reader.read(address));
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
}
