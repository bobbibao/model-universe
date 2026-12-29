import { Command } from '@nestjs/cqrs';
import type { IProductContent } from '../../../../../catalog/products/index.js';
import type { IRecordedChange, IRequester } from '../../services/change.recorder.js';

type Texts = Omit<IProductContent, 'imageUrl' | 'images'>;

/** What is left out stays as it is. */
export interface IContentEdit {
  readonly productId: number;
  /** Of the product the application read. */
  readonly contentVersion: string;
  readonly content: { readonly [Field in keyof Texts]?: Texts[Field] | undefined };
  /** All of them, the main one first; on the web or in the shop already. */
  readonly pictures?: readonly [string, ...string[]] | undefined;
}

/** What a product says. On sale, customers see the change at once. */
export class EditContentCommand extends Command<IRecordedChange> {
  constructor(
    readonly edit: IContentEdit,
    readonly requester: IRequester,
  ) {
    super();
  }
}
