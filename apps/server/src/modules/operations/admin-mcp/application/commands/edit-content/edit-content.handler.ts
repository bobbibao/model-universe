import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { InvalidRequestError } from '#common/domain/errors.js';
import { type IProductContent, ProductChangesFacade, ProductsFacade } from '../../../../../catalog/products/index.js';
import { type IPictureImporter, PICTURE_IMPORTER } from '../../ports/picture-importer.interface.js';
import { ChangeRecorder, type IRecordedChange } from '../../services/change.recorder.js';
import { EditContentCommand, type IContentEdit } from './edit-content.command.js';

/** A field without a value was not asked for; it must not hide the current one. */
const named = (content: IContentEdit['content']): Partial<IProductContent> =>
  Object.fromEntries(Object.entries(content).filter(([, value]) => value !== undefined));

@CommandHandler(EditContentCommand)
export class EditContentHandler implements ICommandHandler<EditContentCommand> {
  constructor(
    private readonly recorder: ChangeRecorder,
    @Inject(PICTURE_IMPORTER) private readonly pictures: IPictureImporter,
    private readonly products: ProductsFacade,
    private readonly changes: ProductChangesFacade,
  ) {}

  async execute({ edit, requester }: EditContentCommand): Promise<IRecordedChange> {
    const request = { ...requester, kind: 'edit', input: edit } as const;
    const { productId, contentVersion, pictures } = edit;
    const content = named(edit.content);
    const repeated = await this.recorder.findRepeated(request);
    if (repeated) return repeated;

    const change = (asked: Partial<IProductContent>) =>
      this.recorder.once(request, async (transaction) => {
        const { userId } = requester.by;
        const edited = await this.changes.editContent(productId, asked, contentVersion, userId, transaction);
        if (!Object.keys(edited.after).length)
          throw new InvalidRequestError('The product says all of this already.', { reason: 'CONTENT_UNCHANGED' });
        return { productId, ...edited };
      });
    if (!pictures) return change(content);
    const { imageUrl: main, images: others } = await this.products.getForStaff(productId);
    return this.pictures.bringFor({ addresses: pictures, shown: [main, ...others] }, ([imageUrl = main, ...images]) =>
      change({ ...content, imageUrl, images }),
    );
  }
}
