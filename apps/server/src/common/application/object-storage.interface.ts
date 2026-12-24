/** `public`: anybody with the address reads it. `private`: only through a short-lived link the server hands out. */
export type StorageArea = 'private' | 'public';

export interface IUploadTicket {
  readonly url: string;
  /** The upload is refused without exactly these. */
  readonly headers: Readonly<Record<string, string>>;
}

export interface IStoredObject {
  readonly sizeBytes: number;
  /** Changes with the content. */
  readonly etag: string;
  readonly content: AsyncIterable<Uint8Array>;
}

export interface IObjectStorage {
  /** Lets a browser put one file of this type and size there. */
  signUpload(
    key: string,
    file: { readonly mimeType: string; readonly sizeBytes: number },
    expiresInSeconds: number,
  ): Promise<IUploadTicket>;
  /** `null` when there is none. */
  read(area: StorageArea, key: string): Promise<IStoredObject | null>;
  save(area: StorageArea, key: string, content: Uint8Array, mimeType: string): Promise<void>;
  /** Moves nothing and answers `false` when the content is no longer the one of `etag`. */
  copyIfUnchanged(
    from: { readonly key: string; readonly etag: string },
    toKey: string,
    mimeType: string,
  ): Promise<boolean>;
  remove(area: StorageArea, key: string): Promise<void>;
  signDownload(key: string, expiresInSeconds: number): Promise<string>;
  /** The address of a public file. */
  publicUrl(key: string): string;
  /** Whether this is the address of one of our public files. */
  isPublicUrl(url: string): boolean;
}

export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');
