import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { HeadObjectCommand, NotFound, S3Client } from '@aws-sdk/client-s3';
import { Client, escapeIdentifier } from 'pg';
import type { StorageArea } from '#common/application/object-storage.interface.js';
import type { S3Options } from '#platform/storage/s3-options.interface.js';
import { S3ObjectStorage } from '#platform/storage/s3.object-storage.js';
import { EVIDENCE_FOLDER } from './private-files.js';

const PARALLEL_FILES = 8;

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

/**
 * Where the new shop reads the address of a public file. Events, snapshots and audit rows are history and keep the old
 * address, which has to lead to the media host as well.
 */
const ADDRESS_COLUMNS: readonly (readonly [table: string, column: string])[] = [
  ['products.product', 'image_url'],
  ['products.product_image', 'url'],
  ['orders."order_item"', 'image_url'],
  ['reservations.reservation', 'image_url'],
  ['inventory.supplier', 'logo'],
  ['identity."user"', 'avatar'],
  ['engagement.review', 'media'],
  ['marketplace.partner_media', 'url'],
  ['marketing.marketing_asset', 'url'],
  ['marketing.marketing_post', 'image_url'],
  ['marketing.ad_campaign', 'creative'],
  ['marketing.admin_marketing_draft', 'input'],
];

export interface ICopyFilesOptions {
  /** The new database, after the load. */
  readonly databaseUrl: string;
  readonly storage: NonNullable<S3Options>;
  /** The three folders of the old server: `UPLOAD_DIR`, `public/images` and `PRIVATE_UPLOAD_DIR`. */
  readonly folders: { readonly uploads: string; readonly images: string; readonly evidence: string };
  /** The address of the old shop, which some rows have in front of a path. */
  readonly shopUrl: string;
}

export interface ICopyFilesReport {
  readonly copied: number;
  readonly alreadyThere: number;
  readonly rewrittenRows: number;
  /** Evidence whose file is gone or is not the one that was uploaded, by the id of its row. */
  readonly brokenEvidence: readonly { readonly id: number; readonly problem: 'missing' | 'changed' }[];
  /** Addresses of rows without a file: their pictures are broken in the old shop too. */
  readonly missingFiles: readonly string[];
}

interface IFile {
  readonly area: StorageArea;
  readonly key: string;
  readonly path: string;
  readonly mimeType: string;
}

const hashOf = (algorithm: 'md5' | 'sha256', content: Uint8Array): string =>
  createHash(algorithm).update(content).digest('hex');

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';

async function forEachInParallel<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const waiting = [...items];
  const run = async () => {
    for (let item = waiting.shift(); item !== undefined; item = waiting.shift()) await work(item);
  };
  await Promise.all(Array.from({ length: PARALLEL_FILES }, run));
}

/** Every file of a public folder, under the path it had on the old site. */
async function publicFiles(folder: string, prefix: string): Promise<IFile[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries.flatMap((entry) => {
    const path = join(entry.parentPath, entry.name);
    const mimeType = MIME_TYPES[extname(entry.name).toLowerCase()];
    if (!entry.isFile() || !mimeType) return [];
    return [{ area: 'public', key: `${prefix}${relative(folder, path).split(sep).join('/')}`, path, mimeType }];
  });
}

class Copier {
  private readonly storage: S3ObjectStorage;
  private readonly clients: Readonly<Record<StorageArea, S3Client>>;

  constructor(private readonly options: NonNullable<S3Options>) {
    this.storage = new S3ObjectStorage(options);
    const connect = (area: StorageArea) => {
      const { accessKeyId, secretAccessKey } = options.buckets[area];
      return new S3Client({
        region: 'auto',
        endpoint: options.endpoint,
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      });
    };
    this.clients = { private: connect('private'), public: connect('public') };
  }

  /** Copies a file unless the bucket has the same content, and looks at what arrived. `true`: it was copied. */
  async copy({ area, key, mimeType }: IFile, content: Uint8Array): Promise<boolean> {
    if (await this.holds(area, key, content)) return false;
    await this.storage.save(area, key, content, mimeType);
    if (!(await this.holds(area, key, content))) throw new Error(`The storage has another content of ${key}.`);
    return true;
  }

