import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { run, say } from './commands.ts';
import { withDatabase } from './database.ts';
import { ADMIN_ACCOUNT, DOCKER_SERVER, fileSettings, redisNumberOf, ROOT, SHOP_URL } from './settings.ts';

const WORK_DIR = path.join(ROOT, '.artifacts/dev');
/** The branch that moves the data of today's shop into the new tables; it goes away after the cutover. */
const LOADER_BRANCH = 'tools/import-old-shop';
const REPOSITORY = 'https://github.com/bobbibao/model-universe.git';
const LOADER_IMAGE = 'mu-dev/loader';
const SAMPLE_IMAGE = 'mu-dev/sample';
/** The seed empties the database it writes to. This one is in our own container and exists for nothing else; it takes no name without `_test`. */
const SCRATCH = 'old_shop_test';

const isLinuxHost = process.platform === 'linux';
/** What this machine calls localhost has another name inside a container of Docker Desktop. */
export const fromContainer = (address: string, isLinux = isLinuxHost): string => {
  const url = new URL(address);
  if (isLinux || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return address;
  return address
    .replace(`${url.hostname}:`, 'host.docker.internal:')
    .replace(`${url.hostname}/`, 'host.docker.internal/');
};

/** Runs an image once. The values go in through the environment, so that no list of processes shows a password. */
const runImage = (
  image: string,
  env: Readonly<Record<string, string>>,
  command: readonly string[] = [],
  folders: readonly (readonly [string, string])[] = [],
): void => {
  const args = [
    ...['run', '--rm', ...(isLinuxHost ? ['--network', 'host'] : [])],
    ...Object.keys(env).flatMap((name) => ['--env', name]),
    ...folders.flatMap(([from, to]) => ['--volume', `${from}:${to}:ro`]),
    ...[image, ...command],
  ];
  run('docker', args, { env: { ...process.env, ...env } });
};

const buildTools = (): void => {
  say('Dựng công cụ nạp dữ liệu mẫu (chỉ lần đầu, vài phút)');
  const loaderDir = path.join(WORK_DIR, 'loader');
  if (existsSync(loaderDir)) run('git', ['-C', loaderDir, 'pull', '--ff-only', '--quiet']);
  else run('git', ['clone', '--quiet', '--depth', '1', '--branch', LOADER_BRANCH, REPOSITORY, loaderDir]);
  const loaderFile = path.join(loaderDir, 'apps/server/Dockerfile');
  run('docker', ['build', '--quiet', '--file', loaderFile, '--tag', LOADER_IMAGE, loaderDir]);
  const seedFile = path.join(ROOT, 'infra/staging/sample.Dockerfile');
  run('docker', ['build', '--quiet', '--file', seedFile, '--tag', SAMPLE_IMAGE, path.join(ROOT, 'apps/web-ecommerce')]);
};

const CREATE_BUCKETS = `
  const { CreateBucketCommand, S3Client } = require('@aws-sdk/client-s3');
  const { R2_ENDPOINT: endpoint, R2_PRIVATE_ACCESS_KEY_ID: accessKeyId, R2_PRIVATE_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  const store = new S3Client({ region: 'auto', endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 20 });
  const create = (Bucket) => store.send(new CreateBucketCommand({ Bucket })).catch((error) => {
    if (!/BucketAlready/.test(error.name)) throw error;
  });
  Promise.all(['mu-media', 'mu-private'].map(create)).catch((error) => { console.error(error); process.exit(1); });`;

const copyPictures = async (databaseUrl: string): Promise<void> => {
  say('Chép ảnh sản phẩm');
  const files = { ...fileSettings, R2_ENDPOINT: fromContainer(fileSettings.R2_ENDPOINT) };
  runImage(LOADER_IMAGE, files, ['node', '-e', CREATE_BUCKETS]);
  const nothing = path.join(WORK_DIR, 'none');
  await mkdir(nothing, { recursive: true });
  runImage(
    LOADER_IMAGE,
    { ...files, DATABASE_URL: fromContainer(databaseUrl), SHOP_PUBLIC_URL: SHOP_URL },
    [
      ...['node', 'dist/src/database/load/load-files.js'],
      ...['--uploads', '/old/none', '--images', '/old/images', '--evidence', '/old/none'],
    ],
    [
      [path.join(ROOT, 'apps/web-ecommerce/public/images'), '/old/images'],
      [nothing, '/old/none'],
    ],
  );
};

/** While this file is there, a database has its rows but not all of its pictures. */
const unfinishedFile = (databaseUrl: string): string => {
  const { host, pathname } = new URL(databaseUrl);
  return path.join(WORK_DIR, `unfinished-${`${host}${pathname}`.replaceAll(/\W+/g, '-')}`);
};

/** Fills migrated, empty tables with the sample data. The rows arrive in one transaction: all of them or none. */
export const fillWithSample = async (databaseUrl: string): Promise<void> => {
  await mkdir(WORK_DIR, { recursive: true });
  buildTools();

  say('Nạp dữ liệu mẫu');
  const scratchUrl = `${DOCKER_SERVER}/${SCRATCH}`;
  const onOurServer = (...statements: readonly string[]) =>
    withDatabase(`${DOCKER_SERVER}/postgres`, async (client) => {
      for (const statement of statements) await client.query(statement);
    });
  await onOurServer(`DROP DATABASE IF EXISTS ${SCRATCH} WITH (FORCE)`, `CREATE DATABASE ${SCRATCH}`);
  const { hostname, port, username, password } = new URL(fromContainer(scratchUrl));
  runImage(SAMPLE_IMAGE, {
    ...{ DB_HOST: hostname, DB_PORT: port, DB_USERNAME: username, DB_PASSWORD: password, DB_NAME: SCRATCH },
    ...{ ADMIN_EMAIL: ADMIN_ACCOUNT.email, ADMIN_PASSWORD: ADMIN_ACCOUNT.password, JWT_SECRET: 'development-only' },
    ...{ NODE_ENV: 'production', TS_NODE_TRANSPILE_ONLY: 'true', LOG_LEVEL: 'error' },
    ...{ SEED_RANDOM_SEED: '7', SEED_PARTNERS: 'false' },
  });
  await writeFile(unfinishedFile(databaseUrl), '');
  runImage(LOADER_IMAGE, { DATABASE_URL: fromContainer(databaseUrl) }, [
    ...['node', 'dist/src/database/load/load.js', '--hold-messages', '--report', '/tmp'],
    ...['--source', fromContainer(scratchUrl)],
  ]);
  await onOurServer(`DROP DATABASE ${SCRATCH} WITH (FORCE)`);
  // Jobs about rows that are not there any more.
  run('docker', ['exec', 'mu-dev-redis-1', 'redis-cli', '-n', String(redisNumberOf(databaseUrl)), 'flushdb'], {
    stdio: 'ignore',
  });
  await finishPictures(databaseUrl);
};

/** Goes on where an earlier start stopped. */
export const finishPictures = async (databaseUrl: string): Promise<void> => {
  const unfinished = unfinishedFile(databaseUrl);
  if (!existsSync(unfinished)) return;
  await copyPictures(databaseUrl);
  await rm(unfinished);
};
