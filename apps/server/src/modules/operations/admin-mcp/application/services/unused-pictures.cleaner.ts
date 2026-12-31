import { Inject, Injectable } from '@nestjs/common';
import { MediaFacade } from '../../../../catalog/media/index.js';
import { ProductsFacade } from '../../../../catalog/products/index.js';
import {
  type IProductChangeRepository,
  PRODUCT_CHANGE_REPOSITORY,
} from '../ports/product-change.repository.interface.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Takes away what somebody sent for a product that never took it, a day later. */
@Injectable()
export class UnusedPicturesCleaner {
  constructor(
    private readonly media: MediaFacade,
    private readonly products: ProductsFacade,
    @Inject(PRODUCT_CHANGE_REPOSITORY) private readonly changes: IProductChangeRepository,
  ) {}

  async removeUnused(): Promise<void> {
    const sent = await this.media.listSentPictures(new Date(Date.now() - DAY_MS));
    if (!sent.length) return;
    const shown = await this.products.findShownPictures(sent);
    // `undo_change` puts back what a product showed before.
    const recorded = await this.changes.findRecordedPictures(sent);
    for (const url of sent) if (!shown.has(url) && !recorded.has(url)) await this.media.removeSentPicture(url);
  }
}
