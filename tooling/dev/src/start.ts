/**
 * The new shop on a developer's machine, `pnpm dev`: PostgreSQL, Redis and a store for pictures in Docker, sample data
 * while the database is empty, and the api, the worker and both sites, which follow every change of the code.
 *
 *   pnpm dev            keeps its data between two starts
 *   pnpm dev --reset    deletes the data in Docker first; never touches the database of DATABASE_URL
 *
 * DATABASE_URL, in the environment or in the file `.env` of the root, names another database to work on.
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { compose, run, say, StopError, succeeds } from './commands.ts';
import { contentOf, hasTablesOfThisVersion, rememberTables } from './database.ts';
import { fillWithSample, finishPictures } from './sample-shop.ts';
import {
  ADMIN_ACCOUNT,
  ADMIN_URL,
  appSettings,
  CUSTOMER_ACCOUNT,
  DOCKER_DATABASE_URL,
  PORTS,
  ROOT,
  SHOP_URL,
} from './settings.ts';

const SERVER_DIR = path.join(ROOT, 'apps/server');

const isFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const server = createServer()
      .once('error', () => {
        resolve(false);
      })
      .listen(port, () =>
        server.close(() => {
          resolve(true);
        }),
      );
  });

const checkMachine = async (): Promise<void> => {
  if (!succeeds('docker', ['info'])) throw new StopError('Docker chưa chạy. Mở Docker rồi chạy lại.');
  for (const name of ['storefront', 'admin', 'api', 'worker'] as const)
    if (!(await isFree(PORTS[name])))
      throw new StopError(`Cổng ${PORTS[name]} (${name}) đang có chương trình khác dùng. Tắt nó rồi chạy lại.`);
};

const buildServer = (): void => {
  // A migration that was renamed or merged into another one would run again from an old build.
  const built = path.join(SERVER_DIR, 'dist/src/database/migrations');
  const sources = path.join(SERVER_DIR, 'src/database/migrations');
  const isStale = (file: string) => file.endsWith('.js') && !existsSync(path.join(sources, file.replace(/js$/, 'ts')));
  if (existsSync(built) && readdirSync(built).some(isStale)) rmSync(path.join(SERVER_DIR, 'dist'), { recursive: true });
  const needed = ['@mu/server', '@mu/storefront^...', '@mu/admin^...', '!@mu/ui'];
  run('pnpm', [
    'exec',
    'turbo',
    'run',
    'build',
    '--output-logs=errors-only',
    ...needed.map((name) => `--filter=${name}`),
  ]);
};

/** Tables for the shop, and the sample data when there is nothing in them. Answers whether the tables fit the code. */
const prepareDatabase = async (databaseUrl: string): Promise<boolean> => {
  const { host, pathname } = new URL(databaseUrl);
  const before = await contentOf(databaseUrl);
  if (before === 'foreign')
    throw new StopError(
      `Database ${host}${pathname} đang chứa dữ liệu khác, nên không đụng vào. Hãy chọn một database trống.`,
    );
  say(`Database: ${host}${pathname}`);
  const isCurrent = before === 'nothing' || (await hasTablesOfThisVersion(databaseUrl));
  run('node', ['dist/src/database/migrate.js'], { cwd: SERVER_DIR, env: appSettings(databaseUrl) });
  if (isCurrent) await rememberTables(databaseUrl);
  if (before !== 'shop') {
    compose('up', '--detach', '--wait', 'postgres');
    await fillWithSample(databaseUrl);
  } else await finishPictures(databaseUrl);
  return isCurrent;
};

const answers = (address: string): Promise<boolean> =>
  fetch(address, { signal: AbortSignal.timeout(60_000) }).then(
    ({ ok }) => ok,
    () => false,
  );

const tellWhenOpen = async (warning: string): Promise<void> => {
  for (const address of [`http://localhost:${PORTS.api}/api/health/ready`, `${SHOP_URL}/vi`, ADMIN_URL])
    while (!(await answers(address))) await setTimeout(1000);
  process.stdout.write(`
  Shop:      ${SHOP_URL}
  Quản trị:  ${ADMIN_URL}   ${ADMIN_ACCOUNT.email} / ${ADMIN_ACCOUNT.password}
             Lần đầu vào cần một ứng dụng xác thực, như Google Authenticator. Nên dùng Chrome.
  Khách:     ${CUSTOMER_ACCOUNT.email} / ${CUSTOMER_ACCOUNT.password}
  Dừng:      Ctrl+C. Dữ liệu được giữ lại; \`pnpm dev --reset\` để nạp lại từ đầu.
${warning}
`);
};

const start = async (): Promise<void> => {
  const envFile = path.join(ROOT, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const given = process.env.DATABASE_URL?.trim() ?? '';
  const isGiven = given !== '';
  const databaseUrl = isGiven ? given : DOCKER_DATABASE_URL;
  if (!/^postgres(ql)?:\/\/[^/]+\/./.test(databaseUrl) || !URL.canParse(databaseUrl))
    throw new StopError('DATABASE_URL phải có dạng postgres://người:mật_khẩu@máy:5432/tên_database.');
  await checkMachine();
  if (process.argv.includes('--reset')) {
    if (isGiven) throw new StopError('--reset chỉ xóa dữ liệu trong Docker, không xóa database của DATABASE_URL.');
    // The pictures stay: another database may show them.
    compose('down');
    run('docker', ['volume', 'rm', '--force', 'mu-dev_postgres', 'mu-dev_redis']);
  }
  say('Bật PostgreSQL, Redis và kho ảnh');
  compose('up', '--detach', '--wait', ...(isGiven ? ['redis', 'files'] : []));
  buildServer();
  const isCurrent = await prepareDatabase(databaseUrl);

  say('Bật server, storefront và admin');
  const apps = spawn(
    'pnpm',
    ['exec', 'turbo', 'run', 'dev', 'dev:api', 'dev:worker', '--ui=stream', '--env-mode=loose'],
    {
      cwd: ROOT,
      env: appSettings(databaseUrl),
      stdio: 'inherit',
    },
  );
  // Ctrl+C reaches the apps as well; this process goes after them.
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.on(signal, () => {
      if (signal === 'SIGTERM') apps.kill(signal);
    });
  apps.once('exit', (code) => process.exit(code ?? 0));
  const way = isGiven ? 'dùng một database trống mới' : 'chạy `pnpm dev --reset`';
  await tellWhenOpen(
    isCurrent
      ? ''
      : `\n  LƯU Ý: Cấu trúc bảng đã đổi từ khi database này được tạo. Nếu trang nào báo lỗi, hãy ${way}.\n`,
  );
};

try {
  await start();
} catch (error) {
  if (!(error instanceof StopError)) throw error;
  process.stderr.write(`\nDỪNG: ${error.message}\n`);
  process.exitCode = 1;
}
