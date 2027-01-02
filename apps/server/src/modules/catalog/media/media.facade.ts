import { createHash, randomUUID } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError, UnavailableError } from '#common/domain/errors.js';
import { type IObjectStorage, OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import type { IFileReader } from './application/ports/file-reader.interface.js';
import { type IPhotoCleaner, type IPictureSize, PHOTO_CLEANER } from './application/ports/photo-cleaner.interface.js';
import {
  type IFileSubject,
  type IPrivateFileRepository,
  PRIVATE_FILE_REPOSITORY,
} from './application/ports/private-file.repository.interface.js';
import { CompleteUploadCommand } from './application/commands/complete-upload/complete-upload.command.js';
import { incomingKey } from './application/services/incoming-key.js';
import { acceptedType, type FilePurpose } from './domain/upload.policy.js';
import { FileReaderRegistry } from './application/services/file-reader.registry.js';
import { EXTENSIONS, type FileType, fileTypeOf, isPicture, type PictureType } from './domain/file-type.js';
import type { IPrivateFile } from './domain/private-file.js';

const PICTURES = 'pictures/';
const CAMPAIGN_FILES = 'marketing/';
const COPIES = 'shared/';

/** The same content always has the same address. */
const contentKey = (folder: string, { sha256, mimeType }: Pick<IPrivateFile, 'sha256' | 'mimeType'>): string =>
  `${folder}${sha256}.${EXTENSIONS[mimeType]}`;
const copyKey = (file: Pick<IPrivateFile, 'sha256' | 'mimeType'>): string => contentKey(COPIES, file);
const sha256Of = (content: Uint8Array): string => createHash('sha256').update(content).digest('hex');

/** Where the shop kept its uploads before; those addresses stay. */
const EARLIER_UPLOADS = '/uploads/';

/** A picture that opens, ready to be stored. */
export interface ICheckedPicture extends IPictureSize {
  readonly content: Uint8Array;
  readonly mimeType: PictureType;
}

/** What other modules may ask of media. */
@Injectable()
export class MediaFacade {
  /**
   * What people sent through an application, for a product that takes it afterwards, or never does. A test copy of the
   * shop can share the storage with the real one, and must not clear away what only the other one shows.
   */
  private readonly sentFolder: string;

  constructor(
    @Inject(PRIVATE_FILE_REPOSITORY) private readonly files: IPrivateFileRepository,
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
    @Inject(PHOTO_CLEANER) private readonly photos: IPhotoCleaner,
    private readonly readers: FileReaderRegistry,
    private readonly commandBus: CommandBus,
    config: ConfigService<Env, true>,
  ) {
    this.sentFolder = `sent/${new URL(config.get('SHOP_PUBLIC_URL', { infer: true })).hostname}/`;
  }

  /**
   * Gives files to a record for good, in the order of their ids. `NotFoundError` when one does not exist, was uploaded by
   * somebody else or for something else, or belongs to another record. Safe to call twice.
   */
  async attach(
    fileIds: readonly number[],
    subject: IFileSubject,
    uploaderUserId: number,
    transaction: ITransaction,
  ): Promise<IPrivateFile[]> {
    const ids = [...new Set(fileIds)];
    const attached = await this.files.attach(ids, subject, uploaderUserId, transaction);
    if (attached.length !== ids.length) throw new NotFoundError('A file was not found or belongs to another record.');
    return attached;
  }

  /** The files of a record, the oldest first. `uploaderUserId`: only what this person uploaded. */
  listOf(
    subject: IFileSubject,
    { uploaderUserId, transaction }: { readonly uploaderUserId?: number; readonly transaction?: ITransaction } = {},
  ): Promise<IPrivateFile[]> {
    return this.files.listOf(subject, uploaderUserId, transaction);
  }

  repeatedEvidence(purpose: FilePurpose): Promise<number[][]> {
    return this.files.repeatedEvidence(purpose);
  }

  /** In the order of their ids; an unknown one is missing. */
  listByIds(fileIds: readonly number[], transaction?: ITransaction): Promise<IPrivateFile[]> {
    return this.files.listByIds(fileIds, transaction);
  }

  /** Keeps a private file whose content the server has already; the same upload is always the same file. */
  async savePrivateFile(
    uploader: { readonly userId: number; readonly isAdmin: boolean },
    { uploadId, purpose, name }: { readonly uploadId: string; readonly purpose: FilePurpose; readonly name: string },
    content: Uint8Array,
  ): Promise<IPrivateFile> {
    const mimeType = acceptedType(purpose, { mimeType: fileTypeOf(content), sizeBytes: content.length });
    const key = incomingKey(uploadId, { uploaderUserId: uploader.userId, purpose });
    await this.storage.save('private', key, content, mimeType);
    return this.commandBus.execute(new CompleteUploadCommand(uploader, uploadId, purpose, name));
  }

  /** Call it at startup. Without one, a customer reads only what they uploaded themselves. */
  letRead(reader: IFileReader): void {
    this.readers.register(reader);
  }

  /** Stores a JPG, PNG or WebP picture everybody may see and answers with its address. The caller checks the size. */
  async savePublicPicture(content: Uint8Array): Promise<string> {
    const mimeType = fileTypeOf(content);
    if (!mimeType || !isPicture(mimeType))
      throw new InvalidRequestError('Choose a JPG, PNG or WebP photo.', { reason: 'FILE_TYPE' });
    const cleaned = await this.photos.clean(content).catch((cause: unknown) => {
      throw new InvalidRequestError('The photo is broken and cannot be opened.', {
        ...{ reason: 'INVALID_IMAGE_CONTENT', cause },
      });
    });
    return this.savePublic(PICTURES, cleaned, mimeType);
  }

  /** The same for a post or an ad, which can also show an MP4 video. */
  async savePublicMedia(content: Uint8Array): Promise<{ readonly url: string; readonly kind: 'image' | 'video' }> {
    const mimeType = fileTypeOf(content);
    if (!mimeType || !(isPicture(mimeType) || mimeType === 'video/mp4'))
      throw new InvalidRequestError('Choose a JPG, PNG or WebP picture or an MP4 video.', { reason: 'FILE_TYPE' });
    const url = await this.savePublic(CAMPAIGN_FILES, content, mimeType);
    return { url, kind: isPicture(mimeType) ? 'image' : 'video' };
  }

  /** Where everybody will find the file once `publish` has copied it. */
  publicAddressOf(file: IPrivateFile): { readonly url: string; readonly kind: 'image' | 'video' } {
    return { url: this.storage.publicUrl(copyKey(file)), kind: isPicture(file.mimeType) ? 'image' : 'video' };
  }

  /** Copies the files of a record to where everybody may see them. Safe to repeat; never call it in a transaction. */
  async publish(subject: IFileSubject): Promise<void> {
    for (const { id } of await this.files.listOf(subject)) {
      const found = await this.files.findWithKey(id);
      const stored = found && (await this.storage.read('private', found.key));
      if (!stored) throw new Error(`The storage has no content of file ${id}.`);
      const { mimeType } = found.file;
      const original = await buffer(stored.content);
      const content = isPicture(mimeType) ? await this.photos.clean(original) : original;
      await this.storage.save('public', copyKey(found.file), content, mimeType);
    }
  }

  /** The content of a public file of the shop; `null` for any other address. */
  async readPublicPicture(url: string): Promise<Uint8Array | null> {
    if (!this.storage.isPublicUrl(url)) return null;
    const key = decodeURIComponent(url.slice(this.storage.publicUrl('').length));
    const stored = await this.storage.read('public', key);
    return stored && buffer(stored.content);
  }

  /** Stores a picture the shop made itself; the same content always has the same address. */
  async savePublicCopy(content: Uint8Array): Promise<string> {
    const mimeType = fileTypeOf(content);
    if (!mimeType) throw new Error('This is no picture.');
    const key = copyKey({ sha256: sha256Of(content), mimeType });
    await this.storage.save('public', key, content, mimeType);
    return this.storage.publicUrl(key);
  }

  /**
   * For a picture an application passes on: looks at the whole file, not only at its first bytes, and stores nothing yet.
   * The caller checks the size. `name`: for whoever sent it.
   */
  async checkPicture(content: Uint8Array, name: string): Promise<ICheckedPicture> {
    const mimeType = fileTypeOf(content);
    if (!mimeType || !isPicture(mimeType))
      throw new InvalidRequestError(`${name} is no JPG, PNG or WebP photo.`, { reason: 'FILE_TYPE' });
    const size = await this.photos.measure(content);
    const cleaned = size && (await this.photos.clean(content).catch(() => null));
    if (!size || !cleaned)
      throw new InvalidRequestError(`${name} is broken and cannot be opened.`, { reason: 'INVALID_IMAGE_CONTENT' });
    return { content: cleaned, mimeType, ...size };
  }

  /** Everybody may see it from now on. The same picture sent again keeps its address, so a repeated call adds no file. */
  async saveSentPicture({ content, mimeType }: ICheckedPicture): Promise<string> {
    const key = contentKey(this.sentFolder, { sha256: sha256Of(content), mimeType });
    try {
      await this.storage.save('public', key, content, mimeType);
    } catch (cause) {
      throw new UnavailableError('The shop could not store the picture.', {
        ...{ reason: 'MEDIA_UPLOAD_FAILED', isRetryable: true, cause },
      });
    }
    return this.storage.publicUrl(key);
  }

  /** The addresses of `saveSentPicture` that nobody sent again since. */
  async listSentPictures(before: Date): Promise<string[]> {
    if (!this.storage.isConfigured()) return [];
    const sent = await this.storage.list('public', this.sentFolder);
    return sent.filter(({ savedAt }) => savedAt < before).map(({ key }) => this.storage.publicUrl(key));
  }

  /** Only pictures of `saveSentPicture`; any other address is left alone. */
  async removeSentPicture(url: string): Promise<void> {
    const prefix = this.storage.publicUrl(this.sentFolder);
    if (url.startsWith(prefix)) await this.storage.remove('public', this.sentFolder + url.slice(prefix.length));
  }

  /** Whether somebody uploaded this picture to the shop; anything else is a picture from elsewhere. */
  isUploadedPicture(url: string): boolean {
    return url.startsWith(EARLIER_UPLOADS) || this.storage.isPublicUrl(url);
  }

  /** Only pictures of `savePublicPicture`; any other address is left alone. */
  async removePublicPicture(url: string): Promise<void> {
    const prefix = this.storage.publicUrl(PICTURES);
    if (url.startsWith(prefix)) await this.storage.remove('public', PICTURES + url.slice(prefix.length));
  }

  private async savePublic(folder: string, content: Uint8Array, mimeType: FileType): Promise<string> {
    const key = `${folder}${randomUUID()}.${EXTENSIONS[mimeType]}`;
    await this.storage.save('public', key, content, mimeType);
    return this.storage.publicUrl(key);
  }
}
