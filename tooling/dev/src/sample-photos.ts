import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { composeArgs, run, say } from './commands.ts';
import { withDatabase } from './database.ts';
import { fileSettings } from './settings.ts';

const PHOTOS = 16;
const FOLDER = 'sample-photos';
const TIMEOUT_MS = 10_000;
const TYPES: Readonly<Record<string, string>> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

interface IPhoto {
  readonly id: number;
  readonly url: string;
}

/** Answers with the name of the file; `undefined` where the site does not give the photo. */
const download = async ({ id, url }: IPhoto, folder: string): Promise<string | undefined> => {
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const type = TYPES[answer.headers.get('content-type')?.split(';')[0] ?? ''];
    if (!answer.ok || type === undefined) return undefined;
    const name = `${String(id)}.${type}`;
    writeFileSync(path.join(folder, name), Buffer.from(await answer.arrayBuffer()));
    return name;
  } catch {
    return undefined;
  }
};

/**
 * The large pictures of the home page and the services show only photos that the shop keeps itself, and the sample
 * links to those of suppliers. Some best sellers get a copy in the store of this machine; without a network none do.
 */
export const keepSamplePhotos = async (databaseUrl: string): Promise<void> => {
  say('Chép ảnh mẫu vào kho ảnh');
  const folder = mkdtempSync(path.join(tmpdir(), 'mu-photos-'));
  try {
    await withDatabase(databaseUrl, async (client) => {
      const { rows } = await client.query<IPhoto>(
        `SELECT id, image_url AS url FROM products.product
          WHERE stock > 0 AND image_url LIKE 'https://%' AND image_url NOT LIKE '%placehold.co%'
          ORDER BY is_featured DESC, sold DESC, id LIMIT $1`,
        [PHOTOS],
      );
      const files = await Promise.all(rows.map(async (row) => ({ id: row.id, name: await download(row, folder) })));
      const kept = files.filter(({ name }) => name !== undefined);
      if (kept.length === 0) return;
      const inside = `/tmp/${FOLDER}`;
      run('docker', [...composeArgs, 'cp', folder, `files:${inside}`], { stdio: 'ignore' });
      const target = `http://localhost:8888/buckets/${fileSettings.R2_PUBLIC_BUCKET}/${FOLDER}/`;
      const copy = `weed filer.copy ${inside}/* ${target} && rm -r ${inside}`;
      run('docker', [...composeArgs, 'exec', '-T', 'files', 'sh', '-c', copy], { stdio: 'ignore' });
      for (const { id, name } of kept)
        await client.query('UPDATE products.product SET image_url = $2 WHERE id = $1', [
          id,
          `${fileSettings.MEDIA_PUBLIC_URL}/${FOLDER}/${String(name)}`,
        ]);
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
};
