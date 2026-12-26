import { Command } from '@nestjs/cqrs';
import type { IPhotoText } from '../../../../domain/media/photo-text.js';

export class SavePhotoTextCommand extends Command<void> {
  constructor(
    readonly productId: number,
    readonly photoText: IPhotoText,
  ) {
    super();
  }
}
