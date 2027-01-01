import { createHash } from 'node:crypto';
import type {
  IListedObject,
  IObjectStorage,
  IStoredObject,
  IUploadTicket,
  StorageArea,
} from '#common/application/object-storage.interface.js';

/** Keeps the files in memory; `upload()` is the browser that follows an upload ticket. */
export class InMemoryObjectStorage implements IObjectStorage {
  readonly objects = new Map<string, Uint8Array>();
  /** When each file was last written; a test can make one older. */
  readonly savedAt = new Map<string, Date>();
  /** Runs after the content was read and before it is copied. */
  onRead: (() => void) | undefined;
  isSetUp = true;
  /** Where everybody reads the public files. On staging that is a folder of the shop's own domain. */
  publicBase = 'https://media.example';

  isConfigured(): boolean {
    return this.isSetUp;
  }

  signUpload(key: string, { mimeType }: { readonly mimeType: string }): Promise<IUploadTicket> {
    return Promise.resolve({ url: `https://storage.example/${key}`, headers: { 'content-type': mimeType } });
  }

  upload(url: string, content: Uint8Array): void {
    this.objects.set(`private/${new URL(url).pathname.slice(1)}`, content);
  }

  has(area: StorageArea, key: string): boolean {
    return this.objects.has(`${area}/${key}`);
  }

  read(area: StorageArea, key: string): Promise<IStoredObject | null> {
    const content = this.objects.get(`${area}/${key}`);
    if (!content) return Promise.resolve(null);
    const stored = {
      sizeBytes: content.length,
      etag: createHash('md5').update(content).digest('hex'),
      // In small pieces, as they arrive over a network.
      content: ReadableStream.from([content.subarray(0, 5), content.subarray(5)]) as AsyncIterable<Uint8Array>,
    };
    this.onRead?.();
    return Promise.resolve(stored);
  }

  save(area: StorageArea, key: string, content: Uint8Array): Promise<void> {
    this.objects.set(`${area}/${key}`, content);
    this.savedAt.set(`${area}/${key}`, new Date());
    return Promise.resolve();
  }

  async copyIfUnchanged({ key, etag }: { readonly key: string; readonly etag: string }, toKey: string) {
    const content = this.objects.get(`private/${key}`);
    if (!content || createHash('md5').update(content).digest('hex') !== etag) return false;
    await this.save('private', toKey, content);
    return true;
  }

  remove(area: StorageArea, key: string): Promise<void> {
    this.objects.delete(`${area}/${key}`);
    return Promise.resolve();
  }

  list(area: StorageArea, prefix: string): Promise<IListedObject[]> {
    const paths = [...this.objects.keys()].filter((path) => path.startsWith(`${area}/${prefix}`));
    return Promise.resolve(
      paths.map((path) => ({ key: path.slice(area.length + 1), savedAt: this.savedAt.get(path) ?? new Date() })),
    );
  }

  signDownload(key: string): Promise<string> {
    return Promise.resolve(`https://storage.example/${key}?signature=x`);
  }

  publicUrl(key: string): string {
    return `${this.publicBase}/${key}`;
  }

  isPublicUrl(url: string): boolean {
    return url.startsWith(`${this.publicBase}/`);
  }
}
