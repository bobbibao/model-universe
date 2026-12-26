import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type IObjectStorage, OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { type IPrivateFileRepository, PRIVATE_FILE_REPOSITORY } from '../../ports/private-file.repository.interface.js';
import { FileReaderRegistry } from '../../services/file-reader.registry.js';
import { GetFileLinkQuery } from './get-file-link.query.js';

const EXPIRES_IN_SECONDS = 60;

@QueryHandler(GetFileLinkQuery)
export class GetFileLinkHandler implements IQueryHandler<GetFileLinkQuery> {
  constructor(
    @Inject(PRIVATE_FILE_REPOSITORY) private readonly files: IPrivateFileRepository,
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
    private readonly readers: FileReaderRegistry,
  ) {}

  async execute({ fileId, reader }: GetFileLinkQuery): Promise<string> {
    const found = await this.files.findWithKey(fileId);
    if (!found || !(await this.readers.canRead(found.file, reader))) throw new NotFoundError('The file was not found.');
    return this.storage.signDownload(found.key, EXPIRES_IN_SECONDS);
  }
}