  /** The tag of a file that was sent in one piece is its MD5; any other tag says nothing, so the content is read. */
  private async holds(area: StorageArea, key: string, content: Uint8Array): Promise<boolean> {
    const md5 = hashOf('md5', content);
    try {
      const head = await this.clients[area].send(
        new HeadObjectCommand({ Bucket: this.options.buckets[area].name, Key: key }),
      );
      if (head.ContentLength !== content.length) return false;
      if (head.ETag?.replaceAll('"', '') === md5) return true;
    } catch (error) {
      if (error instanceof NotFound) return false;
      throw error;
    }
    const stored = await this.storage.read(area, key);
    return stored !== null && hashOf('md5', await buffer(stored.content)) === md5;
  }
}

/** Copies what people uploaded to the old shop into the two buckets, then lets the rows point there. Safe to repeat. */
export async function copyFiles(options: ICopyFilesOptions): Promise<ICopyFilesReport> {
  const { databaseUrl, storage, folders } = options;
  const target = new Client({ connectionString: databaseUrl });
  await target.connect();
  try {
    const copier = new Copier(storage);
    let [copied, alreadyThere] = [0, 0];
    const send = async (file: IFile, content: Uint8Array): Promise<void> => {
      if (await copier.copy(file, content)) copied += 1;
      else alreadyThere += 1;
    };

    const brokenEvidence: { id: number; problem: 'missing' | 'changed' }[] = [];
    const { rows: evidence } = await target.query<{ id: number; disk_key: string; mime_type: string; sha256: string }>(
      'select id, disk_key, mime_type, sha256 from policies.commerce_evidence order by id',
    );
    await forEachInParallel(evidence, async ({ id, disk_key: diskKey, mime_type: mimeType, sha256 }) => {
      const path = join(folders.evidence, diskKey);
      try {
        const content = await readFile(path);
        if (hashOf('sha256', content) === sha256)
          await send({ area: 'private', key: EVIDENCE_FOLDER + diskKey, path, mimeType }, content);
        else brokenEvidence.push({ id, problem: 'changed' });
      } catch (error) {
        if (!isMissing(error)) throw error;
        brokenEvidence.push({ id, problem: 'missing' });
      }
    });

    const files = [
      ...(await publicFiles(folders.uploads, 'uploads/')),
      ...(await publicFiles(folders.images, 'images/')),
    ];
    await forEachInParallel(files, async (file) => send(file, await readFile(file.path)));
    const keys = new Set(files.map(({ key }) => key));
    return {
      copied,
      alreadyThere,
      brokenEvidence: brokenEvidence.sort((one, other) => one.id - other.id),
      ...(await rewriteAddresses(target, keys, options)),
    };
  } finally {
    await target.end();
  }
}

/** The path of a file as it is on the disk; an address that was never encoded stays as it is. */
const keyOf = (path: string): string => {
  const plain = path.slice(1).replace(/[?#].*$/, '');
  try {
    return decodeURI(plain);
  } catch {
    return plain;
  }
};

async function rewriteAddresses(
  target: Client,
  keys: ReadonlySet<string>,
  { storage, shopUrl }: ICopyFilesOptions,
): Promise<Pick<ICopyFilesReport, 'rewrittenRows' | 'missingFiles'>> {
  const missing = new Set<string>();
  const rewrite = (address: string): string => {
    const path = address.startsWith(`${shopUrl}/`) ? address.slice(shopUrl.length) : address;
    if (!/^\/(uploads|images)\//.test(path)) return address;
    const key = keyOf(path);
    if (keys.has(key)) return `${storage.publicUrl}/${encodeURI(key)}`;
    missing.add(path);
    return address;
  };
  const rewriteAll = (value: unknown): unknown => {
    if (typeof value === 'string') return rewrite(value);
    if (Array.isArray(value)) return value.map(rewriteAll);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([name, part]) => [name, rewriteAll(part)]));
  };

  let rewrittenRows = 0;
  await target.query('begin');
  // The photos of partners refuse every change; only the address of the same picture changes here.
  await target.query('set local session_replication_role = replica');
  try {
    for (const [table, name] of ADDRESS_COLUMNS) {
      const column = escapeIdentifier(name);
      const { rows } = await target.query<{ id: number; value: unknown }>(
        `select id, ${column} as value from ${table} where ${column}::text ~ '/(uploads|images)/' order by id for update`,
      );
      for (const { id, value } of rows) {
        const next = rewriteAll(value);
        if (JSON.stringify(next) === JSON.stringify(value)) continue;
        await target.query(`update ${table} set ${column} = $2 where id = $1`, [
          id,
          typeof next === 'string' ? next : JSON.stringify(next),
        ]);
        rewrittenRows += 1;
      }
    }
    await target.query('commit');
  } catch (error) {
    await target.query('rollback');
    throw error;
  }
  return { rewrittenRows, missingFiles: [...missing].sort() };
}
