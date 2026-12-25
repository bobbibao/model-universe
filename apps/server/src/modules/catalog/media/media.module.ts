import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { StorageModule } from '#platform/storage/storage.module.js';
import { CompleteUploadHandler } from './application/commands/complete-upload/complete-upload.handler.js';
import { StartUploadHandler } from './application/commands/start-upload/start-upload.handler.js';
import { PHOTO_CLEANER } from './application/ports/photo-cleaner.interface.js';
import { PRIVATE_FILE_REPOSITORY } from './application/ports/private-file.repository.interface.js';
import { GetFileLinkHandler } from './application/queries/get-file-link/get-file-link.handler.js';
import { FileReaderRegistry } from './application/services/file-reader.registry.js';
import { MediaObjectModel } from './infrastructure/persistence/media-object.model.js';
import { SequelizePrivateFileRepository } from './infrastructure/persistence/sequelize-private-file.repository.js';
import { SharpPhotoCleaner } from './infrastructure/sharp/sharp-photo.cleaner.js';
import { MediaFacade } from './media.facade.js';
import { UploadController } from './presentation/customer/upload.controller.js';

@Module({
  imports: [CqrsModule, StorageModule, SequelizeModule.forFeature([MediaObjectModel])],
  controllers: [UploadController],
  providers: [
    { provide: PRIVATE_FILE_REPOSITORY, useClass: SequelizePrivateFileRepository },
    { provide: PHOTO_CLEANER, useClass: SharpPhotoCleaner },
    FileReaderRegistry,
    StartUploadHandler,
    CompleteUploadHandler,
    GetFileLinkHandler,
    MediaFacade,
  ],
  exports: [MediaFacade],
})
export class MediaModule {}
