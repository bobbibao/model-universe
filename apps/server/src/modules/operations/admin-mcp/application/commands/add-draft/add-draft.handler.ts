import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ProductChangesFacade } from '../../../../../catalog/products/index.js';
import { type IPictureImporter, PICTURE_IMPORTER } from '../../ports/picture-importer.interface.js';
import { ChangeRecorder, type IRecordedChange } from '../../services/change.recorder.js';
import { AddDraftCommand } from './add-draft.command.js';

@CommandHandler(AddDraftCommand)
export class AddDraftHandler implements ICommandHandler<AddDraftCommand> {
  constructor(
    private readonly recorder: ChangeRecorder,
    @Inject(PICTURE_IMPORTER) private readonly pictures: IPictureImporter,
    private readonly products: ProductChangesFacade,
  ) {}

  async execute({ draft, requester }: AddDraftCommand): Promise<IRecordedChange> {
    const request = { ...requester, kind: 'add', input: draft } as const;
    const { sheet, pictures, ...product } = draft;
    const repeated = await this.recorder.findRepeated(request);
    if (repeated) return repeated;
    return this.pictures.bringFor({ addresses: pictures }, ([imageUrl = '', ...images]) =>
      this.recorder.once(request, async (transaction) => {
        const { prices, ...added } = await this.products.addDraft(
          { ...product, sheet: { ...sheet, imageUrl, images, receivedAt: new Date() } },
          requester.by.userId,
          transaction,
        );
        return { ...added, after: { ...added.after, ...prices } };
      }),
    );
  }
}
