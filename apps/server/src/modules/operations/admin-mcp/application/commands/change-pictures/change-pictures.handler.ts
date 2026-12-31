import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError } from '#common/domain/errors.js';
import { ProductChangesFacade, ProductsFacade } from '../../../../../catalog/products/index.js';
import { changeGallery, type Gallery } from '../../../domain/gallery.policy.js';
import { type IPictureImporter, PICTURE_IMPORTER } from '../../ports/picture-importer.interface.js';
import { ChangeRecorder, type IRecordedChange } from '../../services/change.recorder.js';
import { ChangePicturesCommand } from './change-pictures.command.js';

@CommandHandler(ChangePicturesCommand)
export class ChangePicturesHandler implements ICommandHandler<ChangePicturesCommand> {
  constructor(
    private readonly recorder: ChangeRecorder,
    @Inject(PICTURE_IMPORTER) private readonly importer: IPictureImporter,
    private readonly products: ProductsFacade,
    private readonly changes: ProductChangesFacade,
  ) {}

  async execute({ change, requester }: ChangePicturesCommand): Promise<IRecordedChange> {
    // For the shop this is an edit like any other, so `undo_change` takes it back.
    const request = { ...requester, kind: 'edit', input: change } as const;
    const { productId, contentVersion, action, pictures: asked, isOldMainKept } = change;
    const repeated = await this.recorder.findRepeated(request);
    if (repeated) return repeated;

    const product = await this.products.getForStaff(productId);
    if (product.contentVersion !== contentVersion)
      throw new ConflictError('The product changed. Read it again before you change it.', {
        reason: 'PRODUCT_CHANGED',
      });
    const gallery: Gallery = [product.imageUrl, ...product.images];
    const addresses = asked.map((address) => this.importer.ownAddress(address));
    // Refused before anything is read from the web: what the product cannot show, whatever is behind the addresses.
    changeGallery(gallery, { action, pictures: addresses, isOldMainKept });
    return this.importer.bringFor({ addresses, shown: gallery }, (pictures) => {
      const [imageUrl, ...images] = changeGallery(gallery, { action, pictures, isOldMainKept });
      return this.recorder.once(request, async (transaction) => ({
        productId,
        ...(await this.changes.editContent(
          productId,
          { imageUrl, images },
          // Compared once more, with the product locked.
          contentVersion,
          requester.by.userId,
          transaction,
        )),
      }));
    });
  }
}
