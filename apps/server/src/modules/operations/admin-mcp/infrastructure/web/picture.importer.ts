import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';
import { PictureReader } from '../../../api-bridge/index.js';
import { type ICheckedPicture, MediaFacade } from '../../../../catalog/media/index.js';
import type { IPictureImporter, IStoredPicture } from '../../application/ports/picture-importer.interface.js';
import type { IRecordedChange } from '../../application/services/change.recorder.js';

const isHttps = (link: string): boolean => URL.canParse(link) && new URL(link).protocol === 'https:';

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
        if (shown.includes(own)) urls.push(own);
        else if (this.media.isUploadedPicture(own)) {
          await this.assertStored(own);
          urls.push(own);
        } else {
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

  async bringFiles(links: readonly string[]): Promise<IStoredPicture[]> {
    const files = links.map((link, index) => ({ link, name: `Picture ${index + 1}` }));
    for (const { link, name } of files)
      if (!isHttps(link))
        throw new InvalidRequestError(`${name} came without a link to its file.`, { reason: 'INVALID_FILE_REFERENCE' });
    // At the same time: the links live as long as the call, and the application does not wait for ever.
    const read = await Promise.all(
      files.map(async ({ link, name }) => ({ name, content: await this.reader.read(link, name) })),
    );
    const pictures: ICheckedPicture[] = [];
    for (const { name, content } of read) pictures.push(await this.media.checkPicture(content, name));
    const stored: IStoredPicture[] = [];
    for (const picture of pictures) {
      const url = await this.media.saveSentPicture(picture);
      const { content, mimeType, width, height } = picture;
      stored.push({ url, mimeType, sizeBytes: content.length, width, height });
    }
    return stored;
  }

  ownAddress(address: string): string {
    // A storage behind the domain of the shop, as on staging, keeps its whole addresses.
    if (this.media.isUploadedPicture(address) || !address.startsWith(`${this.shopUrl}/`)) return address;
    return address.slice(this.shopUrl.length);
  }

  /** An assistant copies addresses from one call to the next, and a wrong letter would show customers a hole. */
  private async assertStored(url: string): Promise<void> {
    if (url.startsWith('/') || (await this.media.readPublicPicture(url))) return;
    throw new InvalidRequestError(`The shop has no picture ${url}.`, { reason: 'INVALID_FILE_REFERENCE' });
  }
}
