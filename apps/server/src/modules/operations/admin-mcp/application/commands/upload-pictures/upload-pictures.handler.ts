import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type IPictureImporter,
  type IStoredPicture,
  PICTURE_IMPORTER,
} from '../../ports/picture-importer.interface.js';
import { UploadPicturesCommand } from './upload-pictures.command.js';

@CommandHandler(UploadPicturesCommand)
export class UploadPicturesHandler implements ICommandHandler<UploadPicturesCommand> {
  constructor(
    @Inject(PICTURE_IMPORTER) private readonly pictures: IPictureImporter,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  async execute({ links, by }: UploadPicturesCommand): Promise<IStoredPicture[]> {
    const stored = await this.pictures.bringFiles(links);
    const { application, connectionId, userId: actorUserId } = by;
    const urls = stored.map(({ url }) => url);
    await this.unitOfWork.run((transaction) =>
      this.auditLog.record(
        {
          ...{ actorUserId, action: 'adminMcp.upload', entityType: 'connection', entityId: connectionId },
          details: { application, connectionId, urls },
        },
        transaction,
      ),
    );
    return stored;
  }
}
