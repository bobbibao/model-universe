import { randomUUID } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import type { StorageArea } from '#common/application/object-storage.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import type { S3Options } from '#platform/storage/s3-options.interface.js';
import { S3ObjectStorage } from '#platform/storage/s3.object-storage.js';
import { ask } from '../ask.js';
import { checkOf, empty, type ICheck, type IFinding, ok, wrong } from '../check.js';

const CONTENT = Buffer.from('Tệp thử của lệnh kiểm tra cài đặt; xóa được.');
const MIME_TYPE = 'text/plain';
const NEEDS = [
  'R2_ENDPOINT',
  'R2_PRIVATE_ACCESS_KEY_ID',
  'R2_PRIVATE_SECRET_ACCESS_KEY',
  'R2_PUBLIC_ACCESS_KEY_ID',
  'R2_PUBLIC_SECRET_ACCESS_KEY',
  'MEDIA_PUBLIC_URL',
] as const satisfies readonly (keyof Env)[];
const BUCKET_SETTINGS = { private: 'R2_PRIVATE_*', public: 'R2_PUBLIC_*' } as const;
const NAMES = { private: 'riêng tư', public: 'công khai' } as const;

type StorageEnv = Readonly<Record<(typeof NEEDS)[number], string>> &
  Pick<Env, 'R2_PRIVATE_BUCKET' | 'R2_PUBLIC_BUCKET'>;

const optionsOf = (env: StorageEnv): NonNullable<S3Options> => ({
  endpoint: env.R2_ENDPOINT,
  publicUrl: env.MEDIA_PUBLIC_URL,
  buckets: {
    private: {
      name: env.R2_PRIVATE_BUCKET,
      accessKeyId: env.R2_PRIVATE_ACCESS_KEY_ID,
      secretAccessKey: env.R2_PRIVATE_SECRET_ACCESS_KEY,
    },
    public: {
      name: env.R2_PUBLIC_BUCKET,
      accessKeyId: env.R2_PUBLIC_ACCESS_KEY_ID,
      secretAccessKey: env.R2_PUBLIC_SECRET_ACCESS_KEY,
    },
  },
});
const newKey = (): string => `setup-check/${randomUUID()}.txt`;

/** Writes one tiny object, reads it, lets `look` at it, and deletes it again. */
const withObject = async (
  storage: S3ObjectStorage,
  area: StorageArea,
  look: (key: string) => Promise<IFinding>,
): Promise<IFinding> => {
  const key = newKey();
  await storage.save(area, key, CONTENT, MIME_TYPE);
  try {
    const stored = await storage.read(area, key);
    if (!stored || !CONTENT.equals(await buffer(stored.content))) throw new Error('đọc lại không ra tệp vừa ghi');
    return await look(key);
  } finally {
    await storage.remove(area, key);
  }
};

const shows = async (url: string): Promise<boolean> => {
  const answer = await ask(url);
  return CONTENT.equals(Buffer.from(await answer.arrayBuffer()));
};

const lookFromOutside: Readonly<Record<StorageArea, (storage: S3ObjectStorage, key: string) => Promise<IFinding>>> = {
  public: async (storage, key) => {
    const isShown = await shows(storage.publicUrl(key)).catch(() => false);
    return isShown
      ? ok('Ghi, đọc, xóa được, và ai cũng xem được ảnh qua MEDIA_PUBLIC_URL.')
      : wrong(
          'Ghi và xóa được nhưng MEDIA_PUBLIC_URL không mở được tệp, nên khách không thấy ảnh.',
          'nối tên miền riêng (Custom Domains) vào đúng bucket công khai và điền tên miền đó vào MEDIA_PUBLIC_URL.',
        );
  },
  private: async (storage, key) => {
    const [unsignedUrl = ''] = (await storage.signDownload(key, 60)).split('?');
    const shown = await Promise.all([unsignedUrl, storage.publicUrl(key)].map((url) => shows(url).catch(() => false)));
    return shown.includes(true)
      ? wrong(
          'Ai có địa chỉ cũng đọc được tệp riêng tư (ảnh căn cước, chứng từ của khách).',
          'tắt truy cập công khai và gỡ tên miền khỏi bucket riêng tư; hai bucket phải khác nhau.',
        )
      : ok('Ghi, đọc, xóa được, và người ngoài không đọc được.');
  },
};

const whenEmpty = (): IFinding =>
  empty('Shop chạy được nhưng không tải ảnh và chứng từ lên được. Cần thì điền cả nhóm R2_* và MEDIA_PUBLIC_URL.');

const bucketCheck = (area: StorageArea): ICheck =>
  checkOf({
    title: `Kho tệp ${NAMES[area]} (R2)`,
    advice:
      `kiểm tra R2_ENDPOINT và ${BUCKET_SETTINGS[area]}; token cần quyền Object Read & Write cho đúng bucket này. ` +
      'Nếu trong bucket còn thư mục setup-check/ thì xóa tay.',
    needs: NEEDS,
    whenEmpty,
    run: (given) => {
      const storage = new S3ObjectStorage(optionsOf(given));
      return withObject(storage, area, (key) => lookFromOutside[area](storage, key));
    },
  });

const lists = (header: string | null, wanted: string): boolean =>
  (header ?? '').split(',').some((item) => ['*', wanted].includes(item.trim().toLowerCase()));

const corsCheck = (area: StorageArea): ICheck =>
  checkOf({
    title: `CORS của kho ${NAMES[area]} (R2)`,
    advice: 'kiểm tra R2_ENDPOINT và tên bucket.',
    needs: NEEDS,
    whenEmpty,
    run: async (given) => {
      if (!given.SHOP_PUBLIC_URL) return wrong('Chưa biết địa chỉ của shop.', 'điền SHOP_PUBLIC_URL.');
      const { origin } = new URL(given.SHOP_PUBLIC_URL);
      const options = optionsOf(given);
      // The storage signs uploads for its private bucket only, so here each bucket takes that place.
      const storage = new S3ObjectStorage({
        ...options,
        buckets: { ...options.buckets, private: options.buckets[area] },
      });
      const { url, headers } = await storage.signUpload(newKey(), { mimeType: MIME_TYPE, sizeBytes: 1 }, 60);
      const { ok: isOk, headers: allowed } = await ask(url, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'PUT',
          'Access-Control-Request-Headers': Object.keys(headers).join(', '),
        },
      });
      const isAllowed =
        isOk &&
        lists(allowed.get('access-control-allow-origin'), origin) &&
        lists(allowed.get('access-control-allow-methods'), 'put') &&
        lists(allowed.get('access-control-allow-headers'), 'content-type');
      return isAllowed
        ? ok(`Trình duyệt ở ${origin} được tải tệp lên.`)
        : wrong(
            `Trình duyệt ở ${origin} bị chặn khi tải tệp lên.`,
            `trong Settings > CORS Policy của bucket, cho phép origin ${origin}, method PUT, header content-type.`,
          );
    },
  });

export const storageChecks: readonly ICheck[] = [
  bucketCheck('public'),
  bucketCheck('private'),
  corsCheck('public'),
  corsCheck('private'),
];
