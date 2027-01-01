import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type {
  IListedObject,
  IObjectStorage,
  IStoredObject,
  IUploadTicket,
  StorageArea,
} from '#common/application/object-storage.interface.js';
import { S3_OPTIONS, type S3Options } from './s3-options.interface.js';

const CONNECT_MS = 5_000;
const TIMEOUT_MS = 20_000;
/** A key is never used for another content, so public files stay in caches; private ones go into none. */
const CACHE_CONTROL: Readonly<Record<StorageArea, string>> = {
  private: 'private, no-store',
  public: 'public, max-age=31536000, immutable',
};

const connect = ({ endpoint, buckets }: NonNullable<S3Options>, area: StorageArea) => {
  const { name, accessKeyId, secretAccessKey } = buckets[area];
  const client = new S3Client({
    region: 'auto',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    // Without `throwOnRequestTimeout` the client only notes that an answer is late, and waits on.
    requestHandler: { connectionTimeout: CONNECT_MS, requestTimeout: TIMEOUT_MS, throwOnRequestTimeout: true },
    // R2 does not know every checksum newer clients add on their own.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return { client, bucket: name };
};

/** Cloudflare R2, or any other storage with the S3 interface. */
@Injectable()
export class S3ObjectStorage implements IObjectStorage {
  private readonly areas: Readonly<Record<StorageArea, ReturnType<typeof connect>>> | null;

  constructor(@Inject(S3_OPTIONS) private readonly options: S3Options) {
    this.areas = options && { private: connect(options, 'private'), public: connect(options, 'public') };
  }

  isConfigured(): boolean {
    return this.areas !== null;
  }

  async signUpload(
    key: string,
    { mimeType, sizeBytes }: { readonly mimeType: string; readonly sizeBytes: number },
    expiresInSeconds: number,
  ): Promise<IUploadTicket> {
    const { client, bucket } = this.area('private');
    const url = await getSignedUrl(
      client,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: mimeType, ContentLength: sizeBytes }),
      { expiresIn: expiresInSeconds, signableHeaders: new Set(['host', 'content-type', 'content-length']) },
    );
    // A browser sets the length itself.
    return { url, headers: { 'content-type': mimeType } };
  }

  async read(area: StorageArea, key: string): Promise<IStoredObject | null> {
    const { client, bucket } = this.area(area);
    try {
      const { Body, ContentLength, ETag } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!Body || ContentLength === undefined || ETag === undefined)
        throw new Error(`The storage answered without the content of ${key}.`);
      return { sizeBytes: ContentLength, etag: ETag, content: Body as AsyncIterable<Uint8Array> };
    } catch (error) {
      if (error instanceof NoSuchKey) return null;
      throw error;
    }
  }

  async save(area: StorageArea, key: string, content: Uint8Array, mimeType: string): Promise<void> {
    const { client, bucket } = this.area(area);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: content,
        ContentType: mimeType,
        CacheControl: CACHE_CONTROL[area],
      }),
    );
  }

  async copyIfUnchanged(
    from: { readonly key: string; readonly etag: string },
    toKey: string,
    mimeType: string,
  ): Promise<boolean> {
    const { client, bucket } = this.area('private');
    try {
      await client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          Key: toKey,
          CopySource: `${bucket}/${from.key}`,
          CopySourceIfMatch: from.etag,
          ContentType: mimeType,
          CacheControl: CACHE_CONTROL.private,
          MetadataDirective: 'REPLACE',
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof S3ServiceException && [404, 412].includes(error.$metadata.httpStatusCode ?? 0)) return false;
      throw error;
    }
  }

  async remove(area: StorageArea, key: string): Promise<void> {
    const { client, bucket } = this.area(area);
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  async list(area: StorageArea, prefix: string): Promise<IListedObject[]> {
    const { client, bucket } = this.area(area);
    const listed: IListedObject[] = [];
    for await (const { Contents = [] } of paginateListObjectsV2({ client }, { Bucket: bucket, Prefix: prefix }))
      for (const { Key: key, LastModified: savedAt } of Contents) if (key && savedAt) listed.push({ key, savedAt });
    return listed;
  }

  signDownload(key: string, expiresInSeconds: number): Promise<string> {
    const { client, bucket } = this.area('private');
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: expiresInSeconds });
  }

  publicUrl(key: string): string {
    if (!this.options) throw this.missing();
    return `${this.options.publicUrl}/${key}`;
  }

  isPublicUrl(url: string): boolean {
    return this.options !== null && url.startsWith(`${this.options.publicUrl}/`);
  }

  private area(area: StorageArea): ReturnType<typeof connect> {
    if (!this.areas) throw this.missing();
    return this.areas[area];
  }

  private missing(): UnavailableError {
    return new UnavailableError('File storage is not set up.', { reason: 'STORAGE_UNAVAILABLE' });
  }
}
