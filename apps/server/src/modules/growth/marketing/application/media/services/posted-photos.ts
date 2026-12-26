import { Inject, Injectable, Logger } from '@nestjs/common';
import { MediaFacade } from '../../../../../catalog/media/index.js';
import { type IPhotoText, type IPoint, linesOf } from '../../../domain/media/photo-text.js';
import { publicAddress } from '../../../domain/campaigns/tracked-link.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from '../../shared/ports/marketing-options.interface.js';
import { type IPhotoArtist, type IPhotoDrawing, PHOTO_ARTIST } from '../ports/photo-artist.interface.js';
import { type IPhotoDownload, PHOTO_DOWNLOAD } from '../ports/photo-download.interface.js';
import type { IPhotoProduct } from '../ports/photo-text.repository.interface.js';

const FONT_SHARES = { s: 0.07, m: 0.09, l: 0.12 } as const;
const TOP_CENTRE: IPoint = { x: 0.5, y: 0.12 };

/** Product photos as posts and ads show them: with the price or the note of the product on them. */
@Injectable()
export class PostedPhotos {
  private readonly logger = new Logger(PostedPhotos.name);

  constructor(
    @Inject(PHOTO_ARTIST) private readonly artist: IPhotoArtist,
    @Inject(PHOTO_DOWNLOAD) private readonly remote: IPhotoDownload,
    @Inject(MARKETING_OPTIONS) private readonly options: IMarketingOptions,
    private readonly media: MediaFacade,
  ) {}

  /**
   * The full address of the drawn photo, or of the photo itself when it has no text or cannot be drawn: a text never
   * holds up a post. Never call it in a transaction.
   */
  async addressOf(product: IPhotoProduct, photoUrl: string): Promise<string> {
    const plain = publicAddress(this.options.shopPublicUrl, photoUrl);
    const { photoText } = product;
    if (!photoText.isEnabled) return plain;
    try {
      const drawing = await this.drawingOf(product, photoText, photoUrl);
      return drawing ? await this.media.savePublicCopy(await this.artist.draw(drawing)) : plain;
    } catch (error) {
      this.logger.warn(`The text of product ${product.id} is missing on ${photoUrl}: ${String(error)}`);
      return plain;
    }
  }

  /** Where a text would go by itself on a photo. */
  async findPlace(product: IPhotoProduct, text: Pick<IPhotoText, 'text' | 'size'>, photoUrl: string): Promise<IPoint> {
    try {
      const drawing = await this.drawingOf(product, { ...text, placements: [] }, photoUrl);
      return drawing ? await this.artist.findPlace(drawing) : TOP_CENTRE;
    } catch (error) {
      this.logger.warn(`No place for the text of product ${product.id} on ${photoUrl}: ${String(error)}`);
      return TOP_CENTRE;
    }
  }

  private async drawingOf(
    { priceVnd }: IPhotoProduct,
    { text, size, placements }: Omit<IPhotoText, 'isEnabled'>,
    photoUrl: string,
  ): Promise<IPhotoDrawing | null> {
    const lines = linesOf(text, priceVnd);
    if (lines.length === 0) return null;
    const photo =
      (await this.media.readPublicPicture(photoUrl)) ??
      (await this.remote.download(publicAddress(this.options.shopPublicUrl, photoUrl)));
    if (!photo) return null;
    const placement = placements.find((placed) => placed.photoUrl === photoUrl);
    return { photo, lines, fontShare: FONT_SHARES[size], ...(placement && { placement }) };
  }
}
