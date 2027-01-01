import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../catalog/media/index.js';
import { HoldChanger } from '../../services/hold.changer.js';

import { AttachEvidenceCommand } from './attach-evidence.command.js';

@CommandHandler(AttachEvidenceCommand)
export class AttachEvidenceHandler implements ICommandHandler<AttachEvidenceCommand> {
  constructor(
    private readonly changer: HoldChanger,
    private readonly media: MediaFacade,
  ) {}

  execute({ holdId, customerUserId, fileIds }: AttachEvidenceCommand): Promise<void> {
    return this.changer.change({ holdId, ownerUserId: customerUserId }, async ({ props }, transaction) => {
      if (props.status === 'cancelled' || props.status === 'completed')
        throw new ConflictError('This hold no longer accepts photos of a payment.');
      const subject = { purpose: 'reservation_payment', recordId: holdId } as const;
      const files = await this.media.attach(fileIds, subject, customerUserId, transaction);
      return {
        actorUserId: customerUserId,
        action: 'evidence_submitted',
        reason: 'Payment evidence submitted for staff verification; no funds confirmed.',
        details: { evidenceIds: files.map(({ id }) => id) },
      };
    });
  }
}
